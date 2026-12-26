/**
 * The organizer's verdict on one registration: its payment status, and the
 * validator's own notes about it.
 *
 * **This route had no auth check at all.** It was the only one of the admin
 * API routes that never checked the session, and it never scoped to the
 * signed-in organizer — so anyone who guessed a registration id could mark it
 * PAID and trigger a receipt email for a payment nobody made. The proxy does
 * not cover /api/**, so the check has to live here (PROJECT_GUIDE §7). It is
 * fixed in the same change that adds remarks, because bolting a new feature
 * onto an unauthenticated route would have been worse than leaving it alone.
 *
 * Remarks are **internal**. Nothing here emails the runner about them: an
 * assigned staff member reads the note and reaches out by hand, which is what
 * the organizer asked for. The only email this route sends is the receipt,
 * and only on the transition into PAID.
 *
 * **Both halves go in the trail**, in the transaction that writes them: a
 * status change names the order and what it moved from, and a remark records
 * what it said. This is the route an argument about a payment is traced back
 * through, so it is the one that most needs to say who.
 *
 * **Cancel order… on the Unpaid checkouts tab comes through here too**
 * (UNPAID_FOLLOWUP_PLAN.md Batch 2), with two extra fields. `reason` is why,
 * written into the status change's trail line, so the trail says why an order
 * was closed and not only that it was. `expectedStatus` is the status the
 * screen showed: a QRPh payment can land between the tab loading and the
 * button being pressed, and cancelling an order that has just been paid would
 * take a runner's money and drop their entry. When the order has moved, the
 * request is refused and nothing changes.
 *
 * **Leaving PAID needs a step-up token** (`stepUpToken`, action
 * `registration.leave-paid`, lib/step-up.ts), for every status it could leave
 * to. A payment correction asks for one only while the order is PAID, so
 * without this, PAID → PENDING (or PAID → CANCELLED → PENDING), a correction,
 * then back to PAID walks around it (Strix re-scan 6d50). No admin screen moves
 * an order out of PAID today; a button that does must mount `StepUpDialog`.
 *
 * **Reopening claims the reference again.** An EXPIRED or CANCELLED order let
 * go of its Transaction No. (lib/payment-reference.ts R3), so moving it back
 * to PENDING, PAID or REFUNDED runs `claimReference`, and is refused with the
 * holder's reference when another live payment took it meanwhile.
 *
 * **Paid to** (PAYMENT_CHANNELS_PLAN.md D2, Batch 3): validating a bank
 * transfer may send `paidTo`, the account the proof shows the money went into,
 * to confirm or correct the runner's pick. It must name one of the event's
 * accounts (`asPaidTo`); blank keeps what is stored. Sent with anything other
 * than validating a bank transfer, it is refused. A later change of account is
 * *Correct Payment*'s (lib/payment-correction.ts), including tagging an
 * order that never had one.
 */

import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { can, getActor } from '@/lib/actor';
import { changedFields, recordAudit, type AuditEntry } from '@/lib/audit';
import { getSignedInUser } from '@/lib/signed-in-user';
import { deliverConfirmationEmail } from '@/lib/email-delivery';
import { releaseRedemption } from '@/lib/pending-expiry';
import { SLOT_HOLDING_STATUSES, SlotsUnavailableError, reserveSlots } from '@/lib/registration-gate';
import { AddOnStockError, retakeAddOnStock } from '@/lib/add-on-stock';
import { EMAIL_RUNNER_INCLUDE } from '@/lib/email';
import { ACTIVE_REFUND_STATUSES } from '@/lib/refund';
import { consumeStepUp } from '@/lib/step-up';
import { asPaidTo, normalizePaidTo } from '@/lib/payment-channel';
import { isBankTransfer } from '@/lib/registration-codes';
import {
  REFERENCE_INDEX_REFUSED,
  ReferenceInUseError,
  claimReference,
  isReferenceIndexViolation,
  orderHoldsReference,
} from '@/lib/payment-reference';
import { findLiveMatches, lockRunnersInEvent, type LiveMatch } from '@/lib/runner-match';
import { lockEventRow } from '@/lib/registration-gate';

/**
 * The statuses an organizer may set from the admin. Guarded rather than
 * trusted, like every other coded column in the schema (PROJECT_GUIDE §9): an
 * unrecognised string here would sit in the column forever and quietly drop
 * the row out of the slot count, which reads PAID and PENDING only.
 *
 * EXPIRED is listed because it is a status this app can hold, and a vocabulary
 * that refuses a value already in the column would make an organizer unable to
 * put a row back the way they found it. It is normally written by the sweep in
 * lib/pending-expiry.ts rather than by hand — and setting it here is not the
 * same act: the sweep also hands back the promo redemption that order took,
 * which setting EXPIRED here does not. Cancelling an order an organizer
 * decided about is what CANCELLED is for, and **PENDING → CANCELLED hands the
 * promo back** the same way the sweep does (`releaseRedemption`,
 * UNPAID_ORDERS_PLAN.md Batch 5). Cancelling from any other status hands
 * nothing back: a PAID order's refund is settled by a person, and an EXPIRED
 * one already gave its promo back when it expired.
 *
 * **Back into PAID or PENDING takes the slot again.** An order that holds none
 * (EXPIRED, CANCELLED, REFUNDED — anything outside SLOT_HOLDING_STATUSES)
 * gave its slot back, so moving it back — validating a bank transfer whose
 * seven days ran out (`BANK_TRANSFER_EXPIRY_DAYS`), reinstating an online
 * order PayMongo turned out to have paid, or undoing a cancellation — goes
 * through `reserveSlots` under the same lock checkout takes, and is refused
 * when the race has refilled (Strix vuln-0001, run 9cda).
 * The promo is **not** spent again: the runner already paid the discounted
 * price, and refusing them because the code has since run out would be worse
 * than one voucher counting once less than it was used.
 */
const ALLOWED_STATUSES = ['PAID', 'PENDING', 'CANCELLED', 'REFUNDED', 'EXPIRED'] as const;

/** Long enough for "Other" in a staff member's own words; one trail line. */
const REASON_MAX = 200;

/** The order moved before the cancel landed (`expectedStatus`). */
class StatusMoved extends Error {}

/**
 * The order has a runner refund on it (REFUND_PLAN.md). Those rows are counted
 * only while the order is PAID, so moving it would drop or restore the runner's
 * money behind the refund's back, and moving it back to PAID would send a
 * receipt for a runner who was refunded (trap 4).
 */
class HasRunnerRefunds extends Error {}

/** Leaving PAID without a fresh, unspent confirmation for this order. */
class StepUpRefused extends Error {}

/**
 * Moving into PAID while the same runners (lib/runner-match.ts M1) are already
 * on another live order, without `confirmDuplicate: true`. The 20 Nov double
 * registration attached the first order's QRPh receipt as its bank-transfer
 * proof; validating it would have counted one payment twice. Staff may still
 * go ahead (a genuine second entry, a family sharing a name), and the trail
 * records that they did.
 */
class PossibleDuplicate extends Error {
  constructor(readonly matches: LiveMatch[]) {
    super('possibleDuplicate');
  }
}

const STEP_UP_REFUSED = "Confirm it's you again. Moving a paid order out of paid needs a fresh confirmation.";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await getActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { status, remarks, reason: rawReason, expectedStatus, stepUpToken, paidTo: rawPaidTo } = body;
    const confirmDuplicate = body.confirmDuplicate === true;

    // Two independent edits down one route: a status change, a remark, or
    // both. Requiring one of them means an empty body cannot silently stamp a
    // "remarks cleared by" line onto a registration nobody touched.
    const wantsStatus = status !== undefined;
    const wantsRemarks = remarks !== undefined;
    if (!wantsStatus && !wantsRemarks) {
      return NextResponse.json(
        { error: 'Nothing to update. Send a status, remarks, or both.' },
        { status: 400 }
      );
    }

    if (wantsStatus && !ALLOWED_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: `Unknown status "${status}".` },
        { status: 400 }
      );
    }

    if (rawReason !== undefined && rawReason !== null && typeof rawReason !== 'string') {
      return NextResponse.json({ error: 'The reason must be text.' }, { status: 400 });
    }
    const reason = (rawReason ?? '').trim();
    // Every cancel says why (owner, 2026-11-24): the trail is where staff
    // later look for it, and both Cancel Order… dialogs already require one.
    if (wantsStatus && status === 'CANCELLED' && !reason) {
      return NextResponse.json(
        { error: 'Say why the order is being cancelled.', field: 'reason' },
        { status: 400 }
      );
    }
    if (reason.length > REASON_MAX) {
      return NextResponse.json(
        { error: `Keep the reason to ${REASON_MAX} characters. It is ${reason.length} now.` },
        { status: 400 }
      );
    }

    const existing = await prisma.registration.findUnique({
      where: { id },
      include: { event: { select: { organizerId: true, multiCategory: true, bankAccounts: { select: { bankName: true } } } } },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 });
    }

    // Scoped to the actor's own organizer, and for a STAFF member to a race
    // where their role covers what was sent: settling an order and writing a
    // note about it are separate permissions (lib/permissions.ts). A refusal
    // reads exactly like a missing order, so an id cannot be confirmed by
    // probing (Strix vuln-0001, 2026-10-15).
    const reach = { organizerId: existing.event.organizerId, eventId: existing.eventId };
    if (
      (wantsStatus && !can(actor, 'registration:validate', reach)) ||
      (wantsRemarks && !can(actor, 'registration:remark', reach))
    ) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 });
    }

    if (wantsStatus && expectedStatus !== undefined && existing.status !== expectedStatus) {
      return NextResponse.json(
        {
          error: `${existing.orderRef} is ${existing.status.toLowerCase()} now, not ${String(expectedStatus).toLowerCase()}, so nothing was changed. Reload the page to see where it stands.`,
        },
        { status: 409 }
      );
    }

    // The account, only while validating a bank transfer (see the header).
    let paidTo: string | null = null;
    if (normalizePaidTo(rawPaidTo)) {
      const validating =
        wantsStatus && status === 'PAID' && existing.status !== 'PAID' && isBankTransfer(existing.paymentMethod);
      if (!validating) {
        return NextResponse.json(
          { error: 'Paid to is set only when validating a bank transfer. Use Correct Payment to change it later.', field: 'paidTo' },
          { status: 400 }
        );
      }
      paidTo = asPaidTo(rawPaidTo, existing.event.bankAccounts);
      if (!paidTo) {
        return NextResponse.json(
          { error: "Choose one of this race's accounts for Paid to.", field: 'paidTo' },
          { status: 400 }
        );
      }
    }

    const data: {
      status?: string;
      paidTo?: string;
      remarks?: string | null;
      remarksBy?: string | null;
      remarksAt?: Date | null;
    } = {};

    if (wantsStatus) data.status = status;
    if (paidTo && paidTo !== existing.paidTo) data.paidTo = paidTo;

    if (wantsRemarks) {
      const text = typeof remarks === 'string' ? remarks.trim() : '';
      // Deliberately not uppercased: this is the organizer's own prose about a
      // payment, not registrant data, and the uppercase rule stops at what a
      // runner typed about themselves (lib/text-case.ts).
      data.remarks = text || null;
      // Cleared together with the note. A "who wrote it" line left standing
      // over an empty remark claims someone said something they did not.
      if (text) {
        const user = await getSignedInUser();
        data.remarksBy = user?.name ?? null;
        data.remarksAt = new Date();
      } else {
        data.remarksBy = null;
        data.remarksAt = null;
      }
    }

    const updatedRegistration = await prisma.$transaction(async tx => {
      // Locked so a refund opened this instant cannot land after the count, and
      // read under the lock so an order paid a moment ago needs the token too.
      let lockedStatus: string | null = null;
      if (wantsStatus) {
        const [locked] = await tx.$queryRaw<{ status: string }[]>`
          SELECT "status" FROM "Registration" WHERE "id" = ${id} FOR UPDATE`;
        lockedStatus = locked?.status ?? null;
        if (locked && locked.status !== status) {
          const refunds = await tx.runnerRefund.count({
            where: { registrationId: id, status: { in: ACTIVE_REFUND_STATUSES } },
          });
          if (refunds > 0) throw new HasRunnerRefunds();
          // Spent in this transaction, so a refused move keeps the token.
          if (
            locked.status === 'PAID' &&
            !(await consumeStepUp(stepUpToken, { actor, action: 'registration.leave-paid', targetId: id }, tx))
          ) {
            throw new StepUpRefused();
          }
        }
      }

      // Back into a status that holds a reference (an expired or cancelled
      // order reopened): its Transaction No. must not be on another live
      // payment taken meanwhile (lib/payment-reference.ts R3). Claimed before
      // anything else is spent, and read under the lock taken above. Before
      // the runner locks below, the order checkout takes them in (placeOrder).
      let reclaimedRef: { transactionRef: string | null } | null = null;
      if (wantsStatus && !orderHoldsReference(lockedStatus ?? existing.status) && orderHoldsReference(status)) {
        reclaimedRef = {
          transactionRef: await claimReference(tx, existing.transactionNumber, { except: { kind: 'order', id } }),
        };
      }

      // Same runners already on another live order (PossibleDuplicate),
      // whenever this move makes the order live (lib/runner-match.ts M2):
      // validating, or reopening a bank transfer as PENDING. Under the runner
      // locks checkout takes (lockRunnersInEvent), so a checkout and this
      // validation for the same runner cannot both pass. The event's row lock
      // only, not the sign-up gate: a paused or closed race still takes the
      // slips of orders already in it.
      let duplicateOf: LiveMatch[] = [];
      const from = lockedStatus ?? existing.status;
      const becomesLive =
        (status === 'PAID' && from !== 'PAID') ||
        (status === 'PENDING' && from !== 'PENDING' && isBankTransfer(existing.paymentMethod));
      if (wantsStatus && becomesLive) {
        await lockEventRow(tx, existing.eventId);
        const runners = await tx.runner.findMany({
          where: { registrationId: id, deletedAt: null },
          select: { firstName: true, lastName: true, birthdate: true, categoryId: true },
        });
        await lockRunnersInEvent(tx, existing.eventId, runners);
        // M6: on a multi-category event the same person in another category
        // is a second package, not a duplicate.
        const matches = await findLiveMatches(tx, existing.eventId, runners, {
          excludeRegistrationId: id,
          perCategory: existing.event.multiCategory,
        });
        const seen = new Map<string, LiveMatch>();
        for (const list of matches.values()) for (const m of list) seen.set(m.registrationId, m);
        duplicateOf = [...seen.values()].sort((a, b) => a.orderRef.localeCompare(b.orderRef));
        if (duplicateOf.length > 0 && !confirmDuplicate) throw new PossibleDuplicate(duplicateOf);
      }

      // Claimed with the same conditional write the sweep uses, so an order
      // the sweep or a payment moved first is not handed back twice.
      let promoReleased = false;
      if (wantsStatus && status === 'CANCELLED' && existing.status === 'PENDING') {
        const claim = await tx.registration.updateMany({
          where: { id, status: 'PENDING' },
          data: { status: 'CANCELLED' },
        });
        // Paid or swept in the moment since the read above. Without an
        // expected status this keeps the old behaviour and the update below
        // writes CANCELLED anyway; with one, the screen was wrong and the
        // cancel stops here.
        if (claim.count === 0 && expectedStatus !== undefined) throw new StatusMoved();
        if (claim.count === 1) {
          promoReleased = await releaseRedemption(tx, {
            id,
            orderRef: existing.orderRef,
            promoCode: existing.promoCode,
            combinedPromoCode: existing.combinedPromoCode,
            event: existing.event,
            runners: await tx.runner.findMany({
              where: { registrationId: id, deletedAt: null },
              select: { categoryId: true, promoPrice: true },
            }),
          });
        }
      }

      // This order gave its slot back (expired, cancelled or refunded). Taking
      // it again is the same locked count checkout makes, so validating a late
      // slip or undoing a cancellation cannot oversell a race that has refilled,
      // nor an add-on whose last pieces sold in the meantime.
      const holdsSlot = (s: string) => (SLOT_HOLDING_STATUSES as readonly string[]).includes(s);
      if (wantsStatus && !holdsSlot(existing.status) && holdsSlot(status)) {
        const categories = await tx.category.findMany({
          where: { eventId: existing.eventId },
          select: { id: true, name: true, slotLimit: true, groupSize: true },
        });
        const runners = await tx.runner.findMany({
          where: { registrationId: id, deletedAt: null },
          select: { categoryId: true },
        });
        // allowClosed: this runner was already in the option when it closed.
        await reserveSlots(tx, categories, runners, { allowClosed: true });
        await retakeAddOnStock(tx, id);
      }

      const updated = await tx.registration.update({
        where: { id },
        data: { ...data, ...reclaimedRef },
      });

      const entries: AuditEntry[] = [];
      const trail = {
        entityType: 'Registration' as const,
        entityId: id,
        eventId: existing.eventId,
        organizerId: existing.event.organizerId,
      };

      if (wantsStatus && existing.status !== updated.status) {
        const paidToChanged = data.paidTo !== undefined;
        entries.push({
          ...trail,
          action: 'registration.status.changed',
          summary: `Marked ${existing.orderRef} as ${updated.status} (was ${existing.status}).${
            reason ? ` Reason: ${reason.replace(/[.!?]+$/, '')}.` : ''
          }${
            paidToChanged
              ? existing.paidTo
                ? ` Paid to changed from ${existing.paidTo} to ${updated.paidTo}.`
                : ` Paid to ${updated.paidTo}.`
              : ''
          }${
            duplicateOf.length > 0
              ? ` Confirmed despite the same runners on ${duplicateOf.map((m) => `${m.orderRef} (${m.status})`).join(', ')}.`
              : ''
          }${
            promoReleased
              ? ` Promo ${[existing.promoCode, existing.combinedPromoCode].filter(Boolean).join(' + ')} handed back.`
              : ''
          }`,
          changes: {
            status: [existing.status, updated.status],
            ...(reason ? { reason } : {}),
            ...(paidToChanged ? { paidTo: [existing.paidTo, updated.paidTo] } : {}),
            ...(duplicateOf.length > 0 ? { confirmedDuplicateOf: duplicateOf.map((m) => m.orderRef).join(', ') } : {}),
          },
        });
      }

      if (wantsRemarks) {
        const changes = changedFields(existing, updated, ['remarks']);
        if (Object.keys(changes).length > 0) {
          entries.push({
            ...trail,
            action: 'registration.remarks.changed',
            summary: !updated.remarks
              ? `Cleared the remarks on ${existing.orderRef}.`
              : existing.remarks
                ? `Rewrote the remarks on ${existing.orderRef}.`
                : `Added remarks to ${existing.orderRef}.`,
            changes,
          });
        }
      }

      await recordAudit(tx, actor, entries);
      return updated;
    });

    // Manual (bank transfer) registrations only reach PAID here, once an admin
    // checks the proof — the online flow's equivalent moment is the PayMongo
    // webhook, which sends the same email from there instead. Sent on the
    // transition only: a second PATCH that changes just the remarks must not
    // send the runner a second receipt.
    if (wantsStatus && status === 'PAID' && existing.status !== 'PAID') {
      const full = await prisma.registration.findUnique({
        where: { id },
        include: {
          event: true,
          // A runner removed from the order is not on the receipt.
          runners: { where: { deletedAt: null }, include: EMAIL_RUNNER_INCLUDE },
        },
      });
      if (full) await deliverConfirmationEmail(full);
    }

    // Who just moved the status, for the registrant modal's "Validated by"
    // line — the same name the trail entry above snapshotted, so the screen
    // and the trail cannot disagree about who did it.
    const statusChange =
      wantsStatus && existing.status !== updatedRegistration.status
        ? {
            by: actor.name,
            at: new Date().toISOString(),
            from: existing.status,
            to: updatedRegistration.status,
            reason: reason || null,
          }
        : null;

    return NextResponse.json({ success: true, registration: updatedRegistration, statusChange });
  } catch (error: any) {
    // Staff are asked first; the client re-sends with confirmDuplicate.
    if (error instanceof PossibleDuplicate) {
      return NextResponse.json(
        {
          error: `The same runners are on ${error.matches.map((m) => `${m.orderRef} (${m.status})`).join(', ')}.`,
          code: 'possibleDuplicate',
          matches: error.matches.map((m) => ({ orderRef: m.orderRef, status: m.status })),
        },
        { status: 409 }
      );
    }
    if (error instanceof StepUpRefused) {
      return NextResponse.json({ error: STEP_UP_REFUSED }, { status: 403 });
    }
    if (error instanceof HasRunnerRefunds) {
      return NextResponse.json(
        { error: 'This order has a refunded runner, so its status cannot be changed. Void the refund first if it was a mistake.' },
        { status: 409 }
      );
    }
    // Reopening it would put its reference on two live payments.
    if (error instanceof ReferenceInUseError) {
      return NextResponse.json(error.staffBody(), { status: 409 });
    }
    if (isReferenceIndexViolation(error)) {
      return NextResponse.json({ error: REFERENCE_INDEX_REFUSED }, { status: 409 });
    }
    if (error instanceof StatusMoved) {
      return NextResponse.json(
        { error: 'The order changed while you were cancelling it, so nothing was changed. Reload the page to see where it stands.' },
        { status: 409 }
      );
    }
    // The runner-facing wording in the error ("go back to step 1") is for a
    // checkout, so the organizer gets their own. An add-on short of stock is
    // a SlotsUnavailableError too, so it is caught first: the race may have
    // room, and staff need to know which item ran out.
    if (error instanceof AddOnStockError) {
      return NextResponse.json(
        {
          error: `${
            error.left === 0
              ? `${error.item} has sold out`
              : `Only ${error.left} ${error.item} ${error.left === 1 ? 'is' : 'are'} left and this order has ${error.wanted}`
          }, so nothing was changed. This order gave its pieces back when it expired or was cancelled, and they sold in the meantime. Raise that add-on's stock to make room, or refund the runner.`,
        },
        { status: 409 }
      );
    }
    if (error instanceof SlotsUnavailableError) {
      return NextResponse.json(
        {
          error:
            'This order gave its slot back when it expired or was cancelled, and the race has no room to take it again, so nothing was changed. Raise the slot limit to make room, or refund the runner.',
        },
        { status: 409 }
      );
    }
    console.error('Error updating registration:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    );
  }
}

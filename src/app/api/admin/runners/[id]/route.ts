import { NextResponse } from 'next/server';
import { asRunnerCommunity } from '@/lib/running-community';
import { recordWriteInCommunities } from '@/lib/running-community-store';
import { emailAddressError, normalizeEmailAddress } from '@/lib/email-address';
import {
  optionalUpperCaseForStorage,
  upperCaseForStorage,
} from '@/lib/text-case';
import db from '@/lib/db';
import { can, getActor } from '@/lib/actor';
import {
  SENSITIVE_RUNNER_FIELDS,
  changedFields,
  listFields,
  recordAudit,
} from '@/lib/audit';
import { runnerRef } from '@/lib/order-ref';
import { asGuardianRelationship, birthdateError } from '@/lib/minor-consent';
import {
  RUNNER_ADDRESS_FIELDS,
  RUNNER_ADDRESS_LABELS,
  runnerAddressProblems,
  storedRunnerAddress,
  type RunnerAddress,
} from '@/lib/runner-address';
import { cancelEmptiedOrders, emptiedOrderAudit } from '@/lib/pending-expiry';
import { partedCoupleError } from '@/lib/category-group';
import { personKey } from '@/lib/multi-category';

/**
 * Editing and removing one runner on an order.
 *
 * **Removal is soft.** It used to be a hard DELETE, which is half a trail: an
 * audit row saying a runner was deleted, with nothing left to look at. The row
 * now keeps its data and gains `deletedAt` / `deletedById`, and every read a
 * person sees filters it out — see Runner.deletedAt in the schema.
 *
 * **Removing the last runner of a PENDING order cancels the order** in the
 * same transaction and hands back its promo (`cancelEmptiedOrders`), so an
 * empty order never sits in the queue holding a slot. A PAID order is left for
 * a person to settle (UNPAID_ORDERS_PLAN.md Batch 5).
 *
 * **On a multi-category event an edit follows the person** (lib/multi-category.ts):
 * one runner with three medals is three rows, and a name or birthdate corrected
 * on one alone would split them into two people. What staff changed is written
 * to every row that person holds on the order, all but the shirt size, which
 * is each item's own.
 *
 * **Half a couple is never removed** (COUPLE_CATEGORY_PLAN.md D11): one
 * partner alone is refused here, and both go together through `bulk-delete`.
 * Replacing a partner is an edit of their details, which stays allowed.
 */

/** The columns an organizer can edit, in the order the trail lists them. */
const EDITABLE_FIELDS = [
  'firstName',
  'lastName',
  'email',
  'phone',
  'gender',
  'birthdate',
  'singletSize',
  'emergencyContactName',
  'emergencyContactPhone',
  'medicalConditions',
  'runningCommunity',
  'guardianName',
  'guardianRelationship',
  'addressStreet',
  'addressBarangay',
  'addressCity',
  'addressProvince',
] as const;

/** The runner, its order and how many live runners that order holds. */
async function findLiveRunner(id: string) {
  return db.runner.findFirst({
    where: { id, deletedAt: null },
    include: {
      registration: {
        select: {
          id: true,
          orderRef: true,
          eventId: true,
          event: { select: { organizerId: true, multiCategory: true } },
          _count: { select: { runners: { where: { deletedAt: null } } } },
        },
      },
    },
  });
}

/** Everything staff may edit that belongs to the person rather than to one item. */
const PERSON_FIELDS = EDITABLE_FIELDS.filter(field => field !== 'singletSize');

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    // Verify the actor may edit runners on the event this one belongs to
    const runner = await findLiveRunner(id);

    if (!runner) {
      return NextResponse.json({ error: 'Runner not found' }, { status: 404 });
    }

    const reach = {
      organizerId: runner.registration.event.organizerId,
      eventId: runner.registration.eventId,
    };
    // A refusal reads exactly like a missing runner, so an id cannot be confirmed.
    if (!can(actor, 'registration:edit', reach)) {
      return NextResponse.json({ error: 'Runner not found' }, { status: 404 });
    }

    const {
      firstName,
      lastName,
      email,
      phone,
      gender,
      birthdate,
      singletSize,
      emergencyContactName,
      emergencyContactPhone,
      medicalConditions,
      runningCommunity,
      guardianName,
      guardianRelationship,
    } = body;

    // The address every email about this order goes to. An organizer fixing a
    // typo is the one person who can *repair* a registration Resend refused to
    // deliver to, so this is the last door that must not let a broken one
    // through — the modal's own `type="email"` only speaks for a browser that
    // submitted the form. See lib/email-address.ts.
    const emailProblem = emailAddressError(email);
    if (emailProblem) {
      return NextResponse.json({ error: emailProblem }, { status: 400 });
    }

    // The checkout routes refuse a future birthdate, so this door does too —
    // a rule enforced at one entrance can still be written past at another.
    // Blank is left alone: rows from before the field was required may have
    // none, and fixing a phone number must not demand one.
    if (typeof birthdate === 'string' && birthdate.trim() !== '') {
      const birthdateProblem = birthdateError(birthdate);
      if (birthdateProblem) {
        return NextResponse.json({ error: birthdateProblem }, { status: 400 });
      }
    }

    // The guardian (GUARDIAN_CONSENT_PLAN.md Batch 4). Staff may correct the
    // name and the relationship; `guardianConsentAt` is never written here,
    // because it records when the guardian agreed through the form and a
    // correction by staff is not that. Neither is required, even when the
    // birthdate makes the runner a minor: the modal warns, and the consent is
    // signed on paper at kit claiming. A body without the keys (an older
    // client) leaves both columns alone.
    const touchesGuardian = 'guardianName' in body || 'guardianRelationship' in body;
    let guardian: { guardianName: string | null; guardianRelationship: string | null } | null = null;
    if (touchesGuardian) {
      const hasRelationship =
        typeof guardianRelationship === 'string' && guardianRelationship.trim() !== '';
      const relationship = asGuardianRelationship(guardianRelationship);
      if (hasRelationship && !relationship) {
        return NextResponse.json({ error: 'Select a relationship' }, { status: 400 });
      }
      const name = optionalUpperCaseForStorage(guardianName);
      // A relationship with nobody named is not a guardian on file, so
      // clearing the name clears both.
      guardian = {
        guardianName: name,
        guardianRelationship: name ? relationship : null,
      };
    }

    // The home address (RUNNER_ADDRESS_PLAN.md Batch 3). Optional here, as
    // the birthdate is: rows from before it was collected have none, and
    // fixing a phone number must not demand one. All four blank clears it;
    // anything else must be the whole address, held to the wizard's bar and
    // stored the way the checkout routes store it. A body without the keys
    // (an older client) leaves the columns alone.
    let address: { [K in keyof RunnerAddress]: string | null } | null = null;
    if (RUNNER_ADDRESS_FIELDS.some(field => field in body)) {
      const given = RUNNER_ADDRESS_FIELDS.some(
        field => typeof body[field] === 'string' && body[field].trim() !== '',
      );
      if (given) {
        const problems = runnerAddressProblems(body);
        const field = RUNNER_ADDRESS_FIELDS.find(f => problems[f]);
        if (field) {
          return NextResponse.json(
            { error: `Home address — ${RUNNER_ADDRESS_LABELS[field]}: ${problems[field]!.toLowerCase()}` },
            { status: 400 },
          );
        }
        address = storedRunnerAddress(body);
      } else {
        address = { addressProvince: null, addressCity: null, addressBarangay: null, addressStreet: null };
      }
    }

    const data = {
      // Registrant text is stored uppercase, exactly as the wizards store it
      // (lib/text-case.ts) — an organizer fixing a typo must not be the one
      // row in the export that reads differently. Email is only trimmed: its
      // local part is case-sensitive on some mail servers, while a stray space
      // is enough on its own to stop a send.
      firstName: upperCaseForStorage(firstName),
      lastName: upperCaseForStorage(lastName),
      email: normalizeEmailAddress(email),
      phone,
      gender: upperCaseForStorage(gender),
      birthdate,
      singletSize,
      emergencyContactName: upperCaseForStorage(emergencyContactName),
      emergencyContactPhone,
      medicalConditions: optionalUpperCaseForStorage(medicalConditions),
      // Blank clears back to the default rather than storing an empty
      // string, so a club tally still adds up to the head count.
      runningCommunity: asRunnerCommunity(runningCommunity),
      ...(guardian ?? {}),
      ...(address ?? {}),
    };

    const { updatedRunner, samePerson } = await db.$transaction(async tx => {
      // The person's other rows on this order, matched on who they were before
      // the edit; none on an ordinary event, where a row is a runner.
      const others = runner.registration.event.multiCategory
        ? (
            await tx.runner.findMany({
              where: { registrationId: runner.registration.id, deletedAt: null, id: { not: id } },
              select: { id: true, runnerNo: true, firstName: true, lastName: true, birthdate: true },
            })
          ).filter(other => personKey(other) === personKey(runner))
        : [];

      const updated = await tx.runner.update({
        where: { id },
        data,
        include: {
          category: true // To match the return type expected by UI
        }
      });

      // Birthdate, emergency contact and medical notes are recorded as having
      // changed, never with their values — the trail must not become a second
      // copy of the registrants table.
      const changes = changedFields(runner, updated, EDITABLE_FIELDS, SENSITIVE_RUNNER_FIELDS);

      // Only what this edit changed, so the trail's one line is true of every
      // row and nothing else on them is overwritten unrecorded.
      const personChanges = Object.fromEntries(
        PERSON_FIELDS.filter(field => field in changes).map(field => [field, updated[field]]),
      );
      const otherIds = others.map(other => other.id);
      const follows = otherIds.length > 0 && Object.keys(personChanges).length > 0;
      if (follows) {
        await tx.runner.updateMany({ where: { id: { in: otherIds } }, data: personChanges });
      }

      if (Object.keys(changes).length > 0) {
        const ref = runnerRef(
          runner.registration.orderRef,
          runner.runnerNo,
          runner.registration._count.runners,
        );
        await recordAudit(tx, actor, {
          action: 'runner.updated',
          entityType: 'Runner',
          entityId: id,
          eventId: runner.registration.eventId,
          organizerId: runner.registration.event.organizerId,
          summary: `Edited runner ${updated.firstName} ${updated.lastName} (${ref}): ${listFields(Object.keys(changes))}${
            follows ? `, on all ${otherIds.length + 1} of their items` : ''
          }.`,
          changes,
        });
      }

      // **The order's contact address follows runner 1's.**
      //
      // Every email about a registration is addressed to
      // `Registration.customerEmail`, and that column is written once, at
      // checkout, from the first runner's email. Editing the runner alone
      // therefore fixed the list and not the mail: an order whose address
      // Resend had already refused stayed unreachable no matter how many times
      // an organizer corrected the typo, because nothing in the app has ever
      // been able to write that column a second time.
      //
      // Synced unconditionally rather than only when the email changed, so
      // re-saving a runner is enough to repair an order whose contact address
      // drifted out of step before this existed.
      if (updated.runnerNo === 1 || (follows && others.some(other => other.runnerNo === 1))) {
        await tx.registration.update({
          where: { id: runner.registration.id },
          data: { customerEmail: updated.email },
        });
      }

      return {
        updatedRunner: updated,
        samePerson: follows ? await tx.runner.findMany({ where: { id: { in: otherIds } } }) : [],
      };
    });

    // A club staff typed that is not on the list goes to the Communities
    // review queue, as a runner's write-in does at checkout. Only when the
    // club changed; never throws (running-community-store.ts).
    if (updatedRunner.runningCommunity !== runner.runningCommunity) {
      await recordWriteInCommunities([updatedRunner]);
    }

    // The rows that followed ride along, so the open list shows them too.
    return NextResponse.json({ ...updatedRunner, samePerson });
  } catch (error: any) {
    console.error('Update runner error:', error);
    return NextResponse.json({ error: 'Failed to update runner', details: error.message }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const runner = await findLiveRunner(id);

    if (!runner) {
      return NextResponse.json({ error: 'Runner not found' }, { status: 404 });
    }

    const reach = {
      organizerId: runner.registration.event.organizerId,
      eventId: runner.registration.eventId,
    };
    // A refusal reads exactly like a missing runner, so an id cannot be confirmed.
    if (!can(actor, 'registration:delete', reach)) {
      return NextResponse.json({ error: 'Runner not found' }, { status: 404 });
    }

    const orderRunners = await db.runner.findMany({
      where: { registrationId: runner.registrationId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, category: { select: { id: true, groupSize: true } } },
    });
    const parted = partedCoupleError([orderRunners], new Set([id]));
    if (parted) return NextResponse.json({ error: parted }, { status: 409 });

    const ref = runnerRef(
      runner.registration.orderRef,
      runner.runnerNo,
      runner.registration._count.runners,
    );

    const cancelled = await db.$transaction(async tx => {
      await tx.runner.update({
        where: { id },
        data: { deletedAt: new Date(), deletedById: actor.id },
      });
      const emptied = await cancelEmptiedOrders(tx, [
        { registrationId: runner.registrationId, categoryId: runner.categoryId, promoPrice: runner.promoPrice },
      ]);
      await recordAudit(tx, actor, [
        {
          action: 'runner.deleted',
          entityType: 'Runner',
          entityId: id,
          eventId: runner.registration.eventId,
          organizerId: runner.registration.event.organizerId,
          summary: `Deleted runner ${runner.firstName} ${runner.lastName} (${ref}) from order ${runner.registration.orderRef}.`,
        },
        ...emptied.map(order => emptiedOrderAudit(order, reach)),
      ]);
      return emptied;
    });

    return NextResponse.json({ success: true, cancelledOrders: cancelled.map(order => order.orderRef) });
  } catch (error: any) {
    console.error('Delete runner error:', error);
    return NextResponse.json({ error: 'Failed to delete runner', details: error.message }, { status: 500 });
  }
}

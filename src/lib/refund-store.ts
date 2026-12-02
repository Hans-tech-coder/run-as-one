/**
 * **The only writer of a runner refund** (REFUND_PLAN.md): opening one, recording
 * it paid, voiding it. The rule it applies lives in `refund.ts`; this holds the
 * locks and keeps the money row, the runner and the promo in one transaction.
 *
 * **A couple moves as one** (COUPLE_CATEGORY_PLAN.md D11): opening, recording
 * and voiding each act on both partners' rows in that one transaction, at one
 * couple total, and a call naming only one of them is refused.
 *
 * **Lock order is event (`FOR SHARE`), then the order (`FOR UPDATE`).** Locking
 * the order is what makes "is this the last runner" and the split safe when two
 * runners of one group are refunded in the same second.
 *
 * **Opening a refund soft-deletes the runner**, and the existing `deletedAt`
 * filters free the slot and the add-on stock, so no count is touched by hand.
 * **A void puts back exactly what opening took** through the same locked counts
 * checkout uses, and is refused when the race has refilled.
 */

import { Prisma } from '@prisma/client';
import prisma from './db';
import type { Actor } from './actor';
import { recordAudit } from './audit';
import { retakeAddOnStock } from './add-on-stock';
import { runnerRef } from './order-ref';
import { lockEventRow, reserveSlots } from './registration-gate';
import { formatPesos } from './money';
import {
  MAX_APPROVER_NAME,
  MAX_REFUND_REASON,
  MAX_REFUND_REFERENCE,
  REFUND_PAID_BY_LABELS,
  REFUND_STATUSES,
  asRefundPaidBy,
  readEntryAmount,
  refundTotal,
  type RefundPaidBy,
} from './refund';
import { handBackPromos, retakePromos, type PromoHandBack } from './refund-promos';
import { ORDER_READ, blockedBy, refundGroup, refundNames, refundParty, type OrderRead, type RefundGroup, type Tx } from './refund-read';
import { consumeStepUp } from './step-up';
import { isCalendarDay, today } from './event-schedule';

/** Refused with a sentence the screen shows as it is, under `field` when it has one. */
export class RefundRefused extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly field?: string,
  ) {
    super(message);
  }
}

const STEP_UP_REFUSED = "Confirm it's you again. A refund needs a fresh confirmation.";

export type RefundForm = {
  reason: unknown;
  approverName: unknown;
  approvedOn: unknown;
  paidBy: unknown;
  entryAmount: unknown;
};

/** The form's text fields, each refusal under its own field. No proof yet. */
export function readRefundForm(form: RefundForm, now: Date = new Date()): {
  reason: string;
  approverName: string;
  approvedOn: string;
  paidBy: RefundPaidBy;
} {
  const reason = typeof form.reason === 'string' ? form.reason.trim() : '';
  if (!reason) throw new RefundRefused('Say why this runner is being refunded.', 400, 'reason');
  if (reason.length > MAX_REFUND_REASON) {
    throw new RefundRefused(`Keep the reason to ${MAX_REFUND_REASON} characters.`, 400, 'reason');
  }
  const approverName = typeof form.approverName === 'string' ? form.approverName.trim() : '';
  if (!approverName) throw new RefundRefused('Enter who approved this for the organizer.', 400, 'approverName');
  if (approverName.length > MAX_APPROVER_NAME) {
    throw new RefundRefused(`Keep the name to ${MAX_APPROVER_NAME} characters.`, 400, 'approverName');
  }
  const approvedOn = typeof form.approvedOn === 'string' ? form.approvedOn.trim() : '';
  if (!isCalendarDay(approvedOn)) throw new RefundRefused('Enter the day it was approved.', 400, 'approvedOn');
  if (approvedOn > today(now)) throw new RefundRefused('The approval date cannot be in the future.', 400, 'approvedOn');
  const paidBy = asRefundPaidBy(form.paidBy);
  if (!paidBy) throw new RefundRefused('Choose who pays the runner.', 400, 'paidBy');
  return { reason, approverName, approvedOn, paidBy };
}

export function readRefundReference(raw: unknown, required: boolean): string | null {
  const reference = typeof raw === 'string' ? raw.trim() : '';
  if (!reference) {
    if (required) throw new RefundRefused('Enter the GCash or bank reference the refund was sent under.', 400, 'reference');
    return null;
  }
  if (reference.length > MAX_REFUND_REFERENCE) {
    throw new RefundRefused(`Keep the reference to ${MAX_REFUND_REFERENCE} characters.`, 400, 'reference');
  }
  return reference;
}

/** The order read under its lock, so nothing below races another refund. */
async function lockOrder(tx: Tx, registrationId: string, eventId: string): Promise<OrderRead> {
  await lockEventRow(tx, eventId);
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Registration" WHERE "id" = ${registrationId} FOR UPDATE`);
  const order = await tx.registration.findUnique({ where: { id: registrationId }, include: ORDER_READ });
  if (!order) throw new RefundRefused('Runner not found', 404);
  return order;
}

export type CreateRefundInput = {
  actor: Actor;
  runnerId: string;
  /** The partner the screen showed, for a couple. Anything else is refused. */
  partnerId: unknown;
  form: RefundForm;
  approvalProof: string;
  stepUpToken: string | undefined;
  expectedStatus: unknown;
};

export async function createRefund(input: CreateRefundInput) {
  const { actor, runnerId, partnerId, form, approvalProof, stepUpToken, expectedStatus } = input;
  const fields = readRefundForm(form);
  const runnerRow = await prisma.runner.findUnique({
    where: { id: runnerId },
    select: { registrationId: true, registration: { select: { eventId: true } } },
  });
  if (!runnerRow) throw new RefundRefused('Runner not found', 404);

  return prisma.$transaction(async tx => {
    const order = await lockOrder(tx, runnerRow.registrationId, runnerRow.registration.eventId);
    const party = refundParty(order, runnerId);
    if (!party) throw new RefundRefused('This runner has already been refunded or removed.', 409);
    if (order.status !== 'PAID') throw new RefundRefused('Only a paid order can be refunded.', 409);
    if (expectedStatus !== undefined && expectedStatus !== order.status) {
      throw new RefundRefused('This order changed while you were refunding. Reload the page to see where it stands.', 409);
    }
    const { members, total: quote } = party;
    const partner = members.find(member => member.runner.id !== runnerId)?.runner ?? null;
    if ((partner?.id ?? null) !== (partnerId || null)) {
      throw new RefundRefused(
        partner
          ? `${refundNames(members.map(member => member.runner))} are registered as a couple, so both are refunded together. Reload the page and refund them again.`
          : 'This order changed while you were refunding. Reload the page to see where it stands.',
        409,
      );
    }
    if (!(await consumeStepUp(stepUpToken, { actor, action: 'runner.refund', targetId: runnerId }, tx))) {
      throw new RefundRefused(STEP_UP_REFUSED, 403);
    }
    const blocked = await blockedBy(tx, members.map(member => member.runner.id), order.id, quote.priceUnclear);
    if (blocked) throw new RefundRefused(blocked, 409);
    const entry = readEntryAmount(form.entryAmount, quote);
    if (entry.value === null) throw new RefundRefused(entry.error ?? 'Check the amount.', 400, 'entryAmount');

    const now = new Date();
    let live = order.runners.filter(r => !r.deletedAt).length;
    const total = refundTotal(entry.value, quote);
    const opened: { id: string; amount: number }[] = [];

    for (const { runner, quote: own } of members) {
      // A couple's total is never lowered (it has no Buy X get Y), so each
      // partner's row is their own split.
      const entryAmount = members.length > 1 ? own.suggestedAmount : entry.value;
      const handedBack = await handBackPromos(tx, order, runner, own, live === 1, now);
      const amount = refundTotal(entryAmount, own);

      const data = {
        eventId: order.eventId,
        registrationId: order.id,
        entryAmount,
        suggestedAmount: own.suggestedAmount,
        discountShare: own.discountShare,
        combinedDiscountShare: own.combinedDiscountShare,
        addOnOrganizerAmount: own.addOnOrganizerAmount,
        addOnRunAsOneAmount: own.addOnRunAsOneAmount,
        amount,
        status: REFUND_STATUSES.REFUND_DUE,
        paidBy: fields.paidBy,
        reason: fields.reason,
        approverName: fields.approverName,
        approvedOn: fields.approvedOn,
        approvalProof,
        promoHandBack: handedBack.length > 0 ? handedBack : Prisma.JsonNull,
        createdBy: actor.name.trim() || actor.email,
      };
      // A voided refund is written over (one row per runner); the trail keeps it.
      const refund = await tx.runnerRefund.upsert({
        where: { runnerId: runner.id },
        create: { ...data, runnerId: runner.id },
        update: {
          ...data,
          createdAt: now,
          paymentReference: null,
          paymentProof: null,
          refundedAt: null,
          refundedBy: null,
          voidedAt: null,
          voidedBy: null,
          voidReason: null,
        },
      });
      await tx.runner.update({ where: { id: runner.id }, data: { deletedAt: now, deletedById: actor.id } });
      live -= 1;
      opened.push({ id: refund.id, amount });

      const ref = runnerRef(order.orderRef, runner.runnerNo, order.runners.length);
      await recordAudit(tx, actor, {
        action: 'runner_refund.created',
        entityType: 'RunnerRefund',
        entityId: refund.id,
        eventId: order.eventId,
        organizerId: order.event.organizerId,
        summary: `Opened a ₱${formatPesos(amount)} refund for ${runner.firstName} ${runner.lastName} (${ref})${
          members.length > 1 ? `, part of the ₱${formatPesos(total)} couple refund` : ''
        }, paid by ${REFUND_PAID_BY_LABELS[fields.paidBy]}. Reason: ${fields.reason.replace(/[.!?]+$/, '')}. Approved by ${
          fields.approverName
        } on ${fields.approvedOn}.`,
        changes: {
          amount,
          entryAmount,
          suggestedAmount: own.suggestedAmount,
          paidBy: fields.paidBy,
          reason: fields.reason,
          approverName: fields.approverName,
          approvedOn: fields.approvedOn,
          promoHandedBack: handedBack.length,
        },
      });
    }
    return { id: opened.find((_, index) => members[index].runner.id === runnerId)?.id ?? opened[0].id, amount: total };
  });
}

/** The refund and, for a couple, the partner's, read again under the order's lock. */
async function lockGroup(tx: Tx, refundId: string): Promise<{ order: OrderRead; group: RefundGroup }> {
  const existing = await tx.runnerRefund.findUnique({ where: { id: refundId }, select: { registrationId: true, eventId: true } });
  if (!existing) throw new RefundRefused('Refund not found', 404);
  const order = await lockOrder(tx, existing.registrationId, existing.eventId);
  const group = await refundGroup(tx, refundId);
  if (!group) throw new RefundRefused('Refund not found', 404);
  return { order, group };
}

/** REFUND_DUE → REFUNDED. Returns what the email needs. */
export async function recordRefund(
  actor: Actor,
  refundId: string,
  reference: string | null,
  proof: string | null,
) {
  return prisma.$transaction(async tx => {
    const { order, group } = await lockGroup(tx, refundId);
    if (group.status !== REFUND_STATUSES.REFUND_DUE) {
      throw new RefundRefused('This refund is no longer waiting to be paid. Reload the page to see where it stands.', 409);
    }
    const refundedAt = new Date();
    for (const refund of group.refunds) {
      await tx.runnerRefund.update({
        where: { id: refund.id },
        data: {
          status: REFUND_STATUSES.REFUNDED,
          paymentReference: reference,
          paymentProof: proof,
          refundedAt,
          refundedBy: actor.name.trim() || actor.email,
        },
      });
      await recordAudit(tx, actor, {
        action: 'runner_refund.recorded',
        entityType: 'RunnerRefund',
        entityId: refund.id,
        eventId: refund.eventId,
        organizerId: order.event.organizerId,
        summary: `Recorded the ₱${formatPesos(refund.amount)} refund to ${refund.runner.firstName} ${refund.runner.lastName}${
          group.refunds.length > 1 ? `, part of the ₱${formatPesos(group.amount)} couple refund,` : ''
        } as paid${reference ? ` (ref ${reference})` : ''}.`,
        changes: { status: [REFUND_STATUSES.REFUND_DUE, REFUND_STATUSES.REFUNDED], reference, proof: Boolean(proof) },
      });
    }
    return { status: REFUND_STATUSES.REFUNDED, amount: group.amount, runners: group.refunds.map(refund => refund.runner), order };
  });
}

/** REFUND_DUE → VOIDED: the runner comes back, or nothing changes. */
export async function voidRefund(actor: Actor, refundId: string, rawReason: unknown) {
  const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
  if (!reason) throw new RefundRefused('Say why this refund is being voided.', 400, 'reason');
  if (reason.length > MAX_REFUND_REASON) throw new RefundRefused(`Keep the reason to ${MAX_REFUND_REASON} characters.`, 400, 'reason');

  return prisma.$transaction(async tx => {
    const { order, group } = await lockGroup(tx, refundId);
    if (group.status !== REFUND_STATUSES.REFUND_DUE) {
      throw new RefundRefused('Only a refund not yet paid can be voided.', 409);
    }
    const categories = await tx.category.findMany({
      where: { eventId: group.eventId },
      select: { id: true, name: true, slotLimit: true, groupSize: true },
    });
    // allowClosed: they were already in the option when it closed. A couple
    // asks for both seats at once, so it comes back whole or not at all.
    await reserveSlots(tx, categories, group.refunds.map(refund => ({ categoryId: refund.runner.categoryId })), { allowClosed: true });
    await retakeAddOnStock(tx, group.registrationId, { runnerIds: group.refunds.map(refund => refund.runnerId) });

    const voidedAt = new Date();
    for (const refund of group.refunds) {
      await retakePromos(tx, (refund.promoHandBack as PromoHandBack[] | null) ?? []);
      await tx.runner.update({ where: { id: refund.runnerId }, data: { deletedAt: null, deletedById: null } });
      await tx.runnerRefund.update({
        where: { id: refund.id },
        data: {
          status: REFUND_STATUSES.VOIDED,
          voidedAt,
          voidedBy: actor.name.trim() || actor.email,
          voidReason: reason,
        },
      });
      await recordAudit(tx, actor, {
        action: 'runner_refund.voided',
        entityType: 'RunnerRefund',
        entityId: refund.id,
        eventId: refund.eventId,
        organizerId: order.event.organizerId,
        summary: `Voided the ₱${formatPesos(refund.amount)} refund to ${refund.runner.firstName} ${refund.runner.lastName}, who is back on the race${
          group.refunds.length > 1 ? ' with their partner' : ''
        }. Reason: ${reason.replace(/[.!?]+$/, '')}.`,
        changes: { status: [REFUND_STATUSES.REFUND_DUE, REFUND_STATUSES.VOIDED], reason },
      });
    }
    return { status: REFUND_STATUSES.VOIDED };
  });
}

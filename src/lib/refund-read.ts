/**
 * **What a refund is decided from and shown as** (REFUND_PLAN.md): the one read
 * of an order, who leaves together (`refundParty`), the quote the modal shows,
 * and the Refunds list. Writes nothing; `refund-store.ts` runs the same
 * functions again under its locks.
 */

import { Prisma } from '@prisma/client';
import prisma from './db';
import { CATEGORY_CHANGE_STATUSES } from './category-change';
import { isCouple, partnerOf } from './category-group';
import { LOGISTICS_CHANGE_STATUSES } from './logistics-change';
import { runnerRef } from './order-ref';
import { FIRST_MOVE, paidMoneyRunner } from './paid-runners';
import { isActiveRefund, promoStillActive, quoteRefund, refundBlockedBy, sumQuotes, type RefundQuote } from './refund';
import { totalsByEvent } from './settlement-store';

export type Tx = Prisma.TransactionClient;

/**
 * Everyone the order charged for, removed and refunded runners included, since
 * the stored subtotal still counts them (trap 1). The first move of each is read
 * for the category they checked out in.
 */
const PAID_RUNNERS = {
  orderBy: { runnerNo: 'asc' },
  include: {
    category: true,
    addOns: true,
    refund: { select: { status: true } },
    categoryChanges: FIRST_MOVE,
  },
} satisfies Prisma.Registration$runnersArgs;

export const ORDER_READ = {
  event: { select: { id: true, title: true, organizerId: true, shirtSizeUpcharge: true } },
  runners: PAID_RUNNERS,
} satisfies Prisma.RegistrationInclude;

export type OrderRead = Prisma.RegistrationGetPayload<{ include: typeof ORDER_READ }>;

function quoteOf(order: OrderRead, runnerId: string): RefundQuote | null {
  return quoteRefund(order, order.runners.map(paidMoneyRunner), runnerId, order.event.shirtSizeUpcharge);
}

/** One refund as staff make it: the runner, or the whole couple they belong to. */
export type RefundParty = {
  /** In `runnerNo` order: one runner, or both of a couple. */
  members: { runner: OrderRead['runners'][number]; quote: RefundQuote }[];
  /** What they come to together; the runner's own quote when alone. */
  total: RefundQuote;
};

/**
 * Who leaves when `runnerId` is refunded: a couple leaves together
 * (COUPLE_CATEGORY_PLAN.md D11). A couple already down to one live runner is
 * refunded as that runner. Null when the runner is not live on the order.
 */
export function refundParty(order: OrderRead, runnerId: string): RefundParty | null {
  const partner = partnerOf(order.runners, runnerId);
  const members = order.runners
    .filter(runner => !runner.deletedAt && (runner.id === runnerId || runner.id === partner?.id))
    .flatMap(runner => {
      const quote = quoteOf(order, runner.id);
      return quote ? [{ runner, quote }] : [];
    });
  if (!members.some(member => member.runner.id === runnerId)) return null;
  return { members, total: sumQuotes(members.map(member => member.quote)) };
}

/** D9: the refusal for these runners, read on the client given. */
export async function blockedBy(
  client: Tx | typeof prisma,
  runnerIds: string[],
  registrationId: string,
  priceUnclear: boolean,
): Promise<string | null> {
  const [changes, switches] = await Promise.all([
    client.categoryChange.findMany({
      where: {
        runnerId: { in: runnerIds },
        status: {
          in: [
            CATEGORY_CHANGE_STATUSES.AWAITING_PAYMENT,
            CATEGORY_CHANGE_STATUSES.APPLIED,
            CATEGORY_CHANGE_STATUSES.REFUND_DUE,
            CATEGORY_CHANGE_STATUSES.REFUNDED,
          ],
        },
      },
      select: { status: true, totalCharged: true, refundAmount: true, difference: true },
    }),
    client.logisticsChangeOrder.count({
      where: { registrationId, change: { status: LOGISTICS_CHANGE_STATUSES.AWAITING_PAYMENT } },
    }),
  ]);
  return refundBlockedBy({
    awaitingCategoryChange: changes.some(change => change.status === CATEGORY_CHANGE_STATUSES.AWAITING_PAYMENT),
    awaitingDeliverySwitch: switches > 0,
    // Any move that changed the price: the split reads the current category,
    // so it no longer says what this runner paid.
    pricedCategoryChange: changes.some(
      change =>
        change.status !== CATEGORY_CHANGE_STATUSES.AWAITING_PAYMENT &&
        (change.totalCharged > 0 || change.refundAmount > 0 || change.difference !== 0),
    ),
    priceUnclear,
  });
}

/** What the modal needs: the figures, the default payer, or why it cannot be done. */
export async function readRefundQuote(runnerId: string) {
  const runner = await prisma.runner.findFirst({
    where: { id: runnerId, deletedAt: null },
    select: { registrationId: true },
  });
  if (!runner) return null;
  const order = await prisma.registration.findUnique({ where: { id: runner.registrationId }, include: ORDER_READ });
  if (!order) return null;
  const party = refundParty(order, runnerId);
  if (!party) return null;
  const quote = party.total;
  const partner = party.members.find(member => member.runner.id !== runnerId)?.runner;

  const settlementOf = await totalsByEvent([order.eventId]);
  const { balance } = settlementOf(order.eventId);
  const promoCodes = [order.promoCode, order.combinedPromoCode].filter((code): code is string => Boolean(code));
  const promos = promoCodes.length
    ? await prisma.promoCode.findMany({
        where: { code: { in: promoCodes }, organizerId: order.event.organizerId },
        select: { code: true, paused: true, validFrom: true, validUntil: true },
      })
    : [];
  const now = new Date();
  return {
    quote,
    /** The other half of a couple, refunded with this runner; null for everyone else. */
    partner: partner ? { id: partner.id, name: `${partner.firstName} ${partner.lastName}` } : null,
    balance,
    status: order.status,
    orderRef: order.orderRef,
    blocked:
      order.status === 'PAID'
        ? await blockedBy(prisma, party.members.map(member => member.runner.id), order.id, quote.priceUnclear)
        : 'Only a paid order can be refunded.',
    promos: promos.map(promo => ({ code: promo.code, returns: promoStillActive(promo, now) })),
  };
}

/**
 * The refunds that stand or fall with this one: itself, and for a couple the
 * partner's beside it in the same status, in `runnerNo` order. They are opened,
 * recorded and voided together, so staff send one transfer. Null when the id is
 * not a refund.
 */
export async function refundGroup(client: Tx | typeof prisma, refundId: string) {
  const refund = await client.runnerRefund.findUnique({
    where: { id: refundId },
    select: { registrationId: true, status: true, runner: { select: { categoryId: true, category: { select: { groupSize: true } } } } },
  });
  if (!refund) return null;
  const refunds = await client.runnerRefund.findMany({
    where: isCouple(refund.runner.category)
      ? { registrationId: refund.registrationId, status: refund.status, runner: { categoryId: refund.runner.categoryId } }
      : { id: refundId },
    include: { runner: true, event: { select: { organizerId: true, title: true } } },
    orderBy: { runner: { runnerNo: 'asc' } },
  });
  // Moved to another status between the two reads.
  if (refunds.length === 0) return null;
  return {
    refunds,
    registrationId: refund.registrationId,
    eventId: refunds[0].eventId,
    organizerId: refunds[0].event.organizerId,
    eventTitle: refunds[0].event.title,
    status: refund.status,
    /** What staff send, in one transfer. */
    amount: refunds.reduce((sum, row) => sum + row.amount, 0),
  };
}

export type RefundGroup = NonNullable<Awaited<ReturnType<typeof refundGroup>>>;

/** "ANA CRUZ", or "ANA CRUZ and BEN CRUZ" for a couple. */
export function refundNames(runners: readonly { firstName: string; lastName: string }[]): string {
  return runners.map(runner => `${runner.firstName} ${runner.lastName}`).join(' and ');
}

/**
 * One event's refunds, newest first, for the Refunds list. A couple is one card
 * at the couple total, as it was one transfer.
 */
export async function refundsForEvent(eventId: string) {
  const rows = await prisma.runnerRefund.findMany({
    where: { eventId },
    orderBy: [{ createdAt: 'desc' }, { runner: { runnerNo: 'asc' } }],
    include: {
      runner: { select: { firstName: true, lastName: true, runnerNo: true, categoryId: true, category: { select: { groupSize: true } } } },
      registration: { select: { orderRef: true, _count: { select: { runners: true } } } },
    },
  });
  const cards = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = isCouple(row.runner.category) ? `${row.registrationId}:${row.runner.categoryId}:${row.status}` : row.id;
    cards.set(key, [...(cards.get(key) ?? []), row]);
  }
  return [...cards.values()].map(members => {
    const [row] = members;
    const sum = (figure: (member: (typeof rows)[number]) => number) => members.reduce((total, member) => total + figure(member), 0);
    return {
      id: row.id,
      name: refundNames(members.map(member => member.runner)),
      couple: members.length > 1,
      ref:
        members.length > 1
          ? row.registration.orderRef
          : runnerRef(row.registration.orderRef, row.runner.runnerNo, row.registration._count.runners),
      amount: sum(member => member.amount),
      /** What it could have been: the split's entry plus their add-ons. */
      of: sum(member => member.suggestedAmount + member.addOnOrganizerAmount + member.addOnRunAsOneAmount),
      kept: sum(member => member.suggestedAmount - member.entryAmount),
      status: row.status,
      paidBy: row.paidBy,
      reason: row.reason,
      approverName: row.approverName,
      approvedOn: row.approvedOn,
      paymentReference: row.paymentReference,
      hasPaymentProof: Boolean(row.paymentProof),
      active: isActiveRefund(row.status),
      createdAtIso: row.createdAt.toISOString(),
    };
  });
}

export type RefundRow = Awaited<ReturnType<typeof refundsForEvent>>[number];

/**
 * Reading settlements out of the database (ADMIN_MERGE_PLAN.md, Batch 6).
 *
 * Apart from `settlement.ts` for the reason `promo-store.ts` is apart from
 * `discount.ts`: the rule is imported by the record dialog and must not drag
 * Prisma into the browser bundle.
 *
 * **Nothing about what is owed is stored.** Every figure is summed from the
 * PAID registrations at request time, so a payment validated a minute ago or
 * an order refunded after a payout is already in the balance, with no job to
 * keep a stored total in step. The list is four grouped queries for the whole
 * screen — orders, category changes, delivery switches, remittances — not four
 * per race.
 *
 * Every read is scoped to the actor's tenant and asks `remittance:manage`, so
 * a per-event staff member or a client viewer reaches nothing here whatever
 * id is in the URL. The one exception is `totalsByEvent`, the bare sums, which
 * `client-payout.ts` reuses behind its own `event:view-payout` check so a
 * client's four figures are the very numbers staff settle by.
 */

import type { Prisma } from '@prisma/client';
import prisma from './db';
import { can, reachableEvents, type Actor } from './actor';
import { mostRecentFirst } from './event-schedule';
import { CATEGORY_CHANGE_STATUSES } from './category-change';
import { LOGISTICS_CHANGE_STATUSES } from './logistics-change';
import { PAYMENT_METHODS } from './registration-codes';
import { ACTIVE_REFUND_STATUSES, REFUND_PAID_BY, REFUND_STATUSES } from './refund';
import {
  NO_CHANGES,
  NO_ORDERS,
  NO_REFUNDS,
  NO_SWITCHES,
  settle,
  type ChangeTotals,
  type OrderTotals,
  type RefundTotals,
  type Settlement,
  type SwitchTotals,
} from './settlement';
import { channelBreakdown, type ChannelGroup } from './settlement-channels';
import {
  asRemittanceStatement,
  statementHeaderLabel,
} from './remittance-statement';

/**
 * The category change statuses settlement reads: the runner has moved. An
 * AWAITING_PAYMENT, CANCELLED or EXPIRED row carries the `totalCharged` it
 * was opened with, none of it collected, so it is never summed. Shared with
 * the Overview's money tiles, so the two screens cannot disagree.
 */
export const MOVED_CHANGE_STATUSES = [
  CATEGORY_CHANGE_STATUSES.APPLIED,
  CATEGORY_CHANGE_STATUSES.REFUND_DUE,
  CATEGORY_CHANGE_STATUSES.REFUNDED,
];

export type EventSettlementRow = {
  id: string;
  title: string;
  date: string;
  clientName: string | null;
  settlement: Settlement;
};

/**
 * Order totals and net remitted per event, for the given events only. It
 * checks nothing: every caller has already decided the actor may see these
 * events — the two reads below through `remittance:manage`, a client's payout
 * summary through `event:view-payout` (`client-payout.ts`).
 */
export type SettlementDbClient = Prisma.TransactionClient | typeof prisma;

export async function totalsByEvent(eventIds: string[], db: SettlementDbClient = prisma) {
  const [orders, changes, switches, remittances, refunds] = await Promise.all([
    db.registration.groupBy({
      by: ['eventId'],
      where: { eventId: { in: eventIds }, status: 'PAID' },
      _count: { _all: true },
      // The add-on columns ride in the same aggregate (ADD_ONS_PLAN.md D1):
      // `addOnRunAsOneTotal` is denormalised on the order so no line is joined.
      _sum: { totalAmount: true, platformFee: true, transactionFee: true, addOnTotal: true, addOnRunAsOneTotal: true },
    }),
    // By status as well as event, because a refund still owed is shown apart
    // from one paid. Only on PAID orders, the orders' own rule (settlement.ts).
    db.categoryChange.groupBy({
      by: ['eventId', 'status'],
      where: { eventId: { in: eventIds }, status: { in: MOVED_CHANGE_STATUSES }, registration: { status: 'PAID' } },
      _count: { _all: true },
      _sum: { totalCharged: true, changeFee: true, transactionFee: true, refundAmount: true },
    }),
    // Delivery switches that took money (L8): APPLIED only, since a payment
    // that came in late is never applied, and only while the receipt they moved
    // is PAID. A ₱0 switch (a rider, back to pickup) adds nothing and is not
    // counted as one.
    db.logisticsChange.groupBy({
      by: ['eventId'],
      where: {
        eventId: { in: eventIds },
        status: LOGISTICS_CHANGE_STATUSES.APPLIED,
        totalCharged: { gt: 0 },
        orders: { some: { registration: { status: 'PAID' } } },
      },
      _count: { _all: true },
      _sum: { totalCharged: true, fee: true, transactionFee: true },
    }),
    db.remittance.groupBy({
      by: ['eventId', 'kind'],
      where: { eventId: { in: eventIds }, status: 'RECORDED' },
      _sum: { amount: true },
    }),
    // Runners refunded out of a paid order (REFUND_PLAN.md). By status and
    // payer, since what is still due and what the organizer paid read apart.
    db.runnerRefund.groupBy({
      by: ['eventId', 'status', 'paidBy'],
      where: { eventId: { in: eventIds }, status: { in: ACTIVE_REFUND_STATUSES }, registration: { status: 'PAID' } },
      _count: { _all: true },
      _sum: { amount: true, addOnOrganizerAmount: true, addOnRunAsOneAmount: true },
    }),
  ]);

  const orderTotals = new Map<string, OrderTotals>(
    orders.map(row => [
      row.eventId,
      {
        paidOrders: row._count._all,
        collected: row._sum.totalAmount ?? 0,
        platformFees: row._sum.platformFee ?? 0,
        transactionFees: row._sum.transactionFee ?? 0,
        addOnSales: row._sum.addOnTotal ?? 0,
        runAsOneAddOns: row._sum.addOnRunAsOneTotal ?? 0,
      },
    ]),
  );

  const changeTotals = new Map<string, ChangeTotals>();
  for (const row of changes) {
    const sum = changeTotals.get(row.eventId) ?? { ...NO_CHANGES };
    const refund = row._sum.refundAmount ?? 0;
    sum.changes += row._count._all;
    sum.charged += row._sum.totalCharged ?? 0;
    sum.changeFees += row._sum.changeFee ?? 0;
    sum.transactionFees += row._sum.transactionFee ?? 0;
    if (row.status === CATEGORY_CHANGE_STATUSES.REFUNDED) sum.refunded += refund;
    if (row.status === CATEGORY_CHANGE_STATUSES.REFUND_DUE) sum.toRefund += refund;
    changeTotals.set(row.eventId, sum);
  }

  const switchTotals = new Map<string, SwitchTotals>(
    switches.map(row => [
      row.eventId,
      {
        switches: row._count._all,
        charged: row._sum.totalCharged ?? 0,
        fees: row._sum.fee ?? 0,
        transactionFees: row._sum.transactionFee ?? 0,
      },
    ]),
  );

  const remitted = new Map<string, number>();
  for (const row of remittances) {
    const amount = row._sum.amount ?? 0;
    remitted.set(row.eventId, (remitted.get(row.eventId) ?? 0) + (row.kind === 'RETURN' ? -amount : amount));
  }

  const refundTotals = new Map<string, RefundTotals>();
  for (const row of refunds) {
    const sum = refundTotals.get(row.eventId) ?? { ...NO_REFUNDS };
    const amount = row._sum.amount ?? 0;
    const runAsOne = row._sum.addOnRunAsOneAmount ?? 0;
    sum.refunds += row._count._all;
    sum.amount += amount;
    sum.addOnSales += (row._sum.addOnOrganizerAmount ?? 0) + runAsOne;
    sum.runAsOneAddOns += runAsOne;
    if (row.status === REFUND_STATUSES.REFUND_DUE) sum.toRefund += amount;
    if (row.paidBy === REFUND_PAID_BY.ORGANIZER) sum.organizerPaid += amount;
    refundTotals.set(row.eventId, sum);
  }

  return (eventId: string) =>
    settle(
      orderTotals.get(eventId) ?? NO_ORDERS,
      remitted.get(eventId) ?? 0,
      changeTotals.get(eventId) ?? NO_CHANGES,
      switchTotals.get(eventId) ?? NO_SWITCHES,
      refundTotals.get(eventId) ?? NO_REFUNDS,
    );
}

/** Every race this actor may settle, latest race first. */
export async function eventSettlements(actor: Actor): Promise<EventSettlementRow[]> {
  const events = await prisma.event.findMany({
    // A results-only race took no money here, so it owes nobody anything and
    // would only sit on the list at ₱0 (RESULTS_ONLY_EVENT_PLAN.md, D4).
    where: { AND: [reachableEvents(actor, 'remittance:manage'), { resultsOnly: false }] },
    orderBy: mostRecentFirst,
    select: { id: true, title: true, date: true, client: { select: { name: true } } },
  });
  if (events.length === 0) return [];

  const settlementOf = await totalsByEvent(events.map(event => event.id));
  return events.map(event => ({
    id: event.id,
    title: event.title,
    date: event.date,
    clientName: event.client?.name ?? null,
    settlement: settlementOf(event.id),
  }));
}

/**
 * One race's settlement, its breakdown and its remittances — or null when the
 * race does not exist or this actor may not settle it, answered alike so the
 * page cannot be used to probe which ids exist.
 */
export async function eventSettlement(actor: Actor, eventId: string) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizerId: actor.orgId },
    select: {
      id: true,
      title: true,
      date: true,
      organizerId: true,
      client: { select: { name: true } },
    },
  });
  if (!event || !can(actor, 'remittance:manage', { organizerId: event.organizerId, eventId: event.id })) {
    return null;
  }

  const [settlementOf, parts, remittances, channels] = await Promise.all([
    totalsByEvent([event.id]),
    // What the organizer's share is made of, for the breakdown panel. The
    // balance never reads these; they only explain it.
    prisma.registration.aggregate({
      where: { eventId: event.id, status: 'PAID' },
      _sum: { subtotal: true, discountAmount: true, deliveryFee: true },
    }),
    prisma.remittance.findMany({
      where: { eventId: event.id },
      orderBy: [{ paidOn: 'desc' }, { createdAt: 'desc' }],
    }),
    channelGroups(event.id),
  ]);

  const settlement = settlementOf(event.id);
  return {
    event: { id: event.id, title: event.title, date: event.date, clientName: event.client?.name ?? null },
    settlement,
    channels: channelBreakdown(channels.paid, channels.awaiting, settlement),
    parts: {
      entries: parts._sum.subtotal ?? 0,
      discounts: parts._sum.discountAmount ?? 0,
      delivery: parts._sum.deliveryFee ?? 0,
    },
    remittances: remittances.map(row => {
      const snap = asRemittanceStatement(row.statement);
      return {
        id: row.id,
        kind: row.kind,
        amount: row.amount,
        paidOn: row.paidOn,
        method: row.method,
        reference: row.reference,
        note: row.note,
        hasProof: Boolean(row.proof),
        hasStatement: snap !== null,
        settlementKind: snap?.settlementKind ?? null,
        payoutLabel: snap ? statementHeaderLabel(snap) : null,
        status: row.status,
        recordedByName: row.recordedByName,
        createdAt: row.createdAt.toISOString(),
        voidedAt: row.voidedAt?.toISOString() ?? null,
        voidedByName: row.voidedByName,
        voidReason: row.voidReason,
      };
    }),
  };
}

/**
 * The rows `channelBreakdown` folds, for one race (PAYMENT_CHANNELS_PLAN.md
 * Batch 4): three grouped queries, by method and account, in the same
 * `Promise.all` as the rest of the page's reads — no extra round trip, no
 * poll. Each reads the **same rows `totalsByEvent` sums** (PAID orders, moved
 * changes on a PAID order, APPLIED switches with a charge on a PAID order),
 * so the breakdown ties to the settlement (D7), plus the unvalidated bank
 * transfers (D6): a PENDING order not deleted (the validation queue's own
 * rule), an upgrade or a switch AWAITING_PAYMENT with proof sent.
 */
async function channelGroups(eventId: string): Promise<{ paid: ChannelGroup[]; awaiting: ChannelGroup[] }> {
  const pendingTransfer = {
    status: CATEGORY_CHANGE_STATUSES.AWAITING_PAYMENT,
    paymentMethod: PAYMENT_METHODS.BANK_TRANSFER,
    proofOfPayment: { not: null },
  };
  const [orders, changes, switches] = await Promise.all([
    prisma.registration.groupBy({
      by: ['status', 'paymentMethod', 'paidTo'],
      where: {
        eventId,
        OR: [
          { status: 'PAID' },
          {
            status: 'PENDING',
            deletedAt: null,
            paymentMethod: { equals: PAYMENT_METHODS.BANK_TRANSFER, mode: 'insensitive' },
          },
        ],
      },
      _count: { _all: true },
      _sum: { totalAmount: true, transactionFee: true },
    }),
    prisma.categoryChange.groupBy({
      by: ['status', 'paymentMethod', 'paidTo'],
      where: {
        eventId,
        OR: [{ status: { in: MOVED_CHANGE_STATUSES }, registration: { status: 'PAID' } }, pendingTransfer],
      },
      _count: { _all: true },
      _sum: { totalCharged: true, transactionFee: true },
    }),
    prisma.logisticsChange.groupBy({
      by: ['status', 'paymentMethod', 'paidTo'],
      where: {
        eventId,
        OR: [
          {
            status: LOGISTICS_CHANGE_STATUSES.APPLIED,
            totalCharged: { gt: 0 },
            orders: { some: { registration: { status: 'PAID' } } },
          },
          pendingTransfer,
        ],
      },
      _count: { _all: true },
      _sum: { totalCharged: true, transactionFee: true },
    }),
  ]);

  const paid: ChannelGroup[] = [];
  const awaiting: ChannelGroup[] = [];
  for (const row of orders) {
    const group = {
      paymentMethod: row.paymentMethod,
      paidTo: row.paidTo,
      count: row._count._all,
      gross: row._sum.totalAmount ?? 0,
      transactionFees: row._sum.transactionFee ?? 0,
    };
    (row.status === 'PAID' ? paid : awaiting).push(group);
  }
  for (const row of [...changes, ...switches]) {
    const group = {
      paymentMethod: row.paymentMethod,
      paidTo: row.paidTo,
      count: row._count._all,
      gross: row._sum.totalCharged ?? 0,
      transactionFees: row._sum.transactionFee ?? 0,
    };
    (row.status === CATEGORY_CHANGE_STATUSES.AWAITING_PAYMENT ? awaiting : paid).push(group);
  }
  return { paid, awaiting };
}

export type EventSettlementDetail = NonNullable<Awaited<ReturnType<typeof eventSettlement>>>;
export type RemittanceRow = EventSettlementDetail['remittances'][number];

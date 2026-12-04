import prisma from './db';
import { can, type Actor } from './actor';
import { ADD_ON_LINES_READ } from './add-ons';
import { FIRST_MOVE, paidMoneyRunner } from './paid-runners';
import {
  asRemittanceStatement,
  assignPayoutNumbers,
  buildRemittanceStatement,
  shortRemittanceId,
  type RemittanceStatementPriorRow,
  type RemittanceStatementV1,
  type StatementOrder,
} from './remittance-statement';
import { asRemittanceKind } from './settlement';
import { totalsByEvent, type SettlementDbClient } from './settlement-store';

/**
 * **Database reads behind a remittance statement** (`REMITTANCE_STATEMENT_PLAN.md`):
 * builds a frozen `v: 1` snapshot when recording a payout (Batch 2) and builds
 * a live current-figures statement for older payouts recorded before snapshots
 * shipped (R3, Batch 3).
 *
 * Kept apart from `remittance-statement.ts` so the pure rule stays free of
 * Prisma and testable from `scripts/check-remittance-statement.ts`.
 *
 * **No personal data is selected here** (D3): neither `orderRef` nor runner
 * names, emails or phone numbers leave Postgres. Runner address columns are
 * read only in memory to count distinct parcels on legacy `deliverySplit`
 * orders (`groupByAddress`) and are never written into the snapshot.
 */

export async function buildLiveStatementSnapshot({
  eventId,
  thisPayout,
  forcePartial = false,
  targetRemittanceId = null,
  now = new Date(),
  db = prisma,
}: {
  eventId: string;
  thisPayout: number;
  /** Owner override when remitting 100% of current balance on a still-open event. */
  forcePartial?: boolean;
  /**
   * Null when building the snapshot *before* inserting a new payout row (Batch 2).
   * Set to an existing payout's id when generating a current statement for an
   * older row without a frozen snapshot (R3).
   */
  targetRemittanceId?: string | null;
  now?: Date;
  /** Optional transaction client so `POST /api/admin/remittances` builds under an Event row lock. */
  db?: SettlementDbClient;
}): Promise<RemittanceStatementV1 | null> {
  const event = await db.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      organizerId: true,
      title: true,
      date: true,
      shirtSizeUpcharge: true,
      client: { select: { name: true } },
    },
  });
  if (!event) return null;

  const [settlementOf, paidOrders, allRemittances] = await Promise.all([
    totalsByEvent([event.id], db),
    db.registration.findMany({
      where: { eventId: event.id, status: 'PAID' },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        subtotal: true,
        discountAmount: true,
        combinedDiscountAmount: true,
        discountType: true,
        promoCode: true,
        combinedPromoCode: true,
        addOnTotal: true,
        addOnRunAsOneTotal: true,
        platformFee: true,
        deliveryFee: true,
        transactionFee: true,
        logisticsMethod: true,
        deliveryZone: true,
        deliverySplit: true,
        // Every runner the order charged for — soft-deleted and refunded ones
        // included — so `splitOrderMoney` never rescales the survivors (`paid-runners.ts`).
        runners: {
          orderBy: { runnerNo: 'asc' },
          select: {
            id: true,
            promoPrice: true,
            singletSize: true,
            addressProvince: true,
            addressCity: true,
            addressBarangay: true,
            addressStreet: true,
            category: true,
            categoryChanges: FIRST_MOVE,
            addOns: ADD_ON_LINES_READ,
          },
        },
      },
    }),
    // Ordered chronologically so `assignPayoutNumbers` gives gap-free active
    // payout numbers while preserving frozen numbers on already-sent statements.
    db.remittance.findMany({
      where: { eventId: event.id },
      orderBy: [{ paidOn: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, kind: true, amount: true, paidOn: true, method: true, status: true, statement: true },
    }),
  ]);

  const usedCodes = new Set<string>();
  for (const order of paidOrders) {
    if (order.promoCode) usedCodes.add(order.promoCode);
    if (order.combinedPromoCode) usedCodes.add(order.combinedPromoCode);
  }

  const promoBatchLabels = new Map<string, string>();
  if (usedCodes.size > 0) {
    const promos = await db.promoCode.findMany({
      where: {
        organizerId: event.organizerId,
        code: { in: [...usedCodes] },
        batchLabel: { not: null },
      },
      select: { code: true, batchLabel: true },
    });
    for (const promo of promos) {
      if (promo.batchLabel) promoBatchLabels.set(promo.code, promo.batchLabel);
    }
  }

  let grossOrganizerAddOns = 0;
  const statementOrders: StatementOrder[] = paidOrders.map(order => {
    grossOrganizerAddOns += order.addOnTotal - order.addOnRunAsOneTotal;
    return {
      id: order.id,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      combinedDiscountAmount: order.combinedDiscountAmount,
      discountType: order.discountType,
      promoCode: order.promoCode,
      combinedPromoCode: order.combinedPromoCode,
      addOnTotal: order.addOnTotal,
      platformFee: order.platformFee,
      deliveryFee: order.deliveryFee,
      transactionFee: order.transactionFee,
      logisticsMethod: order.logisticsMethod,
      deliveryZone: order.deliveryZone,
      deliverySplit: order.deliverySplit,
      runners: order.runners.map(runner => {
        const priced = paidMoneyRunner(runner);
        return {
          ...priced,
          addressProvince: runner.addressProvince,
          addressCity: runner.addressCity,
          addressBarangay: runner.addressBarangay,
          addressStreet: runner.addressStreet,
        };
      }),
    };
  });

  const numbering = assignPayoutNumbers(
    allRemittances.map(row => ({
      id: row.id,
      kind: row.kind,
      status: row.status,
      frozenPayoutNumber: asRemittanceStatement(row.statement)?.payoutNumber ?? null,
    })),
  );
  const payoutNumber = targetRemittanceId
    ? (numbering.byId.get(targetRemittanceId) ?? numbering.nextPayoutNumber)
    : numbering.nextPayoutNumber;

  // For a new payout (targetRemittanceId === null), every RECORDED remittance
  // in the DB is a previous one. For an existing payout (R3), exclude the
  // target row itself so it is not double-counted in both Other Payouts and
  // This Payout, and note whether later payouts are also inside the sum.
  let otherRemittedGross = 0;
  let seenTarget = false;
  let includesLaterPayouts = false;
  const previousRemittances: RemittanceStatementPriorRow[] = [];
  for (const row of allRemittances) {
    if (row.id === targetRemittanceId) {
      seenTarget = true;
      continue;
    }
    if (row.status !== 'RECORDED') continue;
    const isReturn = asRemittanceKind(row.kind) === 'RETURN';
    otherRemittedGross += isReturn ? -row.amount : row.amount;
    previousRemittances.push({
      payoutNumber: isReturn ? null : (numbering.byId.get(row.id) ?? null),
      paidOn: row.paidOn,
      method: row.method,
      amount: row.amount,
      isReturn,
    });
    if (targetRemittanceId && seenTarget) {
      includesLaterPayouts = true;
    }
  }

  const settlement = settlementOf(event.id);
  return buildRemittanceStatement({
    event: {
      id: event.id,
      title: event.title,
      date: event.date,
      clientName: event.client?.name ?? null,
      shirtSizeUpcharge: event.shirtSizeUpcharge,
    },
    orders: statementOrders,
    grossOrganizerAddOns,
    settlement,
    payoutNumber,
    remittanceId: targetRemittanceId,
    thisPayout,
    forcePartial,
    previousRemittances,
    otherRemittedGross,
    includesLaterPayouts,
    promoBatchLabels,
    figuresAsOf: now,
  });
}

/**
 * A **pre-remittance breakdown** for `/admin/remittances/[eventId]/statement/current`:
 * the statement on current figures with no payout attached (`thisPayout` 0),
 * for an organizer who asks for the numbers before the money. Never stored,
 * never numbered as a payout; the balance after it is the balance due now.
 * Same 404 reading as `eventSettlement` for a missing or forbidden event.
 */
export async function readCurrentBreakdown(actor: Actor, eventId: string): Promise<RemittanceStatementV1 | null> {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizerId: actor.orgId },
    select: { id: true, organizerId: true },
  });
  if (!event || !can(actor, 'remittance:manage', { organizerId: event.organizerId, eventId: event.id })) {
    return null;
  }
  return buildLiveStatementSnapshot({ eventId: event.id, thisPayout: 0 });
}

export type StatementRemittanceMeta = {
  id: string;
  amount: number;
  paidOn: string;
  method: string;
  reference: string | null;
  note: string | null;
  status: string;
  recordedByName: string;
  createdAt: string;
  voidedAt: string | null;
  voidedByName: string | null;
  voidReason: string | null;
};

export type RemittanceStatementPageRead =
  | { kind: 'event-not-found' }
  | { kind: 'statement-not-found'; eventId: string; eventTitle: string }
  | {
      kind: 'ok';
      /** True when reading the snapshot frozen at recording (D4); false for R3 live figures. */
      frozen: boolean;
      statement: RemittanceStatementV1;
      remittance: StatementRemittanceMeta;
    };

/**
 * Reads one payout's statement for `/admin/remittances/[eventId]/statement/[remittanceId]`.
 *
 * - Missing event or forbidden actor → `event-not-found` (same 404 shape as `eventSettlement`).
 * - Missing remittance or a `RETURN` row (R1) → `statement-not-found`.
 * - Frozen `statement` JSON present (D4, including voided rows per R2) → `frozen: true`.
 * - Legacy payout with `statement === null` (R3) → builds current figures on the fly (`frozen: false`), never stored.
 */
export async function readRemittanceStatementPage(
  actor: Actor,
  eventId: string,
  remittanceId: string,
): Promise<RemittanceStatementPageRead> {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizerId: actor.orgId },
    select: { id: true, title: true, organizerId: true },
  });
  if (!event || !can(actor, 'remittance:manage', { organizerId: event.organizerId, eventId: event.id })) {
    return { kind: 'event-not-found' };
  }

  const row = await prisma.remittance.findFirst({
    where: { id: remittanceId, eventId: event.id },
  });
  if (!row || asRemittanceKind(row.kind) !== 'PAYOUT') {
    return { kind: 'statement-not-found', eventId: event.id, eventTitle: event.title };
  }

  const remittance: StatementRemittanceMeta = {
    id: row.id,
    amount: row.amount,
    paidOn: row.paidOn,
    method: row.method,
    reference: row.reference,
    note: row.note,
    status: row.status,
    recordedByName: row.recordedByName,
    createdAt: row.createdAt.toISOString(),
    voidedAt: row.voidedAt?.toISOString() ?? null,
    voidedByName: row.voidedByName,
    voidReason: row.voidReason,
  };

  const stored = asRemittanceStatement(row.statement);
  if (stored) {
    return {
      kind: 'ok',
      frozen: true,
      statement: {
        ...stored,
        remittanceShortId: stored.remittanceShortId ?? shortRemittanceId(row.id),
      },
      remittance,
    };
  }

  const generated = await buildLiveStatementSnapshot({
    eventId: event.id,
    thisPayout: row.amount,
    targetRemittanceId: row.id,
  });
  if (!generated) {
    return { kind: 'event-not-found' };
  }

  return {
    kind: 'ok',
    frozen: false,
    statement: generated,
    remittance,
  };
}

import { asSeller } from './add-ons';
import { COUPLE_GROUP_SIZE, isCouple } from './category-group';
import { DISCOUNT_TYPES, DISCOUNT_TYPE_LABELS, asDiscountType } from './discount';
import {
  DELIVERY_ZONES,
  asDeliveryZone,
  asLogisticsMethod,
  deliveryZoneLabel,
  LOGISTICS_METHODS,
} from './registration-codes';
import { groupByAddress, type RunnerAddressField } from './runner-address';
import {
  runnerEntries,
  splitOrderMoney,
  type MoneyOrder,
  type MoneyRunner,
} from './runner-money';
import type { Settlement } from './settlement';
import { asRemittanceKind } from './settlement';
import { shirtSizeUpchargeFor, type SizableCategory } from './shirt-size';

/**
 * **What a remittance statement shows to an organizer, and how its lines
 * reconcile to `settle()`** (REMITTANCE_STATEMENT_PLAN.md).
 *
 * Every payout recorded on `/admin/remittances/[eventId]` freezes a breakdown
 * (`v: 1`) on the `Remittance` row so a refund, category edit or validation
 * afterwards never rewrites a statement already sent to the client (D4); it
 * lands on the next statement instead, which covers every PAID sale to date
 * less previous payouts (D2).
 *
 * Why this reuses `splitOrderMoney` rather than grouping `Category.price` in
 * SQL: category prices and the large-shirt upcharge are editable after sales,
 * moved runners overwrite `Runner.categoryId` and clear `promoPrice`, and soft-
 * deleted or refunded runners remain inside `Registration.subtotal`. Passing
 * each PAID order's checked-out runners (`paidMoneyRunner` + `FIRST_MOVE`)
 * through `splitOrderMoney` recovers exact centavos per order by construction:
 *  - **Priced-in promotions** (`CATEGORY_PRICE`, `PERCENTAGE`, `FIXED`) price
 *    their own seats in the category table (`21K (promo EARLY)`), while
 *    complimentary seats (`PACER`, `FREE_ENTRY`, or any 100%-off priced seat)
 *    fold into one ₱0 *Complimentary / Pacer* row so single-use pacer codes are
 *    never listed (D3).
 *  - **Order-level deals** (`BUY_X_GET_Y`, standalone or combined) stay out of
 *    the category rows and appear under *Discounts* by promotion name.
 *  - **Shirt size upcharges** stand on their own `n × fee` line whenever a
 *    runner's post-promo entry covers the event's upcharge.
 *  - **Organizer add-ons, delivery fees, category changes, delivery switches
 *    and runner refunds** complete the sum so that
 *    `entries + upcharges − discounts + organizerAddOns + delivery + adjustments === settlement.owed`.
 *    If a legacy row ever breaks checkout's `total = subtotal + …` identity,
 *    an explicit `reconcilingAdjustment` line carries the difference rather
 *    than letting the statement silently disagree with `settle()`.
 *
 * Pure and free of Prisma, so `scripts/check-remittance-statement.ts` verifies
 * the invariant across fixtures without touching a database.
 */

export interface StatementCategory extends SizableCategory {
  id: string;
  name: string;
  price: number;
  /** 2 for a couple category (lib/category-group.ts): its rows say how many couples. */
  groupSize?: number;
  sortOrder: number;
  bibMedalOfId: string | null;
}

export interface StatementAddOnLine {
  name: string;
  unitPrice: number;
  soldBy: string;
  quantity: number;
}

export interface StatementRunner extends Partial<Record<RunnerAddressField, string | null>> {
  id: string;
  listPrice: number;
  promoPrice: number | null;
  category: StatementCategory;
  singletSize: string;
  addOns: StatementAddOnLine[];
}

export interface StatementOrder extends MoneyOrder {
  id: string;
  promoCode: string | null;
  combinedPromoCode: string | null;
  logisticsMethod: string;
  deliveryZone: string | null;
  deliverySplit: boolean;
  runners: StatementRunner[];
}

export type RemittanceStatementCategoryRow = {
  key: string;
  /** Category label as printed ("21K", "21K (promo EARLY)", "Complimentary / Pacer"). */
  label: string;
  categoryName: string;
  complimentary: boolean;
  promoCode: string | null;
  /** Per-runner price in centavos after priced-in promotions, excluding shirt upcharge. */
  unitPrice: number;
  runners: number;
  /** Sum of those runners' category shares in centavos (`runners * unitPrice`). */
  amount: number;
  /** True when built from a group order whose live prices no longer matched its stored subtotal. */
  drifted: boolean;
};

export type RemittanceStatementShirtUpcharge = {
  runners: number;
  unitPrice: number;
  amount: number;
};

export type RemittanceStatementDiscountRow = {
  code: string;
  discountType: string | null;
  kindLabel: string;
  orders: number;
  /** Positive centavos taken off by this order-level promotion. */
  amount: number;
};

export type RemittanceStatementAddOnRow = {
  name: string;
  unitPrice: number;
  quantity: number;
  amount: number;
};

export type RemittanceStatementDeliveryRow = {
  zone: string;
  label: string;
  orders: number;
  addresses: number;
  amount: number;
};

export type RemittanceStatementBalanceState = 'DUE' | 'SETTLED' | 'OVERPAID';

export type RemittanceSettlementKind =
  | 'FULL_SETTLEMENT'
  | 'PARTIAL_PAYOUT'
  | 'FINAL_SETTLEMENT'
  | 'OVERPAID';

export type RemittanceStatementPriorRow = {
  /** Sequence number for a prior PAYOUT, or null for a RETURN. */
  payoutNumber: number | null;
  /** YYYY-MM-DD in Manila. */
  paidOn: string;
  /** Stored method code ("BANK_TRANSFER", "GCASH", ...). */
  method: string;
  /** Positive centavos. */
  amount: number;
  isReturn: boolean;
};

export type RemittanceStatementV1 = {
  v: 1;
  /** 1-based sequence among active payouts on this event (`max(recordedCount, maxRecordedNumber) + 1`, R4). */
  payoutNumber: number;
  /** Whether this payout settles the event in one go, pays a partial tranche, completes prior tranches, or overpays. */
  settlementKind: RemittanceSettlementKind;
  /** Short form of the remittance id, printed in the statement footer for audit cross-reference. */
  remittanceShortId: string | null;
  /** ISO instant when the figures were read ("Figures as of"). */
  figuresAsOf: string;
  event: {
    id: string;
    title: string;
    date: string;
    clientName: string | null;
  };
  entries: {
    rows: RemittanceStatementCategoryRow[];
    totalRunners: number;
    /** Sum of `Registration.subtotal` across PAID orders (list entries + upcharges). */
    listSubtotal: number;
    /** Sum of `rows.amount` (after priced-in promotions, excluding shirt upcharges). */
    subtotal: number;
    shirtUpcharge: RemittanceStatementShirtUpcharge | null;
    hasDriftedRow: boolean;
  };
  discounts: {
    rows: RemittanceStatementDiscountRow[];
    /** Sum of `rows.amount` (order-level promotions deducted here). */
    total: number;
    /** Sum of `Registration.discountAmount` across PAID orders (priced-in + order-level). */
    allDiscountsTotal: number;
  };
  organizerAddOns: {
    rows: RemittanceStatementAddOnRow[];
    /** `total - Σ rows.amount`; non-zero only when a pre-soft-delete runner's lines are gone. */
    unitemizedAmount: number;
    /** Gross organizer add-on sales on PAID orders (before runner refunds, which sit in `adjustments`). */
    total: number;
  };
  delivery: {
    rows: RemittanceStatementDeliveryRow[];
    totalOrders: number;
    totalAddresses: number;
    total: number;
  };
  adjustments: {
    categoryChanges: {
      count: number;
      charged: number;
      changeFees: number;
      transactionFees: number;
      refunded: number;
      toRefund: number;
      /** Net contribution to organizer owed (`settlement.changes.owed`). */
      owed: number;
    } | null;
    deliverySwitches: {
      count: number;
      /** Net contribution to organizer owed (`settlement.switches.owed`). */
      owed: number;
    } | null;
    runnerRefunds: {
      count: number;
      /** Total refunded to runners (`settlement.refunds.amount`). */
      totalAmount: number;
      /** Part still REFUND_DUE (`settlement.refunds.toRefund`). */
      toRefund: number;
      /** Part paid directly by the organizer (`settlement.refunds.organizerPaid`), already netted off remitted. */
      organizerPaid: number;
      /** Net deduction on organizer owed: `-(amount - runAsOneAddOns)`. */
      owedImpact: number;
    } | null;
    /** Explicit reconciling residual (`settlement.owed - breakdownSum`); 0 on every consistent order. */
    reconcilingAdjustment: number;
  };
  computation: {
    paidOrders: number;
    collected: number;
    platformFees: number;
    hasChangeFees: boolean;
    runAsOneAddOns: number;
    processingFees: number;
    owed: number;
    /** Net other/previous remittances after organizer-paid refunds. */
    previousRemitted: number;
    /** Other/previous payouts less returns, before organizer-paid refunds. */
    previousPayoutsNetOfReturns: number;
    /** Itemized prior RECORDED payouts and returns that sum to `previousPayoutsNetOfReturns` (R1, D2). */
    previousRemittances: RemittanceStatementPriorRow[];
    /** Organizer-paid runner refunds netted off `previousPayoutsNetOfReturns`. */
    organizerPaidRefunds: number;
    /** True on a live R3 statement when payouts recorded after this row are also inside `previousRemitted`. */
    includesLaterPayouts: boolean;
    thisPayout: number;
    balanceAfter: number;
    balanceState: RemittanceStatementBalanceState;
  };
};

export type BuildRemittanceStatementInput = {
  event: {
    id: string;
    title: string;
    date: string;
    clientName: string | null;
    shirtSizeUpcharge: number;
  };
  orders: StatementOrder[];
  /** Gross organizer add-on total summed on PAID orders (`addOnTotal - addOnRunAsOneTotal`). */
  grossOrganizerAddOns: number;
  settlement: Settlement;
  payoutNumber: number;
  remittanceId?: string | null;
  thisPayout: number;
  /**
   * Owner override when `balanceAfter === 0`: marks a full-to-date payout on an
   * still-open event as `PARTIAL_PAYOUT` because more registrations will follow.
   * Ignored when `balanceAfter !== 0` so math still governs under/overpayments.
   */
  forcePartial?: boolean;
  /** Itemized prior RECORDED payouts and returns (chronological). */
  previousRemittances?: RemittanceStatementPriorRow[];
  /**
   * Gross payouts less returns from all RECORDED remittances *other* than this
   * payout row. Defaults to summing `previousRemittances` when given, else
   * `settlement.remitted + settlement.refunds.organizerPaid`.
   */
  otherRemittedGross?: number;
  includesLaterPayouts?: boolean;
  /** Optional map of single-use voucher code → `PromoCode.batchLabel`, so voucher batches collapse. */
  promoBatchLabels?: ReadonlyMap<string, string>;
  figuresAsOf?: Date;
};

/** Classifies a payout from the balance left after it, prior payouts, and an optional ongoing-event override. */
export function classifyPayoutSettlement(
  balanceAfter: number,
  hasPriorPayouts: boolean,
  forcePartial = false,
): RemittanceSettlementKind {
  if (balanceAfter > 0) return 'PARTIAL_PAYOUT';
  if (balanceAfter < 0) return 'OVERPAID';
  if (forcePartial) return 'PARTIAL_PAYOUT';
  return hasPriorPayouts ? 'FINAL_SETTLEMENT' : 'FULL_SETTLEMENT';
}

export const SETTLEMENT_KIND_LABELS: Record<RemittanceSettlementKind, string> = {
  FULL_SETTLEMENT: 'Full Settlement',
  PARTIAL_PAYOUT: 'Partial Payout',
  FINAL_SETTLEMENT: 'Final Settlement',
  OVERPAID: 'Advance Payout',
};

/**
 * Headline label for the statement header, PDF filename, and remittance row chip:
 * single-tranche full payouts read simply "Full Settlement" so organizers do
 * not wonder whether a "Payout 2" is coming; multi-tranche payouts include `Payout n`.
 */
export function statementHeaderLabel(
  statement: Pick<RemittanceStatementV1, 'settlementKind' | 'payoutNumber'>,
): string {
  switch (statement.settlementKind) {
    case 'FULL_SETTLEMENT':
      return 'Full Settlement';
    case 'PARTIAL_PAYOUT':
      return `Partial Payout · Payout ${statement.payoutNumber}`;
    case 'FINAL_SETTLEMENT':
      return `Final Settlement · Payout ${statement.payoutNumber}`;
    case 'OVERPAID':
      return `Advance Payout · Payout ${statement.payoutNumber}`;
  }
}

/** Short display code for a remittance id (last 8 chars uppercased, readable beside Payout n). */
export function shortRemittanceId(id: string): string {
  const clean = id.trim();
  return clean.slice(-8).toUpperCase();
}

function promoDisplayName(code: string | null | undefined, batchLabels?: ReadonlyMap<string, string>): string {
  const trimmed = (code ?? '').trim();
  if (!trimmed) return 'PROMO';
  return batchLabels?.get(trimmed) ?? trimmed;
}

/** Category sort matching `CATEGORY_ORDER` in `category-order.ts`: sortOrder, parent before Bib+Medal, id. */
function compareCategories(a: StatementCategory, b: StatementCategory): number {
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  const aChild = a.bibMedalOfId !== null ? 1 : 0;
  const bChild = b.bibMedalOfId !== null ? 1 : 0;
  if (aChild !== bChild) return aChild - bChild;
  if ((a.bibMedalOfId ?? '') !== (b.bibMedalOfId ?? '')) {
    return (a.bibMedalOfId ?? '').localeCompare(b.bibMedalOfId ?? '');
  }
  return a.id.localeCompare(b.id);
}

/**
 * " · 3 couples" after a couple category's row (COUPLE_CATEGORY_PLAN.md). The
 * row still counts runners at the per-runner price, so it sums like every
 * other; the label says what they were sold as. A fixed promotion's odd
 * centavo can put two partners on two rows, and a row with an odd count
 * says only that it is a couple category.
 */
function coupleNote(category: StatementCategory | null, runners: number): string {
  if (!isCouple(category)) return '';
  const couples = runners / COUPLE_GROUP_SIZE;
  return Number.isInteger(couples) ? ` · ${couples} ${couples === 1 ? 'couple' : 'couples'}` : ' · couple';
}

type CategoryAccumulator = {
  category: StatementCategory | null;
  complimentary: boolean;
  promoCode: string | null;
  unitPrice: number;
  runners: number;
  amount: number;
  drifted: boolean;
};

export function buildRemittanceStatement(input: BuildRemittanceStatementInput): RemittanceStatementV1 {
  const {
    event,
    orders,
    grossOrganizerAddOns,
    settlement,
    payoutNumber,
    remittanceId = null,
    thisPayout,
    includesLaterPayouts = false,
    promoBatchLabels,
    figuresAsOf = new Date(),
  } = input;

  const upchargePerRunner = Math.max(0, event.shirtSizeUpcharge);

  const categoryGroups = new Map<string, CategoryAccumulator>();
  const discountGroups = new Map<
    string,
    { code: string; discountType: string | null; kindLabel: string; orders: number; amount: number }
  >();
  const addOnGroups = new Map<string, RemittanceStatementAddOnRow>();
  const deliveryGroups = new Map<string, RemittanceStatementDeliveryRow>();

  let totalRunners = 0;
  let listSubtotal = 0;
  let allDiscountsTotal = 0;
  let upchargeRunners = 0;
  let upchargeAmount = 0;

  for (const order of orders) {
    listSubtotal += order.subtotal;
    allDiscountsTotal += order.discountAmount;

    const moneyRunners: MoneyRunner[] = order.runners.map(r => ({
      listPrice: r.listPrice,
      promoPrice: r.promoPrice,
      category: r.category,
      singletSize: r.singletSize,
      addOns: r.addOns,
    }));

    const natural = runnerEntries(moneyRunners, upchargePerRunner);
    const naturalSum = natural.reduce((sum, entry) => sum + entry, 0);
    // Single-runner orders recover their checkout price directly from `subtotal`;
    // only a rescaled group order can produce proportional centavo estimates (Batch 0 Q1).
    const orderDrifted = order.runners.length > 0 && naturalSum !== order.subtotal;
    const groupPriceDrifted = order.runners.length > 1 && orderDrifted;

    const split = splitOrderMoney(order, moneyRunners, upchargePerRunner);
    const orderDiscountType = asDiscountType(order.discountType);

    for (let i = 0; i < order.runners.length; i++) {
      const runner = order.runners[i];
      const money = split[i];
      totalRunners += 1;

      const dealShare =
        orderDiscountType === DISCOUNT_TYPES.BUY_X_GET_Y ? money.discount : money.combinedDiscount;
      const pricedShare = money.discount - dealShare;
      const chargedBeforeDeal = money.entryPrice - pricedShare;

      const liveUpcharge = shirtSizeUpchargeFor(
        { categoryId: runner.category.id, singletSize: runner.singletSize },
        [runner.category],
        upchargePerRunner,
      );
      // Count a runner in the n × fee shirt-upcharge line whenever they carry
      // the event's upcharge and their post-promo charge covers it (so ₱0 pacers
      // and FREE_ENTRY seats stay ₱0 rather than inventing a paid upcharge).
      const runnerUpcharge =
        liveUpcharge > 0 && chargedBeforeDeal >= liveUpcharge ? liveUpcharge : 0;
      if (runnerUpcharge > 0) {
        upchargeRunners += 1;
        upchargeAmount += runnerUpcharge;
      }

      const categoryUnitPrice = chargedBeforeDeal - runnerUpcharge;
      const isComplimentarySeat =
        (orderDiscountType === DISCOUNT_TYPES.PACER ||
          orderDiscountType === DISCOUNT_TYPES.FREE_ENTRY ||
          pricedShare > 0) &&
        categoryUnitPrice === 0 &&
        runnerUpcharge === 0;

      // Single-runner drifted orders whose price changed since checkout without
      // a promo still flag the footnote when their recovered unit price differs
      // from the current category price.
      const rowDrifted =
        !isComplimentarySeat &&
        (groupPriceDrifted ||
          (orderDrifted && pricedShare === 0 && categoryUnitPrice !== runner.category.price));

      if (isComplimentarySeat) {
        const key = 'complimentary';
        const existing = categoryGroups.get(key);
        if (existing) {
          existing.runners += 1;
        } else {
          categoryGroups.set(key, {
            category: null,
            complimentary: true,
            promoCode: null,
            unitPrice: 0,
            runners: 1,
            amount: 0,
            drifted: false,
          });
        }
      } else {
        const promoLabel =
          pricedShare > 0 ? promoDisplayName(order.promoCode, promoBatchLabels) : null;
        const key = `cat:${runner.category.id}:${categoryUnitPrice}:${promoLabel ?? ''}`;
        const existing = categoryGroups.get(key);
        if (existing) {
          existing.runners += 1;
          existing.amount += categoryUnitPrice;
          existing.drifted = existing.drifted || rowDrifted;
        } else {
          categoryGroups.set(key, {
            category: runner.category,
            complimentary: false,
            promoCode: promoLabel,
            unitPrice: categoryUnitPrice,
            runners: 1,
            amount: categoryUnitPrice,
            drifted: rowDrifted,
          });
        }
      }

      for (const addOn of runner.addOns) {
        if (asSeller(addOn.soldBy) !== 'ORGANIZER') continue;
        if (addOn.quantity <= 0) continue;
        const lineKey = `${addOn.name}\u0000${addOn.unitPrice}`;
        const lineAmount = addOn.unitPrice * addOn.quantity;
        const existing = addOnGroups.get(lineKey);
        if (existing) {
          existing.quantity += addOn.quantity;
          existing.amount += lineAmount;
        } else {
          addOnGroups.set(lineKey, {
            name: addOn.name,
            unitPrice: addOn.unitPrice,
            quantity: addOn.quantity,
            amount: lineAmount,
          });
        }
      }
    }

    // Order-level discounts (Q4 §3): standalone BUY_X_GET_Y on `promoCode`, or
    // the combined BUY_X_GET_Y half (`combinedDiscountAmount`) on `combinedPromoCode`.
    const standaloneDeal =
      orderDiscountType === DISCOUNT_TYPES.BUY_X_GET_Y
        ? order.discountAmount
        : 0;
    const combinedDeal =
      orderDiscountType !== DISCOUNT_TYPES.BUY_X_GET_Y
        ? Math.min(order.combinedDiscountAmount, order.discountAmount)
        : 0;

    if (standaloneDeal > 0) {
      const code = promoDisplayName(order.promoCode, promoBatchLabels);
      const key = `${DISCOUNT_TYPES.BUY_X_GET_Y}:${code}`;
      const existing = discountGroups.get(key);
      if (existing) {
        existing.orders += 1;
        existing.amount += standaloneDeal;
      } else {
        discountGroups.set(key, {
          code,
          discountType: DISCOUNT_TYPES.BUY_X_GET_Y,
          kindLabel: DISCOUNT_TYPE_LABELS.BUY_X_GET_Y,
          orders: 1,
          amount: standaloneDeal,
        });
      }
    }
    if (combinedDeal > 0) {
      const code = promoDisplayName(order.combinedPromoCode ?? order.promoCode, promoBatchLabels);
      const key = `${DISCOUNT_TYPES.BUY_X_GET_Y}:${code}`;
      const existing = discountGroups.get(key);
      if (existing) {
        existing.orders += 1;
        existing.amount += combinedDeal;
      } else {
        discountGroups.set(key, {
          code,
          discountType: DISCOUNT_TYPES.BUY_X_GET_Y,
          kindLabel: DISCOUNT_TYPE_LABELS.BUY_X_GET_Y,
          orders: 1,
          amount: combinedDeal,
        });
      }
    }

    // Delivery fees by zone (Q4 §4): a legacy `deliverySplit` order counts one
    // parcel per distinct runner home address (`groupByAddress`); ordinary
    // delivery orders ship to one address.
    if (order.deliveryFee > 0 || asLogisticsMethod(order.logisticsMethod) === LOGISTICS_METHODS.DELIVERY) {
      if (order.deliveryFee > 0) {
        const normalizedZone = asDeliveryZone(order.deliveryZone);
        const zoneKey = normalizedZone ?? 'DELIVERY';
        const zoneLabel = normalizedZone ? deliveryZoneLabel(normalizedZone) : 'Standard Delivery';
        const addresses =
          order.deliverySplit && order.runners.length > 0
            ? groupByAddress(order.runners).length
            : 1;
        const existing = deliveryGroups.get(zoneKey);
        if (existing) {
          existing.orders += 1;
          existing.addresses += addresses;
          existing.amount += order.deliveryFee;
        } else {
          deliveryGroups.set(zoneKey, {
            zone: zoneKey,
            label: zoneLabel,
            orders: 1,
            addresses,
            amount: order.deliveryFee,
          });
        }
      }
    }
  }

  const sortedCategories = [...categoryGroups.entries()]
    .sort(([, a], [, b]) => {
      if (a.complimentary !== b.complimentary) return a.complimentary ? 1 : -1;
      if (a.category && b.category) {
        const catCmp = compareCategories(a.category, b.category);
        if (catCmp !== 0) return catCmp;
      }
      // Regular list-price row ahead of promo-priced rows for the same category.
      const aHasPromo = a.promoCode !== null ? 1 : 0;
      const bHasPromo = b.promoCode !== null ? 1 : 0;
      if (aHasPromo !== bHasPromo) return aHasPromo - bHasPromo;
      if (a.unitPrice !== b.unitPrice) return b.unitPrice - a.unitPrice;
      return (a.promoCode ?? '').localeCompare(b.promoCode ?? '');
    })
    .map(([key, row]): RemittanceStatementCategoryRow => {
      const categoryName = row.complimentary ? 'Complimentary / Pacer' : row.category!.name;
      const named = row.promoCode ? `${categoryName} (promo ${row.promoCode})` : categoryName;
      const label = row.complimentary ? 'Complimentary / Pacer' : `${named}${coupleNote(row.category, row.runners)}`;
      return {
        key,
        label,
        categoryName,
        complimentary: row.complimentary,
        promoCode: row.promoCode,
        unitPrice: row.unitPrice,
        runners: row.runners,
        amount: row.amount,
        drifted: row.drifted,
      };
    });

  const entriesSubtotal = sortedCategories.reduce((sum, row) => sum + row.amount, 0);
  const shirtUpcharge: RemittanceStatementShirtUpcharge | null =
    upchargeAmount > 0
      ? { runners: upchargeRunners, unitPrice: upchargePerRunner, amount: upchargeAmount }
      : null;

  const discountRows = [...discountGroups.values()].sort(
    (a, b) => b.amount - a.amount || a.code.localeCompare(b.code),
  );
  const discountsTotal = discountRows.reduce((sum, row) => sum + row.amount, 0);

  const addOnRows = [...addOnGroups.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || b.unitPrice - a.unitPrice,
  );
  const itemizedOrganizerAddOns = addOnRows.reduce((sum, row) => sum + row.amount, 0);
  const unitemizedAddOns = grossOrganizerAddOns - itemizedOrganizerAddOns;

  const zoneOrder: Record<string, number> = {
    [DELIVERY_ZONES.INSIDE]: 0,
    [DELIVERY_ZONES.OUTSIDE]: 1,
    DELIVERY: 2,
  };
  const deliveryRows = [...deliveryGroups.values()].sort(
    (a, b) => (zoneOrder[a.zone] ?? 9) - (zoneOrder[b.zone] ?? 9),
  );
  const deliveryTotalOrders = deliveryRows.reduce((sum, row) => sum + row.orders, 0);
  const deliveryTotalAddresses = deliveryRows.reduce((sum, row) => sum + row.addresses, 0);
  const deliveryTotal = deliveryRows.reduce((sum, row) => sum + row.amount, 0);

  const categoryChanges =
    settlement.changes.changes > 0
      ? {
          count: settlement.changes.changes,
          charged: settlement.changes.charged,
          changeFees: settlement.changes.changeFees,
          transactionFees: settlement.changes.transactionFees,
          refunded: settlement.changes.refunded,
          toRefund: settlement.changes.toRefund,
          owed: settlement.changes.owed,
        }
      : null;

  const deliverySwitches =
    settlement.switches.switches > 0
      ? {
          count: settlement.switches.switches,
          owed: settlement.switches.owed,
        }
      : null;

  // A runner refund reduces what the organizer is owed by its entry + organizer
  // add-on part (`amount - runAsOneAddOns`), since Run As One's add-on refund
  // comes off Run As One's own merchandise line instead (`settlement.ts:262-269`).
  const refundOwedImpact =
    settlement.refunds.refunds > 0
      ? -(settlement.refunds.amount - settlement.refunds.runAsOneAddOns)
      : 0;

  const runnerRefunds =
    settlement.refunds.refunds > 0
      ? {
          count: settlement.refunds.refunds,
          totalAmount: settlement.refunds.amount,
          toRefund: settlement.refunds.toRefund,
          organizerPaid: settlement.refunds.organizerPaid,
          owedImpact: refundOwedImpact,
        }
      : null;

  const breakdownBeforeReconcile =
    entriesSubtotal +
    (shirtUpcharge?.amount ?? 0) -
    discountsTotal +
    grossOrganizerAddOns +
    deliveryTotal +
    (categoryChanges?.owed ?? 0) +
    (deliverySwitches?.owed ?? 0) +
    refundOwedImpact;

  const reconcilingAdjustment = settlement.owed - breakdownBeforeReconcile;

  const organizerPaidRefunds = settlement.refunds.organizerPaid;
  const previousRemittances = input.previousRemittances ?? [];
  const computedPriorGross = previousRemittances.reduce(
    (sum, row) => sum + (row.isReturn ? -row.amount : row.amount),
    0,
  );
  const previousPayoutsNetOfReturns =
    input.otherRemittedGross ??
    (input.previousRemittances
      ? computedPriorGross
      : settlement.remitted + organizerPaidRefunds);
  const previousRemitted = previousPayoutsNetOfReturns - organizerPaidRefunds;
  const balanceAfter = settlement.owed - previousRemitted - thisPayout;
  const balanceState: RemittanceStatementBalanceState =
    balanceAfter > 0 ? 'DUE' : balanceAfter < 0 ? 'OVERPAID' : 'SETTLED';
  const hasPriorPayouts =
    previousRemittances.some(row => !row.isReturn) ||
    (!input.previousRemittances && (previousPayoutsNetOfReturns > 0 || payoutNumber > 1));
  const settlementKind = classifyPayoutSettlement(
    balanceAfter,
    hasPriorPayouts,
    Boolean(input.forcePartial),
  );

  return {
    v: 1,
    payoutNumber,
    settlementKind,
    remittanceShortId: remittanceId ? shortRemittanceId(remittanceId) : null,
    figuresAsOf: figuresAsOf.toISOString(),
    event: {
      id: event.id,
      title: event.title,
      date: event.date,
      clientName: event.clientName,
    },
    entries: {
      rows: sortedCategories,
      totalRunners,
      listSubtotal,
      subtotal: entriesSubtotal,
      shirtUpcharge,
      hasDriftedRow: sortedCategories.some(row => row.drifted),
    },
    discounts: {
      rows: discountRows,
      total: discountsTotal,
      allDiscountsTotal,
    },
    organizerAddOns: {
      rows: addOnRows,
      unitemizedAmount: unitemizedAddOns,
      total: grossOrganizerAddOns,
    },
    delivery: {
      rows: deliveryRows,
      totalOrders: deliveryTotalOrders,
      totalAddresses: deliveryTotalAddresses,
      total: deliveryTotal,
    },
    adjustments: {
      categoryChanges,
      deliverySwitches,
      runnerRefunds,
      reconcilingAdjustment,
    },
    computation: {
      paidOrders: settlement.paidOrders,
      collected: settlement.collected,
      platformFees: settlement.platformFees,
      hasChangeFees: settlement.changes.changeFees > 0,
      runAsOneAddOns: settlement.addOns.runAsOne,
      processingFees: settlement.transactionFees,
      owed: settlement.owed,
      previousRemitted,
      previousPayoutsNetOfReturns,
      previousRemittances,
      organizerPaidRefunds,
      includesLaterPayouts,
      thisPayout,
      balanceAfter,
      balanceState,
    },
  };
}

/** Sum of every itemized/adjustment section on a v1 statement — must equal `statement.computation.owed`. */
export function sumStatementSections(statement: RemittanceStatementV1): number {
  return (
    statement.entries.subtotal +
    (statement.entries.shirtUpcharge?.amount ?? 0) -
    statement.discounts.total +
    statement.organizerAddOns.total +
    statement.delivery.total +
    (statement.adjustments.categoryChanges?.owed ?? 0) +
    (statement.adjustments.deliverySwitches?.owed ?? 0) +
    (statement.adjustments.runnerRefunds?.owedImpact ?? 0) +
    statement.adjustments.reconcilingAdjustment
  );
}

/** Narrow a stored `Remittance.statement` Json value to a known v1 snapshot, or null. */
export function asRemittanceStatement(raw: unknown): RemittanceStatementV1 | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<RemittanceStatementV1>;
  if (candidate.v !== 1) return null;
  if (
    typeof candidate.payoutNumber !== 'number' ||
    typeof candidate.figuresAsOf !== 'string' ||
    !candidate.event ||
    !candidate.entries ||
    !candidate.discounts ||
    !candidate.organizerAddOns ||
    !candidate.delivery ||
    !candidate.adjustments ||
    !candidate.computation
  ) {
    return null;
  }
  const previousRemittances = Array.isArray(candidate.computation.previousRemittances)
    ? candidate.computation.previousRemittances
    : [];
  const hasPriorPayouts =
    previousRemittances.some(r => !r.isReturn) ||
    candidate.computation.previousPayoutsNetOfReturns > 0 ||
    candidate.payoutNumber > 1;
  const settlementKind =
    candidate.settlementKind ??
    classifyPayoutSettlement(candidate.computation.balanceAfter, hasPriorPayouts);

  return {
    ...(candidate as RemittanceStatementV1),
    settlementKind,
    computation: {
      ...candidate.computation,
      previousRemittances,
    },
  };
}

export interface NumberableRemittance {
  id: string;
  kind: string;
  status: string;
  frozenPayoutNumber?: number | null;
}

/**
 * Assigns each chronological PAYOUT row its 1-based number and computes the
 * next number for a new payout (`max(recordedCount, maxRecordedNumber) + 1`):
 *  - A typo voided before later payouts leaves no gap (re-recording is still Payout 1).
 *  - If Payout 2 is already RECORDED and Payout 1 is voided afterwards, the next
 *    payout becomes Payout 3 so active statements never collide.
 */
export function assignPayoutNumbers(rows: readonly NumberableRemittance[]): {
  byId: Map<string, number>;
  nextPayoutNumber: number;
} {
  const byId = new Map<string, number>();
  let recordedCount = 0;
  let highestRecorded = 0;

  for (const row of rows) {
    if (asRemittanceKind(row.kind) !== 'PAYOUT') continue;
    const frozen =
      typeof row.frozenPayoutNumber === 'number' && row.frozenPayoutNumber > 0
        ? row.frozenPayoutNumber
        : null;
    if (row.status === 'RECORDED') {
      const assigned = frozen ?? Math.max(recordedCount, highestRecorded) + 1;
      recordedCount += 1;
      highestRecorded = Math.max(highestRecorded, assigned);
      byId.set(row.id, assigned);
    } else {
      const assigned = frozen ?? Math.max(recordedCount, highestRecorded) + 1;
      byId.set(row.id, assigned);
    }
  }

  return {
    byId,
    nextPayoutNumber: Math.max(recordedCount, highestRecorded) + 1,
  };
}

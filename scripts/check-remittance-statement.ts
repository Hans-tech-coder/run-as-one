import {
  assignPayoutNumbers,
  buildRemittanceStatement,
  classifyPayoutSettlement,
  statementHeaderLabel,
  sumStatementSections,
  type RemittanceStatementPriorRow,
  type StatementCategory,
  type StatementOrder,
  type StatementRunner,
} from '../src/lib/remittance-statement';
import {
  NO_CHANGES,
  NO_ORDERS,
  NO_REFUNDS,
  NO_SWITCHES,
  settle,
  type ChangeTotals,
  type OrderTotals,
  type RefundTotals,
  type SwitchTotals,
} from '../src/lib/settlement';

/**
 * Verifies `src/lib/remittance-statement.ts`: every statement's category,
 * shirt-upcharge, discount, add-on, delivery and adjustment lines must sum to
 * `settle().owed` without needing a reconciling entry adjustment (`reconcilingAdjustment === 0`),
 * and `owed - previousRemitted - thisPayout` must match the post-payout balance.
 *
 * Covers the Batch 0 / Batch 1 cases:
 *  - regular & promo-priced seats (`CATEGORY_PRICE`, `PERCENTAGE`),
 *  - complimentary `PACER` and `FREE_ENTRY` seats (including 4XL shirt sizes),
 *  - standalone and combined `BUY_X_GET_Y` group deals,
 *  - 4XL+ shirt size upcharges (`n × fee`),
 *  - a drifted group order whose category price was edited after checkout,
 *  - single-use voucher batch collapsing (`promoBatchLabels`),
 *  - moved runners (counted under checked-out category + `CategoryChange` net),
 *  - organizer vs Run As One add-ons and unitemized add-on reconciliation,
 *  - regular and legacy `deliverySplit` orders, plus paid `LogisticsChange` switches,
 *  - runner refunds (`REFUNDED`, `REFUND_DUE`, and organizer-paid refunds),
 *  - previous payouts net of returns.
 *
 *   PowerShell:
 *     $env:JITI_ALIAS='{"@/":"C:/Users/user/Web Projects/run-as-one/src/"}'
 *     npx jiti scripts/check-remittance-statement.ts
 */

let failures = 0;

const CAT_21K: StatementCategory = {
  id: 'cat-21k',
  name: '21K',
  price: 150000,
  inclusions: ['Race Singlet', 'Finisher Medal'],
  sortOrder: 0,
  bibMedalOfId: null,
};

const CAT_10K: StatementCategory = {
  id: 'cat-10k',
  name: '10K',
  price: 100000,
  inclusions: ['Race Singlet', 'Finisher Medal'],
  sortOrder: 1,
  bibMedalOfId: null,
};

let seq = 0;

function makeRunner(
  category: StatementCategory,
  overrides: Partial<StatementRunner> = {},
): StatementRunner {
  seq += 1;
  return {
    id: `runner-${seq}`,
    listPrice: category.price,
    promoPrice: null,
    category,
    singletSize: 'M',
    addOns: [],
    addressProvince: 'TARLAC',
    addressCity: 'TARLAC CITY',
    addressBarangay: 'SAN ISIDRO',
    addressStreet: '10 RIZAL ST',
    ...overrides,
  };
}

function makeOrder(
  runners: StatementRunner[],
  overrides: Partial<StatementOrder> & { addOnRunAsOneTotal?: number } = {},
): StatementOrder & { totalAmount: number; addOnRunAsOneTotal: number } {
  seq += 1;
  const subtotal =
    overrides.subtotal ?? runners.reduce((sum, r) => sum + r.listPrice, 0);
  const discountAmount = overrides.discountAmount ?? 0;
  const combinedDiscountAmount = overrides.combinedDiscountAmount ?? 0;
  const addOnTotal =
    overrides.addOnTotal ??
    runners.reduce(
      (sum, r) => sum + r.addOns.reduce((s, a) => s + a.unitPrice * a.quantity, 0),
      0,
    );
  const addOnRunAsOneTotal =
    overrides.addOnRunAsOneTotal ??
    runners.reduce(
      (sum, r) =>
        sum +
        r.addOns
          .filter(a => a.soldBy === 'RUN_AS_ONE')
          .reduce((s, a) => s + a.unitPrice * a.quantity, 0),
      0,
    );
  const platformFee = overrides.platformFee ?? runners.length * 4000;
  const deliveryFee = overrides.deliveryFee ?? 0;
  const transactionFee = overrides.transactionFee ?? 0;
  const totalAmount =
    subtotal - discountAmount + addOnTotal + platformFee + deliveryFee + transactionFee;

  return {
    id: `order-${seq}`,
    subtotal,
    discountAmount,
    combinedDiscountAmount,
    discountType: null,
    promoCode: null,
    combinedPromoCode: null,
    addOnTotal,
    addOnRunAsOneTotal,
    platformFee,
    deliveryFee,
    transactionFee,
    logisticsMethod: deliveryFee > 0 ? 'DELIVERY' : 'PICKUP',
    deliveryZone: deliveryFee > 0 ? 'INSIDE' : null,
    deliverySplit: false,
    runners,
    totalAmount,
    ...overrides,
  };
}

function totalsFromOrders(
  orders: (StatementOrder & { totalAmount: number; addOnRunAsOneTotal: number })[],
): { orderTotals: OrderTotals; grossOrganizerAddOns: number } {
  const orderTotals: OrderTotals = { ...NO_ORDERS };
  let grossOrganizerAddOns = 0;
  for (const order of orders) {
    orderTotals.paidOrders += 1;
    orderTotals.collected += order.totalAmount;
    orderTotals.platformFees += order.platformFee;
    orderTotals.transactionFees += order.transactionFee;
    orderTotals.addOnSales += order.addOnTotal;
    orderTotals.runAsOneAddOns += order.addOnRunAsOneTotal;
    grossOrganizerAddOns += order.addOnTotal - order.addOnRunAsOneTotal;
  }
  return { orderTotals, grossOrganizerAddOns };
}

function assertFixture(
  name: string,
  config: {
    orders: (StatementOrder & { totalAmount: number; addOnRunAsOneTotal: number })[];
    shirtSizeUpcharge?: number;
    payoutNumber?: number;
    previousRemittances?: RemittanceStatementPriorRow[];
    previousRemittedGross?: number;
    thisPayout: number;
    changes?: ChangeTotals;
    switches?: SwitchTotals;
    refunds?: RefundTotals;
    promoBatchLabels?: ReadonlyMap<string, string>;
    inspect?: (statement: ReturnType<typeof buildRemittanceStatement>) => string[];
  },
) {
  const { orderTotals, grossOrganizerAddOns } = totalsFromOrders(config.orders);
  const previousGross =
    config.previousRemittedGross ??
    (config.previousRemittances
      ? config.previousRemittances.reduce((s, r) => s + (r.isReturn ? -r.amount : r.amount), 0)
      : 0);
  const settlementBefore = settle(
    orderTotals,
    previousGross,
    config.changes ?? NO_CHANGES,
    config.switches ?? NO_SWITCHES,
    config.refunds ?? NO_REFUNDS,
  );
  const settlementAfter = settle(
    orderTotals,
    previousGross + config.thisPayout,
    config.changes ?? NO_CHANGES,
    config.switches ?? NO_SWITCHES,
    config.refunds ?? NO_REFUNDS,
  );

  const statement = buildRemittanceStatement({
    event: {
      id: 'evt-1',
      title: 'Subic Bay Marathon 2026',
      date: '2026-12-15',
      clientName: 'Subic Runners Club',
      shirtSizeUpcharge: config.shirtSizeUpcharge ?? 0,
    },
    orders: config.orders,
    grossOrganizerAddOns,
    settlement: settlementBefore,
    payoutNumber: config.payoutNumber ?? 2,
    remittanceId: 'cm123456abcd9876',
    thisPayout: config.thisPayout,
    previousRemittances: config.previousRemittances,
    otherRemittedGross: previousGross,
    promoBatchLabels: config.promoBatchLabels,
    figuresAsOf: new Date('2026-12-01T08:00:00Z'),
  });

  const problems: string[] = [];
  const sectionSum = sumStatementSections(statement);
  if (statement.adjustments.reconcilingAdjustment !== 0) {
    problems.push(
      `unexpected reconcilingAdjustment ${statement.adjustments.reconcilingAdjustment} (expected 0)`,
    );
  }
  if (sectionSum !== settlementBefore.owed) {
    problems.push(`sections sum to ${sectionSum}, settle().owed is ${settlementBefore.owed}`);
  }
  if (statement.computation.owed !== settlementBefore.owed) {
    problems.push(
      `computation.owed ${statement.computation.owed}, expected ${settlementBefore.owed}`,
    );
  }
  if (statement.computation.balanceAfter !== settlementAfter.balance) {
    problems.push(
      `balanceAfter ${statement.computation.balanceAfter}, post-payout settle().balance is ${settlementAfter.balance}`,
    );
  }
  for (const row of statement.entries.rows) {
    if (row.runners * row.unitPrice !== row.amount) {
      problems.push(
        `row "${row.label}" ${row.runners} × ${row.unitPrice} !== ${row.amount}`,
      );
    }
  }
  if (
    statement.entries.shirtUpcharge &&
    statement.entries.shirtUpcharge.runners * statement.entries.shirtUpcharge.unitPrice !==
      statement.entries.shirtUpcharge.amount
  ) {
    problems.push('shirtUpcharge runners × unitPrice !== amount');
  }
  if (config.inspect) {
    problems.push(...config.inspect(statement));
  }

  if (problems.length > 0) {
    failures += 1;
    console.error(`FAIL ${name}\n  ${problems.join('\n  ')}`);
  } else {
    console.log(`ok   ${name}`);
  }
}

// 1. Combined CATEGORY_PRICE + BUY_X_GET_Y, regular 10K, 4XL shirt upcharge, pacer, FREE_ENTRY
assertFixture('combined early bird + 5+1 deal, pacer & free-entry seats, and 4XL upcharges', {
  shirtSizeUpcharge: 10000,
  thisPayout: 500000,
  promoBatchLabels: new Map([['VIP-X9K2', 'SPONSOR-BATCH']]),
  orders: [
    // Six 21Ks (list ₱1,500) on EARLY (₱1,200) + 5+1 FREE ("CLUB5PLUS1"); one runner wears 4XL (+₱100)
    makeOrder(
      [
        makeRunner(CAT_21K, { promoPrice: 120000, singletSize: '4XL' }),
        makeRunner(CAT_21K, { promoPrice: 120000 }),
        makeRunner(CAT_21K, { promoPrice: 120000 }),
        makeRunner(CAT_21K, { promoPrice: 120000 }),
        makeRunner(CAT_21K, { promoPrice: 120000 }),
        makeRunner(CAT_21K, { promoPrice: 120000 }),
      ],
      {
        subtotal: 6 * 150000 + 10000,
        discountAmount: 6 * 30000 + 120000,
        combinedDiscountAmount: 120000,
        discountType: 'CATEGORY_PRICE',
        promoCode: 'EARLY',
        combinedPromoCode: 'CLUB5PLUS1',
        transactionFee: 18500,
      },
    ),
    // Two regular 10K runners, one with 5XL (+₱100)
    makeOrder(
      [makeRunner(CAT_10K, { singletSize: '5XL' }), makeRunner(CAT_10K)],
      { subtotal: 2 * 100000 + 10000 },
    ),
    // Pacer in 21K wearing 4XL: 100% free incl. upcharge, fee waived
    makeOrder([makeRunner(CAT_21K, { singletSize: '4XL' })], {
      subtotal: 160000,
      discountAmount: 160000,
      discountType: 'PACER',
      promoCode: 'PACER-ABCD',
      platformFee: 0,
    }),
    // Single-use FREE_ENTRY voucher in 10K: folds into Complimentary / Pacer, never prints voucher code
    makeOrder([makeRunner(CAT_10K)], {
      subtotal: 100000,
      discountAmount: 100000,
      discountType: 'FREE_ENTRY',
      promoCode: 'FREE-9H3M',
      platformFee: 0,
    }),
    // Single-use 20%-off voucher from a batch: collapses under batchLabel "SPONSOR-BATCH"
    makeOrder([makeRunner(CAT_10K, { promoPrice: 80000 })], {
      subtotal: 100000,
      discountAmount: 20000,
      discountType: 'PERCENTAGE',
      promoCode: 'VIP-X9K2',
    }),
  ],
  inspect: s => {
    const errs: string[] = [];
    const labels = s.entries.rows.map(r => `${r.label}:${r.runners}@${r.unitPrice}`);
    const expected = [
      '21K (promo EARLY):6@120000',
      '10K:2@100000',
      '10K (promo SPONSOR-BATCH):1@80000',
      'Complimentary / Pacer:2@0',
    ];
    if (JSON.stringify(labels) !== JSON.stringify(expected)) {
      errs.push(`category rows ${JSON.stringify(labels)} !== ${JSON.stringify(expected)}`);
    }
    if (s.entries.shirtUpcharge?.runners !== 2 || s.entries.shirtUpcharge.amount !== 20000) {
      errs.push(`expected 2 paid shirt upcharges (20000), got ${JSON.stringify(s.entries.shirtUpcharge)}`);
    }
    if (
      s.discounts.rows.length !== 1 ||
      s.discounts.rows[0].code !== 'CLUB5PLUS1' ||
      s.discounts.rows[0].amount !== 120000
    ) {
      errs.push(`expected BXGY discount CLUB5PLUS1=120000, got ${JSON.stringify(s.discounts.rows)}`);
    }
    if (s.entries.hasDriftedRow) errs.push('unexpected drifted flag on undrifted fixture');
    return errs;
  },
});

// 1b. Couples: rows stay runners x per-runner price, the label says how many couples
{
  const COUPLE: StatementCategory = { ...CAT_10K, id: 'cat-couple', name: '10K COUPLE', price: 90000, sortOrder: 2, groupSize: 2 };
  const pair = (promoPrice: number | null = null) => [makeRunner(COUPLE, { promoPrice }), makeRunner(COUPLE, { promoPrice })];
  assertFixture('couples beside solo, one on a sale price', {
    thisPayout: 100000,
    orders: [
      makeOrder(pair()),
      makeOrder(pair()),
      makeOrder(pair(80000), { subtotal: 180000, discountAmount: 20000, discountType: 'CATEGORY_PRICE', promoCode: 'LOVE' }),
      makeOrder([makeRunner(CAT_10K)]),
    ],
    inspect: s => {
      const got = s.entries.rows.map(r => `${r.label}:${r.runners}@${r.unitPrice}`).sort();
      const want = ['10K COUPLE (promo LOVE) · 1 couple:2@80000', '10K COUPLE · 2 couples:4@90000', '10K:1@100000'].sort();
      return JSON.stringify(got) === JSON.stringify(want) ? [] : [`couple rows ${JSON.stringify(got)} !== ${JSON.stringify(want)}`];
    },
  });
}

// 2. Drifted 3-runner group order (category price raised after checkout, odd centavo share)
assertFixture('drifted group order recovers exact subtotal and flags drifted rows', {
  thisPayout: 300000,
  orders: [
    // Checked out when 21K was ₱1,333.33-ish total ₱4,000 across 3 runners; live 21K is now ₱1,500
    makeOrder([makeRunner(CAT_21K), makeRunner(CAT_21K), makeRunner(CAT_21K)], {
      subtotal: 400000,
    }),
  ],
  inspect: s => {
    const errs: string[] = [];
    if (!s.entries.hasDriftedRow) errs.push('expected hasDriftedRow=true on drifted group');
    if (s.entries.subtotal !== 400000) {
      errs.push(`expected recovered subtotal 400000, got ${s.entries.subtotal}`);
    }
    if (!s.entries.rows.every(r => r.drifted)) {
      errs.push('expected all drifted group rows to carry drifted=true');
    }
    return errs;
  },
});

// 3. Full lifecycle: moved runner, organizer & RAO add-ons + unitemized add-on, split delivery,
//    category change, delivery switch, organizer-paid & due runner refunds, previous payout & return
assertFixture('full settlement lifecycle with add-ons, split delivery, changes, switches, refunds, and returns', {
  previousRemittedGross: 250000 - 30000, // ₱2,500 payout less ₱300 return
  thisPayout: 200000,
  changes: {
    changes: 1,
    charged: 56000, // ₱500 diff + ₱50 change fee + ₱10 processing
    changeFees: 5000,
    transactionFees: 1000,
    refunded: 0,
    toRefund: 0,
  },
  switches: {
    switches: 1,
    charged: 21000, // ₱200 delivery + ₱10 processing
    fees: 20000,
    transactionFees: 1000,
  },
  refunds: {
    refunds: 2,
    amount: 245000, // runner 1: ₱1,000 entry + ₱350 org cap = ₱1,350 (paid by organizer); runner 2: ₱1,000 + ₱100 RAO cap = ₱1,100 (REFUND_DUE)
    toRefund: 110000,
    addOnSales: 45000,
    runAsOneAddOns: 10000,
    organizerPaid: 135000,
  },
  orders: [
    // Split delivery order across 2 distinct households, plus organizer & RAO add-ons,
    // plus ₱150 of legacy unitemized organizer add-on from a pre-soft-delete runner
    makeOrder(
      [
        // Moved runner: `paidMoneyRunner` already handed over checked-out 10K as `category`
        makeRunner(CAT_10K, {
          addressStreet: '1 MAIN ST',
          addOns: [
            { name: 'FINISHER CAP', unitPrice: 35000, soldBy: 'ORGANIZER', quantity: 2 },
            { name: 'RAO STICKER PACK', unitPrice: 10000, soldBy: 'RUN_AS_ONE', quantity: 1 },
          ],
        }),
        makeRunner(CAT_21K, {
          addressStreet: '2 SECOND AVE',
          addOns: [{ name: 'FINISHER CAP', unitPrice: 35000, soldBy: 'ORGANIZER', quantity: 1 }],
        }),
        makeRunner(CAT_10K, {
          addressStreet: '1 MAIN ST', // Same household as runner 1 → 2 distinct addresses total
        }),
      ],
      {
        addOnTotal: 3 * 35000 + 10000 + 15000, // +₱150 unitemized organizer add-on
        addOnRunAsOneTotal: 10000,
        deliveryFee: 40000,
        logisticsMethod: 'DELIVERY',
        deliveryZone: 'OUTSIDE',
        deliverySplit: true,
      },
    ),
  ],
  inspect: s => {
    const errs: string[] = [];
    if (s.organizerAddOns.rows.length !== 1 || s.organizerAddOns.rows[0].quantity !== 3) {
      errs.push(`expected 3x FINISHER CAP organizer add-on, got ${JSON.stringify(s.organizerAddOns.rows)}`);
    }
    if (s.organizerAddOns.unitemizedAmount !== 15000) {
      errs.push(`expected unitemizedAmount=15000, got ${s.organizerAddOns.unitemizedAmount}`);
    }
    if (s.delivery.totalOrders !== 1 || s.delivery.totalAddresses !== 2) {
      errs.push(`expected 1 order / 2 distinct addresses, got ${JSON.stringify(s.delivery)}`);
    }
    if (s.computation.previousPayoutsNetOfReturns !== 220000) {
      errs.push(`expected previousPayoutsNetOfReturns=220000, got ${s.computation.previousPayoutsNetOfReturns}`);
    }
    if (s.computation.previousRemitted !== 85000) {
      errs.push(`expected previousRemitted=85000 (220000 - 135000), got ${s.computation.previousRemitted}`);
    }
    return errs;
  },
});

// 4. Minsanan (single lump-sum full settlement): classified as FULL_SETTLEMENT
assertFixture('single lump-sum payout classifies as FULL_SETTLEMENT', {
  payoutNumber: 1,
  previousRemittances: [],
  thisPayout: 250000,
  orders: [makeOrder([makeRunner(CAT_21K), makeRunner(CAT_10K)])],
  inspect: s => {
    const errs: string[] = [];
    if (s.settlementKind !== 'FULL_SETTLEMENT') {
      errs.push(`expected FULL_SETTLEMENT, got ${s.settlementKind}`);
    }
    if (statementHeaderLabel(s) !== 'Full Settlement') {
      errs.push(`expected header "Full Settlement", got "${statementHeaderLabel(s)}"`);
    }
    return errs;
  },
});

// 5. Partial payout -> Final settlement with itemized previousRemittances
assertFixture('partial tranche followed by final tranche classifies as FINAL_SETTLEMENT and itemizes prior tranches', {
  payoutNumber: 2,
  previousRemittances: [
    { payoutNumber: 1, paidOn: '2026-11-20', method: 'BANK_TRANSFER', amount: 150000, isReturn: false },
    { payoutNumber: null, paidOn: '2026-11-25', method: 'GCASH', amount: 20000, isReturn: true },
  ],
  thisPayout: 120000, // Owed is 250000; prior net is 130000; 120000 settles to 0
  orders: [makeOrder([makeRunner(CAT_21K), makeRunner(CAT_10K)])],
  inspect: s => {
    const errs: string[] = [];
    if (s.settlementKind !== 'FINAL_SETTLEMENT') {
      errs.push(`expected FINAL_SETTLEMENT, got ${s.settlementKind}`);
    }
    if (statementHeaderLabel(s) !== 'Final Settlement · Payout 2') {
      errs.push(`expected "Final Settlement · Payout 2", got "${statementHeaderLabel(s)}"`);
    }
    if (s.computation.previousRemittances.length !== 2) {
      errs.push(`expected 2 itemized previousRemittances, got ${s.computation.previousRemittances.length}`);
    }
    if (classifyPayoutSettlement(100000, false) !== 'PARTIAL_PAYOUT') {
      errs.push('expected positive remaining balance to classify as PARTIAL_PAYOUT');
    }
    if (classifyPayoutSettlement(0, false, true) !== 'PARTIAL_PAYOUT') {
      errs.push('expected forcePartial=true on 0 balanceAfter to classify as PARTIAL_PAYOUT');
    }
    if (classifyPayoutSettlement(0, true, true) !== 'PARTIAL_PAYOUT') {
      errs.push('expected forcePartial=true with prior payouts on 0 balanceAfter to classify as PARTIAL_PAYOUT');
    }
    return errs;
  },
});

// 6. R4 payout numbering: voided typo on Payout 1 does not skip to Payout 2,
//    while voiding Payout 1 after Payout 2 is already RECORDED advances to Payout 3
{
  const typoVoidedFirst = assignPayoutNumbers([
    { id: 'r1', kind: 'PAYOUT', status: 'VOIDED', frozenPayoutNumber: 1 },
  ]);
  if (typoVoidedFirst.nextPayoutNumber !== 1) {
    failures += 1;
    console.error(`FAIL R4 voided first payout: expected nextPayoutNumber=1, got ${typoVoidedFirst.nextPayoutNumber}`);
  } else {
    console.log('ok   R4 voided typo before active payouts stays Payout 1');
  }

  const voidedEarlierAfterSecondSent = assignPayoutNumbers([
    { id: 'r1', kind: 'PAYOUT', status: 'VOIDED', frozenPayoutNumber: 1 },
    { id: 'r2', kind: 'PAYOUT', status: 'RECORDED', frozenPayoutNumber: 2 },
  ]);
  if (voidedEarlierAfterSecondSent.nextPayoutNumber !== 3) {
    failures += 1;
    console.error(`FAIL R4 voided earlier after Payout 2: expected nextPayoutNumber=3, got ${voidedEarlierAfterSecondSent.nextPayoutNumber}`);
  } else {
    console.log('ok   R4 voided earlier payout after Payout 2 advances cleanly to Payout 3');
  }
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll remittance statement checks passed.');

import {
  coupleChangeError,
  coupleOf,
  coupleSwitchPrompt,
  entriesLeftLabel,
  isCouple,
  partedCoupleError,
  participantGroupError,
  partnerOf,
  perRunnerPrice,
  readCategoryGroups,
  unitPrice,
  unitsLeft,
} from '../src/lib/category-group';
import { fixedShares } from '../src/lib/couple-promo';
import {
  DISCOUNT_TYPES,
  applyPromo,
  categorySalePrices,
  categorySeatsClaimed,
  freeSlotOffer,
  platformFeeAfterDiscount,
  promoCodeError,
  runnersDiscounted,
  type OrderBasis,
  type PromoTerms,
} from '../src/lib/discount';
import { bestDiscount } from '../src/lib/promo-winner';
import { readBibMedalOptions } from '../src/lib/bib-medal';
import { runnerCategories, runnerPrices } from '../src/lib/shirt-size';

/**
 * The couple rules, checked (docs/plans/COUPLE_CATEGORY_PLAN.md): the price
 * stored per runner, the orders a couple category takes, its slots, and what a
 * promotion does on one. No test runner in this project, so a script; it
 * touches no database. Run it like check-category-price-math.ts:
 *
 *   bash:
 *     JITI_ALIAS='{"@/":"'"$PWD"'/src/"}' npx jiti scripts/check-category-group.ts
 *
 * `withSlotCounts` lives in registration-gate.ts, which opens a Prisma client
 * on import, so it is imported last and lazily: constructing the client needs
 * DATABASE_URL set but connects to nothing.
 */

let failures = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${label}`,
    ok ? '' : `\n      got ${JSON.stringify(actual)} want ${JSON.stringify(expected)}`,
  );
}

// --- Price and reading the form ---
const COUPLE = { id: 'c10', name: '10K COUPLE', price: 90_000, groupSize: 2, inclusions: [] as string[] };
const COUPLE_B = { id: 'c5', name: '5K COUPLE', price: 70_000, groupSize: 2, inclusions: [] as string[] };
const SOLO = { id: 's10', name: '10K SOLO', price: 100_000, groupSize: 1, inclusions: [] as string[] };
const categories = [COUPLE, COUPLE_B, SOLO];

check('couple price is two runners', unitPrice(COUPLE), 180_000);
check('solo price unchanged', unitPrice(SOLO), 100_000);
check('missing groupSize is solo', isCouple({}), false);
check('even centavos halve', perRunnerPrice(180_000, 2), 90_000);
check('odd centavos refused', perRunnerPrice(180_001, 2), null);
check('solo odd centavos kept', perRunnerPrice(180_001, 1), 180_001);
check('units left', [unitsLeft(5, 2), unitsLeft(1, 2), unitsLeft(null, 2), unitsLeft(5, 1)], [2, 0, null, 5]);

const none = { resultsOnly: false, stored: new Map<string, number>() };
const read = (row: Record<string, unknown>, opts: Parameters<typeof readCategoryGroups>[1] = none) =>
  readCategoryGroups([{ name: 'X', price: 1800, slotLimit: null, ...row }], opts);
const fieldOf = (r: ReturnType<typeof readCategoryGroups>) => (r.ok ? 'ok' : r.fault.field);

check('couple stored per runner', read({ groupSize: 2 }), { ok: true, groups: [{ groupSize: 2, price: 90_000 }] });
check('solo stored as typed', read({ groupSize: 1 }), { ok: true, groups: [{ groupSize: 1, price: 180_000 }] });
check('old form, new row: solo', read({}), { ok: true, groups: [{ groupSize: 1, price: 180_000 }] });
check(
  'old form, stored solo: unchanged',
  read({ id: 'a' }, { resultsOnly: false, stored: new Map([['a', 1]]) }),
  { ok: true, groups: [{ groupSize: 1, price: 180_000 }] },
);
check('odd centavo price refused', fieldOf(read({ groupSize: 2, price: 1800.01 })), 'price');
check('odd slots refused on a couple', fieldOf(read({ groupSize: 2, slotLimit: 25 })), 'slotLimit');
check('odd slots fine on solo', fieldOf(read({ groupSize: 1, slotLimit: 25 })), 'ok');
check('any other size refused', [3, 0, '2', null].map(groupSize => fieldOf(read({ groupSize }))), Array(4).fill('groupSize'));
check(
  'results-only sells nothing',
  read({ groupSize: 2 }, { resultsOnly: true, stored: new Map() }),
  { ok: true, groups: [{ groupSize: 1, price: 0 }] },
);
const bib = { name: 'X', price: 1800, bibMedal: { enabled: true, price: 500, slotLimit: '', inclusions: 'Race Bib', opensOn: '' } };
const bibSolo = readBibMedalOptions([bib], true, [false]);
const bibCouple = readBibMedalOptions([bib], true, [true]);
check('Bib + Medal on solo kept', bibSolo.ok && bibSolo.choices[0] !== null, true);
check('Bib + Medal off on couple', bibCouple.ok && bibCouple.choices, [null]);

// --- The gate ---
const order = (...ids: string[]) => ids.map(categoryId => ({ categoryId }));
const refused = (...ids: string[]) => participantGroupError(order(...ids), categories) !== undefined;
check('exactly one couple passes', refused('c10', 'c10'), false);
check('one runner refused', refused('c10'), true);
check('three runners refused', refused('c10', 'c10', 'c10'), true);
check('two couples refused', refused('c10', 'c10', 'c10', 'c10'), true);
check('couple with solo refused', refused('c10', 's10'), true);
check('solo listed first still refused', refused('s10', 'c10'), true);
check('two couple categories refused', refused('c10', 'c5'), true);
check('solo group passes', refused('s10', 's10', 's10'), false);
check('one solo passes', refused('s10'), false);

// --- Promotions ---
function basis(...runners: { categoryId: string; singletSize?: string }[]): OrderBasis {
  const participants = runners.map(r => ({ singletSize: '', ...r }));
  const prices = runnerPrices(participants, categories, 0);
  return {
    runnerPrices: prices,
    runnerCategories: runnerCategories(participants, categories),
    subtotal: prices.reduce((sum, price) => sum + price, 0),
  };
}
function promo(terms: Partial<PromoTerms>): PromoTerms {
  return {
    code: 'CODE', discountType: DISCOUNT_TYPES.PERCENTAGE, discountValue: 10, usageLimit: null, usageCount: 0,
    validFrom: null, validUntil: null, buyQuantity: null, getQuantity: null, automatic: false, ...terms,
  };
}
const pair = basis({ categoryId: 'c10' }, { categoryId: 'c10' });
const six = basis(...Array(6).fill({ categoryId: 's10' }));
const two = basis({ categoryId: 's10' }, { categoryId: 's10' });
const error = (p: PromoTerms, o = pair) => promoCodeError(p, o, p.code);

check('couple subtotal is the couple price', pair.subtotal, 180_000);
check('admin fee is two runners', platformFeeAfterDiscount(5_000, 2, null), 10_000);

check('10% off a couple', applyPromo(promo({}), pair)?.amount, 18_000);
const hundred = promo({ discountType: DISCOUNT_TYPES.FIXED, discountValue: 10_000 });
check('₱100 off a couple, once', applyPromo(hundred, pair)?.amount, 10_000);
check('₱100 off each of two solo, unchanged', applyPromo(hundred, two)?.amount, 20_000);
check('split across both lines', applyPromo(hundred, pair)?.salePriceByRunner, [85_000, 85_000]);
check('counts two runners', runnersDiscounted(hundred, pair), 2);
check(
  'odd centavo on the first runner',
  applyPromo(promo({ discountType: DISCOUNT_TYPES.FIXED, discountValue: 10_001 }), pair)?.salePriceByRunner,
  [84_999, 85_000],
);
check('fixed never below zero', applyPromo(promo({ discountType: DISCOUNT_TYPES.FIXED, discountValue: 500_000 }), pair)?.amount, 180_000);
check('a short line moves to its partner', fixedShares(1_000, [300, 900]), [300, 700]);
check('and back', fixedShares(1_000, [900, 300]), [700, 300]);
check('odd split', fixedShares(101, [900, 900]), [51, 50]);
{
  // ₱1,499 a couple: each half is an odd number of centavos at 25%.
  const oddRunners = [{ ...COUPLE, price: 74_950 }, { ...COUPLE, price: 74_950 }];
  const oddPair: OrderBasis = {
    runnerPrices: [74_950, 74_950],
    runnerCategories: runnerCategories([{ categoryId: 'c10', singletSize: '' }, { categoryId: 'c10', singletSize: '' }], oddRunners),
    subtotal: 149_900,
  };
  const quarter = promo({ discountValue: 25 });
  check('25% off a couple is 25% of the couple price', applyPromo(quarter, oddPair)?.amount, 37_475);
  check('its odd centavo is Runner 1’s', applyPromo(quarter, oddPair)?.salePriceByRunner, [56_212, 56_213]);
  check('100% off a couple is free', applyPromo(promo({ discountValue: 100 }), oddPair)?.amount, 149_900);
  check('25% of solo runners, unchanged', applyPromo(quarter, { ...two, runnerPrices: [74_950, 74_950], subtotal: 149_900 })?.amount, 37_474);

  // One centavo off lands on Runner 1 alone, and still uses two places.
  const centavo = promo({ discountType: DISCOUNT_TYPES.FIXED, discountValue: 1, usageLimit: 2 });
  check('a saving on one partner counts both', runnersDiscounted(centavo, pair), 2);
  check('and both lines carry a price, so release hands two back', applyPromo(centavo, pair)?.salePriceByRunner, [89_999, 90_000]);
  check('no saving counts nobody', runnersDiscounted(promo({ discountValue: 0 }), pair), 0);
}

// --- Picking a couple on a card ---
{
  const ask = { name: '10K COUPLE', index: 0, runnerCount: 1, alreadyCouple: false, secondHasCategory: false, dropped: '' };
  check('one runner is not asked', coupleSwitchPrompt(ask), null);
  check('nor Runner 1 with an empty Runner 2', coupleSwitchPrompt({ ...ask, runnerCount: 2 }), null);
  check('Runner 2 picking it is asked', coupleSwitchPrompt({ ...ask, index: 1, runnerCount: 2 })?.title, 'Switch Both Runners?');
  check('so is Runner 1 over a chosen Runner 2', coupleSwitchPrompt({ ...ask, runnerCount: 2, secondHasCategory: true })?.title, 'Switch Both Runners?');
  check('a third runner is named', coupleSwitchPrompt({ ...ask, runnerCount: 3 })?.title, 'Remove Runner 3?');
  check('couple to couple is not asked', coupleSwitchPrompt({ ...ask, index: 1, runnerCount: 2, alreadyCouple: true }), null);
}

for (const type of [DISCOUNT_TYPES.PERCENTAGE, DISCOUNT_TYPES.FIXED]) {
  const voucher = promo({ discountType: type, usageLimit: 1 });
  check(`${type} voucher refused on a couple`, /single-use voucher/.test(error(voucher) ?? ''), true);
  check(`${type} voucher takes nothing`, applyPromo(voucher, pair), null);
  check(`${type} voucher still works solo`, error(voucher, two), null);
  const oneLeft = promo({ discountType: type, usageLimit: 10, usageCount: 9 });
  check(`${type} with 1 left refused`, /only 1 place left/.test(error(oneLeft) ?? ''), true);
  check(`${type} with 1 left splits solo, unchanged`, runnersDiscounted(oneLeft, two), 1);
  check(`${type} with 2 left fits`, runnersDiscounted(promo({ discountType: type, usageLimit: 10, usageCount: 8 }), pair), 2);
}
check(
  'a code for another category says so, not the cap',
  error(promo({ usageLimit: 1, categoryIds: ['s10'], categoryNames: ['10K SOLO'] })),
  'CODE is only for 10K SOLO runners.',
);

const sale = (usageLimit: number | null, usageCount = 0, rest: Partial<PromoTerms> = {}) =>
  promo({
    discountType: DISCOUNT_TYPES.CATEGORY_PRICE, discountValue: 0, automatic: true,
    categoryPrices: [{ categoryId: 'c10', price: 80_000, usageLimit, usageCount }], ...rest,
  });
check('couple sale price', applyPromo(sale(null), pair)?.amount, 20_000);
check('couple takes two seats', [...categorySeatsClaimed(sale(10), pair)], [['c10', 2]]);
check('one seat left: neither runner', applyPromo(sale(10, 9), pair), null);
check('one seat left: named', /only 1 place left/.test(error(sale(10, 9)) ?? ''), true);
check('one seat left: not shown on sale', categorySalePrices([sale(10, 9)], categories).size, 0);
check('two seats left: shown on sale', categorySalePrices([sale(10, 8)], categories).size, 1);
check(
  'the public sale price is the couple price, and seats left are couples',
  (() => {
    const shown = categorySalePrices([sale(10, 5)], categories).get('c10');
    return [shown?.listPrice, shown?.salePrice, shown?.remaining];
  })(),
  [180_000, 160_000, 2],
);
check('left label: couples', [entriesLeftLabel(6, 2), entriesLeftLabel(2, 2), entriesLeftLabel(1, 1)], ['3 Couples Left', '1 Couple Left', '1 Slot Left']);
const C10 = { id: 'c10', groupSize: 2 };
check('the order is one couple line', coupleOf([C10, C10])?.id, 'c10');
check('one partner, or two categories, is not', [coupleOf([C10]), coupleOf([C10, { id: 'c5', groupSize: 2 }]), coupleOf([C10, null])], [null, null, null]);
check('two solo runners are not a couple', coupleOf([{ id: 's10', groupSize: 1 }, { id: 's10', groupSize: 1 }]), null);
check('sale voucher refused on a couple', /single-use voucher/.test(error(sale(null, 0, { usageLimit: 1, automatic: false })) ?? ''), true);
check('sale on another category takes nothing off', /takes nothing off/.test(error(sale(10, 9), basis({ categoryId: 'c5' }, { categoryId: 'c5' })) ?? ''), true);

const deal = (buyQuantity: number, getQuantity: number) =>
  promo({ code: 'DEAL', discountType: DISCOUNT_TYPES.BUY_X_GET_Y, discountValue: 0, buyQuantity, getQuantity, automatic: true });
check('1+1 gives a couple nothing', applyPromo(deal(1, 1), pair), null);
check('1+1 refused on a couple', /group deal for solo/.test(error(deal(1, 1)) ?? ''), true);
check('5+1 says solo, not "needs 6"', /group deal for solo/.test(error(deal(5, 1)) ?? ''), true);
check('1+1 on two solo, unchanged', applyPromo(deal(1, 1), two)?.amount, 100_000);
check('5+1 on six solo, unchanged', [applyPromo(deal(5, 1), six)?.amount, applyPromo(deal(5, 1), six)?.freeRunners], [100_000, [5]]);
check('no free-slot offer on a couple', freeSlotOffer(deal(2, 1), pair), null);
check('free-slot offer on solo, unchanged', freeSlotOffer(deal(2, 1), two), { needed: 1, free: 1 });
check(
  'combined: a couple gets the price, never the deal',
  (() => {
    const best = bestDiscount([{ ...sale(null), combinable: true }, { ...deal(1, 1), combinable: true }], pair);
    return [best?.amount, best?.combined, best?.freeRunners];
  })(),
  [20_000, null, []],
);
for (const type of [DISCOUNT_TYPES.FREE_ENTRY, DISCOUNT_TYPES.PACER]) {
  const p = promo({ discountType: type, discountValue: 0, categoryIds: ['c10'], categoryNames: ['10K COUPLE'] });
  check(`${type} refused on a couple`, /solo runner/.test(error(p) ?? ''), true);
}

// --- Never half a couple (D11, Q2) ---
{
  const person = (id: string, category: { id: string; groupSize: number }, deletedAt: Date | null = null) => ({
    id, firstName: id, lastName: 'CRUZ', category, deletedAt,
  });
  const pair = [person('ANA', COUPLE), person('BEN', COUPLE)];
  const widowed = [person('ANA', COUPLE), person('BEN', COUPLE, new Date())];
  const solos = [person('CAI', SOLO), person('DAN', SOLO)];
  check('partner found', partnerOf(pair, 'ANA')?.id, 'BEN');
  check('a removed partner is none', partnerOf(widowed, 'ANA'), null);
  check('a removed runner has none', partnerOf(widowed, 'BEN'), null);
  check('solo group has no partner', partnerOf(solos, 'CAI'), null);
  check('one partner refused', /ANA CRUZ and BEN CRUZ are registered as a couple/.test(partedCoupleError([pair], new Set(['ANA'])) ?? ''), true);
  check('both allowed', partedCoupleError([pair], new Set(['ANA', 'BEN'])), undefined);
  check('a couple already down to one can go', partedCoupleError([widowed], new Set(['ANA'])), undefined);
  check('solo of a group can go', partedCoupleError([solos], new Set(['CAI'])), undefined);
  check('half a couple among others refused', Boolean(partedCoupleError([solos, pair], new Set(['CAI', 'BEN']))), true);
  check('out of couple refused', /cannot be changed/.test(coupleChangeError(COUPLE, SOLO) ?? ''), true);
  check('couple to couple refused', Boolean(coupleChangeError(COUPLE, COUPLE_B)), true);
  check('into couple refused', /into a couple/.test(coupleChangeError(SOLO, COUPLE) ?? ''), true);
  check('solo to solo allowed', coupleChangeError(SOLO, SOLO), undefined);
}

// --- Slots ---
async function slots() {
  process.env.DATABASE_URL ||= 'postgresql://nobody:nothing@localhost:1/none';
  const { withSlotCounts, slotShortfalls, participantCategoryError } = await import('../src/lib/registration-gate');
  const option = (groupSize: number, slotLimit: number | null) => ({
    id: 'x', name: 'X', slotLimit, groupSize, closed: false, bibMedalOfId: null, opensAt: null,
  });
  const left = (groupSize: number, slotLimit: number | null, taken: number) => {
    const [c] = withSlotCounts([option(groupSize, slotLimit)], new Map([['x', taken]]));
    return [c.slotsLeft, c.isFull];
  };
  check('1 left: couple is full', left(2, 10, 9), [0, true]);
  check('3 left: one couple', left(2, 10, 7), [2, false]);
  check('1 left: solo still sells', left(1, 10, 9), [1, false]);
  check('uncapped couple', left(2, null, 40), [null, false]);
  const full = withSlotCounts([option(2, 10)], new Map([['x', 9]]));
  check('server count refuses the couple', slotShortfalls([{ categoryId: 'x' }, { categoryId: 'x' }], full).length, 1);
  check('category check unchanged', participantCategoryError([{ categoryId: 'x' }], [{ id: 'x' }]), undefined);
}

slots().then(
  () => {
    console.log(failures === 0 ? '\nAll couple checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  },
  error => {
    console.error(error);
    process.exit(1);
  },
);

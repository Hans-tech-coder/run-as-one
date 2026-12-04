import { toCentavos } from '@/lib/money';

/**
 * Solo or couple: how many runners one entry in a category is, and what that
 * does to its price, its slots and the orders it takes
 * (docs/plans/COUPLE_CATEGORY_PLAN.md).
 *
 * **The rule this module owns:** a couple category takes exactly two runners
 * at one price. `Category.groupSize` is 2 for a couple and 1 for everything
 * else, and **`Category.price` is always per runner**: half of the couple
 * price. Two runners at half price sum to the couple price, so `runnerPrices`,
 * `splitOrderMoney`, refunds and remittance statements need no couple branch.
 * The cost of that is on screen: a price a person reads is `unitPrice`, never
 * `category.price` raw.
 *
 * An order with a couple on it is exactly that couple
 * (`participantGroupError`), so the order is the pair and no pair id is stored.
 *
 * Pure, with no database import: the admin form and both wizards read it.
 */

export const SOLO_GROUP_SIZE = 1;
export const COUPLE_GROUP_SIZE = 2;

type Grouped = { groupSize?: number | null };

/** Runners per entry. Anything missing or unreadable is solo, as every row was before. */
export function groupSizeOf(category: Grouped | null | undefined): number {
  return category?.groupSize === COUPLE_GROUP_SIZE ? COUPLE_GROUP_SIZE : SOLO_GROUP_SIZE;
}

export function isCouple(category: Grouped | null | undefined): boolean {
  return groupSizeOf(category) === COUPLE_GROUP_SIZE;
}

/** What a person reads and pays for one entry, in centavos: the couple price, or the solo one. */
export function unitPrice(category: Grouped & { price: number }): number {
  return category.price * groupSizeOf(category);
}

/**
 * The price to store for an entry price typed by staff, or null when it cannot
 * be split: an odd number of centavos has no half, and rounding it would charge
 * a price nobody typed.
 */
export function perRunnerPrice(unitCentavos: number, groupSize: number): number | null {
  return unitCentavos % groupSize === 0 ? unitCentavos / groupSize : null;
}

/** Slots left that whole entries can use: a couple cannot take the last one. */
export function usableSlots(slotsLeft: number, groupSize: number): number {
  return slotsLeft - (slotsLeft % groupSize);
}

/** Slots left as entries ("3 couples left"), or null when the category is uncapped. */
export function unitsLeft(slotsLeft: number | null, groupSize: number): number | null {
  return slotsLeft === null ? null : Math.floor(slotsLeft / groupSize);
}

/** What stands beside a couple's price on a public list: it buys two entries. */
export const COUPLE_PRICE_LABEL = 'For 2 Runners';

/** "3 Slots Left", or "3 Couples Left" for a category entered in pairs. */
export function entriesLeftLabel(slotsLeft: number, groupSize: number): string {
  const units = unitsLeft(slotsLeft, groupSize) ?? 0;
  const noun = groupSize === COUPLE_GROUP_SIZE ? 'Couple' : 'Slot';
  return `${units} ${noun}${units === 1 ? '' : 's'} Left`;
}

/**
 * The couple category an order is in, or null for a solo order. The order is
 * the pair, so this is also the answer to "does this order print as one line".
 * Two runners, not one: an order left with one partner prints as it stands.
 */
export function coupleOf<T extends Grouped & { id: string }>(categories: readonly (T | null | undefined)[]): T | null {
  const [first] = categories;
  if (!first || categories.length !== COUPLE_GROUP_SIZE) return null;
  return isCouple(first) && categories.every(category => category?.id === first.id) ? first : null;
}

/**
 * The live other half of this runner's couple, or null: a solo runner, or a
 * couple already down to one. The order is the pair, so `runners` is one
 * order's. Refunds and removals ask this, because neither may part a couple.
 */
export function partnerOf<T extends { id: string; deletedAt?: Date | null; category: Grouped & { id: string } }>(
  runners: readonly T[],
  runnerId: string,
): T | null {
  const live = runners.filter(runner => !runner.deletedAt);
  const runner = live.find(one => one.id === runnerId);
  if (!runner || !isCouple(runner.category)) return null;
  return live.find(other => other.id !== runnerId && other.category.id === runner.category.id) ?? null;
}

/**
 * Why removing these runners is refused, or undefined: it would leave half a
 * couple. `orders` is every live runner of each order the removal touches.
 */
export function partedCoupleError(
  orders: readonly (readonly {
    id: string;
    firstName: string;
    lastName: string;
    category: Grouped & { id: string };
  }[])[],
  removedIds: ReadonlySet<string>,
): string | undefined {
  for (const runners of orders) {
    for (const runner of runners) {
      if (!removedIds.has(runner.id)) continue;
      const partner = partnerOf(runners, runner.id);
      if (!partner || removedIds.has(partner.id)) continue;
      const name = (one: { firstName: string; lastName: string }) => `${one.firstName} ${one.lastName}`;
      return `${name(runner)} and ${name(partner)} are registered as a couple, so one cannot be removed without the other. Remove both together, or edit a runner's details to replace them.`;
    }
  }
  return undefined;
}

/** Why a runner cannot move into or out of a couple category (D11, Q2), or undefined. */
export function coupleChangeError(from: Grouped, to?: Grouped | null): string | undefined {
  if (isCouple(from)) {
    return 'This runner is registered as a couple, and a couple category cannot be changed. To replace a partner, edit that runner instead.';
  }
  return isCouple(to) ? 'A runner cannot be moved into a couple category.' : undefined;
}

/**
 * Why these runners cannot be one order, or undefined. Any couple category on
 * the order makes the whole order that couple: exactly two runners, both in it.
 * The caller has already checked that each runner names one of the event's own
 * categories (`participantCategoryError`).
 */
export function participantGroupError(
  participants: unknown,
  categories: readonly { id: string; name: string; groupSize: number }[],
): string | undefined {
  if (!Array.isArray(participants)) return undefined;
  const chosen = participants.map(participant => {
    const id = (participant as { categoryId?: unknown } | null)?.categoryId;
    return categories.find(category => category.id === id);
  });
  const couple = chosen.find(category => isCouple(category));
  if (!couple) return undefined;

  if (chosen.some(category => category?.id !== couple.id)) {
    return `${couple.name} is for one couple per order and cannot be mixed with another category. Register the other runners as a separate order.`;
  }
  if (chosen.length < COUPLE_GROUP_SIZE) {
    return `${couple.name} needs exactly ${COUPLE_GROUP_SIZE} runners. Add the second runner of the couple.`;
  }
  if (chosen.length > COUPLE_GROUP_SIZE) {
    return `${couple.name} takes one couple (${COUPLE_GROUP_SIZE} runners) per order, and this order has ${chosen.length} runners. Register the others as a separate order.`;
  }
  return undefined;
}

/**
 * What to ask before a couple pick moves runners who did not make it, or null
 * when nobody is surprised: one runner alone, or an order already a couple.
 * Both wizards ask it, public and staff.
 */
export function coupleSwitchPrompt(input: {
  name: string;
  /** The card it was picked on. */
  index: number;
  runnerCount: number;
  alreadyCouple: boolean;
  /** Runner 2 has a category of their own chosen. */
  secondHasCategory: boolean;
  /** Everyone past Runner 2, as `dropList` words it. Empty when there is nobody. */
  dropped: string;
}): { title: string; message: string; cancelLabel: string } | null {
  if (input.alreadyCouple) return null;
  const extras = input.runnerCount - COUPLE_GROUP_SIZE;
  if (extras <= 0 && input.index === 0 && !input.secondHasCategory) return null;

  const moves = `Runner 1 and Runner 2 will both switch to ${input.name}, and any add-ons it does not offer will be removed.`;
  if (extras > 0) {
    return {
      title: `Remove ${extras === 1 ? 'Runner 3' : `Runners 3 to ${input.runnerCount}`}?`,
      message: `${input.name} is for exactly ${COUPLE_GROUP_SIZE} runners. ${input.dropped} will be removed from this order, with everything typed for ${extras === 1 ? 'that runner' : 'them'}. ${moves}`,
      cancelLabel: 'Keep All Runners',
    };
  }
  return {
    title: 'Switch Both Runners?',
    message: `${input.name} is one entry for ${COUPLE_GROUP_SIZE} runners. ${moves}`,
    cancelLabel: 'Keep Categories',
  };
}

/** Why a category can no longer move between solo and couple. */
export function groupSizeLockedError(name: string): string {
  return `${name} cannot switch between solo and couple any more, because it already has runners, results, category changes or promotions tied to it. Add a new category instead.`;
}

export type CategoryGroupField = 'groupSize' | 'price' | 'slotLimit';

/** A refusal the form can put under the one field it concerns. */
export type CategoryGroupFault = { index: number; field: CategoryGroupField; message: string };

/**
 * What the event form posted, as the columns hold it: one `groupSize` and one
 * per-runner price per row, in the order sent. A row that does not mention
 * `groupSize` keeps what is stored, so a form opened before this existed
 * changes nothing. A results-only race sells nothing: solo, at no price.
 */
export function readCategoryGroups(
  categories: readonly {
    id?: unknown;
    name?: unknown;
    /** Pesos for one entry, as typed. */
    price?: unknown;
    /** Already read by `asSlotLimit`. */
    slotLimit: number | null;
    groupSize?: unknown;
  }[],
  { resultsOnly, stored }: { resultsOnly: boolean; stored: ReadonlyMap<string, number> },
):
  | { ok: true; groups: { groupSize: number; price: number }[] }
  | { ok: false; error: string; fault: CategoryGroupFault } {
  const groups: { groupSize: number; price: number }[] = [];

  for (const [index, category] of categories.entries()) {
    if (resultsOnly) {
      groups.push({ groupSize: SOLO_GROUP_SIZE, price: 0 });
      continue;
    }

    const refuse = (field: CategoryGroupField, message: string) => ({
      ok: false as const,
      error: message,
      fault: { index, field, message },
    });
    const label =
      typeof category.name === 'string' && category.name.trim() ? category.name.trim() : `Category ${index + 1}`;

    const groupSize =
      category.groupSize === undefined
        ? stored.get(String(category.id ?? '')) ?? SOLO_GROUP_SIZE
        : category.groupSize;
    if (groupSize !== SOLO_GROUP_SIZE && groupSize !== COUPLE_GROUP_SIZE) {
      return refuse('groupSize', `Choose Solo or Couple for ${label}.`);
    }

    const price = perRunnerPrice(toCentavos(category.price as number | string | null | undefined), groupSize);
    if (price === null) {
      return refuse(
        'price',
        `The couple price for ${label} has to split evenly between two runners. Use a whole peso amount, or an even number of centavos.`,
      );
    }
    if (category.slotLimit !== null && category.slotLimit % groupSize !== 0) {
      return refuse(
        'slotLimit',
        `${label} uses 2 slots per couple, so its slot limit has to be an even number.`,
      );
    }

    groups.push({ groupSize, price });
  }

  return { ok: true, groups };
}

import { COUPLE_GROUP_SIZE, isCouple } from '@/lib/category-group';
import type { OrderBasis, PromoTerms } from '@/lib/discount';

/**
 * What a promotion does on a couple order (docs/plans/COUPLE_CATEGORY_PLAN.md
 * D8 and Q1). Split from `discount.ts`, which calls it from the same walks that
 * price every other order.
 *
 * **The rule this module owns:**
 * - a couple is two runners at half the couple price each, so a **percentage or
 *   fixed amount is taken once, off the couple price**, and split across the
 *   two: a percentage floored on each half would lose a centavo;
 * - a capped code still counts runners, so a couple uses 2, and it is **both
 *   runners or neither**: a couple price half discounted is a price nobody
 *   published;
 * - a group deal (Buy X Get Y) never applies. The two runners are one entry,
 *   and a 1+1 would otherwise give every couple half off.
 *
 * Pure, like `discount.ts`: both wizards import it.
 */

/** Whether this order is a couple. The gate makes any couple category the whole order. */
export function isCoupleOrder(order: Pick<OrderBasis, 'runnerCategories'>): boolean {
  return order.runnerCategories.some(runner => isCouple(runner));
}

/**
 * An amount taken once off the whole entry, split evenly across its
 * runners with an odd centavo on the first. What one runner's own line cannot
 * absorb moves to the other, so the amount off is the amount promised unless
 * the entry costs less than it.
 */
export function fixedShares(amount: number, entries: readonly number[]): number[] {
  let left = amount;
  const shares = entries.map((entry, index) => {
    const share = Math.min(Math.max(0, entry), Math.ceil(left / (entries.length - index)));
    left -= share;
    return share;
  });
  return shares.map((share, index) => {
    const extra = Math.min(left, Math.max(0, entries[index] - share));
    left -= extra;
    return share + extra;
  });
}

/** Why a group deal cannot be used on a couple. */
export function coupleGroupDealError(code: string): string {
  return `${code} is a group deal for solo runners, so it can't be used on a couple entry.`;
}

/** Why a code that covers one runner cannot be used on a couple. */
export function coupleOneRunnerError(code: string): string {
  return `${code} covers one solo runner, so it can't be used on a couple entry.`;
}

/**
 * Why a code with too few uses or places left cannot be used on a couple, or
 * null when both runners fit. `left` is what the cap that binds has left, or
 * null for no cap.
 */
export function coupleCapError(
  promo: Pick<PromoTerms, 'code' | 'usageLimit'>,
  left: number | null,
): string | null {
  if (left === null || left >= COUPLE_GROUP_SIZE) return null;
  return promo.usageLimit === 1
    ? `${promo.code} is a single-use voucher for one runner, so it can't be used on a couple entry.`
    : `${promo.code} has only ${left} place${left === 1 ? '' : 's'} left, and a couple needs ${COUPLE_GROUP_SIZE}.`;
}

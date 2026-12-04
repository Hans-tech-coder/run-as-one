import { Prisma } from '@prisma/client';
import { DISCOUNT_TYPES } from '@/lib/discount';

/**
 * **When a category's solo-or-couple choice is locked**: once anything is tied
 * to it that would mean something else on the other side. A runner who paid
 * solo did not enter half of a couple, and any runner row counts, a cancelled
 * one too; so do a result, a category change either way, a promotion price
 * (stored per runner), and a code one couple could never use. The same on its
 * Bib + Medal version, which follows its parent.
 *
 * The edit form (GET) and the save (PUT, under the event lock) both ask here,
 * so the form never offers a switch the save refuses. The rest of the couple
 * rules are in `category-group.ts`, which stays Prisma-free.
 */

const TIED = {
  _count: {
    select: {
      runners: true,
      promoPrices: true,
      raceResults: true,
      changesFrom: true,
      changesTo: true,
      // One entry for one runner, which a couple could never use.
      promoScopes: {
        where: {
          promo: {
            OR: [
              { discountType: { in: [DISCOUNT_TYPES.PACER, DISCOUNT_TYPES.FREE_ENTRY] } },
              { usageLimit: 1 },
            ],
          },
        },
      },
    },
  },
} satisfies Prisma.CategorySelect;

/** What `groupSizeLocked` reads, as a Prisma select (or include). */
export const GROUP_SIZE_LOCK_SELECT = {
  ...TIED,
  bibMedalOption: { select: TIED },
} satisfies Prisma.CategorySelect;

type Counted = { _count: Record<string, number> };

export function groupSizeLocked(row: Counted & { bibMedalOption: Counted | null }): boolean {
  const tied = (counted: Counted) => Object.values(counted._count).some(count => count > 0);
  return tied(row) || (row.bibMedalOption !== null && tied(row.bibMedalOption));
}

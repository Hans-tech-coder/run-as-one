/**
 * **What a refund hands back to the promotions, and a void takes again**
 * (REFUND_PLAN.md D5). The rule per kind is `promoHandBackFor` in `refund.ts`;
 * this holds the row locks. Called only from `refund-store.ts`, inside its
 * transaction.
 */

import { Prisma } from '@prisma/client';
import { promoHandBackFor, promoStillActive, type RefundQuote } from './refund';
import type { OrderRead, Tx } from './refund-read';

/** What a promotion was handed back, so a void can take back exactly that. */
export type PromoHandBack = { promoId: string; uses: number; categoryId: string | null };

/**
 * Hand back what D5 and the kind allow, one promotion at a time, price
 * promotion first then the deal: the order checkout took them in, so the row
 * locks are always taken the same way round.
 */
export async function handBackPromos(
  tx: Tx,
  order: OrderRead,
  runner: OrderRead['runners'][number],
  quote: RefundQuote,
  lastRunner: boolean,
  now: Date,
): Promise<PromoHandBack[]> {
  const given: PromoHandBack[] = [];
  const codes: { code: string | null; share: number }[] = [
    { code: order.promoCode, share: quote.discountShare - quote.combinedDiscountShare },
    { code: order.combinedPromoCode, share: quote.combinedDiscountShare },
  ];
  for (const { code, share } of codes) {
    if (!code) continue;
    const promo = await tx.promoCode.findFirst({
      where: { code, organizerId: order.event.organizerId },
      select: { id: true, paused: true, validFrom: true, validUntil: true },
    });
    if (!promo || !promoStillActive(promo, now)) continue;
    const [row] = await tx.$queryRaw<{ usageLimit: number | null; usageCount: number; discountType: string }[]>(
      Prisma.sql`SELECT "usageLimit", "usageCount", "discountType" FROM "PromoCode" WHERE "id" = ${promo.id} FOR UPDATE`,
    );
    if (!row) continue;
    const back = promoHandBackFor(
      row.discountType,
      {
        hasPromoPrice: code === order.promoCode && runner.promoPrice !== null,
        share,
        lastRunner,
      },
      row.usageLimit,
    );
    let categoryId: string | null = null;
    if (back.seat) {
      const [seat] = await tx.$queryRaw<{ usageCount: number }[]>(
        Prisma.sql`SELECT "usageCount" FROM "PromoCategoryPrice" WHERE "promoCodeId" = ${promo.id} AND "categoryId" = ${runner.categoryId} FOR UPDATE`,
      );
      // No row: the organizer stopped repricing that category, so no seat to return.
      if (seat && seat.usageCount > 0) {
        await tx.promoCategoryPrice.updateMany({
          where: { promoCodeId: promo.id, categoryId: runner.categoryId },
          data: { usageCount: seat.usageCount - 1 },
        });
        categoryId = runner.categoryId;
      }
    }
    const uses = Math.min(back.uses, row.usageCount);
    if (uses > 0) {
      await tx.promoCode.update({ where: { id: promo.id }, data: { usageCount: row.usageCount - uses } });
    }
    if (uses > 0 || categoryId) given.push({ promoId: promo.id, uses, categoryId });
  }
  return given;
}

/** A void re-spends what opening handed back, never checking the cap: the runner already paid. */
export async function retakePromos(tx: Tx, handedBack: PromoHandBack[]): Promise<void> {
  for (const back of handedBack) {
    if (back.categoryId) {
      await tx.promoCategoryPrice.updateMany({
        where: { promoCodeId: back.promoId, categoryId: back.categoryId },
        data: { usageCount: { increment: 1 } },
      });
    }
    if (back.uses > 0) {
      await tx.promoCode.updateMany({ where: { id: back.promoId }, data: { usageCount: { increment: back.uses } } });
    }
  }
}

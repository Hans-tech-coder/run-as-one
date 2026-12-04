import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { can, getActor } from '@/lib/actor';
import { CHANGED, changedFields, listFields, recordAudit } from '@/lib/audit';
import {
  DISCOUNT_TYPES,
  FREE_ENTRY_REFUSAL,
  MAX_PROMO_CODE_LENGTH,
  normalizePromoCode,
} from '@/lib/discount';
import { promoTermsFromInput } from '@/lib/promo-input';

/**
 * Editing and deleting a promotion.
 *
 * **A batch is one promotion, not two hundred.** The marketing table already
 * presents a bulk-generated batch as a single row, because that is how an
 * organizer thinks about it, and an edit that changed one voucher out of two
 * hundred would leave a promotion quietly disagreeing with itself. So an
 * operation on any member of a batch is an operation on the whole batch, and
 * the response says how many rows it touched.
 *
 * **Deleting is safe for history.** `Registration.promoCode` and
 * `discountAmount` are snapshots taken at checkout precisely so that a
 * promotion can be removed without rewriting anyone's receipt. What deletion
 * takes away is the ability to redeem it again, not the record that it was.
 *
 * **Pausing is its own request.** A body carrying only `{ paused }` toggles
 * the switch and touches nothing else, the same way
 * `PATCH /api/admin/events/[id]` is the registration hold on its own: the row
 * menu has no form open, so it has no terms to re-post, and making it send
 * some would be inventing values it never rendered.
 *
 * Auth-checked and scoped to the actor's own organizer's promotions, like
 * every other admin route: an id from the browser is not proof it belongs to
 * the browser's owner. Every change is `promo:manage` (OWNER and ADMIN), and
 * every one lands in the trail in the transaction that makes it.
 */

/** The terms an edit can change, in the order the trail lists them. */
const EDITABLE_TERMS = [
  'code',
  'discountType',
  'discountValue',
  'eventId',
  'buyQuantity',
  'getQuantity',
  'validFrom',
  'validUntil',
  'usageLimit',
  'combinable',
] as const;

/** A price list as one comparable string, so an edit can say whether it moved. */
function priceListKey(rows: { categoryId: string; price: number; usageLimit?: number | null }[]) {
  return rows
    .map(row => `${row.categoryId}:${row.price}:${row.usageLimit ?? ''}`)
    .sort()
    .join('|');
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.promoCode.findFirst({
      where: { id, organizerId: actor.orgId },
      select: {
        id: true,
        code: true,
        batchLabel: true,
        automatic: true,
        paused: true,
        combinable: true,
        discountType: true,
        discountValue: true,
        eventId: true,
        buyQuantity: true,
        getQuantity: true,
        validFrom: true,
        validUntil: true,
        usageLimit: true,
        usageCount: true,
        categoryPrices: { select: { categoryId: true, price: true, usageLimit: true } },
        categories: { select: { categoryId: true } },
      },
    });
    if (!existing || !can(actor, 'promo:manage', { organizerId: actor.orgId })) {
      return NextResponse.json({ error: 'Promotion not found.' }, { status: 404 });
    }

    const name = existing.batchLabel ?? existing.code;
    const body = await request.json();

    // The hold on its own. Checked before the terms are read, because a body
    // that carries only this has no terms in it to validate and must not be
    // refused for the discount type it never claimed to be setting.
    if (typeof body?.paused === 'boolean' && Object.keys(body).length === 1) {
      const held = await prisma.$transaction(async tx => {
        const rows = await tx.promoCode.updateMany({
          where: batchWhere(existing, actor.orgId),
          data: { paused: body.paused },
        });
        if (existing.paused !== body.paused) {
          await recordAudit(tx, actor, {
            action: body.paused ? 'promo.paused' : 'promo.resumed',
            entityType: 'PromoCode',
            entityId: existing.id,
            eventId: existing.eventId,
            summary: body.paused ? `Paused promotion ${name}.` : `Resumed promotion ${name}.`,
            changes: { paused: [existing.paused, body.paused] },
          });
        }
        return rows;
      });
      return NextResponse.json({ updated: held.count, paused: body.paused });
    }
    const terms = await promoTermsFromInput(
      // `automatic` is not editable. Turning a code into a codeless promotion,
      // or the reverse, changes what the row *is* — every runner holding the
      // code would find it gone, or a promotion nobody was told about would
      // suddenly need telling. Creating the other one is the honest way.
      { ...body, automatic: existing.automatic },
      actor.orgId,
      // The runners already counted, so a new runner limit cannot go under
      // them. A batch's limit is fixed at 1 below, so its count is not asked.
      existing.batchLabel ? undefined : { usageCount: existing.usageCount, id: existing.id },
      { singleUse: Boolean(existing.batchLabel) },
    );
    if ('problem' in terms) {
      return NextResponse.json(terms.problem, { status: 400 });
    }
    // A voucher is spent once by its own limit of 1, so a batch's price list
    // carries no per-category seat caps (the form does not draw them).
    if (existing.batchLabel) {
      terms.categoryPrices = terms.categoryPrices.map(entry => ({ ...entry, usageLimit: null }));
    }
    // Making a promotion a free entry, or changing the terms of one that is,
    // decides how much of Run As One's admin fee is given away:
    // `promo:waive-fee`, as when creating one. Pausing it (above) and deleting
    // it only ever give away less, so those stay `promo:manage`.
    if (
      (terms.data.discountType === DISCOUNT_TYPES.FREE_ENTRY ||
        existing.discountType === DISCOUNT_TYPES.FREE_ENTRY) &&
      !can(actor, 'promo:waive-fee', { organizerId: actor.orgId })
    ) {
      return NextResponse.json(
        { error: FREE_ENTRY_REFUSAL, field: 'discountType' },
        { status: 403 },
      );
    }

    // A batch's codes are random and per-row; only its shared terms are the
    // organizer's to edit. A single promotion may be renamed.
    let code: string | undefined;
    if (!existing.batchLabel) {
      const cleaned = normalizePromoCode(body.code);
      if (!cleaned) {
        return NextResponse.json(
          {
            error: existing.automatic
              ? 'Name this promotion. Runners see the name on the event page and on their receipt.'
              : 'Enter the code runners will type at checkout.',
            field: 'code',
          },
          { status: 400 }
        );
      }
      if (cleaned.length > MAX_PROMO_CODE_LENGTH) {
        return NextResponse.json(
          { error: `A code can be at most ${MAX_PROMO_CODE_LENGTH} characters.`, field: 'code' },
          { status: 400 }
        );
      }
      if (cleaned !== existing.code) {
        const clash = await prisma.promoCode.findFirst({
          where: { organizerId: actor.orgId, code: cleaned },
          select: { id: true },
        });
        if (clash) {
          return NextResponse.json(
            {
              error: existing.automatic
                ? `You already have a promotion called ${cleaned}.`
                : `You already have a code called ${cleaned}.`,
              field: 'code',
            },
            { status: 400 }
          );
        }
      }
      code = cleaned;
    }

    // The terms and the price list move together or not at all. A promotion
    // whose columns saved and whose prices did not is one the event page would
    // advertise at numbers the checkout no longer holds, which is the exact
    // disagreement this feature exists to prevent.
    const updated = await prisma.$transaction(async tx => {
      const data = {
        ...terms.data,
        ...(code ? { code } : {}),
        // A voucher is single-use by definition, so a batch's limit is not
        // the organizer's to raise — doing so would turn the promotion into
        // something other than the vouchers they handed out.
        ...(existing.batchLabel ? { usageLimit: 1 } : {}),
      };

      const rows = await tx.promoCode.updateMany({
        where: batchWhere(existing, actor.orgId),
        data,
      });

      // Every member of the promotion: the one row, or each voucher of a
      // batch, since a batch's vouchers share their terms.
      const members = existing.batchLabel
        ? await tx.promoCode.findMany({
            where: batchWhere(existing, actor.orgId),
            select: { id: true },
          })
        : [{ id: existing.id }];
      const memberIds = members.map(member => member.id);

      // The price rows are **updated in place, never replaced**. Each carries
      // `usageCount` — how many runners have already taken that price — and
      // deleting the row to write a new one would reset that to zero, which
      // would let a capped early bird be sold all over again. Only the
      // categories the organizer actually cleared are removed.
      //
      // A batch of vouchers holds one set of rows per voucher. Their seat caps
      // are always null: a voucher is spent once by its own `usageLimit` of 1.
      const keep = terms.categoryPrices.map(entry => entry.categoryId);
      await tx.promoCategoryPrice.deleteMany({
        where: { promoCodeId: { in: memberIds }, categoryId: { notIn: keep } },
      });

      for (const entry of terms.categoryPrices) {
        // usageCount is absent from both writes on purpose: on create the
        // column defaults to 0, and on update it is the one thing here that
        // is not the organizer's to set.
        const usageLimit = entry.usageLimit ?? null;
        await tx.promoCategoryPrice.updateMany({
          where: { promoCodeId: { in: memberIds }, categoryId: entry.categoryId },
          data: { price: entry.price, usageLimit },
        });
        await tx.promoCategoryPrice.createMany({
          data: memberIds.map(promoCodeId => ({
            promoCodeId,
            categoryId: entry.categoryId,
            price: entry.price,
            usageLimit,
          })),
          skipDuplicates: true,
        });
      }

      // The category restriction is **replaced**, for every voucher of a
      // batch at once. Unlike the price rows above these carry no count, so
      // nothing is lost by writing them fresh, and a batch whose vouchers
      // disagreed about who they are for would be two promotions under one
      // name.
      await tx.promoCategory.deleteMany({ where: { promoCodeId: { in: memberIds } } });
      if (terms.categoryIds.length > 0) {
        await tx.promoCategory.createMany({
          data: memberIds.flatMap(promoCodeId =>
            terms.categoryIds.map(categoryId => ({ promoCodeId, categoryId })),
          ),
          skipDuplicates: true,
        });
      }

      const changes = changedFields(existing, { ...existing, ...data }, EDITABLE_TERMS);
      if (priceListKey(existing.categoryPrices) !== priceListKey(terms.categoryPrices)) {
        changes.categoryPrices = CHANGED;
      }
      const categoriesBefore = existing.categories.map(row => row.categoryId).sort().join('|');
      if (categoriesBefore !== [...terms.categoryIds].sort().join('|')) {
        changes.categories = [
          existing.categories.length > 0 ? existing.categories.length : 'ALL',
          terms.categoryIds.length > 0 ? terms.categoryIds.length : 'ALL',
        ];
      }
      if (Object.keys(changes).length > 0) {
        await recordAudit(tx, actor, {
          action: 'promo.updated',
          entityType: 'PromoCode',
          entityId: existing.id,
          eventId: terms.data.eventId,
          summary: `Edited promotion ${code ?? name}: ${listFields(Object.keys(changes))}.`,
          changes,
        });
      }

      return rows.count;
    });

    return NextResponse.json({ updated });
  } catch (error: any) {
    console.error('Promo Update Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.promoCode.findFirst({
      where: { id, organizerId: actor.orgId },
      select: { id: true, code: true, batchLabel: true, eventId: true, automatic: true },
    });
    if (!existing || !can(actor, 'promo:manage', { organizerId: actor.orgId })) {
      return NextResponse.json({ error: 'Promotion not found.' }, { status: 404 });
    }

    const deleted = await prisma.$transaction(async tx => {
      const rows = await tx.promoCode.deleteMany({
        where: batchWhere(existing, actor.orgId),
      });
      await recordAudit(tx, actor, {
        action: 'promo.deleted',
        entityType: 'PromoCode',
        entityId: existing.id,
        eventId: existing.eventId,
        summary: existing.batchLabel
          ? `Deleted voucher batch ${existing.batchLabel} (${rows.count} vouchers).`
          : `Deleted ${existing.automatic ? 'automatic promotion' : 'promo code'} ${existing.code}.`,
        changes: { rows: rows.count },
      });
      return rows;
    });

    return NextResponse.json({ deleted: deleted.count });
  } catch (error: any) {
    console.error('Promo Delete Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/**
 * The rows an operation on this promotion should touch.
 *
 * A batch is one promotion, so every voucher sharing its label goes with it.
 * Named once because editing, pausing and deleting all have to agree about
 * that — a pause that caught only one voucher out of two hundred would leave
 * a promotion quietly disagreeing with itself.
 */
function batchWhere(
  promo: { id: string; batchLabel: string | null },
  organizerId: string,
) {
  return promo.batchLabel
    ? { organizerId, batchLabel: promo.batchLabel }
    : { id: promo.id };
}

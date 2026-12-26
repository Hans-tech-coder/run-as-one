import 'server-only';
import { Prisma } from '@prisma/client';
import { CLOSED_NOW_SQL } from '@/lib/bib-medal';
import { coupleChangeError, isCouple } from '@/lib/category-group';
import { lockEventRow } from '@/lib/registration-gate';
import { takenSlotsByCategory } from '@/lib/slot-holds';
import { CATEGORY_CHANGE_STATUSES } from '@/lib/category-change';
import { findLiveMatches, liveOrderWhere, lockRunnersInEvent, runnerKey } from '@/lib/runner-match';
import {
  CategoryChangeRefused,
  readRunnerContext,
  type CategoryRow,
  type RunnerContext,
} from '@/lib/category-change-context';

/**
 * **The locks every category change write takes, in the one order they are
 * taken** (CATEGORY_CHANGE_PLAN.md D10, D11).
 *
 * The event row `FOR SHARE` (`lockEventRow`, the half of the checkout lock that
 * does not ask whether sign-ups are open — a paused or closed race still lets
 * staff switch a runner already in it, and still lets a runner's payment for an
 * upgrade land), then the runner row `FOR UPDATE`, which serialises two staff
 * members, or a staff member and a webhook, working the same runner, then the
 * payment reference when one is claimed, then the person
 * (`lockRunnersInEvent`, in `assertCategoryNotHeld`), then the target category
 * `FOR UPDATE` before its seats are counted, as `reserveSlots` does. Checkout
 * takes reference, event, person, category and never an existing runner's row,
 * so the order never inverts and nothing deadlocks.
 *
 * Split out of `category-change-store.ts` when the upgrade's payment writes
 * (`category-change-payment.ts`) needed the same locks. Server-only.
 */

/**
 * A seat in the target option, counted under its row lock (D11), as
 * `reserveSlots` counts for checkout — worded for staff rather than for a
 * runner at step 1 of the wizard. The runner still stands in their old option,
 * so the count does not include them and one free seat is enough.
 *
 * Also asked when an upgrade's own hold has lapsed before its payment landed:
 * the lapsed hold no longer counts, so the seat is taken only if one is free.
 *
 * A closed option has no seat for anyone new, cap or no cap, and closed means
 * `CLOSED_NOW_SQL`: a Bib + Medal not open yet and a Full it has replaced
 * count, as they do at checkout. A category turned into a couple since the
 * caller read it takes nobody either. Both are read
 * from the locked row, not the caller's copy, as `reserveSlots` does; an
 * uncapped option has no count to protect, so `FOR SHARE` is enough.
 */
export async function claimSeat(tx: Prisma.TransactionClient, to: Pick<CategoryRow, 'id' | 'name' | 'slotLimit'>) {
  const lock = to.slotLimit && to.slotLimit > 0 ? Prisma.sql`FOR UPDATE` : Prisma.sql`FOR SHARE`;
  const [row] = await tx.$queryRaw<{ closed: boolean; groupSize: number }[]>(
    Prisma.sql`SELECT ${Prisma.raw(CLOSED_NOW_SQL)} AS "closed", "groupSize" FROM "Category" WHERE "id" = ${to.id} ${lock}`,
  );
  if (row && isCouple(row)) {
    throw new CategoryChangeRefused(409, coupleChangeError({}, row) ?? '');
  }
  if (row?.closed) {
    throw new CategoryChangeRefused(
      409,
      `${to.name} is closed to new runners, so nobody can move into it. Pick another category.`,
    );
  }
  if (!to.slotLimit || to.slotLimit <= 0) return;
  const taken = (await takenSlotsByCategory([to.id], tx)).get(to.id) ?? 0;
  if (taken >= to.slotLimit) {
    throw new CategoryChangeRefused(
      409,
      `${to.name} is full (${taken} of ${to.slotLimit} slots taken), so nobody can move into it. Pick another category, or raise its slot limit first.`,
    );
  }
}

/**
 * MC2 on a category change (lib/multi-category.ts): one person may hold
 * several categories, each its own row, so a runner is never moved into one
 * the same person already holds on a live order — this order's other rows
 * included — nor into one another of their rows is already waiting to be
 * upgraded into (an open AWAITING_PAYMENT change). Asked under the event and
 * runner locks both when a change is opened and when it is applied, since a
 * payment can land long after the change was opened. It takes the person's own
 * lock too (`lockRunnersInEvent`): the runner row is one row, and the same
 * person's checkout or other row does not wait on it. Call it before
 * `claimSeat`, never after.
 *
 * Asked on every event, not only one with `multiCategory` on: the setting can
 * be turned off after multi-category orders were taken, and on an ordinary
 * event the same person in the target category is a duplicate anyway. The
 * runner's own row never conflicts with itself.
 */
export async function assertCategoryNotHeld(
  tx: Prisma.TransactionClient,
  ctx: RunnerContext,
  to: Pick<CategoryRow, 'id' | 'name'>,
) {
  const who = `${ctx.runner.firstName} ${ctx.runner.lastName}`;
  await lockRunnersInEvent(tx, ctx.event.id, [ctx.runner]);
  const matches = await findLiveMatches(
    tx,
    ctx.event.id,
    [{ ...ctx.runner, categoryId: to.id }],
    { perCategory: true, excludeRunnerId: ctx.runner.id },
  );
  const held = [...matches.values()].flat();
  if (held.length > 0) {
    throw new CategoryChangeRefused(
      409,
      `${who} already has ${to.name} (${held.map(m => m.orderRef).join(', ')}). Pick a category they do not hold yet.`,
    );
  }

  const birthdate = ctx.runner.birthdate.trim();
  if (!birthdate) return;
  const key = runnerKey(ctx.runner);
  const pending = await tx.categoryChange.findMany({
    where: {
      eventId: ctx.event.id,
      toCategoryId: to.id,
      status: CATEGORY_CHANGE_STATUSES.AWAITING_PAYMENT,
      runnerId: { not: ctx.runner.id },
      runner: { deletedAt: null, birthdate, registration: liveOrderWhere() },
    },
    select: { changeRef: true, runner: { select: { firstName: true, lastName: true, birthdate: true } } },
  });
  const waiting = pending.filter(change => runnerKey(change.runner) === key);
  if (waiting.length > 0) {
    throw new CategoryChangeRefused(
      409,
      `${who} is already waiting to move into ${to.name} (${waiting.map(c => c.changeRef).join(', ')}). Settle that change first, or pick another category.`,
    );
  }
}

/** The event row locked, the runner row locked, and the runner read under both. */
export async function lockRunner(tx: Prisma.TransactionClient, runnerId: string): Promise<RunnerContext> {
  const where = await tx.runner.findUnique({
    where: { id: runnerId },
    select: { registration: { select: { eventId: true } } },
  });
  if (!where) throw new CategoryChangeRefused(404, 'Runner not found');
  const event = await lockEventRow(tx, where.registration.eventId);
  if (!event) throw new CategoryChangeRefused(404, 'Runner not found');
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Runner" WHERE "id" = ${runnerId} FOR UPDATE`);
  const ctx = await readRunnerContext(tx, runnerId);
  if (!ctx || ctx.runner.deletedAt) throw new CategoryChangeRefused(404, 'Runner not found');
  return ctx;
}

/** Loads a change's runner and locks it, for the writes that start from a change id. */
export async function lockChange(tx: Prisma.TransactionClient, changeId: string) {
  const change = await tx.categoryChange.findUnique({
    where: { id: changeId },
    include: { fromCategory: { select: { name: true } }, toCategory: { select: { name: true } } },
  });
  if (!change) throw new CategoryChangeRefused(404, 'Category change not found');
  const ctx = await lockRunner(tx, change.runnerId);
  return { change, ctx, who: `${ctx.runner.firstName} ${ctx.runner.lastName}` };
}

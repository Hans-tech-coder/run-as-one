/**
 * Who counts as the same runner within one event, and which of their other
 * orders count (DUPLICATE_ORDERS_PLAN.md).
 *
 * On 2026-11-20 a group paid six runners by QRPh, then registered the same six
 * again by bank transfer and attached the QRPh receipt as proof. Nothing asked
 * whether those runners were already in. The same blind spot filled half the
 * Unpaid checkouts tab with orders whose runners had since paid elsewhere.
 *
 * **The rule this module owns:**
 * - **M1 — same runner.** Same event + first name + last name (trimmed, spaces
 *   collapsed, case-insensitive) + the same `birthdate` string (`YYYY-MM-DD`).
 *   Email is deliberately not part of it: a group order often carries the
 *   leader's email for everyone, so it would both miss and falsely match.
 * - **M2 — live order.** Not removed, the runner not removed (a refund
 *   removes the runner too, lib/refund-store.ts), and PAID or a
 *   PENDING bank transfer (`awaitingVerificationWhere`). An abandoned online
 *   PENDING, EXPIRED, CANCELLED or REFUNDED order never counts, so a runner who
 *   walks away from a QRPh checkout can still register by bank transfer.
 * - **M3 — per runner, not per order.** An individual later joining a group
 *   (or the reverse) is matched runner by runner.
 * - **M4 — privacy.** The runner is told only their own name
 *   (`RunnerAlreadyRegisteredError.runnerBody`); staff get the order refs.
 * - **M5 — nothing is rewritten.** A covered unpaid order keeps its status, so
 *   it reappears by itself if the covering bank transfer is rejected.
 * - **M6 — per category on a multi-category event** (lib/multi-category.ts
 *   MC2). There one person may hold several categories, so "already
 *   registered" means the same person *in the same category*: the checkout
 *   passes `perCategory` and the key gains the category id. Within the order
 *   being placed, up to `MAX_PER_CATEGORY` rows may share that key.
 *
 * **A check that guards a write takes `lockRunnersInEvent` first.** The event
 * row is only locked `FOR SHARE`, which two orders hold at once, so without a
 * lock on the person both would read no match and both be written (Strix
 * vuln-0001, run 22bd). A read for a screen takes none.
 */

import { Prisma } from '@prisma/client';
import type db from '@/lib/db';
import { MAX_PER_CATEGORY } from '@/lib/multi-category';
import { awaitingVerificationWhere } from '@/lib/pending-expiry';
import { runnerKey, type RunnerIdentity } from '@/lib/runner-key';

// M1's key lives in runner-key.ts (client-safe); re-exported for the readers here.
export { runnerKey, type RunnerIdentity };

type Client = Prisma.TransactionClient | typeof db;

/** Another live order the runner is already on. */
export type LiveMatch = {
  registrationId: string;
  orderRef: string;
  status: string;
  paymentMethod: string;
};


/** M6's key: the same runner in the same category. */
function runnerCategoryKey(r: RunnerIdentity & { categoryId?: unknown }): string {
  return `${runnerKey(r)}|${String(r.categoryId ?? '')}`;
}

/**
 * The key `findLiveMatches` returns its map under: person only (M1), or
 * person + category on a multi-category event (M6). Every reader of that map
 * must key the same way it asked for.
 */
export function matchKey(r: RunnerIdentity & { categoryId?: unknown }, perCategory = false): string {
  return perCategory ? runnerCategoryKey(r) : runnerKey(r);
}

/** M2 as a `Registration` where. */
export function liveOrderWhere(): Prisma.RegistrationWhereInput {
  return { deletedAt: null, OR: [{ status: 'PAID' }, awaitingVerificationWhere()] };
}

/**
 * Serializes concurrent writes for the same person(s) within `eventId`
 * (`pg_advisory_xact_lock`, held until the transaction ends). Keys are
 * deduplicated and sorted so two group orders listing the same people in
 * different order acquire locks in one sequence and cannot deadlock.
 * Lock by person (`runnerKey`), not category, so ordinary events,
 * multi-category events, and category changes share the exact same key.
 *
 * Taken after the event, order and runner rows and the payment reference, and
 * before any category row.
 */
export async function lockRunnersInEvent(
  tx: Prisma.TransactionClient,
  eventId: string,
  runners: readonly RunnerIdentity[],
): Promise<void> {
  const keys = [...new Set(runners.map(runnerKey))]
    .sort()
    .map((key) => `runner:${eventId}:${key}`);
  if (keys.length === 0) return;
  await tx.$executeRaw`
    SELECT pg_advisory_xact_lock(hashtext(t.k))
    FROM unnest(ARRAY[${Prisma.join(keys)}]::text[]) WITH ORDINALITY AS t(k, ord)
    ORDER BY t.ord
  `;
}

/**
 * For each input runner already on another live order in `eventId`, the
 * orders they are on, keyed by `runnerKey`. One query: live runners whose
 * birthdate is in the input set (stored as an exact `YYYY-MM-DD`, so it is the
 * selective column that needs no normalizing); the names are compared here,
 * through `runnerKey`, so stray spacing or case in a stored name still matches.
 */
export async function findLiveMatches(
  client: Client,
  eventId: string,
  runners: (RunnerIdentity & { categoryId?: unknown })[],
  {
    excludeRegistrationId,
    excludeRunnerId,
    perCategory = false,
  }: {
    excludeRegistrationId?: string;
    /** One runner row never counted as a match for itself (a category change). */
    excludeRunnerId?: string;
    /** M6: key the result by runner and category (`runnerCategoryKey`). */
    perCategory?: boolean;
  } = {},
): Promise<Map<string, LiveMatch[]>> {
  const result = new Map<string, LiveMatch[]>();
  const keyOf = perCategory ? runnerCategoryKey : runnerKey;
  const wanted = new Set(runners.map(keyOf));
  const birthdates = [...new Set(runners.map((r) => r.birthdate.trim()).filter(Boolean))];
  if (birthdates.length === 0) return result;

  const rows = await client.runner.findMany({
    where: {
      deletedAt: null,
      ...(excludeRunnerId ? { id: { not: excludeRunnerId } } : {}),
      birthdate: { in: birthdates },
      registration: {
        ...liveOrderWhere(),
        eventId,
        ...(excludeRegistrationId ? { id: { not: excludeRegistrationId } } : {}),
      },
    },
    select: {
      firstName: true,
      lastName: true,
      birthdate: true,
      categoryId: true,
      registration: { select: { id: true, orderRef: true, status: true, paymentMethod: true } },
    },
  });

  for (const row of rows) {
    const key = keyOf(row);
    if (!wanted.has(key)) continue;
    const list = result.get(key) ?? [];
    if (!list.some((m) => m.registrationId === row.registration.id)) {
      list.push({
        registrationId: row.registration.id,
        orderRef: row.registration.orderRef,
        status: row.registration.status,
        paymentMethod: row.registration.paymentMethod,
      });
    }
    result.set(key, list);
  }
  return result;
}

export type Coverage = { covered: number; total: number; byOrderRefs: string[] };

/**
 * Per order, how many of its runners are already on some *other* live order
 * (M3). Orders with no covered runner are left out.
 */
export function coverage(
  orders: { id: string; runners: (RunnerIdentity & { categoryId?: unknown })[] }[],
  matches: Map<string, LiveMatch[]>,
  /** M6: `matches` was built with `perCategory` (`Event.multiCategory`). */
  { perCategory = false }: { perCategory?: boolean } = {},
): Map<string, Coverage> {
  const out = new Map<string, Coverage>();
  for (const order of orders) {
    let covered = 0;
    const refs = new Set<string>();
    for (const runner of order.runners) {
      const others = (matches.get(matchKey(runner, perCategory)) ?? []).filter((m) => m.registrationId !== order.id);
      if (others.length === 0) continue;
      covered += 1;
      for (const m of others) refs.add(m.orderRef);
    }
    if (covered > 0) out.set(order.id, { covered, total: order.runners.length, byOrderRefs: [...refs].sort() });
  }
  return out;
}

/** A runner on the order being placed is already on a live order (M2). Answered as a 409. */
export class RunnerAlreadyRegisteredError extends Error {
  readonly status = 409;
  constructor(
    readonly runnerName: string,
    readonly orderRefs: string[],
    /** The same runner twice in the order being placed, not on another one. */
    readonly inThisOrder = false,
  ) {
    super(
      inThisOrder
        ? `${runnerName} is entered twice in this order.`
        : `${runnerName} is already registered in ${orderRefs.join(', ')}.`,
    );
  }

  /** What the runner sees (M4): their own name, no order, no email. */
  runnerBody() {
    return {
      error: this.inThisOrder
        ? `${this.runnerName} is entered more than once in this order. Remove the extra runner and try again.`
        : `${this.runnerName} is already registered for this race. Check your confirmation email, or contact us.`,
      code: 'runnerAlreadyRegistered' as const,
    };
  }
}

/**
 * Inside a checkout transaction, before any write: refuse the order if any of
 * its runners is already on a live order in the event. Holds each runner's lock
 * (`lockRunnersInEvent`) from here to the commit, so a second order for the
 * same person waits, then sees the first.
 */
export async function assertRunnersNotRegistered(
  tx: Prisma.TransactionClient,
  eventId: string,
  runners: (RunnerIdentity & { categoryId?: unknown })[],
  /** M6, on a multi-category event (`Event.multiCategory`). */
  { perCategory = false }: { perCategory?: boolean } = {},
): Promise<void> {
  const keyOf = perCategory ? runnerCategoryKey : runnerKey;
  const runnerName = (r: RunnerIdentity) =>
    `${String(r.firstName ?? '').trim()} ${String(r.lastName ?? '').trim()}`.replace(/\s+/g, ' ').toUpperCase();
  // The same person twice in one group is the same double entry (M3) — or,
  // on a multi-category event, more of one category than a person may take (M6).
  const limit = perCategory ? MAX_PER_CATEGORY : 1;
  const seen = new Map<string, number>();
  for (const runner of runners) {
    const key = keyOf(runner);
    const count = (seen.get(key) ?? 0) + 1;
    if (count > limit) throw new RunnerAlreadyRegisteredError(runnerName(runner), [], true);
    seen.set(key, count);
  }
  await lockRunnersInEvent(tx, eventId, runners);
  const matches = await findLiveMatches(tx, eventId, runners, { perCategory });
  for (const runner of runners) {
    const found = matches.get(keyOf(runner));
    if (found?.length) {
      throw new RunnerAlreadyRegisteredError(runnerName(runner), found.map((m) => m.orderRef));
    }
  }
}

/**
 * **One runner, several categories in one order** (MULTI_CATEGORY_PLAN.md, the
 * Declutter Run: leftover medals sold one category per medal).
 *
 * **The rule this module owns:** on an event with `Event.multiCategory` on,
 * one person may take several categories in one order. Each category is its
 * own `Runner` row carrying the same identity, so slots, kit claim, category
 * change and reports keep working on `Runner.categoryId` as they always have.
 *
 * - **MC1 — one person.** An order that repeats a person is that person only;
 *   a group of different people stays one category each (R1, R2).
 * - **MC2 — no category twice.** The same person never takes one category
 *   twice, in this order or on another live order of the event
 *   (`assertRunnersNotRegistered` with `perCategory`). Coming back later for a
 *   different category is a new order and allowed.
 * - **MC3 — the platform fee once per person** (R5): `feePayerCount`.
 *
 * Off (every other event), one person is one row, as lib/runner-match.ts M1
 * has always said. "Same person" is M1's key (`runnerKey`, lib/runner-key.ts).
 * No database import: the wizards count the fee with it too.
 */

import { runnerKey } from './runner-key';

type Posted = { firstName?: unknown; lastName?: unknown; birthdate?: unknown; categoryId?: unknown };

/** M1's key for a posted runner, whose fields are untyped JSON. */
export function personKey(participant: unknown): string {
  const p = (participant ?? {}) as Posted;
  return runnerKey({
    firstName: String(p.firstName ?? ''),
    lastName: String(p.lastName ?? ''),
    birthdate: String(p.birthdate ?? ''),
  });
}

/**
 * Why this order breaks MC1 or MC2, or undefined. Only on a multi-category
 * event and only when the order repeats a person; an ordinary group (every
 * runner a different person) is left to the existing checks. Runs after the
 * category and name gates, so every runner names an offered category.
 */
export function participantMultiCategoryError(
  participants: unknown,
  multiCategory: boolean,
  categories: readonly { id: string; name: string }[],
): string | undefined {
  if (!multiCategory || !Array.isArray(participants) || participants.length < 2) return undefined;
  const people = new Set(participants.map(personKey));
  if (people.size === participants.length) return undefined;
  if (people.size > 1) {
    return 'A registration with several categories is for one runner only. Register the other runners as a separate registration.';
  }
  const seen = new Set<string>();
  for (const participant of participants) {
    const id = String((participant as Posted | null)?.categoryId ?? '');
    if (seen.has(id)) {
      const name = categories.find((category) => category.id === id)?.name ?? 'A category';
      return `${name} is picked more than once. Each category can be picked only once.`;
    }
    seen.add(id);
  }
  return undefined;
}

/** How many runners on this order pay the platform fee (MC3). */
export function feePayerCount(participants: readonly unknown[], multiCategory: boolean): number {
  return multiCategory ? new Set(participants.map(personKey)).size : participants.length;
}

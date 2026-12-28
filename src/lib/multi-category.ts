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
 * - **MC2 — up to `MAX_PER_CATEGORY` of one category, in one order.** The same
 *   person may take up to `MAX_PER_CATEGORY` of a category in one order (two of the
 *   same medal), each piece its own row and its own slot. A category they hold
 *   on another live order is refused whatever the count
 *   (`assertRunnersNotRegistered` with `perCategory`), so an order placed twice
 *   by accident is still caught and the limit is per person, not per order.
 *   Coming back later for a different category is a new order and allowed.
 * - **MC3 — the platform fee once per person** (R5): `feePayerCount`.
 * - **MC4 — no couples** (R2): a couple category is exactly two people, so it
 *   cannot share an event with this setting; the event save refuses the pair
 *   (`multiCategoryCoupleFault`).
 *
 * **Runners and items are counted apart.** A screen that says *runners* counts
 * people (`peopleCount`, `runnersLabel`; per event, `heldPeopleByEvent` in
 * lib/pending-expiry.ts); slots and kits count rows, called *items* beside them.
 * A list of runners shows one row per person (`groupByPerson`), naming what
 * they hold (`itemsSummary`); a CSV stays one line per item.
 *
 * Off (every other event), one person is one row, as lib/runner-match.ts M1
 * has always said. "Same person" is M1's key (`runnerKey`, lib/runner-key.ts).
 * No database import: the wizards count the fee with it too.
 */

import type { CategoryGroupFault } from './category-group';
import { runnerKey } from './runner-key';

/** How many of one category a person may take on a multi-category event (MC2). */
export const MAX_PER_CATEGORY = 3;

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
  const counts = new Map<string, number>();
  for (const participant of participants) {
    const id = String((participant as Posted | null)?.categoryId ?? '');
    const count = (counts.get(id) ?? 0) + 1;
    if (count > MAX_PER_CATEGORY) {
      const name = categories.find((category) => category.id === id)?.name ?? 'A category';
      return `You can take up to ${MAX_PER_CATEGORY} of ${name} per runner. Lower the quantity and try again.`;
    }
    counts.set(id, count);
  }
  return undefined;
}

/**
 * How many people one order's rows are: on a multi-category event a person
 * with three medals is three rows and one runner. Everywhere else a row is a
 * runner, whatever is typed on it.
 */
export function peopleCount(rows: readonly unknown[], multiCategory: boolean): number {
  return multiCategory ? new Set(rows.map(personKey)).size : rows.length;
}

/**
 * Rows folded into one group per person, in the order they first appear.
 * `orderOf` names the order a row is on, or null for a row that is always a
 * runner of its own (an ordinary event). A person on two orders is two groups,
 * as the counts have it: two payments.
 */
export function groupByPerson<T>(rows: readonly T[], orderOf: (row: T) => string | null): T[][] {
  const groups: T[][] = [];
  const byKey = new Map<string, T[]>();
  for (const row of rows) {
    const order = orderOf(row);
    const key = order === null ? null : `${order}|${personKey(row)}`;
    const group = key === null ? undefined : byKey.get(key);
    if (group) {
      group.push(row);
      continue;
    }
    const started = [row];
    groups.push(started);
    if (key !== null) byKey.set(key, started);
  }
  return groups;
}

/** "RNR 2026 × 2, BIZRUN": what one runner holds, alike ones counted together. */
export function itemsSummary(names: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => (count > 1 ? `${name} × ${count}` : name)).join(', ');
}

/** How many runners on this order pay the platform fee (MC3). */
export function feePayerCount(participants: readonly unknown[], multiCategory: boolean): number {
  return peopleCount(participants, multiCategory);
}

/** "45 items" when a count of runners holds more rows than people, or null when the two agree. */
export function itemsNote(runners: number, items: number): string | null {
  return items > runners ? `${items.toLocaleString('en-US')} items` : null;
}

/** "5 runners", or "1 runner · 3 items" when they hold more than one each. */
export function runnersLabel(runners: number, items: number = runners): string {
  const people = `${runners.toLocaleString('en-US')} ${runners === 1 ? 'runner' : 'runners'}`;
  const note = itemsNote(runners, items);
  return note ? `${people} · ${note}` : people;
}

/** Said under the first couple row when an event save pairs it with MC4. */
export const MULTI_CATEGORY_COUPLE_ERROR =
  'Couple categories and Several Categories Per Runner cannot be on the same event. Make this category Solo, or turn off Several Categories Per Runner.';

/**
 * MC4 at the event save: with `multiCategory` on, the first couple row
 * (`couples[i]`, lib/category-group.ts `isCouple`) as the form's fault, or null.
 */
export function multiCategoryCoupleFault(multiCategory: boolean, couples: readonly boolean[]): CategoryGroupFault | null {
  if (!multiCategory) return null;
  const index = couples.findIndex(Boolean);
  return index < 0 ? null : { index, field: 'groupSize', message: MULTI_CATEGORY_COUPLE_ERROR };
}

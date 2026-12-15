/**
 * **Who is the same runner within one event: M1's key** (DUPLICATE_ORDERS_PLAN.md,
 * the rule lib/runner-match.ts owns). Same first name + last name (trimmed,
 * spaces collapsed, case-insensitive) + the same `birthdate` string. Email is
 * not part of it.
 *
 * Kept apart from runner-match.ts, which reads the database, so the wizards
 * (client components) can use it too — the multi-category platform fee is
 * counted per person on both sides (lib/multi-category.ts).
 */

export type RunnerIdentity = { firstName: string; lastName: string; birthdate: string };

function normName(value: string): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** M1's key. Two runners with equal keys in one event are the same runner. */
export function runnerKey(r: RunnerIdentity): string {
  return `${normName(r.firstName)}|${normName(r.lastName)}|${r.birthdate.trim()}`;
}

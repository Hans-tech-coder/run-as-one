import {
  emptyRunner,
  withCategoryPicked,
  type StaffCategory,
} from '../src/app/admin/events/[id]/registrants/new/staff-registration';

/**
 * Staff entry's two-runner rule for a couple category
 * (docs/plans/COUPLE_CATEGORY_PLAN.md). Pure, no database. It reaches a `.tsx`
 * module, so it needs `JITI_JSX`:
 *
 *   PowerShell:
 *     $env:JITI_ALIAS='{"@/":"C:/Users/user/Web Projects/run-as-one/src/"}'
 *     $env:JITI_JSX='1'
 *     npx jiti scripts/check-staff-couple.ts
 */

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`, ok ? '' : `got ${JSON.stringify(actual)} want ${JSON.stringify(expected)}`);
}

const COUPLE = { id: 'c10', name: '10K COUPLE', price: 90_000, groupSize: 2, inclusions: [] as string[] };
const SOLO = { id: 's10', name: '10K SOLO', price: 100_000, groupSize: 1, inclusions: [] as string[] };

// --- Staff entry: the same two-runner rule ---
{
  const event = { categories: [COUPLE, SOLO] as unknown as StaffCategory[], addOns: [] };
  const four = [0, 1, 2, 3].map(i => ({ ...emptyRunner(i, SOLO.id), firstName: `R${i}` }));
  const picked = withCategoryPicked(four, 3, COUPLE.id, event);
  check('staff: couple keeps two', picked.map(r => [r.firstName, r.categoryId]), [['R0', COUPLE.id], ['R1', COUPLE.id]]);
  check('staff: couple adds a second', withCategoryPicked([emptyRunner(0, SOLO.id)], 0, COUPLE.id, event).length, 2);
  check('staff: back to solo keeps a typed partner', withCategoryPicked(picked, 0, SOLO.id, event).map(r => r.categoryId), [SOLO.id, SOLO.id]);
  const blank = withCategoryPicked([emptyRunner(0, SOLO.id)], 0, COUPLE.id, event);
  check('staff: back to solo drops a blank partner', withCategoryPicked(blank, 0, SOLO.id, event).length, 1);
  check('staff: solo change keeps all four', withCategoryPicked(four, 1, SOLO.id, event).length, 4);
}

process.exit(failures === 0 ? 0 : 1);

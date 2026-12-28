/**
 * **One row per runner on the registrants screen**, on a multi-category event
 * (lib/multi-category.ts): the rows one person holds on one order, read as one.
 *
 * The screen keeps its list one entry per item, as the database does, and
 * every modal and route still works on one item's id; only what the table,
 * the cards and the counts *show* is folded here. A runner with one item, and
 * every runner of an ordinary event, is their own row, untouched.
 *
 * A folded row is the first item's row with `items` beside it and, for what
 * differs between items, all of them together: the category reads
 * "RNR 2026 × 2, BIZRUN", and the category changes, add-ons and duplicate
 * chips are every item's, so the status chip and the queues read right.
 */

import React from 'react';
import { groupByPerson, itemsSummary } from '@/lib/multi-category';
import { CategoryWithChange } from './category-change-display';
import type { DuplicateRef } from './registrant-rows';
import type { RegistrantRow } from './RegistrantsTable';

/** The items behind a row: one, unless the row is folded. */
export function itemsOf(row: RegistrantRow): RegistrantRow[] {
  return row.items ?? [row];
}

export function personRows(runners: RegistrantRow[]): RegistrantRow[] {
  return groupByPerson(runners, row => (row.multiCategory ? row.registrationId : null)).map(items => {
    if (items.length === 1) return items[0];
    const duplicates = new Map<string, DuplicateRef>(
      items.flatMap(item => (item.duplicateOf ?? []) as DuplicateRef[]).map(ref => [ref.orderRef, ref]),
    );
    return {
      ...items[0],
      items,
      // The whole order's reference: a suffix would name one item.
      runnerRef: items[0].orderRef,
      category: itemsSummary(items.map(item => item.category)),
      size: [...new Set(items.map(item => item.size).filter(Boolean))].join(', '),
      categoryChanges: items.flatMap(item => item.categoryChanges ?? []),
      duplicateOf: [...duplicates.values()],
      addOnLines: items.flatMap(item => item.addOnLines ?? []),
      addOnsText: items.map(item => item.addOnsText).filter(Boolean).join(', '),
      addOnNames: [...new Set(items.flatMap(item => item.addOnNames ?? []))],
    };
  });
}

/** The Category cell: one line per medal, "× 2" for two alike. An item staff moved keeps a line of its own. */
export function CategoryLines({ runner, detailed = false }: { runner: RegistrantRow; detailed?: boolean }) {
  if (!runner.items) return <CategoryWithChange runner={runner} detailed={detailed} />;
  const moved = itemsOf(runner).filter(item => item.categoryChanges?.length > 0);
  const plain = itemsOf(runner).filter(item => !moved.includes(item));
  return (
    <span className="flex flex-col items-start gap-1">
      {[...new Set(plain.map(item => item.category as string))].map(name => (
        <span key={name}>{itemsSummary(plain.map(item => item.category).filter(category => category === name))}</span>
      ))}
      {moved.map(item => <CategoryWithChange key={item.id} runner={item} detailed={detailed} />)}
    </span>
  );
}

/** Whether the kit is out; "1 of 3 Released" while a runner has items left to claim. Null when none is. */
export function KitStatus({ runner }: { runner: RegistrantRow }) {
  const items = itemsOf(runner);
  const released = items.filter(item => item.kitClaimedLabel);
  if (released.length === 0) return null;
  const all = released.length === items.length;
  const title = items.length === 1
    ? `Released ${released[0].kitClaimedLabel}`
    : `Released: ${released.map(item => `${item.category} (${item.kitClaimedLabel})`).join(', ')}`;
  return (
    <span className={`status-badge ${all ? 'success' : 'pending'} whitespace-nowrap`} title={title}>
      {all ? 'Released' : `${released.length} of ${items.length} Released`}
    </span>
  );
}

/** Every item on its own line, for the detail modal: which medal, its reference, size and kit. */
export function ItemList({ items }: { items: RegistrantRow[] }) {
  return (
    <ul className="m-0 p-0 list-none flex flex-col gap-2">
      {items.map(item => (
        <li key={item.id} className="text-primary font-medium">
          <CategoryWithChange runner={item} detailed />
          <span className="block text-xs font-normal text-[var(--text-muted)] [overflow-wrap:anywhere]">
            {[item.runnerRef, item.size && `Size ${item.size}`, item.kitClaimedLabel && `Released ${item.kitClaimedLabel}`]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  );
}

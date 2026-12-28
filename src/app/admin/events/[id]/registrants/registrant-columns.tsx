/**
 * The registrants table's columns: what each one shows, sorts on and filters
 * by. The cards below `lg` read the same rows through AdminCardList and do not
 * use these.
 *
 * Split out of `RegistrantsTable.tsx` (UNPAID_ORDERS_PLAN.md Batch 2). The
 * columns hold no state of their own; the Reference (a click on the row does
 * the same) and the Actions cell call back into the table through `onView`
 * and `renderActions`,
 * so the table still decides when the list is rebuilt.
 */

import React from 'react';
import { Check } from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import { MinorBadge, RegistrantStatusBadges } from './registrant-display';
import { CategoryLines, KitStatus, itemsOf } from './person-rows';
import { LogisticsWithSwitch } from './logistics-change-display';
import type { RegistrantRow } from './RegistrantsTable';
import { rowChannel } from './paid-to';

/** The Province filter's choice for rows with no home address on file. */
export const NO_PROVINCE = 'NOT ON FILE';

/**
 * The Add-ons filter's "has any" choice. Not a word an item can be named:
 * item names are uppercase text, so a runner's shirt can never be mistaken
 * for it.
 */
export const ANY_ADD_ON = '__ANY__';

/**
 * The columns a race starts with hidden: Add-ons on a race where nobody
 * bought one, so a race without add-ons keeps the table it always had, and
 * Paid To always (it is there for its filter; the eleven columns that fit
 * beside the sidebar stay eleven). The View chip still offers both.
 */
export function initialColumnVisibility(
  rows: { addOnsText?: string; kitClaimedAt?: string | null }[],
): Record<string, boolean> {
  // Kit starts hidden until the race's first kit is released (QR_KIT_CLAIM_PLAN.md).
  return {
    paidTo: false,
    ...(rows.some(row => row.addOnsText) ? {} : { addOns: false }),
    ...(rows.some(row => row.kitClaimedAt) ? {} : { kit: false }),
  };
}

/**
 * A column's own padding, on top of the tables' tight `px-2.5`. The
 * registrants table has eleven columns to fit beside the open sidebar on a
 * 1366px laptop without a sideways scroll, so every column is kept to what it
 * needs: the checkbox column gives up its right side, and the reference keeps
 * a wider left so it does not read as part of the No. beside it. The Unpaid
 * checkouts table uses the same, so the two tabs line up.
 */
export function columnInset(columnId: string): string {
  if (columnId === 'select') return 'pl-4 pr-0';
  if (columnId === 'runnerRef' || columnId === 'order') return 'pl-5';
  return '';
}

/**
 * The mark / unmark column: a checkbox per row and one in the header for the
 * page. Shared by the Registrants and Unpaid checkouts tables, so a row is
 * marked the same way on both.
 */
export function selectionColumn<T>(): ColumnDef<T> {
  return {
    id: "select",
    header: ({ table }) => {
      const isChecked = table.getIsAllPageRowsSelected();
      return (
        <div className="flex items-center justify-center w-4">
          <div className="relative flex items-center justify-center">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={table.getToggleAllPageRowsSelectedHandler()}
              className="appearance-none w-4 h-4 rounded-chip border border-[var(--ink-20)] bg-transparent checked:bg-[var(--ink)] checked:border-[var(--ink)] cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--ink-20)]"
            />
            {isChecked && <Check className="absolute text-[var(--dash-inverse-fg)] pointer-events-none" size={12} strokeWidth={3} />}
          </div>
        </div>
      );
    },
    cell: ({ row }) => {
      const isChecked = row.getIsSelected();
      return (
        <div className="flex items-center justify-center w-4">
          <div className="relative flex items-center justify-center">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={row.getToggleSelectedHandler()}
              className="appearance-none w-4 h-4 rounded-chip border border-[var(--ink-20)] bg-transparent checked:bg-[var(--ink)] checked:border-[var(--ink)] cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--ink-20)]"
            />
            {isChecked && <Check className="absolute text-[var(--dash-inverse-fg)] pointer-events-none" size={12} strokeWidth={3} />}
          </div>
        </div>
      );
    },
    enableSorting: false,
    enableHiding: false,
  };
}

export function buildRegistrantColumns({
  onView,
  renderActions,
}: {
  onView: (runner: RegistrantRow) => void;
  renderActions: (runner: RegistrantRow) => React.ReactNode;
}): ColumnDef<RegistrantRow>[] {
  return [
    selectionColumn<RegistrantRow>(),
    {
      // The registrant's own number, assigned on the server from the
      // registration order (see regNo in page.tsx) — not this row's position
      // on screen.
      //
      // It used to be the position, and that made it a number about the table
      // rather than about the person: filtering to the unpaid orders renumbered
      // everyone 1, 2, 3, so the figure could not be quoted on a phone call or
      // written on a list. How many rows are in view is a question the footer
      // already answers ("1-25 of 143").
      id: "index",
      header: "No.",
      cell: ({ row }) => (
        <span className="text-secondary font-mono">{row.original.regNo}</span>
      ),
      enableSorting: false,
      enableHiding: false,
    },
    {
      // The runner's own reference — the order reference plus their position
      // on it (RM-D918005C-2). Sorting and searching run on this rather than
      // on the bare order reference: it contains the order reference, so
      // looking up a whole group still works, and it keeps the members of a
      // group in their own order instead of an arbitrary one.
      id: "runnerRef",
      // Every item's own reference on a row that holds several, so a search
      // for RM-D918005C-2 finds the runner it is on.
      accessorFn: row => itemsOf(row).map(item => item.runnerRef).join(' '),
      header: "Reference",
      // The line under the reference is when the order was placed (page.tsx,
      // registeredAtLabel), worded as the Unpaid checkouts tab words its own.
      // The whole row opens View Details (RegistrantsDataTable onRowClick);
      // the reference is also a button so a keyboard can reach it. The eye
      // that sat beside it was dropped (owner, 2026-11-21).
      cell: ({ row }) => (
        <div className="text-secondary">
          <button
            type="button"
            onClick={() => onView(row.original)}
            aria-label={`View details of ${row.original.name}, ${row.original.runnerRef}`}
            className="whitespace-nowrap bg-transparent border-none p-0 cursor-pointer text-inherit [font:inherit] hover:text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] rounded-chip"
          >
            {row.original.runnerRef}
          </button>
          <span className="block whitespace-nowrap text-xs text-[var(--text-muted)]">{row.original.registeredAtLabel}</span>
        </div>
      ),
    },
    {
      accessorKey: "name",
      header: "Name",
      cell: ({ row }) => (
        <div className="font-medium text-primary">
          <div className="flex items-center gap-2 flex-wrap">
            {row.original.name}
            {row.original.isMinor && <MinorBadge />}
          </div>
          {/* Allowed to break anywhere: an email is one long word, and left
              whole it set the column's narrowest width and pushed the table
              into a sideways scroll. */}
          <div className="text-xs text-secondary font-normal [overflow-wrap:anywhere]">{row.original.email}</div>
        </div>
      ),
      filterFn: (row, id, value) => {
        const rowValue = `${row.original.name} ${row.original.email}`.toLowerCase();
        return rowValue.includes((value as string).toLowerCase());
      }
    },
    {
      accessorKey: "category",
      header: "Category",
      // The option, "(from 5K)" after a change, and its Kit changed chip
      // (CATEGORY_CHANGE_PLAN.md D7). Sorting and the filter still read the
      // plain name, which is what the accessor returns.
      // A runner with several medals lists them, and any one of them passes
      // the filter (person-rows.tsx).
      cell: ({ row }) => <CategoryLines runner={row.original} />,
      filterFn: (row, _columnId, filterValue) => {
        if (!filterValue || filterValue.length === 0) return true;
        return itemsOf(row.original).some(item => filterValue.includes(item.category));
      }
    },
    {
      accessorKey: "size",
      header: "Size",
      cell: ({ row }) => row.original.size,
    },
    {
      // Whether the kit is out (QR_KIT_CLAIM_PLAN.md), released from the
      // kit-claim desk. Sorts by the moment, so the not-yet-claimed group
      // together.
      id: "kit",
      accessorFn: row => itemsOf(row).map(item => item.kitClaimedAt || '').sort().join(' ').trim(),
      header: "Kit",
      cell: ({ row }) => itemsOf(row.original).some(item => item.kitClaimedLabel)
        ? <KitStatus runner={row.original} />
        : <span className="text-[var(--text-muted)]">—</span>,
    },
    {
      // What the runner bought with their entry (ADD_ONS_PLAN.md D3), as the
      // CSV words it: `COMMEMORATIVE SHIRT (M) × 1, CAP × 1`. Hidden by
      // default on a race that sold none (`initialColumnVisibility`), so the
      // eleven columns that fit beside the sidebar still do. The Add-ons
      // filter reads the item names (`addOnNames`), never the sizes.
      id: "addOns",
      accessorFn: row => row.addOnsText || '',
      header: "Add-Ons",
      cell: ({ row }) => row.original.addOnsText
        ? <span className="text-xs text-primary">{row.original.addOnsText}</span>
        : <span className="text-[var(--text-muted)]">—</span>,
      filterFn: (row, _columnId, filterValue) => {
        if (!filterValue || filterValue.length === 0) return true;
        const names: string[] = row.original.addOnNames ?? [];
        return (filterValue as string[]).some(value => (value === ANY_ADD_ON ? names.length > 0 : names.includes(value)));
      }
    },
    {
      // The province of the runner's home address (RUNNER_ADDRESS_PLAN.md
      // Batch 3), its own column so logistics can sort and filter by it; the
      // whole address is in the detail modal and the CSV. A dash on rows
      // from before addresses were collected.
      id: "province",
      accessorFn: row => row.addressProvince || '',
      header: "Province",
      cell: ({ row }) => row.original.addressProvince || <span className="text-[var(--text-muted)]">—</span>,
      filterFn: (row, columnId, filterValue) => {
        if (!filterValue || filterValue.length === 0) return true;
        return filterValue.includes(row.getValue(columnId) || NO_PROVINCE);
      }
    },
    {
      accessorKey: "logisticsMethod",
      header: "Logistics",
      // The method, and what a delivery switch left on it
      // (LOGISTICS_CHANGE_PLAN.md): the "Pickup → Delivery" chip, the parcel
      // it ships with and a switch waiting for its fee. Switching and its
      // payment and history open from the row menu (Revision 2). Sorting and the filter still
      // read the plain method.
      cell: ({ row }) => <LogisticsWithSwitch runner={row.original} />,
      filterFn: (row, columnId, filterValue) => {
        if (!filterValue || filterValue.length === 0) return true;
        return filterValue.includes(row.getValue(columnId));
      }
    },
    {
      accessorKey: "paymentMethod",
      header: "Payment",
      // Already the readable uppercase label; see registrants/page.tsx.
      cell: ({ row }) => <span>{row.original.paymentMethod}</span>,
      filterFn: (row, columnId, filterValue) => {
        if (!filterValue || filterValue.length === 0) return true;
        return filterValue.includes(row.getValue(columnId));
      }
    },
    {
      // The channel the money came in through (PAYMENT_CHANNELS_PLAN.md D4,
      // Batch 5): the account, PayMongo, or Untagged; a dash for a free entry.
      // Hidden by default (`initialColumnVisibility`); the *Paid to* filter
      // reads it by channel key, so "GCash" and "gcash" are one wallet.
      id: "paidTo",
      accessorFn: row => rowChannel(row)?.label ?? '',
      header: "Paid To",
      cell: ({ row }) => {
        const channel = rowChannel(row.original);
        if (!channel) return <span className="text-[var(--text-muted)]">—</span>;
        return channel.kind === 'UNTAGGED'
          ? <span className="text-secondary">{channel.label}</span>
          : <span>{channel.label}</span>;
      },
      filterFn: (row, _columnId, filterValue) => {
        if (!filterValue || filterValue.length === 0) return true;
        const channel = rowChannel(row.original);
        return !!channel && (filterValue as string[]).includes(channel.key);
      }
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-1.5">
          <RegistrantStatusBadges runner={row.original} />
        </div>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      // Both controls sit at the start of the cell, under the column label,
      // rather than pushed to the row's right edge (PROJECT_GUIDE §8.6).
      cell: ({ row }) => renderActions(row.original),
      enableSorting: false,
      enableHiding: false,
    },
  ];
}

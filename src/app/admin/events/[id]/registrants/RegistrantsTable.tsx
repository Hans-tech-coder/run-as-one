"use client";

/**
 * The registrants screen's client half: the runners it holds, the one TanStack
 * table instance the desktop table, the cards, the pager and the bulk bar all
 * read, and where each modal is mounted.
 *
 * It was the largest file in the repository, and the parts that grew it live
 * beside it now (UNPAID_ORDERS_PLAN.md Batch 2): the columns in
 * `registrant-columns.tsx`, a row's buttons in `RegistrantRowActions.tsx`, the
 * toolbar and its filters in `RegistrantsToolbar.tsx`, and the remarks, email
 * and delete modals each in their own file with their state. This file keeps
 * the runners, so every modal hands its result back here rather than editing
 * a copy of the list.
 */

import React, { useState, useMemo } from 'react';
import ProofLightbox from './ProofLightbox';
import AdminTablePager, { useFirstPageOnNewRows } from '../../../AdminTablePager';
import RegistrantsDataTable from './RegistrantsDataTable';
import RegistrantCards from './RegistrantCards';
import RegistrantsBulkBar from './RegistrantsBulkBar';
import { usePaymentStatus } from './usePaymentStatus';
import {
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
  SortingState,
  VisibilityState,
} from '@tanstack/react-table';
import RegistrantDetailModal from './RegistrantDetailModal';
import { useRunnerEdit } from './useRunnerEdit';
import {
  MinorBadge,
  RegistrantStatusBadges,
  canValidatePayment,
  expiredExplanation,
} from './registrant-display';
import { exportRegistrants } from './registrant-csv';
import { buildRegistrantColumns, initialColumnVisibility } from './registrant-columns';
import { itemsOf, personRows } from './person-rows';
import { useItemPicker } from './ItemPicker';
import { openUpgrade } from './category-change-display';
import RegistrantRowActions, { type RegistrantRowActionHandlers } from './RegistrantRowActions';
import RegistrantsToolbar, { useRegistrantQueues } from './RegistrantsToolbar';
import RemarksModal, { useRemarksModal } from './RemarksModal';
import ManualEmailModal, { useManualEmailModal } from './ManualEmailModal';
import { paymentCorrected, remarked, withEmailMark, withPaymentCorrection, withRemarks } from './registrant-row-patches';
import { usePaymentCorrection } from './usePaymentCorrection';
import { paidToFilterFromUrl } from './paid-to';
import { useRunnerRefund } from './RunnerRefundModal';
import { useBankTransferCancel } from './CancelOrderModal';
import CategoryChangeModal from './CategoryChangeModal';
import { useCategoryChangeModal } from './useCategoryChangeModal';
import CategoryChangeEmailModal from './CategoryChangeEmailModal';
import { useOrderSwitch } from './useOrderSwitch';
import { useCategoryChanges } from './useCategoryChanges';
import { useRegistrantHistory } from './useRegistrantHistory';
import type { EventReceipts } from '@/lib/logistics-receipts';
import {
  BulkDeleteModal,
  DeleteRegistrantModal,
  useBulkDeleteModal,
  useDeleteRegistrantModal,
} from './DeleteRegistrantModals';

/**
 * What the signed-in person may do on this event, decided by page.tsx with the
 * same `can()` the registrants routes enforce (STAFF_ACCESS_PLAN.md §3). Each
 * control below is offered only where its route would agree; the routes still
 * refuse on their own, so this is what a person sees, not what they can reach.
 */
export type RegistrantPermissions = {
  validate: boolean;
  remark: boolean;
  email: boolean;
  edit: boolean;
  remove: boolean;
  proof: boolean;
  /** Correct a manual order's Transaction No. or proof (PAYMENT_CORRECTION_PLAN.md). */
  correctPayment: boolean;
  /** Refund one runner of a paid order (REFUND_PLAN.md D4). */
  refund: boolean;
  /** The organizer's activity trail, for the order's "full activity" link. */
  activity: boolean;
};

interface RegistrantsTableProps {
  eventId: string;
  /** The event's title, which names the CSV export's file. */
  eventTitle: string;
  /**
   * The race day (`Event.date`, YYYY-MM-DD). A runner's age is counted on it,
   * so the edit modal can tell staff when a corrected birthdate makes someone
   * a minor (lib/minor-consent.ts).
   */
  raceDay: string;
  runners: any[];
  permissions: RegistrantPermissions;
  /**
   * The event's receipts as the pickup / delivery switch reads them
   * (`readEventReceipts`, LOGISTICS_CHANGE_PLAN.md Revision 2): what each
   * row's receipt may switch to, and everything the panels quote from.
   */
  switching: EventReceipts;
  /**
   * What the search box starts with, from `?search=` on the URL.
   *
   * The marketing screen's redemptions panel links here with an order
   * reference in it, so an organizer looking at "this promotion gave ₱500 to
   * RM-D918005C" lands on that order rather than on a thousand runners to
   * scroll through. It is the box's starting value, not a lock — clearing it
   * shows everyone, and no filter is hidden from the person using it.
   */
  initialSearch?: string;
  /**
   * `?paidTo=` on the URL (PAYMENT_CHANNELS_PLAN.md Batch 5): the *Paid to*
   * filter's starting choice. The remittance page's *Untagged* line links
   * here with `untagged`, so tagging old orders starts on the ones left.
   */
  initialPaidTo?: string;
  /** *Add Registration*'s page, for `registration:create` holders only. */
  addRegistrationHref?: string;
  /** The kit-claim desk, for `kit:claim` holders only (in *More*). */
  kitClaimHref?: string;
  /** Approved running clubs, for Edit Runner's community field. */
  communities: readonly string[];
}

/** One row as page.tsx builds it; named so the files split from this one can say so. */
export type RegistrantRow = RegistrantsTableProps['runners'][number];

export default function RegistrantsTable({
  eventId,
  eventTitle,
  raceDay,
  runners: initialRunners,
  initialSearch = '',
  initialPaidTo,
  permissions,
  switching,
  addRegistrationHref,
  kitClaimHref,
  communities,
}: RegistrantsTableProps) {
  const [runners, setRunners] = useState(initialRunners);
  // A delivery switch re-reads the page (router.refresh), and the rows it
  // moved come back as new props: take them, as React's "adjusting state when
  // a prop changes" does. Every other edit here is already saved, so the
  // fresh read never loses one.
  const [readRunners, setReadRunners] = useState(initialRunners);
  if (initialRunners !== readRunners) {
    setReadRunners(initialRunners);
    setRunners(initialRunners);
  }
  const [viewingRunner, setViewingRunner] = useState<any | null>(null);

  // The proof of payment, full-screen. It is the runner whose receipt is
  // open rather than a boolean, because the lightbox prints the order's own
  // numbers under the image and can validate it from there — the detail
  // modal behind it stays exactly where it was.
  const [proofRunner, setProofRunner] = useState<any | null>(null);

  // Validate Payment from the menu, the detail modal or the lightbox.
  const { updatingId, handleStatusChange, validatePayment, paidToFor, pickPaidTo } = usePaymentStatus({
    setRunners,
    setViewingRunner,
    setProofRunner,
  });

  // Edit Registrant, its state and modal (useRunnerEdit).
  const runnerEdit = useRunnerEdit({ runners, raceDay, communities, setRunners });

  const deleteModal = useDeleteRegistrantModal({
    runners,
    onDeleted: runnerIds => setRunners(runners.filter(r => !runnerIds.includes(r.id))),
  });

  const remarks = useRemarksModal({
    runners,
    // The note is the order's, so every one of its rows takes it, and the
    // detail modal's copy too when it is open on that order.
    onSaved: (registrationId, registration) => {
      setRunners(withRemarks(runners, registrationId, registration));
      setViewingRunner((current: any) => remarked(current, registrationId, registration));
    },
  });

  const email = useManualEmailModal({
    runners,
    // The mark is the order's too, so it lands on every one of its rows.
    onMarkedSent: (registrationId, registration, outstanding) => {
      setRunners(withEmailMark(runners, registrationId, registration, outstanding));
    },
  });

  // Change category, its history's writes and the applied email's by-hand
  // send (CATEGORY_CHANGE_PLAN.md), all handed back onto the rows here.
  const categoryChange = useCategoryChangeModal({ runners, setRunners, setViewingRunner });

  // Switch a receipt between kit pickup and delivery (LOGISTICS_CHANGE_PLAN.md
  // Revision 2): from any runner's row, for the whole order.
  const orderSwitch = useOrderSwitch({ switching, permissions });

  // A runner's category changes in their own modal (2026-10-21), from the
  // row menu: *Category Payment* while an upgrade waits, *Category Changes*.
  const categoryChanges = useCategoryChanges({
    runners,
    permissions,
    onUpdated: (runnerId, change, applied) =>
      applied ? categoryChange.onApplied(runnerId, applied) : categoryChange.updateChange(runnerId, change),
    onSendEmail: categoryChange.openChangeEmail,
  });

  // The row's one History (2026-10-21): category changes and the receipt's
  // pickup / delivery switches together.
  const history = useRegistrantHistory({
    runners,
    permissions,
    receiptFor: orderSwitch.receiptFor,
    onChangeUpdated: (runnerId, change, applied) =>
      applied ? categoryChange.onApplied(runnerId, applied) : categoryChange.updateChange(runnerId, change),
    onSendChangeEmail: categoryChange.openChangeEmail,
    onSendSwitchEmail: orderSwitch.sendEmail,
  });

  // Correct payment (PAYMENT_CORRECTION_PLAN.md Batch 2): the corrected
  // details land on every row of the order and on the open detail modal.
  const correction = usePaymentCorrection({
    runners,
    onCorrected: (registrationId, saved) => {
      setRunners(current => withPaymentCorrection(current, registrationId, saved));
      setViewingRunner((current: any) => paymentCorrected(current, registrationId, saved));
    },
  });

  // Refund runner (REFUND_PLAN.md): saving re-reads the page, which takes the
  // runner off this list.
  const refund = useRunnerRefund({ runners });
  const cancelOrder = useBankTransferCancel({ runners });

  // `runners` stays one entry per item, which is what every modal and route
  // works on; the screen lists people (person-rows.tsx).
  const people = useMemo(() => personRows(runners), [runners]);
  const queues = useRegistrantQueues(people);
  const picker = useItemPicker();
  /** The items on a row, from the id the row's actions carry. */
  const rowItems = (runnerId: string): RegistrantRow[] => {
    const row = people.find(r => r.id === runnerId);
    return row ? itemsOf(row) : [];
  };

  // Table state
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState(initialSearch);
  // Add-ons starts hidden on a race that sold none (registrant-columns.tsx).
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(() => initialColumnVisibility(initialRunners));
  const [rowSelection, setRowSelection] = useState({});

  /**
   * Open the detail modal from a runner's id rather than from the row object.
   *
   * The eye on the Reference cell already has the row in hand and can set it
   * directly; the actions menu only carries the id, like every other action on
   * it does, so it looks the runner up here. Reading from `runners` rather
   * than from a captured row also means the modal shows the list's current
   * state — remarks just saved, a payment just validated — not a stale copy.
   */
  const openViewModal = (runnerId: string) => {
    const runner = people.find(r => r.id === runnerId);
    if (runner) {
      setViewingRunner(runner);
    }
  };

  const rowActions: RegistrantRowActionHandlers = {
    permissions,
    updatingId,
    onStatusChange: handleStatusChange,
    onView: openViewModal,
    // An edit covers every item but the shirt size, so it asks which one only
    // where there is a size to edit.
    onEdit: id => {
      const items = rowItems(id);
      picker.ask('Edit Registrant', items.some(item => item.size) ? items : items.slice(0, 1), runnerEdit.open);
    },
    onDelete: id => picker.ask('Delete Item', rowItems(id), deleteModal.open),
    onRemarks: remarks.open,
    onEmail: email.open,
    onChangeCategory: id => picker.ask('Change Category', rowItems(id).filter(item => !openUpgrade(item)), categoryChange.open),
    categoryChangesFor: categoryChanges.menuFor,
    onCategoryChanges: id => picker.ask('Category Payment', rowItems(id).filter(openUpgrade), categoryChanges.show),
    hasHistory: history.hasHistory,
    // The order's switches are on every item's history, so only the items with
    // changes of their own are worth choosing between.
    onHistory: id => {
      const items = rowItems(id);
      const changed = items.filter(item => item.categoryChanges?.length > 0);
      picker.ask('History', changed.length > 0 ? changed : items.slice(0, 1), history.show);
    },
    orderSwitchFor: orderSwitch.menuFor,
    onSwitchLogistics: orderSwitch.startSwitch,
    onLogisticsDetails: orderSwitch.showDetails,
    onCorrectPayment: correction.open,
    onRefund: id => picker.ask('Refund Item', rowItems(id), refund.open),
    onCancelOrder: cancelOrder.open,
  };

  const columns = useMemo(
    () => buildRegistrantColumns({
      onView: setViewingRunner,
      renderActions: runner => <RegistrantRowActions runner={runner} layout="table" {...rowActions} />,
    }),
    // The row actions are rebuilt every render; updatingId and runners are
    // what they read that changes what a cell shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updatingId, runners]
  );

  // Read once: it is the filter's starting value, not a lock, like the search.
  const [initialPaidToFilter] = useState(() => paidToFilterFromUrl(initialPaidTo));
  const table = useReactTable({
    data: queues.visibleRunners,
    columns,
    // By runner, not by position, so a tick stays on its runner when a queue
    // or an edit changes which rows are listed.
    getRowId: row => row.id,
    state: {
      sorting,
      globalFilter,
      columnVisibility,
      rowSelection,
    },
    enableRowSelection: true,
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    // Page 1 on new rows comes from useFirstPageOnNewRows below; TanStack's
    // own reset warns on this screen (see the hook).
    autoResetPageIndex: false,
    initialState: { columnFilters: initialPaidToFilter ? [{ id: 'paidTo', value: [initialPaidToFilter] }] : [] },
  });
  useFirstPageOnNewRows(table);

  const bulkDelete = useBulkDeleteModal({
    table,
    runners,
    onDeleted: runnerIds => {
      setRunners(runners.filter(r => !runnerIds.includes(r.id)));
      setRowSelection({});
    },
  });

  const selectedCount = table.getSelectedRowModel().rows.length;

  // The export: the selection if there is one, every filtered row otherwise.
  // One line per item, and only the filtered categories' when that filter is
  // on, so a sheet for one medal holds that medal alone.
  const handleExportCSV = () => {
    const selectedRows = table.getSelectedRowModel().rows;
    const rowsToExport = selectedRows.length > 0 ? selectedRows : table.getFilteredRowModel().rows;
    const categories = (table.getColumn('category')?.getFilterValue() as string[] | undefined) ?? [];
    const lines = rowsToExport.flatMap(row => {
      const items = itemsOf(row.original);
      const wanted = categories.length > 0 ? items.filter(item => categories.includes(item.category)) : items;
      return wanted.length > 0 ? wanted : items;
    });
    exportRegistrants(lines, { eventId, eventTitle, selected: selectedRows.length > 0 });
  };

  return (
    <div className="flex flex-col gap-4 w-full text-primary">
      <RegistrantsToolbar
        table={table}
        runners={runners}
        people={people}
        queues={queues}
        globalFilter={globalFilter}
        setGlobalFilter={setGlobalFilter}
        canRemove={permissions.remove}
        selectedCount={selectedCount}
        onBulkDelete={bulkDelete.open}
        onExport={handleExportCSV}
        addRegistrationHref={addRegistrationHref}
        kitClaimHref={kitClaimHref}
      />

      {/* From `lg` up; the cards below take its place under it. */}
      <RegistrantsDataTable table={table} empty="No registrants found." onRowClick={setViewingRunner} />

      {/* The same rows as cards, below `lg` (RegistrantCards). */}
      <RegistrantCards table={table} rowActions={rowActions} />

      <AdminTablePager table={table} />

      <RegistrantsBulkBar
        selectedCount={selectedCount}
        canRemove={permissions.remove}
        onExport={handleExportCSV}
        onDelete={bulkDelete.open}
        onClear={() => setRowSelection({})}
      />

      {viewingRunner && (
        <RegistrantDetailModal
          runner={viewingRunner}
          items={itemsOf(people.find(r => r.id === viewingRunner.id) ?? viewingRunner)}
          orderRunners={runners.filter(r => r.registrationId === viewingRunner.registrationId)}
          eventId={eventId}
          permissions={permissions}
          updatingId={updatingId}
          onClose={() => setViewingRunner(null)}
          onValidate={validatePayment}
          paidTo={paidToFor(viewingRunner)}
          onPickPaidTo={value => pickPaidTo(viewingRunner.registrationId, value)}
          onOpenProof={setProofRunner}
          onOpenRemarks={remarks.open}
          onOpenEmail={email.open}
        />
      )}

      {/* The receipt, full screen. Sits above the detail modal rather than
          replacing it: the organizer came from that panel and goes straight
          back to it. */}
      {proofRunner && (
        <ProofLightbox
          registrationId={proofRunner.registrationId}
          orderRef={proofRunner.orderRef}
          transactionNumber={proofRunner.transactionNumber}
          totalAmount={proofRunner.totalAmount}
          status={proofRunner.status}
          isPdf={proofRunner.proofIsPdf}
          canValidate={permissions.validate && canValidatePayment(proofRunner)}
          isValidating={updatingId === proofRunner.registrationId}
          onValidate={() => validatePayment(proofRunner)}
          paidTo={
            proofRunner.isBankTransfer
              ? permissions.validate && canValidatePayment(proofRunner)
                ? { value: paidToFor(proofRunner), onChange: value => pickPaidTo(proofRunner.registrationId, value) }
                : { value: proofRunner.paidTo }
              : undefined
          }
          onClose={() => setProofRunner(null)}
        />
      )}

      {runnerEdit.element}

      {picker.element}
      <DeleteRegistrantModal {...deleteModal.modalProps} />
      <BulkDeleteModal {...bulkDelete.modalProps} />
      <RemarksModal {...remarks.modalProps} />
      <ManualEmailModal {...email.modalProps} />
      <CategoryChangeModal {...categoryChange.modalProps} />
      {/* Before the switch's element, so a switch email opened from History sits above it. */}
      {history.element}
      {orderSwitch.element}
      {categoryChanges.element}
      {correction.element}
      {refund.element}
      {cancelOrder.element}
      {categoryChange.changeEmail && (
        <CategoryChangeEmailModal
          key={categoryChange.changeEmail.changeId}
          request={categoryChange.changeEmail}
          onClose={categoryChange.closeChangeEmail}
          onMarked={(runnerId, change) => categoryChange.updateChange(runnerId, change)}
        />
      )}
    </div>
  );
}

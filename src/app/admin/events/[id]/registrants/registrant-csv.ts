/**
 * The registrants export, written to survive Excel.
 *
 * Split out of `RegistrantsTable.tsx` so the column list is one readable
 * object rather than a hundred lines buried in a two-thousand-line component:
 * this file is what an organizer's race-day spreadsheet actually is, and
 * adding a column should not mean opening the table.
 *
 * Four things had to be true and were not:
 *
 *  - **Every field is quoted.** Only some of them used to be, so a runner
 *    named "DELA CRUZ, JR." or a category called "10K, Open" pushed every
 *    following column one to the right for that row alone — the kind of
 *    damage nobody notices until the race-day list is already printed.
 *  - **Phone numbers reach Excel as text.** `+639171234567` bare is read as
 *    a formula, because a leading `+` starts one, and lands in the cell as
 *    the number 639171234567 with the plus gone. The `="…"` form is the one
 *    spelling Excel, Google Sheets and LibreOffice all read back as the
 *    literal string.
 *  - **No runner-typed text runs as a formula.** `csvField` neutralizes any
 *    value opening with `=`, `+`, `-`, `@`, tab or CR with a leading `'`
 *    (see `FORMULA_START`). Every text cell goes through it, so a new column
 *    is safe by default; the phone columns are `csvPhone`'s string literal.
 *  - **A UTF-8 BOM leads the file.** Without it Excel opens a UTF-8 CSV as
 *    the system codepage, and the first "Ñ" in a Filipino name arrives as
 *    mojibake.
 *
 * CRLF line endings for the same reason: RFC 4180 asks for them, and Excel
 * is the reader this file exists for.
 */

import { formatPesos } from '@/lib/money';
import { categoryMove, displayStatus, kitSummary, type MoveSource } from './category-change-display';
import { logisticsNote } from './logistics-change-display';
import type { UnpaidCheckout } from './UnpaidCheckoutsList';
import { rowChannel } from './paid-to';

/**
 * A cell a spreadsheet would run as a formula: Excel, Google Sheets and
 * LibreOffice all evaluate one that opens with `=`, `+`, `-` or `@`, and
 * Excel skips a leading tab or carriage return to find one. RFC 4180 quoting
 * does not stop it — the quotes are stripped before the cell is read.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * One quoted field, never a formula. Shared with the client's runner list
 * (`your-events/[id]/runner-csv.ts`).
 *
 * Names, addresses and medical notes are typed by the public, and only
 * trimmed and uppercased on the way in (`text-case.ts`), so a runner can
 * register as `=HYPERLINK("https://…?"&G2,"CLICK")` and have the sheet post
 * the next row's phone to their server when an organizer — or, since the
 * client runner list, a client — opens it. A value that would start a formula
 * gets a leading `'` inside the quotes (OWASP's fix), so it reads as the text
 * it is. A lone `-`, the placeholder runners type for "none", is let through
 * bare: on its own it is not a formula in any of the three.
 */
export const csvField = (value: unknown): string => {
  const text = String(value ?? '');
  const safe = FORMULA_START.test(text) && text !== '-' ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** A phone number Excel keeps as text, leading `+` and all. */
export const csvPhone = (value: unknown): string => {
  const number = String(value ?? '').replace(/"/g, '');
  return number ? `"=""${number}"""` : csvField('');
};

export const REGISTRANT_CSV_HEADERS = [
  'Runner Ref', 'Order Ref', 'Registered At', 'First Name', 'Last Name', 'Email', 'Phone', 'Gender', 'Birthdate',
  'Guardian Name', 'Guardian Relationship', 'Guardian Consent At',
  'Category', 'Couple With', 'Changed From', 'Kit Changed', 'Distance', 'Shirt Size', 'Emergency Contact', 'Emergency Phone',
  'Running Community', 'Medical Conditions', 'Home Address', 'Province', 'Logistics Method', 'Delivery Area', 'Delivery Address', 'Logistics Note',
  'Payment Method', 'Paid To', 'Pacer', 'Promo Code', 'Promo Price Held From', 'Order Discount', 'Order Total',
  'Entry Price', 'Runner Discount', 'Registration Fee', 'Add-on Items', 'Add-ons', 'Admin Fee', 'Delivery Fee', 'Transaction Fee',
  'Runner Total', 'Free Entry', 'Status', 'Payment Remarks',
];

/** A per-runner amount as the money columns print it; blank on a row without one. */
const pesosCell = (centavos: number | undefined) =>
  csvField(centavos === undefined ? '' : formatPesos(centavos));

/** "Added: Medal · Removed: Singlet" when a move changed the kit; blank otherwise. */
function kitChangedCell(runner: { categoryChanges?: MoveSource[] }): string {
  const move = categoryMove(runner);
  return move?.kit.changed ? kitSummary(move.kit) : '';
}

/** The Paid To cell: the channel's name, blank for Untagged and for no channel. */
function paidToCell(runner: { paymentMethodCode?: string | null; paidTo?: string | null }): string {
  const channel = rowChannel(runner);
  return channel && channel.kind !== 'UNTAGGED' ? channel.label : '';
}

/** One runner's line, in the order of `REGISTRANT_CSV_HEADERS`. */
function registrantCsvRow(runner: any): string {
  return [
    csvField(runner.runnerRef),
    csvField(runner.orderRef),
    // When the form was submitted, in Manila, as "2026-10-03 08:46" rather
    // than the screen's "Oct 3, 2026, 8:46 AM": Excel reads this spelling as
    // a date and time, so the column sorts in time order instead of
    // alphabetically by month name.
    csvField(runner.registeredAt),
    csvField(runner.firstName),
    csvField(runner.lastName),
    csvField(runner.email),
    csvPhone(runner.phone),
    csvField(runner.gender),
    csvField(runner.birthdate),
    // Blank for a runner who needed none. A minor with none on file is
    // blank here too; the detail modal is where that is called out.
    csvField(runner.guardianName || ''),
    csvField(runner.guardianRelationshipLabel || ''),
    csvField(runner.guardianConsentAtLabel || ''),
    csvField(runner.category),
    // The partner on a couple entry; blank for everyone else. The money
    // columns stay per runner, so a couple's two Runner Totals add up to the
    // order like any group's.
    csvField(runner.isCouple ? runner.couplePartner ?? '' : ''),
    // A category change (CATEGORY_CHANGE_PLAN.md D7), read as the Category
    // cell reads it: where the runner started, and what the kit gained and
    // lost against it. Blank for a runner who never moved, or moved back.
    csvField(categoryMove(runner)?.from ?? ''),
    csvField(kitChangedCell(runner)),
    csvField(runner.distance),
    csvField(runner.size),
    csvField(runner.emergencyContactName),
    csvPhone(runner.emergencyContactPhone),
    csvField(runner.runningCommunity),
    csvField(runner.medicalConditions || 'None'),
    // The whole address, then the province again on its own (RUNNER_ADDRESS_
    // PLAN.md Batch 3): logistics sorts and groups this sheet by province,
    // and a province buried at the end of a joined address cannot be sorted
    // on. Blank on rows from before the address was collected.
    csvField(runner.homeAddress || ''),
    csvField(runner.addressProvince || ''),
    csvField(runner.logisticsMethod),
    // On a split order these are this runner's own parcel: their zone and
    // their home address (registrants/page.tsx).
    csvField(runner.deliveryZone),
    csvField(runner.deliveryAddress),
    // A delivery switch (LOGISTICS_CHANGE_PLAN.md), read as the Logistics
    // cell reads it: where the order started, the paid parcel it ships with,
    // and a switch still waiting for its fee. Blank for an order never switched.
    csvField(logisticsNote(runner)),
    csvField(runner.paymentMethod),
    // Where the money went (PAYMENT_CHANNELS_PLAN.md D4, Batch 5): PayMongo
    // for an online payment, the account for a bank transfer, blank for an
    // untagged one and for a free entry, which has no channel. The account is
    // the order's, so a group's runners all carry it, like the money.
    csvField(paidToCell(runner)),
    // A column of its own rather than a word folded into Payment Method
    // (PACER_DISCOUNT_PLAN.md Batch 3). The organizer sorts this sheet to
    // build the kit-claiming list, and a pacer needs a bib and a singlet like
    // everyone else while their money column reads ₱0 — so it has to be
    // filterable, not merely mentioned. Blank rather than "NO", the way the
    // guardian columns are blank: an empty cell is the ordinary case.
    csvField(runner.isPacer ? 'YES' : ''),
    // The order's money, repeated on each of its runners. A group's five
    // rows carry the same three figures because they are one payment —
    // summing this column would double-count, and an organizer matching a
    // bank line needs the figure on whichever row they searched for.
    csvField(runner.promoCode || ''),
    // Beside the code it explains: blank unless the promo price lock priced
    // the order (Registration.priceLockedAt).
    csvField(runner.priceLockedAtLabel || ''),
    csvField(runner.discountAmount ? formatPesos(runner.discountAmount) : ''),
    csvField(formatPesos(runner.totalAmount)),
    // The same money split across the order's runners (lib/runner-money.ts),
    // so these columns *can* be summed: a group's Runner Totals add up to its
    // Order Total once, not once per runner. Staff asked for it on 2026-10-26,
    // after building the split by hand for a 5+1 group. Delivery and
    // transaction fees sit on the order's first runner only.
    pesosCell(runner.runnerMoney?.entryPrice),
    pesosCell(runner.runnerMoney?.discount),
    pesosCell(runner.runnerMoney?.registrationFee),
    // This runner's own add-ons (ADD_ONS_PLAN.md D3): what they are, as the
    // Add-ons column words them, then what they cost, outside the entry and
    // its discount, so the Runner Totals still sum to the order's. The items
    // sit beside their money so a sheet filtered to one shirt still shows
    // what it was paid. Blank for a runner who bought none.
    csvField(runner.addOnsText || ''),
    pesosCell(runner.runnerMoney?.addOns),
    pesosCell(runner.runnerMoney?.adminFee),
    pesosCell(runner.runnerMoney?.deliveryFee),
    pesosCell(runner.runnerMoney?.transactionFee),
    pesosCell(runner.runnerMoney?.total),
    // Blank rather than "NO", like Pacer: an empty cell is the ordinary case.
    csvField(runner.runnerMoney?.freeEntry ? 'YES' : ''),
    csvField(displayStatus(runner)),
    // The payment validator's notes on the order, beside the Status they
    // explain; on every runner of a group, like the money. In the file since
    // the owner asked for it (2026-10-23) — before then they stayed on screen
    // only, so a sheet handed onward now carries them too.
    csvField(runner.remarks || ''),
  ].join(',');
}

/** The whole file, header row included, ready to be handed to a Blob. */
export function buildRegistrantCsv(runners: any[]): string {
  return [
    REGISTRANT_CSV_HEADERS.map(csvField).join(','),
    ...runners.map(registrantCsvRow),
  ].join('\r\n');
}

/**
 * The Unpaid checkouts export (UNPAID_ORDERS_PLAN.md Batch 3): one line per
 * order, as the tab lists them, for staff working the follow-up from a
 * spreadsheet. A file of its own, never rows in the registrants export:
 * these orders are not registrants, and a race-day list that mixed them in
 * would hand out kits to people who never paid.
 */
export const UNPAID_CHECKOUT_CSV_HEADERS = [
  'No.', 'Order Ref', 'Submitted At', 'Status', 'Status Detail', 'Runners', 'Runner Names',
  'Contact Name', 'Email', 'Phone', 'Payment Method', 'Order Total',
];

export function buildUnpaidCheckoutCsv(orders: UnpaidCheckout[]): string {
  return [
    UNPAID_CHECKOUT_CSV_HEADERS.map(csvField).join(','),
    ...orders.map(order =>
      [
        csvField(order.listNo),
        csvField(order.orderRef),
        // The same sortable spelling as the registrants file's Registered At.
        csvField(order.submittedAt),
        csvField(order.status === 'PENDING' ? 'AWAITING PAYMENT' : order.status),
        csvField(order.statusDetail),
        csvField(order.runnerNames.length),
        csvField(order.runnerNames.join(', ')),
        csvField(order.contactName),
        csvField(order.contactEmail),
        csvPhone(order.contactPhone),
        csvField(order.paymentMethod),
        csvField(formatPesos(order.totalAmount)),
      ].join(','),
    ),
  ].join('\r\n');
}

/**
 * Hands the built file to the browser as a download, named after the event and
 * stamped with when it was taken (`registrants_<title>_<YYYY-MM-DD_HHmm>.csv`)
 * so an organizer with several races, or several pulls of one race, in their
 * Downloads folder can tell the files apart without opening them.
 */
export function downloadRegistrantCsv(csv: string, eventTitle: string): void {
  downloadCsv(csv, `registrants_${fileSlug(eventTitle, 'event')}_${fileTimestamp()}.csv`);
}

/**
 * The registrants export as the table calls it: the rows on screen — the
 * selection if there is one, every filtered row otherwise — logged, then
 * downloaded. Moved here from `RegistrantsTable.tsx` (PAYMENT_CORRECTION_PLAN.md
 * Batch 2) unchanged.
 *
 * The file is built in the browser from rows the screen already holds, so the
 * audit trail can only be told about it (api/admin/events/[id]/registrants/export).
 * Fire and forget, with keepalive so the request outlives the download
 * starting: a log that failed must not cost the organizer their file.
 */
export function exportRegistrants(
  rows: Parameters<typeof buildRegistrantCsv>[0],
  { eventId, eventTitle, selected }: { eventId: string; eventTitle: string; selected: boolean },
): void {
  void fetch(`/api/admin/events/${eventId}/registrants/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count: rows.length, selected }),
    keepalive: true,
  }).catch(() => {});

  downloadRegistrantCsv(buildRegistrantCsv(rows), eventTitle);
}

/**
 * The Unpaid checkouts file, named apart so the two are never confused, and
 * after the event and stamped the same way
 * (`unpaid_checkouts_<title>_<YYYY-MM-DD_HHmm>.csv`).
 */
export function downloadUnpaidCheckoutCsv(csv: string, eventTitle: string): void {
  downloadCsv(csv, `unpaid_checkouts_${fileSlug(eventTitle, 'event')}_${fileTimestamp()}.csv`);
}

/**
 * The export moment for a filename: the organizer's local date and 24-hour
 * time as `YYYY-MM-DD_HHmm`. No colons, which Windows refuses in filenames;
 * this order also sorts the files by when they were taken.
 */
export function fileTimestamp(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
}

/** A title as a filename: lowercase words joined by `-`, `fallback` if nothing is left. */
export function fileSlug(title: string, fallback: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || fallback;
}

export function downloadCsv(csv: string, filename: string): void {
  // U+FEFF, the byte order mark, spelled out rather than pasted in as the
  // invisible character it is. It has to be the very first thing in the file
  // or Excel reads the rest as the system codepage instead of UTF-8.
  const BOM = String.fromCharCode(0xfeff);
  const blob = new Blob([BOM, csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // The blob stays in memory for the life of the document otherwise, and an
  // organizer exports the same list over and over while checking payments.
  // Released on the next tick, not immediately: some browsers have not
  // finished handing the URL to the download manager when click() returns,
  // and revoking under them cancels the download.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

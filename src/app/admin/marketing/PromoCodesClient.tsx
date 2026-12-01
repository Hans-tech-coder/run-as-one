"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Columns,
  Copy,
  ExternalLink,
  Plus,
  Receipt,
  Search,
  Tag,
  Ticket,
  X,
} from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ColumnDef,
  FilterFn,
  Row,
  SortingState,
  VisibilityState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import PromoActionsMenu from './PromoActionsMenu';
import AdminCardList from '../AdminCardList';
import AdminTablePager from '../AdminTablePager';
import MobileSortMenu from '../MobileSortMenu';
import { useRouter } from 'next/navigation';
import { useAlert } from '@/components/ui/AlertProvider';
import FieldError from '@/components/ui/FieldError';
import SkeletonSwap, { SkeletonBar } from '@/components/ui/Skeleton';
import AdminSelect from '../AdminSelect';
import AdminSwitch from '../AdminSwitch';
import {
  DISCOUNT_TYPES,
  DISCOUNT_TYPE_LABELS,
  DiscountType,
  MAX_PROMO_CODE_LENGTH,
  PROMO_STATUS_LABELS,
  PROMO_STATUS_TONES,
  PromoCategoryPrice,
  categoryPriceField,
  categorySeatsField,
  describePromo,
  isExhausted,
  limitCountsRunners,
  normalizePromoCode,
  promoConditions,
  promoEndingSoon,
  promoStatus,
} from '@/lib/discount';
import { MAX_VOUCHER_BATCH } from '@/lib/voucher-codes';
import { formatPesos } from '@/lib/money';
import { formatInstantDay } from '@/lib/event-schedule';
import type { PromoRedemption } from '@/lib/promo-redemptions';
import AdminDatePicker from '../AdminDatePicker';
import SmoothModalBody from '../SmoothModalBody';

/**
 * The organizer's discount codes: what exists, and the form that makes more.
 *
 * The table groups a bulk-generated batch into a single row. Two hundred
 * single-use vouchers are one promotion an organizer thinks about as one
 * thing, and listing them individually would bury every ordinary code beneath
 * them — so the batch row carries the promotion and opens to show the codes
 * when somebody actually needs to hand them out.
 */

type PromoRow = {
  id: string;
  code: string;
  discountType: string;
  discountValue: number;
  usageLimit: number | null;
  usageCount: number;
  /**
   * Centavos this code has actually taken off, and how many of its orders
   * were paid. Counted on the server from the code text stamped on each
   * registration (lib/promo-redemptions.ts), because `promoCode` is a
   * snapshot string rather than a relation there is an id to join on.
   */
  given: number;
  paidOrders: number;
  /** Centavos of Run As One's admin fee waived on paid orders — FREE_ENTRY only. */
  feeWaived: number;
  validFrom: string | null;
  validUntil: string | null;
  buyQuantity: number | null;
  getQuantity: number | null;
  /** CATEGORY_PRICE only: what this promotion puts each category on. */
  categoryPrices: PromoCategoryPrice[];
  /** PERCENTAGE and FIXED: the categories it is restricted to. Empty = all. */
  categoryIds: string[];
  /** Their names, in the event's order, for "20% off · 10K, 21K only". */
  categoryNames: string[];
  batchLabel: string | null;
  automatic: boolean;
  /** May share an order with another combinable promotion (lib/promo-winner.ts). */
  combinable: boolean;
  paused: boolean;
  eventId: string | null;
  event: { id: string; title: string } | null;
};

/**
 * One of the organizer's races, and the options it sells.
 *
 * The categories travel with the event because a CATEGORY_PRICE promotion is
 * edited against them: the form shows each option's own price and asks for the
 * lower one beside it, so picking a race has to reveal its price list without
 * a round trip.
 */
type EventOption = {
  id: string;
  title: string;
  date: string;
  categories: { id: string; name: string; distance: string; price: number }[];
};

/** One line of the table: a single code, or a whole batch of vouchers. */
type Group = {
  key: string;
  /** The batch's name, or null for a code created on its own. */
  batchLabel: string | null;
  codes: PromoRow[];
  /**
   * Any member — they share every term except the code itself, and its `id`
   * is what an edit or a delete is aimed at. The route treats a batch as one
   * promotion, so any of them will do.
   */
  terms: PromoRow;
  used: number;
  /** Redemptions still available across the group, or null when unlimited. */
  left: number | null;
  /** Centavos given away across every code of this promotion, paid orders only. */
  given: number;
  /** Run As One's admin fee waived across them, kept apart from `given`. */
  feeWaived: number;
  /** How many of those redemptions reached PAID. */
  paid: number;
};

const ALL_EVENTS = '';

/** An empty form. Named once so opening and clearing cannot drift apart. */
const BLANK_FORM = {
  code: '',
  eventId: ALL_EVENTS,
  discountType: DISCOUNT_TYPES.CATEGORY_PRICE as DiscountType,
  buyQuantity: '',
  getQuantity: '',
  /**
   * The discounted price per category, in pesos, keyed by category id — the
   * boxes of the price editor. Blank means that option keeps its own price,
   * which is why this is a sparse map rather than a value per category.
   */
  categoryPrices: {} as Record<string, string>,
  /**
   * How many runners may take each category's promotion price, keyed the same
   * way. Only read when the promotion is limited by uses; blank means that
   * category's price has no cap of its own.
   */
  categoryLimits: {} as Record<string, string>,
  /**
   * PERCENTAGE: the whole percent. FIXED: pesos off each runner. Blank for the
   * other kinds.
   */
  discountValue: '',
  /** PERCENTAGE and FIXED: the categories it is for. Empty means all of them. */
  categoryIds: [] as string[],
  /** PERCENTAGE and FIXED as one shared code: the runner limit. Blank = none. */
  usageLimit: '',
  validFrom: '',
  validUntil: '',
  batchLabel: '',
  batchPrefix: '',
  batchCount: '',
  /** Off, so a new promotion never stacks unless the organizer says so. */
  combinable: false,
};

/** What `GET /api/admin/promos/[id]/redemptions` answers with. */
type RedemptionsResponse = {
  name: string;
  /** Whether a row should name which voucher of a batch was used. */
  isBatch: boolean;
  automatic: boolean;
  redemptions: PromoRedemption[];
  /** True when there were more orders than one listing returns. */
  truncated: boolean;
  limit: number;
};

/** How a runner comes to have this promotion. */
type Claim = 'CODE' | 'VOUCHERS' | 'AUTOMATIC';

const CLAIMS: { value: Claim; label: string; hint: string }[] = [
  {
    value: 'CODE',
    label: 'One Shared Code',
    hint: 'One code you publish, redeemable by anyone who has it, up to the limit you set.',
  },
  {
    value: 'VOUCHERS',
    label: 'Single-Use Vouchers',
    hint: 'A batch of distinct codes, each good for exactly one order. For invites and prizes.',
  },
  {
    value: 'AUTOMATIC',
    label: 'Automatic',
    hint: 'No code at all. It applies on its own to every qualifying order and is shown on the event page. This is what an early bird is.',
  },
];

/**
 * What a promotion gives, as the table and the cards print it: "20% off", and
 * for a per-runner discount restricted to categories, "10K, 21K only" after it.
 */
function discountSummary(terms: PromoRow): { gives: string; only: string | null } {
  const only =
    limitCountsRunners(terms.discountType) && terms.categoryNames.length > 0
      ? `${terms.categoryNames.join(', ')} only`
      : null;
  return { gives: describePromo(terms), only };
}

/** The same, on one line, where there is no room for small print. */
function discountLine(terms: PromoRow): string {
  const { gives, only } = discountSummary(terms);
  return only ? `${gives} · ${only}` : gives;
}

/** How many times a promotion has been used, in the unit its cap counts. */
function usedPhrase(group: Group): string {
  const unit = limitCountsRunners(group.terms.discountType) && !group.batchLabel
    ? (group.used === 1 ? 'runner' : 'runners')
    : (group.used === 1 ? 'time' : 'times');
  return `${group.used} ${unit}`;
}

/** What the View menu calls a column, where its id is not the whole name. */
const COLUMN_LABELS: Record<string, string> = {
  code: 'Code',
  discount: 'Discount',
  event: 'Applies To',
  conditions: 'Conditions',
  used: 'Used',
  given: 'Given',
  status: 'Status',
  actions: 'Actions',
};

/**
 * What the search box looks at.
 *
 * Every code in a batch, not just its label: an organizer holding a voucher
 * somebody could not redeem types *that* code, and the row they need is the
 * batch it came from. The event title is in there too, because "which codes
 * are on this race" is the other question this box is asked.
 */
const searchPromos: FilterFn<Group> = (row, _columnId, filterValue) => {
  const term = String(filterValue ?? '').trim().toLowerCase();
  if (!term) return true;
  const group = row.original;
  return [group.batchLabel ?? '', group.terms.event?.title ?? '', ...group.codes.map(c => c.code)]
    .join(' ')
    .toLowerCase()
    .includes(term);
};

/**
 * Three orders that have not arrived yet.
 *
 * Deliberately the same box as the real redemption row — same border, same
 * radius, same padding, a code and a line of meta on the left against an
 * amount and a badge on the right — because a placeholder that is not the
 * shape of the answer is just a grey rectangle saying "wait". Three rows
 * rather than one: the panel is a list, and one row would promise a list of
 * one. They are direct children of the pulsing layer so each one breathes.
 */
function RedemptionsPlaceholder() {
  return (
    <>
      {[0, 1, 2].map(i => (
        <div
          key={i}
          className="flex items-start justify-between gap-4 rounded-panel border border-[var(--dash-border)] bg-[var(--dash-surface)] p-4 mb-3 last:mb-0"
        >
          <span className="flex flex-col gap-2 min-w-0 flex-1">
            <SkeletonBar className="h-4 w-32" />
            <SkeletonBar className="h-3 w-full max-w-[15rem]" />
          </span>
          <span className="flex flex-col items-end gap-2 shrink-0">
            <SkeletonBar className="h-4 w-16" />
            <SkeletonBar className="h-4 w-14" />
          </span>
        </div>
      ))}
    </>
  );
}

/**
 * A row's place in the sorted list, for the No. column and the card beside it.
 * Counted by id rather than object identity: sorting rebuilds the rows, so an
 * `indexOf` on them finds nothing and every line numbers itself 0 the moment a
 * column header is clicked.
 */
function rowPosition<T>(sortedRows: Row<T>[], row: Row<T>) {
  return sortedRows.findIndex(sorted => sorted.id === row.id) + 1;
}

/**
 * The Status column: a badge and, in a promotion's last days, the line under it.
 * Drawn once for the table cell and the card, so the two cannot disagree.
 */
function PromoStatusBadge({ group }: { group: Group }) {
  const terms = groupTerms(group);
  // Five states, not two. The column used to call an expired promotion and one
  // that has not started yet "Active", which is the opposite of what an
  // organizer needs from a status column — and now that Pause is one of the
  // answers, the other four have to be honest beside it. promoStatus is the
  // same rule the checkout gates on.
  const status = promoStatus(terms);
  // The one thing the five states cannot say: a promotion that is running now
  // and stops this week. Without it the first an organizer hears of the end is
  // the word EXPIRED, by which point extending it is a decision they can no
  // longer make in time.
  const endingSoon = promoEndingSoon(terms);
  return (
    <>
      <span className={`status-badge ${PROMO_STATUS_TONES[status]}`}>
        {PROMO_STATUS_LABELS[status]}
      </span>
      {endingSoon && <span className="status-note pending">{endingSoon}</span>}
    </>
  );
}

/** The Used column, for the table cell and the card alike. */
function UsedCount({ group }: { group: Group }) {
  // A shared percentage or fixed code counts runners, so it says so: "12 of 50
  // runners" is a different fact from twelve orders. A voucher batch still
  // reads as codes used out of codes generated, since one voucher is one runner.
  const inRunners = limitCountsRunners(group.terms.discountType) && !group.batchLabel;
  if (inRunners) {
    return (
      <span className="block">
        {group.used}
        <span className="text-secondary">
          {group.left !== null
            ? ` of ${group.used + group.left} runners`
            : ` runner${group.used === 1 ? '' : 's'}`}
        </span>
      </span>
    );
  }
  return (
    <>
      <span className="block">
        {group.used}
        {group.left !== null && (
          <span className="text-secondary"> / {group.used + group.left}</span>
        )}
      </span>
      {/* A code is spent the moment the order is placed, the same instant a
          slot is taken, but the money only moves when that order is paid. An
          abandoned online checkout therefore leaves a redemption behind with
          nothing in the Given column to match it, and saying so here is what
          stops the gap looking like an arithmetic error. Silent when the two
          agree, which is most rows. */}
      {group.paid !== group.used && (
        <span className="text-xs text-secondary">
          {`${group.used} redeemed · ${group.paid} paid`}
        </span>
      )}
    </>
  );
}

/**
 * The Given column, for the table cell and the card alike. A free entry's
 * waived admin fee sits under the entries rather than inside them: the entries
 * were the organizer's to give, the fee was Run As One's, and adding the two
 * would make *Given Away* overstate what the organizer spent.
 */
function GivenAmount({ group }: { group: Group }) {
  return (
    <>
      <span className={`block ${group.given > 0 ? '' : 'text-secondary'}`}>
        &#8369;{formatPesos(group.given)}
      </span>
      {group.feeWaived > 0 && (
        <span className="text-xs text-secondary">
          {`+ ₱${formatPesos(group.feeWaived)} admin fee waived`}
        </span>
      )}
    </>
  );
}

/**
 * A batch's vouchers and the button that copies them — the opened table row
 * from `lg` up, the inside of the card's disclosure below it. One component,
 * so the codes an organizer copies on a phone are the ones the table lists.
 */
function VoucherCodes({
  group,
  copied,
  onCopy,
}: {
  group: Group;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="min-w-0 text-xs text-secondary [overflow-wrap:anywhere]">
          Vouchers in {group.batchLabel}
        </span>
        {/* 44px only where it is a card's (below `lg`); the table's row keeps
            the quiet link it always had. */}
        <button
          type="button"
          onClick={onCopy}
          className="shrink-0 flex items-center gap-2 text-xs font-bold text-primary hover:text-accent-orange-ink transition-colors max-lg:min-h-11 max-lg:px-2 max-lg:-mr-2"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy All Codes'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {group.codes.map(voucher => (
          <span
            key={voucher.id}
            className={`rounded-chip border px-2.5 py-1 font-mono text-xs ${
              voucher.usageCount > 0
                ? 'border-[var(--dash-hairline)] bg-[var(--ink-05)] text-secondary line-through'
                : 'border-[var(--dash-border)] bg-[var(--dash-field)] text-primary'
            }`}
          >
            {voucher.code}
          </span>
        ))}
      </div>
    </>
  );
}

export default function PromoCodesClient({
  initialPromos,
  events,
  canGiveFreeEntry,
}: {
  initialPromos: PromoRow[];
  events: EventOption[];
  /** Whether this person holds `promo:waive-fee`, which a free entry needs. */
  canGiveFreeEntry: boolean;
}) {
  const router = useRouter();
  // Shadows window.alert on purpose — see AlertProvider.
  const { alert, confirm, toast, progress } = useAlert();
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  // Which row's pause request is in flight, so its menu item can say so
  // rather than looking like nothing happened.
  const [pausingKey, setPausingKey] = useState<string | null>(null);
  // The redemptions panel: which promotion it is showing, and what came back.
  // Closing runs through the same open/closing pair the registrants screen's
  // modals use, so the panel animates out rather than vanishing.
  const [redemptionsOf, setRedemptionsOf] = useState<Group | null>(null);
  const [isRedemptionsOpen, setIsRedemptionsOpen] = useState(false);
  const [isRedemptionsClosing, setIsRedemptionsClosing] = useState(false);
  const [isLoadingRedemptions, setIsLoadingRedemptions] = useState(false);
  const [redemptions, setRedemptions] = useState<RedemptionsResponse | null>(null);
  const [redemptionsError, setRedemptionsError] = useState('');

  // The promotion the modal is editing, or null when it is creating one.
  // One form serves both, so an edit can never offer a field the create
  // form validates differently.
  const [editing, setEditing] = useState<Group | null>(null);

  // The promotion a new one is being copied from, by name, or null. This is a
  // *create* — the form posts to the create route and says so on its button —
  // and the name is kept only to tell the organizer where the values in front
  // of them came from.
  const [duplicating, setDuplicating] = useState<string | null>(null);
  // Whether the copy arrived with its dates stripped, so the sentence
  // explaining that is written once beside the reason for it.
  const [datesCleared, setDatesCleared] = useState(false);

  // Which field the API refused, so the message lands under the control that
  // caused it rather than in a dialog that names none of them.
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);

  // How this promotion is claimed. Three shapes, one form: a shared code,
  // a batch of one-shot vouchers, or nothing to type at all.
  const [claim, setClaim] = useState<Claim>('CODE');
  const [form, setForm] = useState(BLANK_FORM);

  // The table's own state, in the shape the other admin tables keep it:
  // sorting, one search box, which columns are showing, and which rows are
  // ticked.
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = useState({});
  const [isViewOpen, setIsViewOpen] = useState(false);

  const viewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (viewRef.current && !viewRef.current.contains(event.target as Node)) {
        setIsViewOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const set = (patch: Partial<typeof form>) => {
    setForm(prev => ({ ...prev, ...patch }));
    setFieldError(null);
  };

  const openCreate = () => {
    setEditing(null);
    setDuplicating(null);
    setDatesCleared(false);
    // Matching BLANK_FORM's discount type, which is the category price — the
    // one kind that can only be automatic. A form that opened on CODE would
    // contradict its own type picker before anything had been typed.
    setClaim('AUTOMATIC');
    setForm(BLANK_FORM);
    setFieldError(null);
    setShowModal(true);
  };

  /**
   * The same promotion again, ready to be given its own name.
   *
   * No route of its own: this is the create form with values in it, which is
   * why `formFrom` — written to put a stored promotion back into the form that
   * made it — does almost all of the work. Only what has to be unique is
   * blanked: a code, a promotion name and a batch label are one per organizer,
   * and a batch's size is a decision rather than a term to inherit.
   */
  const openDuplicate = (group: Group) => {
    const source = formFrom(group);
    // A copy of a promotion whose window has already closed would be created
    // expired — a promotion born dead, and one an organizer would have to
    // notice the badge on to find out about. The dates come out and the
    // sentence above the form says so, rather than the app silently keeping
    // last summer's.
    const ended = Boolean(group.terms.validUntil)
      && new Date(group.terms.validUntil as string).getTime() < Date.now();

    setEditing(null);
    setDuplicating(group.batchLabel ?? group.terms.code);
    setDatesCleared(ended);
    setClaim(group.terms.automatic ? 'AUTOMATIC' : group.batchLabel ? 'VOUCHERS' : 'CODE');
    setForm({
      ...source,
      // The identity, in whichever shape this promotion is claimed.
      code: '',
      batchLabel: '',
      batchPrefix: '',
      batchCount: '',
      validFrom: ended ? '' : source.validFrom,
      validUntil: ended ? '' : source.validUntil,
    });
    setFieldError(null);
    setShowModal(true);
  };

  const openEdit = (group: Group) => {
    setEditing(group);
    setDuplicating(null);
    setDatesCleared(false);
    // The shape is not editable: turning a code into a codeless promotion
    // would take it away from everyone already holding the code. The
    // segmented control is hidden while editing for the same reason.
    setClaim(group.terms.automatic ? 'AUTOMATIC' : group.batchLabel ? 'VOUCHERS' : 'CODE');
    setForm(formFrom(group));
    setFieldError(null);
    setShowModal(true);
  };

  const groups = useMemo(() => groupPromos(initialPromos), [initialPromos]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFieldError(null);
    const perRunner = limitCountsRunners(form.discountType);

    try {
      // An edit targets any member of the group: the route treats a batch as
      // the one promotion the table already shows it to be.
      const res = await fetch(
        editing ? `/api/admin/promos/${editing.terms.id}` : '/api/admin/promos',
        {
          method: editing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            eventId: form.eventId || null,
            // A batch is what the count turns this into; the other two
            // shapes send none, which is what the route branches on.
            batchCount: claim === 'VOUCHERS' ? form.batchCount : '',
            automatic: claim === 'AUTOMATIC',
            // Only the kind that has a price list sends one. Posting the
            // boxes a group deal left behind would have the route store
            // prices for a promotion that never charges by them.
            categoryPrices:
              form.discountType === DISCOUNT_TYPES.CATEGORY_PRICE
                ? form.categoryPrices
                : {},
            // Only the kind that has a price list to cap. A group deal
            // posting the boxes it never rendered would be inventing values.
            // Vouchers have no seat caps (each is single-use), so none are sent.
            categoryLimits:
              form.discountType === DISCOUNT_TYPES.CATEGORY_PRICE && claim !== 'VOUCHERS'
                ? form.categoryLimits
                : {},
            // The per-runner kinds' own fields, and only theirs, for the same
            // reason: boxes a kind never rendered are not values it has.
            discountValue: perRunner ? form.discountValue : '',
            categoryIds: perRunner && form.eventId ? form.categoryIds : [],
            // A runner limit belongs to one shared code. Vouchers are 1 each,
            // set by the route.
            usageLimit: perRunner && claim === 'CODE' ? form.usageLimit : '',
          }),
        },
      );

      const data = await res.json();
      if (!res.ok) {
        if (data?.field) {
          setFieldError({ field: data.field, message: data.error });
          return;
        }
        throw new Error(data.error || 'Failed to save');
      }

      // Worded before the resets below, which are the lines that wipe the two
      // facts the sentence is made of. The modal closing is not by itself an
      // answer: it closes on cancel too.
      const saved = editing
        ? 'Promotion saved.'
        : claim === 'VOUCHERS'
          ? `${form.batchCount} vouchers generated.`
          : claim === 'AUTOMATIC'
            ? 'Automatic promotion is live.'
            : `${form.code} is live.`;

      setShowModal(false);
      setEditing(null);
      setDuplicating(null);
      setDatesCleared(false);
      setClaim('AUTOMATIC');
      setForm(BLANK_FORM);
      router.refresh();
      toast(saved);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyCodes = async (group: Group) => {
    try {
      await navigator.clipboard.writeText(group.codes.map(c => c.code).join('\n'));
      setCopied(group.key);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      alert('Your browser would not let us reach the clipboard. Select the codes and copy them by hand.');
    }
  };

  const handleTogglePause = async (group: Group) => {
    const next = !group.terms.paused;
    setPausingKey(group.key);
    // The row menu has closed by now; this is the sign the press landed (§9).
    const status = progress(
      `${next ? 'Pausing' : 'Resuming'} ${group.batchLabel ?? group.terms.code}`,
    );
    try {
      // Only the switch. The row menu has no form open, so it has no terms
      // to re-post — sending some would be inventing values it never
      // rendered, which is the same reason the events table PATCHes its
      // registration hold on its own.
      const res = await fetch(`/api/admin/promos/${group.terms.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paused: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save');
      router.refresh();
      // Pausing is a decision with consequences off this screen — a code on a
      // poster stops working — so it says what it did rather than leaving the
      // organizer to read a badge in the row they just clicked away from.
      status.done(
        next
          ? `${group.batchLabel ?? group.terms.code} paused. Runners can no longer use it.`
          : `${group.batchLabel ?? group.terms.code} is live again.`,
      );
    } catch (err: any) {
      status.clear();
      alert(err.message);
    } finally {
      setPausingKey(null);
    }
  };

  const handleDelete = async (group: Group) => {
    const name = group.batchLabel ?? group.terms.code;
    const many = group.codes.length > 1;

    // The redemption count is the fact that changes the decision, so it is
    // in the question rather than discovered afterwards. Deleting is safe
    // for those orders — Registration.promoCode and discountAmount are
    // snapshots taken at checkout — and saying so is what stops an
    // organizer assuming it will unwind a discount somebody already had.
    const used =
      group.used > 0
        ? ` It has been used ${usedPhrase(group)}; those registrations keep the discount they were given.`
        : '';

    const ok = await confirm({
      title: `Delete ${name}?`,
      message: many
        ? `All ${group.codes.length} vouchers in this batch will stop working, and any that have not been claimed cannot be recovered.${used}`
        : `Runners will no longer be able to use this ${group.terms.automatic ? 'promotion' : 'code'}.${used}`,
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;

    const status = progress(`Deleting ${name}`);
    try {
      const res = await fetch(`/api/admin/promos/${group.terms.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete');
      router.refresh();
      status.done(`${name} deleted.`);
    } catch (err: any) {
      status.clear();
      alert(err.message);
    }
  };
  /**
   * Who used this promotion.
   *
   * Fetched when the panel opens rather than shipped with the page: the table
   * shows every promotion an organizer has, and loading every order behind
   * every one of them to fill a modal nobody may open is a page that stops
   * loading the first time somebody generates two hundred vouchers.
   */
  const openRedemptions = async (group: Group) => {
    setRedemptionsOf(group);
    setRedemptions(null);
    setRedemptionsError('');
    setIsRedemptionsOpen(true);
    setIsLoadingRedemptions(true);
    try {
      const res = await fetch(`/api/admin/promos/${group.terms.id}/redemptions`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'The redemptions could not be loaded.');
      setRedemptions(data);
    } catch (err: any) {
      setRedemptionsError(err.message || 'Something went wrong while loading the redemptions.');
    } finally {
      setIsLoadingRedemptions(false);
    }
  };

  const closeRedemptions = () => {
    setIsRedemptionsOpen(false);
    setIsRedemptionsClosing(true);
    setTimeout(() => {
      setIsRedemptionsClosing(false);
      setRedemptionsOf(null);
      setRedemptions(null);
      setRedemptionsError('');
    }, 150);
  };

  /**
   * The table itself is the one the events, registrants and results screens
   * use — `components/ui/table` driven by TanStack — so a promotion is read
   * the same way an event or a registrant is: the same search box, the same
   * View menu, the same sort arrows and the same pager. The only thing this
   * table does that the others do not is open a batch, and that stays a row
   * rather than becoming a column.
   */
  const columns = useMemo<ColumnDef<Group>[]>(() => [
    {
      id: "select",
      header: ({ table }) => {
        const isChecked = table.getIsAllPageRowsSelected();
        return (
          <div className="flex items-center justify-center px-1 w-8">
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
          <div className="flex items-center justify-center px-1 w-8">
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
    },
    {
      id: "index",
      header: "No.",
      cell: ({ row, table }) => (
        <span className="text-secondary font-mono">
          {rowPosition(table.getSortedRowModel().flatRows, row)}
        </span>
      ),
      enableSorting: false,
      enableHiding: false,
    },
    {
      id: "code",
      header: "Code",
      // A batch sorts and searches under its label, because that is the name
      // the organizer gave the promotion; the vouchers inside it are reached
      // by opening the row.
      accessorFn: row => row.batchLabel ?? row.terms.code,
      cell: ({ row }) => {
        const group = row.original;
        const isBatch = group.codes.length > 1;
        const isOpen = expanded === group.key;

        return isBatch ? (
          <button
            type="button"
            onClick={() => setExpanded(isOpen ? null : group.key)}
            aria-expanded={isOpen}
            className="flex items-center gap-2 text-left"
          >
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`text-secondary transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
            <span>
              <span className="font-bold text-accent-blue-ink block">{group.batchLabel}</span>
              <span className="text-xs text-secondary">
                {group.codes.length} single-use vouchers
              </span>
            </span>
          </button>
        ) : (
          <span>
            <span className="font-bold text-accent-blue-ink block">{group.terms.code}</span>
            {/* Naming it here rather than in a column of its own: what an
                organizer needs at a glance is whether this is something they
                have to hand out. */}
            {group.terms.automatic && (
              <span className="text-xs text-secondary">
                Automatic &middot; no code to give out
              </span>
            )}
            {group.terms.combinable && (
              <span className="text-xs text-secondary block">Combines with other promotions</span>
            )}
          </span>
        );
      },
    },
    {
      id: "discount",
      header: "Discount",
      accessorFn: row => describePromo(row.terms),
      cell: ({ row }) => {
        const { gives, only } = discountSummary(row.original.terms);
        return (
          <span>
            <span className="block">{gives}</span>
            {only && <span className="text-xs text-secondary">{only}</span>}
          </span>
        );
      },
    },
    {
      id: "event",
      header: "Applies To",
      accessorFn: row => row.terms.event ? row.terms.event.title : 'All My Events',
      cell: ({ row }) => (
        <span className="text-secondary">
          {row.original.terms.event ? row.original.terms.event.title : 'All My Events'}
        </span>
      ),
    },
    {
      id: "conditions",
      header: "Conditions",
      cell: ({ row }) => (
        <span className="text-secondary text-xs">
          {promoConditions(row.original.terms).join(' · ') || '—'}
        </span>
      ),
      enableSorting: false,
    },
    {
      id: "used",
      header: "Used",
      accessorFn: row => row.used,
      cell: ({ row }) => <UsedCount group={row.original} />,
    },
    {
      // Beside Used rather than instead of it: "twelve times" and "₱4,500"
      // are different questions, and only the second one answers whether the
      // promotion was worth running.
      id: "given",
      header: "Given",
      accessorFn: row => row.given,
      cell: ({ row }) => <GivenAmount group={row.original} />,
    },
    {
      id: "status",
      header: "Status",
      // Five states, not two. The column used to call an expired promotion
      // and one that has not started yet "Active", which is the opposite of
      // what an organizer needs from a status column — and now that Pause is
      // one of the answers, the other four have to be honest beside it.
      // promoStatus is the same rule the checkout gates on.
      accessorFn: row => PROMO_STATUS_LABELS[promoStatus(groupTerms(row))],
      cell: ({ row }) => <PromoStatusBadge group={row.original} />,
    },
    {
      // The menu sits at the column's left edge, under its own header, rather
      // than pushed to the row's right edge — standing rule, and the same
      // thing the events and registrants tables do.
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="action-dropdown-container flex">
          <PromoActionsMenu
            label={row.original.batchLabel ?? row.original.terms.code}
            isPaused={row.original.terms.paused}
            isTogglingPause={pausingKey === row.original.key}
            onViewRedemptions={() => openRedemptions(row.original)}
            onEdit={() => openEdit(row.original)}
            onDuplicate={() => openDuplicate(row.original)}
            onTogglePause={() => handleTogglePause(row.original)}
            onDelete={() => handleDelete(row.original)}
          />
        </div>
      ),
      enableSorting: false,
    },
  ], [expanded, pausingKey]);

  const table = useReactTable({
    data: groups,
    columns,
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
    globalFilterFn: searchPromos,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: 10,
      },
    },
  });

  const errorFor = (field: string) =>
    fieldError?.field === field ? fieldError.message : undefined;

  const type = form.discountType;

  // The options of the race this promotion is scoped to. Empty for "All my
  // events", which is exactly why a price list cannot be organizer-wide:
  // there is no single set of categories to put a price on.
  const scopedCategories =
    events.find(event => event.id === form.eventId)?.categories ?? [];

  // Seats already sold at this promotion's price, per category, for the note
  // under each box while editing a live promotion. Empty while creating one.
  const claimed = useMemo(
    () =>
      new Map(
        (editing?.terms.categoryPrices ?? []).map(entry => [
          entry.categoryId,
          entry.usageCount ?? 0,
        ]),
      ),
    [editing],
  );

  /**
   * Changing the kind of promotion.
   *
   * A discounted category price is drawn onto the options a runner is choosing
   * between, so it has to be claimable by everyone looking at the page: the
   * claim is forced to Automatic here rather than left to be refused on save,
   * because a segmented control that silently produces a 400 is worse than one
   * that moves.
   */
  const chooseType = (next: DiscountType) => {
    // Switching between percentage and fixed clears the value: 20 means
    // twenty percent in one and twenty pesos in the other, and carrying it
    // across would turn one discount into a very different one unseen.
    const valueMeansSomethingElse =
      limitCountsRunners(next) && limitCountsRunners(type) && next !== type;
    set({
      discountType: next,
      ...(valueMeansSomethingElse ? { discountValue: '' } : {}),
    });
    // Not offered for the per-runner kinds yet, so the claim moves to the
    // first one that is, rather than leaving a disabled option selected.
    if (limitCountsRunners(next) && claim === 'AUTOMATIC') setClaim('CODE');
  };

  /**
   * Changing the race.
   *
   * The price boxes are keyed by category id, and the categories belong to the
   * event — so a list typed against one race would otherwise be posted against
   * another, where the route would find no matching categories and refuse a
   * form that looks filled in.
   */
  const chooseEvent = (next: string) => {
    set({ eventId: next, categoryPrices: {}, categoryIds: [] });
  };

  /**
   * One category toggled in or out of a per-runner discount. Emptying the
   * list is the same as choosing All categories, which is what it means.
   */
  const toggleCategory = (categoryId: string) => {
    const on = form.categoryIds.includes(categoryId);
    set({
      categoryIds: on
        ? form.categoryIds.filter(id => id !== categoryId)
        : [...form.categoryIds, categoryId],
    });
  };

  /** One option's promotion price, as the organizer types it. */
  const setCategoryPrice = (categoryId: string, value: string) => {
    set({ categoryPrices: { ...form.categoryPrices, [categoryId]: value } });
  };

  /** How many runners may take that option's promotion price. */
  const setCategoryLimit = (categoryId: string, value: string) => {
    set({ categoryLimits: { ...form.categoryLimits, [categoryId]: value } });
  };

  // A repricing promotion is capped per category rather than per order, so the
  // count boxes belong beside the prices — always, now that they are the only
  // count a promotion has. A cap and a date window are not alternatives here:
  // "50 runners at this price, until the 30th" is one perfectly ordinary
  // early bird. Not for vouchers: each one is spent once by its own limit of
  // 1, so a seat cap beside it would be a second limit that never matters.
  const perCategoryLimits = type === DISCOUNT_TYPES.CATEGORY_PRICE && claim !== 'VOUCHERS';

  // Percentage or fixed: a value per runner, optional categories, and a limit
  // counted in runners.
  const perRunner = limitCountsRunners(type);
  // A free entry is a per-runner kind with no number to type: always 100%.
  const hasValue = perRunner && type !== DISCOUNT_TYPES.FREE_ENTRY;

  return (
    <>
      <div className="flex flex-col gap-4 w-full text-primary">
        {/* Top Toolbar */}
        <div className="admin-toolbar" style={{ padding: '0 0 16px 0', borderBottom: 'none' }}>
          <div className="toolbar-actions" style={{ flex: 1 }}>
            <div className="search-wrapper">
              <Search className="search-icon" size={16} />
              <input
                value={globalFilter ?? ''}
                onChange={e => setGlobalFilter(e.target.value)}
                className="search-input"
                placeholder="Search promotions by code, batch or event..."
              />
              {globalFilter && (
                <button
                  onClick={() => setGlobalFilter('')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--ink-85)] bg-transparent border-none cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Which columns the table shows. Cards have no columns to hide,
                so below `lg` the chip goes and Sort (which the headers did)
                comes. */}
            <div ref={viewRef} className="relative view-dropdown-container dash-desktop-only">
              <button
                onClick={() => setIsViewOpen(!isViewOpen)}
                className="btn-filter"
              >
                <Columns size={16} /> View
              </button>
              {isViewOpen && (
                <div className="toolbar-popover absolute right-0 mt-2 bg-[var(--dash-popover)] border border-[var(--dash-border)] rounded-control p-2 min-w-[150px] z-50 shadow-2xl">
                  {table.getAllLeafColumns().filter(col => col.getCanHide()).map(column => (
                    <label key={column.id} className="flex items-center gap-2 px-2 py-1.5 hover:bg-[var(--ink-05)] cursor-pointer rounded-control text-sm text-primary">
                      <div className={`w-4 h-4 border border-[var(--dash-border)] rounded-chip flex items-center justify-center ${column.getIsVisible() ? 'bg-[var(--ink-10)]' : ''}`}>
                        <input
                          type="checkbox"
                          checked={column.getIsVisible()}
                          onChange={column.getToggleVisibilityHandler()}
                          className="opacity-0 absolute w-0 h-0"
                        />
                        {column.getIsVisible() && <div className="w-2 h-2 bg-[var(--ink)] rounded-chip" />}
                      </div>
                      <span className="capitalize">{COLUMN_LABELS[column.id] ?? column.id}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <MobileSortMenu table={table} labels={COLUMN_LABELS} />
          </div>

          <div className="toolbar-actions">
            <button onClick={openCreate} className="btn-light">
              <Plus size={16} /> New Promotion
            </button>
          </div>
        </div>

        {/* Table Area — from `lg` up; the cards below take its place under it. */}
        <div className="dash-desktop-only border border-[var(--dash-border)] rounded-panel overflow-hidden bg-transparent">
          <Table>
            <TableHeader className="bg-transparent">
              {table.getHeaderGroups().map(headerGroup => (
                <TableRow key={headerGroup.id} className="border-b border-[var(--dash-border)] hover:bg-transparent">
                  {headerGroup.headers.map(header => (
                    <TableHead
                      key={header.id}
                      onClick={header.column.getToggleSortingHandler()}
                      className={`py-4 px-4 text-secondary font-medium h-auto ${header.column.getCanSort() ? 'cursor-pointer select-none' : ''} ${header.column.id === 'code' ? 'pl-8' : ''}`}
                    >
                      <div className="flex items-center gap-2">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {{
                          asc: <ChevronUp className="w-3.5 h-3.5" />,
                          desc: <ChevronDown className="w-3.5 h-3.5" />,
                        }[header.column.getIsSorted() as string] ?? null}
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length > 0 ? (
                table.getRowModel().rows.map(row => {
                  const group = row.original;
                  const isBatch = group.codes.length > 1;
                  const isOpen = expanded === group.key;

                  return (
                    <React.Fragment key={row.id}>
                      <TableRow className="border-b border-[var(--dash-hairline)] hover:bg-[var(--ink-05)] transition-colors">
                        {row.getVisibleCells().map(cell => (
                          <TableCell
                            key={cell.id}
                            className={`py-4 px-4 text-primary ${cell.column.id === 'code' ? 'pl-8' : ''}`}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>

                      {/* The batch, opened. A row of its own rather than a
                          modal: the organizer opened it to copy the codes out,
                          and a panel covering the table is in the way of
                          checking them against the rest of the list. */}
                      {isBatch && isOpen && (
                        <TableRow className="border-b border-[var(--dash-hairline)] hover:bg-transparent">
                          <TableCell colSpan={row.getVisibleCells().length} className="bg-[var(--dash-surface)] px-8 py-4">
                            <VoucherCodes
                              group={group}
                              copied={copied === group.key}
                              onCopy={() => copyCodes(group)}
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-16 text-center text-[var(--text-muted)]">
                    {groups.length === 0
                      ? 'No promotions yet. A code you create here is redeemed by runners in the registration wizard, and an automatic promotion applies on its own.'
                      : 'No promotion matches that search.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* The same rows as the table above — search, sort, selection and the
            page all come from the one table instance (AdminCardList). A batch
            opens inside its card rather than as a second row: "Show N codes"
            reads `expanded`, the same state the table's row reads, so a batch
            opened on a phone is still open when the screen widens. */}
        <div className="dash-mobile-only">
          <AdminCardList
            items={table.getRowModel().rows}
            getKey={row => row.id}
            label="Promotions"
            className="is-flush"
            selection={{
              isSelected: row => row.getIsSelected(),
              toggle: row => row.toggleSelected(),
              label: row => `Select ${row.original.batchLabel ?? row.original.terms.code}`,
            }}
            leading={row => (
              <span className="font-mono">{rowPosition(table.getSortedRowModel().flatRows, row)}</span>
            )}
            title={row => (
              <span className="font-bold text-accent-blue-ink">
                {row.original.batchLabel ?? row.original.terms.code}
              </span>
            )}
            subtitle={row =>
              [
                row.original.codes.length > 1
                  ? `${row.original.codes.length} single-use vouchers`
                  : row.original.terms.automatic
                    ? 'Automatic · no code to give out'
                    : null,
                row.original.terms.combinable ? 'Combines with other promotions' : null,
              ]
                .filter(Boolean)
                .join(' · ') || null
            }
            badges={row => (
              <div>
                <PromoStatusBadge group={row.original} />
              </div>
            )}
            fields={row => [
              { label: 'Discount', value: discountLine(row.original.terms) },
              {
                label: 'Applies To',
                value: row.original.terms.event ? row.original.terms.event.title : 'All My Events',
              },
              {
                label: 'Conditions',
                value: promoConditions(row.original.terms).join(' · ') || '—',
                full: true,
              },
              { label: 'Used', value: <UsedCount group={row.original} /> },
              { label: 'Given', value: <GivenAmount group={row.original} /> },
            ]}
            expanded={row => {
              const group = row.original;
              if (group.codes.length <= 1) return null;
              const isOpen = expanded === group.key;
              return (
                // transitions.dev's accordion (21). The codes stay mounted so
                // the height can animate; `inert` keeps a closed list out of
                // the tab order and away from a screen reader. No `id` or
                // aria-controls: the table renders beside these cards, and
                // an id would exist twice.
                <div className="t-acc" data-open={isOpen ? 'true' : 'false'}>
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : group.key)}
                    aria-expanded={isOpen}
                    className="t-acc-head btn-filter w-full justify-between min-h-11"
                  >
                    <span>{isOpen ? 'Hide Codes' : `Show ${group.codes.length} Codes`}</span>
                    <span className="t-acc-chevron" aria-hidden="true">
                      <svg
                        viewBox="0 0 16 16"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 6.5L8 10.5L12 6.5" />
                      </svg>
                    </span>
                  </button>
                  <div className="t-acc-panel" inert={!isOpen}>
                    <div className="t-acc-panel-inner">
                      <div className="pt-3">
                        <VoucherCodes
                          group={group}
                          copied={copied === group.key}
                          onCopy={() => copyCodes(group)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            }}
            // The shortcut is the item this menu is opened for most — who used
            // the promotion — and it stays in the menu too, so the menu
            // matches the table's (PROJECT_GUIDE §9, a card's footer).
            actions={row => (
              <>
                <button
                  type="button"
                  onClick={() => openRedemptions(row.original)}
                  className="btn-filter"
                  aria-label={`Redemptions for ${row.original.batchLabel ?? row.original.terms.code}`}
                >
                  <Receipt size={16} aria-hidden="true" />
                  Redemptions
                </button>
                <div className="action-dropdown-container flex ml-auto">
                  <PromoActionsMenu
                    label={row.original.batchLabel ?? row.original.terms.code}
                    isPaused={row.original.terms.paused}
                    isTogglingPause={pausingKey === row.original.key}
                    onViewRedemptions={() => openRedemptions(row.original)}
                    onEdit={() => openEdit(row.original)}
                    onDuplicate={() => openDuplicate(row.original)}
                    onTogglePause={() => handleTogglePause(row.original)}
                    onDelete={() => handleDelete(row.original)}
                  />
                </div>
              </>
            )}
            empty={
              <div className="border border-[var(--dash-border)] rounded-panel py-16 px-4 text-center text-[var(--text-muted)]">
                {groups.length === 0
                  ? 'No promotions yet. A code you create here is redeemed by runners in the registration wizard, and an automatic promotion applies on its own.'
                  : 'No promotion matches that search.'}
              </div>
            }
          />
        </div>

        <AdminTablePager table={table} />
      </div>


      {/*
        Redemptions.

        A purpose-built panel rather than AlertModal, for the same reason the
        registrants screen's manual-email modal is one: AlertModal asks a
        question and takes an answer, and this is a list. It borrows that
        modal's frame exactly — the t-modal open/closing pair, the header, the
        scrolling body and the quiet footer — because the project's rule is
        that a new control copies an existing one.

        Every row is a link into that event's registrants screen with the order
        reference already in the search box, so "who is this?" is one click
        rather than a hunt through a table of a thousand runners.
      */}
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--dash-scrim)] transition-opacity duration-200 ${
          isRedemptionsOpen && !isRedemptionsClosing
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="promo-redemptions-title"
          className={`t-modal admin-modal-panel w-full max-w-2xl bg-[var(--dash-panel-solid)] border border-[var(--dash-border)] rounded-panel shadow-2xl flex flex-col max-h-[90vh] ${isRedemptionsOpen ? 'is-open' : ''} ${isRedemptionsClosing ? 'is-closing' : ''}`}
        >
          <div className="p-6 max-sm:px-4 max-sm:py-3 border-b border-[var(--dash-border)] flex justify-between items-start gap-4 shrink-0">
            <div className="min-w-0">
              <h3 id="promo-redemptions-title" className="text-xl font-semibold text-primary m-0">Redemptions</h3>
              {redemptionsOf && (
                <p className="text-sm text-secondary mt-1 m-0 [overflow-wrap:anywhere]">
                  {`${redemptionsOf.batchLabel ?? redemptionsOf.terms.code} · ${redemptionsOf.used} redeemed · ₱${formatPesos(redemptionsOf.given)} given away${
                    redemptionsOf.feeWaived > 0
                      ? ` · ₱${formatPesos(redemptionsOf.feeWaived)} admin fee waived`
                      : ''
                  }`}
                </p>
              )}
            </div>
            {/* A 44px target around the same icon; the negative margin keeps
                the header's height and the icon's place. */}
            <button
              onClick={closeRedemptions}
              className="w-11 h-11 -m-3 shrink-0 flex items-center justify-center rounded-control text-secondary hover:text-primary transition-colors bg-transparent border-none cursor-pointer"
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>

          {/* The placeholder is the shape of the answer rather than a sentence
              about waiting, and it cross-fades into the orders in place, so
              the panel does not jump from one height to another as they land.
              Every branch below drops its !isLoadingRedemptions guard because
              the swap already hides the content layer while the fetch runs. */}
          <div className="admin-modal-body p-6 max-sm:p-4 overflow-y-auto flex-1">
            <SkeletonSwap
              loading={isLoadingRedemptions}
              skeleton={<RedemptionsPlaceholder />}
            >
              <div className="space-y-3">
                {redemptionsError && (
                  <p className="text-sm text-[var(--status-danger)] m-0">{redemptionsError}</p>
                )}

                {/* An empty state that says so, rather than a hidden panel: "nobody
                    has used this yet" is an answer, and the organizer asked. */}
                {redemptions && redemptions.redemptions.length === 0 && (
                  <p className="text-sm text-secondary m-0">
                    {`Nobody has used this ${
                      redemptions.automatic ? 'promotion' : 'code'
                    } yet, so it has given away ₱0.00.`}
                  </p>
                )}

                {redemptions?.redemptions.map(order => (
                  <Link
                    key={order.id}
                    href={`/admin/events/${order.eventId}/registrants?search=${encodeURIComponent(order.orderRef)}`}
                    className="flex items-start justify-between gap-4 rounded-panel border border-[var(--dash-border)] bg-[var(--dash-surface)] p-4 no-underline transition-colors hover:border-[var(--ink-20)] hover:bg-[var(--ink-05)]"
                  >
                    <span className="flex flex-col gap-1 min-w-0">
                      <span className="font-mono text-sm font-bold text-primary flex items-center gap-2 [overflow-wrap:anywhere]">
                        {order.orderRef}
                        <ExternalLink size={13} className="text-secondary shrink-0" aria-hidden="true" />
                      </span>
                      {/* One line on a desktop; on a phone the event, the
                          runner count and the date wrap rather than being cut
                          off, since this line is the only place they appear. */}
                      <span className="text-xs text-secondary truncate max-sm:whitespace-normal">
                        {`${order.eventTitle} · ${order.runners} ${
                          order.runners === 1 ? 'runner' : 'runners'
                        } · ${formatInstantDay(order.createdAt)}`}
                      </span>
                      {/* Inside a batch this is the only thing telling one
                          redemption from another — which voucher went where. */}
                      {redemptions.isBatch && order.code && (
                        <span className="font-mono text-xs text-accent-blue-ink">{order.code}</span>
                      )}
                    </span>
                    <span className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-sm font-bold text-primary">
                        {`−₱${formatPesos(order.discountAmount)}`}
                      </span>
                      {order.feeWaived > 0 && (
                        <span className="text-xs text-secondary">
                          {`+ ₱${formatPesos(order.feeWaived)} admin fee`}
                        </span>
                      )}
                      <span
                        className={`status-badge ${order.status === 'PAID' ? 'success' : 'pending'}`}
                      >
                        {order.status === 'PAID' ? 'Paid' : 'Pending'}
                      </span>
                    </span>
                  </Link>
                ))}

                {redemptions?.truncated && (
                  <p className="text-xs text-[var(--text-muted)] m-0">
                    {`Showing the ${redemptions.limit} most recent orders. There are more.`}
                  </p>
                )}

                {redemptions && redemptions.redemptions.length > 0 && (
                  <p className="text-xs text-[var(--text-muted)] m-0">
                    A code is spent when the order is placed, so an order still waiting on payment
                    appears here and counts as a redemption &mdash; but nothing it was given is
                    counted as money until it is paid.
                  </p>
                )}
              </div>
            </SkeletonSwap>
          </div>

          <div className="admin-modal-footer p-6 max-sm:p-4 border-t border-[var(--dash-border)] flex justify-end bg-[var(--dash-sunken)] shrink-0">
            <button
              type="button"
              onClick={closeRedemptions}
              className="px-4 py-2 text-sm font-medium text-[var(--ink-85)] hover:text-primary transition-colors bg-transparent border-none cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-[var(--dash-scrim)] z-50 flex items-center justify-center p-4 max-sm:p-3">
          {/* On the dashboard's modal frame (.admin-modal-panel): the panel
              never grows past the viewport, the form scrolls inside it, and
              the submit waits in the footer. It used to be a page-long panel
              the overlay scrolled, which put Save a long thumb away on a
              phone once a race's price list was open. */}
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="promo-form-title"
            className="admin-modal-panel bg-[var(--dash-panel-solid)] border border-[var(--dash-border)] rounded-panel w-full max-w-2xl overflow-clip"
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-2 max-sm:px-4 max-sm:pt-3 shrink-0">
              <h2 id="promo-form-title" className="text-xl font-bold m-0 flex items-center gap-2 min-w-0">
                <Tag size={20} className="text-accent-orange-ink shrink-0" />
                {editing ? 'Edit Promotion' : duplicating ? 'Duplicate Promotion' : 'Create Discount'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-11 h-11 -m-3 shrink-0 flex items-center justify-center rounded-control text-secondary hover:text-primary"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <SmoothModalBody className="px-6 pt-2 pb-6 max-sm:px-4">

            {/* What an edit cannot change, said once at the top rather than
                as a surprise on a greyed-out field further down. */}
            {editing && (
              <p className="mb-6 text-sm text-secondary">
                {editing.batchLabel
                  ? `Editing all ${editing.codes.length} vouchers in this batch. The codes themselves stay as they are, and each stays single-use.`
                  : editing.used > 0
                    ? `Used ${usedPhrase(editing)} already. Those registrations keep the discount they were given — a change here only affects new ones.`
                    : 'Not used yet, so a change here affects every registration from now on.'}
              </p>
            )}

            {/* Where these values came from, said once at the top — the form
                below is the ordinary create form, and an organizer who is not
                told would reasonably read a filled-in modal as an edit and
                expect the original to change. */}
            {!editing && duplicating && (
              <p className="mb-6 text-sm text-secondary">
                {`Copied from ${duplicating}. Give this one its own ${
                  claim === 'VOUCHERS' ? 'batch name' : claim === 'AUTOMATIC' ? 'name' : 'code'
                } — everything else came across and can be changed before you save.`}
                {datesCleared && ' Its dates are blank because the promotion you copied has already ended.'}
              </p>
            )}

            <form id="promo-form" onSubmit={handleSubmit} className="flex flex-col gap-5 @container">
              {/* The kind and the race side by side where the modal is wide
                  enough (stacked on a phone), then what a per-runner kind is
                  worth under them. `min-w-0` lets a long event title truncate
                  inside its column instead of widening it. */}
              <div className="grid gap-5 @min-[30rem]:grid-cols-2 [&>*]:min-w-0">
                <AdminSelect
                  label="Discount Type"
                  listboxLabel="Kind of discount"
                  value={type}
                  onChange={next => chooseType(next as DiscountType)}
                  error={errorFor('discountType')}
                  options={[
                    {
                      value: DISCOUNT_TYPES.CATEGORY_PRICE,
                      label: DISCOUNT_TYPE_LABELS.CATEGORY_PRICE,
                      hint: 'A lower price on the distances you choose',
                    },
                    {
                      value: DISCOUNT_TYPES.BUY_X_GET_Y,
                      label: DISCOUNT_TYPE_LABELS.BUY_X_GET_Y,
                      hint: 'Register 5, the 6th is free',
                    },
                    {
                      value: DISCOUNT_TYPES.PERCENTAGE,
                      label: DISCOUNT_TYPE_LABELS.PERCENTAGE,
                      hint: "20% off each runner's entry",
                    },
                    {
                      value: DISCOUNT_TYPES.FIXED,
                      label: DISCOUNT_TYPE_LABELS.FIXED,
                      hint: "₱200 off each runner's entry",
                    },
                    // Offered only to `promo:waive-fee`: the admin fee it
                    // waives is Run As One's, and the routes refuse it to
                    // anyone else with the same sentence.
                    ...(canGiveFreeEntry
                      ? [
                          {
                            value: DISCOUNT_TYPES.FREE_ENTRY,
                            label: DISCOUNT_TYPE_LABELS.FREE_ENTRY,
                            hint: 'One runner pays nothing, admin fee included',
                          },
                        ]
                      : []),
                  ]}
                />
                <AdminSelect
                  label="Event"
                  listboxLabel="Event this promotion applies to"
                  value={form.eventId}
                  onChange={chooseEvent}
                  error={errorFor('eventId')}
                  options={[
                    { value: ALL_EVENTS, label: 'All My Events', hint: 'Every event you run, now and later' },
                    ...events.map(event => ({
                      value: event.id,
                      label: event.title,
                      hint: event.date,
                    })),
                  ]}
                />
              </div>

              {/* What a per-runner discount is worth. The unit sits inside the
                  box, so "20" can only be read one way; the value is cleared
                  when the kind switches for the same reason. */}
              {hasValue && (
                <div className="form-group">
                  <label className="form-label" htmlFor="promo-value">
                    {type === DISCOUNT_TYPES.PERCENTAGE ? 'Percentage Off' : 'Amount Off'}
                  </label>
                  {/* As wide as the Discount type box above it: half the form less
                      half the grid's gap-5, from the width the two columns
                      appear at; the whole row when they are stacked. */}
                  <span className="relative block w-full @min-[30rem]:w-[calc(50%-0.625rem)]">
                    {type === DISCOUNT_TYPES.FIXED && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-secondary"
                        style={{ left: 'var(--space-md)' }}
                      >
                        &#8369;
                      </span>
                    )}
                    <input
                      id="promo-value"
                      type="number"
                      min={type === DISCOUNT_TYPES.PERCENTAGE ? 1 : 0.01}
                      max={type === DISCOUNT_TYPES.PERCENTAGE ? 100 : undefined}
                      step={type === DISCOUNT_TYPES.PERCENTAGE ? 1 : 0.01}
                      inputMode={type === DISCOUNT_TYPES.PERCENTAGE ? 'numeric' : 'decimal'}
                      className="form-input w-full"
                      // Inline because `.form-input` sets its own padding and
                      // outranks a utility class; room for the ₱ or the %.
                      style={
                        type === DISCOUNT_TYPES.FIXED
                          ? { paddingLeft: 'calc(var(--space-md) + 1.1em)' }
                          : { paddingRight: 'calc(var(--space-md) + 1.1em)' }
                      }
                      placeholder={type === DISCOUNT_TYPES.PERCENTAGE ? '20' : '200'}
                      aria-invalid={errorFor('discountValue') ? true : undefined}
                      aria-describedby="promo-value-hint"
                      value={form.discountValue}
                      onChange={e => set({ discountValue: e.target.value })}
                    />
                    {type === DISCOUNT_TYPES.PERCENTAGE && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-secondary"
                        style={{ right: 'var(--space-md)' }}
                      >
                        %
                      </span>
                    )}
                  </span>
                  <FieldError id="promo-value-error" message={errorFor('discountValue')} />
                  <p id="promo-value-hint" className="text-xs text-secondary">
                    {type === DISCOUNT_TYPES.PERCENTAGE
                      ? "Off each discounted runner's entry: their category price plus any shirt upcharge. Fees are never discounted."
                      : "Off each discounted runner's entry, never below ₱0 for that runner. Fees are never discounted."}
                  </p>
                </div>
              )}

              {/* Which runners a per-runner discount is for. Only once a race
                  is chosen, because categories belong to one race.

                  A row of toggles in the claim picker's own frame and states
                  rather than a native multi-select, which is a browser control
                  and a poor one on a phone. Each carries a check mark as well
                  as its fill, so being on is never told by colour alone. */}
              {perRunner && form.eventId && scopedCategories.length > 0 && (
                <div className="form-group">
                  <span className="form-label" id="promo-scope-label">Applies To</span>
                  <div
                    role="group"
                    aria-labelledby="promo-scope-label"
                    className="flex flex-wrap gap-1 rounded-panel border border-[var(--dash-border)] bg-[var(--dash-surface)] p-1"
                  >
                    {[
                      { id: null as string | null, label: 'All Categories', distance: '' },
                      ...scopedCategories.map(category => ({
                        id: category.id as string | null,
                        label: category.name,
                        distance: category.distance,
                      })),
                    ].map(option => {
                      const on =
                        option.id === null
                          ? form.categoryIds.length === 0
                          : form.categoryIds.includes(option.id);
                      return (
                        <button
                          key={option.id ?? 'all'}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            option.id === null ? set({ categoryIds: [] }) : toggleCategory(option.id)
                          }
                          className={`flex min-h-11 items-center gap-1.5 rounded-chip px-3 py-2 text-sm font-bold transition-colors max-sm:flex-1 max-sm:justify-center ${
                            on ? 'bg-[var(--ink-10)] text-primary' : 'text-secondary hover:text-primary'
                          }`}
                        >
                          {on && <Check size={14} aria-hidden="true" className="shrink-0" />}
                          <span>{option.label}</span>
                          {option.distance && (
                            <span className="rounded-chip bg-[var(--ink-10)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-secondary">
                              {option.distance}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <FieldError id="promo-scope-error" message={errorFor('categoryIds')} />
                  <p className="text-xs text-secondary">Runners in other categories pay full price.</p>
                </div>
              )}
              {perRunner && !form.eventId && (
                <p className="-mt-3 m-0 text-xs text-secondary">
                  For every category of every event. Pick one event to limit it to some of its
                  categories.
                </p>
              )}

              {/* The price list.

                  A row per option: its own price on the left and the box for
                  the promotion's price on the right, so the pair reads the way
                  a runner will meet it on the event page — struck through, then
                  lower. Blank is a real answer and the commonest one, since an
                  early bird on the 10K should not oblige anyone to invent a
                  number for the 5K.

                  Every box carries its own inline error, keyed by category the
                  same way the route refuses it, because "that price is not
                  lower" is a fact about one option and a message at the top of
                  five identical inputs names none of them. */}
              {type === DISCOUNT_TYPES.CATEGORY_PRICE && (
                <div className="form-group">
                  <span className="form-label">Promotion Prices</span>

                  {!form.eventId ? (
                    /* Not an error — nothing has been submitted — but the panel
                       cannot be drawn without a race, and naming the control
                       that unblocks it beats an empty box. */
                    <p className="m-0 text-xs text-secondary">
                      Pick the event above first. Prices belong to its categories, so this kind of
                      promotion is always for one race.
                    </p>
                  ) : scopedCategories.length === 0 ? (
                    <p className="m-0 text-xs text-secondary">
                      That event has no categories yet. Add them on the event first, then come back
                      and price them.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {scopedCategories.map(category => {
                        const field = categoryPriceField(category.id);
                        const seatField = categorySeatsField(category.id);
                        const typed = form.categoryPrices[category.id] ?? '';
                        return (
                          <div
                            key={category.id}
                            className="rounded-panel border border-[var(--dash-border)] bg-[var(--dash-surface)] p-3"
                          >
                            {/* One stacked block per category below `sm`: the
                                name on its own line, then the list price, then
                                the two boxes side by side, each with a visible
                                caption, since a phone cannot show the row the
                                way the table-wide desktop line reads. */}
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 max-sm:grid max-sm:grid-cols-2">
                              <span className="min-w-[6rem] flex-1 flex flex-wrap items-center gap-x-2 gap-y-1 max-sm:col-span-2 max-sm:min-w-0">
                                <span className="text-sm font-bold uppercase tracking-wide text-primary">
                                  {category.name}
                                </span>
                                {category.distance && (
                                  <span className="shrink-0 rounded-chip bg-[var(--ink-10)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-secondary">
                                    {category.distance}
                                  </span>
                                )}
                              </span>
                              {/* The number being discounted from, shown rather
                                  than remembered: an organizer typing 900 has to
                                  see it is coming off 1,200 without leaving the
                                  modal. It strikes itself through once there is
                                  a price to replace it, which is the same thing
                                  the event page will do. */}
                              <span className="shrink-0 text-sm tabular-nums text-secondary max-sm:col-span-2">
                                <span className="dash-phone-only">List Price </span>
                                <span className={typed.trim() ? 'line-through' : ''}>
                                  &#8369;{formatPesos(category.price)}
                                </span>
                              </span>
                              {/* `contents` on a desktop, so the box stays a
                                  flex item of the row; a captioned column on a
                                  phone. The caption is for the eye — the label
                                  is still what a screen reader hears. */}
                              <span className="contents max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:min-w-0">
                                <span className="dash-phone-only text-xs text-secondary" aria-hidden="true">
                                  Promotion Price
                                </span>
                                <label className="sr-only" htmlFor={`promo-price-${category.id}`}>
                                  {`Promotion price for ${category.name}`}
                                </label>
                                <input
                                  id={`promo-price-${category.id}`}
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  inputMode="decimal"
                                  className="form-input w-32 shrink-0 max-sm:w-full"
                                  placeholder="Keep price"
                                  aria-invalid={errorFor(field) ? true : undefined}
                                  value={typed}
                                  onChange={e => setCategoryPrice(category.id, e.target.value)}
                                />
                              </span>
                              {/* How many runners may take it. Beside the
                                  price rather than in a section of its own,
                                  because "₱900, fifty of them" is one decision
                                  about one distance and splitting it across
                                  the form would make an organizer set it
                                  twice. Only shown while the promotion is
                                  limited by uses; a date window has nothing to
                                  count. */}
                              {perCategoryLimits && (
                                <>
                                  <span className="contents max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:min-w-0">
                                    <span className="dash-phone-only text-xs text-secondary" aria-hidden="true">
                                      Runners at It
                                    </span>
                                    <label
                                      className="sr-only"
                                      htmlFor={`promo-seats-${category.id}`}
                                    >
                                      {`How many runners get the ${category.name} promotion price`}
                                    </label>
                                    <input
                                      id={`promo-seats-${category.id}`}
                                      type="number"
                                      min="1"
                                      step="1"
                                      inputMode="numeric"
                                      className="form-input w-28 shrink-0 max-sm:w-full"
                                      placeholder="No limit"
                                      aria-invalid={errorFor(seatField) ? true : undefined}
                                      value={form.categoryLimits[category.id] ?? ''}
                                      onChange={e => setCategoryLimit(category.id, e.target.value)}
                                    />
                                  </span>
                                </>
                              )}
                            </div>
                            {/* The seats already taken, so an organizer
                                editing a live promotion can see what raising
                                or lowering the cap would mean. Silent until
                                somebody has actually claimed one. */}
                            {perCategoryLimits && (claimed.get(category.id) ?? 0) > 0 && (
                              <p className="m-0 mt-1 text-xs text-secondary">
                                {`${claimed.get(category.id)} runner${
                                  claimed.get(category.id) === 1 ? ' has' : 's have'
                                } already taken this price.`}
                              </p>
                            )}
                            <FieldError id={`${field}-error`} message={errorFor(field)} />
                            <FieldError id={`${seatField}-error`} message={errorFor(seatField)} />
                          </div>
                        );
                      })}
                      <p className="text-xs text-secondary">
                        Leave a category blank to keep its own price.
                        {claim === 'AUTOMATIC'
                          ? ' Runners see the old price struck through and the new one beside it, both on the event page and while they register.'
                          : ' Runners who enter the code pay the new price for that category.'}
                        {perCategoryLimits
                          ? ' The second box is how many runners may take that price — leave it blank for no limit. It counts runners, not orders, so a group of three takes three.'
                          : ''}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {type === DISCOUNT_TYPES.BUY_X_GET_Y && (
                <>
                  {/* Paired boxes stack below `sm`, as the date window does. */}
                  <div className="flex max-sm:flex-col gap-4">
                    <div className="form-group flex-1">
                      <label className="form-label" htmlFor="promo-buy">Register</label>
                      <input
                        id="promo-buy"
                        type="number"
                        min="1"
                        className="form-input"
                        placeholder="5"
                        aria-invalid={errorFor('buyQuantity') ? true : undefined}
                        value={form.buyQuantity}
                        onChange={e => set({ buyQuantity: e.target.value })}
                      />
                      <FieldError id="promo-buy-error" message={errorFor('buyQuantity')} />
                    </div>
                    <div className="form-group flex-1">
                      <label className="form-label" htmlFor="promo-get">Get Free</label>
                      <input
                        id="promo-get"
                        type="number"
                        min="1"
                        className="form-input"
                        placeholder="1"
                        aria-invalid={errorFor('getQuantity') ? true : undefined}
                        value={form.getQuantity}
                        onChange={e => set({ getQuantity: e.target.value })}
                      />
                      <FieldError id="promo-get-error" message={errorFor('getQuantity')} />
                    </div>
                  </div>
                  <p className="text-xs text-secondary -mt-2">
                    One whole group per registration, and the cheapest entries are the free
                    ones. Register 5 and get 1 means a group of six pays for five — the
                    seventh runner registers separately, and twelve on one order is still
                    one free.
                  </p>
                </>
              )}

              {/* How the runner claims it. An automatic promotion is the one
                  nobody has to be told about: it applies on its own to any
                  order that meets the conditions below.

                  Hidden while editing: turning a code into a codeless
                  promotion would take it away from everyone already holding
                  the code, and the reverse would leave a promotion nobody
                  was ever told about. Creating the other one is the honest
                  way, and the route refuses the change too. */}
              <div className="form-group @container" hidden={Boolean(editing)}>
                <span className="form-label">How Runners Get It</span>
                {/* One line per label, never two: each option is as wide as
                    its words (`flex-auto`, `nowrap`). Where the modal itself
                    is too narrow for all three on one row — measured on the
                    field, not the screen, since a desktop modal is narrow
                    too — it becomes a column of 44px rows. */}
                <div className="flex @max-[25rem]:flex-col rounded-panel border border-[var(--dash-border)] bg-[var(--dash-surface)] p-1">
                  {CLAIMS.map(option => {
                    // A discounted category price takes all three (owner,
                    // 2026-12-01). The per-runner kinds take a code or
                    // vouchers, never automatic (not offered yet — the early
                    // bird it would be for is the category price). Disabled
                    // rather than hidden: a control that loses buttons when a
                    // select changes reads as a bug, and a disabled one with
                    // a reason under it reads as a rule.
                    const unavailable = perRunner && option.value === 'AUTOMATIC';
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={unavailable}
                        onClick={() => { setClaim(option.value); setFieldError(null); }}
                        aria-pressed={claim === option.value}
                        className={`flex-auto whitespace-nowrap rounded-chip px-3 py-2 @max-[25rem]:min-h-11 text-sm font-bold transition-colors ${
                          claim === option.value
                            ? 'bg-[var(--ink-10)] text-primary'
                            : unavailable
                              ? 'text-secondary/40 cursor-not-allowed'
                              : 'text-secondary hover:text-primary'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                <FieldError id="promo-claim-error" message={errorFor('automatic')} />
                <p className="text-xs text-secondary">
                  {CLAIMS.find(option => option.value === claim)?.hint}
                  {type === DISCOUNT_TYPES.CATEGORY_PRICE &&
                    (claim === 'AUTOMATIC'
                      ? ' The promotion price is shown on the event page beside the option it reprices.'
                      : claim === 'VOUCHERS'
                        ? ' Each voucher gives the promotion price to one runner. It is not shown on the event page — only a runner who types a voucher gets it.'
                        : ' It is not shown on the event page — only runners who type the code get the promotion price.')}
                  {perRunner &&
                    (type === DISCOUNT_TYPES.FREE_ENTRY
                      ? ' A free entry is never automatic: only a runner given the code gets it, one runner per order.'
                      : ' Automatic is not offered for a percentage or a fixed amount. For an early bird, use a discounted category price.')}
                </p>
              </div>

              {/* Combining. Off by default, and it takes two: a price
                  promotion and a group deal both marked combinable — the
                  only pairing lib/promo-winner.ts gives. Said in the hint,
                  because switching one on alone and seeing nothing change
                  would read as a broken control. The admin form's own
                  switch, like the event form's settings. Not drawn for a free
                  entry, which never combines (the route forces it off). */}
              <div className="form-group" hidden={type === DISCOUNT_TYPES.FREE_ENTRY}>
                <AdminSwitch
                  on={form.combinable}
                  label="Combine with Other Promotions"
                  hint={
                    type === DISCOUNT_TYPES.BUY_X_GET_Y
                      ? 'Applies on top of a discounted price, percentage or fixed amount that is also set to combine. The free runners are taken at their discounted price.'
                      : 'A group deal (Buy X Get Y) that is also set to combine applies on top of this, taking its free runners at this price. Two price discounts never combine.'
                  }
                  onToggle={() => set({ combinable: !form.combinable })}
                />
              </div>

              {/* How many runners a shared per-runner code can reach. Counted
                  in runners, like the seat caps on a category price, so a
                  group of five uses five. */}
              {perRunner && claim === 'CODE' && (
                <div className="form-group">
                  <label className="form-label" htmlFor="promo-limit">Runner Limit (Optional)</label>
                  <input
                    id="promo-limit"
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    className="form-input w-48 max-sm:w-full"
                    placeholder="No limit"
                    aria-invalid={errorFor('usageLimit') ? true : undefined}
                    aria-describedby="promo-limit-hint"
                    value={form.usageLimit}
                    onChange={e => set({ usageLimit: e.target.value })}
                  />
                  <FieldError id="promo-limit-error" message={errorFor('usageLimit')} />
                  <p id="promo-limit-hint" className="text-xs text-secondary">
                    {type === DISCOUNT_TYPES.FREE_ENTRY
                      ? 'How many free entries this code gives in total, one runner per order. Leave blank for no limit.'
                      : 'How many runners can get this discount in total. A group of 5 uses 5. Leave blank for no limit.'}
                    {editing && editing.used > 0
                      ? ` ${editing.used} runner${editing.used === 1 ? ' has' : 's have'} already got it, so the limit cannot go below that.`
                      : ''}
                  </p>
                </div>
              )}
              {perRunner && claim === 'VOUCHERS' && (
                <p className="-mt-3 m-0 text-xs text-secondary">
                  {type === DISCOUNT_TYPES.FREE_ENTRY
                    ? 'Each voucher is one free entry, admin fee included, for a runner registering on their own.'
                    : 'Each voucher covers one runner on one order: the runner with the most expensive entry among those it applies to.'}
                </p>
              )}

              {claim === 'AUTOMATIC' ? (
                <div className="form-group">
                  <label className="form-label" htmlFor="promo-name">Promotion Name</label>
                  <input
                    id="promo-name"
                    type="text"
                    maxLength={MAX_PROMO_CODE_LENGTH}
                    className="form-input"
                    placeholder="EARLY BIRD"
                    aria-invalid={errorFor('code') ? true : undefined}
                    value={form.code}
                    onChange={e => set({ code: normalizePromoCode(e.target.value) })}
                  />
                  <FieldError id="promo-name-error" message={errorFor('code')} />
                  <p className="text-xs text-secondary">
                    Nobody types this — it is what the runner sees on the event page and
                    on their receipt, so name it the way you would say it out loud.
                  </p>
                </div>
              ) : claim === 'VOUCHERS' ? (
                <>
                  <div className="form-group">
                    <label className="form-label" htmlFor="promo-batch">Batch Name</label>
                    <input
                      id="promo-batch"
                      type="text"
                      className="form-input"
                      placeholder="Summer VIP invites"
                      aria-invalid={errorFor('batchLabel') ? true : undefined}
                      value={form.batchLabel}
                      onChange={e => set({ batchLabel: e.target.value })}
                      // The label is what groups these rows into one
                      // promotion, so renaming it would split the batch in
                      // two rather than rename it.
                      disabled={Boolean(editing)}
                    />
                    <FieldError id="promo-batch-error" message={errorFor('batchLabel')} />
                  </div>
                  <div className="flex max-sm:flex-col gap-4" hidden={Boolean(editing)}>
                    <div className="form-group flex-1">
                      <label className="form-label" htmlFor="promo-prefix">Code Prefix (Optional)</label>
                      <input
                        id="promo-prefix"
                        type="text"
                        className="form-input"
                        placeholder="SUMMER"
                        value={form.batchPrefix}
                        onChange={e => set({ batchPrefix: normalizePromoCode(e.target.value) })}
                      />
                    </div>
                    <div className="form-group flex-1">
                      <label className="form-label" htmlFor="promo-count">How Many</label>
                      <input
                        id="promo-count"
                        type="number"
                        min="1"
                        max={MAX_VOUCHER_BATCH}
                        className="form-input"
                        placeholder="50"
                        aria-invalid={errorFor('batchCount') ? true : undefined}
                        value={form.batchCount}
                        onChange={e => set({ batchCount: e.target.value })}
                      />
                      <FieldError id="promo-count-error" message={errorFor('batchCount')} />
                    </div>
                  </div>
                  {!editing && (
                    <p className="text-xs text-secondary -mt-2">
                      Each voucher is redeemable once. Codes are random rather than numbered,
                      so handing one out does not hand out the rest.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <div className="form-group">
                    <label className="form-label" htmlFor="promo-code">Code</label>
                    <input
                      id="promo-code"
                      type="text"
                      maxLength={MAX_PROMO_CODE_LENGTH}
                      className="form-input"
                      placeholder="EARLYBIRD20"
                      aria-invalid={errorFor('code') ? true : undefined}
                      value={form.code}
                      onChange={e => set({ code: normalizePromoCode(e.target.value) })}
                    />
                    <FieldError id="promo-code-error" message={errorFor('code')} />
                  </div>

                </>
              )}

              {/* When it runs.

                  Dates only. The counts live with the kind they limit: seats
                  per category on a category price, the runner limit above for
                  a shared percentage or fixed code, and one per voucher. A cap
                  and a window may both be set.

                  Each is a date and a time of day, picked in the one
                  calendar. Both stay optional, so a promotion with neither simply
                  runs until it is paused — which is what an uncapped one
                  always did. */}
              <div className="form-group">
                <span className="form-label">When It Runs</span>

                {claim === 'VOUCHERS' && (
                  <p className="m-0 mb-1 text-xs text-secondary">
                    Each voucher is claimed once, so the batch runs until they are all used. Give it
                    dates as well if it should stop on a day whether or not any are left.
                  </p>
                )}

                <div className="mt-2 flex flex-col gap-4 @container">
                  {/* Side by side only where each half still shows "Select a
                      date and time" (or "October 31, 2026 · 11:59 PM") whole —
                      measured on the modal, not the screen, since the desktop
                      modal is narrow too. Stacked otherwise. */}
                  <div className="flex flex-col @min-[30rem]:flex-row gap-4">
                    <AdminDatePicker
                      id="promo-from"
                      label="Starts"
                      className="flex-1 min-w-0"
                      value={form.validFrom}
                      clearable
                      withTime
                      defaultTime="00:00"
                      dialogLabel="Choose when it starts working"
                      onChange={next => set({ validFrom: next })}
                    />
                    <AdminDatePicker
                      id="promo-until"
                      label="Ends"
                      className="flex-1 min-w-0"
                      value={form.validUntil}
                      clearable
                      withTime
                      defaultTime="23:59"
                      dialogLabel="Choose when it stops working"
                      onChange={next => set({ validUntil: next })}
                      error={errorFor('validUntil') || undefined}
                    />
                  </div>
                  <p className="text-xs text-secondary">
                    Philippine time. A promotion that ends at 11:59 PM on the 30th works to the
                    end of the 30th. Leave both blank and it runs until you pause it.
                  </p>
                </div>
              </div>

            </form>
            </SmoothModalBody>

            {/* Outside the scrolling body, so it is always in reach; `form`
                ties it back to the form it submits. */}
            <div className="admin-modal-footer px-6 pt-4 pb-6 max-sm:p-4 border-t border-[var(--dash-border)] shrink-0">
              <button
                type="submit"
                form="promo-form"
                className="btn-light w-full"
                disabled={isSubmitting}
              >
                {claim === 'VOUCHERS' ? <Ticket size={16} /> : <Tag size={16} />}
                {isSubmitting
                  ? 'Saving'
                  : editing
                    ? 'Save Changes'
                    : claim === 'VOUCHERS'
                      ? 'Generate Vouchers'
                      : claim === 'AUTOMATIC'
                        ? 'Create Automatic Promotion'
                        : 'Create Promo Code'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * One row per promotion: a batch's vouchers collapse into their label, and a
 * code created on its own stands alone.
 */
function groupPromos(promos: PromoRow[]): Group[] {
  const groups = new Map<string, Group>();

  for (const promo of promos) {
    const key = promo.batchLabel ? `batch:${promo.batchLabel}` : `code:${promo.id}`;
    const existing = groups.get(key);
    if (existing) {
      existing.codes.push(promo);
      existing.used += promo.usageCount;
      existing.given += promo.given;
      existing.feeWaived += promo.feeWaived;
      existing.paid += promo.paidOrders;
      if (existing.left !== null) {
        existing.left += remaining(promo) ?? 0;
      }
      continue;
    }
    groups.set(key, {
      key,
      batchLabel: promo.batchLabel,
      codes: [promo],
      terms: promo,
      used: promo.usageCount,
      left: remaining(promo),
      given: promo.given,
      feeWaived: promo.feeWaived,
      paid: promo.paidOrders,
    });
  }

  return [...groups.values()];
}

/**
 * A group's terms as `promoStatus` wants them: the shared columns, with the
 * redemptions counted across the whole batch.
 *
 * A batch's rows each carry a limit of 1, so asking any single one of them
 * whether the promotion is used up would answer about that voucher rather
 * than about the promotion the table is showing.
 */
function groupTerms(group: Group) {
  return {
    ...group.terms,
    usageCount: group.used,
    usageLimit: group.left === null ? null : group.used + group.left,
  };
}

/** Redemptions still available on one code, or null when it is unlimited. */
function remaining(promo: PromoRow): number | null {
  if (!promo.usageLimit || promo.usageLimit <= 0) return null;
  return isExhausted(promo) ? 0 : promo.usageLimit - promo.usageCount;
}

/**
 * A stored promotion back into the form that made it.
 *
 * The units have to be undone as carefully as they were applied: basis points
 * become a percentage again and centavos become pesos, because those are what
 * the organizer typed. Getting this backwards would show a ₱200 discount as
 * ₱20,000 and invite them to "correct" it.
 */
function formFrom(group: Group): typeof BLANK_FORM {
  const promo = group.terms;
  return {
    ...BLANK_FORM,
    // A batch has no single code to show; its name is the batch label.
    code: group.batchLabel ?? promo.code,
    eventId: promo.eventId ?? ALL_EVENTS,
    discountType: (promo.discountType as DiscountType) ?? DISCOUNT_TYPES.CATEGORY_PRICE,
    buyQuantity: promo.buyQuantity ? String(promo.buyQuantity) : '',
    getQuantity: promo.getQuantity ? String(promo.getQuantity) : '',
    // Centavos back to the pesos the organizer typed. Getting this backwards
    // would show a 900 peso price as 90,000 and invite them to "correct" it.
    categoryPrices: Object.fromEntries(
      promo.categoryPrices.map(entry => [entry.categoryId, String(entry.price / 100)]),
    ),
    categoryLimits: Object.fromEntries(
      promo.categoryPrices
        .filter(entry => (entry.usageLimit ?? 0) > 0)
        .map(entry => [entry.categoryId, String(entry.usageLimit)]),
    ),
    // A percent is stored as typed; a fixed amount is centavos, back to pesos.
    // A free entry has no number of its own.
    discountValue: !limitCountsRunners(promo.discountType) ||
      promo.discountType === DISCOUNT_TYPES.FREE_ENTRY
      ? ''
      : promo.discountType === DISCOUNT_TYPES.FIXED
        ? String(promo.discountValue / 100)
        : String(promo.discountValue),
    categoryIds: [...(promo.categoryIds ?? [])],
    // A shared code's runner limit. A voucher's 1 is not the organizer's
    // number, so a batch — and a copy of one — leaves the box blank.
    usageLimit:
      limitCountsRunners(promo.discountType) && !group.batchLabel && promo.usageLimit
        ? String(promo.usageLimit)
        : '',
    // The pickers want a Manila date and time, not an instant: a window that
    // ends at 23:59 Manila is already the next day in UTC, and reading it back
    // as one would move every end date forward by a day on every save.
    validFrom: manilaDateTime(promo.validFrom),
    validUntil: manilaDateTime(promo.validUntil),
    batchLabel: group.batchLabel ?? '',
    combinable: promo.combinable === true,
  };
}

/** An ISO instant as the `YYYY-MM-DDTHH:mm` a Manila organizer meant by it. */
function manilaDateTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map(part => [part.type, part.value]),
  );
  // The value AdminDatePicker's `withTime` mode holds.
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

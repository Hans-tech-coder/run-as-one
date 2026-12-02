import { Prisma } from '@prisma/client';
import publicDb from '@/lib/public-db';
import { CLOSED_NOW_SQL, closedNow } from '@/lib/bib-medal';
import { groupSizeOf, usableSlots } from '@/lib/category-group';
import { isPublished } from '@/lib/event-visibility';
import { takenSlotsByCategory } from '@/lib/slot-holds';

/**
 * Whether an event is taking registrations right now, and why not when it
 * isn't.
 *
 * Five separate things close sign-ups, and a runner turned away by one of
 * them needs to be told which:
 *
 * - **The race has already been run.** That line lives in event-schedule.ts,
 *   not here; this module only reports it so one call answers the whole
 *   question.
 * - **Every option is full.** A cap is per `Category`, because 500 singlets in
 *   the 10K says nothing about the 5K standing beside it. The event closes
 *   only once every option it sells has filled.
 * - **The organizer closed it.** Also a decision, but a final one: no note,
 *   no "check back". Slots may remain and race day may be weeks away; the
 *   race is simply not taking entries any more. Only Reopen undoes it. A
 *   **closing date** that has passed (`registrationClosesAt`) is the same
 *   closure set ahead of time, with a sentence that names the date — see
 *   registration-window.ts, which owns the time rules.
 * - **The organizer paused it.** A decision rather than a fact — slots remain
 *   and race day is still ahead — so it carries the organizer's own words.
 * - **Sign-ups have not opened yet.** The organizer published the race ahead
 *   of taking entries for it, so runners can find it and plan around it, and
 *   named the instant it starts. This one closes itself: nobody has to press
 *   anything when the date arrives.
 *
 * The rule lives here because six screens ask it: the event page, both
 * wizards' option pickers, the register page, the public listings, and both
 * checkout routes. Two of those are the last word — an open tab still POSTs —
 * so the checkout routes re-count inside their write transaction rather than
 * trusting anything computed for a page.
 */

// What holds a slot and the count of them moved to slot-holds.ts when an
// awaiting category change began holding one too (CATEGORY_CHANGE_PLAN.md
// D11); re-exported so the readers of slots keep importing them from here.
export { SLOT_HOLDING_STATUSES, takenSlotsByCategory } from '@/lib/slot-holds';

// The rules about time — opening, closing date, the organizer's closure —
// moved to registration-window.ts with the scheduled close; re-exported so
// every reader keeps importing them from here.
import {
  REGISTRATION_CLOSED_MESSAGE,
  closedMessage,
  isClosed,
  openingNote,
  opensLater,
} from '@/lib/registration-window';
export {
  CLOSING_INSTANT_ERROR,
  OPENING_INSTANT_ERROR,
  REGISTRATION_CLOSED_MESSAGE,
  REOPEN_PAST_CLOSING_ERROR,
  asClosingInstant,
  asOpeningInstant,
  closedMessage,
  closesLater,
  closesSoon,
  CLOSING_SOON_DAYS,
  closingHasPassed,
  closingProblem,
  isClosed,
  openingNote,
  opensLater,
  raceDayEnds,
} from '@/lib/registration-window';

/**
 * When remaining slots stop being trivia and start being a decision.
 *
 * Under this, the picker says how many are left, because a group of four needs
 * to know that three remain *before* they fill in four forms. Above it, a
 * running count on a 500-slot race is noise that makes every option look like
 * it is about to close.
 */
export const LAST_CALL_SLOTS = 20;

/** What runners are told while a hold is on and the organizer wrote nothing. */
export const DEFAULT_PAUSE_NOTE =
  'The organizer has paused sign-ups for this event. Slots may open again — check back soon, or contact the organizer if you have already paid.';

/** The minimum shape of a category this module can reason about. */
export type SlotLimited = {
  id: string;
  slotLimit: number | null;
  /**
   * The organizer stopped selling this option. Required rather than optional so
   * a query that forgets to select it fails to compile instead of quietly
   * reading a closed option as open.
   */
  closed: boolean;
  /**
   * The two facts a Bib + Medal schedule turns on (lib/bib-medal.ts), required
   * for the same reason: a list read without them would sell a Full whose
   * Bib + Medal has opened, or a Bib + Medal that has not.
   */
  bibMedalOfId: string | null;
  opensAt: Date | string | null;
  /**
   * 1 for solo, 2 for a couple (lib/category-group.ts), required for the same
   * reason: without it a couple option would sell its last single slot.
   */
  groupSize: number;
};

/** A category with its slot arithmetic already done. */
export type CategorySlots = {
  /** Runners already holding a slot in this option. */
  slotsTaken: number;
  /**
   * How many runner slots are left, or null when the option is uncapped. In
   * runners for a couple too, but only whole couples: one left over reads as 0
   * here. A person reads it through `unitsLeft`.
   */
  slotsLeft: number | null;
  isFull: boolean;
  /** Few enough left that the number is worth showing — see LAST_CALL_SLOTS. */
  isLastCall: boolean;
};

/** Why registration is closed, or OPEN when it isn't. */
export type RegistrationState =
  | 'OPEN'
  | 'EXTERNAL'
  | 'FINISHED'
  | 'CLOSED'
  | 'PAUSED'
  | 'SCHEDULED'
  | 'FULL';

/**
 * What a checkout route answers for a results-only event. The client took
 * registrations somewhere else, so there is nothing here to enter or pay for —
 * and a runner who reached this with an old tab or a crafted request must not
 * be charged for a race Run As One is not handling.
 */
export const RESULTS_ONLY_MESSAGE =
  'This race does not take registrations on Run As One. The organizer handles sign-ups elsewhere; this site only publishes its results.';

/**
 * A slot limit as the database should hold it, from whatever the admin form
 * posted.
 *
 * An empty field means "no cap", which is null — and so does a 0 or a negative
 * number, because an option nobody can enter is not something an organizer can
 * have meant by typing in this box. Fractions are floored: half a slot is not a
 * thing, and the column is an Int.
 */
export function asSlotLimit(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const limit = Math.floor(Number(value));
  if (!Number.isFinite(limit) || limit <= 0) return null;
  return limit;
}

/**
 * Attaches the slot arithmetic to each category. `closed` comes back as
 * `closedNow` answers it, so a Bib + Medal that has not opened and a Full it
 * has replaced read as closed everywhere this is used. Pass the event's whole
 * list: a Full is closed by its Bib + Medal row, not by its own.
 */
export function withSlotCounts<T extends SlotLimited>(
  categories: T[],
  taken: Map<string, number>,
  now: Date = new Date(),
): (T & CategorySlots)[] {
  return categories.map(listed => {
    const category = { ...listed, closed: closedNow(listed, categories, now) };
    const slotsTaken = taken.get(category.id) ?? 0;
    const limit = category.slotLimit;
    // A limit of zero or less would mean an option nobody can ever enter,
    // which is not something the admin form offers. Treated as uncapped rather
    // than as a permanently full row, because an empty field means "no cap".
    const capped = typeof limit === 'number' && limit > 0;
    // A closed option has none left whatever its cap says, including no cap at
    // all. Zero rather than a separate branch, so the FULL chip, the event's
    // FULL state and the sole-open-option rule all follow from this one line.
    const slotsLeft = category.closed
      ? 0
      : capped
        ? usableSlots(Math.max(0, limit - slotsTaken), groupSizeOf(category))
        : null;
    return {
      ...category,
      slotsTaken,
      slotsLeft,
      isFull: slotsLeft !== null && slotsLeft === 0,
      isLastCall: slotsLeft !== null && slotsLeft > 0 && slotsLeft <= LAST_CALL_SLOTS,
    };
  });
}

/**
 * Whether nothing on this event can be entered any more.
 *
 * One uncapped option keeps the whole event open, which is the point of
 * putting the cap on the category: an organizer capping only their 10K has
 * said nothing about the 5K.
 */
export function everyOptionIsFull(categories: CategorySlots[]): boolean {
  return categories.length > 0 && categories.every(category => category.isFull);
}

/**
 * The option a runner has no choice about: the only one on this event still
 * taking sign-ups, or undefined while there are two or more (or none) to pick
 * from. A race that sells a single distance, or whose other options have all
 * filled, should not ask the runner to tick the one row they could possibly
 * tick — the wizard opens with it already chosen.
 */
export function soleOpenCategory<T extends CategorySlots>(
  categories: T[],
): T | undefined {
  const open = categories.filter(category => !category.isFull);
  return open.length === 1 ? open[0] : undefined;
}

/**
 * The one answer every screen asks for. `finished` comes from
 * `hasFinished(event)` in event-schedule.ts — passed in rather than computed
 * here, so this module stays about slots and holds.
 *
 * Order matters, and it runs from the most deliberate answer to the most
 * arithmetical. A race that has been run is over whether or not its organizer
 * also paused it. A closure outranks a hold, because it is the final word —
 * a runner told "slots may open again" about a closed race would be misled.
 * A hold outranks a schedule, because pausing is something the
 * organizer did after setting the date and it is the more recent word — and
 * because nothing is lost by that: lifting the hold hands the event back to
 * its schedule rather than discarding it. A schedule in turn outranks a count,
 * since an event that has not opened yet cannot meaningfully be full.
 *
 * Before all of them: a results-only event (`resultsOnly`) is EXTERNAL. It
 * never took registrations here, so "Race Over" or "Open" would both be
 * untrue — and OPEN, the fallthrough, is the dangerous one: it would put a
 * Register button on a race whose sign-ups the client runs elsewhere.
 */
export function registrationState(
  event: {
    registrationClosedAt?: Date | string | null;
    registrationClosesAt?: Date | string | null;
    registrationPaused?: boolean | null;
    registrationOpensAt?: Date | string | null;
    resultsOnly?: boolean | null;
  },
  categories: CategorySlots[],
  finished: boolean,
  now: Date = new Date(),
): RegistrationState {
  if (event.resultsOnly) return 'EXTERNAL';
  if (finished) return 'FINISHED';
  // The organizer's Close, or a closing date that has passed — one state,
  // two sentences (closedMessage).
  if (isClosed(event, now)) return 'CLOSED';
  if (event.registrationPaused) return 'PAUSED';
  if (opensLater(event, now)) return 'SCHEDULED';
  if (everyOptionIsFull(categories)) return 'FULL';
  return 'OPEN';
}

/** The organizer's own wording for a hold, or the standard sentence. */
export function pauseNote(event: { registrationPauseNote?: string | null }): string {
  const written = event.registrationPauseNote?.trim();
  return written ? written : DEFAULT_PAUSE_NOTE;
}

/** What a runner is told when every option has sold out. */
export const EVENT_FULL_MESSAGE =
  'Every option on this race has reached its slot limit, so registration is closed. Slots occasionally free up when an unpaid transfer expires — it is worth checking back.';

/** One option that cannot take everyone who was entered into it. */
export type SlotShortfall = {
  name: string;
  /** Runners on this order who chose it. */
  wanted: number;
  /** Slots actually left when the write was attempted. */
  available: number;
  /** The organizer stopped selling it, so "filled up" would be untrue. */
  closed: boolean;
};

/**
 * Which options this order asks more of than they have left.
 *
 * Returns the shortfalls rather than a boolean because the runner has to be
 * told which option and by how much — "the event is full" is exactly the
 * generic failure this project does not ship. A group of four picking an
 * option with three slots left is the case this exists for, and it is
 * invisible to the picker's own FULL chip: that option was open when they
 * started filling the forms in.
 */
export function slotShortfalls(
  participants: { categoryId?: string }[],
  categories: (CategorySlots & { id: string; name: string; closed: boolean })[],
): SlotShortfall[] {
  const wantedPerCategory = new Map<string, number>();
  for (const participant of participants) {
    const id = participant.categoryId;
    if (!id) continue;
    wantedPerCategory.set(id, (wantedPerCategory.get(id) ?? 0) + 1);
  }

  const shortfalls: SlotShortfall[] = [];
  for (const category of categories) {
    const wanted = wantedPerCategory.get(category.id) ?? 0;
    if (wanted === 0 || category.slotsLeft === null) continue;
    if (wanted > category.slotsLeft) {
      shortfalls.push({
        name: category.name,
        wanted,
        available: category.slotsLeft,
        closed: category.closed,
      });
    }
  }
  return shortfalls;
}

/**
 * Why this order's runners cannot all be entered into this event, if they
 * cannot.
 *
 * Every runner must name one of the event's own options. Pricing and slot
 * counting both look a runner's option up in `event.categories`, and a miss
 * there prices the runner at ₱0 and skips every cap — so an option id from
 * another event (ids are public; the register page ships them) would buy a
 * free entry past a full race. The checkout routes call this right after the
 * event is loaded, before anything is priced or written.
 */
export function participantCategoryError(
  participants: unknown,
  categories: { id: string }[],
): string | undefined {
  if (!Array.isArray(participants) || participants.length === 0) {
    return 'Add at least one runner to this order.';
  }

  const offered = new Set(categories.map((category) => category.id));
  for (const [index, participant] of participants.entries()) {
    const id = (participant as { categoryId?: unknown } | null)?.categoryId;
    const runner = participants.length === 1 ? 'Choose' : `Runner ${index + 1}: choose`;
    if (typeof id !== 'string' || id === '') {
      return `${runner} a race category.`;
    }
    if (!offered.has(id)) {
      return `${runner} a race category from this event — the one selected is not offered here. Reload the page and pick again.`;
    }
  }
  return undefined;
}

/** The sentence a runner reads when their order no longer fits. */
export function shortfallMessage(shortfalls: SlotShortfall[]): string {
  const parts = shortfalls.map(({ name, wanted, available, closed }) =>
    closed
      ? `${name} is no longer open for sign-ups`
      : available === 0
      ? `${name} has just filled up`
      : `${name} has only ${available} slot${available === 1 ? '' : 's'} left and you entered ${wanted} runner${wanted === 1 ? '' : 's'}`,
  );

  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

  return `${capitalise(list)}. Nothing has been charged — go back to step 1 and adjust your runners.`;
}

function capitalise(sentence: string): string {
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/**
 * Thrown by `reserveSlots` when the order no longer fits. Its message is
 * already the sentence the runner should read, so a route can hand it straight
 * back with a 409.
 */
export class SlotsUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SlotsUnavailableError';
  }
}

/**
 * The last word on results only, taken first inside the transaction that
 * writes a registration. The event row is locked `FOR SHARE`, which waits out
 * an admin switching the event to results only (that save locks it
 * `FOR UPDATE` and recounts), and the flag is read again under the lock — so
 * an order and the switch can never both land, whichever starts first.
 *
 * Publishing is read under the same lock, for the same reason: the publish
 * route locks the row `FOR UPDATE` and recounts before taking an event back
 * to draft, so an order and an unpublish can never both land either.
 *
 * So are the organizer's close, closing date, pause and opening date. The routes check them
 * before the transaction, against a read that a Pause pressed in the same
 * second can make stale; the registration-controls PATCH is a plain UPDATE,
 * which waits on this lock, so the read here is the one that counts. Same
 * order and wording as the routes' own checks.
 */
export async function lockEventForRegistration(tx: any, eventId: string): Promise<void> {
  const row = await lockEventRow(tx, eventId);
  if (!row) return;
  if (row.resultsOnly) throw new SlotsUnavailableError(RESULTS_ONLY_MESSAGE);
  if (!isPublished(row)) throw new SlotsUnavailableError(REGISTRATION_CLOSED_MESSAGE);
  if (isClosed(row)) throw new SlotsUnavailableError(closedMessage(row));
  if (row.registrationPaused) throw new SlotsUnavailableError(pauseNote(row));
  if (opensLater(row)) throw new SlotsUnavailableError(openingNote(row));
}

/**
 * The event row locked `FOR SHARE`, and the flags read under that lock — the
 * half of `lockEventForRegistration` that does not ask whether sign-ups are
 * open. A staff write to a paid order (a category change,
 * CATEGORY_CHANGE_PLAN.md) takes the same lock, so it waits out a switch to
 * results only like an order does, but a paused, closed or not-yet-open race
 * must not stop it: those close the race to new runners, not to the ones
 * already in it. Null when the event is gone.
 */
export async function lockEventRow(
  tx: any,
  eventId: string,
): Promise<{
  resultsOnly: boolean;
  publishAt: Date | null;
  registrationPaused: boolean;
  registrationPauseNote: string | null;
  registrationClosedAt: Date | null;
  registrationClosesAt: Date | null;
  registrationOpensAt: Date | null;
} | null> {
  const [row] = await tx.$queryRaw(
    Prisma.sql`SELECT "resultsOnly", "publishAt", "registrationPaused", "registrationPauseNote", "registrationClosedAt", "registrationClosesAt", "registrationOpensAt" FROM "Event" WHERE "id" = ${eventId} FOR SHARE`,
  );
  return row ?? null;
}

/**
 * The last word on slots, taken inside the transaction that writes the
 * registration.
 *
 * A check made before the write is a check made against a number that can
 * change before the write lands: two groups submitting the last three slots
 * within the same second would both read three and both be allowed. So the
 * capped category rows are locked first — `FOR UPDATE` holds them for the rest
 * of the transaction — and only then counted. The second group waits on the
 * lock, and by the time it counts, the first group's runners are there.
 *
 * `closed` is read from those same locked rows, not from the caller's copy,
 * and it is `CLOSED_NOW_SQL`: the organizer's flag, a Bib + Medal that has not
 * opened, and a Full whose Bib + Medal has. So a crafted order cannot buy either,
 * which a Close pressed in the same second can make stale. An uncapped option
 * this order wants is locked too, for that one question, but `FOR SHARE`: it has
 * no count to protect, so orders into it still run side by side and only a
 * Close waits. That costs an uncapped event one short query per order.
 *
 * `allowClosed` is for staff putting an existing order back (the status route):
 * closing an option stops new runners, not the ones already in it, the same
 * line `lockEventRow` draws for a closed race. The cap still applies to them.
 *
 * `groupSize` is re-read there too. An option can still switch between solo and
 * couple while it has no runners, and an order priced and gated before that
 * switch must not land after it.
 */
export async function reserveSlots(
  tx: any,
  categories: (Pick<SlotLimited, 'id' | 'slotLimit' | 'groupSize'> & { name: string })[],
  participants: { categoryId?: string }[],
  { allowClosed = false }: { allowClosed?: boolean } = {},
): Promise<void> {
  const isCapped = (category: { slotLimit: number | null }) => (category.slotLimit ?? 0) > 0;
  const wanted = new Set(participants.map(participant => participant.categoryId));
  const cappedIds = categories.filter(isCapped).map(category => category.id);
  const uncappedIds = allowClosed
    ? []
    : categories
        .filter(category => !isCapped(category) && wanted.has(category.id))
        .map(category => category.id);
  if (cappedIds.length === 0 && uncappedIds.length === 0) return;

  // Ordered by id so two transactions locking the same event's options always
  // take them in the same order, which is what stops them deadlocking on each
  // other.
  const lockRows = (ids: string[], lock: Prisma.Sql): Promise<{ id: string; closed: boolean; groupSize: number }[]> =>
    ids.length === 0
      ? Promise.resolve([])
      : tx.$queryRaw(
          Prisma.sql`SELECT "id", "groupSize", ${Prisma.raw(CLOSED_NOW_SQL)} AS "closed" FROM "Category" WHERE "id" IN (${Prisma.join(
            [...ids].sort(),
          )}) ORDER BY "id" ${lock}`,
        );
  const cappedRows = await lockRows(cappedIds, Prisma.sql`FOR UPDATE`);
  const uncappedRows = await lockRows(uncappedIds, Prisma.sql`FOR SHARE`);

  if (!allowClosed) {
    const sizes = new Map([...cappedRows, ...uncappedRows].map(row => [row.id, row.groupSize]));
    const moved = categories.find(
      category => wanted.has(category.id) && (sizes.get(category.id) ?? category.groupSize) !== category.groupSize,
    );
    if (moved) {
      throw new SlotsUnavailableError(
        `${moved.name} was changed while you were checking out. Nothing has been charged. Reload the page and pick your category again.`,
      );
    }
  }

  const closedIds = new Set(
    allowClosed ? [] : [...cappedRows, ...uncappedRows].filter(row => row.closed).map(row => row.id),
  );
  const checked = new Set([...cappedIds, ...uncappedIds]);

  const taken = cappedIds.length > 0 ? await takenSlotsByCategory(cappedIds, tx) : new Map<string, number>();
  const shortfalls = slotShortfalls(
    participants,
    withSlotCounts(
      categories
        .filter(category => checked.has(category.id))
        // Already answered by the locked read, schedule included, so the two
        // facts behind it are blanked rather than judged a second time.
        .map(category => ({ ...category, closed: closedIds.has(category.id), bibMedalOfId: null, opensAt: null })),
      taken,
    ),
  );
  if (shortfalls.length > 0) {
    throw new SlotsUnavailableError(shortfallMessage(shortfalls));
  }
}

/**
 * Which of these events cannot take another runner in any option.
 *
 * For the public listings, which render many events at once and need one badge
 * per card. A single grouped count across every category on the page, for the
 * same reason takenSlotsByCategory groups: one query, not one per card.
 */
export async function fullEventIds(
  events: { id: string; categories: SlotLimited[] }[],
): Promise<Set<string>> {
  // An event with an open uncapped option can never be full, so it is not worth
  // counting. On a platform where nobody uses limits, this leaves nothing to
  // ask the database at all. A closed option cannot keep the event open, cap or
  // no cap.
  const capped = events.filter(
    event =>
      event.categories.length > 0 &&
      event.categories.every(
        category => closedNow(category, event.categories) || (category.slotLimit ?? 0) > 0,
      ),
  );
  if (capped.length === 0) return new Set();

  // Listings are public pages, so the count is a cached read (lib/public-db.ts);
  // every registration is a write, which clears it.
  const taken = await takenSlotsByCategory(
    capped.flatMap(event => event.categories.map(category => category.id)),
    publicDb,
  );

  return new Set(
    capped
      .filter(event => everyOptionIsFull(withSlotCounts(event.categories, taken)))
      .map(event => event.id),
  );
}

/** Why a listing card cannot be registered on, or null when it can. */
export type ListingClosure = 'CLOSED' | 'PAUSED' | 'SCHEDULED' | 'FULL' | null;

/**
 * Tags each event for a public listing card and drops the categories it needed
 * to work that out.
 *
 * Dropped deliberately: `EventGrid` is a client component, so everything left
 * on these objects is serialized into the page for the browser to download, and
 * the slot limits were only ever needed on the server. A card that says FULL is
 * the whole of what the listing has to know.
 */
export async function forListing<
  T extends {
    id: string;
    registrationClosedAt?: Date | string | null;
    registrationClosesAt?: Date | string | null;
    registrationPaused?: boolean | null;
    registrationOpensAt?: Date | string | null;
    categories: SlotLimited[];
  },
>(events: T[]): Promise<(Omit<T, 'categories'> & { registrationClosed: ListingClosure })[]> {
  const full = await fullEventIds(events);

  // One clock for the whole listing, so two cards on the same page can never
  // disagree about whether an opening falling between them has arrived.
  const now = new Date();

  return events.map(event => {
    const { categories: _categories, ...card } = event;
    return {
      ...card,
      // The same order registrationState uses, for the same reasons — a card
      // and the page it links to must never label the event differently.
      registrationClosed: isClosed(event, now)
        ? 'CLOSED'
        : event.registrationPaused
          ? 'PAUSED'
          : opensLater(event, now)
            ? 'SCHEDULED'
            : full.has(event.id)
              ? 'FULL'
              : null,
    };
  });
}

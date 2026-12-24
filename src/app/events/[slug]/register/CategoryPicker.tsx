"use client";

import React, { useId, useState } from 'react';
import { CheckCircle2, Maximize2 } from 'lucide-react';
import CategoryPrice from '@/components/CategoryPrice';
import { CategorySalePrice } from '@/lib/discount';
import { COUPLE_PRICE_LABEL, entriesLeftLabel, groupSizeOf, isCouple, unitPrice } from '@/lib/category-group';
import { sellsPackages } from '@/lib/event-type';
import { MAX_PER_CATEGORY } from '@/lib/multi-category';
import { MAX_RUNNERS_PER_ORDER } from '@/lib/order-size';
import PosterLightbox from './PosterLightbox';
import QuantityStepper from './QuantityStepper';
import FieldError from '@/components/ui/FieldError';

/**
 * What a runner picks at sign-up, in whichever shape the event sells.
 *
 * One list for both shapes. A race sells distances and a fun run sells
 * inclusion packages, but to the runner it is the same decision — pick the one
 * row you are paying for — so it gets the same control. The races used to
 * render as a card grid, which read as a different widget on the same step and
 * left a half-empty last row whenever the distance count was not a multiple of
 * three. Stacked full-width rows also give every price one right edge to align
 * to, which is what makes the options comparable at a glance.
 *
 * The only thing a race carries that a package does not is the distance, shown
 * as a chip beside the name; a package simply has no chip.
 *
 * Posters are thumbnails here, not full-size images. Rendered at their natural
 * size a poster runs several hundred pixels tall, which pushes the next option
 * off screen and turns a comparison into a scroll — the one thing this step
 * exists to make easy. The full poster is a tap away in PosterLightbox instead.
 *
 * Shared by both wizards. The two had identical copies of the distance grid,
 * and a package picker that existed in only one of them would mean fun runs
 * silently work under PayMongo but not bank transfer.
 *
 * A capped option that has filled up stays on the list rather than vanishing
 * from it: a runner who came for the 10K needs to see that the 10K is what is
 * full, not be left wondering whether they misremembered the distances. It is
 * dimmed, chipped FULL, and its radio is disabled — and when a capped option is
 * down to its last slots, the row says how many, because a group of four has to
 * learn that three remain before they fill in four forms rather than after.
 * The counts come from lib/registration-gate.ts, and the checkout routes count
 * again inside their write: this picker is a courtesy, not the gate.
 *
 * When only one option is still open the runner has nothing to decide, so the
 * wizard arrives with it already ticked and the heading reads "Your Category"
 * with a line saying why, rather than "Select Category" over a choice of one.
 * The row stays visible — the runner still needs to see what they are paying
 * for and how much.
 *
 * `selectedIds` turns it into a pick-several list (checkboxes) for an event
 * where one runner takes several categories (lib/multi-category.ts, the
 * Declutter Run); `onSelect` then toggles the option it names. An id listed
 * twice is two of that option, and a ticked row carries a quantity stepper
 * (`onQuantity`), capped by the per-runner limit, the slots left and the room
 * left on the order.
 */
export default function CategoryPicker({
  event,
  selectedId,
  onSelect,
  salePrices,
  id,
  error,
  selectedIds,
  onQuantity,
}: {
  event: { eventType?: unknown; categories: any[] };
  selectedId: string;
  /** Several picked (a multi-category event): every ticked option's id. */
  selectedIds?: string[];
  /** Sets how many of a ticked option, 1 or more. */
  onQuantity?: (categoryId: string, count: number) => void;
  onSelect: (categoryId: string) => void;
  /**
   * The options an automatic promotion has repriced, keyed by category, from
   * `categorySalePrices`. The same map the event page slashed its prices with,
   * so a runner who came here from that page meets the same two numbers on the
   * same option — a picker still quoting the old price would read as the offer
   * having been withdrawn between one screen and the next.
   */
  salePrices?: Map<string, CategorySalePrice>;
  /** Marks the group as the caret's destination when nothing is picked. */
  id?: string;
  /** Set when the runner tried to move on without choosing. */
  error?: string;
}) {
  const packages = sellsPackages(event);
  const multiple = selectedIds !== undefined;
  const picked = (categoryId: string) =>
    multiple ? selectedIds.includes(categoryId) : selectedId === categoryId;
  const [posterFor, setPosterFor] = useState<any | null>(null);
  // The wizards render one picker per runner. Without a unique group name every
  // runner's radios would be one native group, so picking for the second runner
  // would clear the first one's.
  const groupName = useId();

  // One option still open means nothing to choose: the register page has
  // already picked it (soleOpenCategory in lib/registration-gate.ts), so the
  // heading stops asking the runner to select and says why it is ticked.
  const openOptions = event.categories.filter((cat: any) => !cat.isFull);
  const noChoice =
    !multiple && openOptions.length === 1 && openOptions[0].id === selectedId;

  const groupLabel = noChoice
    ? packages ? 'Your Package' : 'Your Category'
    : multiple
      ? packages ? 'Select Packages' : 'Select Categories'
      : packages ? 'Select Package' : 'Select Category';
  const errorId = id ? `${id}-error` : `${groupName}-error`;

  return (
    <>
      {/* tabIndex -1 so the summary dialog can send the caret to the group as a
          whole. The radios are many; the heading is the one place that means
          "start here". */}
      <div
        id={id}
        tabIndex={-1}
        aria-describedby={error ? errorId : undefined}
        className="focus:outline-none scroll-mt-32"
      >
        <h4 className="mb-3 text-secondary text-sm font-bold uppercase tracking-wider">
          {groupLabel}
        </h4>

        {multiple && (
          <p className="-mt-1 mb-3 text-sm text-secondary">
            {`Pick as many as you like, up to ${MAX_PER_CATEGORY} of each ${packages ? 'package' : 'category'}.`}
          </p>
        )}

        {multiple && selectedIds.length >= MAX_RUNNERS_PER_ORDER && (
          <p role="status" className="-mt-1 mb-3 text-sm text-accent-orange">
            {`That's ${MAX_RUNNERS_PER_ORDER} pieces, the most one registration can hold. Lower a quantity to pick another.`}
          </p>
        )}

        {noChoice && (
          <p className="-mt-1 mb-3 text-sm text-secondary">
            {`It's the only ${packages ? 'package' : 'category'} open for this race, so we've selected it for you.`}
          </p>
        )}

        {error && (
          <div className="mb-3">
            <FieldError id={errorId} message={error} />
          </div>
        )}
      </div>

      <div
        role={multiple ? 'group' : 'radiogroup'}
        aria-label={groupLabel}
        aria-invalid={error ? true : undefined}
        className="flex flex-col gap-3 mb-8"
      >
        {event.categories.map((cat: any) => {
          const isSelected = picked(cat.id);
          // Annotated by the register page from lib/registration-gate.ts. An
          // event with no caps sets neither, and every row behaves as before.
          const isFull = Boolean(cat.isFull);
          const slotsLeft: number | null = cat.isLastCall ? cat.slotsLeft : null;
          // What the stepper may go up to: the rule, or less when few slots
          // or little room on the order remain.
          const quantity = multiple ? selectedIds.filter((pickedId) => pickedId === cat.id).length : 0;
          const roomOnOrder = multiple ? MAX_RUNNERS_PER_ORDER - (selectedIds.length - quantity) : 0;
          const mostAllowed = Math.min(MAX_PER_CATEGORY, cat.slotsLeft ?? MAX_PER_CATEGORY, roomOnOrder);
          const orderFull = multiple && !isSelected && roomOnOrder < 1;
          return (
            <div
              key={cat.id}
              className={`relative flex items-center gap-3 sm:gap-4 border rounded-panel p-3 transition-all ${
                isFull
                  ? 'border-white/5 bg-black/20 opacity-60'
                  : isSelected
                    ? 'border-accent-orange bg-accent-orange/10 shadow-[0_0_20px_rgba(255,107,43,0.15)]'
                    : 'border-white/10 bg-black/40 hover:border-white/30'
              }`}
            >
              {cat.imageUrl && (
                <PosterThumb
                  cat={cat}
                  onOpen={() => setPosterFor(cat)}
                  className="relative z-10"
                />
              )}

              <div className="flex-1 min-w-0 flex flex-col justify-center">
                {/* A real radio input, visually hidden. The row used to be a
                    div with role="radio", which cannot legally contain the
                    poster button — a radio must have no focusable children.
                    The "View inclusions" button is a sibling of the label,
                    not a child, for the same reason. */}
                {/* after:inset-0 stretches the label's hit area over the whole
                    card, so the padding and the space beside the poster select
                    the option too. Without it only the text row was clickable
                    and the top and bottom of the card did nothing. -inset-px
                    rather than inset-0 because inset-0 stops at the padding
                    box and would leave the 1px border ring dead. The two
                    buttons below sit above the overlay on z-10. */}
                {/* A grid rather than a wrapping flex row, so the phone layout
                    is designed rather than whatever the wrap leaves behind. On
                    a phone the row used to break wherever the text ran out —
                    the chip under the name on one card and beside it on the
                    next, the price stranded on a line of its own — so no two
                    cards were the same height. Now it is two lines: name with
                    the radio at its right, then the chips with the price on
                    the right edge. From sm up there is room for one line,
                    radio first, as before. */}
                <label
                  className={`grid grid-cols-[minmax(0,1fr)_auto] [grid-template-areas:'name_radio'_'meta_meta'] items-center gap-x-3 gap-y-2 py-1 sm:grid-cols-[auto_minmax(0,max-content)_minmax(0,1fr)_auto_auto] sm:[grid-template-areas:'radio_name_meta_price_check'] after:absolute after:-inset-px after:rounded-control ${
                    isFull ? 'cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type={multiple ? 'checkbox' : 'radio'}
                    name={groupName}
                    className="sr-only peer"
                    checked={isSelected}
                    /* Disabled rather than merely styled: the row is still
                       reachable by keyboard, and a full option must refuse the
                       press there too. */
                    disabled={isFull || orderFull}
                    onChange={() => onSelect(cat.id)}
                  />
                  {/* Top-aligned on a phone so it sits level with the first
                      line of a name that wraps to two. */}
                  <span
                    aria-hidden="true"
                    className={`[grid-area:radio] self-start justify-self-end sm:self-center w-5 h-5 ${multiple ? 'rounded-[4px]' : 'rounded-full'} border-2 flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent-orange peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-black ${
                      isSelected ? 'border-accent-orange' : 'border-white/30'
                    }`}
                  >
                    {isSelected && (
                      <span className={`w-2.5 h-2.5 ${multiple ? 'rounded-[2px]' : 'rounded-full'} bg-accent-orange`} />
                    )}
                  </span>
                  <span
                    className={`[grid-area:name] font-bold text-base sm:text-lg leading-tight uppercase tracking-wide break-words hyphens-auto ${
                      isFull ? 'text-white/60' : 'text-white'
                    }`}
                  >
                    {cat.name}
                  </span>
                  {/* The phone's second line. A wrapping row of its own rather
                      than two grid cells, so on the narrowest screens the
                      price drops under the chips instead of sliding over
                      them. From sm up it dissolves (display: contents) and
                      the chips and price take their own cells in the row. */}
                  <span className="[grid-area:meta] min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:contents">
                    {/* The chips sit right after the name on a wide screen and
                        under it on a phone, so the distance keeps reading as
                        part of the name rather than as a note beside the price. */}
                    <span className="sm:[grid-area:meta] min-w-0 flex flex-wrap items-center gap-1.5 empty:hidden">
                      {cat.distance && (
                        <span className="shrink-0 text-xs font-semibold text-secondary bg-white/10 px-2.5 py-0.5 rounded-chip uppercase tracking-wide">
                          {cat.distance}
                        </span>
                      )}
                      {isCouple(cat) && (
                        <span className="shrink-0 text-xs font-semibold text-secondary bg-white/10 px-2.5 py-0.5 rounded-chip uppercase tracking-wide">
                          {COUPLE_PRICE_LABEL}
                        </span>
                      )}
                      {/* Same chip shape as the distance, so the row gains a
                          fact rather than a new kind of ornament. */}
                      {isFull && (
                        <span className="shrink-0 text-xs font-bold text-white/70 bg-white/10 border border-white/10 px-2.5 py-0.5 rounded-chip uppercase tracking-wide">
                          Full
                        </span>
                      )}
                      {slotsLeft !== null && (
                        <span className="shrink-0 text-xs font-bold text-accent-orange bg-accent-orange/15 px-2.5 py-0.5 rounded-chip uppercase tracking-wide">
                          {entriesLeftLabel(slotsLeft, groupSizeOf(cat))}
                        </span>
                      )}
                    </span>
                    <span className="ml-auto sm:ml-0 sm:[grid-area:price] sm:justify-self-end">
                      <CategoryPrice
                        price={unitPrice(cat)}
                        sale={salePrices?.get(cat.id)}
                        dimmed={isFull}
                        stacked
                        className={`text-base min-[400px]:text-lg sm:text-2xl font-bold tabular-nums shrink-0 ${
                          isFull ? 'text-white/40' : 'text-accent-orange'
                        }`}
                      />
                    </span>
                  </span>
                  {/* Wide screens only: on a phone the filled radio already says
                      it, and the width is worth more to the name. Its column is
                      kept while unticked (invisible, not absent) so ticking an
                      option does not shove its price off the shared right edge. */}
                  <CheckCircle2
                    size={20}
                    aria-hidden="true"
                    className={`[grid-area:check] hidden sm:block text-accent-orange ${
                      isSelected ? '' : 'invisible'
                    }`}
                  />
                </label>

                {multiple && isSelected && onQuantity && (
                  <div className="relative z-10 mt-1 mb-1 w-fit sm:ml-8">
                    <QuantityStepper
                      inline
                      name={cat.name}
                      value={quantity}
                      max={mostAllowed}
                      limit={MAX_PER_CATEGORY}
                      onChange={(next) => onQuantity(cat.id, next)}
                    />
                  </div>
                )}

                {/* A phone gets the poster thumbnail as the one way in: it
                    already opens the same lightbox and carries the expand
                    badge, and a second line of link text under every option
                    was most of what made the rows tall. With no poster the
                    link is the only way in, so it stays on every screen. */}
                {hasInclusions(cat) && (
                  <ViewInclusionsButton
                    name={cat.name}
                    onOpen={() => setPosterFor(cat)}
                    className={`relative z-10 sm:ml-8 ${
                      cat.imageUrl ? 'hidden sm:block' : ''
                    }`}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {posterFor && (
        <PosterLightbox
          category={posterFor}
          isSelected={picked(posterFor.id)}
          isFull={Boolean(posterFor.isFull)}
          sale={salePrices?.get(posterFor.id)}
          onSelect={() => onSelect(posterFor.id)}
          onClose={() => setPosterFor(null)}
        />
      )}
    </>
  );
}

/**
 * Whether this option has anything to show in the lightbox. Poster and list are
 * each optional and independent — an organizer may type the inclusions without
 * making a poster, and that has to be just as visible at sign-up.
 */
function hasInclusions(cat: any) {
  return Boolean(cat.imageUrl) || (cat.inclusions?.length ?? 0) > 0;
}

/**
 * A square crop of the poster. Square regardless of the file's own proportions,
 * so a portrait poster and a landscape one produce rows of the same height and
 * the list stays scannable.
 */
function PosterThumb({
  cat,
  onOpen,
  className = '',
}: {
  cat: any;
  onOpen: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={e => {
        // The row's label overlay also answers clicks in this area, so the
        // poster has to keep its own from selecting the option.
        e.stopPropagation();
        onOpen();
      }}
      aria-label={`View ${cat.name} inclusions`}
      className={`w-16 h-16 sm:w-24 sm:h-24 relative shrink-0 rounded-control overflow-hidden border border-white/10 bg-black/40 group/thumb ${className}`}
    >
      <img
        src={cat.imageUrl}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover"
      />
      {/* Always visible, not hover-only: touch has no hover, and this is the
          only cue that the thumbnail opens something. On a phone it is also
          the only way to the inclusions, so it is sized to be seen. */}
      <span className="absolute bottom-1 right-1 w-6 h-6 rounded-panel bg-black/75 ring-1 ring-white/15 flex items-center justify-center text-white group-hover/thumb:bg-accent-orange transition-colors">
        <Maximize2 size={12} aria-hidden="true" />
      </span>
    </button>
  );
}

function ViewInclusionsButton({
  name,
  onOpen,
  className = '',
}: {
  name: string;
  onOpen: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={e => {
        e.preventDefault();
        e.stopPropagation();
        onOpen();
      }}
      aria-label={`View ${name} inclusions`}
      className={`site-link self-start text-xs py-2 pr-2 ${className}`}
    >
      View Inclusions
    </button>
  );
}

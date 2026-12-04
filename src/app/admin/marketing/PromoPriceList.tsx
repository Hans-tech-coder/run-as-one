import FieldError from '@/components/ui/FieldError';
import { isCouple, unitPrice } from '@/lib/category-group';
import { categoryPriceField, categorySeatsField } from '@/lib/discount';
import { formatPesos } from '@/lib/money';

export type PromoCategoryOption = {
  id: string;
  name: string;
  distance: string;
  /** Centavos per runner; read through `unitPrice`. */
  price: number;
  groupSize: number;
};

/**
 * The price list of a CATEGORY_PRICE promotion, in the marketing form.
 *
 * A row per option: its own price on the left and the box for the promotion's
 * price on the right, so the pair reads the way a runner will meet it on the
 * event page: struck through, then lower. Blank is a real answer and the
 * commonest one, since an early bird on the 10K should not oblige anyone to
 * invent a number for the 5K.
 *
 * Every box carries its own inline error, keyed by category the same way the
 * route refuses it, because "that price is not lower" is a fact about one
 * option and a message at the top of five identical inputs names none of them.
 *
 * A couple category is priced here as the couple pays it, for both runners
 * (lib/category-group.ts); its seats stay counted in runners, like every cap.
 * Vouchers leave it disabled: one is for one runner, and a couple is two.
 */
export default function PromoPriceList({
  hasEvent,
  categories,
  prices,
  limits,
  claimed,
  showLimits,
  automatic,
  errorFor,
  onPrice,
  onLimit,
}: {
  hasEvent: boolean;
  categories: PromoCategoryOption[];
  prices: Record<string, string>;
  limits: Record<string, string>;
  /** Runners already at this promotion's price, per category, while editing. */
  claimed: ReadonlyMap<string, number>;
  /** Whether the runner-seat boxes are drawn. Never for vouchers. */
  showLimits: boolean;
  automatic: boolean;
  errorFor: (field: string) => string | undefined;
  onPrice: (categoryId: string, value: string) => void;
  onLimit: (categoryId: string, value: string) => void;
}) {
  return (
    <div className="form-group">
      <span className="form-label">Promotion Prices</span>

      {!hasEvent ? (
        /* Not an error — nothing has been submitted — but the panel
           cannot be drawn without a race, and naming the control
           that unblocks it beats an empty box. */
        <p className="m-0 text-xs text-secondary">
          Pick the event above first. Prices belong to its categories, so this kind of
          promotion is always for one race.
        </p>
      ) : categories.length === 0 ? (
        <p className="m-0 text-xs text-secondary">
          That event has no categories yet. Add them on the event first, then come back
          and price them.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {categories.map(category => {
            const field = categoryPriceField(category.id);
            const seatField = categorySeatsField(category.id);
            const couple = isCouple(category);
            const unusable = couple && !showLimits && !automatic;
            const typed = unusable ? '' : prices[category.id] ?? '';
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
                    {couple && (
                      <span className="shrink-0 rounded-chip bg-[var(--ink-10)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-secondary">
                        Couple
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
                    <span className="dash-phone-only">{couple ? 'Couple Price' : 'List Price'} </span>
                    <span className={typed.trim() ? 'line-through' : ''}>
                      &#8369;{formatPesos(unitPrice(category))}
                    </span>
                  </span>
                  {/* `contents` on a desktop, so the box stays a
                      flex item of the row; a captioned column on a
                      phone. The caption is for the eye — the label
                      is still what a screen reader hears. */}
                  <span className="contents max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:min-w-0">
                    <span className="dash-phone-only text-xs text-secondary" aria-hidden="true">
                      {couple ? 'Couple Promotion Price' : 'Promotion Price'}
                    </span>
                    <label className="sr-only" htmlFor={`promo-price-${category.id}`}>
                      {couple ? `Couple promotion price for ${category.name}, for both runners` : `Promotion price for ${category.name}`}
                    </label>
                    <input
                      id={`promo-price-${category.id}`}
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      className="form-input w-32 shrink-0 max-sm:w-full"
                      placeholder="Keep price"
                      disabled={unusable}
                      aria-describedby={unusable ? `promo-price-${category.id}-hint` : undefined}
                      aria-invalid={errorFor(field) ? true : undefined}
                      value={typed}
                      onChange={e => onPrice(category.id, e.target.value)}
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
                  {showLimits && (
                    <>
                      <span className="contents max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:min-w-0">
                        <span className="dash-phone-only text-xs text-secondary" aria-hidden="true">
                          {couple ? 'Runner Seats' : 'Runners at It'}
                        </span>
                        <label
                          className="sr-only"
                          htmlFor={`promo-seats-${category.id}`}
                        >
                          {couple
                            ? `Runner seats at the ${category.name} promotion price, two per couple`
                            : `How many runners get the ${category.name} promotion price`}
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
                          value={limits[category.id] ?? ''}
                          onChange={e => onLimit(category.id, e.target.value)}
                        />
                      </span>
                    </>
                  )}
                </div>
                {unusable && (
                  <p id={`promo-price-${category.id}-hint`} className="m-0 mt-1 text-xs text-secondary">
                    A voucher covers one runner, so a couple cannot use it.
                  </p>
                )}
                {/* The seats already taken, so an organizer
                    editing a live promotion can see what raising
                    or lowering the cap would mean. Silent until
                    somebody has actually claimed one. */}
                {showLimits && (claimed.get(category.id) ?? 0) > 0 && (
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
            {automatic
              ? ' Runners see the old price struck through and the new one beside it, both on the event page and while they register.'
              : ' Runners who enter the code pay the new price for that category.'}
            {showLimits
              ? ' The second box is how many runners may take that price — leave it blank for no limit. It counts runners, not orders, so a group of three takes three.'
              : ''}
            {categories.some(isCouple) && (showLimits || automatic)
              ? ` A couple category takes the couple price, for both runners.${
                  showLimits ? ' Its second box counts runner seats, two per couple, so it has to be even.' : ''
                }`
              : ''}
          </p>
        </div>
      )}
    </div>
  );
}

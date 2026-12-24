"use client";

import React from "react";
import { coupleOf, unitPrice } from "@/lib/category-group";
import { formatPesos } from "@/lib/money";
import { chargedRunnerPrice, type AppliedDiscount } from "@/lib/discount";
import { discountParts } from "@/lib/promo-winner";
import { PriceCountdownLine, RenewedPriceNotice } from "./PriceLockNotices";
import type { PriceCountdown, PriceNotice } from "./usePriceLock";

/**
 * The order summary both registration wizards show beside the form.
 *
 * One component so the PayMongo and bank-transfer wizards cannot disagree
 * about how a price reads. Each runner is one row — who, which distance, what
 * they pay — with the list price struck underneath only when it differs, so
 * the column of bold numbers on the right is the column that adds up. A couple
 * is one row at the couple price.
 *
 * It also carries the price lock's countdown, under the promotion it is about,
 * and the notice when a renewal moved the total (usePriceLock.ts): the summary
 * is the one panel every step shows.
 */
export default function OrderSummary({
  categories,
  participants,
  discount,
  sizeUpcharge,
  addOnLines = [],
  deliveryFee,
  platformFee,
  waivedPlatformFee,
  transactionFee,
  totalAmount,
  countdown = null,
  announcement = "",
  priceNotice = null,
  onDismissPriceNotice,
  children,
  multiCategory = false,
}: {
  categories: { id: string; name: string; price: number; groupSize: number }[];
  participants: { id: number | string; categoryId: string }[];
  discount: AppliedDiscount | null | undefined;
  sizeUpcharge: number;
  /**
   * One line per runner per add-on (useAddOnTotals.ts). Listed apart from the
   * runners and below the promotions, since no promotion touches them (D5).
   */
  addOnLines?: { key: string; label: string; amount: number }[];
  /** Null when the order is not being delivered. */
  deliveryFee: { amount: number; label: string } | null;
  platformFee: number;
  /** The fee a pacer code waived, or null when nothing was waived. */
  waivedPlatformFee: number | null;
  /** Null when no transaction fee applies (yet). */
  transactionFee: number | null;
  totalAmount: number;
  /** The price lock's countdown, or null when none is shown (D2). */
  countdown?: PriceCountdown | null;
  /** The one line a screen reader hears about the countdown. */
  announcement?: string;
  /** A renewal that moved the total, until dismissed. */
  priceNotice?: PriceNotice | null;
  onDismissPriceNotice?: () => void;
  /** A note under the total, such as how the order is paid. */
  children?: React.ReactNode;
  /**
   * One runner in several categories (lib/multi-category.ts): each line is a
   * category of the same person, so it is named by the category, not "Runner n".
   */
  multiCategory?: boolean;
}) {
  const parts = discountParts(discount);
  const freeRunners = new Set(parts.flatMap((part) => part.freeRunners));
  // One price for two people is one line: each runner's half is the arithmetic
  // underneath, not a price anybody was quoted.
  const couple = coupleOf(participants.map((p) => categories.find((c) => c.id === p.categoryId)));
  const coupleCharged = couple
    ? participants.reduce((sum, _p, idx) => sum + chargedRunnerPrice(discount, idx, couple.price), 0)
    : 0;

  // Two of one category are one line, "RNR 2026 × 2", at what both cost.
  const lines = participants.map((p, idx) => ({ ...p, rows: [idx] }));
  const summaryLines = !multiCategory
    ? lines
    : lines.reduce<typeof lines>((merged, line) => {
        const same = merged.find((m) => m.categoryId && m.categoryId === line.categoryId);
        if (same) same.rows.push(...line.rows);
        else merged.push(line);
        return merged;
      }, []);

  return (
    <div className="order-summary mt-6 bg-black/40 rounded-panel p-4 sm:p-6 border border-white/5">
      <h4 className="mb-4 text-white font-bold tracking-wide uppercase text-sm">
        Order Summary
      </h4>

      <div className="flex flex-col gap-3">
        {couple && (
          <div className="flex justify-between items-start gap-3 text-sm">
            <div className="min-w-0">
              <div className="text-white">Couple (2 Runners)</div>
              <div className="text-xs text-secondary truncate">{couple.name}</div>
            </div>
            <div className="text-right whitespace-nowrap">
              <div className="font-semibold text-white">₱{formatPesos(coupleCharged)}</div>
              {coupleCharged < unitPrice(couple) && (
                <div className="text-xs text-secondary line-through">
                  ₱{formatPesos(unitPrice(couple))}
                </div>
              )}
            </div>
          </div>
        )}
        {!couple && summaryLines.map((p) => {
          const { rows } = p;
          const cat = categories.find((c) => c.id === p.categoryId);
          // A sale is a price, not a deduction (AppliedDiscount.pricedIn in
          // lib/discount.ts): the runner's line already says what they pay.
          const charged = cat
            ? rows.reduce((sum, idx) => sum + chargedRunnerPrice(discount, idx, cat.price), 0)
            : 0;
          const listed = cat ? cat.price * rows.length : 0;
          return (
            <div key={p.id} className="flex justify-between items-start gap-3 text-sm">
              <div className="min-w-0">
                <div className="text-white flex items-center gap-2">
                  {multiCategory
                    ? cat ? `${cat.name}${rows.length > 1 ? ` × ${rows.length}` : ""}` : "No category yet"
                    : `Runner ${rows[0] + 1}`}
                  {/* Which person the group deal made free, on their own row,
                      so the deduction below lands on someone visible. */}
                  {rows.every((idx) => freeRunners.has(idx)) && (
                    <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-400 bg-emerald-400/10 rounded-chip px-1.5 py-0.5">
                      Free
                    </span>
                  )}
                </div>
                {!multiCategory && (
                  <div className="text-xs text-secondary truncate">
                    {cat ? cat.name : "No category yet"}
                  </div>
                )}
              </div>
              <div className="text-right whitespace-nowrap">
                <div className="font-semibold text-white">
                  {cat ? `₱${formatPesos(charged)}` : <span className="text-secondary">—</span>}
                </div>
                {cat && charged < listed && (
                  <div className="text-xs text-secondary line-through">
                    ₱{formatPesos(listed)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {parts.length > 0 && (
        <div className="flex flex-col gap-3 mt-4 pt-4 border-t border-white/5">
          {parts.map((part) => (
            <div key={part.code} className="flex justify-between items-start gap-3 text-sm">
              <div className="min-w-0">
                <div className="text-white font-medium break-words">{part.code}</div>
                <div className="text-xs text-secondary">
                  {part.label}
                  <AppliedToNote part={part} categories={categories} participants={participants} coupleOrder={couple !== null} />
                </div>
              </div>
              {/* A priced-in promotion is named but not subtracted again: the
                  runner rows above already carry it, and a second −₱ would
                  read as a discount they are getting twice. */}
              <span className="font-semibold text-emerald-400 whitespace-nowrap">
                {promotionAmount(part, categories, participants)}
              </span>
            </div>
          ))}
        </div>
      )}

      {addOnLines.length > 0 && (
        <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-white/5 text-sm">
          <div className="text-xs font-bold uppercase tracking-wide text-secondary">Add-Ons</div>
          {addOnLines.map((line) => (
            <div key={line.key} className="flex justify-between items-start gap-3">
              <span className="text-white min-w-0 break-words">{line.label}</span>
              <span className="text-white whitespace-nowrap">₱{formatPesos(line.amount)}</span>
            </div>
          ))}
        </div>
      )}

      <PriceCountdownLine countdown={countdown} announcement={announcement} />

      <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-white/5 text-sm">
        {sizeUpcharge > 0 && (
          <FeeLine label="Large Size Surcharge (4XL+)" amount={sizeUpcharge} />
        )}
        {deliveryFee && (
          <FeeLine
            label={`Delivery Fee${deliveryFee.label ? ` (${deliveryFee.label})` : ""}`}
            amount={deliveryFee.amount}
          />
        )}
        <div className="flex justify-between items-center gap-3">
          <span className="text-secondary">Platform Fee</span>
          {/* A waived fee is shown struck through rather than simply absent:
              the pacer was told the fee was covered, so the line that says so
              has to be visible. */}
          {waivedPlatformFee !== null ? (
            <span className="whitespace-nowrap">
              <span className="text-secondary/60 line-through text-xs mr-1.5">
                ₱{formatPesos(waivedPlatformFee)}
              </span>
              <span className="font-semibold text-emerald-400">₱0.00</span>
            </span>
          ) : (
            <span className="text-white">₱{formatPesos(platformFee)}</span>
          )}
        </div>
        {transactionFee !== null && (
          <FeeLine label="Transaction Fee" amount={transactionFee} />
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-white/10">
        <div className="flex justify-between items-center">
          <strong className="text-white uppercase tracking-wider text-sm">
            Total
          </strong>
          <strong className="text-accent-orange text-2xl font-bold">
            ₱{formatPesos(totalAmount)}
          </strong>
        </div>
        {discount && discount.amount > 0 && (
          <div className="text-right text-xs text-emerald-400 mt-0.5">
            You save ₱{formatPesos(discount.amount)}
          </div>
        )}
        {priceNotice && onDismissPriceNotice && (
          <RenewedPriceNotice notice={priceNotice} onDismiss={onDismissPriceNotice} />
        )}
      </div>
      {children}
    </div>
  );
}

function FeeLine({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="flex justify-between items-center gap-3">
      <span className="text-secondary">{label}</span>
      <span className="text-white whitespace-nowrap">₱{formatPesos(amount)}</span>
    </div>
  );
}

/**
 * The right-hand figure of a promotion line: the deduction it makes, or
 * "Included" when the runner rows already carry all of it.
 */
function promotionAmount(
  part: AppliedDiscount,
  categories: { id: string; price: number }[],
  participants: { categoryId: string }[],
): string {
  if (!part.pricedIn) return "−₱" + formatPesos(part.amount);
  const inPrices = participants.reduce((sum, p, idx) => {
    const cat = categories.find((c) => c.id === p.categoryId);
    const sale = part.salePriceByRunner[idx];
    return cat && sale !== null ? sum + (cat.price - sale) : sum;
  }, 0);
  return part.amount > inPrices ? "−₱" + formatPesos(part.amount - inPrices) : "Included";
}

/**
 * Who a per-runner percentage or fixed promotion landed on, when that is not
 * simply everyone on the order. Never on a couple, which is discounted whole.
 */
function AppliedToNote({
  part,
  categories,
  participants,
  coupleOrder,
}: {
  part: AppliedDiscount;
  categories: { id: string; name: string }[];
  participants: { categoryId: string }[];
  coupleOrder: boolean;
}) {
  if (
    coupleOrder ||
    (part.type !== "PERCENTAGE" &&
      part.type !== "FIXED" &&
      !(part.type === "CATEGORY_PRICE" && part.usageLimit === 1))
  ) {
    return null;
  }
  const discounted = part.salePriceByRunner
    .map((price, i) => (price !== null ? i : -1))
    .filter((i) => i !== -1);
  if (discounted.length === 0) return null;
  if (part.usageLimit === 1) {
    const idx = discounted[0];
    const cat = categories.find((c) => c.id === participants[idx]?.categoryId);
    return <> · Runner {idx + 1}{cat ? ` (${cat.name})` : ""}</>;
  }
  if (discounted.length < participants.length) {
    return (
      <span className="block mt-0.5">
        Applied to {discounted.length} of your {participants.length} runners —
        only {discounted.length} discounted places were left.
      </span>
    );
  }
  return null;
}

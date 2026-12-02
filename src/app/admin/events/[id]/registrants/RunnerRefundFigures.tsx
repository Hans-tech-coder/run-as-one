"use client";

/**
 * The refund modal's figures: what goes back to the runner, and what is kept
 * with why. Split out of `RunnerRefundModal.tsx` for size. A couple reads as
 * one entry at the couple total (COUPLE_CATEGORY_PLAN.md D11).
 */

import React from 'react';
import { formatPesos } from '@/lib/money';
import type { RefundQuote } from '@/lib/refund';

function Row({ label, centavos, strong }: { label: string; centavos: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 text-sm ${strong ? 'font-semibold text-primary' : 'text-[var(--ink-85)]'}`}>
      <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
      <span className="shrink-0 tabular-nums">₱{formatPesos(centavos)}</span>
    </div>
  );
}

export default function RefundFigures({
  quote,
  entry,
  total,
  kept,
  promos,
  couple,
}: {
  quote: RefundQuote;
  entry: number;
  total: number;
  kept: number;
  promos: { code: string; returns: boolean }[];
  couple: boolean;
}) {
  const who = couple ? 'this couple' : 'this runner';
  return (
    <>
      <section className="space-y-2 rounded-panel border border-[var(--dash-border)] bg-[var(--dash-sunken)] px-4 py-3">
        <h4 className="m-0 text-sm font-semibold text-primary">{couple ? 'Refunded to the Couple' : 'Refunded to the Runner'}</h4>
        <Row label={quote.freeEntry ? 'Entry (Free Seat)' : couple ? 'Couple Entry as Paid' : 'Entry as Paid'} centavos={entry} />
        {quote.addOnOrganizerAmount > 0 && <Row label="Add-Ons Sold by the Organizer" centavos={quote.addOnOrganizerAmount} />}
        {quote.addOnRunAsOneAmount > 0 && <Row label="Add-Ons Sold by Run As One" centavos={quote.addOnRunAsOneAmount} />}
        <Row label="Total Refund" centavos={total} strong />
      </section>

      <section className="space-y-2 rounded-panel border border-[var(--dash-border)] px-4 py-3">
        <h4 className="m-0 text-sm font-semibold text-primary">Not Returned</h4>
        <Row label="Platform Fee" centavos={quote.keptAdminFee} />
        {quote.keptDeliveryFee > 0 && <Row label="Delivery Fee" centavos={quote.keptDeliveryFee} />}
        {quote.keptTransactionFee > 0 && <Row label="Transaction Fee" centavos={quote.keptTransactionFee} />}
        {kept > 0 && <Row label="Stays with the Organizer" centavos={kept} />}
        {promos.map(promo => (
          <p key={promo.code} className="m-0 text-xs text-[var(--text-muted)] [overflow-wrap:anywhere]">
            {promo.returns
              ? `Promo ${promo.code} is still active, so what ${who} used goes back.`
              : `Promo ${promo.code} is no longer active, so nothing goes back to it.`}
          </p>
        ))}
      </section>
    </>
  );
}

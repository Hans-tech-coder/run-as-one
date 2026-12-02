import React, { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { can, getActor, requireTeamActor } from '@/lib/actor';
import { formatEventDay, formatEventDayShort, formatEventInstant } from '@/lib/event-schedule';
import { formatPesos } from '@/lib/money';
import { readRemittanceStatementPage } from '@/lib/remittance-statement-store';
import {
  SETTLEMENT_KIND_LABELS,
  statementHeaderLabel,
  type RemittanceSettlementKind,
  type RemittanceStatementBalanceState,
  type RemittanceStatementV1,
} from '@/lib/remittance-statement';
import { formatSignedPesos, remittanceMethodLabel } from '@/lib/settlement';
import { SITE_NAME } from '@/lib/site-contact';
import { getContactEmail } from '@/lib/site-settings';
import { RunAsOneLogo } from '@/components/RunAsOneLogo';
import DashboardHeader from '@/app/admin/DashboardHeader';
import AdminNotFound from '@/app/admin/AdminNotFound';
import PrintableStatement, { PrintStatementButton } from './PrintableStatement';

const loadStatementPage = cache(
  async (eventId: string, remittanceId: string) => {
    const actor = await getActor();
    if (!actor || !can(actor, 'remittance:manage', { organizerId: actor.orgId })) {
      return null;
    }
    return readRemittanceStatementPage(actor, eventId, remittanceId);
  },
);

function pdfDocumentTitle(
  statement: RemittanceStatementV1,
  { isVoided, frozen }: { isVoided: boolean; frozen: boolean },
): string {
  if (isVoided) {
    return `${statement.event.title} — Remittance Statement (Payout ${statement.payoutNumber} - VOIDED)`;
  }
  const kindText =
    statement.settlementKind === 'FULL_SETTLEMENT'
      ? 'Full Settlement'
      : statement.settlementKind === 'PARTIAL_PAYOUT'
        ? `Partial Payout ${statement.payoutNumber}`
        : statement.settlementKind === 'FINAL_SETTLEMENT'
          ? `Final Settlement - Payout ${statement.payoutNumber}`
          : `Advance Payout ${statement.payoutNumber}`;
  return frozen
    ? `${statement.event.title} — Remittance Statement (${kindText})`
    : `${statement.event.title} — Remittance Statement (${kindText} - Current Figures)`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ eventId: string; remittanceId: string }>;
}): Promise<Metadata> {
  const { eventId, remittanceId } = await params;
  const read = await loadStatementPage(eventId, remittanceId);
  if (!read || read.kind !== 'ok') {
    return { title: `Remittance Statement | ${SITE_NAME} Admin` };
  }
  return {
    title: pdfDocumentTitle(read.statement, {
      isVoided: read.remittance.status === 'VOIDED',
      frozen: read.frozen,
    }),
  };
}

const SETTLEMENT_NOT_FOUND = {
  title: 'Event Not Found',
  heading: 'Event Not Found',
  body: 'The link may be an old one, or the event may have been deleted. The other settlements are where you left them.',
  homeHref: '/admin/remittances',
  homeLabel: 'Back to Remittances',
};

const BALANCE_AFTER_LABELS: Record<RemittanceStatementBalanceState, string> = {
  DUE: 'Remaining Balance Due After This Payout',
  SETTLED: 'Balance After This Payout (Fully Settled)',
  OVERPAID: 'Balance After This Payout (Overpaid)',
};

const PILL_TONES: Record<RemittanceSettlementKind, 'is-settled' | 'is-partial' | 'is-overpaid'> = {
  FULL_SETTLEMENT: 'is-settled',
  FINAL_SETTLEMENT: 'is-settled',
  PARTIAL_PAYOUT: 'is-partial',
  OVERPAID: 'is-overpaid',
};

function balanceSummaryCopy(statement: RemittanceStatementV1): {
  tone: 'is-settled' | 'is-partial' | 'is-overpaid' | '';
  label: string;
  note: string;
} {
  switch (statement.settlementKind) {
    case 'FULL_SETTLEMENT':
      return {
        tone: 'is-settled',
        label: 'Remaining Balance (Fully Settled)',
        note: 'Covers 100% of confirmed orders as of this statement.',
      };
    case 'FINAL_SETTLEMENT':
      return {
        tone: 'is-settled',
        label: 'Remaining Balance (Final Settlement)',
        note: 'Completes the balance after earlier partial payout(s).',
      };
    case 'PARTIAL_PAYOUT':
      if (statement.computation.balanceAfter === 0) {
        return {
          tone: 'is-partial',
          label: 'Current Balance as of This Cutoff',
          note: 'Settled up to this cutoff — subsequent registrations will be remitted separately.',
        };
      }
      return {
        tone: 'is-partial',
        label: 'Remaining Balance Still Due',
        note: 'To be settled in a subsequent payout.',
      };
    case 'OVERPAID':
      return {
        tone: 'is-overpaid',
        label: 'Advance / Overpaid Balance',
        note: 'Remitted ahead of pending validations or post-payout refunds.',
      };
  }
}

/**
 * Printable Remittance Statement for one recorded payout (`REMITTANCE_STATEMENT_PLAN.md` Batch 3).
 */
export default async function RemittanceStatementPage({
  params,
}: {
  params: Promise<{ eventId: string; remittanceId: string }>;
}) {
  const actor = await requireTeamActor();
  if (!can(actor, 'remittance:manage', { organizerId: actor.orgId })) {
    notFound();
  }

  const { eventId, remittanceId } = await params;
  const [read, contactEmail] = await Promise.all([
    loadStatementPage(eventId, remittanceId),
    getContactEmail(),
  ]);

  if (!read || read.kind === 'event-not-found') {
    return <AdminNotFound {...SETTLEMENT_NOT_FOUND} />;
  }

  const settlementHref = `/admin/remittances/${read.kind === 'statement-not-found' ? read.eventId : eventId}`;
  if (read.kind === 'statement-not-found') {
    return (
      <AdminNotFound
        title="Statement Not Found"
        heading="Statement Not Found"
        body="Only recorded payouts carry a remittance statement. Returns are netted inside the next payout's statement."
        homeHref={settlementHref}
        homeLabel="Back to Event Settlement"
      />
    );
  }

  const { frozen, statement, remittance } = read;
  const isVoided = remittance.status === 'VOIDED';
  const asOfLabel = formatEventInstant(new Date(statement.figuresAsOf));
  const headerKindLabel = statementHeaderLabel(statement);
  const pillClass = isVoided ? 'is-voided' : PILL_TONES[statement.settlementKind];
  const pillText = isVoided ? `Voided · Payout ${statement.payoutNumber}` : headerKindLabel;
  const summary = balanceSummaryCopy(statement);

  const entriesGrossAfterPricedPromos =
    statement.entries.subtotal + (statement.entries.shirtUpcharge?.amount ?? 0);
  const pricedInSavings = statement.entries.listSubtotal - entriesGrossAfterPricedPromos;

  const hasAdjustments =
    statement.adjustments.categoryChanges !== null ||
    statement.adjustments.deliverySwitches !== null ||
    statement.adjustments.runnerRefunds !== null ||
    statement.adjustments.reconcilingAdjustment !== 0;

  const hasOrganizerAddOns =
    statement.organizerAddOns.rows.length > 0 || statement.organizerAddOns.unitemizedAmount !== 0;

  const hasPreviousActivity =
    statement.computation.previousRemittances.length > 0 ||
    statement.computation.previousRemitted !== 0 ||
    statement.computation.organizerPaidRefunds > 0;

  const previousPayoutsLabel =
    !frozen && statement.computation.includesLaterPayouts
      ? 'Less Other Payouts (Net of Returns)'
      : 'Less Previous Payouts (Net of Returns)';

  const thisPayoutLabel = isVoided
    ? `This Payout (Payout ${statement.payoutNumber} — Voided)`
    : statement.settlementKind === 'FULL_SETTLEMENT'
      ? 'Less This Payout (Full Settlement)'
      : `Less This Payout (${SETTLEMENT_KIND_LABELS[statement.settlementKind]} · Payout ${statement.payoutNumber})`;

  const renderSheet = (titleId: string) => (
    <article className="statement-sheet" aria-labelledby={titleId}>
      <header className="statement-sheet-head">
        <div>
          <RunAsOneLogo className="statement-sheet-logo" />
          <p className="statement-sheet-eyebrow">{SITE_NAME}</p>
          <h1 id={titleId}>Remittance Statement</h1>
          <p className="statement-sheet-subtitle">
            <strong>{statement.event.title}</strong> &middot; {formatEventDay(statement.event.date)}
            {statement.event.clientName ? ` · Prepared for ${statement.event.clientName}` : ''}
          </p>
        </div>
        <div className="statement-sheet-meta">
          <span className={`statement-kind-pill ${pillClass}`}>{pillText}</span>
          <div>Figures as of {asOfLabel}</div>
        </div>
      </header>

      {isVoided && (
        <div className="statement-banner is-voided" role="status">
          <span className="statement-banner-stamp">VOIDED</span>
          This payout was voided
          {remittance.voidedAt ? ` on ${formatEventInstant(new Date(remittance.voidedAt))}` : ''}
          {remittance.voidReason ? `: ${remittance.voidReason}` : '.'}
        </div>
      )}

      {!frozen && (
        <div className="statement-banner is-live" role="note">
          <strong>Current Statement:</strong> Generated on {asOfLabel} from current figures — not frozen at the time of payout.
        </div>
      )}

      {!isVoided && (
        <div className="statement-summary-strip">
          <div className="statement-summary-card">
            <span className="statement-summary-label">
              {statement.settlementKind === 'FULL_SETTLEMENT'
                ? 'This Payout · Full Settlement'
                : `This Payout · ${headerKindLabel}`}
            </span>
            <span className="statement-summary-value">₱{formatPesos(remittance.amount)}</span>
            <span className="statement-summary-note">
              Sent {formatEventDay(remittance.paidOn)} via {remittanceMethodLabel(remittance.method)}
            </span>
          </div>
          <div className={`statement-summary-card ${summary.tone}`}>
            <span className="statement-summary-label">{summary.label}</span>
            <span className="statement-summary-value">
              {formatSignedPesos(statement.computation.balanceAfter)}
            </span>
            <span className="statement-summary-note">{summary.note}</span>
          </div>
        </div>
      )}

      <section className="statement-section">
        <h2>Payout Details</h2>
        <div className="statement-details-grid">
          <div>
            <span className="statement-detail-label">Settlement Type</span>
            <span className="statement-detail-value">
              {isVoided ? 'Voided Payout' : SETTLEMENT_KIND_LABELS[statement.settlementKind]}
            </span>
          </div>
          <div>
            <span className="statement-detail-label">Paid On</span>
            <span className="statement-detail-value">{formatEventDay(remittance.paidOn)}</span>
          </div>
          <div>
            <span className="statement-detail-label">Payment Method</span>
            <span className="statement-detail-value">{remittanceMethodLabel(remittance.method)}</span>
          </div>
          <div>
            <span className="statement-detail-label">Reference Number</span>
            <span className="statement-detail-value">{remittance.reference ?? '—'}</span>
          </div>
          {remittance.note && (
            <div className="statement-detail-full">
              <span className="statement-detail-label">Note</span>
              <span className="statement-detail-value">{remittance.note}</span>
            </div>
          )}
        </div>
      </section>

      <section className="statement-section">
        <h2>Race Entries by Category</h2>
        {statement.entries.rows.length === 0 ? (
          <p className="statement-empty-note">No paid race entries recorded as of this statement.</p>
        ) : (
          <>
            <table className="statement-table">
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col" className="is-num">Price</th>
                  <th scope="col" className="is-num">Runners</th>
                  <th scope="col" className="is-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {statement.entries.rows.map(row => (
                  <tr key={row.key}>
                    <td>
                      {row.label}
                      {row.drifted ? ' *' : ''}
                    </td>
                    <td className="is-num is-meta" data-label="Price">
                      ₱{formatPesos(row.unitPrice)}
                    </td>
                    <td className="is-num is-meta" data-label="Runners">
                      {row.runners.toLocaleString('en-US')}
                    </td>
                    <td className="is-num">₱{formatPesos(row.amount)}</td>
                  </tr>
                ))}
                {statement.entries.shirtUpcharge && (
                  <tr>
                    <td>Large Shirt Size Upcharge (4XL+)</td>
                    <td className="is-num is-meta" data-label="Price">
                      ₱{formatPesos(statement.entries.shirtUpcharge.unitPrice)}
                    </td>
                    <td className="is-num is-meta" data-label="Runners">
                      {statement.entries.shirtUpcharge.runners.toLocaleString('en-US')}
                    </td>
                    <td className="is-num">₱{formatPesos(statement.entries.shirtUpcharge.amount)}</td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total Race Entries ({statement.entries.totalRunners.toLocaleString('en-US')} Runners)</td>
                  <td className="is-spacer" />
                  <td className="is-num is-spacer">{statement.entries.totalRunners.toLocaleString('en-US')}</td>
                  <td className="is-num">₱{formatPesos(entriesGrossAfterPricedPromos)}</td>
                </tr>
                <tr className="is-sub">
                  <td>Entries at List Price (Incl. Shirt Upcharges)</td>
                  <td className="is-spacer" />
                  <td className="is-spacer" />
                  <td className="is-num">₱{formatPesos(statement.entries.listSubtotal)}</td>
                </tr>
                {pricedInSavings > 0 && (
                  <tr className="is-sub">
                    <td>Less Priced-In Promotions &amp; Complimentary Seats</td>
                    <td className="is-spacer" />
                    <td className="is-spacer" />
                    <td className="is-num">{formatSignedPesos(-pricedInSavings)}</td>
                  </tr>
                )}
              </tfoot>
            </table>
            {statement.entries.hasDriftedRow && (
              <p className="statement-footnote">
                * Price recovered from the order total (category price edited after sale).
              </p>
            )}
          </>
        )}
      </section>

      {statement.discounts.rows.length > 0 && (
        <section className="statement-section">
          <h2>Order-Level Discounts</h2>
          <table className="statement-table">
            <thead>
              <tr>
                <th scope="col">Promo Code</th>
                <th scope="col">Kind</th>
                <th scope="col" className="is-num">Orders</th>
                <th scope="col" className="is-num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {statement.discounts.rows.map(row => (
                <tr key={`${row.discountType ?? 'PROMO'}:${row.code}`}>
                  <td>{row.code}</td>
                  <td className="is-meta" data-label="Kind">{row.kindLabel}</td>
                  <td className="is-num is-meta" data-label="Orders">
                    {row.orders.toLocaleString('en-US')}
                  </td>
                  <td className="is-num">{formatSignedPesos(-row.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total Order-Level Discounts</td>
                <td className="is-spacer" />
                <td className="is-spacer" />
                <td className="is-num">{formatSignedPesos(-statement.discounts.total)}</td>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {hasOrganizerAddOns && (
        <section className="statement-section">
          <h2>Add-Ons Sold by the Organizer</h2>
          <table className="statement-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col" className="is-num">Unit Price</th>
                <th scope="col" className="is-num">Qty</th>
                <th scope="col" className="is-num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {statement.organizerAddOns.rows.map(row => (
                <tr key={`${row.name}:${row.unitPrice}`}>
                  <td>{row.name}</td>
                  <td className="is-num is-meta" data-label="Unit Price">
                    ₱{formatPesos(row.unitPrice)}
                  </td>
                  <td className="is-num is-meta" data-label="Qty">
                    {row.quantity.toLocaleString('en-US')}
                  </td>
                  <td className="is-num">₱{formatPesos(row.amount)}</td>
                </tr>
              ))}
              {statement.organizerAddOns.unitemizedAmount !== 0 && (
                <tr>
                  <td>Add-On Lines Not Itemised</td>
                  <td className="is-num is-meta" data-label="Unit Price">—</td>
                  <td className="is-num is-meta" data-label="Qty">—</td>
                  <td className="is-num">{formatSignedPesos(statement.organizerAddOns.unitemizedAmount)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <td>Total Organizer Add-Ons</td>
                <td className="is-spacer" />
                <td className="is-spacer" />
                <td className="is-num">₱{formatPesos(statement.organizerAddOns.total)}</td>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      <section className="statement-section">
        <h2>Delivery Fees</h2>
        {statement.delivery.rows.length === 0 ? (
          <p className="statement-empty-note">No paid delivery fees (₱0.00).</p>
        ) : (
          <table className="statement-table">
            <thead>
              <tr>
                <th scope="col">Delivery Tier</th>
                <th scope="col" className="is-num">Orders</th>
                <th scope="col" className="is-num">Addresses</th>
                <th scope="col" className="is-num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {statement.delivery.rows.map(row => (
                <tr key={row.zone}>
                  <td>{row.label}</td>
                  <td className="is-num is-meta" data-label="Orders">
                    {row.orders.toLocaleString('en-US')}
                  </td>
                  <td className="is-num is-meta" data-label="Addresses">
                    {row.addresses.toLocaleString('en-US')}
                  </td>
                  <td className="is-num">₱{formatPesos(row.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total Delivery Fees</td>
                <td className="is-num is-spacer">{statement.delivery.totalOrders.toLocaleString('en-US')}</td>
                <td className="is-num is-spacer">{statement.delivery.totalAddresses.toLocaleString('en-US')}</td>
                <td className="is-num">₱{formatPesos(statement.delivery.total)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      {hasAdjustments && (
        <section className="statement-section">
          <h2>Adjustments</h2>
          <dl className="statement-ledger">
            {statement.adjustments.categoryChanges && (
              <>
                <LedgerLine
                  label={`Category Changes Net (${statement.adjustments.categoryChanges.count.toLocaleString('en-US')})`}
                  value={statement.adjustments.categoryChanges.owed}
                />
                {statement.adjustments.categoryChanges.charged > 0 && (
                  <LedgerLine
                    label="Upgrades Collected"
                    value={statement.adjustments.categoryChanges.charged}
                    muted
                  />
                )}
                {statement.adjustments.categoryChanges.changeFees > 0 && (
                  <LedgerLine
                    label="Less Change Fees (Run As One)"
                    value={-statement.adjustments.categoryChanges.changeFees}
                    muted
                  />
                )}
                {statement.adjustments.categoryChanges.transactionFees > 0 && (
                  <LedgerLine
                    label="Less Online Payment Processing Fees on Upgrades"
                    value={-statement.adjustments.categoryChanges.transactionFees}
                    muted
                  />
                )}
                {statement.adjustments.categoryChanges.refunded > 0 && (
                  <LedgerLine
                    label="Less Category Change Refunds Paid"
                    value={-statement.adjustments.categoryChanges.refunded}
                    muted
                  />
                )}
                {statement.adjustments.categoryChanges.toRefund > 0 && (
                  <LedgerLine
                    label="Less Category Change Refunds Still Due"
                    value={-statement.adjustments.categoryChanges.toRefund}
                    muted
                  />
                )}
              </>
            )}
            {statement.adjustments.deliverySwitches && (
              <LedgerLine
                label={`Delivery Switches (${statement.adjustments.deliverySwitches.count.toLocaleString('en-US')})`}
                value={statement.adjustments.deliverySwitches.owed}
              />
            )}
            {statement.adjustments.runnerRefunds && (
              <>
                <LedgerLine
                  label={`Runner Refunds (${statement.adjustments.runnerRefunds.count.toLocaleString('en-US')})`}
                  value={statement.adjustments.runnerRefunds.owedImpact}
                />
                {statement.adjustments.runnerRefunds.toRefund > 0 && (
                  <LedgerLine
                    label="Of Those, Still Due to Runners"
                    value={statement.adjustments.runnerRefunds.toRefund}
                    muted
                  />
                )}
                {statement.adjustments.runnerRefunds.organizerPaid > 0 && (
                  <LedgerLine
                    label="Of Those, Paid Directly by Organizer (Netted Off Previous Payouts)"
                    value={statement.adjustments.runnerRefunds.organizerPaid}
                    muted
                  />
                )}
              </>
            )}
            {statement.adjustments.reconcilingAdjustment !== 0 && (
              <LedgerLine
                label="Price Adjustments (Reconciling)"
                value={statement.adjustments.reconcilingAdjustment}
              />
            )}
          </dl>
        </section>
      )}

      <section className="statement-section">
        <h2>Settlement Computation</h2>
        <dl className="statement-ledger">
          <LedgerLine
            label={`Collected from Runners (${statement.computation.paidOrders.toLocaleString('en-US')} Paid Orders · Incl. Runner-Paid Fees)`}
            value={statement.computation.collected}
            strong
          />
          <LedgerLine
            label={
              statement.computation.hasChangeFees
                ? 'Less Platform & Change Fees (Run As One)'
                : 'Less Platform Fee (Runner-Paid · Run As One)'
            }
            value={-statement.computation.platformFees}
          />
          {statement.computation.runAsOneAddOns > 0 && (
            <LedgerLine
              label="Less Add-Ons Sold by Run As One"
              value={-statement.computation.runAsOneAddOns}
            />
          )}
          <LedgerLine
            label="Less Online Payment Processing Fees (Runner-Paid)"
            value={-statement.computation.processingFees}
          />
          <LedgerLine
            label="Owed to Organizer"
            value={statement.computation.owed}
            strong
            rule
          />
          {hasPreviousActivity && (
            <>
              <LedgerLine
                label={previousPayoutsLabel}
                value={-statement.computation.previousRemitted}
                rule
              />
              {statement.computation.previousRemittances.map((prior, index) => (
                <LedgerLine
                  key={`${prior.paidOn}:${prior.method}:${prior.amount}:${index}`}
                  label={
                    prior.isReturn
                      ? `Returned by Organizer · ${formatEventDayShort(prior.paidOn)} (${remittanceMethodLabel(prior.method)})`
                      : `Payout${prior.payoutNumber ? ` ${prior.payoutNumber}` : ''} · ${formatEventDayShort(prior.paidOn)} (${remittanceMethodLabel(prior.method)})`
                  }
                  value={prior.isReturn ? prior.amount : -prior.amount}
                  muted
                />
              ))}
              {statement.computation.organizerPaidRefunds > 0 && (
                <LedgerLine
                  label="Organizer-Paid Runner Refunds (Netted Off Above)"
                  value={statement.computation.organizerPaidRefunds}
                  muted
                />
              )}
            </>
          )}
          <LedgerLine
            label={thisPayoutLabel}
            value={-statement.computation.thisPayout}
            strong={!isVoided}
            rule={!hasPreviousActivity}
            voided={isVoided}
          />
          <LedgerLine
            label={
              isVoided && frozen
                ? 'Balance Recorded at Time of Payout (Before Void)'
                : isVoided && !frozen
                  ? 'Current Balance (This Payout Voided)'
                  : statement.settlementKind === 'PARTIAL_PAYOUT' && statement.computation.balanceAfter === 0
                    ? 'Balance as of This Cutoff (Partial Payout — Ongoing Event)'
                    : BALANCE_AFTER_LABELS[statement.computation.balanceState]
            }
            value={
              isVoided && !frozen
                ? statement.computation.owed - statement.computation.previousRemitted
                : statement.computation.balanceAfter
            }
            strong
            doubleRule
          />
        </dl>
      </section>

      <footer className="statement-footer">
        <p>
          Covers PAID orders up to {asOfLabel}. Pending bank transfers are not included until validated.
        </p>
        <p>
          Questions about this statement? Contact {SITE_NAME} at {contactEmail}.
          {statement.remittanceShortId ? ` · Statement Ref RAO-${statement.remittanceShortId}` : ''}
        </p>
      </footer>
    </article>
  );

  return (
    <>
      <DashboardHeader
        title={`Remittance Statement · ${isVoided ? `Payout ${statement.payoutNumber} (Voided)` : headerKindLabel}`}
        crumbs={[
          { label: 'Remittances', href: '/admin/remittances' },
          { label: statement.event.title, href: settlementHref },
        ]}
        actions={<PrintStatementButton voided={isVoided} />}
      />

      <div className="admin-content">
        <div className="statement-screen-meta">
          <span>
            Recorded by {remittance.recordedByName} on {formatEventInstant(new Date(remittance.createdAt))}
          </span>
          {isVoided && remittance.voidedByName && (
            <span>
              Voided by {remittance.voidedByName}
              {remittance.voidedAt ? ` on ${formatEventInstant(new Date(remittance.voidedAt))}` : ''}
            </span>
          )}
        </div>
        <PrintableStatement
          screen={renderSheet('statement-sheet-title')}
          print={renderSheet('statement-print-title')}
        />
      </div>
    </>
  );
}

function LedgerLine({
  label,
  value,
  strong,
  muted,
  rule,
  doubleRule,
  voided,
}: {
  label: string;
  value: number;
  strong?: boolean;
  muted?: boolean;
  rule?: boolean;
  doubleRule?: boolean;
  voided?: boolean;
}) {
  return (
    <div
      className={`statement-ledger-line${rule ? ' has-rule' : ''}${doubleRule ? ' is-double-rule' : ''}${muted ? ' is-muted' : ''}${strong ? ' is-strong' : ''}${voided ? ' is-voided' : ''}`}
    >
      <dt>{label}</dt>
      <dd>{formatSignedPesos(value)}</dd>
    </div>
  );
}

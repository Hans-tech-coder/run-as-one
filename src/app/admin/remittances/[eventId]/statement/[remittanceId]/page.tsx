import React, { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { can, getActor, requireTeamActor } from '@/lib/actor';
import { formatEventInstant } from '@/lib/event-schedule';
import { readRemittanceStatementPage } from '@/lib/remittance-statement-store';
import { statementHeaderLabel, type RemittanceStatementV1 } from '@/lib/remittance-statement';
import { SITE_NAME } from '@/lib/site-contact';
import { getContactEmail } from '@/lib/site-settings';
import DashboardHeader from '@/app/admin/DashboardHeader';
import AdminNotFound from '@/app/admin/AdminNotFound';
import PrintableStatement, { PrintStatementButton } from '../PrintableStatement';
import StatementSheet, { SETTLEMENT_NOT_FOUND } from '../StatementSheet';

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


/**
 * Printable Remittance Statement for one recorded payout (`REMITTANCE_STATEMENT_PLAN.md` Batch 3).
 * The sheet itself is `../StatementSheet.tsx`, shared with the pre-remittance breakdown.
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
  const sheet = (titleId: string) => (
    <StatementSheet
      statement={statement}
      frozen={frozen}
      remittance={remittance}
      contactEmail={contactEmail}
      titleId={titleId}
    />
  );

  return (
    <>
      <DashboardHeader
        title={`Remittance Statement · ${isVoided ? `Payout ${statement.payoutNumber} (Voided)` : statementHeaderLabel(statement)}`}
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
        <PrintableStatement screen={sheet('statement-sheet-title')} print={sheet('statement-print-title')} />
      </div>
    </>
  );
}

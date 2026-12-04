import React, { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { can, getActor, requireTeamActor } from '@/lib/actor';
import { readCurrentBreakdown } from '@/lib/remittance-statement-store';
import { SITE_NAME } from '@/lib/site-contact';
import { getContactEmail } from '@/lib/site-settings';
import DashboardHeader from '@/app/admin/DashboardHeader';
import AdminNotFound from '@/app/admin/AdminNotFound';
import PrintableStatement, { PrintStatementButton } from '../PrintableStatement';
import StatementSheet, { SETTLEMENT_NOT_FOUND } from '../StatementSheet';

const loadBreakdown = cache(async (eventId: string) => {
  const actor = await getActor();
  if (!actor || !can(actor, 'remittance:manage', { organizerId: actor.orgId })) {
    return null;
  }
  return readCurrentBreakdown(actor, eventId);
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ eventId: string }>;
}): Promise<Metadata> {
  const { eventId } = await params;
  const statement = await loadBreakdown(eventId);
  // The title is the PDF's default file name when saved from the print dialog.
  return {
    title: statement
      ? `${statement.event.title} — Remittance Breakdown (Pre-Remittance)`
      : `Remittance Breakdown | ${SITE_NAME} Admin`,
  };
}

/**
 * A **pre-remittance breakdown**: the remittance statement on current figures
 * with no payout recorded, for an organizer who asks for the numbers before
 * the money. Built on every visit and never stored (`readCurrentBreakdown`);
 * a payout, once recorded, gets its own frozen statement.
 */
export default async function RemittanceBreakdownPage({ params }: { params: Promise<{ eventId: string }> }) {
  const actor = await requireTeamActor();
  if (!can(actor, 'remittance:manage', { organizerId: actor.orgId })) {
    notFound();
  }

  const { eventId } = await params;
  const [statement, contactEmail] = await Promise.all([loadBreakdown(eventId), getContactEmail()]);
  if (!statement) {
    return <AdminNotFound {...SETTLEMENT_NOT_FOUND} />;
  }

  const sheet = (titleId: string) => (
    <StatementSheet
      statement={statement}
      frozen={false}
      remittance={null}
      contactEmail={contactEmail}
      titleId={titleId}
    />
  );

  return (
    <>
      <DashboardHeader
        title="Remittance Breakdown · Pre-Remittance"
        crumbs={[
          { label: 'Remittances', href: '/admin/remittances' },
          { label: statement.event.title, href: `/admin/remittances/${statement.event.id}` },
        ]}
        actions={<PrintStatementButton />}
      />
      <div className="admin-content">
        <div className="statement-screen-meta">
          <span>Current figures, read just now. Reload this page for the latest numbers.</span>
        </div>
        <PrintableStatement screen={sheet('statement-sheet-title')} print={sheet('statement-print-title')} />
      </div>
    </>
  );
}

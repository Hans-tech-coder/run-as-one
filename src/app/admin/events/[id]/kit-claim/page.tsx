import React from 'react';
import { requireTeamActor } from '@/lib/actor';
import { kitClaimEvent } from '@/lib/kit-claim';
import AdminNotFound from '../../../AdminNotFound';
import { EVENT_NOT_FOUND } from '../../event-not-found';
import DashboardHeader from '@/app/admin/DashboardHeader';
import KitClaimDesk from './KitClaimDesk';

/**
 * The kit-claim desk for one race (QR_KIT_CLAIM_PLAN.md). The page is only the
 * shell: the roster comes from `api/.../kit-claim/roster` into the phone's
 * IndexedDB, so the service worker can keep this page for offline use without
 * keeping any runner's details in its cache.
 */
export default async function KitClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireTeamActor();
  const event = await kitClaimEvent(actor, id);
  if (!event) return <AdminNotFound {...EVENT_NOT_FOUND} />;

  return (
    <>
      <DashboardHeader
        title="Kit Claim"
        crumbs={[
          { label: 'Events', href: '/admin/events' },
          { label: event.title, href: `/admin/events/${event.id}/registrants` },
          { label: 'Kit Claim' },
        ]}
      />
      <div className="admin-content">
        <KitClaimDesk eventId={event.id} />
      </div>
    </>
  );
}

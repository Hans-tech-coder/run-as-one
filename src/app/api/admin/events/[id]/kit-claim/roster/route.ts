import { NextResponse } from 'next/server';
import { getActor } from '@/lib/actor';
import { kitClaimEvent, readKitClaims, readKitRoster } from '@/lib/kit-claim';

/**
 * The roster a staff phone keeps for working the kit-claim desk offline
 * (QR_KIT_CLAIM_PLAN.md D9): every paid order's kit code, its runners, and
 * whose kits are already out. Downloaded once when the desk opens and again
 * when staff press Update Roster; claims after that arrive through `sync`.
 *
 * `no-store`: it names runners, and only the phone's own IndexedDB may keep it.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const event = await kitClaimEvent(actor, id);
  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

  const [orders, claims] = await Promise.all([readKitRoster(event), readKitClaims(event.id)]);
  return NextResponse.json(
    { eventId: event.id, title: event.title, downloadedAt: new Date().toISOString(), orders, claims },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

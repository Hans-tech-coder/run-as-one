import { NextResponse } from 'next/server';
import { getActor } from '@/lib/actor';
import { kitClaimEvent, reviewKitDuplicate } from '@/lib/kit-claim';

/**
 * Clear one duplicate kit release from review (QR_KIT_CLAIM_PLAN.md D6), once
 * a person has checked it at the desk. It records who cleared it and changes
 * nothing about whose kit is out.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const event = await kitClaimEvent(actor, id);
  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { claimId?: unknown } | null;
  if (typeof body?.claimId !== 'string') {
    return NextResponse.json({ error: 'Choose a duplicate to clear.' }, { status: 400 });
  }
  const done = await reviewKitDuplicate(event.id, body.claimId, actor);
  if (!done) return NextResponse.json({ error: 'That duplicate was already cleared.' }, { status: 409 });
  return NextResponse.json({ ok: true });
}

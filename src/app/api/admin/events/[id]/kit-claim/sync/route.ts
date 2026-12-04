import { NextResponse } from 'next/server';
import { getActor } from '@/lib/actor';
import { applyKitActions, kitClaimEvent, parseKitActions, readKitClaims } from '@/lib/kit-claim';

/**
 * One phone's queue of kit releases and undos, sent whenever it is online
 * (QR_KIT_CLAIM_PLAN.md D5–D7, D11). Applies them in the phone's order, answers
 * each id with its outcome, and hands back every kit now out on this race so
 * the phone also learns what the other phones released.
 *
 * Safe to send twice: an id already stored answers with the outcome it had.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const event = await kitClaimEvent(actor, id);
  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

  const parsed = parseKitActions(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const outcomes = await applyKitActions(event.id, actor, parsed.deviceId, parsed.actions);
  const claims = await readKitClaims(event.id);
  return NextResponse.json(
    { outcomes, claims, syncedAt: new Date().toISOString() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

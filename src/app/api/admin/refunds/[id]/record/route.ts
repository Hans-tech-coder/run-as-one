/**
 * Record that a runner's refund was paid by hand (REFUND_PLAN.md D6):
 * REFUND_DUE → REFUNDED with the reference and proof, then the runner's email.
 * Multipart: `reference`, `proof`. A ₱0 refund (a free seat with no add-ons)
 * moved no money, so it needs neither. The email goes after the commit and a
 * failed send never undoes the record; the response says how it went. A couple
 * is one transfer: both partners are recorded, and each address is emailed the
 * couple total.
 */

import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { can, getActor } from '@/lib/actor';
import { discardUnclaimedProof, uploadPrivateProof, UploadError } from '@/lib/blob';
import { runnerRefundedEmail } from '@/lib/email-refund';
import { sendEmail } from '@/lib/email-document';
import { refundGroup, refundNames } from '@/lib/refund-read';
import { RefundRefused, readRefundReference, recordRefund } from '@/lib/refund-store';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // The proof this request uploaded, until the record that points at it commits.
  let unclaimedProof: string | null = null;

  try {
    const actor = await getActor();
    if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const found = await refundGroup(prisma, id);
    if (!found || !can(actor, 'registration:refund', { organizerId: found.organizerId, eventId: found.eventId })) {
      return NextResponse.json({ error: 'Refund not found' }, { status: 404 });
    }

    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: 'Send the record as a form.' }, { status: 400 });
    const needsProof = found.amount > 0;
    const reference = readRefundReference(form.get('reference'), needsProof);
    const file = form.get('proof');
    const hasFile = file instanceof File && file.size > 0;
    if (needsProof && !hasFile) throw new RefundRefused('Attach the proof the refund was sent.', 400, 'proof');
    const proof = hasFile ? await uploadPrivateProof(file, 'refunds') : null;
    unclaimedProof = proof;

    const { status, amount, runners, order } = await recordRefund(actor, id, reference, proof);
    unclaimedProof = null;
    const recipients = runners.filter(
      (runner, index) => runners.findIndex(other => other.email.toLowerCase() === runner.email.toLowerCase()) === index,
    );
    const outcomes = [];
    for (const runner of recipients) {
      outcomes.push(
        await sendEmail(
          await runnerRefundedEmail({
            runner: { firstName: runner.firstName, email: runner.email },
            couple: runners.length > 1 ? refundNames(runners) : null,
            eventTitle: found.eventTitle,
            orderRef: order.orderRef,
            amount,
            reference,
          }),
        ),
      );
    }
    const failed = outcomes.find(outcome => !outcome.sent);
    return NextResponse.json({
      status,
      email: failed && !failed.sent ? { sent: false, error: failed.error } : { sent: true },
    });
  } catch (error) {
    await discardUnclaimedProof(unclaimedProof, 'Record runner refund');
    if (error instanceof RefundRefused) {
      return NextResponse.json({ error: error.message, field: error.field }, { status: error.status });
    }
    if (error instanceof UploadError) {
      return NextResponse.json({ error: error.message, field: 'proof' }, { status: 400 });
    }
    console.error('Record runner refund failed:', error);
    return NextResponse.json({ error: 'The refund could not be recorded. Try again.' }, { status: 500 });
  }
}

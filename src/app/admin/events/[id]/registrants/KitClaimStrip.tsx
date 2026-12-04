"use client";

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { useAlert } from '@/components/ui/AlertProvider';
import type { KitDuplicate } from '@/lib/kit-claim';
import { formatEventInstant } from '@/lib/event-schedule';

/**
 * The kit-claim line on the Registrants screen (QR_KIT_CLAIM_PLAN.md): how
 * many kits are out, and any duplicate release waiting for a person (D6). A
 * duplicate is two desks releasing the same kit while offline; the first to
 * sync counted, and the other is listed here until someone has checked with
 * the desks and clears it. Clearing records who did and changes nothing else.
 *
 * Shown only once the race's kit claim has started, so a race weeks away keeps
 * the screen it had.
 */
export default function KitClaimStrip({
  eventId,
  claimed,
  total,
  duplicates,
}: {
  eventId: string;
  claimed: number;
  total: number;
  duplicates: KitDuplicate[];
}) {
  const router = useRouter();
  const { toast } = useAlert();
  const [clearing, setClearing] = useState<string | null>(null);
  // Cleared rows leave at once; the refreshed list catches up after.
  const [cleared, setCleared] = useState<Set<string>>(new Set());
  const waiting = duplicates.filter(dup => !cleared.has(dup.id));

  const clear = async (claimId: string) => {
    setClearing(claimId);
    try {
      const response = await fetch(`/api/admin/events/${eventId}/kit-claim/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimId }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok || response.status === 409) setCleared(current => new Set(current).add(claimId));
      if (!response.ok) toast({ message: data.error || 'It could not be cleared. Try again.', variant: 'error' });
      router.refresh();
    } finally {
      setClearing(null);
    }
  };

  return (
    <section aria-label="Kit claim" className="admin-panel mb-5 flex flex-col gap-3 p-4">
      <p className="m-0 text-sm text-primary">
        <span className="font-mono font-semibold tabular-nums">
          {claimed} / {total}
        </span>{' '}
        kits released at kit claim.
      </p>
      {waiting.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="status-note pending m-0 flex items-start gap-2 text-sm">
            <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            {waiting.length === 1 ? 'One kit was' : `${waiting.length} kits were`} released twice while desks were
            offline. Check with the runner and both desks, then clear it.
          </p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {waiting.map(dup => (
              <li
                key={dup.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-[var(--dash-border)] px-4 py-3"
              >
                <div className="min-w-0 text-sm">
                  <p className="m-0 font-semibold text-primary">
                    {dup.runnerName} <span className="font-mono text-xs text-secondary">{dup.orderRef}</span>
                  </p>
                  <p className="m-0 text-xs text-secondary">
                    Counted: {dup.keptAt ? `${formatEventInstant(dup.keptAt)}${dup.keptBy ? ` by ${dup.keptBy}` : ''}` : 'since undone'}
                  </p>
                  <p className="m-0 text-xs text-secondary">
                    Also released: {formatEventInstant(dup.at)} by {dup.staffName} (phone {dup.deviceId.slice(0, 6)})
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-light min-h-11"
                  disabled={clearing === dup.id}
                  onClick={() => void clear(dup.id)}
                >
                  Mark Checked
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

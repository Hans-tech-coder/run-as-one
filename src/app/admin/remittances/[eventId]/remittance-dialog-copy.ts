import { classifyPayoutSettlement } from '@/lib/remittance-statement';
import { formatSignedPesos } from '@/lib/settlement';

/**
 * Live preview and settlement-finality switch copy for `RecordRemittanceDialog`,
 * kept separate so the dialog stays focused on form state and under 400 lines.
 */
export function remittanceDialogPreview({
  kind,
  after,
  hasPriorPayouts,
  markPartial,
}: {
  kind: string;
  after: number | null;
  hasPriorPayouts: boolean;
  markPartial: boolean;
}) {
  const canChooseFinality = kind === 'PAYOUT' && after === 0;
  const payoutKind =
    after !== null && kind === 'PAYOUT'
      ? classifyPayoutSettlement(after, hasPriorPayouts, markPartial)
      : null;

  const afterPreview = (() => {
    if (after === null) return null;
    if (kind === 'RETURN') {
      return {
        tone: after < 0 ? 'text-[var(--status-warning)]' : 'text-secondary',
        text: `Leaves a balance of ${formatSignedPesos(after)}.`,
      };
    }
    switch (payoutKind) {
      case 'FULL_SETTLEMENT':
        return {
          tone: 'text-[var(--status-success)] font-medium',
          text: 'Full Settlement — settles the entire balance (₱0.00 remaining).',
        };
      case 'FINAL_SETTLEMENT':
        return {
          tone: 'text-[var(--status-success)] font-medium',
          text: 'Final Settlement — completes the remaining balance after previous payout(s) (₱0.00 remaining).',
        };
      case 'PARTIAL_PAYOUT':
        return {
          tone: 'text-secondary',
          text:
            after === 0
              ? 'Partial Payout — settles orders up to today; subsequent registrations will be remitted separately.'
              : `Partial Payout — leaves ${formatSignedPesos(after)} remaining due.`,
        };
      case 'OVERPAID':
        return {
          tone: 'text-[var(--status-warning)]',
          text: `Advance Payout — ${formatSignedPesos(-after)} more than confirmed orders, so the event will read Overpaid.`,
        };
      default:
        return null;
    }
  })();

  const switchLabel = hasPriorPayouts ? 'Mark as Final Settlement' : 'Mark as Full Settlement';
  const settlementNoun = hasPriorPayouts ? 'final settlement' : 'full settlement';
  const switchHint = !canChooseFinality
    ? after === null
      ? `Enter the full current balance above to mark this payout as the ${settlementNoun}.`
      : after > 0
        ? 'Available once the remaining balance reaches ₱0.00.'
        : 'Unavailable when the payout exceeds confirmed orders.'
    : markPartial
      ? 'Off — statement will read Partial Payout while registration continues.'
      : 'Turn off if registration is still open and more payouts will follow.';

  return {
    canChooseFinality,
    afterPreview,
    switchLabel,
    switchHint,
  };
}

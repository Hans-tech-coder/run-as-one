"use client";

import React, { useEffect, useRef, useState } from 'react';
import { HandCoins, X } from 'lucide-react';
import AdminSelect from '@/app/admin/AdminSelect';
import AdminSwitch from '@/app/admin/AdminSwitch';
import BusyLabel from '@/components/ui/BusyLabel';
import FieldError from '@/components/ui/FieldError';
import { useImageCompression } from '@/lib/image-compress';
import { formatPesos } from '@/lib/money';
import {
  MAX_REMITTANCE_NOTE,
  REMITTANCE_KINDS,
  REMITTANCE_KIND_COPY,
  REMITTANCE_METHODS,
  REMITTANCE_METHOD_LABELS,
  describeRemittance,
  formatSignedPesos,
  parsePesos,
  readRemittance,
  type RemittanceFieldErrors,
} from '@/lib/settlement';
import AdminDatePicker from '../../AdminDatePicker';
import { remittanceDialogPreview } from './remittance-dialog-copy';
import RemittanceProofField from './RemittanceProofField';

/**
 * **Record Remittance** — one payout to a race's organizer, or money the
 * organizer handed back (ADMIN_MERGE_PLAN.md, Batch 6).
 *
 * **It says what the entry will leave behind before it is saved**: whether a
 * payout is a **Full Settlement**, **Partial Payout**, **Final Settlement**
 * (when earlier partial payouts exist), or **Advance Payout** (larger than
 * current confirmed orders).
 */

/** Kept in step with --modal-close-dur in globals.css. */
const CLOSE_MS = 150;

type Errors = RemittanceFieldErrors & { proof?: string };

export default function RecordRemittanceDialog({
  eventId,
  eventTitle,
  balance,
  hasPriorPayouts = false,
  today,
  onClose,
}: {
  eventId: string;
  eventTitle: string;
  /** The race's balance now, in centavos. */
  balance: number;
  /** Whether this race already has at least one RECORDED payout, distinguishing Full vs Final Settlement. */
  hasPriorPayouts?: boolean;
  today: string;
  /** Called once closed — with how the saved remittance reads, or null if nothing was saved. */
  onClose: (saved: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<string>('PAYOUT');
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<string>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [markPartial, setMarkPartial] = useState(false);
  const [proof, setProof] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);
  const { optimizing, compress } = useImageCompression('proof');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOpen(true);
      amountRef.current?.focus({ preventScroll: true });
    }, 16);
    return () => window.clearTimeout(timer);
  }, []);

  const close = (saved: string | null = null) => {
    if (closing) return;
    setOpen(false);
    setClosing(true);
    window.setTimeout(() => onClose(saved), CLOSE_MS);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const clear = (field: keyof Errors) => setErrors(prev => (prev[field] ? { ...prev, [field]: '' } : prev));

  // What this entry leaves behind, while the amount reads as one.
  const cents = parsePesos(amount);
  const after = cents && cents > 0 ? (kind === 'RETURN' ? balance + cents : balance - cents) : null;
  const { canChooseFinality, afterPreview, switchLabel, switchHint } = remittanceDialogPreview({
    kind,
    after,
    hasPriorPayouts,
    markPartial,
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || optimizing) return;
    setFormError('');

    const read = readRemittance({ kind, amount, paidOn, method, reference, note }, new Date());
    if (!read.value) {
      setErrors(read.errors);
      if (read.errors.amount) amountRef.current?.focus();
      return;
    }

    const body = new FormData();
    body.set('eventId', eventId);
    body.set('kind', kind);
    body.set('amount', amount);
    body.set('paidOn', paidOn);
    body.set('method', method);
    body.set('reference', reference);
    body.set('note', note);
    if (canChooseFinality && markPartial) body.set('markPartial', 'true');
    if (proof) body.set('proof', proof);

    setBusy(true);
    try {
      const res = await fetch('/api/admin/remittances', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      setBusy(false);
      if (res.ok) {
        close(describeRemittance(read.value));
        return;
      }
      if (data?.errors && Object.keys(data.errors).length > 0) {
        setErrors(data.errors);
      } else {
        setFormError(data?.error ?? 'The remittance could not be recorded. Please try again.');
      }
    } catch {
      setBusy(false);
      setFormError('Could not reach the server. Check your connection and try again.');
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--dash-scrim)] transition-opacity duration-200 ${
        open && !closing ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      onMouseDown={e => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <form
        onSubmit={submit}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="remittance-form-title"
        className={`t-modal admin-modal-panel w-full max-w-xl bg-[var(--dash-panel-solid)] border border-[var(--dash-border)] rounded-panel shadow-2xl flex flex-col max-h-[calc(100dvh-2rem)] ${open ? 'is-open' : ''} ${closing ? 'is-closing' : ''}`}
      >
        <div className="px-6 py-5 max-sm:p-4 border-b border-[var(--dash-border)] flex justify-between items-start gap-4 shrink-0">
          <div className="min-w-0">
            <h3 id="remittance-form-title" className="text-xl font-semibold text-primary m-0 flex items-center gap-2">
              <HandCoins size={20} className="text-accent-blue-ink shrink-0" aria-hidden="true" />
              Record a Remittance
            </h3>
            <p className="text-sm text-secondary mt-1 m-0 truncate tabular-nums">
              {eventTitle} · Balance {formatSignedPesos(balance)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !busy && close()}
            className="w-11 h-11 -m-2.5 shrink-0 flex items-center justify-center rounded-control text-secondary hover:bg-[var(--ink-10)] hover:text-primary transition-colors bg-transparent border-none cursor-pointer p-0 focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_var(--accent-blue)]"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="admin-modal-body px-6 py-5 max-sm:p-4 overflow-y-auto flex-1 flex flex-col gap-4">
          <div className="form-grid">
            <AdminSelect
              label="Kind"
              listboxLabel="Kind of remittance"
              value={kind}
              options={REMITTANCE_KINDS.map(value => ({
                value,
                label: REMITTANCE_KIND_COPY[value].label,
                hint: REMITTANCE_KIND_COPY[value].hint,
              }))}
              onChange={next => {
                setKind(next);
                clear('kind');
              }}
              error={errors.kind}
            />
            <AdminSelect
              label="Method"
              listboxLabel="How the money was sent"
              value={method}
              options={REMITTANCE_METHODS.map(value => ({ value, label: REMITTANCE_METHOD_LABELS[value] }))}
              onChange={next => {
                setMethod(next);
                clear('method');
              }}
              error={errors.method}
            />
          </div>

          <div className="flex flex-col gap-3">
            <div className="form-group">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <label className="form-label mb-0 whitespace-nowrap" htmlFor="remittance-amount">
                  Amount (₱)
                </label>
                {kind === 'PAYOUT' && balance > 0 && cents !== balance && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setAmount(formatPesos(balance));
                      clear('amount');
                    }}
                    className="-my-1.5 py-1.5 px-1 rounded-chip text-xs font-medium tabular-nums whitespace-nowrap text-accent-blue-ink hover:underline focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_var(--accent-blue)] bg-transparent border-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Use Full Balance (₱{formatPesos(balance)})
                  </button>
                )}
              </div>
              <input
                ref={amountRef}
                id="remittance-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                className="form-input tabular-nums"
                placeholder="12,500.00"
                value={amount}
                onChange={e => {
                  setAmount(e.target.value);
                  clear('amount');
                }}
                disabled={busy}
                aria-invalid={errors.amount ? true : undefined}
                aria-describedby={
                  errors.amount ? 'remittance-amount-error' : afterPreview ? 'remittance-amount-after' : undefined
                }
              />
              <FieldError id="remittance-amount-error" message={errors.amount} />
              {!errors.amount && afterPreview && (
                <p id="remittance-amount-after" className={`text-xs leading-relaxed m-0 ${afterPreview.tone}`}>
                  {afterPreview.text}
                </p>
              )}
            </div>

            {kind === 'PAYOUT' && (
              <AdminSwitch
                on={canChooseFinality && !markPartial}
                disabled={busy || !canChooseFinality}
                label={switchLabel}
                hint={switchHint}
                onToggle={() => setMarkPartial(prev => !prev)}
              />
            )}
          </div>

          <div className="form-grid">
            <AdminDatePicker
              id="remittance-paid-on"
              label="Sent On"
              max={today}
              value={paidOn}
              dialogLabel="Choose the day it was sent"
              onChange={day => {
                setPaidOn(day);
                clear('paidOn');
              }}
              disabled={busy}
              error={errors.paidOn || undefined}
            />
            <div className="form-group">
              <label className="form-label" htmlFor="remittance-reference">
                Reference Number <span className="text-secondary font-normal">(Optional)</span>
              </label>
              <input
                id="remittance-reference"
                type="text"
                autoComplete="off"
                className="form-input"
                placeholder="As printed on the transfer receipt"
                value={reference}
                onChange={e => {
                  setReference(e.target.value);
                  clear('reference');
                }}
                disabled={busy}
                aria-invalid={errors.reference ? true : undefined}
                aria-describedby={errors.reference ? 'remittance-reference-error' : undefined}
              />
              <FieldError id="remittance-reference-error" message={errors.reference} />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="remittance-note">
              Note <span className="text-secondary font-normal">(Optional)</span>
            </label>
            <textarea
              id="remittance-note"
              rows={2}
              maxLength={MAX_REMITTANCE_NOTE}
              className="form-input"
              placeholder="First half of the settlement, the rest after the race"
              value={note}
              onChange={e => {
                setNote(e.target.value);
                clear('note');
              }}
              disabled={busy}
              aria-invalid={errors.note ? true : undefined}
              aria-describedby={errors.note ? 'remittance-note-error' : undefined}
            />
            <FieldError id="remittance-note-error" message={errors.note} />
          </div>

          <RemittanceProofField
            proof={proof}
            error={errors.proof}
            busy={busy}
            optimizing={optimizing}
            compress={compress}
            onPick={setProof}
            onError={message => setErrors(prev => ({ ...prev, proof: message }))}
            onClearError={() => clear('proof')}
          />

          {formError && <FieldError id="remittance-form-error" message={formError} />}
        </div>

        <div className="admin-modal-footer px-6 py-4 max-sm:p-4 border-t border-[var(--dash-border)] flex justify-end items-center gap-3 bg-[var(--dash-sunken)] shrink-0">
          <button
            type="button"
            onClick={() => close()}
            disabled={busy}
            className="btn-cancel bg-transparent border-none cursor-pointer"
          >
            Cancel
          </button>
          <button type="submit" className="btn-light" disabled={busy || optimizing}>
            <HandCoins size={16} aria-hidden="true" />
            {busy ? <BusyLabel>Saving</BusyLabel> : 'Record Remittance'}
          </button>
        </div>
      </form>
    </div>
  );
}

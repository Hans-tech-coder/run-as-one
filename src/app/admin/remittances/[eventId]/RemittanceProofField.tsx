"use client";

import React, { useRef } from 'react';
import { UploadCloud } from 'lucide-react';
import BusyLabel from '@/components/ui/BusyLabel';
import FieldError from '@/components/ui/FieldError';
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  acceptAttribute,
  allowedTypes,
  describeUploadTypes,
} from '@/lib/uploads';

/**
 * Transfer-receipt upload box for `RecordRemittanceDialog`, split out so the
 * dialog stays focused on the remittance fields and drops off the 400-line
 * split-candidates list (`safe-refactor`).
 */
export default function RemittanceProofField({
  proof,
  error,
  busy,
  optimizing,
  compress,
  onPick,
  onError,
  onClearError,
}: {
  proof: File | null;
  error?: string;
  busy: boolean;
  optimizing: boolean;
  compress: (file: File) => Promise<File | null>;
  onPick: (file: File | null) => void;
  onError: (message: string) => void;
  onClearError: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  const pickFile = async (picked: File | null) => {
    onClearError();
    if (!picked) {
      onPick(null);
      return;
    }
    if (!allowedTypes('proof').includes(picked.type)) {
      onError(`The receipt must be a ${describeUploadTypes('proof')} file.`);
      return;
    }
    const file = await compress(picked);
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      onError(`The receipt must be ${MAX_UPLOAD_MB} MB or smaller.`);
      return;
    }
    onPick(file);
  };

  return (
    <div className="form-group">
      <span className="form-label">
        Receipt <span className="text-secondary font-normal">(Optional)</span>
      </span>
      {proof ? (
        <div className="flex items-center justify-between gap-3 rounded-panel border border-[var(--dash-border)] bg-[var(--dash-sunken)] px-4 py-3">
          <span className="text-sm text-primary min-w-0 truncate">{proof.name}</span>
          <button
            type="button"
            className="btn-filter max-lg:min-h-11"
            onClick={() => {
              onPick(null);
              if (fileRef.current) fileRef.current.value = '';
            }}
            disabled={busy}
          >
            Remove
          </button>
        </div>
      ) : (
        <div className="file-upload-wrapper" style={{ padding: '0.875rem 1rem' }}>
          <input
            ref={fileRef}
            type="file"
            accept={acceptAttribute('proof')}
            className="file-upload-input"
            onChange={e => pickFile(e.target.files?.[0] ?? null)}
            disabled={busy}
            aria-label="Upload the transfer receipt"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'remittance-proof-error' : undefined}
          />
          <div className="pointer-events-none flex items-center gap-3.5 w-full text-left">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-[color-mix(in_srgb,var(--accent-blue)_12%,transparent)] text-accent-blue-ink">
              <UploadCloud size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-primary">Upload the Transfer Receipt</div>
              <div className="text-xs text-secondary mt-0.5">
                {describeUploadTypes('proof')}, up to {MAX_UPLOAD_MB} MB
              </div>
            </div>
          </div>
        </div>
      )}
      {optimizing && (
        <p role="status" className="m-0 text-sm text-secondary">
          <BusyLabel>Optimizing Image</BusyLabel>
        </p>
      )}
      <FieldError id="remittance-proof-error" message={error} />
    </div>
  );
}

'use client';

import React from 'react';
import ConsentWaiverField from './ConsentWaiverField';
import RegistrationFormPicker from './RegistrationFormPicker';
import CategoryChangeSettings from './CategoryChangeSettings';
import MultiCategoryField from './MultiCategoryField';
import type { EventFormDraft } from './event-form-draft';

/**
 * The "Registration & Fees" panel, shared by the create and edit forms: the
 * per-runner fees, which checkout runners see, the waiver, and what a
 * category change after payment costs (CategoryChangeSettings).
 *
 * When sign-ups open is not here: it moved to PublishingPanel, beside when the
 * event goes public, so the two "when" questions are read together.
 * `adminFeeHint` is the line under the Admin Fee box, which only the create
 * form shows, because only there does the box start at the default.
 * Last in the panel, the switch for one runner taking several categories
 * (MultiCategoryField), on both forms.
 */
export default function RegistrationFeesPanel({
  draft,
  onChange,
  adminFeeHint,
  hasCoupleCategory = false,
}: {
  draft: Pick<
    EventFormDraft,
    | 'title'
    | 'date'
    | 'adminFee'
    | 'shirtSizeUpcharge'
    | 'registrationForm'
    | 'consentWaiver'
    | 'categoryChangeFee'
    | 'downgradeRefundPolicy'
    | 'categoryChangeUntil'
    | 'multiCategory'
  >;
  onChange: (patch: Partial<EventFormDraft>) => void;
  adminFeeHint?: React.ReactNode;
  /** A category is set to Couple, so Several Categories Per Runner stays off (MC4). */
  hasCoupleCategory?: boolean;
}) {
  return (
    <div className="admin-panel">
      <div className="admin-panel-header">
        <h2 className="admin-panel-title">Registration & Fees</h2>
      </div>
      <div className="admin-panel-content">
        <div className="flex flex-col gap-6">
          <div className="form-group">
            <label className="form-label">Admin Fee (₱) <span className="text-xs opacity-70">- charged per runner</span></label>
            <input
              type="number" inputMode="decimal"
              value={draft.adminFee}
              onChange={e => onChange({ adminFee: Number(e.target.value) })}
              className="form-input"
              min={0}
            />
            {adminFeeHint && <p className="text-xs opacity-70 mt-1">{adminFeeHint}</p>}
          </div>
          <div className="form-group">
            <label className="form-label">Large Size Surcharge (₱) <span className="text-xs opacity-70">- added once per runner in 4XL or above</span></label>
            <input
              type="number" inputMode="decimal"
              value={draft.shirtSizeUpcharge}
              onChange={e => onChange({ shirtSizeUpcharge: Number(e.target.value) })}
              className="form-input"
              min={0}
            />
            <p className="text-xs opacity-70 mt-1">
              Set to 0 if the larger sizes cost the same. Only charged to runners
              whose package actually includes a singlet or shirt.
            </p>
          </div>
          <div className="form-group">
            <label className="form-label">Registration Form</label>
            <RegistrationFormPicker
              value={draft.registrationForm}
              onChange={value => onChange({ registrationForm: value })}
            />
          </div>
          <ConsentWaiverField
            value={draft.consentWaiver}
            eventTitle={draft.title}
            onChange={next => onChange({ consentWaiver: next })}
          />
          <CategoryChangeSettings draft={draft} onChange={onChange} />
          <MultiCategoryField draft={draft} onChange={onChange} hasCoupleCategory={hasCoupleCategory} />
        </div>
      </div>
    </div>
  );
}

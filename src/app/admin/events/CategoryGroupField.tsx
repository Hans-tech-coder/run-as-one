"use client";

import { Lock, User, Users } from 'lucide-react';
import FieldError from '@/components/ui/FieldError';
import { COUPLE_GROUP_SIZE, SOLO_GROUP_SIZE } from '@/lib/category-group';

/**
 * Solo or Couple, for one row of the categories editor.
 *
 * The same radio cards as the distances-or-packages choice above it, two to a
 * row even on a phone because each is only a word and a line. Locked once the
 * option has anything tied to it: a solo runner did not pay for half of a
 * couple (lib/category-group-lock.ts). The lock says so instead of only
 * disabling the cards, and the save refuses it again (update-event.ts).
 */

const OPTIONS = [
  { value: SOLO_GROUP_SIZE, icon: User, title: 'Solo', description: 'One runner per entry.' },
  { value: COUPLE_GROUP_SIZE, icon: Users, title: 'Couple', description: 'Two runners, one price.' },
];

export default function CategoryGroupField({
  index,
  value,
  locked,
  rowLabel,
  error,
  coupleBlocked = false,
  onChange,
}: {
  index: number;
  value: number;
  locked: boolean;
  /**
   * The event lets one runner take several categories, which a couple cannot
   * share an event with (lib/multi-category.ts MC4): Couple is offered only
   * to a row already set to it, so it can be moved back to Solo.
   */
  coupleBlocked?: boolean;
  /** "category" or "package", for the lock's sentence. */
  rowLabel: string;
  error?: string;
  onChange: (groupSize: number) => void;
}) {
  const errorId = `category-${index}-groupSize-error`;
  return (
    <div className="form-group form-group-full">
      <span className="form-label" id={`category-${index}-groupSize-label`}>Who Enters</span>
      <div
        role="radiogroup"
        aria-labelledby={`category-${index}-groupSize-label`}
        aria-describedby={error ? errorId : undefined}
        className="grid grid-cols-2 gap-3"
      >
        {OPTIONS.map(option => {
          const Icon = option.icon;
          const isSelected = value === option.value;
          const disabled = locked || (coupleBlocked && option.value === COUPLE_GROUP_SIZE && !isSelected);
          return (
            <label
              key={option.value}
              className={`relative flex min-h-11 flex-col gap-1 rounded-panel border px-2 py-3 sm:px-3 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-blue ${
                disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
              } ${
                isSelected
                  ? 'border-accent-blue bg-accent-blue/10'
                  : `border-[var(--dash-border)] bg-[var(--ink-02)] ${disabled ? '' : 'hover:border-[var(--ink-20)]'}`
              }`}
            >
              <input
                type="radio"
                // The refusal's focus lands on the choice in force.
                id={isSelected ? `category-${index}-groupSize` : undefined}
                name={`category-${index}-groupSize`}
                value={option.value}
                checked={isSelected}
                disabled={disabled}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <span className="flex items-center gap-2 font-medium text-primary">
                <Icon size={18} aria-hidden="true" className={`shrink-0 ${isSelected ? 'text-accent-blue-ink' : 'text-secondary'}`} />
                {option.title}
              </span>
              <span className="text-xs leading-relaxed text-secondary">{option.description}</span>
            </label>
          );
        })}
      </div>
      <FieldError id={errorId} message={error} />
      {coupleBlocked && !locked && (
        <p className="text-xs opacity-70 mt-2 mb-0">
          Couple is not available while Several Categories Per Runner is on (Registration &amp; Fees).
        </p>
      )}
      {locked && (
        <p className="flex items-start gap-2 text-xs opacity-70 mt-2 mb-0">
          <Lock size={14} aria-hidden="true" className="shrink-0 mt-0.5" />
          {`Locked because this ${rowLabel} already has runners, results, category changes or promotions tied to it. Add a new one to sell the other kind.`}
        </p>
      )}
    </div>
  );
}

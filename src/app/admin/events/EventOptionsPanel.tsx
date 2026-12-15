"use client";

import React from 'react';
import { HeartHandshake, Lock, Plus, Timer, Trash2 } from 'lucide-react';
import PosterField from './PosterField';
import InclusionsField from './InclusionsField';
import { blankCategory, type CategoryDraft } from './category-draft';
import { EVENT_TYPES, type EventType } from '@/lib/event-type';
import { upperCaseAsTyped } from '@/lib/text-case';
import { offersBibMedal, type BibMedalFault } from '@/lib/bib-medal';
import BibMedalFields from './BibMedalFields';
import CategoryGroupField from './CategoryGroupField';
import FieldError from '@/components/ui/FieldError';
import { isCouple, type CategoryGroupFault } from '@/lib/category-group';

/**
 * What an event sells, and the rows that make it up.
 *
 * Replaces the separate CategoriesPanel and PackagesPanel, and with them the
 * two nearly identical create pages they forced. Distances and packages were
 * never different enough to justify that: both are rows in the same Category
 * table, differing only by whether a distance is asked for and what the labels
 * call things. Keeping them apart meant every new event-wide field — the admin
 * fee, the shirt surcharge, the waiver, the bank accounts — had to be added in
 * three places and stay in step.
 *
 * The type can be switched freely while an event has no registrants. Once
 * someone has paid it locks, because a 10K entry that silently becomes a
 * package changes what an existing runner already bought.
 *
 * Each row also carries its own slot limit. It belongs to the option rather
 * than the event because filling the 10K is not the same as closing the race —
 * see src/lib/registration-gate.ts, which owns the counting.
 *
 * Each row is also solo or couple (CategoryGroupField). A couple's price and
 * slots say what they count on their own labels, because the price is for both
 * runners while the slots stay runner slots (lib/category-group.ts).
 *
 * A results-only event (`resultsOnly`) sells nothing, so it is always
 * distances and each row is only a name and a distance: the type picker, the
 * price, the slot limit, the inclusions and the poster are hidden, and the
 * API saves price 0 and no limit whatever the draft holds.
 */

const TYPE_OPTIONS: {
  value: EventType;
  icon: typeof Timer;
  title: string;
  description: string;
}[] = [
  {
    value: EVENT_TYPES.RACE,
    icon: Timer,
    title: 'Distance Categories',
    description:
      'Runners pick a distance — 5K, 10K, 21K. Results and certificates are grouped by it.',
  },
  {
    value: EVENT_TYPES.FUN_RUN,
    icon: HeartHandshake,
    title: 'Registration Packages',
    description:
      'No distances. Runners pick a package instead — Basic, Full — each with its own price and inclusions.',
  },
];

/** The words that change with the type. Everything else about a row is shared. */
function wording(eventType: EventType) {
  const packages = eventType === EVENT_TYPES.FUN_RUN;
  return {
    panelTitle: packages ? 'Registration Packages' : 'Distance Categories',
    rowLabel: packages ? 'Package' : 'Category',
    nameLabel: packages ? 'Package Name' : 'Category Name',
    namePlaceholder: packages ? 'e.g. BASIC PACKAGE' : 'e.g. FULL MARATHON',
    addLabel: packages ? 'Add Another Package' : 'Add Another Category',
    inclusionsPlaceholder: packages
      ? 'Registration Band\nRaffle Entry\nSnacks\nEvent Entitlement'
      : 'Race Singlet\nFinisher Medal\nRace Bib with Timing Chip\nSponsor Lootbag',
    showDistance: !packages,
  };
}

export default function EventOptionsPanel({
  eventType,
  onEventTypeChange,
  lockedReason,
  options,
  onChange,
  onError,
  onBusyChange,
  resultsOnly = false,
  bibMedalFault = null,
  categoryGroupFault = null,
  multiCategory = false,
}: {
  eventType: EventType;
  onEventTypeChange: (next: EventType) => void;
  /**
   * Why the type cannot be changed, or null when it can. Shown to the
   * organizer rather than just disabling the control silently.
   */
  lockedReason?: string | null;
  options: CategoryDraft[];
  onChange: (next: CategoryDraft[]) => void;
  onError: (message: string) => void;
  onBusyChange: (busy: boolean) => void;
  resultsOnly?: boolean;
  /** The save's refusal of one Bib + Medal field, shown under that field. */
  bibMedalFault?: BibMedalFault | null;
  /** The save's refusal of one row's solo-or-couple choice, price or slots. */
  categoryGroupFault?: CategoryGroupFault | null;
  /** Several Categories Per Runner is on: no row may become a couple (MC4). */
  multiCategory?: boolean;
}) {
  const words = wording(eventType);
  const locked = Boolean(lockedReason);

  const update = (
    index: number,
    field: keyof CategoryDraft,
    value: string | number,
  ) => {
    const next = [...options];
    next[index] = { ...next[index], [field]: value };
    onChange(next);
  };

  const groupFault = (index: number, field: CategoryGroupFault['field']) =>
    categoryGroupFault?.index === index && categoryGroupFault.field === field
      ? categoryGroupFault.message
      : undefined;

  const remove = (index: number) => {
    // An event with nothing to sell has no registration, so the last row stays.
    if (options.length <= 1) return;
    const next = [...options];
    next.splice(index, 1);
    onChange(next);
  };

  return (
    <div className="admin-panel">
      <div className="admin-panel-header">
        <h2 className="admin-panel-title">{words.panelTitle}</h2>
      </div>
      <div className="admin-panel-content">
        {!resultsOnly && (
          <div className="form-group form-group-full mb-6">
            <label className="form-label">
              What Do Runners Choose Between?
            </label>
            <div className="grid gap-4 md:grid-cols-2">
              {TYPE_OPTIONS.map(option => {
                const Icon = option.icon;
                const isSelected = eventType === option.value;
                return (
                  <label
                    key={option.value}
                    className={`relative flex flex-col gap-3 rounded-panel border p-4 sm:p-5 transition-colors ${
                      locked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                    } ${
                      isSelected
                        ? 'border-accent-blue bg-accent-blue/10'
                        : `border-[var(--dash-border)] bg-[var(--ink-02)] ${locked ? '' : 'hover:border-[var(--ink-20)]'}`
                    }`}
                  >
                    <input
                      type="radio"
                      name="eventOptionType"
                      value={option.value}
                      checked={isSelected}
                      disabled={locked}
                      onChange={() => onEventTypeChange(option.value)}
                      className="sr-only"
                    />
                    <div className="flex items-center gap-3">
                      <span
                        className={`rounded-panel p-2 ${
                          isSelected ? 'bg-accent-blue/20 text-accent-blue-ink' : 'bg-[var(--ink-05)] text-secondary'
                        }`}
                      >
                        <Icon size={20} />
                      </span>
                      <span className="font-medium text-primary">{option.title}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-secondary">{option.description}</p>
                  </label>
                );
              })}
            </div>
            {lockedReason && (
              <p className="flex items-start gap-2 text-xs opacity-70 mt-3 m-0">
                <Lock size={14} className="shrink-0 mt-0.5" />
                {lockedReason}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-6">
          {options.map((row, idx) => (
            <div key={idx} className="rounded-panel border border-[var(--dash-border)] bg-[var(--ink-02)] p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-secondary">
                  {words.rowLabel} {idx + 1}
                </span>
                {options.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(idx)}
                    className="btn-remove"
                    title={`Remove ${words.rowLabel}`}
                    // A phone has no hover to read the title from.
                    aria-label={`Remove ${words.rowLabel} ${idx + 1}`}
                  >
                    <Trash2 size={18} />
                  </button>
                )}
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">{words.nameLabel}</label>
                  {/* Uppercased as it is typed, and again in the API. The
                      option's name is not really the organizer's private copy:
                      it is printed on the registrants table, the CSV export and
                      both registration emails beside runner data that is all
                      uppercase, so it has to match. */}
                  <input
                    type="text"
                    value={row.name}
                    onChange={e =>
                      update(idx, 'name', upperCaseAsTyped(e.target.value))
                    }
                    className="form-input"
                    placeholder={words.namePlaceholder}
                    required
                  />
                </div>

                {/* A package has no distance to run. The value stays in the
                    draft while hidden so switching back does not lose it; the
                    API stores '' for a package either way. */}
                {words.showDistance && (
                  <div className="form-group">
                    <label className="form-label">Distance</label>
                    <input
                      type="text"
                      value={row.distance}
                      onChange={e => update(idx, 'distance', e.target.value)}
                      className="form-input"
                      placeholder="e.g. 42K"
                      required
                    />
                  </div>
                )}

                {!resultsOnly && (
                  <>
                    <CategoryGroupField
                      index={idx}
                      value={row.groupSize}
                      locked={row.groupLocked === true}
                      rowLabel={words.rowLabel.toLowerCase()}
                      error={groupFault(idx, 'groupSize')}
                      coupleBlocked={multiCategory}
                      onChange={groupSize => update(idx, 'groupSize', groupSize)}
                    />

                    <div className="form-group">
                      <label className="form-label" htmlFor={`category-${idx}-price`}>
                        {isCouple(row) ? 'Couple Price (₱)' : 'Price (₱)'}
                        {isCouple(row) && <span className="text-xs opacity-70"> - for both runners</span>}
                      </label>
                      <input
                        id={`category-${idx}-price`}
                        type="number"
                        inputMode="decimal"
                        value={row.price}
                        onChange={e => update(idx, 'price', Number(e.target.value))}
                        className="form-input"
                        required
                        min={0}
                        aria-invalid={Boolean(groupFault(idx, 'price'))}
                        aria-describedby={groupFault(idx, 'price') ? `category-${idx}-price-error` : undefined}
                      />
                      <FieldError id={`category-${idx}-price-error`} message={groupFault(idx, 'price')} />
                    </div>

                    {/* The cap is per option, not per event: 500 singlets in the
                        10K says nothing about the 5K, and when the 10K fills the
                        5K stays open. Blank rather than 0 for "no limit" — 0 would
                        read as an option nobody can enter. */}
                    <div className="form-group">
                      <label className="form-label" htmlFor={`category-${idx}-slotLimit`}>
                        {isCouple(row) ? 'Runner Slots' : 'Slot Limit'}{' '}
                        <span className="text-xs opacity-70">
                          {isCouple(row) ? '- 2 per couple' : '- leave blank for no limit'}
                        </span>
                      </label>
                      <input
                        id={`category-${idx}-slotLimit`}
                        type="number"
                        inputMode="numeric"
                        value={row.slotLimit ?? ''}
                        onChange={e =>
                          update(
                            idx,
                            'slotLimit',
                            e.target.value === '' ? '' : Number(e.target.value),
                          )
                        }
                        className="form-input"
                        min={isCouple(row) ? 2 : 1}
                        // No `step`: the browser would refuse an odd number with
                        // its own bubble, and the save says it under the field.
                        placeholder="e.g. 500"
                        aria-invalid={Boolean(groupFault(idx, 'slotLimit'))}
                        aria-describedby={groupFault(idx, 'slotLimit') ? `category-${idx}-slotLimit-error` : undefined}
                      />
                      <FieldError id={`category-${idx}-slotLimit-error`} message={groupFault(idx, 'slotLimit')} />
                      <p className="text-xs opacity-70 mt-1">
                        {isCouple(row) && 'Leave blank for no limit. '}
                        {typeof row.slotsTaken === 'number' && row.slotsTaken > 0
                          ? `${row.slotsTaken} runner${row.slotsTaken === 1 ? ' is' : 's are'} already in this ${words.rowLabel.toLowerCase()}. Paid and pending registrations both hold a slot.`
                          : 'Paid and pending registrations both hold a slot — a bank transfer takes its place the moment it is submitted, not when you verify it.'}
                      </p>
                    </div>

                    <InclusionsField
                      value={row.inclusions || ''}
                      onChange={text => update(idx, 'inclusions', text)}
                      placeholder={words.inclusionsPlaceholder}
                    />

                    <PosterField
                      value={row.imageUrl || ''}
                      onChange={url => update(idx, 'imageUrl', url)}
                      onError={onError}
                      onBusyChange={onBusyChange}
                      alt={`${row.name || words.rowLabel} Preview`}
                    />

                    {offersBibMedal(eventType, resultsOnly) && !isCouple(row) && (
                      <BibMedalFields
                        row={row}
                        index={idx}
                        fault={bibMedalFault}
                        onChange={changes => {
                          const next = [...options];
                          next[idx] = { ...next[idx], ...changes };
                          onChange(next);
                        }}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
          ))}

          <div className="pt-2">
            <button
              type="button"
              onClick={() => onChange([...options, blankCategory()])}
              className="btn-add"
            >
              <Plus size={16} /> {words.addLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

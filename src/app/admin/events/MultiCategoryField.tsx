'use client';

import React from 'react';
import AdminSwitch from '@/app/admin/AdminSwitch';
import { MAX_PER_CATEGORY } from '@/lib/multi-category';
import type { EventFormDraft } from './event-form-draft';

/**
 * The switch that lets one runner take several categories in one order
 * (MULTI_CATEGORY_PLAN.md, the Declutter Run), inside Registration & Fees on
 * both the create and the edit form, so the event can be published with it
 * already on. The rules it turns on are in lib/multi-category.ts and are
 * enforced at checkout, not here.
 */
export default function MultiCategoryField({
  draft,
  onChange,
  hasCoupleCategory = false,
}: {
  draft: Pick<EventFormDraft, 'multiCategory'>;
  onChange: (patch: Partial<EventFormDraft>) => void;
  /**
   * A category is set to Couple, which this setting cannot share an event
   * with (lib/multi-category.ts MC4). It can still be turned off, never on.
   */
  hasCoupleCategory?: boolean;
}) {
  const blocked = hasCoupleCategory && !draft.multiCategory;
  return (
    <AdminSwitch
      on={draft.multiCategory}
      disabled={blocked}
      onToggle={() => onChange({ multiCategory: !draft.multiCategory })}
      label="Several Categories Per Runner"
      hint={
        blocked
          ? 'Not available while a category is set to Couple. Make every category Solo to turn this on.'
          : `One runner may pick more than one category in a single registration, and up to ${MAX_PER_CATEGORY} of each, every piece at the category's price and using one slot, with the platform fee charged once. Such a registration is for that one runner only. Couple categories are not allowed with it. Leave it off for an ordinary race.`
      }
    />
  );
}

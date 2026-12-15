'use client';

import React from 'react';
import AdminSwitch from '@/app/admin/AdminSwitch';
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
}: {
  draft: Pick<EventFormDraft, 'multiCategory'>;
  onChange: (patch: Partial<EventFormDraft>) => void;
}) {
  return (
    <AdminSwitch
      on={draft.multiCategory}
      onToggle={() => onChange({ multiCategory: !draft.multiCategory })}
      label="Several Categories Per Runner"
      hint="One runner may pick more than one category in a single registration, each category at its own price, with the platform fee charged once. Such a registration is for that one runner only, and no category can be picked twice. Leave it off for an ordinary race."
    />
  );
}

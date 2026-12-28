"use client";

/**
 * Edit Registrant's state and its modal, for the registrants table.
 *
 * Split out of `RegistrantsTable.tsx` (PAYMENT_CORRECTION_PLAN.md Batch 2),
 * which was on the split-candidates list. Behaviour is unchanged: the row is
 * looked up by id, opened with its shirt size under the name the route takes,
 * and the saved runner is merged back onto its row, with the person's other
 * rows on a multi-category event (lib/multi-category.ts), which the route
 * edits along with it.
 */

import React, { useState } from 'react';
import RunnerEditModal, { mergeSavedRunner } from './RunnerEditModal';
import type { RegistrantRow } from './RegistrantsTable';
import { personKey } from '@/lib/multi-category';

/** Kept in step with the panel's closing transition (`.t-modal`). */
const CLOSE_MS = 150;

export function useRunnerEdit({
  runners,
  raceDay,
  communities,
  setRunners,
}: {
  runners: RegistrantRow[];
  raceDay: string;
  communities: readonly string[];
  setRunners: React.Dispatch<React.SetStateAction<RegistrantRow[]>>;
}) {
  const [editingRunner, setEditingRunner] = useState<RegistrantRow | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const open = (runnerId: string) => {
    const runner = runners.find(r => r.id === runnerId);
    if (runner) {
      // The row carries the shirt size as `size`; the route takes it as
      // `singletSize`, so without this the field opened blank.
      setEditingRunner({ ...runner, singletSize: runner.size ?? '' });
      setIsOpen(true);
    }
  };

  const close = () => {
    setIsOpen(false);
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      setEditingRunner(null);
    }, CLOSE_MS);
  };

  // How many items the person being edited holds on this order, by who they
  // are on the list rather than by what is being typed.
  const editedRow = editingRunner ? runners.find(r => r.id === editingRunner.id) : undefined;
  const itemCount = editedRow?.multiCategory
    ? runners.filter(r => r.registrationId === editedRow.registrationId && personKey(r) === personKey(editedRow)).length
    : 1;

  const element = (
    <RunnerEditModal
      runner={editingRunner}
      itemCount={itemCount}
      setRunner={setEditingRunner}
      isOpen={isOpen}
      isClosing={isClosing}
      raceDay={raceDay}
      communities={communities}
      onClose={close}
      onSaved={saved =>
        setRunners(current =>
          current.map(r => {
            if (r.id === saved.id) return mergeSavedRunner(r, saved, raceDay);
            const followed = saved.samePerson?.find((other: { id: string }) => other.id === r.id);
            if (followed) return mergeSavedRunner(r, followed, raceDay);
            // The other half of a couple names this runner on its own row.
            return r.couplePartnerId === saved.id
              ? { ...r, couplePartner: `${saved.firstName} ${saved.lastName}` }
              : r;
          }),
        )
      }
    />
  );

  return { open, element };
}

"use client";

import { useState } from 'react';
import { useAlert } from '@/components/ui/AlertProvider';
import { coupleSwitchPrompt, isCouple } from '@/lib/category-group';
import { validateRunner, type RunnerErrors, type RunnerField } from '@/app/events/[slug]/register/validation';
import {
  asCouple,
  coupleCategoryOf,
  droppedByCouple,
  emptyRunner,
  resolvedRunners,
  withCategoryPicked,
  withoutRunner,
  type StaffEvent,
  type StaffRunner,
} from './staff-registration';

/**
 * The staff form's runner list and its field errors: every edit, adding and
 * removing a runner, and a change of category, which for a couple moves the
 * whole order (`withCategoryPicked`).
 */
export function useStaffRunners(event: StaffEvent, validatedEvent: Parameters<typeof validateRunner>[1]) {
  const { confirm } = useAlert();
  const soleCategory = event.soleCategoryId;
  const [runners, setRunners] = useState<StaffRunner[]>(() => {
    const first = [emptyRunner(0, soleCategory)];
    return coupleCategoryOf(first, event.categories) ? asCouple(first, soleCategory) : first;
  });
  const [runnerErrors, setRunnerErrors] = useState<RunnerErrors[]>([]);
  const couple = coupleCategoryOf(runners, event.categories) ?? null;

  const changeRunner = (index: number, patch: Partial<StaffRunner>) => {
    setRunners(current => current.map((runner, i) => (i === index ? { ...runner, ...patch } : runner)));
    setRunnerErrors(current => {
      if (!current[index]) return current;
      const next = [...current];
      const cleared = { ...next[index] };
      for (const field of Object.keys(patch)) delete cleared[field as RunnerField];
      next[index] = cleared;
      return next;
    });
  };

  const changeCategory = async (index: number, categoryId: string) => {
    const target = event.categories.find(c => c.id === categoryId);
    const prompt = isCouple(target)
      ? coupleSwitchPrompt({
          name: target?.name ?? 'This category',
          index,
          runnerCount: runners.length,
          alreadyCouple: couple !== null,
          secondHasCategory: Boolean(runners[1]?.categoryId),
          dropped: droppedByCouple(runners),
        })
      : null;
    if (prompt) {
      const agreed = await confirm({ variant: 'danger', confirmLabel: 'Switch to Couple', ...prompt });
      if (!agreed) return;
    }
    const next = withCategoryPicked(runners, index, categoryId, event);
    setRunners(next);
    // Errors follow their runner; one who moved loses what the move answers.
    setRunnerErrors(
      next.map(runner => {
        const before = runners.findIndex(r => r.key === runner.key);
        if (runner === runners[before]) return runnerErrors[before] ?? {};
        const errors = { ...runnerErrors[before] };
        delete errors.categoryId;
        delete errors.addOns;
        return errors;
      }),
    );
  };

  const addRunner = () => setRunners(current => [...current, emptyRunner(current.length, soleCategory)]);

  const removeRunner = (index: number) => {
    setRunners(current => withoutRunner(current, index));
    setRunnerErrors(current => current.filter((_, i) => i !== index));
  };

  // One field, checked as staff leave it, with the save's own rule — only a
  // filled one, so tabbing through an empty form does not paint it red.
  const checkField = (index: number, field: RunnerField) => {
    const runner = resolvedRunners(runners)[index];
    const value = runner?.[field as keyof StaffRunner];
    if (typeof value !== 'string' || value.trim() === '') return;
    const message = validateRunner(runner, validatedEvent)[field];
    setRunnerErrors(current => {
      const next = [...current];
      next[index] = { ...next[index], [field]: message };
      return next;
    });
  };

  return { runners, runnerErrors, setRunnerErrors, couple, changeRunner, changeCategory, addRunner, removeRunner, checkField };
}

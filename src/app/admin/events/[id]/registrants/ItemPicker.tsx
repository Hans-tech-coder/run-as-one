"use client";

/**
 * *Which Item?* — asked before a row action that works on one item, when the
 * row is a runner holding several (person-rows.tsx): Change Category, Category
 * Payment, History, Refund, Delete, and Edit where the items have shirt sizes.
 *
 * `ask` hands back the item's id. It opens nothing when there is one item to
 * pick from, so an ordinary event's menu works as it always has.
 */

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { RegistrantRow } from './RegistrantsTable';

/** Kept in step with the panel's closing transition (`.t-modal`). */
const CLOSE_MS = 150;

type Question = { title: string; items: RegistrantRow[]; onPick: (runnerId: string) => void };

export function useItemPicker() {
  const [question, setQuestion] = useState<Question | null>(null);

  const ask = (title: string, items: RegistrantRow[], onPick: (runnerId: string) => void) => {
    if (items.length === 1) onPick(items[0].id);
    else if (items.length > 1) setQuestion({ title, items, onPick });
  };

  return { ask, element: question && <ItemPicker {...question} onClose={() => setQuestion(null)} /> };
}

function ItemPicker({ title, items, onPick, onClose }: Question & { onClose: () => void }) {
  const [visible, setVisible] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => {
      setVisible(true);
      panel.current?.querySelector<HTMLButtonElement>('[data-item]')?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
      opener?.focus?.();
    };
  }, []);

  const close = () => {
    setVisible(false);
    setTimeout(onClose, CLOSE_MS);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:p-3 bg-[var(--dash-scrim)] transition-opacity duration-200 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-picker-title"
        className={`t-modal admin-modal-panel w-full max-w-md bg-[var(--dash-panel-solid)] border border-[var(--dash-border)] rounded-panel shadow-2xl flex flex-col ${visible ? 'is-open' : 'is-closing'}`}
      >
        <div className="p-6 max-sm:px-4 max-sm:py-3 border-b border-[var(--dash-border)] flex justify-between items-start gap-4 shrink-0">
          <div className="min-w-0">
            <h3 id="item-picker-title" className="text-xl font-semibold text-primary m-0">{title}</h3>
            <p className="text-sm text-secondary mt-1 m-0 [overflow-wrap:anywhere]">
              {items[0].name} &middot; Which item?
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="w-11 h-11 -m-3 shrink-0 flex items-center justify-center rounded-control text-secondary hover:text-primary transition-colors bg-transparent border-none cursor-pointer p-0"
          >
            <X size={20} />
          </button>
        </div>
        <div className="admin-modal-body p-6 max-sm:p-4 flex flex-col gap-2">
          {items.map(item => (
            <button
              key={item.id}
              type="button"
              data-item
              onClick={() => {
                onClose();
                onPick(item.id);
              }}
              className="w-full min-h-11 text-left rounded-control border border-[var(--dash-border)] bg-[var(--ink-02)] hover:border-[var(--ink-20)] px-4 py-3 cursor-pointer transition-colors"
            >
              <span className="block text-sm font-medium text-primary">{item.category}</span>
              <span className="block text-xs text-secondary">
                {[item.runnerRef, item.size && `Size ${item.size}`, item.kitClaimedLabel && 'Kit released'].filter(Boolean).join(' · ')}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, CheckCircle2 } from 'lucide-react';
import CategoryPrice from '@/components/CategoryPrice';
import { unitPrice } from '@/lib/category-group';
import { CategorySalePrice } from '@/lib/discount';

/**
 * Full view of what one option includes — the organizer's list, the poster, or
 * both, since either is optional.
 *
 * The picker shows posters as fixed-size thumbnails so every option stays
 * comparable at a glance; this is where a runner actually reads one. Selecting
 * is offered here too, because someone who opened the poster to decide should
 * not have to close it and hunt for the row again.
 *
 * Portalled to <body> because position: fixed is not enough here. The picker
 * renders inside .glass-panel (backdrop-filter, and overflow-hidden) and
 * .animate-fade-in (an animated transform) — each of which makes itself the
 * containing block for fixed descendants, so left inline the overlay is
 * positioned against the form panel and then clipped by it.
 *
 * An add-on opens here too (RunnerAddOns.tsx), with its own words: a subtitle,
 * its description, every poster it has, and Add / Added / Sold out on the
 * button in place of Choose / Selected / Full.
 */
export default function PosterLightbox({
  category,
  isSelected,
  isFull = false,
  sale,
  subtitle = "What's Included",
  labels,
  onSelect,
  onClose,
}: {
  category: {
    name: string;
    price: number;
    groupSize?: number | null;
    imageUrl?: string | null;
    /** Every poster, in order, when there are several; wins over `imageUrl`. */
    imageUrls?: string[] | null;
    description?: string | null;
    inclusions?: string[] | null;
  };
  subtitle?: string;
  /** The button's three states, when they are not an option's. */
  labels?: { choose: string; selected: string; full: string };
  isSelected: boolean;
  /**
   * Whether this option has reached its slot limit. The picker's own row is
   * already disabled in that case, and this button would otherwise be a second
   * way to choose the same sold-out option.
   */
  isFull?: boolean;
  /**
   * What a promotion has repriced this option to, if one has. Passed down from
   * the picker so the poster quotes the same pair of numbers as the row it was
   * opened from — this panel covers that row, and a price that changed on the
   * way in would be the one thing the runner could compare it against.
   */
  sale?: CategorySalePrice;
  onSelect: () => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);
  const inclusions = category.inclusions ?? [];
  const images = category.imageUrls?.length ? category.imageUrls : category.imageUrl ? [category.imageUrl] : [];
  const description = category.description?.trim() ?? '';

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    // Escape closes, because a full-screen image with no visible page behind it
    // is exactly where people reach for it first.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!mounted) return null;

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="poster-lightbox"
        role="dialog"
        aria-modal="true"
        aria-label={`${category.name}: ${subtitle}`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 p-4 border-b border-white/10">
          <div className="min-w-0">
            <div className="font-bold text-white uppercase tracking-wide truncate">
              {category.name}
            </div>
            <div className="text-sm text-secondary">{subtitle}</div>
          </div>
          <div className="ml-auto shrink-0">
            <CategoryPrice
              price={unitPrice(category)}
              sale={sale}
              dimmed={isFull}
              className="text-lg font-bold text-accent-orange shrink-0"
            />
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close poster"
            className="shrink-0 w-11 h-11 flex items-center justify-center rounded-control text-secondary hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={22} />
          </button>
        </div>

        {/* Scrolls as one, so a long list under a tall poster stays reachable
            without the header or the choose button leaving the screen. */}
        <div className="poster-lightbox-scroll">
          {images.map((url, idx) => (
            <div key={url} className="poster-lightbox-body">
              <img src={url} alt={idx === 0 ? `${category.name} poster` : ''} />
            </div>
          ))}

          {description && (
            <p className="m-0 p-4 text-sm leading-relaxed text-white/90 whitespace-pre-line">{description}</p>
          )}

          {inclusions.length > 0 && (
            <ul className="flex flex-col gap-2 p-4">
              {inclusions.map((item, idx) => (
                <li key={idx} className="flex items-center gap-3 text-white/90">
                  <CheckCircle2
                    size={18}
                    aria-hidden="true"
                    className="text-accent-blue shrink-0"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="p-4 border-t border-white/10">
          <button
            type="button"
            disabled={isFull}
            onClick={() => {
              onSelect();
              onClose();
            }}
            className={`w-full min-h-11 rounded-control font-bold uppercase tracking-wide transition-colors ${
              isFull
                ? 'bg-white/5 text-white/50 border border-white/10 cursor-not-allowed'
                : isSelected
                  ? 'bg-accent-orange/15 text-accent-orange border border-accent-orange'
                  : 'bg-accent-orange text-black hover:bg-accent-orange/90'
            }`}
          >
            {isFull ? (
              // Says which option is gone, not just that something is. The
              // runner opened this panel to compare, and they are still free
              // to read what it included and pick another.
              labels?.full ?? `${category.name} Is Full`
            ) : isSelected ? (
              <span className="flex items-center justify-center gap-2">
                <Check size={18} aria-hidden="true" /> {labels?.selected ?? 'Selected'}
              </span>
            ) : (
              labels?.choose ?? `Choose ${category.name}`
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

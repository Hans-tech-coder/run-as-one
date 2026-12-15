"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CloudOff, RefreshCw, Search, Trash2, Undo2, X } from 'lucide-react';
import { useAlert } from '@/components/ui/AlertProvider';
import type { KitRosterOrder } from '@/lib/kit-claim';
import { formatKitCode, normalizeKitCode } from '@/lib/kit-code';
import KitScanner from './KitScanner';
import { useKitDesk } from './useKitDesk';
import type { LocalClaim } from './kit-claim-store';

/**
 * The kit-claim desk (QR_KIT_CLAIM_PLAN.md): find an order by its QR, its code
 * or a name, tick who is collecting, release. Works with no signal; the strip
 * at the top always says how much of this phone's work is still unsynced.
 */

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' });

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Manila',
  });

function claimLine(claim: LocalClaim): string {
  return claim.pending
    ? `Released ${time(claim.at)} on this phone · not synced yet`
    : `Released ${time(claim.at)}${claim.by ? ` by ${claim.by}` : ''}`;
}

export default function KitClaimDesk({ eventId }: { eventId: string }) {
  const desk = useKitDesk(eventId);
  const { confirm, alert, toast } = useAlert();
  const [open, setOpen] = useState<KitRosterOrder | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [miss, setMiss] = useState<string | null>(null);

  // The page loads offline only through this worker (D12); registered here so
  // no other admin screen installs it. This visit's scripts loaded before the
  // worker could see them, so it is handed their URLs to keep.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    void (async () => {
      try {
        await navigator.serviceWorker.register('/kit-claim-sw.js', { scope: '/admin/events/' });
        const ready = await navigator.serviceWorker.ready;
        const urls = performance
          .getEntriesByType('resource')
          .map(entry => entry.name)
          .filter(name => name.includes('/_next/static/'));
        ready.active?.postMessage({ type: 'cache', urls: [location.pathname, ...urls] });
      } catch {
        // No worker (a private window, an old browser): the desk still works
        // while the page stays open; it just cannot be reopened offline.
      }
    })();
  }, []);

  const orders = useMemo(() => desk.roster?.orders ?? [], [desk.roster]);
  const byCode = useMemo(() => new Map(orders.map(order => [order.code, order])), [orders]);
  const runnerCount = useMemo(() => orders.reduce((sum, order) => sum + order.runners.length, 0), [orders]);
  const claimedCount = useMemo(
    () => orders.reduce((sum, order) => sum + order.runners.filter(r => desk.claims.has(r.id)).length, 0),
    [orders, desk.claims],
  );

  const openOrder = useCallback(
    (order: KitRosterOrder) => {
      setOpen(order);
      setMiss(null);
      setQuery('');
      setPicked(new Set(order.runners.filter(r => !desk.claims.has(r.id)).map(r => r.id)));
    },
    [desk.claims],
  );

  const findCode = useCallback(
    (code: string) => {
      const order = byCode.get(code);
      if (order) openOrder(order);
      else setMiss(code);
    },
    [byCode, openOrder],
  );

  // A duplicate reported by the last sync: say so once, then forget it.
  const { duplicates, clearDuplicates } = desk;
  useEffect(() => {
    if (duplicates.length === 0) return;
    void alert({
      title: 'Already Released Elsewhere',
      message: `${duplicates.length === 1 ? 'One kit' : `${duplicates.length} kits`} released on this phone had already been released on another phone. ${
        duplicates.length === 1 ? 'It is' : 'They are'
      } listed for review on the Registrants page. Check with the runner and the other desk.`,
      variant: 'danger',
    });
    clearDuplicates();
  }, [duplicates, clearDuplicates, alert]);

  const results = useMemo(() => {
    const words = query.trim().toLowerCase();
    if (words.length < 2) return [];
    return orders
      .filter(
        order =>
          order.orderRef.toLowerCase().includes(words) ||
          order.contact.toLowerCase().includes(words) ||
          order.runners.some(r => r.name.toLowerCase().includes(words)),
      )
      .slice(0, 20);
  }, [orders, query]);

  const release = async () => {
    if (!open || picked.size === 0) return;
    const count = picked.size;
    await desk.release([...picked]);
    toast({ message: `Released ${count} kit${count === 1 ? '' : 's'} for ${open.orderRef}.`, variant: 'success' });
    setOpen(null);
  };

  const undo = async (runnerName: string, runnerId: string) => {
    const ok = await confirm({
      title: 'Undo This Release?',
      message: `${runnerName}'s kit will show as not released. Do this only if the kit is back at the desk.`,
      confirmLabel: 'Undo Release',
      cancelLabel: 'Keep It',
    });
    if (ok) await desk.undo(runnerId);
  };

  const removeFromPhone = async () => {
    const ok = await confirm({
      title: 'Remove From This Phone?',
      message: 'The roster and the record of released kits will be deleted from this phone. Do this when the kit claim is over.',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep',
      variant: 'danger',
    });
    if (!ok) return;
    if (!(await desk.removeFromPhone())) {
      await alert({
        title: 'Not Synced Yet',
        message: `${desk.waiting} release${desk.waiting === 1 ? ' has' : 's have'} not reached the server. Connect to the internet and sync first.`,
        variant: 'danger',
      });
    }
  };

  if (!desk.loaded) {
    return <p className="text-secondary">Opening the kit-claim desk…</p>;
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      {/* The strip: is this phone connected, and is everything it did on the server. */}
      <section aria-label="Sync status" className="admin-panel flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {desk.online ? (
            <span className="status-badge success">Online</span>
          ) : (
            <span className="status-badge pending inline-flex items-center gap-1.5">
              <CloudOff size={14} aria-hidden="true" /> Offline
            </span>
          )}
          {desk.waiting > 0 ? (
            <span className="status-badge pending">{desk.waiting} Waiting to Sync</span>
          ) : (
            desk.syncedAt && <span className="status-badge neutral">All Synced {time(desk.syncedAt)}</span>
          )}
          {desk.roster && (
            <span className="ml-auto font-mono text-sm tabular-nums text-primary">
              {claimedCount} / {runnerCount} released
            </span>
          )}
        </div>
        {desk.problem === 'signed-out' && (
          <p role="alert" className="status-note pending m-0 text-sm">
            You are signed out. Releases stay on this phone; sign in again in this browser to sync them.
          </p>
        )}
        {desk.roster && (
          <p className="m-0 text-xs text-secondary">
            Roster downloaded {dateTime(desk.roster.downloadedAt)}. Orders paid after that are not on this phone until
            you update it.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-filter min-h-11 gap-2"
            onClick={() => void desk.sync()}
            disabled={!desk.online || desk.syncing || !desk.roster}
          >
            <RefreshCw size={16} aria-hidden="true" className={desk.syncing ? 'animate-spin' : ''} />
            Sync Now
          </button>
          <button
            type="button"
            className="btn-filter min-h-11 gap-2"
            onClick={async () => {
              if (!(await desk.downloadRoster())) {
                toast({ message: 'The roster could not be downloaded. Check the connection.', variant: 'error' });
              }
            }}
            disabled={!desk.online || desk.downloading}
          >
            <RefreshCw size={16} aria-hidden="true" className={desk.downloading ? 'animate-spin' : ''} />
            {desk.roster ? 'Update Roster' : 'Download Roster'}
          </button>
          {desk.roster && (
            <button type="button" className="btn-filter min-h-11 gap-2" onClick={() => void removeFromPhone()}>
              <Trash2 size={16} aria-hidden="true" />
              Remove From This Phone
            </button>
          )}
        </div>
      </section>

      {!desk.roster ? (
        <section className="admin-panel p-6 text-center text-secondary">
          {desk.online
            ? desk.downloading
              ? 'Downloading the roster…'
              : 'The roster could not be downloaded. Try Download Roster again.'
            : 'This phone has no roster for this race yet. Connect to the internet once to download it; after that the desk works offline.'}
        </section>
      ) : open ? (
        <OrderPanel
          order={open}
          claims={desk.claims}
          picked={picked}
          onToggle={runnerId =>
            setPicked(current => {
              const next = new Set(current);
              if (next.has(runnerId)) next.delete(runnerId);
              else next.add(runnerId);
              return next;
            })
          }
          onRelease={() => void release()}
          onUndo={(name, id) => void undo(name, id)}
          onClose={() => setOpen(null)}
        />
      ) : null}

      {desk.roster && (
        <section aria-label="Find an order" className="admin-panel flex flex-col gap-4 p-4">
          <KitScanner paused={open !== null} onCode={findCode} />
          <form
            className="flex gap-2"
            onSubmit={event => {
              event.preventDefault();
              const code = normalizeKitCode(query);
              if (code) findCode(code);
            }}
          >
            {/* Full width and the Find button's 48px: the shared search box is
                capped at 400px and 40px for toolbars, which this is not. */}
            <div className="search-wrapper flex-1 !max-w-none">
              <Search className="search-icon" size={16} aria-hidden="true" />
              <input
                className="search-input !h-12 w-full !text-base"
                value={query}
                onChange={event => {
                  setQuery(event.target.value);
                  setMiss(null);
                }}
                placeholder="Kit code, name or order ref"
                aria-label="Kit code, runner name or order reference"
                autoComplete="off"
                enterKeyHint="search"
              />
            </div>
            <button type="submit" className="btn-light h-12">
              Find
            </button>
          </form>
          {miss && (
            <p role="alert" className="status-note pending m-0 text-sm">
              No order with code {formatKitCode(miss)} is on this phone. If it was paid recently, update the roster and
              scan again.
            </p>
          )}
          {results.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {results.map(order => {
                const out = order.runners.filter(r => desk.claims.has(r.id)).length;
                return (
                  <li key={order.code}>
                    <button
                      type="button"
                      onClick={() => openOrder(order)}
                      className="flex min-h-11 w-full flex-col items-start gap-0.5 rounded-panel border border-[var(--dash-border)] px-4 py-3 text-left hover:bg-[var(--dash-hover)]"
                    >
                      <span className="font-semibold text-primary">{[...new Set(order.runners.map(r => r.name))].join(', ')}</span>
                      <span className="text-xs text-secondary">
                        {order.orderRef} · {out} of {order.runners.length} released
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function OrderPanel({
  order,
  claims,
  picked,
  onToggle,
  onRelease,
  onUndo,
  onClose,
}: {
  order: KitRosterOrder;
  claims: Map<string, LocalClaim>;
  picked: Set<string>;
  onToggle: (runnerId: string) => void;
  onRelease: () => void;
  onUndo: (runnerName: string, runnerId: string) => void;
  onClose: () => void;
}) {
  const count = picked.size;
  return (
    <section aria-labelledby="kit-order-title" className="admin-panel flex flex-col gap-4 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="kit-order-title" className="m-0 font-mono text-base font-bold tracking-wide text-primary">
            {order.orderRef}
          </h2>
          <p className="m-0 text-sm text-secondary">Registered by {order.contact}</p>
        </div>
        <button type="button" className="btn-filter min-h-11 gap-1.5" onClick={onClose}>
          <X size={16} aria-hidden="true" /> Close
        </button>
      </div>

      {order.delivery && (
        <p className="status-note pending m-0 flex items-start gap-2 text-sm">
          <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          This order chose delivery. Release here only if the organizer allows it.
        </p>
      )}

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {order.runners.map(runner => {
          const claim = claims.get(runner.id);
          const chosen = picked.has(runner.id);
          return (
            <li key={runner.id} className="rounded-panel border border-[var(--dash-border)] p-3">
              {claim ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="m-0 font-semibold text-primary">{runner.name}</p>
                    <p className="m-0 text-xs text-secondary">
                      {runner.category}
                      {runner.size ? ` · ${runner.size}` : ''}
                    </p>
                    <p className="m-0 mt-1 text-xs font-semibold text-accent-blue-ink">{claimLine(claim)}</p>
                  </div>
                  <button
                    type="button"
                    className="btn-filter min-h-11 gap-1.5"
                    onClick={() => onUndo(runner.name, runner.id)}
                  >
                    <Undo2 size={16} aria-hidden="true" /> Undo
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => onToggle(runner.id)}
                  className="flex min-h-11 w-full items-center gap-3 text-left"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-chip border ${
                      chosen ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--dash-inverse-fg)]' : 'border-[var(--ink-20)]'
                    }`}
                  >
                    {chosen && <Check size={14} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-primary">{runner.name}</span>
                    <span className="block text-xs text-secondary">
                      {runner.category}
                      {runner.size ? ` · ${runner.size}` : ''}
                    </span>
                  </span>
                </button>
              )}
              {runner.needsConsent && (
                <p className="status-note pending m-0 mt-2 text-xs">
                  Minor with no guardian consent on file. Ask the parent or guardian before releasing.
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        className="btn-light min-h-11 w-full"
        disabled={count === 0}
        onClick={onRelease}
      >
        {count === 0 ? 'Choose Who Is Collecting' : `Release ${count} Kit${count === 1 ? '' : 's'}`}
      </button>
    </section>
  );
}

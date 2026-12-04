"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KitActionInput, KitClaimState, KitOutcome, KitRosterOrder } from '@/lib/kit-claim';
import {
  EMPTY_DESK,
  currentClaims,
  deviceId as readDeviceId,
  readDesk,
  removeDesk,
  writeDesk,
  type DeskRecord,
} from './kit-claim-store';

/**
 * The kit-claim desk's state and its sync loop (QR_KIT_CLAIM_PLAN.md D5, D11).
 *
 * Every release is written to the phone first and sent after, so a release
 * never waits on the signal. Sync runs after a release (a moment later, so a
 * family of four goes as one request), when the phone comes back online, when
 * the page is shown again, and every two minutes while it is open and
 * visible — never while hidden, so a phone left on the table does not keep
 * the database awake. Each sync also brings back what the other phones did.
 */

const SYNC_EVERY_MS = 2 * 60_000;
const SYNC_AFTER_RELEASE_MS = 1_500;

export type SyncProblem = 'signed-out' | 'failed' | null;

export function useKitDesk(eventId: string) {
  const [desk, setDesk] = useState<DeskRecord>(EMPTY_DESK);
  const [loaded, setLoaded] = useState(false);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [problem, setProblem] = useState<SyncProblem>(null);
  /** Releases the server stored as duplicates in the last sync, for the desk to say so. */
  const [duplicates, setDuplicates] = useState<string[]>([]);

  // The latest desk for the async work below, which outlives the render it
  // started in; every change goes through `save` so this and IndexedDB agree.
  const deskRef = useRef(desk);
  const device = useRef<string | null>(null);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(
    async (next: DeskRecord) => {
      deskRef.current = next;
      setDesk(next);
      await writeDesk(eventId, next);
    },
    [eventId],
  );

  const sync = useCallback(async () => {
    if (busy.current || !navigator.onLine || !deskRef.current.roster) return;
    busy.current = true;
    setSyncing(true);
    const sent = deskRef.current.queue;
    try {
      device.current ??= await readDeviceId();
      const response = await fetch(`/api/admin/events/${eventId}/kit-claim/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: device.current, actions: sent }),
      });
      if (response.status === 401) {
        setProblem('signed-out');
        return;
      }
      if (!response.ok) {
        setProblem('failed');
        return;
      }
      const data = (await response.json()) as {
        outcomes: Record<string, KitOutcome>;
        claims: KitClaimState[];
        syncedAt: string;
      };
      const sentIds = new Set(sent.map(a => a.id));
      // Releases made while this request was out stay queued for the next one.
      const queue = deskRef.current.queue.filter(a => !sentIds.has(a.id));
      await save({ ...deskRef.current, serverClaims: data.claims, queue, syncedAt: data.syncedAt });
      setProblem(null);
      const dup = sent.filter(a => data.outcomes[a.id] === 'DUPLICATE').map(a => a.runnerId);
      if (dup.length > 0) setDuplicates(dup);
    } catch {
      // No signal after all, or the request was cut: the queue stays and the
      // next trigger tries again.
      setProblem('failed');
    } finally {
      busy.current = false;
      setSyncing(false);
    }
  }, [eventId, save]);

  const syncSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void sync(), SYNC_AFTER_RELEASE_MS);
  }, [sync]);

  const downloadRoster = useCallback(async (): Promise<boolean> => {
    setDownloading(true);
    try {
      const response = await fetch(`/api/admin/events/${eventId}/kit-claim/roster`, { cache: 'no-store' });
      if (response.status === 401) {
        setProblem('signed-out');
        return false;
      }
      if (!response.ok) return false;
      const data = (await response.json()) as {
        title: string;
        downloadedAt: string;
        orders: KitRosterOrder[];
        claims: KitClaimState[];
      };
      await save({
        ...deskRef.current,
        roster: { title: data.title, downloadedAt: data.downloadedAt, orders: data.orders },
        serverClaims: data.claims,
      });
      setProblem(null);
      // Anything released here while the old roster was on the phone goes now.
      if (deskRef.current.queue.length > 0) void sync();
      return true;
    } catch {
      return false;
    } finally {
      setDownloading(false);
    }
  }, [eventId, save, sync]);

  // Open: what the phone already has, then the roster if it has none.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await readDesk(eventId).catch(() => EMPTY_DESK);
      if (cancelled) return;
      deskRef.current = stored;
      setDesk(stored);
      setLoaded(true);
      setOnline(navigator.onLine);
      if (!navigator.onLine) return;
      if (!stored.roster) await downloadRoster();
      else void sync();
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId, downloadRoster, sync]);

  // The triggers: back online, shown again, and the slow beat while visible.
  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      void sync();
    };
    const goOffline = () => setOnline(false);
    const shown = () => {
      if (document.visibilityState === 'visible') void sync();
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    document.addEventListener('visibilitychange', shown);
    const beat = setInterval(() => {
      if (document.visibilityState === 'visible') void sync();
    }, SYNC_EVERY_MS);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      document.removeEventListener('visibilitychange', shown);
      clearInterval(beat);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [sync]);

  const release = useCallback(
    async (runnerIds: string[]) => {
      const at = new Date().toISOString();
      const actions: KitActionInput[] = runnerIds.map(runnerId => ({
        id: crypto.randomUUID(),
        runnerId,
        action: 'CLAIM',
        at,
      }));
      await save({ ...deskRef.current, queue: [...deskRef.current.queue, ...actions] });
      syncSoon();
    },
    [save, syncSoon],
  );

  const undo = useCallback(
    async (runnerId: string) => {
      const claim = currentClaims(deskRef.current).get(runnerId);
      if (!claim) return;
      const action: KitActionInput = {
        id: crypto.randomUUID(),
        runnerId,
        action: 'UNDO',
        undoes: claim.claimId,
        at: new Date().toISOString(),
      };
      await save({ ...deskRef.current, queue: [...deskRef.current.queue, action] });
      syncSoon();
    },
    [save, syncSoon],
  );

  /** Take this race's roster off the phone. Refused while releases are still unsynced. */
  const removeFromPhone = useCallback(async (): Promise<boolean> => {
    if (deskRef.current.queue.length > 0) return false;
    await removeDesk(eventId);
    deskRef.current = EMPTY_DESK;
    setDesk(EMPTY_DESK);
    return true;
  }, [eventId]);

  const claims = useMemo(() => currentClaims(desk), [desk]);

  return {
    loaded,
    online,
    syncing,
    downloading,
    problem,
    roster: desk.roster,
    claims,
    waiting: desk.queue.length,
    syncedAt: desk.syncedAt,
    duplicates,
    clearDuplicates: () => setDuplicates([]),
    sync,
    downloadRoster,
    release,
    undo,
    removeFromPhone,
  };
}

/**
 * What a staff phone keeps for the kit-claim desk, in IndexedDB
 * (QR_KIT_CLAIM_PLAN.md D9): one record per race — the roster, whose kits are
 * out, and the releases not yet synced — plus this phone's device id.
 *
 * IndexedDB rather than localStorage because a race's roster can run to
 * hundreds of kilobytes and localStorage is capped at about 5 MB per site and
 * blocks the page while it writes. A key-value store is all this needs, so it
 * is a few lines here rather than a dependency.
 */

import type { KitActionInput, KitClaimState, KitRosterOrder } from '@/lib/kit-claim';

/** A runner whose kit is out, as this phone knows it. `pending`: released here, not synced yet. */
export type LocalClaim = { at: string; by: string; claimId: string; pending: boolean };

export type DeskRecord = {
  roster: { title: string; downloadedAt: string; orders: KitRosterOrder[] } | null;
  /** Whose kits are out, from the last sync, before this phone's queue is laid over it. */
  serverClaims: KitClaimState[];
  queue: KitActionInput[];
  syncedAt: string | null;
};

export const EMPTY_DESK: DeskRecord = { roster: null, serverClaims: [], queue: [], syncedAt: null };

const DB_NAME = 'rao-kit-claim';
const STORE = 'kv';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const deskKey = (eventId: string) => `desk:${eventId}`;

export async function readDesk(eventId: string): Promise<DeskRecord> {
  const stored = await run<DeskRecord | undefined>('readonly', store => store.get(deskKey(eventId)));
  return stored ?? EMPTY_DESK;
}

export function writeDesk(eventId: string, desk: DeskRecord): Promise<unknown> {
  return run('readwrite', store => store.put(desk, deskKey(eventId)));
}

export function removeDesk(eventId: string): Promise<unknown> {
  return run('readwrite', store => store.delete(deskKey(eventId)));
}

/** This phone's id, made once: shown on a duplicate so staff know which phone it came from. */
export async function deviceId(): Promise<string> {
  const stored = await run<string | undefined>('readonly', store => store.get('device'));
  if (stored) return stored;
  const made = crypto.randomUUID();
  await run('readwrite', store => store.put(made, 'device'));
  return made;
}

/**
 * Whose kits are out as this phone should show it: the last sync's answer,
 * with this phone's unsynced releases and undos laid over it in order.
 */
export function currentClaims(desk: DeskRecord): Map<string, LocalClaim> {
  const claims = new Map<string, LocalClaim>();
  for (const claim of desk.serverClaims) {
    claims.set(claim.runnerId, { at: claim.at, by: claim.by, claimId: claim.claimId, pending: false });
  }
  for (const action of desk.queue) {
    if (action.action === 'CLAIM' && !claims.has(action.runnerId)) {
      claims.set(action.runnerId, { at: action.at, by: '', claimId: action.id, pending: true });
    } else if (action.action === 'UNDO' && claims.get(action.runnerId)?.claimId === action.undoes) {
      claims.delete(action.runnerId);
    }
  }
  return claims;
}

/**
 * On an explicit Log Out (AdminShell), what this phone keeps for the desk is
 * wiped so the next person on a shared phone cannot read it offline: every
 * race's roster (runner names, kit codes, order refs, sizes) and the desk
 * pages the service worker kept (public/kit-claim-sw.js). A race with releases
 * not yet synced keeps its record, since dropping it would lose kits already
 * handed over; the page copies then stay too, so that desk can still open
 * offline and sync later. Best effort: a failure here never stops the log out.
 */
export async function clearKitClaimOnLogout(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  // Opening creates the database, so a browser that never ran the desk is
  // left alone where the browser can say which databases exist.
  if (typeof indexedDB.databases === 'function') {
    const names = (await indexedDB.databases()).map(info => info.name);
    if (!names.includes(DB_NAME)) return;
  }
  const keys = await run<IDBValidKey[]>('readonly', store => store.getAllKeys());
  let unsynced = false;
  for (const key of keys) {
    if (typeof key !== 'string' || !key.startsWith('desk:')) continue;
    const desk = await run<DeskRecord | undefined>('readonly', store => store.get(key));
    if (desk && desk.queue.length > 0) {
      unsynced = true;
      continue;
    }
    await run('readwrite', store => store.delete(key));
  }
  if (unsynced || typeof window === 'undefined' || !('caches' in window)) return;
  const names = await window.caches.keys();
  await Promise.all(names.filter(name => name.startsWith('rao-kit-claim-')).map(name => window.caches.delete(name)));
}

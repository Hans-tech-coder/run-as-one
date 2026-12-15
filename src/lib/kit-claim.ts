/**
 * Kit claim: who may release kits for a race, what a staff phone downloads to
 * work offline, and how what it did is applied when it syncs
 * (QR_KIT_CLAIM_PLAN.md).
 *
 * The rule this module owns: **the first release of a runner's kit to reach
 * the server is the one that counts, and sending the same release twice
 * stores it once.**
 *
 * - Each release or undo carries an id the phone made (`KitClaim.id`). A sync
 *   retried after a dropped connection finds the id already stored and gets
 *   back the outcome it had the first time (D5).
 * - A release is applied with a conditional update on `Runner.kitClaimId`
 *   being null, so two phones syncing at the same moment cannot both win. The
 *   loser is stored as DUPLICATE and waits on the Registrants screen for a
 *   person to look at it (D6): two staff handed out the same kit, or one kit
 *   twice, and only a person at the desk can say which.
 * - An undo names the release it reverses and clears the runner only while
 *   that release is still the current one (D7), so an undo from a phone that
 *   had not heard of a later release never erases it.
 *
 * The roster is deliberately thin (D9): what a person at the desk needs to
 * hand over the right kit, and nothing that identifies or reaches the runner
 * beyond their name. It ends up on staff phones.
 */

import 'server-only';
import { Prisma } from '@prisma/client';
import prisma from './db';
import { can, type Actor } from './actor';
import { LOGISTICS_METHODS, asLogisticsMethod } from './registration-codes';
import { needsGuardianConsent } from './minor-consent';
import { chartSize } from './client-race-report';

export const KIT_ACTIONS = ['CLAIM', 'UNDO'] as const;
export type KitAction = (typeof KIT_ACTIONS)[number];

export const KIT_OUTCOMES = ['APPLIED', 'DUPLICATE', 'IGNORED'] as const;
export type KitOutcome = (typeof KIT_OUTCOMES)[number];

/** The most one sync may carry: a phone offline all morning, with room to spare. */
export const MAX_SYNC_ACTIONS = 300;

/** One release or undo as the phone sends it. */
export type KitActionInput = {
  id: string;
  runnerId: string;
  action: KitAction;
  /** For an UNDO: the release it reverses. */
  undoes?: string;
  /** The phone's clock, ISO. */
  at: string;
};

/** A claimed runner as the phone keeps it: id, when, by whom, and which release. */
export type KitClaimState = { runnerId: string; at: string; by: string; claimId: string };

export type KitRosterRunner = {
  id: string;
  name: string;
  category: string;
  size: string;
  /** A minor whose guardian consent is not on file. */
  needsConsent: boolean;
};

export type KitRosterOrder = {
  code: string;
  orderRef: string;
  contact: string;
  delivery: boolean;
  runners: KitRosterRunner[];
};

/** The race a kit-claim route acts on, or null when this actor may not release its kits. */
export async function kitClaimEvent(actor: Actor, eventId: string) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizerId: actor.orgId },
    select: { id: true, title: true, date: true },
  });
  if (!event || !can(actor, 'kit:claim', { organizerId: actor.orgId, eventId })) return null;
  return event;
}

/** Orders whose kits may be released: paid and not removed. */
const CLAIMABLE_ORDER = { status: 'PAID', deletedAt: null } as const;

/** Everything a staff phone needs to work this race's desk offline. */
export async function readKitRoster(event: { id: string; date: string }): Promise<KitRosterOrder[]> {
  const orders = await prisma.registration.findMany({
    where: { eventId: event.id, ...CLAIMABLE_ORDER },
    orderBy: { createdAt: 'asc' },
    select: {
      kitCode: true,
      orderRef: true,
      customerName: true,
      logisticsMethod: true,
      runners: {
        where: { deletedAt: null },
        orderBy: { runnerNo: 'asc' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          singletSize: true,
          birthdate: true,
          guardianConsentAt: true,
          category: { select: { name: true } },
        },
      },
    },
  });
  return orders
    .filter(order => order.runners.length > 0)
    .map(order => ({
      code: order.kitCode,
      orderRef: order.orderRef,
      contact: order.customerName,
      delivery: asLogisticsMethod(order.logisticsMethod) === LOGISTICS_METHODS.DELIVERY,
      runners: order.runners.map(runner => ({
        id: runner.id,
        name: `${runner.firstName} ${runner.lastName}`.trim(),
        category: runner.category.name,
        size: runner.singletSize ? chartSize(runner.singletSize) : '',
        needsConsent: !runner.guardianConsentAt && needsGuardianConsent(runner.birthdate, event.date),
      })),
    }));
}

/** Every runner of this race whose kit is out, for the phones to catch up on. */
export async function readKitClaims(eventId: string): Promise<KitClaimState[]> {
  const runners = await prisma.runner.findMany({
    where: { kitClaimedAt: { not: null }, deletedAt: null, registration: { eventId, ...CLAIMABLE_ORDER } },
    select: { id: true, kitClaimedAt: true, kitClaimedBy: true, kitClaimId: true },
  });
  return runners.map(runner => ({
    runnerId: runner.id,
    at: runner.kitClaimedAt!.toISOString(),
    by: runner.kitClaimedBy ?? '',
    claimId: runner.kitClaimId ?? '',
  }));
}

const ID = /^[A-Za-z0-9-]{8,64}$/;

/** The actions in a sync body, or an error naming what is wrong. */
export function parseKitActions(body: unknown):
  | { ok: true; deviceId: string; actions: KitActionInput[] }
  | { ok: false; error: string } {
  const input = (body ?? {}) as { deviceId?: unknown; actions?: unknown };
  if (typeof input.deviceId !== 'string' || !ID.test(input.deviceId)) {
    return { ok: false, error: 'This phone has no device id. Reload the page and try again.' };
  }
  if (!Array.isArray(input.actions) || input.actions.length > MAX_SYNC_ACTIONS) {
    return { ok: false, error: `A sync carries up to ${MAX_SYNC_ACTIONS} releases.` };
  }
  const actions: KitActionInput[] = [];
  for (const raw of input.actions as Record<string, unknown>[]) {
    const action = raw?.action;
    if (
      typeof raw?.id !== 'string' ||
      !ID.test(raw.id) ||
      typeof raw.runnerId !== 'string' ||
      !ID.test(raw.runnerId) ||
      !KIT_ACTIONS.includes(action as KitAction) ||
      typeof raw.at !== 'string' ||
      (action === 'UNDO' && (typeof raw.undoes !== 'string' || !ID.test(raw.undoes)))
    ) {
      return { ok: false, error: 'A release in this sync could not be read.' };
    }
    actions.push({
      id: raw.id,
      runnerId: raw.runnerId,
      action: action as KitAction,
      undoes: action === 'UNDO' ? (raw.undoes as string) : undefined,
      at: raw.at,
    });
  }
  return { ok: true, deviceId: input.deviceId, actions };
}

/**
 * The phone's clock, unless it is unreadable or in the future (a phone set to
 * the wrong day); then the server's. It is shown to people, never compared.
 */
function phoneTime(at: string, now: Date): Date {
  const time = new Date(at);
  return Number.isNaN(time.getTime()) || time > now ? now : time;
}

/** Apply one phone's queue, in its order. Returns each action's outcome by id. */
export async function applyKitActions(
  eventId: string,
  actor: Actor,
  deviceId: string,
  actions: KitActionInput[],
): Promise<Record<string, KitOutcome>> {
  const outcomes: Record<string, KitOutcome> = {};
  if (actions.length === 0) return outcomes;

  // One read for every id already stored: the retried part of a sync.
  const stored = await prisma.kitClaim.findMany({
    where: { id: { in: actions.map(a => a.id) } },
    select: { id: true, outcome: true },
  });
  for (const row of stored) outcomes[row.id] = row.outcome as KitOutcome;

  for (const action of actions) {
    if (outcomes[action.id]) continue;
    const now = new Date();
    const at = phoneTime(action.at, now);
    try {
      outcomes[action.id] = await prisma.$transaction(async tx => {
        // Only a runner still on a paid order of this race.
        const runner = await tx.runner.findFirst({
          where: { id: action.runnerId, deletedAt: null, registration: { eventId, ...CLAIMABLE_ORDER } },
          select: { id: true },
        });
        let outcome: KitOutcome = 'IGNORED';
        if (runner && action.action === 'CLAIM') {
          const won = await tx.runner.updateMany({
            where: { id: runner.id, kitClaimId: null },
            data: { kitClaimId: action.id, kitClaimedAt: at, kitClaimedBy: actor.name },
          });
          outcome = won.count === 1 ? 'APPLIED' : 'DUPLICATE';
        } else if (runner && action.action === 'UNDO') {
          const undone = await tx.runner.updateMany({
            where: { id: runner.id, kitClaimId: action.undoes },
            data: { kitClaimId: null, kitClaimedAt: null, kitClaimedBy: null },
          });
          outcome = undone.count === 1 ? 'APPLIED' : 'IGNORED';
        }
        // A runner gone from the race still gets its row when it exists, so
        // the trail shows the attempt; one that never existed cannot (FK).
        // Only a runner of this event: a row naming another event's runner
        // would block deleting that event (KitClaim's ON DELETE RESTRICT).
        if (runner || (await tx.runner.count({ where: { id: action.runnerId, registration: { eventId } } })) > 0) {
          await tx.kitClaim.create({
            data: {
              id: action.id,
              eventId,
              runnerId: action.runnerId,
              action: action.action,
              outcome,
              at,
              deviceId,
              staffId: actor.id,
              staffName: actor.name,
            },
          });
        }
        return outcome;
      });
    } catch (error) {
      // Two sends of the same id racing each other: the other one stored it.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const row = await prisma.kitClaim.findUnique({ where: { id: action.id }, select: { outcome: true } });
        outcomes[action.id] = (row?.outcome as KitOutcome) ?? 'IGNORED';
      } else {
        throw error;
      }
    }
  }
  return outcomes;
}

/** A duplicate waiting for a person, as the Registrants screen lists it. */
export type KitDuplicate = {
  id: string;
  runnerName: string;
  orderRef: string;
  at: string;
  staffName: string;
  deviceId: string;
  /** The release that counted: when and by whom. */
  keptAt: string | null;
  keptBy: string | null;
};

/** This race's duplicates nobody has looked at yet. */
export async function readKitDuplicates(eventId: string): Promise<KitDuplicate[]> {
  const rows = await prisma.kitClaim.findMany({
    where: { eventId, outcome: 'DUPLICATE', reviewedAt: null },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      at: true,
      staffName: true,
      deviceId: true,
      runner: {
        select: {
          firstName: true,
          lastName: true,
          kitClaimedAt: true,
          kitClaimedBy: true,
          registration: { select: { orderRef: true } },
        },
      },
    },
  });
  return rows.map(row => ({
    id: row.id,
    runnerName: `${row.runner.firstName} ${row.runner.lastName}`.trim(),
    orderRef: row.runner.registration.orderRef,
    at: row.at.toISOString(),
    staffName: row.staffName,
    deviceId: row.deviceId,
    keptAt: row.runner.kitClaimedAt?.toISOString() ?? null,
    keptBy: row.runner.kitClaimedBy,
  }));
}

/** Clear a duplicate from review. Changes nothing else; false when there was nothing to clear. */
export async function reviewKitDuplicate(eventId: string, claimId: string, actor: Actor): Promise<boolean> {
  const done = await prisma.kitClaim.updateMany({
    where: { id: claimId, eventId, outcome: 'DUPLICATE', reviewedAt: null },
    data: { reviewedAt: new Date(), reviewedBy: actor.name },
  });
  return done.count === 1;
}

/** How many of this race's kits are out, of how many there are to release. */
export async function kitClaimCount(eventId: string): Promise<{ claimed: number; total: number }> {
  const where = { deletedAt: null, registration: { eventId, ...CLAIMABLE_ORDER } };
  const [claimed, total] = await Promise.all([
    prisma.runner.count({ where: { ...where, kitClaimedAt: { not: null } } }),
    prisma.runner.count({ where }),
  ]);
  return { claimed, total };
}

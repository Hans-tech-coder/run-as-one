/**
 * Who may do what inside an organizer's admin — the whole matrix, in one file.
 *
 * Permissions are verbs, and **no route compares a role string**. A role
 * checked in two places drifts in two directions; a table in one file can be
 * read in one sitting, and changing what a VALIDATOR may do is one edit here
 * rather than a hunt through every route. Routes ask `can()` in `actor.ts`,
 * which reads this table.
 *
 * Two kinds of role, because two kinds of reach:
 *
 * - **OWNER** and **ADMIN** are organizer-wide. They need no assignments.
 * - **EVENT_MANAGER**, **VALIDATOR**, **ENCODER** and **VIEWER** are held on
 *   one event at a time (`EventAssignment.role`). A membership whose role is
 *   STAFF reaches nothing until an event is assigned to it, and the same person
 *   can be a validator on one race and only a viewer on another.
 *
 * Note what VALIDATOR deliberately lacks: `registration:edit` and
 * `registration:delete`. That separation is the point of the role — if the
 * person who settles an order can also rewrite it, an argument about an order
 * becomes an argument about the data.
 *
 * A third kind arrived with ADMIN_MERGE_PLAN.md: a **client viewer** — an
 * organization Run As One runs races for, signed in to see that its races
 * exist and how many runners have registered. It is a membership role
 * (`VIEWER`), not a staff role, and it holds exactly `VIEWER_PERMISSIONS`,
 * scoped to its own client's events by `can()` and `reachableEvents()` in
 * `actor.ts`. It is never offered on the team screen: `TEAM_ROLES` is what
 * the team form, its routes and the matrix read.
 *
 * Deliberately free of Prisma, so the team screen can import it to render the
 * same matrix it enforces. See STAFF_ACCESS_PLAN.md §3.
 */

export const PERMISSIONS = [
  'event:view',
  /** Registrant counts only — total, per category, paid vs pending. No money, no names. */
  'event:view-summary',
  /**
   * One race's payout summary, for its client (CLIENT_RACE_PAGE_PLAN.md,
   * Batch 3): collected, Run As One's fees, paid out, still owed, and the
   * payouts themselves (`client-payout.ts`). Read-only, and only the four
   * figures and the dates, methods and amounts — never a reference number, a
   * note, a voided row or who recorded it. Staff who hold it already see the
   * whole settlement on Remittances (`remittance:manage`).
   */
  'event:view-payout',
  /**
   * One race's runner list, for its client (CLIENT_RACE_PAGE_PLAN.md, Batch
   * 4): what the client needs to release and ship the kits — name, reference,
   * category, shirt size, Paid or Awaiting verification, pickup or delivery,
   * phone, email, home and delivery address — with marking and a CSV export
   * the activity trail records (`client-runners.ts`). Never a birthdate, an
   * emergency contact, a medical note or anything about the payment. Staff
   * who see a race already read its registrants under `registration:view`.
   */
  'event:view-runners',
  'event:create',
  'event:edit',
  'event:delete',
  'registration:view',
  'registration:validate',
  // Encode a runner's order by hand, for one who registered over Messenger or
  // a call (STAFF_REGISTRATION_PLAN.md). The same holders as validating: the
  // order still lands PENDING with its slip and goes through validation, so
  // whoever may accept a transfer may enter the one they were sent.
  'registration:create',
  'registration:remark',
  // Fix a manual order's Transaction No., proof or method after checkout
  // (PAYMENT_CORRECTION_PLAN.md C3, lib/payment-correction.ts). Its own line,
  // not part of validating: replacing what a runner submitted is not the
  // same act as accepting it.
  'registration:correct-payment',
  'registration:email',
  'registration:edit',
  'registration:delete',
  // Refund one runner of a paid order (REFUND_PLAN.md D4). Owners and admins
  // only: money leaves, and a runner leaves with it.
  'registration:refund',
  'proof:view',
  'results:manage',
  'promo:view',
  'promo:manage',
  /**
   * Waiving Run As One's admin fee: on a pacer's free entry
   * (`PACER_DISCOUNT_PLAN.md`) and on a `FREE_ENTRY` promotion, the one
   * marketing kind that waives it. A verb of its own because the admin fee is
   * Run As One's own money (`settlement.ts`), not the organizer's entry that
   * `promo:manage` gives away. It was `OWNER` alone until the owner opened it
   * to admins too (2026-10-30), when the Free entry promotion was added.
   *
   * **Deliberately not `org:settings`.** That verb means "set the default
   * platform fee", and it happens to be OWNER-only today; a route that
   * borrowed it would break the moment the owner decided an admin may set
   * default fees, and it would be checking the wrong question in the meantime.
   * Routes check verbs, never role names, so a new decision needs a new verb.
   */
  'promo:waive-fee',
  'team:manage',
  'org:settings',
  'activity:view',
  /**
   * Run As One's own work that belongs to no race: client submissions,
   * the shared club list, the feedback inbox and the platform fees collected.
   * It was the super admin's screen set until the two dashboards merged
   * (ADMIN_MERGE_PLAN.md, Batch 2).
   */
  'platform:manage',
  /**
   * What Run As One owes each race's organizer and what it has paid them
   * (ADMIN_MERGE_PLAN.md, Batch 6): the settlement screen and recording or
   * voiding a remittance. Separate from `platform:manage` because it is money
   * leaving the company, which the owner may one day want narrower than clubs
   * and feedback.
   */
  'remittance:manage',
  /**
   * Releasing kits at kit claim (QR_KIT_CLAIM_PLAN.md D8): scanning a
   * runner's QR, marking kits released, undoing one, and clearing a duplicate
   * from review. Every team role that works the claim desk; not a viewer.
   */
  'kit:claim',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** The roles that reach every event of their organizer. */
export const ORG_ROLES = ['OWNER', 'ADMIN'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** The roles a STAFF membership holds on one assigned event. */
export const EVENT_ROLES = ['EVENT_MANAGER', 'VALIDATOR', 'ENCODER', 'VIEWER'] as const;
export type EventRole = (typeof EVENT_ROLES)[number];

export type Role = OrgRole | EventRole;

/**
 * The membership roles a person on Run As One's own team can hold — what the
 * team screen offers, manages and draws. A client viewer is not one of them.
 */
export const TEAM_ROLES = ['ADMIN', 'STAFF'] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

/**
 * What `StaffMembership.role` may hold: the team roles, plus `VIEWER` for a
 * client's own sign-in (a membership that also carries `clientId`). OWNER is
 * not in it: the owner is the Organizer row itself and never a membership, so
 * a membership claiming to be one is a bug, not a promotion.
 */
export const MEMBERSHIP_ROLES = [...TEAM_ROLES, 'VIEWER'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

/**
 * Everything a client viewer may do. Few verbs, on purpose: the owner's answer
 * is that an organizer sees its races, their registrant counts and — since
 * CLIENT_RACE_PAGE_PLAN.md Batch 3 — what Run As One has paid it for them, and
 * — since Batch 4 — who registered and how to get each kit to them (name,
 * category, size, status, pickup or delivery, phone, email, address), and
 * nothing that costs a runner more privacy than that or Run As One its books. Anything not listed is refused by `can()`,
 * including a permission added to PERMISSIONS later.
 */
export const VIEWER_PERMISSIONS: readonly Permission[] = ['event:view-summary', 'event:view-payout', 'event:view-runners'];

/**
 * Which membership roles each organizer-wide role may hand out, change or take
 * away. An ADMIN runs the team but can neither make another ADMIN nor touch
 * one: otherwise the owner's decision about who reaches every event is one an
 * admin could quietly widen — or undo, by suspending the admin the owner chose.
 * Organizer-wide reach is the owner's alone to grant.
 */
export const GRANTABLE_ROLES: Record<OrgRole, readonly TeamRole[]> = {
  OWNER: ['ADMIN', 'STAFF'],
  ADMIN: ['STAFF'],
};

export function roleCanGrant(granter: OrgRole, role: TeamRole): boolean {
  return GRANTABLE_ROLES[granter].includes(role);
}

const ALL: readonly Role[] = ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VALIDATOR', 'ENCODER', 'VIEWER'];

/** The matrix's columns, in the order the team screen draws them. */
export const MATRIX_ROLES = ALL;

/**
 * The matrix's rows as the team screen draws them. The client verbs are
 * left out: every role that sees an event already sees more than its counts
 * and its runner list (`registration:view`), and every role that sees a payout summary already settles the race under
 * `remittance:manage`, so either row would repeat another and say nothing
 * about staff.
 */
const CLIENT_ONLY_ROWS: readonly Permission[] = ['event:view-summary', 'event:view-payout', 'event:view-runners'];
export const MATRIX_PERMISSIONS: readonly Permission[] = PERMISSIONS.filter(
  permission => !CLIENT_ONLY_ROWS.includes(permission),
);

/** What the team screen calls each role. */
export const ROLE_LABELS: Record<Role | MembershipRole, string> = {
  // Run As One's own account. Shown as Super Admin at the owner's request:
  // there is one tenant, and its owner is the platform's top account.
  OWNER: 'Super Admin',
  ADMIN: 'Admin',
  STAFF: 'Staff',
  EVENT_MANAGER: 'Event Manager',
  VALIDATOR: 'Validator',
  ENCODER: 'Encoder',
  VIEWER: 'Viewer',
};

/**
 * The sentence under each role in the pickers. Written from the matrix below
 * and kept beside it, so a change to what a role may do is one screen away
 * from the words that describe it.
 */
export const ROLE_HINTS: Record<Role | MembershipRole, string> = {
  OWNER: "Run As One's own account. Every event, every setting, and the only account that can waive the admin fee on a pacer's entry.",
  ADMIN: "Every event, the team, client submissions, clubs, feedback and remittances. Cannot delete an event, change organizer settings, or waive Run As One's admin fee on a pacer's entry.",
  STAFF: 'Only the events you assign, with a role on each.',
  EVENT_MANAGER: 'Runs the event: edits it, settles payments, edits runners, releases kits and loads results. Cannot remove a runner.',
  VALIDATOR: 'Checks payment proofs, settles orders and releases kits. Cannot edit or remove a runner.',
  ENCODER: 'Loads the results sheet, reads registrants and releases kits. Cannot settle an order.',
  VIEWER: 'Sees the event, its registrants and its promotions. Changes nothing.',
};

/**
 * The membership VIEWER and the per-event VIEWER share a key in the two
 * records above, and the team screen means the per-event one. A client
 * viewer is described here instead.
 */
export const CLIENT_VIEWER_LABEL = 'Client Viewer';
export const CLIENT_VIEWER_HINT =
  "Sees its own organization's events, how many runners have registered, who they are and how to reach them to release and ship their kits, and what Run As One has paid out for them. Changes nothing.";

/** Each permission as the team screen's role table words it. */
export const PERMISSION_LABELS: Record<Permission, string> = {
  'event:view': 'See the event',
  'event:view-summary': 'See registrant counts',
  'event:view-payout': 'See the payout summary',
  'event:view-runners': 'See and export the runner list for race kits',
  'event:create': 'Create events',
  'event:edit': 'Edit the event',
  'event:delete': 'Delete an event',
  'registration:view': 'See registrants',
  'registration:validate': 'Validate payments',
  'registration:create': 'Add a registration by hand',
  'registration:remark': 'Write payment remarks',
  'registration:correct-payment': 'Correct a payment reference or proof',
  'registration:email': 'Send a missing email by hand',
  'registration:edit': 'Edit a runner',
  'registration:delete': 'Remove a runner',
  'registration:refund': 'Refund a runner',
  'proof:view': 'Open payment proofs',
  'results:manage': 'Upload results',
  'promo:view': 'See promotions',
  'promo:manage': 'Create and change promotions',
  'promo:waive-fee': "Waive Run As One's admin fee",
  'team:manage': 'Manage the team',
  'org:settings': 'Set the default platform fee',
  'activity:view': 'Read the activity trail',
  'platform:manage': 'Clients, clubs, feedback and fees',
  'remittance:manage': 'Record remittances to organizers',
  'kit:claim': 'Release kits at kit claim',
};

/** STAFF_ACCESS_PLAN.md §3, as data. */
const MATRIX: Record<Permission, readonly Role[]> = {
  'event:view': ALL,
  'event:view-summary': ALL,
  // Whoever settles the race (`remittance:manage`) — and, through
  // VIEWER_PERMISSIONS, the race's own client.
  'event:view-payout': ['OWNER', 'ADMIN'],
  // Every role already reads the race's registrants under `registration:view`.
  'event:view-runners': ALL,
  'event:create': ['OWNER', 'ADMIN'],
  'event:edit': ['OWNER', 'ADMIN', 'EVENT_MANAGER'],
  'event:delete': ['OWNER'],
  'registration:view': ALL,
  'registration:validate': ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VALIDATOR'],
  'registration:create': ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VALIDATOR'],
  'registration:remark': ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VALIDATOR'],
  'registration:correct-payment': ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VALIDATOR'],
  'registration:email': ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VALIDATOR'],
  'registration:edit': ['OWNER', 'ADMIN', 'EVENT_MANAGER'],
  'registration:delete': ['OWNER', 'ADMIN'],
  'registration:refund': ['OWNER', 'ADMIN'],
  'proof:view': ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VALIDATOR'],
  'results:manage': ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'ENCODER'],
  'promo:view': ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VIEWER'],
  'promo:manage': ['OWNER', 'ADMIN'],
  'promo:waive-fee': ['OWNER', 'ADMIN'],
  'team:manage': ['OWNER', 'ADMIN'],
  'org:settings': ['OWNER'],
  'activity:view': ['OWNER', 'ADMIN'],
  'platform:manage': ['OWNER', 'ADMIN'],
  'remittance:manage': ['OWNER', 'ADMIN'],
  'kit:claim': ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VALIDATOR', 'ENCODER'],
};

export function roleCan(role: Role, permission: Permission): boolean {
  return MATRIX[permission].includes(role);
}

export function asMembershipRole(value: unknown): MembershipRole | null {
  const role = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return (MEMBERSHIP_ROLES as readonly string[]).includes(role) ? (role as MembershipRole) : null;
}

/** A team role (ADMIN or STAFF) — never a client viewer. */
export function asTeamRole(value: unknown): TeamRole | null {
  const role = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return (TEAM_ROLES as readonly string[]).includes(role) ? (role as TeamRole) : null;
}

export function asEventRole(value: unknown): EventRole | null {
  const role = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return (EVENT_ROLES as readonly string[]).includes(role) ? (role as EventRole) : null;
}

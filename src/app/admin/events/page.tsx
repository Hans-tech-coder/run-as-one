import React from 'react';
import db from '@/lib/db';
import { can, reachableEvents, requireTeamActor } from '@/lib/actor';
import { hasFinished, today } from '@/lib/event-schedule';
import {
  everyOptionIsFull,
  registrationState,
  takenSlotsByCategory,
  withSlotCounts,
} from '@/lib/registration-gate';
import { CATEGORY_ORDER } from '@/lib/category-order';
import { pacersNeedingCodeSentByEvent } from '@/lib/pacer-store';
import { addPlaces, heldPeopleByEvent, heldPlacesByCategory, NO_PLACES, type HeldPlaces } from '@/lib/pending-expiry';
import EventsTableClient from './EventsTableClient';
import DashboardHeader from '@/app/admin/DashboardHeader';

export default async function AdminEventsPage() {
  const actor = await requireTeamActor();

  const events = await db.event.findMany({
    // Every event of the organizer for its owner; only the assigned races for
    // a STAFF member (lib/actor.ts). AND rather than a spread, so the staff
    // scope is never overwritten by a key of the same name. Results-only races
    // live under Results alone (RESULTS_NAV_PLAN.md R5): this table is for
    // races that take sign-ups here.
    where: { AND: [reachableEvents(actor), { resultsOnly: false }] },
    include: {
      categories: { orderBy: CATEGORY_ORDER },
      client: { select: { id: true, name: true } },
      // The delete confirmation names how many registrations go with the
      // event, because removing one now removes those rows too.
      _count: { select: { registrations: true } },
    },
    // Ties only; the list's real order is worked out below.
    orderBy: { createdAt: 'asc' },
  });

  // **The order staff read the list in**: races still to come first, the
  // soonest at the top, then the races already run, the most recent first.
  // What staff open this screen for is the next race, and by creation date a
  // race added late for next week sank under ones months away. Finished races
  // stay reachable (results, remittances) without crowding the live ones.
  const day = today();
  const ordered = [...events].sort((a, b) => {
    const aDone = hasFinished(a, day);
    const bDone = hasFinished(b, day);
    if (aDone !== bDone) return aDone ? 1 : -1;
    return aDone ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
  });

  // Whether each event is taking sign-ups, and why not. Worked out here rather
  // than in the table because it is a database count: one grouped query across
  // every option on the page, not one per row.
  const taken = await takenSlotsByCategory(
    ordered.flatMap((event) => event.categories.map((category) => category.id)),
  );

  // Who holds a place in each race, in people rather than orders — a group of
  // five is five runners — split the way every screen splits it
  // (heldPlacesByCategory): paid and awaiting verification are registrants, an
  // unpaid online checkout is shown beside them and never in the count.
  // Cancelled, refunded and expired orders hold nobody's place; removed
  // runners never count.
  const held = await heldPlacesByCategory({
    categoryId: { in: ordered.flatMap((event) => event.categories.map((category) => category.id)) },
  });
  // One runner with three medals holds three places and is one registrant
  // (lib/multi-category.ts), so both are kept: people, and the items they hold.
  const people = await heldPeopleByEvent({ id: { in: ordered.map((event) => event.id) } });
  const registered = new Map<string, { runners: HeldPlaces; items: HeldPlaces }>();
  for (const event of ordered) {
    const items = event.categories.reduce(
      (sum, category) => addPlaces(sum, held.get(category.id) ?? NO_PLACES),
      NO_PLACES,
    );
    registered.set(event.id, { runners: people.get(event.id)?.people ?? items, items });
  }

  // How many pacers of each race still need their code sent by hand, for the
  // count on the row menu's Pacers item. One grouped query for the whole page,
  // like the slot counts above it — a query per row is how a list of twenty
  // races stops loading.
  const pacersNotSent = await pacersNeedingCodeSentByEvent(
    actor.orgId,
    ordered.map(event => event.id),
  );

  const rows = ordered.map((event, index) => {
    const slots = withSlotCounts(event.categories, taken);
    return {
      ...event,
      // The No. column: the event's place in the order above, fixed here so a
      // search, a filter or a column sort never renumbers the list.
      listNo: index + 1,
      registered: registered.get(event.id)?.runners ?? NO_PLACES,
      registeredItems: registered.get(event.id)?.items ?? NO_PLACES,
      registrationState: registrationState(event, slots, hasFinished(event, day)),
      // What a closed row turns back into on Reopen without a reload: the table
      // knows the hold and the opening, but not the counts.
      soldOut: everyOptionIsFull(slots),
      // What this person may do from the row's menu, asked with the same can()
      // the route behind each item asks — so a validator is never offered
      // Delete Event only to be refused by it. Registrants and Manage Results
      // stay for everyone: every role may read both.
      access: {
        edit: can(actor, 'event:edit', { organizerId: actor.orgId, eventId: event.id }),
        delete: can(actor, 'event:delete', { organizerId: actor.orgId, eventId: event.id }),
        // The same verb the Pacers screen and its routes ask, so nobody is
        // offered a page that would answer "Event not found."
        pacers: can(actor, 'promo:manage', { organizerId: actor.orgId, eventId: event.id }),
      },
      pacersNotSent: pacersNotSent.get(event.id) ?? 0,
    };
  });

  return (
    <>
      <DashboardHeader title="Events" />

      <div className="admin-content">
        <EventsTableClient
          events={rows}
          canCreate={can(actor, 'event:create', { organizerId: actor.orgId })}
          // Clients are Run As One's own records (EventClientField draws its
          // picker on the same permission), so only they may filter by one.
          canFilterByClient={can(actor, 'platform:manage', { organizerId: actor.orgId })}
        />
      </div>
    </>
  );
}

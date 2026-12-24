"use client";

import { useState } from "react";
import { useAlert } from "@/components/ui/AlertProvider";
import { COUPLE_GROUP_SIZE, coupleSwitchPrompt, isCouple } from "@/lib/category-group";
import {
  assignPicksToCategories,
  picksAllowedIn,
  withRaceSizeFilled,
  type AddOnPick,
  type PublicAddOn,
} from "@/lib/add-ons";
import { sellsPackages } from "@/lib/event-type";
import { needsGuardianConsent } from "@/lib/minor-consent";
import { MAX_PER_CATEGORY } from "@/lib/multi-category";
import { MAX_RUNNERS_PER_ORDER } from "@/lib/order-size";
import { categoryNeedsShirtSize, findCategory } from "@/lib/shirt-size";
import { isUppercasedRunnerField, upperCaseAsTyped } from "@/lib/text-case";
import type { Participant } from "./RunnerCard";
import { startingAddress, withoutRunner } from "./RunnerAddressFields";
import { droppedAddOnsNotice } from "./useAddOnTotals";

/**
 * The runner list both wizards fill in on step 1: every edit to it, adding and
 * removing a runner, and a change of category.
 *
 * One hook because the PayMongo and bank-transfer wizards held two identical
 * copies of it, and a rule about who may be on an order (a couple is exactly
 * two) cannot be kept in two places. What stays in each wizard is what the
 * list is for: pricing it, checking it and sending it.
 *
 * **On a multi-category event** (lib/multi-category.ts) the list is one runner
 * in several categories: one row per category picked, every row the same
 * person. The wizard shows Runner 1's card only; a field typed there is written
 * to every row, and a category picked toggles its rows, as many as the quantity
 * chosen (`setCategoryCount`). So
 * pricing, checking and sending the list need nothing new: each row is one
 * category at its own price, as the checkout expects.
 */

type RunnersEvent = {
  date: string;
  eventType?: unknown;
  categories: (NonNullable<Parameters<typeof findCategory>[0]>[number] & {
    name: string;
    groupSize: number;
  })[];
  addOns?: PublicAddOn[] | null;
  multiCategory?: boolean;
};

type AddressPatch = Partial<
  Pick<
    Participant,
    | "addressProvince"
    | "addressCity"
    | "addressBarangay"
    | "addressStreet"
    | "addressSameAs"
  >
>;

type GuardianPatch = Partial<
  Pick<Participant, "guardianName" | "guardianRelationship" | "guardianConsent">
>;

/** The guardian answers of a runner who does not owe them. */
const NO_GUARDIAN = {
  guardianName: "",
  guardianRelationship: "",
  guardianConsent: false,
} as const;

/** A runner nobody has typed into yet, at their place on the list. */
export function blankRunner({
  id,
  index,
  categoryId = "",
  runningCommunity = "",
}: {
  id: number;
  index: number;
  categoryId?: string;
  runningCommunity?: string;
}): Participant {
  return {
    id,
    categoryId,
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    gender: "",
    birthdate: "",
    singletSize: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    medicalConditions: "",
    runningCommunity,
    ...NO_GUARDIAN,
    ...startingAddress(index),
    addOns: [],
  };
}

/** The first two runners, with a blank Runner 2 when there is none yet. */
function asCouple(runners: readonly Participant[]): Participant[] {
  const [first, second] = runners;
  return [
    first,
    second ??
      blankRunner({
        id: Math.max(Date.now(), Number(first.id) + 1 || 0),
        index: 1,
        categoryId: first.categoryId,
        runningCommunity: first.runningCommunity,
      }),
  ];
}

/**
 * Whether nothing was typed for this runner. The category and the club are not
 * counted: the couple set the first, and the second was copied from Runner 1.
 */
function isUntouched(runner: Participant, first: Participant): boolean {
  const typed = [
    runner.firstName,
    runner.lastName,
    runner.email,
    runner.phone,
    runner.gender,
    runner.birthdate,
    runner.singletSize,
    runner.emergencyContactName,
    runner.emergencyContactPhone,
    runner.medicalConditions,
    runner.guardianName,
    runner.guardianRelationship,
    runner.runningCommunity === first.runningCommunity ? "" : runner.runningCommunity,
    ...(runner.addressSameAs === null
      ? [runner.addressProvince, runner.addressCity, runner.addressBarangay, runner.addressStreet]
      : []),
  ];
  return typed.every((value) => !value) && !runner.guardianConsent && runner.addOns.length === 0;
}

/** Who a switch to a couple removes, by the name typed or the card's number. */
function dropList(extras: readonly Participant[]): string {
  return extras
    .map((runner, i) => {
      const name = `${runner.firstName} ${runner.lastName}`.trim();
      const card = `Runner ${COUPLE_GROUP_SIZE + i + 1}`;
      return name ? `${card} (${name})` : card;
    })
    .join(", ");
}

export function useRunners({
  event,
  initial,
}: {
  event: RunnersEvent;
  /** The list to start from: one blank runner, or a cancelled order's own. */
  initial: () => Participant[];
}) {
  const { confirm } = useAlert();
  const multi = event.multiCategory === true;

  /**
   * On a multi-category order, the person's one shirt size on each row whose
   * category has something to wear (or has no category yet), and none on a
   * row whose category has nothing to size — so a no-shirt row never ships a
   * size and a wearable row never ships a blank one.
   */
  const sizeFor = (categoryId: string, size: string) =>
    !categoryId || categoryNeedsShirtSize(findCategory(event.categories, categoryId)) ? size : "";
  const withPersonSize = (rows: Participant[]) => {
    const size = rows.find((p) => p.singletSize)?.singletSize ?? "";
    return rows.map((p) => ({ ...p, singletSize: sizeFor(p.categoryId, size) }));
  };

  const [participants, setParticipants] = useState<Participant[]>(() => {
    // Runner 1 may arrive with a couple already chosen: the row they clicked on
    // the event page, or the only option still open.
    const runners = initial();
    if (multi) return withPersonSize(runners);
    return isCouple(event.categories.find((c) => c.id === runners[0]?.categoryId))
      ? asCouple(runners)
      : runners;
  });

  /** Which rows a person's edit writes to: this one, or every row (`multi`). */
  const touches = (i: number, index: number) => multi || i === index;

  // Which add-ons a category change took off each runner, by runner id, until
  // that runner's add-ons are next touched.
  const [addOnNotices, setAddOnNotices] = useState<Record<number, string>>({});

  const handleParticipantChange = (
    index: number,
    field: keyof Participant,
    value: string,
  ) => {
    // Names and free-text notes are stored uppercase (lib/text-case.ts), so
    // they are uppercased here rather than only in the API — the runner should
    // read back the value the database will actually hold, not discover it on
    // their confirmation email.
    const patch: Partial<Participant> = {
      [field]: isUppercasedRunnerField(field)
        ? upperCaseAsTyped(value)
        : value,
    };
    // A birthdate that no longer makes this runner 12 or under on race day
    // retires the guardian panel, and its answers go with it so nothing stale
    // is submitted.
    if (field === "birthdate" && !needsGuardianConsent(value, event.date)) {
      Object.assign(patch, NO_GUARDIAN);
    }
    setParticipants((prev) =>
      prev.map((p, i) => {
        if (!touches(i, index)) return p;
        // A shirt add-on picked before the race size takes that size too.
        if (field !== "singletSize") return { ...p, ...patch };
        const size = multi ? sizeFor(p.categoryId, value) : value;
        return { ...p, singletSize: size, addOns: withRaceSizeFilled(p.addOns, event.addOns ?? [], value) };
      }),
    );
  };

  /** The Home Address block: four parts and the "same address as" choice. */
  const handleAddressChange = (index: number, patch: AddressPatch) => {
    setParticipants((prev) =>
      prev.map((p, i) => (touches(i, index) ? { ...p, ...patch } : p)),
    );
  };

  /** The Parent/Guardian Consent panel's answers — one of them is a boolean. */
  const handleGuardianChange = (index: number, patch: GuardianPatch) => {
    setParticipants((prev) =>
      prev.map((p, i) => (touches(i, index) ? { ...p, ...patch } : p)),
    );
  };

  /**
   * One runner moved to a category. Switching can retire the size question — a
   * band-only package has nothing to size. Drop any size already typed so a
   * runner who changed their mind does not ship a stale answer to the
   * registrants export.
   */
  const moved = (runner: Participant, categoryId: string) => {
    const keepSize = categoryNeedsShirtSize(
      findCategory(event.categories, categoryId),
    );
    // Add-ons the new category is not offered go, and the card says which:
    // a shirt silently gone from the summary reads as a bug.
    const { kept, dropped } = picksAllowedIn(
      runner.addOns,
      event.addOns ?? [],
      categoryId,
    );
    return {
      runner: {
        ...runner,
        categoryId,
        singletSize: keepSize ? runner.singletSize : "",
        addOns: kept,
      },
      notice: droppedAddOnsNotice(dropped, sellsPackages(event) ? "package" : "category"),
    };
  };

  /**
   * Writes the list `arrange` leaves with its runners moved, and each one's
   * add-on notice. `only` is the one runner to move, by id.
   */
  const moveTo = (
    arrange: (runners: Participant[]) => Participant[],
    categoryId: string,
    only?: number,
  ) => {
    const moves = (runner: Participant) => only === undefined || runner.id === only;
    setParticipants((prev) =>
      arrange(prev).map((runner) => (moves(runner) ? moved(runner, categoryId).runner : runner)),
    );
    const notices = arrange(participants)
      .filter(moves)
      .map((runner) => ({ id: runner.id, notice: moved(runner, categoryId).notice }));
    setAddOnNotices((prev) => {
      const next = { ...prev };
      for (const runner of notices) {
        const { notice } = runner;
        if (notice) next[runner.id] = notice;
        else delete next[runner.id];
      }
      return next;
    });
  };

  const categoryOf = (runner: Participant) =>
    event.categories.find((c) => c.id === runner.categoryId);

  /**
   * A category picked on any card. Solo to solo moves that card alone; a
   * couple on either side of the change moves the whole order, because a
   * couple order is exactly two runners in one category (lib/category-group.ts,
   * the rule the checkout refuses by).
   */
  const handleCategoryChange = async (index: number, categoryId: string) => {
    if (multi) {
      setCategoryCount(categoryId, (current) => (current > 0 ? 0 : 1));
      return;
    }
    const target = event.categories.find((c) => c.id === categoryId);

    if (isCouple(target)) {
      const prompt = coupleSwitchPrompt({
        name: target?.name ?? "This category",
        index,
        runnerCount: participants.length,
        alreadyCouple: isCouple(categoryOf(participants[0])),
        secondHasCategory: Boolean(participants[1]?.categoryId),
        dropped: dropList(participants.slice(COUPLE_GROUP_SIZE)),
      });
      if (prompt) {
        const agreed = await confirm({
          variant: "danger",
          confirmLabel: "Switch to Couple",
          ...prompt,
        });
        if (!agreed) return;
      }
      moveTo(asCouple, categoryId);
      return;
    }

    if (isCouple(categoryOf(participants[0]))) {
      // Back to solo. Runner 2 appeared with the couple, so an untouched one
      // leaves with it; one with anything typed stays, in the same category.
      moveTo(
        (runners) => runners.filter((runner, i) => i === 0 || !isUntouched(runner, runners[0])),
        categoryId,
      );
      return;
    }

    moveTo((runners) => runners, categoryId, participants[index].id);
  };

  /**
   * A multi-category person's add-on picks laid back onto their rows: each on
   * the first row whose category is offered it, because the checkout checks a
   * pick against its own row's category (assignPicksToCategories). With no
   * category picked the one row keeps them all until one is.
   */
  const spreadPicks = (rows: Participant[], picks: AddOnPick[]) => {
    const ids = rows.map((p) => p.categoryId);
    if (!ids.some(Boolean)) return { rows: rows.map((p, i) => ({ ...p, addOns: i === 0 ? picks : [] })), dropped: [] };
    const { byRow, dropped } = assignPicksToCategories(picks, event.addOns ?? [], ids);
    return { rows: rows.map((p, i) => ({ ...p, addOns: byRow[i] })), dropped };
  };

  /**
   * A multi-category pick: how many of one category the person takes, 0 to
   * untick it. One row per piece, clamped to `MAX_PER_CATEGORY` and to what the
   * order has room for (lib/order-size.ts). Rows are rebuilt in the order
   * picked, a category's pieces together, each a copy of Runner 1 (the person);
   * a row already there keeps its id, so React keeps its key. The person's shirt
   * size goes on each row that needs one (`withPersonSize`), and their add-ons
   * are spread over the rows again (`spreadPicks`); one no remaining category
   * is offered is dropped and the card says so. The last category unticked
   * leaves the one row with nothing picked.
   */
  const setCategoryCount = (categoryId: string, countFrom: (current: number) => number) => {
    const build = (prev: Participant[]) => {
      const person = prev[0];
      const picks = prev.flatMap((p) => p.addOns);
      const picked = prev.map((p) => p.categoryId).filter(Boolean);
      const countOf = (id: string) => picked.filter((pickedId) => pickedId === id).length;
      const room = MAX_RUNNERS_PER_ORDER - (picked.length - countOf(categoryId));
      const count = Math.max(0, Math.min(countFrom(countOf(categoryId)), MAX_PER_CATEGORY, room));
      const next = [...new Set([...picked, categoryId])].flatMap((id) =>
        Array<string>(id === categoryId ? count : countOf(id)).fill(id),
      );
      // Each row's id is handed out once, so two of one category never share it.
      const spare = prev.slice(1);
      const keptId = (id: string) => {
        const at = spare.findIndex((p) => p.categoryId === id);
        return at < 0 ? undefined : spare.splice(at, 1)[0].id;
      };
      const freshId = Math.max(Date.now(), ...prev.map((p) => (Number(p.id) || 0) + 1));
      const size = prev.find((p) => p.singletSize)?.singletSize ?? "";
      const rows: Participant[] = (next.length === 0 ? [""] : next).map((id, i) => ({
        ...person,
        id: i === 0 ? person.id : keptId(id) ?? freshId + i,
        categoryId: id,
        singletSize: sizeFor(id, size),
        addOns: [],
      }));
      return spreadPicks(rows, picks);
    };
    setParticipants((prev) => build(prev).rows);
    const personId = participants[0]?.id;
    const notice = droppedAddOnsNotice(build(participants).dropped, sellsPackages(event) ? "package" : "category");
    setAddOnNotices((prev) => {
      const next = { ...prev };
      if (notice) next[personId] = notice;
      else delete next[personId];
      return next;
    });
  };

  const handleAddOnsChange = (index: number, picks: AddOnPick[]) => {
    const runnerId = participants[index].id;
    setParticipants((prev) =>
      // On a multi-category order the card edits the person's picks, which
      // go back onto the rows whose categories are offered them.
      multi ? spreadPicks(prev, picks).rows : prev.map((p, i) => (i === index ? { ...p, addOns: picks } : p)),
    );
    setAddOnNotices((prev) => {
      if (!(runnerId in prev)) return prev;
      const next = { ...prev };
      delete next[runnerId];
      return next;
    });
  };

  /**
   * Adds `count` runners in one update.
   *
   * Functional rather than spreading the current array, because the group
   * offer adds more than one at a time and a loop over the captured
   * `participants` would add exactly one of them — and hand them all the same
   * `Date.now()` key.
   *
   * **Clamped to the limits the pricing gives.** `groupLimit`: "Register 5,
   * get 1 free" covers six runners on one registration and no more, so a group
   * of seven is six here and one on a second registration. The button is
   * disabled at the ceiling; this is the same rule again where the array is
   * actually written, so no path can slip a runner past it.
   *
   * **And to one runner while a one-runner code is applied** (`soloCode`):
   * a free entry or a pacer code is refused on a group, so the free-slot
   * offer must not slip a second runner in either.
   *
   * **And to `MAX_RUNNERS_PER_ORDER`** (lib/order-size.ts), the size the
   * checkout routes refuse an order above, promotion or not.
   */
  const addParticipants = (
    count: number,
    { groupLimit, soloCode }: { groupLimit: number | null; soloCode: string | null },
  ) => {
    setParticipants((prev) => {
      const ceiling = Math.min(
        groupLimit ?? Infinity,
        soloCode ? 1 : Infinity,
        MAX_RUNNERS_PER_ORDER,
      );
      const room = ceiling - prev.length;
      const adding = Math.min(Math.max(1, count), room);
      if (adding < 1) return prev;
      const maxId = Math.max(0, ...prev.map((p) => Number(p.id) || 0));
      const firstId = Math.max(Date.now(), maxId + 1);

      return [
        ...prev,
        ...Array.from({ length: adding }, (_unused, offset) =>
          blankRunner({
            id: firstId + offset,
            index: prev.length + offset,
            // Never copied from runner 1: the category sets the price, the bib
            // and the singlet, and a family's runners often run different
            // distances. Left blank, the picker's required check makes each
            // runner choose instead of inheriting a wrong one unnoticed.
            categoryId: "",
            // Carried over: a second runner added to one order is usually a
            // club-mate. It is a starting value, not a lock — the picker is
            // editable per runner, and a wrong club costs nothing.
            runningCommunity: prev[0].runningCommunity || "",
          }),
        ),
      ];
    });
  };

  const removeParticipant = (index: number) => {
    // Anyone sharing the removed runner's address moves back to Runner 1
    // rather than being left pointing at nobody — see RunnerAddressFields.
    setParticipants((prev) => (prev.length > 1 ? withoutRunner(prev, index) : prev));
  };

  return {
    participants,
    addOnNotices,
    handleParticipantChange,
    handleAddressChange,
    handleGuardianChange,
    handleCategoryChange,
    /** The quantity of one picked category, on a multi-category event only. */
    handleCategoryQuantity: (categoryId: string, count: number) => setCategoryCount(categoryId, () => count),
    handleAddOnsChange,
    addParticipants,
    removeParticipant,
  };
}

import { emailAddressError } from "@/lib/email-address";
import { addOnsShownFor, addOnsShownForAny, readAddOnSelection, type AddOnRule } from "@/lib/add-ons";
import { sellsPackages } from "@/lib/event-type";
import {
  asGuardianRelationship,
  birthdateError,
  GUARDIAN_FIELD_MESSAGES,
  GUARDIAN_FIELDS,
  needsGuardianConsent,
  type GuardianField,
} from "@/lib/minor-consent";
import {
  expectedNationalDigits,
  normalizeNational,
  parseE164,
} from "@/lib/phone";
import {
  RUNNER_ADDRESS_FIELDS,
  runnerAddressProblems,
  type RunnerAddressField,
} from "@/lib/runner-address";
import {
  shouldAskShirtSize,
  shouldAskShirtSizeForAny,
  SHIRT_SIZES,
  type SizableCategory,
} from "@/lib/shirt-size";

/**
 * What step 1 actually requires of a runner, and how to say so.
 *
 * The wizard used to answer a failed "Next" with one fixed sentence — "complete
 * all required fields and select a category for all runners" — which kept
 * asking for a category the runner had already picked and never said which of
 * the ten fields was empty. Both wizards had their own copy of the boolean that
 * produced it.
 *
 * So the check returns the missing fields rather than a yes/no. The same result
 * drives three things that must never disagree: the red state on each control,
 * the summary the dialog reads out, and which field the caret lands in.
 */

export type RunnerField =
  | "categoryId"
  | "firstName"
  | "lastName"
  | "email"
  | "phone"
  | "gender"
  | "birthdate"
  | GuardianField
  | "singletSize"
  | "addOns"
  | RunnerAddressField
  | "emergencyContactName"
  | "emergencyContactPhone";

/** Message order = form order, so the summary reads top to bottom. */
const FIELD_ORDER: RunnerField[] = [
  "categoryId",
  "firstName",
  "lastName",
  "email",
  "phone",
  "gender",
  "birthdate",
  ...GUARDIAN_FIELDS,
  "singletSize",
  "addOns",
  ...RUNNER_ADDRESS_FIELDS,
  "emergencyContactName",
  "emergencyContactPhone",
];

/** Short name for the summary list. */
const LABELS: Record<RunnerField, string> = {
  categoryId: "Category",
  firstName: "First name",
  lastName: "Last name",
  email: "Email address",
  phone: "Mobile number",
  gender: "Gender",
  birthdate: "Birthdate",
  guardianName: "Parent/guardian name",
  guardianRelationship: "Relationship",
  guardianConsent: "Parent/guardian consent",
  singletSize: "Shirt size",
  addOns: "Add-ons",
  addressProvince: "Home province",
  addressCity: "Home city/municipality",
  addressBarangay: "Home barangay",
  addressStreet: "Home house/unit no. & street",
  emergencyContactName: "Emergency contact name",
  emergencyContactPhone: "Emergency contact number",
};

/**
 * What to do about it, next to the field itself. Phrased as the action the
 * runner takes — "Enter an email address" beats "This field is required",
 * which says nothing the asterisk did not already say.
 */
const MESSAGES: Record<RunnerField, string> = {
  categoryId: "Select a category",
  firstName: "Enter a first name",
  lastName: "Enter a last name",
  email: "Enter an email address",
  phone: "Enter a mobile number",
  gender: "Select a gender",
  birthdate: "Enter a birthdate",
  ...GUARDIAN_FIELD_MESSAGES,
  singletSize: "Select a shirt size",
  addOns: "Review the add-ons",
  addressProvince: "Choose a province",
  addressCity: "Choose a city or municipality",
  addressBarangay: "Choose a barangay",
  addressStreet: "Enter the house/unit number and street",
  emergencyContactName: "Enter an emergency contact name",
  emergencyContactPhone: "Enter an emergency contact number",
};

/**
 * The two numbers that have to be dialable, and what to say when one is not.
 *
 * A number that is present but too short passed every check here before, so a
 * runner could finish the form with four digits in it and nobody would find out
 * until race morning. The field itself already caps the length (see
 * lib/phone), so the only failure left is a number cut short — and the message
 * says the rule out loud rather than repeating "enter a number" at someone who
 * plainly has.
 *
 * Countries whose length we do not claim to know are left alone: no rule, no
 * complaint.
 */
const PHONE_FIELDS: readonly RunnerField[] = ["phone", "emergencyContactPhone"];

/**
 * The address the receipt has to arrive at, and why a filled box is not
 * enough.
 *
 * `type="email"` on the input looks like it covers this, and it does not: the
 * browser only runs that check when a form is *submitted*, and step 1 advances
 * through a click handler. So an address with no `@` in it passed every check
 * here, was written to the order, and was only discovered when Resend refused
 * the send days later — by which point the runner had paid and had nothing
 * telling them their confirmation was never going to arrive.
 *
 * The rule itself lives in lib/email-address.ts, shared with both checkout
 * routes, so what the wizard accepts and what the server stores cannot drift.
 */
function emailFormatMessage(value: unknown): string | undefined {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  return emailAddressError(value);
}

function phoneLengthMessage(
  field: RunnerField,
  value: unknown,
): string | undefined {
  if (typeof value !== "string" || value.trim() === "") return undefined;

  const { iso2, national } = parseE164(value);
  const expected = expectedNationalDigits(iso2);
  if (expected === null) return undefined;

  const digits = normalizeNational(iso2!, national);
  if (digits.length === expected) return undefined;

  return `${LABELS[field]} must be ${expected} digits`;
}

export type RunnerErrors = Partial<Record<RunnerField, string>>;

/**
 * Only the parts of an event this check reads. The wizards hold their event as
 * `any` — narrowing here rather than there means the check cannot quietly start
 * depending on a field nobody guaranteed is present.
 */
export type ValidatedEvent = {
  eventType?: unknown;
  /** Race day, `YYYY-MM-DD` — the day a runner's age is taken on. */
  date?: unknown;
  categories?: readonly SizableCategory[] | null;
  /** The event's add-ons, for checking a runner's picks (lib/add-ons.ts). */
  addOns?: readonly AddOnRule[] | null;
};

/**
 * A runner as the wizards hold one; every validated field is a string except
 * the guardian's tick, which is a boolean.
 */
export type ValidatedRunner = Partial<Record<RunnerField, unknown>> & {
  /**
   * The earlier runner (0-based index) whose home address this one shares, or
   * null when it typed its own — see lib/runner-address.ts. A runner sharing
   * one owes no address fields of its own; the runner it points at does.
   */
  addressSameAs?: number | null;
  /**
   * Every category this person holds on a multi-category order
   * (`onePersonView`); absent on an ordinary runner, whose `categoryId` alone
   * decides the shirt size and the add-ons open to them.
   */
  categoryIds?: readonly string[];
};

/**
 * A multi-category order's rows as the one person they are (useRunners.ts):
 * Runner 1's answers, every category picked, the shirt size from whichever
 * row holds it (a row whose category has nothing to wear holds none), and
 * every row's add-on picks. Checking this one view, rather than Runner 1's row
 * alone, asks the size when a later pick needs one and checks each add-on
 * against all the picked categories.
 */
export function onePersonView<T extends ValidatedRunner & { categoryId?: unknown; addOns?: unknown; singletSize?: unknown }>(
  rows: readonly T[],
): T[] {
  if (rows.length === 0) return [];
  const categoryIds = rows.flatMap((row) => (typeof row.categoryId === "string" && row.categoryId ? [row.categoryId] : []));
  return [
    {
      ...rows[0],
      categoryIds,
      singletSize: rows.find((row) => row.singletSize)?.singletSize ?? "",
      addOns: rows.flatMap((row) => (Array.isArray(row.addOns) ? row.addOns : [])),
    } as T,
  ];
}

/** Stable DOM id per control, so the summary knows where to send the caret. */
export function runnerFieldId(index: number, field: RunnerField): string {
  return `runner-${index}-${field}`;
}

/**
 * The required questions this runner is actually being asked.
 *
 * Shirt size is one of them exactly when the wizard is showing the field —
 * whenever the chosen category includes something to wear, and, while nothing
 * is chosen yet, whenever every option this event sells does. An event that
 * also sells something with nothing to wear leaves the question undecided until
 * a category is picked, so it is not owed yet either.
 *
 * The three guardian answers are owed only by a runner who is 12 or under on
 * race day (lib/minor-consent.ts) — the same moment the wizard shows the panel
 * that asks them.
 */
export function requiredFieldsFor(
  participant: ValidatedRunner,
  event: ValidatedEvent,
): RunnerField[] {
  const chosenId =
    typeof participant.categoryId === "string" ? participant.categoryId : "";
  const minor =
    typeof participant.birthdate === "string" &&
    typeof event.date === "string" &&
    needsGuardianConsent(participant.birthdate, event.date);

  return FIELD_ORDER.filter((field) => {
    // Optional: nothing is owed until an item is added, and then only what
    // validateRunner asks of the pick itself.
    if (field === "addOns") return false;
    if (field === "singletSize") {
      return participant.categoryIds
        ? shouldAskShirtSizeForAny(event.categories, participant.categoryIds)
        : shouldAskShirtSize(event.categories, chosenId);
    }
    if ((GUARDIAN_FIELDS as readonly RunnerField[]).includes(field)) {
      return minor;
    }
    if ((RUNNER_ADDRESS_FIELDS as readonly RunnerField[]).includes(field)) {
      return typeof participant.addressSameAs !== "number";
    }
    return true;
  });
}

export function validateRunner(
  participant: ValidatedRunner,
  event: ValidatedEvent,
): RunnerErrors {
  const packages = sellsPackages(event);
  const errors: RunnerErrors = {};

  for (const field of requiredFieldsFor(participant, event)) {
    const value = participant[field];
    const answered =
      typeof value === "string" ? value.trim() !== "" : Boolean(value);
    // A size has to be one off the chart. A draft saved back when the field
    // still took typing may hold one that is not; it is asked again.
    const offChart =
      field === "singletSize" &&
      typeof value === "string" &&
      !SHIRT_SIZES.includes(value);
    if (answered && !offChart) {
      continue;
    }

    errors[field] =
      field === "categoryId" && packages
        ? "Select a package"
        : MESSAGES[field];
  }

  for (const field of PHONE_FIELDS) {
    if (errors[field]) continue;
    const message = phoneLengthMessage(field, participant[field]);
    if (message) errors[field] = message;
  }

  if (!errors.email) {
    const message = emailFormatMessage(participant.email);
    if (message) errors.email = message;
  }

  // A filled box is not a valid birthdate: a malformed or future day gets its
  // own message. The rule lives in lib/minor-consent.ts, shared with both
  // checkout routes.
  if (!errors.birthdate) {
    const message = birthdateError(participant.birthdate);
    if (message) errors.birthdate = message;
  }

  // A province typed rather than picked, or a city not on its province's
  // list, is as unanswered as a blank one — the checkout routes hold the same
  // line (lib/runner-address.ts).
  if (typeof participant.addressSameAs !== "number") {
    const problems = runnerAddressProblems(participant);
    for (const field of RUNNER_ADDRESS_FIELDS) {
      if (!errors[field] && problems[field]) errors[field] = problems[field];
    }
  }

  // A relationship the server would not accept is as unanswered as a blank
  // one. Only reached when the runner owes it — see requiredFieldsFor.
  if (
    requiredFieldsFor(participant, event).includes("guardianRelationship") &&
    !errors.guardianRelationship &&
    !asGuardianRelationship(participant.guardianRelationship)
  ) {
    errors.guardianRelationship = GUARDIAN_FIELD_MESSAGES.guardianRelationship;
  }

  // An added item still missing its size or option, or one taken off sale
  // since the page loaded, in the sentence the checkout itself would refuse
  // it with (readAddOnSelection, shared with lib/checkout-pricing.ts). The
  // cutoff is not re-read here; the checkout has the last word on it.
  if (Array.isArray(participant.addOns) && participant.addOns.length > 0) {
    const chosenId = typeof participant.categoryId === "string" ? participant.categoryId : "";
    const shown = participant.categoryIds
      ? addOnsShownForAny(event.addOns ?? [], participant.categoryIds)
      : addOnsShownFor(event.addOns ?? [], chosenId);
    const read = readAddOnSelection(participant.addOns, shown);
    if ("error" in read) errors.addOns = read.error;
  }

  return errors;
}

/**
 * True when not one required answer has been given yet, anywhere in the form.
 *
 * Worth distinguishing because the two situations call for opposite copy. A
 * runner part way through wants to know what is left and that their typing
 * survived; a runner who has typed nothing has nothing to reassure, and telling
 * them their work is kept reads as a bug.
 */
export function nothingAnsweredYet(
  participants: readonly ValidatedRunner[],
  errorsPerRunner: RunnerErrors[],
  event: ValidatedEvent,
): boolean {
  return participants.every((participant, index) =>
    requiredFieldsFor(participant, event).every(
      (field) => errorsPerRunner[index]?.[field],
    ),
  );
}

export function validateRunners(
  participants: readonly ValidatedRunner[],
  event: ValidatedEvent,
): RunnerErrors[] {
  return participants.map((p) => validateRunner(p, event));
}

export function hasErrors(errorsPerRunner: RunnerErrors[]): boolean {
  return errorsPerRunner.some((e) => Object.keys(e).length > 0);
}

export type RunnerSummary = {
  /** 1-based, matching the "Runner 1" heading on the block. */
  runner: number;
  index: number;
  /** Short labels, form order. */
  labels: string[];
  /** Where to put the caret for this runner's first gap. */
  firstFieldId: string;
};

/**
 * One line per runner who is missing something — runners who are complete are
 * left out entirely, which is the whole point: a runner who has already picked
 * a category is never told to pick one.
 */
export function summarizeRunners(
  errorsPerRunner: RunnerErrors[],
  event: ValidatedEvent,
): RunnerSummary[] {
  const packages = sellsPackages(event);

  return errorsPerRunner.flatMap((errors, index) => {
    const fields = FIELD_ORDER.filter((f) => errors[f]);
    if (fields.length === 0) return [];

    return [
      {
        runner: index + 1,
        index,
        labels: fields.map((f) =>
          f === "categoryId" && packages ? "Package" : LABELS[f],
        ),
        firstFieldId: runnerFieldId(index, fields[0]),
      },
    ];
  });
}

/**
 * Puts the caret where the work is. Scrolls first because a focused control
 * halfway up the page is no help if the runner cannot see it — and `center`
 * rather than the default so it does not land under the sticky header.
 */
export function focusField(fieldId: string) {
  const el = document.getElementById(fieldId);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  // The scroll is animated; focusing immediately would cancel it in some
  // browsers by jumping straight to the element.
  window.setTimeout(() => el.focus({ preventScroll: true }), 300);
}

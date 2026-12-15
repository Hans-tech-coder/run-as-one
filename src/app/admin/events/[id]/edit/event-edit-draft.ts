import { groupSizeOf, unitPrice } from '@/lib/category-group';
import { toPesos } from '@/lib/money';
import { eventInstantParts } from '@/lib/event-schedule';
import { formatInclusions } from '@/lib/inclusions';
import { asRegistrationForm } from '@/lib/registration-form';
import { asEventType, type EventType } from '@/lib/event-type';
import { asEventFormat, isVirtual } from '@/lib/event-format';
import { formatWaiverParagraphs } from '@/lib/consent-waiver';
import { cleanHighlights } from '@/lib/event-highlights';
import { cleanPhotoAlbums, type PhotoAlbum } from '@/lib/photo-albums';
import type { EventPromotion } from '@/lib/promo-store';
import { asDowngradeRefundPolicy } from '@/lib/category-change';
import { blankEventDraft, changeUntilDraft, type EventFormDraft } from '../../event-form-draft';
import { openingDraft, type OpeningDraft } from '../../registration-opening';
import { deliveryOffered } from '../../LogisticsPanel';
import type { BibMedalDraft, CategoryDraft } from '../../category-draft';
import type { BankAccountDraft } from '../../bank-account-draft';

/**
 * Turns `GET /api/admin/events/[id]` into the edit form's state.
 *
 * The API speaks centavos and stored shapes; the form speaks pesos and editor
 * text. Every conversion lives here, in one function, so the page reads as
 * "fetch, then set", and the reverse trip stays the PUT route's job
 * (toCentavos, asInclusions…).
 */

/** What only a saved event carries, on top of the create form's draft. */
export type EventEditDraft = EventFormDraft & {
  // The organizer's manual hold on sign-ups, and what runners are told while
  // it is on. Blank note means the standard sentence — see
  // src/lib/registration-gate.ts.
  registrationPaused: boolean;
  registrationPauseNote: string;
  // The organizer's Close, as a switch beside Pause. The PUT stamps the
  // instant (registrationClosedAt) so the trail reads the server's clock.
  registrationClosed: boolean;
  // After the Race (AfterRacePanel, PAST_EVENTS_PLAN.md D7): the photo
  // albums, [] for none, and the timing override, null to follow the
  // event's kind. Both ride the form's PUT like every other field here.
  photoAlbums: PhotoAlbum[];
  timedResults: boolean | null;
  // No certificate fields: the certificate is edited in the results workspace
  // and saved through its own route (RESULTS_NAV_PLAN.md, Batch 2). Leaving
  // them out of the draft keeps them out of this form's PUT, which then keeps
  // what is stored.
};

/** The draft shown for the instant before the event has loaded. */
export function blankEditDraft(): EventEditDraft {
  return {
    // Pesos on this form; the PUT route converts to centavos.
    ...blankEventDraft(60),
    registrationPaused: false,
    registrationPauseNote: '',
    registrationClosed: false,
    photoAlbums: [],
    timedResults: null,
  };
}

/**
 * The parts of the GET response this form reads, as they arrive over JSON
 * (dates are strings, money is centavos). Loose on purpose: an older row may
 * carry nulls the schema has since tightened.
 */
type Maybe<T> = T | null | undefined;
type EventResponse = {
  [field: string]: unknown;
  title?: Maybe<string>;
  date?: Maybe<string>;
  format?: Maybe<string>;
  virtualEndDate?: Maybe<string>;
  startTime?: Maybe<string>;
  endTime?: Maybe<string>;
  location?: Maybe<string>;
  imageUrl?: Maybe<string>;
  sizeChartImageUrl?: Maybe<string>;
  description?: Maybe<string>;
  logisticsPickup?: Maybe<boolean>;
  pickupLocation?: Maybe<string>;
  pickupSchedule?: Maybe<string>;
  province?: Maybe<string>;
  logisticsDeliveryFeeInside: number;
  logisticsDeliveryFeeOutside: number;
  adminFee?: Maybe<number>;
  shirtSizeUpcharge?: Maybe<number>;
  consentWaiver?: Maybe<string[]>;
  registrationPauseNote?: Maybe<string>;
  registrationOpensAt?: Maybe<string>;
  registrationClosesAt?: Maybe<string>;
  registrationClosedAt?: Maybe<string>;
  categoryChangeFee?: Maybe<number>;
  downgradeRefundPolicy?: Maybe<string>;
  categoryChangeUntil?: Maybe<string>;
  logisticsChangeUntil?: Maybe<string>;
  clientId?: Maybe<string>;
  resultsOnly?: Maybe<boolean>;
  timedResults?: Maybe<boolean>;
  _count?: { registrations?: number };
  promotions?: EventPromotion[];
  bankAccounts?: {
    id: string;
    bankName?: Maybe<string>;
    accountName?: Maybe<string>;
    accountNumber?: Maybe<string>;
    qrImageUrl?: Maybe<string>;
  }[];
  categories?: {
    id: string;
    name: string;
    distance: string;
    price: number;
    groupSize?: Maybe<number>;
    groupLocked?: boolean;
    imageUrl?: Maybe<string>;
    inclusions?: Maybe<string[]>;
    slotLimit?: Maybe<number>;
    slotsTaken?: number;
    closed?: Maybe<boolean>;
    bibMedalOfId?: Maybe<string>;
    opensAt?: Maybe<string>;
  }[];
};

type LoadedCategory = NonNullable<EventResponse['categories']>[number];

/** A Bib + Medal row, in the shape its parent's row edits it. */
function bibMedalDraft(child: LoadedCategory): BibMedalDraft {
  const opens = child.opensAt ? eventInstantParts(child.opensAt) : null;
  return {
    enabled: !child.closed,
    price: toPesos(child.price),
    slotLimit: child.slotLimit ?? '',
    inclusions: formatInclusions(child.inclusions),
    opensOn: opens?.day ? `${opens.day}T${opens.time}` : '',
    saved: true,
    slotsTaken: child.slotsTaken ?? 0,
  };
}

export function editStateFromEvent(data: EventResponse): {
  formData: EventEditDraft;
  opening: OpeningDraft;
  deliveryOn: boolean;
  bankAccounts: BankAccountDraft[];
  eventType: EventType;
  resultsOnly: boolean;
  clientId: string;
  registrationCount: number;
  promotions: EventPromotion[];
  /** Null when the event has none, so the page keeps its one blank row. */
  categories: CategoryDraft[] | null;
} {
  return {
    formData: {
      title: data.title || '',
      format: asEventFormat(data.format),
      date: data.date || '',
      virtualEndDate: data.virtualEndDate || '',
      startTime: data.startTime || '',
      endTime: data.endTime || '',
      // A virtual run's location is the fixed word "Virtual", not a venue the
      // organizer typed; switching it to on-site should ask for a real one.
      location: isVirtual(data) ? '' : data.location || '',
      imageUrl: data.imageUrl || '',
      highlights: cleanHighlights(data.highlights),
      sizeChartImageUrl: data.sizeChartImageUrl || '',
      description: data.description || '',
      logisticsPickup: data.logisticsPickup ?? true,
      pickupLocation: data.pickupLocation || '',
      pickupSchedule: data.pickupSchedule || '',
      // The API returns centavos; every money input on this form is pesos.
      // The PUT route converts back with toCentavos().
      province: data.province || '',
      logisticsDeliveryFeeInside: toPesos(data.logisticsDeliveryFeeInside),
      logisticsDeliveryFeeOutside: toPesos(data.logisticsDeliveryFeeOutside),
      adminFee: toPesos(data.adminFee),
      shirtSizeUpcharge: toPesos(data.shirtSizeUpcharge ?? 0),
      consentWaiver: formatWaiverParagraphs(data.consentWaiver),
      registrationForm: asRegistrationForm(data.registrationForm),
      categoryChangeFee: toPesos(data.categoryChangeFee ?? 0),
      downgradeRefundPolicy: asDowngradeRefundPolicy(data.downgradeRefundPolicy),
      categoryChangeUntil: changeUntilDraft(data.categoryChangeUntil),
      logisticsChangeUntil: changeUntilDraft(data.logisticsChangeUntil),
      registrationPaused: Boolean(data.registrationPaused),
      registrationPauseNote: data.registrationPauseNote || '',
      registrationClosed: Boolean(data.registrationClosedAt),
      photoAlbums: cleanPhotoAlbums(data.photoAlbums),
      timedResults: typeof data.timedResults === 'boolean' ? data.timedResults : null,
      multiCategory: data.multiCategory === true,
    },

    // Null on the row means the race was open from the moment it was
    // published, which is the picker's first card.
    opening: openingDraft(data.registrationOpensAt),

    // No delivery column: a race offers delivery when a zone has a fee.
    deliveryOn: deliveryOffered(data),

    bankAccounts: (data.bankAccounts ?? []).map(b => ({
      id: b.id,
      bankName: b.bankName ?? '',
      accountName: b.accountName ?? '',
      accountNumber: b.accountNumber ?? '',
      qrImageUrl: b.qrImageUrl ?? '',
    })),

    eventType: asEventType(data.eventType),
    resultsOnly: data.resultsOnly === true,
    clientId: data.clientId ?? '',
    registrationCount: data._count?.registrations ?? 0,
    promotions: data.promotions ?? [],

    categories:
      data.categories && data.categories.length > 0
        ? // A Bib + Medal row is edited inside its parent's card, never as a
          // row of its own.
          data.categories.filter(c => !c.bibMedalOfId).map(c => {
            const child = data.categories?.find(other => other.bibMedalOfId === c.id);
            return {
            id: c.id,
            name: c.name,
            distance: c.distance,
            // A couple's is edited as the couple price, stored per runner.
            price: toPesos(unitPrice(c)),
            groupSize: groupSizeOf(c),
            groupLocked: c.groupLocked === true,
            imageUrl: c.imageUrl || '',
            // Stored as an array, edited as lines — the same conversion the
            // money fields get, in the other direction.
            inclusions: formatInclusions(c.inclusions),
            // Null means uncapped, and a number input cannot hold null.
            slotLimit: c.slotLimit ?? '',
            // Read-only, so the organizer can see what they are capping.
            slotsTaken: c.slotsTaken ?? 0,
            closed: Boolean(c.closed),
            ...(child ? { bibMedal: bibMedalDraft(child) } : {}),
            };
          })
        : null,
  };
}

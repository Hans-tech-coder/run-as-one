import type { Prisma } from '@prisma/client';
import type { StatusRecord } from '@/lib/activity';
import type { CorrectionRecord } from '@/lib/activity-store';
import { isManualPaymentMethod } from '@/lib/payment-correction-rules';
import type { CategoryChangeView } from '@/lib/category-change-view';
import { orderLogisticsFields, type LogisticsChangeView } from '@/lib/logistics-change-view';
import { runnerRef } from '@/lib/order-ref';
import { personKey } from '@/lib/multi-category';
import { isPdfProof } from '@/lib/uploads';
import { EMAIL_KIND_LABELS, outstandingEmail } from '@/lib/email-delivery';
import { isBankTransfer, isComplimentary, paymentMethodLabel } from '@/lib/registration-codes';
import { DISCOUNT_TYPES, asDiscountType } from '@/lib/discount';
import {
  GUARDIAN_RELATIONSHIP_LABELS,
  ageOn,
  asGuardianRelationship,
  guardianLine,
  needsGuardianConsent,
} from '@/lib/minor-consent';
import { formatEventInstant } from '@/lib/event-schedule';
import { bankTransferExpiresBy, isCancelledCheckout } from '@/lib/pending-expiry';
import { formatRunnerAddress } from '@/lib/runner-address';
import { splitOrderMoney } from '@/lib/runner-money';
import { FIRST_MOVE, paidMoneyRunner } from '@/lib/paid-runners';
import { ADD_ON_LINES_READ, addOnItemLabel, addOnItemsText } from '@/lib/add-ons';
import { isActiveRefund } from '@/lib/refund';
import { isCouple, partnerOf } from '@/lib/category-group';

/**
 * One row per live runner, as the registrants table, its cards, the detail
 * modal and the CSV export read them: every coded column turned into the words
 * a person reads, every instant worded in Manila, once, on the server.
 *
 * Split out of `page.tsx` (CATEGORY_CHANGE_PLAN.md Session 2), which was past
 * the size the repository splits files at, when a runner's category changes
 * had to join the row. The page fetches; this decides what a row says.
 */

/**
 * The event as page.tsx fetches it: its listed orders, every runner each one
 * charged for (removed and refunded ones too, for the split), their categories
 * and first moves.
 */
export type RegistrantsEvent = Prisma.EventGetPayload<{
  include: {
    registrations: {
      include: {
        runners: {
          include: {
            category: true;
            addOns: typeof ADD_ON_LINES_READ;
            refund: { select: { status: true } };
            categoryChanges: typeof FIRST_MOVE;
          };
        };
      };
    };
  };
}>;

/** Another live order this runner is on, as the chip links to it. */
export type DuplicateRef = { orderRef: string; status: string; href: string };

export function buildRegistrantRows({
  event,
  statusRecords,
  changesByRunner,
  logisticsByOrder,
  correctionsByOrder,
  duplicatesByRunner,
  shortInstant,
  csvInstant,
}: {
  event: RegistrantsEvent;
  /** Who last moved each order's status (activity-store's latestStatusChanges). */
  statusRecords: Map<string, StatusRecord>;
  changesByRunner: Map<string, CategoryChangeView[]>;
  /** Each order's delivery switches (LOGISTICS_CHANGE_PLAN.md), from logisticsChangesByOrder. */
  logisticsByOrder: Map<string, LogisticsChangeView[]>;
  /** Each order's latest payment correction (activity-store's latestPaymentCorrections). */
  correctionsByOrder: Map<string, CorrectionRecord>;
  /** Other live orders the same runner is on (lib/runner-match.ts), by runner id. */
  duplicatesByRunner: Map<string, DuplicateRef[]>;
  shortInstant: (value: Date) => string;
  csvInstant: (value: Date) => string;
}): Record<string, unknown>[] {
  const runners: Record<string, unknown>[] = [];
  let people = 0;
  event.registrations.forEach(order => {
    // page.tsx reads every runner the order charged for, for the split alone
    // (lib/paid-runners.ts): without the removed and refunded ones it would
    // rescale everyone left. Only live runners get a row.
    const paidRunners = order.runners;
    const reg = {
      ...order,
      runners: paidRunners.filter(runner => !runner.deletedAt && !isActiveRefund(runner.refund?.status)),
    };
    // The suffix count the screen has always used: live and refunded runners,
    // never staff-removed ones, so a reference does not change with this read.
    const runnerCount = paidRunners.filter(
      runner => !runner.deletedAt || isActiveRefund(runner.refund?.status),
    ).length;
    // An online checkout cancelled before it was paid was never a registrant;
    // it stays on the Unpaid checkouts tab (UNPAID_FOLLOWUP_PLAN.md Batch 2).
    if (isCancelledCheckout(reg, statusRecords.get(reg.id))) return;
    // Which transactional email this order still owes, decided once here from
    // the rule in lib/email-delivery.ts rather than re-derived in the table:
    // the same answer drives the row's mark, the backlog filter and the
    // manual-send modal, and three copies of it would eventually disagree.
    const pendingEmail = outstandingEmail(reg);
    // The Logistics columns, worded once in logistics-change-view.ts: each
    // runner's own parcel on a split order (RUNNER_ADDRESS_PLAN.md Batch 2)
    // and the order's switches, which the cell only reads — switching opens
    // from the row menu (LOGISTICS_CHANGE_PLAN.md Revision 2).
    const logistics = orderLogisticsFields(event, reg, logisticsByOrder.get(reg.id) ?? []);
    // What each runner of the order cost, split so the export's per-runner
    // columns sum to the order total (lib/runner-money.ts), from the same input
    // the refund quote reads (lib/paid-runners.ts), so the two agree.
    const money = splitOrderMoney(reg, paidRunners.map(paidMoneyRunner), event.shirtSizeUpcharge);
    // A person's items share their number: No. counts runners, and the screen
    // shows them as one row (person-rows.tsx).
    const numbers = new Map<string, number>();
    reg.runners.forEach((runner, rowIndex) => {
      const person = event.multiCategory ? personKey(runner) : runner.id;
      const regNo = numbers.get(person) ?? ++people;
      numbers.set(person, regNo);
      // The split is over every paid runner; the logistics fields over the rows.
      const runnerIndex = paidRunners.findIndex(paid => paid.id === runner.id);
      runners.push({
        id: runner.id,
        registrationId: reg.id,
        // One person may hold several rows of an order here (lib/multi-category.ts),
        // so what counts or edits a person reads their rows together.
        multiCategory: event.multiCategory,
        // This runner's permanent place in the registration order — 1 is the
        // first person who ever registered for this event. It is a property of
        // the registrant rather than of the view, so it is assigned here off
        // the ordered fetch and travels with the row: filter the table down to
        // the unpaid orders and the numbers still read 3, 7, 12, which says
        // who those people are. A row index would have renumbered them 1, 2, 3
        // and said nothing at all.
        //
        // Derived from the order rather than stored, so it is a reading of the
        // list as it stands and not a bib number: cancel an early order and
        // everyone behind it shifts up by one. A number that has to survive
        // that would need a column of its own.
        regNo,
        orderRef: reg.orderRef,
        // When the order was placed: the moment the registration form was
        // submitted, which for an online payment is when the runner went to
        // checkout, not when the money arrived. Every runner of a group shares
        // it, since they were registered in one submission.
        registeredAtLabel: shortInstant(reg.createdAt),
        registeredAt: csvInstant(reg.createdAt),
        runnerNo: runner.runnerNo,
        // One orderRef covers the whole order, so on a screen with one row per
        // runner it cannot say which of them this is — unless the order holds
        // only one runner, where there is nothing to tell apart and the bare
        // order reference is the answer. Built here rather than in the table so
        // the reference the admin reads is the same string the runner was
        // emailed — see lib/order-ref.ts.
        runnerRef: runnerRef(reg.orderRef, runner.runnerNo, runnerCount),
        firstName: runner.firstName,
        lastName: runner.lastName,
        name: `${runner.firstName} ${runner.lastName}`,
        email: runner.email,
        phone: runner.phone,
        gender: runner.gender,
        birthdate: runner.birthdate,
        // Guardian consent (GUARDIAN_CONSENT_PLAN.md Batch 4). Whether this
        // runner is a minor is decided here, against the race day, with the
        // same rule the wizards and the checkout routes use — never re-derived
        // from the guardian columns, because a row from before Batch 3, or a
        // birthdate staff corrected later, is a minor with none on file, and
        // that is exactly the row the organizer has to be told about.
        isMinor: needsGuardianConsent(runner.birthdate, event.date),
        ageOnRaceDay: ageOn(runner.birthdate, event.date),
        guardianName: runner.guardianName,
        guardianRelationship: asGuardianRelationship(runner.guardianRelationship),
        guardianRelationshipLabel: (() => {
          const known = asGuardianRelationship(runner.guardianRelationship);
          return known ? GUARDIAN_RELATIONSHIP_LABELS[known] : null;
        })(),
        guardianLine: guardianLine(runner.guardianName, runner.guardianRelationship),
        // Worded on the server, in Manila time, so the modal and the CSV read
        // the same instant the same way on every organizer's machine.
        guardianConsentAt: runner.guardianConsentAt ? runner.guardianConsentAt.toISOString() : null,
        guardianConsentAtLabel: runner.guardianConsentAt
          ? formatEventInstant(runner.guardianConsentAt)
          : null,
        // Kit claim (QR_KIT_CLAIM_PLAN.md): when the kit went out and who
        // released it, worded here in Manila time like the consent stamp.
        kitClaimedAt: runner.kitClaimedAt ? runner.kitClaimedAt.toISOString() : null,
        kitClaimedLabel: runner.kitClaimedAt
          ? `${formatEventInstant(runner.kitClaimedAt)}${runner.kitClaimedBy ? ` · ${runner.kitClaimedBy}` : ''}`
          : null,
        category: runner.category.name,
        distance: runner.category.distance,
        // Its id too, so the Change category modal can mark the current option.
        categoryId: runner.categoryId,
        // A couple (COUPLE_CATEGORY_PLAN.md): the Couple tag, the partner it
        // names, and the row actions that must take both or neither.
        isCouple: isCouple(runner.category),
        couplePartnerId: partnerOf(reg.runners, runner.id)?.id ?? null,
        couplePartner: (() => {
          const partner = partnerOf(reg.runners, runner.id);
          return partner ? `${partner.firstName} ${partner.lastName}` : null;
        })(),
        // Every category change this runner has had, oldest first
        // (CATEGORY_CHANGE_PLAN.md D1): the badge, the Kit changed chip and
        // the detail modal's history all read them, through
        // category-change-display.tsx, so the three cannot disagree.
        categoryChanges: changesByRunner.get(runner.id) ?? [],
        size: runner.singletSize,
        // What this runner bought with their entry (ADD_ONS_PLAN.md D3): each
        // line worded once here, `COMMEMORATIVE SHIRT (M) × 1`, for the detail
        // modal; the lines joined for the column, the cards and the CSV; and
        // the item names alone for the Add-ons filter, which picks by item,
        // not by size. Empty, never null, on a runner who bought none.
        addOnLines: runner.addOns.map(addOnItemLabel),
        addOnsText: addOnItemsText(runner.addOns),
        addOnNames: [...new Set(runner.addOns.map(line => line.name))],
        runningCommunity: runner.runningCommunity,
        status: reg.status,
        // The latest recorded change to that status — who, when, and to what.
        // statusProvenance (lib/activity.ts) only names the person when it
        // still agrees with the status above.
        statusRecord: statusRecords.get(reg.id) ?? null,
        // When the abandoned-checkout sweep expired this order, or null on the
        // overwhelming majority of rows that were never swept. Carried so the
        // detail modal can say *when* rather than leaving EXPIRED unexplained
        // — see lib/pending-expiry.ts.
        expiredAt: reg.expiredAt ? reg.expiredAt.toISOString() : null,
        // The latest a bank transfer waiting on its slip can still hold its
        // slot (BANK_TRANSFER_EXPIRY_DAYS). Shown in the detail modal so the
        // expiry has a date the organizer saw coming; null on everything else.
        verifyBy:
          reg.status === 'PENDING' && isBankTransfer(reg.paymentMethod)
            ? shortInstant(bankTransferExpiresBy(reg.createdAt))
            : null,
        emergencyContactName: runner.emergencyContactName,
        emergencyContactPhone: runner.emergencyContactPhone,
        // The runner's home address (RUNNER_ADDRESS_PLAN.md). The four parts
        // raw, for the edit modal to PUT back, and joined once for the table,
        // the detail modal and the CSV. Empty on rows from before it was
        // collected, never a display word, for the same reason as medical
        // conditions below.
        addressProvince: runner.addressProvince ?? '',
        addressCity: runner.addressCity ?? '',
        addressBarangay: runner.addressBarangay ?? '',
        addressStreet: runner.addressStreet ?? '',
        homeAddress: formatRunnerAddress(runner),
        // Kept raw, not defaulted to a readable "None": the edit modal PUTs
        // this row straight back, so a display word here would be saved as the
        // runner's actual medical history. The table, the modal and the export
        // each supply their own wording for an empty answer.
        medicalConditions: runner.medicalConditions || '',
        // The three coded columns arrive here as codes (BANK_TRANSFER,
        // DELIVERY, INSIDE) and leave as the uppercase words a person reads.
        // Done once, here, so the table, the filters, the detail modal and the
        // CSV export can never format them three different ways again — and
        // uppercase, because on this screen they are stored data sitting beside
        // a runner's uppercase name, not a choice being offered.
        // The method, the zone the runner declared at checkout (it decides
        // which delivery fee they were charged; blank when both zones cost the
        // same), where this runner's kit goes, `isDelivery` decided from the
        // code rather than the label, and the order's delivery switches.
        ...logistics[rowIndex],
        paymentMethod: paymentMethodLabel(reg.paymentMethod).toUpperCase(),
        // The branches the screen actually needs, decided from the code rather
        // than by matching the label back against a string.
        isBankTransfer: isBankTransfer(reg.paymentMethod),
        // Whether the order was paid by hand, which is what lets staff
        // correct its Transaction No. or proof (lib/payment-correction-rules.ts).
        isManualPayment: isManualPaymentMethod(reg.paymentMethod),
        // The latest correction of those details, for the detail modal's
        // "Corrected … by …" line; null on nearly every order.
        paymentCorrection: correctionsByOrder.get(reg.id) ?? null,
        // The same runner on another live order (DUPLICATE_ORDERS_PLAN.md):
        // the Possible duplicate chip, empty on nearly every row.
        duplicateOf: duplicatesByRunner.get(runner.id) ?? [],
        // A free pacer entry, read from the discount this order snapshotted
        // rather than from the promo code, which staff may since have paused
        // or deleted (PACER_DISCOUNT_PLAN.md Batch 3). Decided here for the
        // same reason the two branches above are: the table is a client
        // island, and matching a label back against a string is how a screen
        // starts disagreeing with the database.
        isPacer: asDiscountType(reg.discountType) === DISCOUNT_TYPES.PACER,
        // ₱0 and nothing to validate. The chip above says *why* it was free;
        // this says how it was settled, and it is what stops the detail modal
        // printing a bare COMPLIMENTARY nobody can interpret.
        isComplimentary: isComplimentary(reg.paymentMethod),
        // Who encoded the order, when staff took it over Messenger or a call
        // (STAFF_REGISTRATION_PLAN.md): the "Encoded by" chip, so a validator
        // knows the slip came through staff and not the runner. Null on WEB.
        encodedBy: reg.source === 'STAFF' ? reg.createdByName || 'staff' : null,
        proofOfPayment: reg.proofOfPayment,
        // Whether that proof is a PDF rather than a photo. Decided here, off
        // the stored pathname, because the module that knows the rule imports
        // the Blob SDK and the table is a client island.
        proofIsPdf: isPdfProof(reg.proofOfPayment),
        transactionNumber: reg.transactionNumber,
        // The account a bank transfer went into (PAYMENT_CHANNELS_PLAN.md D1),
        // raw: null reads *Untagged*; Correct Payment tags it.
        paidTo: reg.paidTo,
        // The method's code beside its label, so the channel (PayMongo, the
        // account, Untagged) is decided by `channelOf` from the code, never by
        // reading the label back (PAYMENT_CHANNELS_PLAN.md D4, Batch 5).
        paymentMethodCode: reg.paymentMethod,
        consentGiven: reg.consentGiven,
        consentGivenAt: reg.consentGivenAt,
        // The name the person submitting typed under the tick. Null on any
        // registration made before it was asked for, which the detail modal
        // says rather than leaving a blank line.
        consentSignature: reg.consentSignature,
        // The payment validator's own notes on this order. Internal, so never
        // an email; the CSV export carries them as Payment Remarks (since
        // 2026-10-23). Carried on every runner of a group because the note
        // is about the order all of them are on.
        remarks: reg.remarks,
        remarksBy: reg.remarksBy,
        // Serialized here rather than in the client component: the table is a
        // client island and a Date crossing that boundary arrives as a string
        // anyway, so it is made one deliberately.
        remarksAt: reg.remarksAt ? reg.remarksAt.toISOString() : null,
        // Email delivery, on every runner of the order for the same reason the
        // remarks are: the email is about the order, and a mark that lit up on
        // one member of a group would leave the other four looking fine.
        emailPending: pendingEmail !== null,
        emailPendingKind: pendingEmail,
        emailPendingLabel: pendingEmail ? EMAIL_KIND_LABELS[pendingEmail] : null,
        // Resend's own words for the last failure — a quota stop reads
        // differently from a bad address, and the modal shows which.
        lastEmailError: reg.lastEmailError,
        receivedEmailSentAt: reg.receivedEmailSentAt ? reg.receivedEmailSentAt.toISOString() : null,
        confirmationEmailSentAt: reg.confirmationEmailSentAt
          ? reg.confirmationEmailSentAt.toISOString()
          : null,
        manualEmailSentAt: reg.manualEmailSentAt ? reg.manualEmailSentAt.toISOString() : null,
        manualEmailSentBy: reg.manualEmailSentBy,
        // The order's money, carried on every runner of it for the same reason
        // the remarks are: it belongs to the order, not to one member. Only
        // what a person reconciling a payment needs — the discount explains why
        // a transfer came in short, and the total is what it should have been.
        // Both names on an order that combined two promotions, so the CSV and
        // the detail modal say "EARLY BIRD + 5+1 FREE" beside the whole discount.
        promoCode: [reg.promoCode, reg.combinedPromoCode].filter(Boolean).join(' + ') || null,
        discountAmount: reg.discountAmount,
        // The order's add-on lines in all, for the detail modal's money: the
        // reason an order total is more than its entries.
        orderAddOnTotal: reg.addOnTotal,
        // When the runner's promo price lock was taken, on an order the lock
        // priced (Registration.priceLockedAt) — what explains an early-bird
        // discount on an order placed after the early bird closed. Worded on
        // the server in Manila time, as the guardian consent above is.
        priceLockedAtLabel: reg.priceLockedAt ? formatEventInstant(reg.priceLockedAt) : null,
        totalAmount: reg.totalAmount,
        // This runner's own share of that money, for the export's columns
        // that can be summed.
        runnerMoney: money[runnerIndex],
      });
    });
  });

  return runners;
}

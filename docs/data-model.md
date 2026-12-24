<!-- Part of the Run As One project guide. This file is §4, the data model; the index is PROJECT_GUIDE.md at the repo root.
     Section references like "§5" point to the other parts listed in the guide's routing table. -->

## 4. Data model (`prisma/schema.prisma`)

The schema's own doc comments explain *why* each column exists — read them. The
shape:

- **Organizer** — **Run As One itself, the one tenant** (`ADMIN_MERGE_PLAN.md`).
  Every event, promotion, staff membership and audit row belongs to its row,
  `seed-crc-organizer`, and **it is the only Organizer that signs in**
  (`RUN_AS_ONE_ORGANIZER_ID`, `lib/organizer-status.ts`) — as the owner, shown
  as Super Admin, with `email` / `password` / `name` as its login. `status` is
  plain text and only `APPROVED` may be signed in to (an allowlist, which
  staff sessions also check). `role` reads `ORGANIZER` on every row and nothing
  reads it (kept by the owner's call when Batch 5 dropped the rest).
  **`adminFee` is the default platform fee** (`SETTINGS_PLAN.md` Batch 4,
  `lib/platform-fee.ts`): the centavos a new event's Admin Fee box starts at,
  set by the Super Admin on `/admin/settings`. It is **never charged itself** —
  every order's fee comes from its event's own `Event.adminFee`, so changing
  the default reprices nothing that exists. **Batch 5 (migration `20260917180000_retire_super_admin`)
  deletes** the "System Owner" `SUPER_ADMIN` test row and the "Super Admin
  Test" row (with its `Client` copy), each by id and only while it owns
  nothing, and **drops** the fifteen application columns (`orgType` …
  `applicationNote`, which live on `Client`) and the approval-only
  `statusNote` / `statusChangedAt`. Owns `Event[]`, `PromoCode[]` and `staff`
  (`StaffMembership[]`).
- **Event** — title, unique **`slug`**, `date` (**string `YYYY-MM-DD`**, not
  DateTime), location, imagery (`imageUrl`; `highlights`, a JSON list of `{ url, caption }`
  posters shown as "Event Highlights" on the event page — race kit, trophies,
  venue, after party — always read and written through `lib/event-highlights.ts`,
  managed in the admin through `HighlightsField` / `HighlightsModal` and shown
  publicly by `components/EventHighlightsGallery` (posters laid out on the page;
  a tap opens `components/ui/ZoomLightbox`, full screen with zoom, round
  thumbnails and a circular reveal between images);
  `raceKitImageUrl` is **deprecated**, backfilled into `highlights` as a
  "Race Kit" entry and unread, to be dropped by a later migration; and an optional
  `sizeChartImageUrl` — when null the register page's size guide shows the
  default chart from `lib/shirt-size.ts`; when set it shows the image and the
  size dropdown drops the default inches), logistics fees, `adminFee`, `shirtSizeUpcharge`,
  `consentWaiver` (string[] of paragraphs), `registrationForm`
  (`ONLINE` | `BANK_TRANSFER`), `eventType` (`RACE` | `FUN_RUN`),
  `format` (**where it is run**: `ONSITE`, the default, one race day at a
  venue, or `VIRTUAL`, run anywhere inside a window — a separate axis from
  `eventType`, so a virtual run sells distances or packages alike;
  `lib/event-format.ts`, `VIRTUAL_RUN_PLAN.md`) and `virtualEndDate`
  (`YYYY-MM-DD`, the **last day of a virtual run's window**, whose first day
  is `date`; stored only for `VIRTUAL` and null otherwise, so a non-null value
  is what keeps the event upcoming past `date` in `lib/event-schedule.ts`. A
  virtual run's `location` is the fixed word *Virtual* and it has no
  `startTime`/`endTime`. Migration `20261017120000_event_format`, additive,
  every existing row stays `ONSITE`),
  `registrationPaused` + `registrationPauseNote` (the organizer's manual hold on
  sign-ups and what runners are told), `registrationOpensAt` (the instant
  sign-ups start, for a race listed ahead of taking them; null — the normal
  case — means it is registrable the moment it is published),
  `registrationClosedAt` (when the organizer closed sign-ups for good; null
  while not closed — unlike a pause, runners are not told to check back, and
  only Reopen clears it), `registrationClosesAt` (**the scheduled close**,
  2026-11-08, migration `20261108063403_registration_closes_at`, one nullable
  column: null means sign-ups run until race day; once it passes the event
  reads CLOSED at request time, no cron, and the column is left as set; must
  fall after the opening and on or before race day — `lib/registration-window.ts`),
  `publishAt` (**when the public first sees the
  event**: null is a **draft** — staff only, a 404 to everyone else; a past
  instant is published; a future one is **scheduled** and goes live by itself,
  checked at request time, `lib/event-visibility.ts`. Migration
  `20261017090000_event_publish_at` stamped every existing event with its
  `createdAt`; new events start as drafts unless the create form says
  otherwise, and a results-only one is published on creation), `resultsOnly` (a **results-only** race: the client
  runs registration elsewhere and Run As One only publishes the times —
  `registrationState` answers `EXTERNAL`, both checkout routes refuse it, it is
  off the upcoming listings, `/events/[slug]` is a 404 until results exist, and
  settlement and client summaries skip it; `RESULTS_ONLY_EVENT_PLAN.md`),
  `multiCategory` (one runner may take several categories in one order, each
  its own `Runner` row, up to 3 of one category; platform fee once per person — `lib/multi-category.ts`,
  `MULTI_CATEGORY_PLAN.md`),
  `photoAlbums` (JSON `[{ url, label }]`, the race's **photo albums** — a page
  per photographer, a Drive folder beside a Facebook set, any site — shown as
  buttons once the race is over, on its event page and `/results/[slug]`, and
  as a camera chip on its Past card; at most 5, each `https://` and at most
  500 characters; every read and write through `lib/photo-albums.ts`; `[]` =
  no photos)
  and `timedResults` (**whether the race keeps time**, so its finished page may
  promise results; **null follows the event's kind** — a race is timed, a fun
  run is not — true/false is staff's override, ignored for a virtual run and a
  results-only race; read only through `isTimed`, `lib/event-format.ts`).
  From migrations `20261023025133_past_event_photos_timing` (both, then a
  single `photosUrl`) and `20261023031425_past_event_photo_albums` (the link
  becomes the list, carrying any value over); additive, no backfill
  (`PAST_EVENTS_PLAN.md` D7),
  the three **category-change settings** (`CATEGORY_CHANGE_PLAN.md`, migration
  `20261018090000_category_change`, additive): `categoryChangeUntil` (the last
  moment staff may move a paid runner to another category; **null means until
  the day before race day** — changes close 00:00 Manila on `date`, owner's
  confirmation 2026-10-18), `downgradeRefundPolicy` (`NO_REFUND`, the default,
  or `REFUND_DIFFERENCE`; guarded by `asDowngradeRefundPolicy`) and
  `categoryChangeFee` (centavos, default 0, Run As One's share), all set in the
  event form's Registration & Fees panel,
  `logisticsChangeUntil` (`LOGISTICS_CHANGE_PLAN.md` L11, migration
  `20261018120000_logistics_change`, additive: the last moment staff may switch
  a paid order between pickup and delivery; **null means 7 days before race
  day, 00:00 Manila**, the courier's lead time; set as *Delivery Switch
  Deadline* in the Logistics panel, shown only while delivery is on),
  `pickupLocation`
  + `pickupSchedule`
  (where and when a race kit is collected — `logisticsPickup` only ever said
  *that* pickup existed), `province` (the province the event is held in,
  spelled as `src/lib/ph-provinces.json` has it; set on the event form's
  *Event Province* picker. The two delivery tiers are measured from it: set, the
  wizard and both checkout routes price delivery from the province in the
  runner's address and the *Delivery Area* picker becomes a read-only fee note.
  Left unpicked, the events API saves the province the location names, and the
  wizard and checkout read it off the location the same way for older rows;
  only when neither says does the runner still choose — see `delivery.ts`
  `deliveryProvinceOf`). There is **no delivery flag**: a race delivers when
  `logisticsDeliveryFeeInside`/`Outside` is above 0, and a zone at 0 is not
  offered. The event form shows it as a *Delivery* switch
  (`admin/events/LogisticsPanel.tsx`, shared by create and edit) that reveals
  the province and the two fees; switched off, both fees save as 0, and
  switched on with both at 0 the form refuses to save. Then certificate
  template + coordinates, and **`clientId`** — which client the race
  is run for (null = not linked yet; staff link a race through the event form's Client
  picker, and a null is invisible to every client viewer). Owns `Category[]`, `BankAccount[]`, `Registration[]`,
  `RaceResult[]` and `Remittance[]` — **an event with any remittance cannot be
  deleted** (the DELETE route answers 409 naming the count).
- **Category** — what a runner buys. A `RACE` event's categories carry a
  `distance` (`"10K"`); a `FUN_RUN`'s carry a package `imageUrl` and no distance.
  `inclusions` is a string[]. `price` in centavos, **always per runner**.
  **`groupSize`** (1 solo, 2 couple, default 1; migration
  `20261202090000_category_group_size`) is how many runners one entry takes: a
  couple stores half its price, and a person reads `unitPrice`
  (§5 `category-group.ts`). `slotLimit` caps how many
  runners it can take (null = uncapped) — per option rather than per event,
  because a full 10K says nothing about the 5K beside it. **`sortOrder` is its
  place in the event's list, fixed at creation** (the order the organizer
  entered them): an edit never renumbers an existing option, and one added
  later joins the end. Read through `CATEGORY_ORDER` (§5). **`bibMedalOfId`**
  (unique, null on a normal option) links a cheaper Bib + Medal option to its
  parent: a second row rather than a per-runner tier, because price, shirt size,
  slots, promos, category change and reports all key off `categoryId`. It shares
  the parent's `sortOrder` and lists directly after it. **`closed`** stops selling
  one option and keeps the runners in it: `withSlotCounts` reads it as full, and
  `reserveSlots` re-reads it under a lock at checkout. Its own flag because a slot
  limit cannot stand in: a released seat would reopen the option. **`opensAt`**
  (nullable, set only on a Bib + Medal row) is when that option goes on sale,
  null meaning as soon as it is saved. Read at request time, no cron, and left
  as set once it passes: before it the option is neither shown nor sold, and
  from it on the parent stops selling by itself (§5 `bib-medal.ts`, `closedNow`).
- **BankAccount** — per event, not per organizer: bank/account name, number kept
  exactly as typed, optional QR image, `sortOrder`.
- **Registration** — one order. `orderRef` unique; all amounts centavos
  (`subtotal`, `deliveryFee`, `platformFee`, `transactionFee`, `totalAmount`);
  **`deliverySplit`** (`RUNNER_ADDRESS_PLAN.md` Batch 2, migration
  `delivery_split`, default false): a group delivery that ships each kit to its
  runner's own `Runner` home address instead of one address. Then
  `deliveryAddress` and `deliveryZone` are null (the parcels can sit in
  different zones), and `deliveryFee` is the sum of one tier per distinct
  address. **No longer written** (the owner, 2026-10-20): neither checkout nor
  the delivery switch offers it, so every new order is `false`; the column
  stays so the orders already split keep reading right
  (`register/delivery-split.ts` `shipmentsFor`). Stored explicitly, never
  inferred from a null address;
  `status` (`PAID`, `PENDING`…), `paymentMethod`, `proofOfPayment` (private blob
  **pathname**, not URL), `transactionNumber` + `transactionRef` (the reference normalized by §5 `payment-reference.ts`, indexed; a **partial unique index** `Registration_transactionRef_live_key` allows one PENDING / PAID / REFUNDED order per reference, declared with the `partialIndexes` preview feature so `migrate dev` keeps it), `paidTo` (which bank-transfer account the runner paid into — a name snapshot of the event's `BankAccount.bankName`, not a FK, since accounts are per event but the wallet behind "GCash" is shared; checked by §5 `payment-channel.ts` `asPaidTo`; null on old rows and read *Untagged*; picked by the runner at checkout, confirmed or corrected by staff on validate, tagged by hand from null (Batch 3); ignored on online and complimentary orders, whose channel comes from `paymentMethod`; read by the remittance page's *Collected by Channel* and by the registrants export's *Paid To* column and *Paid to* filter (Batch 5); `PAYMENT_CHANNELS_PLAN.md` D1, D3, D4), `consentGiven` + `consentGivenAt` + `consentSignature`
  (the name typed under the tick — any non-empty text is accepted, see
  `consent-signature.ts`), and `remarks` + `remarksBy` + `remarksAt` (the
  payment validator's **internal** notes; the runner never sees them and no
  email is built on them). **Which door the order came through**
  (`STAFF_REGISTRATION_PLAN.md`, migration `20261124090000_registration_source`):
  `source` (`WEB` by default and on every older row, `STAFF` when a validator
  encoded it from a runner's Messenger message or call) and, on STAFF orders
  only, `createdById` + `createdByName` (the staff member's Organizer or
  StaffAccount id and a name snapshot, like `remarksBy`, for the registrants'
  *Encoded by* chip). **Email delivery** is recorded on the same row:
  `receivedEmailSentAt` / `confirmationEmailSentAt` (null = the runner never
  got it), `lastEmailError` (Resend's own reason for the last failure) and
  `manualEmailSentAt` + `manualEmailSentBy` (who sent an outstanding one by
  hand) — see `email-delivery.ts`. A redeemed promo leaves `discountAmount`
  (centavos, 0 on most orders), `promoCode` (the code text, snapshotted like
  `runningCommunity` so a deleted `PromoCode` cannot rewrite a receipt),
  **`Runner.promoPrice`** (what that runner's category was actually charged, per
  runner because a capped promotion can run out halfway through one order) and
  **`discountType`** — snapshotted for the same reason and needed for one
  `promoCode` cannot serve: the receipt has to know whether the discount was a
  *price* or a *deduction*. An order that combined two promotions
  (`PromoCode.combinable`) also carries **`combinedPromoCode`** (the group
  deal's name) and **`combinedDiscountAmount`** (its share);
  `discountAmount` stays the **whole** discount, so revenue and settlement
  read it unchanged, while `promoCode`/`discountType` hold the price
  promotion. **`subtotal` is always the list total** whichever
  it was, so what a promotion cost stays one subtraction away and the revenue
  tile keeps working. The
  `status` vocabulary is `PAID`, `PENDING`, `CANCELLED`, `REFUNDED` and
  **`EXPIRED`**, guarded against that list wherever it is written. `EXPIRED` is
  not a synonym for `CANCELLED` — one is a decision somebody made, the other is
  an online checkout nobody came back to finish, or a bank transfer whose slip
  nobody verified within seven days — and `expiredAt` records when
  the sweep in `pending-expiry.ts` released it, which is also the mark that
  stops a row being expired twice. **`holdUntil`** (nullable,
  `UNPAID_FOLLOWUP_PLAN.md` Batch 3) is when an unpaid online order stops
  holding its slot once staff have handed the runner a payment link: set once,
  24 hours from the first link and never past race day (`extendedHold`). Null
  on every other order, which the sweep still times from `createdAt`.
  **`priceLockedAt`** (nullable, `PROMO_PRICE_LOCK_PLAN.md` §7, migration
  `20261022090000_registration_price_locked_at`) is when the runner's promo
  price lock was taken, written by both checkouts **only on an order the lock
  priced** (`resolveDiscount`'s `heldByLock`: the promotions running at that
  moment beat the ones running at submit). Null on every other order and on
  every order before the column. The registrant detail prints it under the
  discount ("Promo price held from …") and the CSV beside the promo code, so
  an early bird on an order placed after it closed is explained without the
  Vercel logs, which Hobby keeps only briefly. **`addOnTotal`** and
  **`addOnRunAsOneTotal`** (Int, default 0, `ADD_ONS_PLAN.md` Batch 1,
  migration `20261028031230_event_add_ons`): every add-on line on the order,
  and the part of it sold by Run As One (D1), denormalised so settlement keeps
  one `_sum`. **`subtotal` stays the race-entry list total**, so discount,
  revenue and promo math do not change; the order's total becomes
  `subtotal − discountAmount + addOnTotal + deliveryFee + platformFee +
  transactionFee` once checkout writes them (Batch 2 — until then both read 0
  on every order). Owns `Runner[]`.
- **Runner** — one participant on an order: `runnerNo` (their 1..n position on
  the order, and the tail of the reference they quote — see `order-ref.ts`;
  unique per registration), name, contact, gender, birthdate, `singletSize`,
  emergency contact, medical notes, `runningCommunity` (free-text snapshot,
  defaults to `"INDEPENDENT RUNNER"`), and **guardian consent** for a runner 12
  or under on race day (`GUARDIAN_CONSENT_PLAN.md`): `guardianName` (uppercase),
  `guardianRelationship` (`PARENT` | `LEGAL_GUARDIAN`, a plain string guarded by
  `asGuardianRelationship`) and `guardianConsentAt` (stamped by the checkout
  route, never taken from the client). All three nullable: null for every
  runner who did not need consent, and for rows written before it existed (not
  backfilled). Staff may correct `guardianName` / `guardianRelationship` through
  the runner edit; `guardianConsentAt` is only ever the checkout's stamp.
  **Home address** (`RUNNER_ADDRESS_PLAN.md` Batch 1, migration
  `runner_home_address`): `addressStreet`, `addressBarangay`, `addressCity`,
  `addressProvince`, uppercase, required of every runner at checkout whether
  they chose pickup or delivery (`runner-address.ts`). Each row holds its own
  resolved copy even when the wizard said "same as Runner 1", so no read
  follows a reference; the province is its own column so logistics can group
  by it. Nullable: rows written before it (Pink Run's real PENDING orders
  among them) have none and none is invented. Printed with
  `formatRunnerAddress`, the same `STREET, BARANGAY, CITY, PROVINCE` shape as
  `deliveryAddress`. A `deliverySplit` order ships to these. Staff see, filter,
  export and edit it on the registrants screen (Batch 3); an edit is optional but
  all-or-nothing, and is audited as sensitive.
  Indexed on `categoryId`, which is how
  taken slots are counted.
- **RunningCommunity** — the shared master club list. `slug` is the uppercased
  name and carries uniqueness; `status` is `PENDING` (a runner's write-in) or
  `APPROVED` (appears in pickers). Rejecting deletes the row.
- **Feedback** — **the one table that is about the software rather than about a
  race.** One message somebody sent through `/feedback`: `kind` (`ISSUE` |
  `SUGGESTION` | `FEATURE`, guarded by `asFeedbackKind`), the `message` itself,
  an optional `name` and `email`, the `pagePath` they came from and a truncated
  `userAgent`, an optional `screenshot` (a pathname in the **private** Blob
  store under `feedback/`, opened only through the signed-URL route
  `/api/admin/feedback/[id]/screenshot`; the inbox list returns just
  `hasScreenshot`, and deleting the row deletes the file), plus `status` (`NEW` | `SEEN` | `IN_PROGRESS` | `RESOLVED`; older rows saying `REVIEWED` read as `SEEN` through `feedbackStatusOf`, no data migration) — the platform owner's own
  triage mark, which the sender never sees. **It deliberately has no relation to
  Organizer or Registration**: most feedback arrives from a signed-out runner, so
  a foreign key would be null on the majority of rows and would tempt a later
  reader into thinking a null meant something. Nothing in the product reads this
  table and no email is built on it. The message is capped at
  `MAX_FEEDBACK_MESSAGE` and the user agent is truncated on the way in, so a row
  is under 3 KB even at its worst (the screenshot, up to 4 MB, lives in Blob
  storage, not in Postgres) — a thousand of them is a rounding error
  against the 0.5 GB tier.
- **PromoCode** — a discount an organizer hands out, redeemed at checkout.
  `discountType` is **`CATEGORY_PRICE`** (a second price list for one race —
  the amounts live in `PromoCategoryPrice`) or **`BUY_X_GET_Y`**
  (`buyQuantity`/`getQuantity`, and **one group per registration**: the two
  numbers add up to the largest order the promotion covers, so a group of seven
  on a "register 5, get 1" is six on one receipt and one on another),
  **`PERCENTAGE`** or **`FIXED`** (the per-runner kinds, brought back
  2026-09-19 by `MARKETING_DISCOUNTS_PLAN.md`: `discountValue` is the whole
  percent 1–100 or the centavos off, taken off **each discounted runner's entry
  line** — category price plus shirt upcharge — and never off a fee; a fixed
  amount is capped at that runner's entry), **`FREE_ENTRY`** (2026-10-30: a
  per-runner kind fixed at 100% that **also waives Run As One's admin fee**,
  for **one runner on an order of one** — a group is refused, never part-applied;
  delivery and add-ons are still paid; never combinable; set up only by
  `promo:waive-fee`), or **`PACER`** (a free entry for one
  named pacer, `PACER_DISCOUNT_PLAN.md`, migration
  `20260922100000_pacer_codes`). `discountValue` is 0 for the two
  older kinds, for `FREE_ENTRY` and for `PACER`, whose discount is always the whole entry line. No migration added `FREE_ENTRY`: the column is text, guarded by `asDiscountType`. The per-runner kinds are claimed by one shared code or
  single-use vouchers, **never automatically** (owner's decision; the early
  bird is `CATEGORY_PRICE`). `eventId` scopes it to one event; null means every
  event that organizer runs, which a `CATEGORY_PRICE` promotion may never be,
  since categories belong to an event. A promotion's window is
  `validFrom`/`validUntil`, both optional. **`usageLimit` counts runners for
  `PERCENTAGE`, `FIXED` and `FREE_ENTRY` and orders for the older kinds**
  (`limitCountsRunners` in `discount.ts`): a shared per-runner code may carry a
  runner limit (blank = none, never set below the runners already counted), and
  a group of five uses five. The older kinds set none from the form. **A
  single-use voucher is just a limit of 1**, so there is no separate flag — and a
  per-runner voucher covers exactly one runner, so one runner and one order mean
  the same thing there. `batchLabel` is what makes two
  hundred bulk-generated vouchers read as one promotion. An automatic or
  shared-code `CATEGORY_PRICE` promotion leaves `PromoCode.usageLimit` null —
  its caps live on its `PromoCategoryPrice` rows, per category — while a
  single-use `CATEGORY_PRICE` voucher (`a634f85`) sets `PromoCode.usageLimit = 1`
  with `PromoCategoryPrice.usageLimit = null` so one voucher reprices one
  runner; `isExhausted` answers for both shapes, and an order-uncapped
  repricing promotion is Fully Used only when **every** category it reprices
  carries a cap and has filled. There are
  no order minimums left: `minSubtotal` and `minRunners` went with the kinds
  that used them. **`automatic`** is the promotion nobody
  types: it applies on its own to any qualifying order, and `code` then holds
  its *name* ("EARLY BIRD"), which is what the event page and the receipt
  show. Only one discount is given — where several qualify, the largest
  wins — unless both are **`combinable`** (2026-10-15, off by default): a
  price promotion (`CATEGORY_PRICE`, `PERCENTAGE`, `FIXED`) and a
  `BUY_X_GET_Y` deal may then share one order, the deal freeing runners at
  their sale price (`promo-winner.ts`). **`paused`** is the organizer's hand on the switch, the same idea as
  `Event.registrationPaused`: expired, scheduled and fully claimed are facts the
  app works out for itself, and this one is a decision.
- **PromoCode, the three pacer columns** (`PACER_DISCOUNT_PLAN.md`, Batch 1).
  **`waiveAdminFee`** — whether this pacer's free entry also waives Run As One's
  admin fee, which is what makes the whole order ₱0 and skips the payment step.
  It and the `FREE_ENTRY` kind (which waives the fee by its kind and never
  reads this column) are the **only exceptions** to "fees are never
  discounted", and **only `promo:waive-fee` (OWNER and ADMIN) may set it**,
  because the admin fee is Run As One's own money (`settlement.ts`) rather
  than the organizer's to give away.
  **`assigneeName`** — the pacer's name, uppercase like every other stored name,
  shown only in the dashboard: a pacer code is given to a person, so the screen
  has to be able to say whose it is. **`bibNumber`** — the pacer's race bib,
  trimmed and uppercase, **optional** because bibs are often handed out after
  the code (set or changed later through *Edit*; migration
  `20261006090000_pacer_bib_number`). The public results read it, with the
  name as a fallback, to keep a pacer off the Race Winners podium and tag them
  on the full leaderboard (`pacerResultMatcher`, §5). Unique among one event's
  pacers, enforced by the routes (`pacerBibTaken`) rather than an index, since
  every other kind leaves it null. **`paceGroup`** — the group the pacer
  leads ("SUB1", "1:00"), optional, uppercase with a trailing "pace group" /
  "pacer" dropped (`normalizePaceGroup`, §5; migration
  `20261007090000_pacer_pace_group`). Printed on that pacer's e-certificate,
  and the only thing about a pacer the public results pass on beyond the
  yes-or-no (`withPacerRanks`). **`codeSentAt`** — when staff marked the
  code as sent, null until they do. The app **emails no pacer** (staff copy the
  code and send it by hand, the owner's decision), so this column is the only
  evidence the dashboard has that somebody was actually told, and it is what the
  amber *Code not sent* reminder counts. **Copying the code does not set it**:
  copying is not sending, and a guessed mark would hide exactly the pacer the
  reminder exists for. All three are defaulted or nullable, so no existing
  promotion needed a backfill. A pacer code is `usageLimit` 1, `automatic` false,
  a required `eventId` and **exactly one `PromoCategory` row**.
- **PromoCategoryPrice** — one category put on a lower price by one promotion:
  `promoCodeId`, `categoryId`, `price` (centavos), `usageLimit`/`usageCount`,
  unique per pair, cascading on both sides. **Only the discounted price is
  stored.** The price it is discounted *from* is `Category.price`, read live, so
  an organizer who later raises the 10K cannot leave the event page crossing out
  a figure it no longer charges. **The cap is per category and counted in
  runners**, unlike `PromoCode.usageLimit` which counts orders — 50 seats on the
  10K and 30 on the 5K are two decisions, and a group of three eats three of
  them. A couple category's price here is per runner too, and its cap counts
  runners (two per couple, even only). An edit **updates these rows in place and never replaces them**, because
  deleting one would reset its `usageCount` and let a capped early bird be sold
  all over again.
  Unique on **`[organizerId, code]`**, not on
  the code alone: a lookup always arrives through an event, so we know whose
  code we want, and the global constraint only stopped the second organizer to
  think of "EARLYBIRD". See `discount.ts`.
- **PromoCategory** — one category a `PERCENTAGE`, `FIXED`, `FREE_ENTRY` or `PACER` discount
  is restricted to: `promoCodeId`, `categoryId`, unique per pair, cascading on
  both sides (migration `20260919180000_promo_category`). **No rows means every
  category**, the default. Only offered when the promotion names one event, and
  every id is checked against that event. Runners outside the chosen
  categories pay full price; an order with none of them is refused by name. The
  rows carry no count, so an edit **replaces** them (for every voucher of a
  batch at once), unlike `PromoCategoryPrice`. A voucher batch writes them for
  every voucher in the create transaction — 500 vouchers × 2 categories is
  1,000 two-id rows. A **pacer code has exactly one row**, written in the same
  statement as the code and never editable afterwards: it is the slot the
  organizer set aside and it is in the code's own text
  (`PACER-21KM-7KQ4`), so moving it would silently move a held place from one
  distance to another.
- **RaceResult** — one finisher: bib (unique per event), name, gender, chip/gun
  time, `chipTimeSecs`, and the three ranks (overall, gender, category).
  `status` is FINISHED, DNF, DNS or DQ (§5 `result-status.ts`): an upload
  stores FINISHED, and only *Edit details* sets another. **`editedAt`**
  (nullable, `RESULTS_ROW_ACTIONS_PLAN.md` Batch 3, migration
  `20261011064837_result_edited_at`) is set when staff correct the row by hand;
  the upload modal counts these to warn that a new sheet replaces them, and a
  re-upload's new rows start null. Storage: one timestamp per row, null on
  almost all.
- **ResultPacer** — a finisher marked as a pacer from a **results-only** race's
  results table (`RESULTS_ROW_ACTIONS_PLAN.md` Batch 2): `eventId`, `bibNumber`
  (`normalizeBibNumber`, unique per event) and an optional `paceGroup`.
  **Keyed by bib, not a flag on `RaceResult`**, because an upload replaces
  every result of the race and a flag would go with it — the pacer would
  quietly start ranking again. Nothing is written onto the result: the tag is
  matched on read beside the race's pacer codes (§5 `pacer-store.ts`).
  Cascades with its event. Storage: a few rows per race.
- **EventAddOn** — an optional item a runner may buy with their entry
  (`ADD_ONS_PLAN.md`, migration `20261028031230_event_add_ons`): a
  commemorative shirt, a cap. `name` **uppercase** (the category-name
  exception in `text-case.ts`), `description`, `price` (centavos, > 0, one
  price for every size, D7), `imageUrls` (Blob; the first is the card),
  `optionKind` (`NONE` | `SHIRT_SIZES` | `CUSTOM`, a string like every kind
  column here) with `options` (the CUSTOM list, uppercase), `maxPerRunner`
  (1–10), `stockLimit` and `salesCloseAt` (both nullable: no limit, on sale
  until registration closes, D9), `categoryIds` (empty is every category),
  `soldBy` (`ORGANIZER` default | `RUN_AS_ONE`, D1), `active`, `sortOrder`.
  Cascades with its event. The rules are §5 `add-ons.ts`; staff set them on
  Event edit › Add-ons. Storage: a few rows per event.
- **RunnerAddOn** — one purchased add-on line on one runner (D3): `runnerId`
  (cascades with the runner), `addOnId` (**nullable, `SetNull`**, so deleting
  an item never rewrites a receipt), and snapshots of `name`, `unitPrice`,
  `option` and `soldBy`, plus `quantity`. Indexed on `addOnId` for the stock
  count (`add-on-stock.ts`). Nothing writes it until checkout learns add-ons
  (Batch 2). Storage: ~150 bytes per line.
- **CategoryChange** — one move of a paid runner from one category to another
  (`CATEGORY_CHANGE_PLAN.md`, migration `20261018090000_category_change`).
  **Its own row, never an edit to the order** (D1): the `Registration` and its
  receipt keep saying what was charged, and settlement adds the change as its
  own line. `changeRef` (unique, the runner's reference + `-C<n>`), the event,
  order, runner and `fromCategoryId`/`toCategoryId` relations, and **snapshots
  of every figure** taken at the quote — `basis` (what the runner is taken to
  have paid, D3) with `basisEstimated` and `basisAdjustReason`, `toPrice`,
  `changeFee`, `difference`, `amount` (`difference + changeFee`, D8),
  `transactionFee` and `totalCharged` (an online upgrade, D13), `refundAmount`
  with `refundReference`/`refundedAt`/`refundedBy`, and `fromInclusions` /
  `toInclusions` for "Kit changed" (D7). `status` is `AWAITING_PAYMENT`,
  `APPLIED`, `REFUND_DUE`, `REFUNDED`, `CANCELLED` or `EXPIRED`, guarded by
  `asCategoryChangeStatus` (§5 `category-change.ts`). Upgrade payment reuses the
  order's column names (`paymentMethod`, `checkoutSessionId`, `proofOfPayment`,
  `transactionNumber`, and `transactionRef` as on an order, with the partial
  unique index `CategoryChange_transactionRef_live_key` over AWAITING_PAYMENT /
  APPLIED / REFUND_DUE / REFUNDED, and `paidTo` as on an order) plus `holdUntil`; the trail is names, like `remarksBy`;
  `createdEmailSentAt`/`appliedEmailSentAt`/`lastEmailError` as on an order.
  Indexed on **`(toCategoryId, status)`** for the slot count (an awaiting
  upgrade holds a seat in its target, D11), on `runnerId` and on `eventId`.
  Every foreign key is RESTRICT, so the event delete removes these first.
  **Applying a change clears `Runner.promoPrice`** (decided 2026-10-18): the
  only reader that runs on a paid runner is `releaseRedemption` after staff move
  the order PAID → PENDING and cancel it, and a kept snapshot would hand a seat
  back to the *new* category's sale. The figure survives as `basis`.
  **Settlement reads only the moved statuses** — `APPLIED`, `REFUND_DUE`,
  `REFUNDED`, on a PAID order (§5 `settlement.ts`): a `CANCELLED` or `EXPIRED`
  row still carries the `totalCharged` it was opened with, none of it
  collected. `totalCharged = difference + changeFee + transactionFee` on every
  applied upgrade, online or recorded by hand (a GCash payment made outside
  PayMongo is stored as `BANK_TRANSFER` with `transactionFee` 0). Written by
  `category-change-store.ts` and `category-change-payment.ts` only. Storage: a
  few hundred bytes a row, a handful per race.
- **LogisticsChange / LogisticsChangeOrder** — one switch of paid orders
  between kit pickup and delivery, paid once (`LOGISTICS_CHANGE_PLAN.md`,
  migration `20261018120000_logistics_change`). **Its own row, never an edit to
  the receipt** (L4): on apply the orders' `logisticsMethod`, `deliveryZone`,
  `deliveryAddress` and `deliverySplit` move, their `deliveryFee` and
  `totalAmount` stay, and the money is here. `changeRef` (unique, the primary
  order's reference + `-L<n>`), `direction` (`TO_DELIVERY` / `TO_PICKUP`,
  `asLogisticsDirection`), the target zone, address and split (null and false
  for `TO_PICKUP`), `ridesOnRegistrationId` (L6, **retired 2026-10-21**: the
  PAID delivery order whose parcel a switch joined at ₱0; never written now,
  kept so old rows read without a migration, and no screen reads it), `fee`
  (the tier for the switch's one address, **charged per order**: the owner,
  2026-10-21; all the organizer's, L8 — no Run As One fee in v1, L7), `transactionFee` and `totalCharged` as on `CategoryChange`.
  `status` is `AWAITING_PAYMENT`, `APPLIED`, `CANCELLED` or `EXPIRED`
  (`asLogisticsChangeStatus`, §5 `logistics-change.ts`); payment columns,
  `holdUntil` (never past the deadline, L12; no seat is held), the trail and
  email stamps as on `CategoryChange`. Indexed on `eventId` and
  **`(status, holdUntil)`** for the expiry sweep. **`LogisticsChangeOrder`**
  links each order a switch moves (one since R3), unique on `(changeId,
  registrationId)` and indexed on `registrationId` (the one-open-switch check,
  L13, and the history), with snapshots `fromLogisticsMethod`,
  `fromDeliveryZone`, `fromDeliveryAddress`, `fromDeliverySplit` so the
  history can say "from". Every foreign key is RESTRICT; the event delete
  removes links, then switches, before its registrations. Written by
  `logistics-change-store.ts` only (with `logistics-change-payment.ts` and
  `logistics-change-expiry.ts` calling it), one receipt per switch since
  Revision 1. **Money after apply:** an online switch keeps the checkout's
  `transactionFee` and `totalCharged`; one paid by GCash or bank — recorded on
  a waiting switch, or *Already paid* as it is made — is `BANK_TRANSFER` with
  `totalCharged = fee`, `transactionFee` 0, its `transactionNumber` (and
  `transactionRef`, plainly indexed — no unique index, since two APPLIED
  switches from 2026-10 share one and were left as they are), `paidTo` (the
  account it was paid into, as on an order; null reads *Untagged*) and
  optional `proofOfPayment` (a private-store pathname). Settlement reads only
  APPLIED rows with `totalCharged` above 0 on a PAID order: the fee to the
  organizer, the transaction fee to processing (§5 `settlement.ts`). Storage:
  a few hundred bytes a switch, a handful per race.
- **StaffAccount / StaffMembership / EventAssignment** — the people who work
  inside an organizer besides its owner (`STAFF_ACCESS_PLAN.md`). **`Organizer`
  stays the tenant and its own email and password stay the owner's login**; no
  foreign key was rewritten to add these. A `StaffAccount` is the person (email,
  password — null until an invitation is accepted — `status`
  `INVITED`/`ACTIVE`/`SUSPENDED`, the two-step sign-in columns (below), and
  `sessionsValidFrom`, the instant before which every session of theirs is dead).
  A `StaffMembership` joins that person to one organizer with a role (`ADMIN`
  reaches every event, `STAFF` only what is assigned), so one email serves a
  freelancer who works several organizers' races. An `EventAssignment` gives a
  STAFF membership one event and a role on it (`EVENT_MANAGER`, `VALIDATOR`,
  `ENCODER`, `VIEWER`). **`/admin/team` creates these rows** (§6). A membership
  also carries `suspendedAt`/`suspendedById`: **suspension is per membership,
  not on the account**, because one owner suspending a freelance timer must not
  lock them out of another organizer's race — `StaffAccount.status` stays the
  platform-wide switch and nothing on the team screen touches it. A member's
  state (Active / Invited / Invite Expired / Suspended) is **derived** from
  `acceptedAt`, `suspendedAt` and `inviteExpiresAt` by `memberState` (§5),
  never stored. The invite token is kept only as its sha256
  (`inviteTokenHash`); the token itself exists only in the email. **A membership
  may also be a client viewer**: `role = 'VIEWER'` with **`clientId`** set, on
  Run As One's own organizer row — the organization's own sign-in, which sees
  registrant counts of its client's events and nothing else (§5 `actor.ts`). A
  `VIEWER` without a client reaches nothing. Viewers are **not team members**:
  the team screen, its routes and its matrix read `TEAM_ROLES` and never list,
  offer or manage one.
- **Remittance** — money Run As One paid a race's organizer (`kind` `PAYOUT`),
  or the organizer handed back (`RETURN`) (`ADMIN_MERGE_PLAN.md` Batch 6,
  migration `20260917200000_remittances`). **Per event** (`eventId`, RESTRICT),
  `amount` in positive centavos, `paidOn` (`YYYY-MM-DD` Manila — the day the
  money moved), `method` (`BANK_TRANSFER` / `GCASH` / `MAYA` / `CASH` /
  `CHECK` / `OTHER`), optional `reference`, `note` and `proof` (a **private**
  blob pathname under `remittances/`, served by signed URL), optional
  **`statement`** (`Json?`, migration `20261201093250_remittance_statement`: the
  frozen `RemittanceStatementV1` breakdown (`v: 1`, §5 `remittance-statement.ts`)
  computed when a `PAYOUT` is recorded so later refunds or category edits never
  alter a statement already sent to the client; null on `RETURN` rows and on
  payouts recorded before this column shipped, `REMITTANCE_STATEMENT_PLAN.md`
  D4, R1, R3), `recordedById` +
  snapshotted `recordedByName`, and `status` `RECORDED` / `VOIDED` with
  `voidedAt` / `voidedById` / `voidedByName` / `voidReason`. **Never edited,
  never deleted** — a mistake is voided with a reason and the right one
  recorded, so the list keeps every line (including a voided payout's frozen
  statement, stamped VOIDED on read, R2). **What is owed is not stored**: it is
  summed from PAID registrations on every read (§5 `settlement.ts`), so a
  refund after a payout lowers it by itself. A handful of short rows per race.
- **Client** — an organization Run As One runs races for (`ADMIN_MERGE_PLAN.md`).
  `name`, `email` (unique, lowercased), `status` (`NEW` / `INVITED` / `ACTIVE` /
  `ARCHIVED`, plain text — `lib/client.ts`), `invitedAt`, and the application
  columns the form collects (`orgType` … `applicationNote`, all nullable —
  `Organizer` carried them until Batch 5 dropped its copies). Owns `Event[]` (through `Event.clientId`) and `viewers`
  (`StaffMembership[]`). Migration `20260917120000_clients_and_viewer_role`
  **copied every applicant `Organizer` row into a `Client` with the same id** —
  an applicant being an `ORGANIZER`-role row that owns no event, promotion or
  membership, so Run As One's row and the super admin were left out by what they
  held rather than by id; rejected and suspended applicants became `ARCHIVED`,
  the rest `NEW`. Batch 5 dropped the Organizer copies. **Since Batch 3
  every application writes one of these and nothing else** (`auth/register`):
  no Organizer row, no password. `invitedAt` is stamped by each Send invite.
  **Its own site** (`CLIENT_SUBDOMAIN_PLAN.md` Batch 1, migration
  `20261013090000_client_site_branding`, all nullable): `subdomain` (unique,
  lowercase DNS label checked by `subdomainError` in `lib/site-host.ts`; null =
  no site), `logoUrl` and `heroImageUrl` (public-blob uploads under `clients/`
  only), `faviconUrl` (migration `20261014014104_client_site_icon`: the same
  kind of upload, **square**, the site's tab and home-screen icon; null keeps
  Run As One's mark, and the logo is never used for it), `heroHeadline`, `heroTagline`, `publicEmail` (the footer's address —
  separate from the private `email`), `publicPhone` (E.164) and
  `facebookUrl` / `instagramUrl` / `tiktokUrl` / `youtubeUrl` (the
  `SOCIAL_CHANNELS` rule); `website` is reused. Edited by staff on
  `/admin/clients` (`lib/client-branding.ts`). An `ARCHIVED` client's site is
  down (`siteLabelOf`). Tens of rows of short text; not a storage decision.
- **AuditLog** — the append-only trail: who (`actorKind`, `actorId`, and a
  **snapshotted** `actorName`/`actorEmail`), in which organizer and event, did
  what (`action`, a dotted verb from `AUDIT_ACTIONS`), to what (`entityType`,
  `entityId`), in one pre-rendered `summary` sentence, with `changes` holding
  only the fields that moved. **No relations on purpose**, so a row outlives the
  event, runner and account it names. Nothing in the app updates or deletes one.
  Roughly 300–500 bytes a row. See `audit.ts` (§5). **Read back** by
  `/admin/activity` and by the registrant modal's *Validated by* line, both
  through `activity-store.ts` (§5) — no index was added for either.
- **Soft removal** — `Runner.deletedAt`/`deletedById` (and the same pair on
  `Registration`, which nothing sets yet). Removing a runner from the
  registrants screen no longer deletes the row; it stamps these, and **every
  read a person sees filters `deletedAt: null`** — the registrants screen, the
  slot count in `registration-gate.ts`, the dashboard head count, the
  abandoned-checkout sweep, promotion runner counts, the club tally, both
  emails and the register page's resume. A new read of runners must filter too.
  Deleting a whole **event** is still a hard delete (owner only, and recorded).
- **SiteSettings** — site-wide settings staff edit at `/admin/settings`, **one
  row keyed `"site"`**. `contactEmail`, the admin email the whole app shows and
  mails from, and the footer's social links **`facebookUrl`, `instagramUrl`,
  `tiktokUrl`, `youtubeUrl`** (nullable, stored with their `https://` scheme;
  **null hides that channel's icon**). No row means the defaults in
  `site-contact.ts`, so it works before anybody saves. Read only through
  `site-settings.ts` (§5). Migrations `20260918090000_site_settings` and
  `20260918110000_site_social_links`, both additive; a few dozen bytes.
- **`lastLoginAt`** and **`sessionsValidFrom`** on **Organizer** — the owner's
  last sign-in (written by `auth/login`, shown under Sign-in Activity and on the
  Team table) and the instant before which every owner session is dead (read by
  `getActor()`, moved by *Sign out other devices* and by a password change).
  StaffAccount has had both since staff accounts existed. **Both nullable** —
  unlike StaffAccount's `sessionsValidFrom`, which defaults to now — so adding
  them signed nobody out: null means no owner session was ever ended.
  Migration `20260918120000_organizer_sessions`, additive (two timestamps on
  one row; `SETTINGS_PLAN.md` Batch 3).
- **`avatarUrl`** on **Organizer** and **StaffAccount** — the person's optional
  profile photo, a public blob URL (`avatars/`), set from `/admin/settings`
  and drawn in the account menu; null draws the name's initial. Migration
  `20260918100000_account_avatar`, additive (one nullable text column each);
  the photo itself is a ~20 KB JPEG in the blob store, not in Postgres.
- **Two-step sign-in** on **Organizer** and **StaffAccount**
  (`TWO_FACTOR_PLAN.md`, read only through `two-factor.ts`, §5) —
  `totpSecret` (the base32 TOTP secret **sealed** with `TOTP_ENCRYPTION_KEY`,
  `secret-box.ts`, never stored plain), `totpConfirmedAt` (on only when this
  **and** the secret are set; a secret with no confirmation is an enrolment
  never finished), `recoveryCodes` (bcrypt hashes of the ten one-use codes,
  struck one at a time) and `totpLastStep` (the 30-second step of the last
  code accepted, so a code is never taken twice). StaffAccount had the first
  three, unread, since staff accounts existed; migration
  `20261012025827_two_factor` adds all four to Organizer and `totpLastStep`
  to StaffAccount, additive (nullable or defaulted, so nobody is affected).
  Storage: ~1 KB per account that turns it on (the hashes), nothing otherwise.
- **`stepUpUsedAt`** on **Organizer** and **StaffAccount**
  (`PAYMENT_CORRECTION_PLAN.md` Batch 0, read only through `step-up.ts`, §5) —
  the issue time of the newest step-up confirmation token the account spent;
  a token issued at or before it is refused, so each works once. Chosen over
  a table of used token ids: no rows, no cleanup, 8 bytes an account.
  Migration `20261107060151_step_up_used_at`, additive (nullable).
- **PasswordReset** — a "forgot password" link (`LOGIN_UX_PLAN.md` Batch 2,
  `lib/password-reset.ts`). `tokenHash` is the token's sha256 (unique; the
  token itself is only in the email), `accountKind` (`ORGANIZER` | `STAFF`) and
  `accountId` name the account — **no foreign key**, since it sits in one of
  two tables — and `expiresAt` (60 minutes) and `usedAt` make it single-use.
  A new request deletes the account's older rows and a used link deletes the
  rest (keeping itself, so a second press reads "used"), so the table holds
  about one row per person who ever asked. Migration
  `20261011083751_password_reset`, additive (one new table).
- **`googleSub`** on **StaffAccount** — Google's `sub` for the Google account
  linked to it (`LOGIN_UX_PLAN.md` Batch 3, `lib/google-oauth.ts`), unique and
  nullable. Written on the first "Continue with Google" whose verified email
  matches the account; from then on Google sign-in finds the account by it,
  so a later email change does not break it. Cleared by *Unlink Google* in
  Settings. **Not on Organizer** — the owner signs in with a password only
  (D5). Migration `20261011120000_staff_google_sub`, additive (one nullable
  text column and its unique index).

**`RunnerRefund`** (`REFUND_PLAN.md`): one runner refunded out of a PAID order (a couple is two rows, opened, recorded and voided together, `COUPLE_CATEGORY_PLAN.md` D11; no column links them, the order does); the order stays PAID and this row subtracts, like `CategoryChange`. `runnerId` is unique, and a VOIDED row is overwritten by a fresh refund (the audit trail keeps the earlier one). `entryAmount` is the entry refunded, lowered only on Buy X get Y orders (D10), with `suggestedAmount` the split's figure then; `discountShare` and `combinedDiscountShare` (the group-deal part on a combined order) feed the promo *Given* figures; `addOnOrganizerAmount` and `addOnRunAsOneAmount` split the add-ons by seller; `amount` is their sum. `status` is `REFUND_DUE` / `REFUNDED` / `VOIDED`, `paidBy` `RUN_AS_ONE` / `ORGANIZER`. Approval: `approverName`, `approvedOn`, `approvalProof`. Paid: `paymentReference`, `paymentProof`, `refundedAt`, `refundedBy`. `promoHandBack` (JSON) is what went back to promotions, so a void re-spends exactly that. Proofs live in the private blob store under `refunds/`. A few hundred bytes a row, a handful per race.

**Kit claim** (`QR_KIT_CLAIM_PLAN.md`, migration `20261204120000_kit_claim`, additive):
- **`Registration.kitCode`** — what the runner's kit-claim QR holds: 12 random hex characters, unique, filled by a database default (`upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))`), so every path that creates an order gets one and the migration backfilled every existing order with its own. Random, not a signed token, because a staff phone has to recognise it offline (D2). Read and formatted through `kit-code.ts`.
- **`Runner.kitClaimedAt`, `kitClaimedBy`, `kitClaimId`** — the kit is out: when, the releasing staff member's name (a snapshot, like `remarksBy`), and the `KitClaim` that released it. An undo clears all three only while that claim is still the current one.
- **`KitClaim`** — one release or undo from a staff phone. `id` is made on the phone, so a re-sent sync stores it once. `action` `CLAIM` / `UNDO`; `outcome` `APPLIED` / `DUPLICATE` (the runner already had a different claim when it arrived; listed on Registrants for review) / `IGNORED`; `at` the phone's clock, `createdAt` arrival (which decides who was first); `deviceId`, `staffId`, `staffName`; `reviewedAt` / `reviewedBy` when a person cleared a duplicate. Foreign keys to `Event` and `Runner`, RESTRICT like the rest (event delete removes them first). About a hundred bytes a row, one per kit released. This table is the kit-claim trail; no `AuditLog` row is written per release.

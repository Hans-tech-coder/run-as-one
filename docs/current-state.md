<!-- Part of the Run As One project guide. This file is §10, the current state; the index is PROJECT_GUIDE.md at the repo root.
     Section references like "§5" point to the other parts listed in the guide's routing table. -->

## 10. Current state

**Production is current as of 2026-12-26.** `main` is at `62f140c`: everything below (except runners and items counted apart below, on `dev`) is live, including multi-category registration per runner with up to 3 quantity per category (`ef82ab8`..`4a3d45e`) and transaction-scoped runner-identity advisory locks (`62f140c`), the offline-capable QR kit claim desk (`5c70e95`, `9316486`), the pre-payout remittance breakdown sheet (`632bbf7`), couple categories with paired checkout, promo, refund, removal and staff-entry rules (`6cef1b6`..`00033c8`), printable remittance statements with frozen payout snapshots (`3831cf9`, `5a78f56`), shared-code and single-use voucher sale prices on `CATEGORY_PRICE` (`a634f85`, `5a78f56`), the Google Search Console SEO pass (`c28dc86`), 4-state feedback triage with an AI prompt (`0258030`), staff order encoding with paid-on-entry and club type-ahead (`4b59dec`, `b140f0e`, `addcec1`), the duplicate-runner guard and bank-transfer order cancellation (`c1b68b6`), the light/dark **Paper** dashboard and **Carbon** dark theme across Paper pages (`213a632`, `58f4a30`), recut official brand assets and dark Paper email chrome (`ace0aa1`), the Contact Us inquiry page (`16c14b1`), page transitions and the home statement section (`7a15d97`), centered legal pages with `LegalToc` (`879151b`), Title Case UI chrome and the compact race winners podium board (`c8552b4`..`e07781d`), the full **Paper** redesign across all public pages, checkout, legal/feedback/inquiry screens, overlays and admin sign-in flows (`6e62197`..`a1415b9`), per-host sitemaps, `robots.txt` sitemap links, OpenGraph link previews and `SportsEvent` JSON-LD (`2d11e4c`, `665e867`), the event page's **Race Details** block, Google Maps venue link and closing countdown (`c713c8d`), the step-up exemption for `paidTo`-only payment corrections (`9e9833c`), per-event payment channels and the **Collected by Channel** breakdown (`1ea27c7`), unique payment references (`a96bf61`), Bib + Medal categories with scheduled openings (`56f1f97`), and per-runner refunds (`288af02`). Every migration in `prisma/migrations` through `20261215090000_event_multi_category` (including `registration_source`, `remittance_statement`, `category_group_size`, `kit_claim`, and `event_multi_category`) is applied in production (`ep-still-pine-b3n210bs`). Pre-deploy QA and Strix diff scans (`run-as-one-scan_9761`, `run-as-one-scan_8da2`, `run-as-one-scan_705b`, `run-as-one-scan_5c9c`, `run-as-one-scan_0d0d`, `run-as-one-scan_067e`, `run-as-one-scan_9050`, `run-as-one-scan_9f3e`, and `run-as-one-scan_f593`, after `62f140c` closed `vuln-0001` from `run-as-one-scan_22bd`) all completed with zero open findings.

**Runners and items counted apart (on `dev`, not yet on production, 2026-12-28; no migration, Batches 1–2):** on a multi-category event the Overview said 30 awaiting verification in one panel (orders) and 45 in another (medals), and called one runner with three medals *3 runners*. Every screen that says *runners* now counts people and names the *items* beside them when there are more (`1f434ba`, Batch 1): the Overview (heading *30 orders*, queue *1 runner · 3 items*, Live Events, Total Registrants, Recent Registrations), the Events list, the Registrants tab label, the Unpaid Checkouts tab and its CSV, the Remarks and by-hand email modals, the staff form's subtotal, the payment link page, and the client's dashboard, race report tiles, trend and bell. Slots, categories and kits still count items. A person is counted **once per order**. Rule: `peopleCount` / `runnersLabel` / `itemsNote` (`lib/multi-category.ts`) and `heldPeopleByEvent` (`lib/pending-expiry.ts`); an ordinary event is unchanged. **Edit Registrant follows the person** there: what staff changed is written to every row that person holds on the order, except the shirt size (`api/admin/runners/[id]`); before, a corrected name stayed on one row and split them into two people. Rows edited apart before this are not repaired. **Batch 2 (on `dev`, 2026-12-28): one row per runner.** The Registrants table, its cards and the client's runner list fold a runner's items into one row (`registrants/person-rows.tsx`, `RunnerCells.tsx` `clientPeople`; rule `groupByPerson`): medals listed with *× 2* for two alike, the bare order reference, No. and *Needs Attention* counting runners, and the kit as *1 of 3 Released*. Order-wide actions (Validate, Remarks, Email, Cancel) are unchanged; Change Category, Category Payment, History, Refund, Delete, and Edit where items have shirt sizes ask *Which item?* first (`ItemPicker.tsx`). Delete Selected removes everything a ticked runner holds. Both CSVs stay one line per item, and a Category filter keeps that category's lines only. The same person on two orders is two rows. State stays one entry per item, so every modal and route is untouched.

**Quantity per category on a multi-category event (live on production, 2026-12-26, `4a3d45e`..`62f140c`):** a runner may take up to **3** of each category in one order (`MAX_PER_CATEGORY`, `lib/multi-category.ts`; owner's decision, replacing *no category twice in the same order* in MC2 below). Each piece is its own `Runner` row, so it takes a slot, is billed and is claimed on its own; the platform fee stays once per person (a per-medal fee was discussed and not decided). A category already held on another live order is still refused. No migration. Walked end to end on localhost (2026-12-24, bank transfer, `RM-D58A710E` cleaned up on `local-dev` after release): one order with 2 of a medal stored as two rows, two slots taken, fee charged once, payment validated with both emails sent, and the two kits released one at a time. **Pre-deploy QA fix (`62f140c`):** `lockRunnersInEvent` (`runner-match.ts`) takes sorted transaction-scoped `pg_advisory_xact_lock` locks per `(eventId, runnerKey)` before `findLiveMatches` in `assertRunnersNotRegistered`, Validate Payment (`registrations/[id]/status`, after `claimReference`), and `assertCategoryNotHeld` (before `claimSeat`), closing a `READ COMMITTED` TOCTOU race condition (`vuln-0001`, `run-as-one-scan_22bd`; re-verified clean in `run-as-one-scan_f593`).

**Multi-category registration (`MULTI_CATEGORY_PLAN.md` Batches 1–2, live on production, 2026-12-15, `ef82ab8`..`9316486`, extended `4a3d45e`..`62f140c`):** an event with `Event.multiCategory` on (*Several Categories Per Runner* in Registration & Fees on both New Event and Edit Event, `MultiCategoryField`, migration `20261215090000_event_multi_category`, applied in production) lets one person pick several categories in a single order (built for the Declutter Run's per-medal packages), stored as one `Runner` row per category with the same identity so slots, kit claim and reports keep keying off `Runner.categoryId`. Rules in §5 `lib/multi-category.ts` + `lib/runner-key.ts`: **MC1** an order repeating a person carries that one person only; **MC2** up to `MAX_PER_CATEGORY` (3, `4a3d45e`; originally 1) of one category in the same order (`participantMultiCategoryError` in `order-gates.ts`) and none of a category already held across live orders (`runner-match.ts` M6 `perCategory`, serialized under `lockRunnersInEvent` in `62f140c`, allowing a runner to return later for a different category on a new order; owner confirmed 2026-12-15), and `assertCategoryNotHeld` (`category-change-locks.ts`) blocks moving onto a category already held; **MC3** the platform fee is charged once per distinct person (`feePayerCount` in `checkout-pricing.ts` and `usePromoPricing.ts`); **MC4** no couple category on a multi-category event (`multiCategoryCoupleFault`). Both checkout wizards switch `CategoryPicker` to checkbox mode (`selectedIds`) with an inline `QuantityStepper` on ticked options (`4a3d45e`), keep one Runner 1 card synced across all picked rows (`useRunners`), hide Add Runner, and list each picked category in `OrderSummary`. **The plan was deleted on 2026-12-15; rules and decisions recorded (owner & organizer, 2026-12-15):** **R1** one runner, one transaction, many categories (`MC1`); **R2** no group multi-category — a group order of 2+ people stays one category per person (`MC1`), and couple categories are refused on a multi-category event; **R3** each category/medal is limited stock via `Category.slotLimit`; **R4** no multi-category discount, promos, refunds, or delivery needed in code (governed by existing event settings/policy); **R5** platform fee once per person on the order (`MC3`), while a returning runner placing a separate order later for a category they do not hold yet (`M6`) pays the platform fee again on that second order; **Q2** one person picking *n* categories appears as *n* rows in registrants and counts (grouping by person deferred, `ON_HOLD.md` §22). Verified with 15 unit/gate checks and localhost browser QA on both online and bank-transfer wizards (`qa-declutter-run` cleaned up on `local-dev` after release). **Pre-deploy QA fixes (`9316486`):** M6 applied in Validate Payment and Registrants / Unpaid Checkouts, not only checkout; the staff form's `/quote` sends runner identity on 2+ card multi-category orders (no more `409 priceChanged` loop) and checks MC1/MC2; the wizards ask the shirt size and offer add-ons across every picked category (`onePersonView`, `assignPicksToCategories`); couple categories refused with the setting (MC4, §5); `assertCategoryNotHeld` also runs when a change applies, counts open upgrades, and runs on every event.

**QR kit claim with offline mode (`QR_KIT_CLAIM_PLAN.md`, live on production, 2026-12-15, `5c70e95`..`9316486`):** each order gets a random `kitCode` (migration `20261204120000_kit_claim`, applied in production); paid pick-up orders show its QR in the payment-confirmed email (image from `SITE_URL`) and on the Track page; staff release kits at `/admin/events/[id]/kit-claim` from their phone, online or offline, with idempotent sync and duplicate review on Registrants; new permission `kit:claim`; new dependency `jsqr`. **The plan was deleted on 2026-12-15; decisions recorded (owner, 2026-12-04):** **D1** web app only (`getUserMedia` over HTTPS, `BarcodeDetector` with `jsqr` fallback for iOS Safari, plus USB/Bluetooth keyboard scanners); **D2** the QR holds a random 12-hex-char `Registration.kitCode` (`gen_random_uuid()` DB default, shown `XXXX-XXXX-XXXX`, dashes/case ignored), never a JWT so no server secret sits on staff phones; **D3** one QR per order with partial runner selection allowed; **D4** current claim state lives on `Runner` (`kitClaimedAt`, `kitClaimedBy` name snapshot, `kitClaimId`) while every release/undo writes a `KitClaim` row as the trail (no `AuditLog` row per claim); **D5** idempotent sync keyed by client-generated `KitClaim.id` UUIDs; **D6** duplicate offline claims let the first to reach the server win and store later claims as `DUPLICATE` for Registrants review (*Mark Checked*); **D7** undo names the claim ID it reverses and clears the runner only if that claim is still current; **D8** `kit:claim` goes to `OWNER`, `ADMIN`, `EVENT_MANAGER`, `VALIDATOR`, `ENCODER` (never `VIEWER` or client viewers); **D9** minimal IndexedDB phone roster (kit code, order ref, contact name, logistics, runner id/name/category/singlet size, minor-without-consent and refunded flags, claim state — no email, phone, address, or birthdate) with *Remove From This Phone*; **D10** roster includes non-deleted runners on non-deleted `PAID` orders, blocking refunded runners and warning (not blocking) on delivery orders, missing guardian consent, or already-claimed kits; **D11** wake-aware Neon sync (debounced after claim, on `online`, on page show, and every 2 min only while visible and online, pulling claimed runners only); **D12** `public/kit-claim-sw.js` scoped to `/admin/events/` (network-first for kit-claim navigations, cache-first for `/_next/static/*`, pass-through otherwise); **D13** QR shown in payment-confirmed emails and on Track for `PICKUP` orders only, served statelessly and cacheably from `GET /api/kit-qr/[code]`. Leftovers in `ON_HOLD.md` §21. Verified on localhost: roster download, code and name lookup, the empty sync, the 401 / 404 / 400 answers, the Track QR (decodes to its code), the 360px layout, the service worker caching the page, and on a local-dev copy of NEURUN 2027 (test rows removed after): release and undo through the desk (including undoing another phone's release), a re-sent sync stored once, a second phone's release stored as DUPLICATE, two phones releasing one kit at the same moment (one APPLIED, one DUPLICATE), a stale undo IGNORED, and *Mark Checked* on Registrants. **Not yet exercised:** the camera on a real phone over HTTPS, and reopening the page offline. **Pre-deploy QA fixes (`9316486`):** `jsqr` is a static import of `KitScanner` so the iPhone camera works offline on first use; the service worker refetches the desk page on every `cache` message and caches the `/_next/static/` files that page names; `/track` hides the kit QR once every runner shown was refunded; `applyKitActions` writes a `KitClaim` only for a runner of the same event; Log Out clears synced desk rosters from IndexedDB and, when no unsynced releases remain, the `rao-kit-claim-*` caches (`clearKitClaimOnLogout`); `logisticsMethod` read through `asLogisticsMethod` in kit claim, track and email.

**Couple categories, Batches 1–5 (`COUPLE_CATEGORY_PLAN.md`, live on production, 2026-12-04, `6cef1b6`..`00033c8`):** `Category.groupSize` (migration `20261202090000_category_group_size`, applied in production), the Solo / Couple control on both event forms, the checkout gate (a couple order is exactly two runners in that one category), whole-couple slot counting, and the couple promo rules. Batch 3 put the couple in both wizards (`useRunners.ts`), the runner-facing prices, the order summary, PayMongo and the emails, and `456f0cf` dropped leftover `"simulated"` receipt wording; a bank-transfer couple order went through it on `local-dev`, and a QRPh one on staging (`RM-C99E3F9B`, 2026-12-04, cleaned up after release). Batch 4: staff entry (`useStaffRunners.ts`) follows the two-runner rule at the couple price; refund (open, record, void), removal and category change act on both partners or are refused; a couple takes no pacer code; the registrants table, CSV and remittance statement name the couple. Batch 5 ran the plan's test table through the real route handlers in a private schema on `local-dev` (dropped after), races for the last 2 slots included, and `00033c8` hardened couple percentage-promo centavo rounding (`fixedShares` before halving), `runnersDiscounted = 2`, staff `coupleSwitchPrompt`, `PromoHighlights` couple seat wording, `groupSizeLocked` (`FREE_ENTRY` / `PACER` codes + `lockEventRow` in `updateEvent`), `claimSeat` `groupSize` re-check under lock, and odd-cap refusal on `CATEGORY_PRICE` couple promos. **The plan was deleted on 2026-12-04; decisions recorded (owner, 2026-12-02):** **D1** a couple category requires exactly 2 runners (no Add Runner or remove); **D2** one couple per transaction, never mixed with solo or a second couple; **D3** solo is unchanged and Buy X Get Y applies to solo only; **D4** staff enter and runners see one fixed couple price (`Category.price` stores half per runner, refusing odd-centavo couple prices); **D5** platform fee = `2 × Event.adminFee` shown as one amount; **D6** 2 slots per couple, with separate runner details, shirt sizes, waivers, bibs and kits; **D7** switching to Couple with 3+ runners asks first; **D8** promo codes work on a couple with FIXED deducted once from the couple price and split across partners (`fixedShares`), and never count toward Buy X Get Y; **D9** no gender restriction; **D10** delivery stays one fee per distinct address (`deliverySplit`, every checkout ships to one address since 2026-10-20); **D11** no one-sided refund, removal or category change, while editing a partner's details stays allowed; **D12** results stay individual; **Q1** capped promos count runners (2 uses per couple, refusing single-use vouchers or 1 use left); **Q2** v1 refuses any category change into or out of a couple category. **Checked on staging 2026-12-04:** the hosted PayMongo page, its webhook, cancel and return, the receipt email, Track. **Not checked:** paying with the tab closed, a browser refund with step-up, a new order placed after a cancel (not couple-specific).

**Remittance Statements (`REMITTANCE_STATEMENT_PLAN.md` Batches 0–4, live on production, 2026-12-02, `3831cf9`..`5a78f56`):** every `PAYOUT` recorded on `/admin/remittances/[eventId]` now freezes a printable **Remittance Statement** (`Remittance.statement Json?`, `v: 1`, migration `20261201093250_remittance_statement`, applied in production; plan deleted 2026-12-04) and opens at `/admin/remittances/[eventId]/statement/[remittanceId]` with A4 print CSS (`statement/StatementSheet.tsx` rendered through `PrintableStatement.tsx` + `statement-sheet.css` on `PrintableCopy`, dynamic `generateMetadata` PDF filename, mobile-responsive stacked ledger below `sm`), while `RecordRemittanceDialog.tsx` (split with `RemittanceProofField.tsx`) gained a *Use Full Balance* shortcut, a **Mark as Full / Final Settlement** `AdminSwitch` (auto-on at ₱0.00 remaining, toggleable off to keep an ongoing event's interim full-to-date payout marked *Partial Payout*), and live **Full Settlement** / **Partial Payout** / **Final Settlement** / **Advance Payout** preview, echoed on the table's Kind column and the statement's header pill + two-card summary strip. Built in §5 `remittance-statement.ts` + `remittance-statement-store.ts` by reusing `splitOrderMoney` + `paidMoneyRunner` + `FIRST_MOVE` so category rows ("as registered"), large-shirt upcharges (`n × fee`), order-level `BUY_X_GET_Y` discounts, organizer add-ons (with *Add-On Lines Not Itemised* only when legacy rows differ), delivery fees by zone (distinct household counts on `deliverySplit` orders) and adjustments (category changes net, delivery switches, runner refunds) reconcile to `settle().owed` to the centavo (`scripts/check-remittance-statement.ts`). **Decisions recorded (owner, 2026-12-01..02):** **D1** download/print only (no email, client race page untouched); **D2** cumulative sales to date less previous payouts net of returns = this payout → balance after, explicitly classified as **Full Settlement** (single lump sum, most races), **Partial Payout** (`balanceAfter > 0`), **Final Settlement** (`balanceAfter === 0` after prior payouts) or **Advance Payout** (`balanceAfter < 0`); **D3** counts per category/price with zero runner PII or single-use voucher strings (`PromoCode.batchLabel` collapses voucher batches; `PACER` and `FREE_ENTRY` fold into *Complimentary / Pacer*); **D4** frozen on `Remittance.statement` when recorded (serialized per event under an `Event` `FOR UPDATE` lock); **R1** `PAYOUT` only (`RETURN` rows carry no statement of their own, and all prior `RECORDED` payouts and returns are itemized by date/method/amount inside *Less Previous Payouts (Net of Returns)*); **R2** voided payouts stay viewable stamped **VOIDED** with date/reason and *Print Voided Copy* button, while internal staff names (`recordedByName` / `voidedByName`) appear on screen only and never on paper; **R3** payouts recorded before snapshots shipped offer *Generate Current Statement*, labeled *Generated on \<date\> from current figures — not frozen at the time of payout* and never stored; **R4** `assignPayoutNumbers` uses `max(recordedCount, maxRecordedNumber) + 1` so a voided typo before active payouts stays `Payout 1` without gaps while voiding an earlier sent payout after `Payout 2` advances to `Payout 3`, and `Statement Ref RAO-<shortId>` sits in the footer; **R5** organizer-facing fee copy clarifies runner-paid fees (*Collected from Runners (… Incl. Runner-Paid Fees)*, *Less Platform Fee (Runner-Paid · Run As One)*, *Less Online Payment Processing Fees (Runner-Paid)*, PayMongo unnamed). **Pre-remittance breakdown (live on production, 2026-12-15, `632bbf7`):** *Generate Breakdown* beside the balance badge on the race's settlement page opens `/admin/remittances/[eventId]/statement/current`, the same sheet on current figures with no payout (`readCurrentBreakdown`, never stored), for an organizer who asks for the numbers before the money.

**Shared-code and single-use voucher sale prices (`CATEGORY_PRICE`, live on production, 2026-12-02, `a634f85`..`5a78f56`):** organizers can now offer discounted category prices behind a shared promo code (`CODE`) or a batch of single-use vouchers (`VOUCHERS`) without slashing public event-page prices (`automatic: false`). `PromoCodesClient.tsx`, `promo-input.ts`, and `/api/admin/promos` (`POST` and `[id]` `PUT`) accept `CODE` and `VOUCHERS` claims on `CATEGORY_PRICE`, copy `PromoCategoryPrice` rows across voucher batches (`PromoCode.usageLimit = 1`, `PromoCategoryPrice.usageLimit = null`), cap `categoryPriceSavings` by `runnersLeft` so one voucher reprices one runner (`AppliedToNote` in `OrderSummary.tsx` names `Runner 1 (<Category>)`), keep mixed capped + uncapped category prices active until every category is capped and full (`isExhausted`), and return the single-use `PromoCode.usageCount` when that discounted runner is refunded (`promoHandBackFor`).

**SEO pass for Google Search Console (live on production, 2026-11-26, `c28dc86`):** `/track` (noindex) left the sitemap, which would have been a *Submitted URL marked 'noindex'* error; `/admin/register` (Our Services) is allowed in robots.txt and listed in the main sitemap; `/`, `/events`, `/results` have their own titles, descriptions and canonicals (`sitePageMetadata`), the full ranking has its own title, and `/contact`, `/privacy`, `/terms`, `/admin/register` canonicalise to the main site; the home page carries `Organization` + `WebSite` JSON-LD (`lib/site-structured-data.ts`). **Owner, after release:** submit `https://runasone.ph/sitemap.xml` in Search Console, Request Indexing for `/`, `/events`, `/results` and the live event pages, and replace any bare network homepage saved as a social link at /admin/settings with the real profile URL.

**Staff registration (`STAFF_REGISTRATION_PLAN.md`, live on production, 2026-11-25, `4b59dec`):** a validator can now enter a runner — or a group — who registered over Messenger or a call, from **Add Registration** on the registrants toolbar (`/admin/events/[id]/registrants/new`). Bank transfer / GCash only: staff attach the runner's screenshot, type its reference and pick the account; the order lands PENDING · BANK_TRANSFER and is validated like any other, with the *registration received* email to the runner. New verb `registration:create` (the `registration:validate` roles), audit action `registration.created`, and `Registration.source` / `createdById` / `createdByName` (migration `20261124090000_registration_source`, applied in production). Rows of a staff order carry *Encoded by {name}*. Pricing, promos, slots, pause/close and the duplicate guard are the website's: step 0 split both checkout routes onto `lib/order-gates.ts` (`checkoutGateRefusal`) and `lib/place-order.ts` (`placeOrder`, which now holds the duplicate-runner check for all three doors), behaviour unchanged. The live total is the server's own quote (`priceCheckout` quote mode). Out of scope, as agreed: QRPh links, cash or complimentary entries from staff, price or slot overrides, editing after creation. **The plan was deleted on 2026-11-25** (committed as `4b59dec`, `b140f0e`); code and docs cite it by step number, so its decisions are kept here. **Step 0:** the shared gates and the order writer were split out unchanged (`order-gates.ts`, `place-order.ts`). **Step 1:** the `source` / `createdById` / `createdByName` columns. **Step 2:** the `registration:create` verb and the `registration.created` audit action. **Step 3:** the staff route and its `/quote`. **Step 4:** the page at `registrants/new` and the *Encoded by* chip. **Step 5:** the docs. **Decisions:** bank transfer / GCash only (no QRPh, cash or complimentary from staff); the verb goes to the `registration:validate` roles; staff tick the runner's waiver consent and are named in the audit row; pricing, promos, slots, pause/close and the duplicate guard are the website's, with no overrides; staff refusals may name the other order (M4) or the reference's holder (R5); orders land PENDING unless a validator ticks *I checked the money landed* (owner, 2026-11-25). Leftovers are in `ON_HOLD.md` §20. **Verified 2026-11-25 on `local-dev`:** the old and new checkout routes answered 21 identical posts the same and wrote matching rows; the plan's seven cases passed (viewer refused 403 and sees no button; validator saves one runner PENDING · BANK_TRANSFER tagged *Encoded by*, with audit row and received email; validated to PAID with the receipt; a group of three with a 10% code totals the same as the website; a reused reference and an already-registered runner are refused naming the other order; a paused race refuses with the pause note).

**Order review fixes (live on production, 2026-11-25, `addcec1`):** five findings from a review of `c1b68b6`…`b140f0e`. (1) Validating a bank transfer (or reopening one as PENDING) takes the event row lock alone (`lockEventRow`), not the sign-up gate, so a paused, closed or past-closing race no longer refuses the slips of orders already in it with a false "gave its slot back" 409. (2) Every door refuses a runner with a missing, non-text or blank first or last name (`participantNameError` in `order-gates.ts`, 400) instead of a 500 or a nameless row; `runner-match.ts` no longer assumes strings. (3) The receipt drops the contact, kit and full runner details only when the received email actually went out (`receivedEmailSentAt`), so a paid-on-entry order's one email carries them. (4) *Add Registration* stops with the website's own reason when the race is unpublished, results only, held, closed, paused, not yet open or full, and offers only open options (Bib + Medal not yet open hidden, sold-out left out and named, slots left in the hint, the sole open option preselected). (5) The staff form treats the total as updating until a quote for the current inputs is back (`quotedKey`), re-quotes after a *Prices have changed* refusal, and no longer stays stuck on "updating" when a runner is added mid-quote.

**Staff registration: paid on entry, fewer fields to retype (live on production, 2026-11-25, `b140f0e`, the owner's call):** a validator encoding an order can tick *I checked the money landed in {account}* — the order is then saved PAID with them as the validator (the same `registration.status.changed` trail line as validating) and the runner gets the receipt; left off (the default, for a screenshot alone) it waits in Needs Validation as before. Runner 2 onwards share Runner 1's email and emergency contact by default (*Same as Runner 1*). *Running Community* on the form and in the registrants' Edit Registrant modal is a type-ahead of the approved clubs with write-ins (`admin/AdminCommunityField`), as on the website; a club changed through Edit Registrant now goes to the Communities review queue when it is new. Phone and Contact Phone on both use the website's `PhoneField` (country code, digits only, length per country), and the email and phones are checked as staff leave them; Edit Registrant also refuses Save on an invalid email or phone. Every other field stays required, because each one feeds the duplicate guard, results, kits, race-day safety or the guardian rule. `outstandingEmail` now treats the receipt as superseding the received email.

**Registrants toolbar, one line (live on production, 2026-11-25, `4b59dec`, the owner's call):** the *Needs Validation* and *Unsent Email* chips became one **Needs Attention** dropdown that shows the total waiting even closed (red while an email is unsent, else amber) and lists each queue with its count; Export to CSV moved into a **More** chip; **Add Registration** moved from the page header onto the toolbar as its one filled button. A desktop toolbar is now Search · Filters · Needs Attention · View … More · Add Registration on one line, and a phone's is four short rows. Future queues and occasional actions are rows in those two menus, not new chips (`docs/conventions.md`).

**Duplicate orders (`DUPLICATE_ORDERS_PLAN.md`, live on production, 2026-11-25, `c1b68b6`):** the app now asks whether a runner is already in. Same runner = same event + first/last name + birthdate (no email); a live order = PAID or a pending bank transfer (§5 `runner-match.ts`). Both checkout routes refuse a runner already on a live order with a 409 naming only the runner; an abandoned QRPh order does not block. Staff see a **Possible Duplicate · RM-…** chip on the registrants row, and validating such an order to PAID asks *Validate Anyway?* first and writes the confirmation into the trail. The Unpaid checkouts tab hides orders whose every runner is covered elsewhere behind **Show Covered (n)** and leaves them out of its count; partly covered ones carry a note. No migration. The plan was gitignored and was deleted on 2026-11-24, so its decisions are kept here; code and docs cite it by name. **Why:** RM-EAF0FBCA (6 runners, QRPh, PAID 2026-11-20 10:10) was registered again at 10:13 as RM-EDA59C53 (bank transfer, the QRPh receipt as proof); `claimReference` could not catch it because a PayMongo order stores no reference. And 22 of 41 unpaid checkouts in production had every runner already paid elsewhere. **Decisions (owner):** match on name + birthdate, never email; block at checkout and warn staff, never auto-cancel (an open QR can still be paid); hide covered unpaid orders behind a toggle without touching their status, so they come back if the covering transfer is rejected; partial cover stays listed with a note; per-runner matching, so individual ↔ group overlaps count. **Out of scope:** storing PayMongo's reference number.

**Cancel Order… for bank transfers** (live on production, 2026-11-25, `c1b68b6`): a PENDING bank transfer's row menu now has *Cancel Order…*, with a required written note, shown under the order's status afterwards; the status route refuses any cancel without a reason. **Open:** RM-EDA59C53 (production) needs staff to cancel it this way as *Duplicate Order*; the events table's and overview's "+N unpaid" still count covered orders.

**Dashboard on Paper, light and dark (live on production, 2026-11-25, `58f4a30`):** `/admin/**` moved off its zinc/glass look onto Paper in both themes (brand-guide §8 item 4). `admin/admin-paper.css` points every `--dash-*`, ink-ramp, text, status, accent, tone and logo name at `paper-tokens.css` (new pairs `--paper-track`, `--paper-violet`), on the frame and on `<html>` for portals; Archivo throughout. **One theme switch for the whole app:** the account menu's Dark Mode row now writes `rao-color-theme` like the public navbar's sun/moon; the `dash_theme` cookie and `admin/dashboard-theme.ts` are deleted, so the dashboard follows the system until someone picks (it used to default to dark). The sign-in screens follow the switch too (Google's dark button on Carbon). Brand sweep: `.btn-light` is the solid Action Orange, fields have the Field Edge and a blue focus ring, no `backdrop-filter`, no CSS uppercase, Tailwind `red/green/orange/amber-*` tints and buttons on `--status-*`, floating layers keep one soft shadow. Print copies stay light. **Open:** the old `dash_theme` cookie is simply ignored (a person who had chosen light in the dashboard now starts on their system setting); the e-certificate's default orange (`CertificateSettingsPanel` `#ff6b00`) is still the legacy palette. Details in §9 (*Light/dark Paper*).

**Brand assets and email re-cut to the official brand (live on production, 2026-11-25, `ace0aa1`):** the tab icon (`public/icon.svg`, `favicon.ico`, `apple-icon.png`) is now the contained Race Navy `favicon-badge`, so `ThemedFavicon` (the light/dark tab-icon swap) and `brand-mark.ts`'s `markSvgMarkup` / `MARK_INKS_*` were deleted; the Open Graph card is a Carbon panel with the `poster-stacked-dark` lockup (no tagline, glow or gradient); the email logo is `horizontal-dark` (`LOGO_VERSION` 4) and every email's chrome moved to dark Paper — Action Orange button, Blaze eyebrows, 4px Title Case status chip, 8px card, no orange→blue bar. All rasters come from `brand/logos/` via `node scripts/gen-brand-assets.mjs`. **Open:** Facebook may need a re-scrape in its Sharing Debugger for existing link previews; the e-certificate still uses the legacy `#FF6B00` / `#007AFF` palette. Details in §9 (*The brand rasters outside the component*).

**Contact Us page (live on production, 2026-11-25, `16c14b1`):** `/contact`, a Paper inquiry form (name, email, optional mobile, topic, optional race, message) whose message is **emailed to the site's contact address** (info@runasone.ph) by `api/contact`, Reply-To the sender, no auto-reply, **no table** (the email is the record). Throttled (`CONTACT_RULE`), a honeypot, the same checks on both sides (`lib/contact-inquiry.ts`), the subject's name on one line, every value escaped; a failed send keeps what was typed and offers the mailto. Works on client subdomains (their own races in the list; mail still to info@runasone.ph, with the host named in the email). The footer's and the 404's *Contact Us* now link here instead of opening `mailto:`; the client site footer's *Payment Concerns* mailto is unchanged. In the main sitemap. **Open:** a reply time in the lead, once the owner sets one; no real test send has been made yet (the sent and failure states were checked with the send stubbed in the browser). Details in `docs/routes.md` (`/contact`, `api/contact`) and §5 (`contact-inquiry.ts`, `contact-races.ts`, `email-contact.ts`).

**Header nav "Track Registration" & app-wide Title Case UI chrome (live on production, 2026-11-25, `e42f4cd`..`e07781d`):** the public Navbar's third link changed from *Track* to **Track Registration** (with `white-space: nowrap` and `shrink-0` so narrow `md` bars never wrap), and UI chrome across the entire app — public pages, checkout wizards, `/track`, `/pay/**`, auth/inquiry screens, `/admin/**` and email card rows — was unified on standard **Title Case** for navigation, headings, eyebrows/subheadings, modal titles, buttons, standalone action links, `BusyLabel` gerunds, form labels/legends, table headers, filter headings/options, metric titles and status badges, while keeping descriptive prose, hints, placeholders and validation messages in Sentence case (§8 rule 13, §9). `FullResultsClient.tsx` (491 lines) was split along its card-view seam (`FullResultsCards.tsx`) so it drops off the split-candidates list.

**Public redesign, "Paper" (live on production, 2026-11-22, `6e62197`..`a1415b9`):** the last item of the public-site audit. The runner-facing pages — home, `/events`, `/events/[slug]`, `/results`, `/results/[slug]`, `/full`, `/[bib]`, `/track` — and the navbar and footer moved from the dark glass look to Paper: warm off-white, navy ink, one solid orange action, Archivo, mixed case, posters whole and never written over, no entrance but the hero's (§9 "The public site is Paper"). Scoped by `lib/site-look.ts` + `src/app/site.css`; legal, feedback and the 404 followed later the same day (below). Two files were split on the way (`EventSidebar.tsx` out of `EventDetails.tsx`, `FullResultsMenus.tsx` out of `FullResultsClient.tsx`); `EventHeroBanner`, `HeroArcBackground` (with `.hero-arc`) and `ResultsClientOrchestrator` were removed. Open: the taste skill's dealt page moment (photo chapters) needs real race photographs from the owner; a client logo drawn white on transparent would vanish on the paper navbar.

**Checkout on Paper (live on production, 2026-11-22, `c99439f`):** the register wizard and the three `/pay` pages joined the Paper look, so the flow no longer goes light → dark at *Register now*. Styling only — no pricing, validation, promo, slot, payment or email code changed, and the pages still read live. `isPaperPath()` now covers `/events/[slug]/register` and `/pay/**`; `isCheckoutPath()` marks them `.site-checkout`, and the new `src/app/checkout-paper.css` repoints the wizard's Tailwind palette (`white`, `black`, red, green, amber, the brand pair) at Paper's tokens inside that mark rather than rewriting the two 1,870-line wizards class by class (§9 "The checkout is Paper too"). The `/pay` pages and the register gate panel were moved onto tokens outright. Also: `AlertModal` gained an `.alert-modal` hook class; a new `--site-field-line` token (#8f887d) gives every Paper field a 3:1 edge; the step rail, popovers, modals and portals (poster lightbox, birthdate sheet, `RunnerOverlay`, alerts) are Paper on checkout pages; the load stagger and step fade are off. Walked on localhost up to, not including, submit: in-person solo and group, guardian step, pickup and delivery, QR Ph and bank-transfer proof, bank details modal, field errors, at 1440 and 390, main site and `crc.localhost`; `/pay` payable, expired, broken-link, change and switch notices. **Not seen live** (no data for them on local-dev, none created): a virtual race, the bank-transfer-only wizard (`BankTransferWizardClient`, its one event has closed), the promo field, price-lock and group-limit notices (their markup checked in a throwaway DOM preview), an awaiting category change or delivery switch, the paused/scheduled/full gate, and the post-submit confirmation. Open: the two wizards still carry dark-look utilities under the bridge; converting them to `--site-*` tokens belongs with splitting them.

**The last public pages on Paper (live on production, 2026-11-22, `e7a6cb9`):** `/privacy`, `/terms`, `/feedback`, `/coming-soon`, the 404 and the Our Services inquiry (`/admin/register`) moved off the dark glass look, so **no public page is dark any more**. `isPaperPath()` now takes every non-`/admin` path (a 404 is Paper at any address — main site, client subdomain, under the wizard path) plus `/admin/register`, which now renders the public `SiteFrame` and wears the checkout bridge (`wearsPaletteBridge`). New: `LegalPage` rewritten for reading; `.site-notice`, `.site-form-card`, `.site-choice`, `.site-drop`, `.legal-*` in site.css; `register/inquiry-paper.css`; FieldError's `.field-error` hook; `admin/loading.tsx` shows the runner on paper for the inquiry. `FeedbackForm.tsx` (a split candidate) split into `useFeedbackForm.ts` and `KindPicker.tsx`. No wording changed on the legal pages; button labels went to mixed case, the inquiry's *Submit Application* became *Submit inquiry* and its sign-in line *Already working with us? Sign in*. Sign-in, invitation, reset-password and the dashboard are untouched. Checked on localhost (owner's :3000) at 1440 and 390, main site and `crc.localhost`, every feedback and inquiry state with submits stubbed in the page (nothing posted). Open: the inquiry's services cards still show no red edge when that question is missing (as before).

**Sign-in pages on Paper (live on production, 2026-11-22, `5303c8d`):** `/admin/login`, `/admin/invite/[token]`, `/admin/forgot-password`, `/admin/reset-password/[token]`, `/admin/two-factor` and their loading skeleton left the dark glass look — the last user-facing screens outside the dashboard that wore it. Styling only: no auth, session, password, invite, Google or two-step logic changed. `AdminShell` wraps every bare path but the inquiry in the new `admin/AuthPaperFrame.tsx` (`.site-paper.auth-paper`, `data-theme="light"`, Archivo); the new `admin/auth-paper.css` restyles Auth.css's `auth-*`, `.form-*`, `.password-toggle` and `.google-sign-in` inside that scope only, so the dashboard and the inquiry are untouched (Auth.css itself unchanged but for a header note). Google's button uses its light theme. The Archivo `next/font` call moved to `src/app/archivo-font.ts`, shared by `SiteFrame` and the new frame. Inline dark utilities on these pages (keep-me-signed-in box, invite event rows, bolded emails) moved to `--site-*` tokens; button labels went to mixed case (*Sign in*, *Send reset link*, *Set new password*, *Request a new link*, *Accept and sign in*); the login error got `role="alert"`. Owner follow-up the same day: *Back to Run As One* moved from above the card to its foot (login, forgot password, two-step), and the message boxes lost their thick left rule — one even 1px edge. Checked on localhost at 1440 and 390 with every request stubbed in the page (nothing signed in, no email, no writes): empty, wrong password, throttled, submitting, reset done, show/hide, keep box, Google; forgot empty error and "Check your email"; expired reset and invite links (fake tokens); the live invite (client, staff with events, existing account), reset and two-step forms with their errors, the recovery-code path and its "codes left" screen, and the loader — the last group through a throwaway preview route, since deleted. The dashboard was compared by code (no session on local). **Now no user-facing screen outside the dashboard is dark.** Still dark: the transactional emails (out of scope).

**Overlays on Paper (live on production, 2026-11-22, `72148e1`):** the overlays the Paper batches missed. The **e-certificate dialog** (runner page and the leaderboard's Actions) is a light `.site-modal` card with a solid *Download PDF* and a quiet *Share result* — logic and PDF untouched; the shared **alert modal and toasts**, the **photo viewer** (poster, highlights, size chart) and anything else portalled to `<body>` get Paper's tokens through `.site-portal` / their hooks (§9 "Portals on Paper"); the leaderboard's **filter, Actions and rows-per-page menus** lost their `#1a1a20` panels (pager split into `FullResultsPager.tsx`); the **highlights tiles'** black glass pills became solid; *Race photos* and the route loader's caption went mixed case and the loader lost its glow. Checked and already Paper: the mobile nav sheet, the results list, the track cards (only the order reference's wide tracking was eased). **The certificate artwork stays as it is (owner, 2026-11-22):** shown the current dark gradient default beside a "Paper" and an "event colour band" draft, rendered from a real local-dev result, the owner kept the current design. The PDF a runner downloads is deliberately not Paper; only the dialog around it is. Uploaded templates are untouched by any of it.

**Event page decision details (live on production, 2026-11-22, `c713c8d`):** `/events/[slug]` now answers what runners messaged organizers about — a **Race Details** block (closing date, race start, venue with a Google Maps search link, kit pickup place and schedule, delivery fees, organizer, size chart), and a browser-side **countdown beside Register Now** when sign-ups close within three days (`closesSoon`). Category and pickup/delivery switches are deliberately not advertised (staff-only special cases, owner 2026-11-21). Existing columns only, no migration; the sidebar's old pickup/delivery lines moved into Race Details. The `<head>` description and JSON-LD follow (`validThrough`, `hasMap`, start time, closing date). New module `venue-map.ts`; `EventDetails.tsx` split (`EventSections.tsx`, `RaceDetails.tsx`). Route map, per-distance cut-off and FAQ were not built: `ON_HOLD.md` §19 has the proposal (§6 `/events/[slug]`).

**Payment channels per event (`PAYMENT_CHANNELS_PLAN.md`, Batches 0–5), live on production (2026-11-19, `1ea27c7`):** every bank transfer now records which account it was paid into (`paidTo` on `Registration`, `CategoryChange`, `LogisticsChange`; migration `20261119074553_payment_paid_to`, applied in production). The runner picks it at checkout and on the upgrade and switch links; staff confirm or change it on Validate Payment, ask it on *Record payment* and *Already paid*, correct it in *Correct Payment*, and set it on old orders through *Correct Payment* too. `/admin/remittances/[eventId]` shows, above *How the Balance Is Worked Out*, **Collected by Channel**: what came in per account name, PayMongo (gross, fees, net) and *Untagged*, then refunds as their own line, landing on the ledger's *Collected from runners*; bank transfers awaiting validation are listed apart and counted nowhere. Its *Untagged* note links to the registrants with the new **Paid to** filter on *Untagged* (`?paidTo=untagged`), and the registrants export has a **Paid To** column. Rules in §5 `payment-channel.ts` and `settlement-channels.ts`; checked by `scripts/check-payment-channel.ts` and `scripts/check-payment-channels.ts`.

The plan was gitignored and was deleted on 2026-11-19, so its decisions are kept here; code and docs cite them by number. **D1:** the account is a **name snapshot**, `paidTo String?`, not a FK — `BankAccount` rows are per event, but "GCash" on two events is one wallet; grouped by the normalized name (trim, collapse spaces, case-insensitive), and a new value is only ever one of the event's own account names. **D2:** the runner picks, staff confirm — required at checkout when the event has more than one account, set automatically when it has one; the validator can change it from the proof. **D3:** old rows stay null (no rewriting, as `payment-reference.ts` R6) and read *Untagged*; staff tag them by hand, one at a time, through *Correct Payment* (same reason as any correction; a *Paid to*-only correction needs no step-up even on a PAID order, owner 2026-11-21, `correctionNeedsStepUp` in §5 `payment-correction-rules.ts`; the owner dropped a separate *Tag Account* row-menu item on 2026-11-19 to keep the menu short). **D4:** the channel is decided by `paymentMethod`, never by the word "GCash": `BANK_TRANSFER` → its `paidTo`, or *Untagged*; `COMPLIMENTARY` → no channel (₱0, never listed); anything else → **PayMongo**, PayMongo's own `GCASH` included. **D5:** refunds are a line of their own, never taken off an account (owner, 2026-11-19). **D6:** bank transfers with proof nobody has validated (order PENDING; upgrade or switch AWAITING_PAYMENT with a reference) show as *Awaiting validation*, by channel, outside every total (owner, 2026-11-19) — only PAID counts, as in `settlement.ts`. **D7:** the breakdown ties to settlement: Σ channel gross − refunds = settlement *collected*. The plan's formula left out downgrade refunds; the refund line includes them (runner refunds + changes refunded + changes to refund), so the tie holds on every race. Not in v1, on hold: ON_HOLD.md §18.

**One payment reference, one payment (`PAYMENT_REFERENCE_UNIQUE_PLAN.md`), live on production (2026-11-18, `a96bf61`):** a GCash or bank Transaction No. already on a live order, upgrade or switch anywhere in the app is refused, for runners and staff alike (§5 `payment-reference.ts`). Migration `20261118090000_payment_reference_unique` adds `transactionRef` to the three tables, backfills it, and puts partial unique indexes on `Registration` and `CategoryChange` (applied in production). The manual checkout route was split first (`manual-checkout-form.ts`) and now reads the reference through `readTransactionNumber`.

Why: on 2026-11-05 one ₱934 bank transfer (ref `8046902259946`, one receipt screenshotted twice) was submitted for two NEURUN 2027 orders, RM-FDCC85E7 (Joan Alvarez, PAID) and RM-8E151ABA (Roldan Alvarez). Nothing compared references.

The plan is gitignored and is deleted once landed, so its decisions are kept here. **R1:** one reference, one payment, app-wide: every event, all three kinds. **R2:** compared normalized (uppercase, letters and digits only); the runner's spelling stays in `transactionNumber`. **R3:** an order that is PENDING, PAID or REFUNDED, and an upgrade or switch that is AWAITING_PAYMENT, APPLIED, REFUND_DUE or REFUNDED, holds its reference; EXPIRED and CANCELLED let go, so a runner whose order expired can register again with the same transfer; a refunded one stays taken. **R4:** no override (one transfer for several runners is a group order); if one is ever wanted it is an ADMIN-only permission with a required remark and an Activity row, as its own change. **R5:** the runner is never told whose record holds it; staff see the holder's reference as a link and nothing more. **R6:** old rows are not rewritten; the two APPLIED delivery switches that share `6046287195001` (RM-FF1E56E5-L1, RM-B95DADDC-L1, owner's call 2026-11-07) stay, which is why `LogisticsChange` has no unique index.

**RM-8E151ABA (owner, 2026-11-18): left EXPIRED.** It expired on production on 2026-11-12 with Joan's reference, its proof never corrected (the registrant does not reply), so it no longer holds the reference and does not block the migration. It is not cancelled or edited: EXPIRED already gave back its slot, add-on stock, promo and reference, it is counted as paid nowhere, and its row stays open on the Unpaid checkouts tab for follow-up, where CANCELLED would close it and add a trail line for nothing. Reopening it is now refused by `claimReference` in the status route, naming RM-FDCC85E7. Staff may add a remark about the duplicate. If Roldan comes back he registers again with his own transfer. On `local-dev`, whose copy predates the expiry, it was set EXPIRED to match production so the migration could apply.

**Run this read-only scan on the target branch before the migration** (it fails if two live orders or upgrades share a reference). On production, 2026-11-18, it returned exactly the R6 pair and RM-FDCC85E7 PAID + RM-8E151ABA EXPIRED:

```sql
WITH refs AS (
  SELECT 'ORDER' kind, "orderRef" ref, status, upper(regexp_replace("transactionNumber",'[^A-Za-z0-9]','','g')) norm
  FROM "Registration" WHERE coalesce(btrim("transactionNumber"),'') <> ''
  UNION ALL SELECT 'UPGRADE', "changeRef", status, upper(regexp_replace("transactionNumber",'[^A-Za-z0-9]','','g'))
  FROM "CategoryChange" WHERE coalesce(btrim("transactionNumber"),'') <> ''
  UNION ALL SELECT 'SWITCH', "changeRef", status, upper(regexp_replace("transactionNumber",'[^A-Za-z0-9]','','g'))
  FROM "LogisticsChange" WHERE coalesce(btrim("transactionNumber"),'') <> ''
)
SELECT * FROM refs WHERE norm IN (SELECT norm FROM refs GROUP BY norm HAVING count(*) > 1)
ORDER BY norm;
```

Verified on `local-dev` 2026-11-18 by a script whose every write rolled back, against the real module: spaces-and-dashes spelling refused against the PAID order; an order's own reference passes (`except`); a switch's reference refused for an order (R1); reopening RM-8E151ABA refused; the same reference accepted once the holder is EXPIRED or CANCELLED; a second simultaneous claim of one reference waits on the first's lock, a different reference does not; the unique index answers P2002, which `isReferenceIndexViolation` recognises. Then checked on localhost against `local-dev`, 2026-11-18, on a throwaway event since removed (proof blobs deleted, every email to the owner only): the manual checkout refused a held reference in another spelling and on another event, refused a blank one, accepted it again after the holder was EXPIRED and after CANCELLED, and of two simultaneous submits with one reference saved exactly one; the bank-transfer wizard showed the sentence under the Transaction No. field. Signed in as the owner: *Validate Payment* on an expired order whose reference was taken, a payment correction to a held reference, and an upgrade opened as already paid with a held reference were each refused with "Reference … is already on RM-…", the holder a link to its registrants row.

**Per-runner refund (`REFUND_PLAN.md`), live on production (2026-11-10):** an owner or admin refunds one runner of a solo or group PAID order from the row menu; the order stays PAID and a `RunnerRefund` row subtracts (migration `20261108120000_runner_refund`).

The plan is gitignored and is deleted once landed, so its decisions are kept here. **D1:** per runner; a solo order is an order of one. **D2:** entry as paid plus own add-ons; platform, transaction and delivery fees are not returned. **D3 / D8:** organizer approval required, attached by staff (name, date, proof); clients stay view only. **D4:** owner and admin only. **D5:** a promo goes back only while unpaused and inside its dates. **D6:** paid by hand, with an automatic email once recorded. **D7:** not yet remitted, Run As One pays; already remitted, the organizer pays and it comes off `remitted`. **D9:** delivery fee never returned; a runner with an awaiting category change or delivery switch, or a category change that moved price, is refused in v1. **D10:** Buy X get Y stays refundable, amount editable downward only, reason required; a free seat refunds only its add-ons.

**Delete on a PAID order still keeps its money in revenue**; the delete dialog now points staff to Refund Runner.

**Bib + Medal (`BIB_MEDAL_PLAN.md`), live on production (2026-11-10):** a per-category switch on race events offers a cheaper, shirtless option as a second `Category` row linked by `bibMedalOfId`; `Category.closed` stops selling one option and keeps its runners. Batch 1 (columns, gate, ordering), Batch 2 (the admin switch, its validation and the save), Batch 3 (results and pacers offer parents only, and the routes refuse a child id), Batch 4 (walkthrough of both wizards, no defects) and Batch 5 (docs and QA). Migration `20261108090000_category_bib_medal_closed` is applied in production.

**Bib + Medal schedule (2026-11-10, owner's revision of D1, `56f1f97`), live on production:** the option takes a *Goes On Sale* date (`Category.opensAt`, migration `20261110090000_category_opens_at`, applied in production), and **Full now stops selling by itself the moment Bib + Medal is on sale**, scheduled or not, so the two are never sold together. Before the date runners are not shown the option. One rule, `closedNow` / `CLOSED_NOW_SQL` in `lib/bib-medal.ts`, read by the slot counts, the listings' FULL badge, checkout's locked read and category change. Checked with a script against local-dev in rolled-back transactions (future, passed and no schedule, capped and uncapped, both options) and by `tsc`; **the admin form's new field was not viewed in a browser** (no staff sign-in in the session).

The plan is gitignored and is deleted once landed, so its decisions are kept here. **D1:** the runner gets two choices (10K Full, 10K Bib + Medal), and Full can be closed once shirts run out, leaving Bib + Medal. **D2:** Bib + Medal has its own slot limit, blank meaning none; no shared pool. **D3:** sale prices do not carry over from Full: staff choose the child in the promo form, and a percent promo open to all categories still covers it. **D4:** same per-runner `Event.adminFee` as Full; settlement is unchanged. **D5:** staff may move a runner into a closed option through Category Change: `closed` stops new sign-ups only, the slot limit still applies to the move, and the flow deliberately does not read `closed`.

**Full to Bib + Medal cannot be done by staff yet.** A child's price is always below its parent's, so that move is always a downgrade, and `DOWNGRADES_ON_HOLD` (owner, 2026-10-18; `ON_HOLD.md`) refuses every downgrade. The quote is correct; only the apply is held.

**Removing a promo's only category no longer makes the promo event-wide.** Found in Bib + Medal QA: `PromoCategory` cascades, and no scope rows means every category. Switching off a child with a promo scope now closes and keeps it, and an event save that would remove all of a promo's scope is refused with a sentence naming the code. That refusal covers ordinary categories too, since they had the same widening.

QA on `local-dev`, 2026-11-08, through the real routes on a throwaway event since removed, every email to the owner only: QR Ph order of Full + child + Full reached a PayMongo test session with the right lines (₱2,923.86), child's shirt size stored blank; bank transfer on a child PENDING then validated PAID, slip stored; a percent promo scoped to the child took ₱70 off the child and refused a Full-only order by name; a slot limit filled by a pending order showed FULL and refused the next order (409), as did `closed`; a results upload to the parent ranked, and one naming the child got a 400; D5's upgrade into a closed child was accepted. **Not exercised:** the PayMongo webhook settling the online order (no `PAYMONGO_WEBHOOK_SECRET` locally; that order was set PAID by hand to test the change flow) and the downgrade's apply, per the hold above.

**Previous production release (2026-10-23, `918c567`).** Included the Past Events tab and its entry points, photo albums and the timing override, the CSV exports named after the event with Payment Remarks, and no results-only virtual run or certificate on a virtual run (`ca78e7d`), with migrations through `20261023031425_past_event_photo_albums`. Which Neon branch each environment uses: runasone.ph runs on `production` (`ep-still-pine-…`); localhost and git `dev`'s Vercel Preview run on `local-dev` (`ep-shiny-sunset-…`). Pre-deploy QA passed on 2026-10-23 on `local-dev` (Strix `run-as-one-scan_91bb`, 0 findings). Left for later, none blocking: `/events` reads every past race on each request though it shows 12 at a time; the main event save still passes `certificateTemplate` and `certificateCoordinates` through without the certificate route's checks (Strix's note, older than this release); over-limit album errors point at row 6; `RacePhotoLinks` uses a fixed heading id.

**Scheduled close and Manage Sign-Ups (2026-11-08, live on production).**
A race can now close sign-ups on its own at a set date and time: new column
`Event.registrationClosesAt` (migration `20261108063403_registration_closes_at`,
applied in production). A passed closing date reads
CLOSED at request time everywhere `isClosed` is asked — the event page, the
register page, listing cards, both checkout routes and the `FOR SHARE` lock
(`lockEventRow` now selects the column) — with a runner sentence naming the
date. The time rules moved to the new client-safe `lib/registration-window.ts`
(re-exported from `registration-gate.ts`). The owner's decisions: **Q1** the
edit form gets a Close switch beside Pause, confirmed before Save; **Q2** a
closing date must fall after the opening and on or before race day
(`virtualEndDate` for a virtual run); **Q3** a Reopen past a passed closing
date must carry a new date or clear it. On the events table, **Schedule, Pause
and Close Sign-Ups became one item, Manage Sign-Ups** (`ManageSignUpsModal`,
`useManageSignUps`; `RegistrationScheduleModal` deleted); both forms'
Publishing & Sign-ups panel gained *When does registration close?*; *Closes …*
shows under the badge on the events table, the client's cards and the race
report. No automated tests cover it; checked by typecheck, lint, build and a
localhost walkthrough.

**Step-up confirmation (2026-11-07, on `dev` as `eb727cf`; `PAYMENT_CORRECTION_PLAN.md`
Batch 0).** A reusable "Confirm it's you" check before a dangerous action:
`lib/step-up.ts`, `GET/POST /api/admin/step-up`, `GET /api/auth/google/step-up`
(Confirm with Google, back through the existing callback), and
`admin/StepUpDialog.tsx`. Two-step on → the code only; otherwise the password,
plus Google for a linked staff account; the owner by password. Success is a
5-minute, one-use token bound to account, action and target, spent by
`consumeStepUp` (new column `stepUpUsedAt`, migration
`20261107060151_step_up_used_at`, applied to local-dev only). Audited as
`auth.step_up_confirmed` / `auth.step_up_failed` (Sign-ins shelf). Its only
caller so far is the payment correction route (C2a: PAID orders, and only when the Transaction No., proof or method changes); the
password and two-step code paths were walked in Batch 3. Not yet exercised: the Google popup end to end (needs a
Google-linked staff account on localhost).

**Payment correction, server side (2026-11-07, on `dev` as `5d7fae4`;
`PAYMENT_CORRECTION_PLAN.md` Batch 1).** `lib/payment-correction.ts` and
`POST /api/admin/registrations/[id]/payment` correct a manual order's
Transaction No., proof or method on PENDING / PAID orders, with a required
reason, one `registration.payment.corrected` trail row holding `[old, new]`
(old proof pathname kept), and never a status move. New permission
`registration:correct-payment` (OWNER, ADMIN, EVENT_MANAGER, VALIDATOR). PAID
orders spend a step-up token (first caller of `consumeStepUp`); optional
receipt resend on PAID. The method can only be `BANK_TRANSFER` — the only
method the manual checkout writes. **The screen (Batch 2, `3169788`)**: the
*Correct Payment* row action and `PaymentCorrectionModal.tsx` (step-up on
PAID, plain confirm on PENDING, optional receipt resend), the detail modal's
*Corrected … by …* note, and the Activity row's *Open old / new proof* links
through `admin/proof/[id]?path=` (trail-recorded pathnames only).
`ActivityClient.tsx` and `RegistrantsTable.tsx` were split on the way.
Batches 0–2 are on `dev` (`eb727cf`, `5d7fae4`, `3169788`). **Batch 3
(2026-11-07) walked it on localhost against local-dev** with throwaway
staff and orders: PENDING correct → validate (trail reads corrected, then
validated); PAID correct with a new proof, password step-up and resend (the
receipt printed the corrected reference); two-step code step-up (only the
code box; a reused and a wrong code refused); *Open old / new proof* with two
real uploads, made-up and other-order paths 404; the 403 → reopen-dialog
branch and the token kept after a 409; online, EXPIRED, ENCODER and
reason refusals; 375px and both themes. Not exercised: Confirm with Google
(no Google-linked test account). Promoting to `main` needs migration
`20261107060151_step_up_used_at` (`ON_HOLD.md`); leftovers are `ON_HOLD.md` §17.

Decisions the code cites, from `PAYMENT_CORRECTION_PLAN.md` (gitignored,
deleted 2026-11-08, so this is the only record):
**C1** only the Transaction No. and the proof are corrected, never amounts;
the plan also allowed the manual method, but Batch 1 found the manual
checkout writes only `BANK_TRANSFER` (hand-sent GCash is stored as it; a
stored `GCASH` means PayMongo), so the method is always `BANK_TRANSFER` and
the screen shows it read-only. **C2** PENDING and PAID orders only; EXPIRED /
CANCELLED are reopened first; online (PayMongo) orders never. **C2a** a PAID
order needs a step-up confirmation (two-step code if on, else password, plus
Confirm with Google for a linked staff account) issuing a 5-minute, one-use
token bound to account, action and order, spent inside the correction's
transaction (a refused correction leaves it good); failures are audited and
rate limited; PENDING needs only a confirm and the reason. **C3** permission
`registration:correct-payment` for OWNER, ADMIN, EVENT_MANAGER, VALIDATOR.
**C4** a reason (≤200 chars) is always required and goes in the trail.
**C5** the old proof is kept; its pathname sits in
`AuditLog.changes.proofOfPayment = [old, new]` and opens through
`admin/proof/[id]?path=`. **C6** the runner hears nothing unless staff tick
the receipt resend, offered on PAID only. **C7** one reference, one payment:
a new Transaction No. goes through `claimReference` with `except: this order`
(built 2026-11-18, the payment reference entry above).
**C8** correcting never moves the status; Mark PAID stays a separate press.

**Free entry promotion (2026-10-30, uncommitted).** A sixth discount kind,
`FREE_ENTRY`, labelled *Free entry (incl. admin fee)* on `/admin/marketing`:
the whole entry **and** Run As One's admin fee, for **one runner on an order
of one** (a group is refused with a sentence saying to register that runner
alone). Shared code or single-use vouchers, never automatic, never combined;
optional category restriction and runner limit like `PERCENTAGE`/`FIXED`;
delivery and add-ons still paid. It wins outright over any other promotion,
like a pacer code. The table's *Given* column, the redemptions panel and the
*Given Away* card show the admin fee waived **apart** from the organizer's
entries. **`promo:waive-fee` now covers `ADMIN` as well as `OWNER`** (owner's
decision, same day), so admins can also switch on a pacer's fee waiver. No
migration. Checked end to end on `local-dev`: code `FREEQA` (32KM BEYOND 21,
runner limit 2) gave order `RM-7D3A8261` — one 5K runner, ₱0, no payment
step, written `PAID` with `platformFee` 0 — and was refused on a two-runner
order, which kept its full ₱2,333.

**Public page cache, Batches 1–2 (2026-10-28, on `dev`, Batch 2 not
committed; `PUBLIC_PAGE_CACHE_PLAN.md`).** Vercel Hobby's 4 h of Fluid Active
CPU per 30 days was at 3 h 27 m because no public page was ever cached: 77% of
requests reached a function. Batch 1 (`6771f93`) made the site a route param
(`app/s/[site]/`, proxy rewrite); Batch 2 caches every page in that tree per
site and address (ISR, `revalidate = 60`; routes §6 Hosts). Decisions: **D1**
a clock-made change shows on a public page up to **60 s** late, checkout is
live; **D2** off production the tree's origins come from `deploymentOrigin()`;
**D3** (stay on Hobby or move to Pro) was not decided here. Found while
caching: the staff preview of an unpublished event read the session, which
fails a cached page at runtime, so a browser carrying `admin_token` now gets a
per-request copy (`app/preview`); and `/events?view=past` and the full
leaderboard's `?category=` are read in the browser. Verified on a local
`next build` + `next start`: every page MISS then HIT with `s-maxage=60`, on
`localhost` and `crc.localhost`. Not yet seen on the Vercel Preview, and the
draft-event preview was not exercised (`local-dev` has no draft event). Still
true from Batch 1: an unknown slug's 404 is streamed as HTTP 200 (with
`noindex`) under `loading.tsx`. After release, write down the Usage card and
watch ISR Writes; Batch 3 (per-event tags) waits for that measurement.

**Per-runner money in the registrants export (2026-10-26; on `dev`, not
committed).** Staff exporting a group order saw *Order Discount* and *Order
Total* repeated on each runner and had to pivot by Order Ref to get revenue.
The CSV now adds Entry Price, Runner Discount, Registration Fee, Admin Fee,
Delivery Fee, Transaction Fee, Runner Total and Free Entry per runner, from
§5 `runner-money.ts`. A group's Runner Totals sum to its Order Total once.
Delivery and transaction fees are on the first runner only. No schema change.
See §6 *registrants export*.

**Track My Registration (2026-10-23, `TRACK_PAGE_PLAN.md`; on `dev` in
`2978fbd`, not released).** Registrants kept messaging staff to ask whether they were
paid, whether their bank transfer was validated and whether their details were
right. `/track` answers all three from data the app already stores: **no
schema change, no migration, no new staff work**. A reference + email form
(POSTed to `api/track`), the emailed `/track/<token>` link in both
registration emails, Navbar and footer links, a status card by state with
*Complete Payment* inside the hold, the masked submitted details, pickup or
delivery info with the proxy rule, results links after race day, a help card
(email with a reference subject, Facebook + Copy Reference, Send feedback) and
a throttled *Resend My Confirmation Email*. See §6 `/track`, §7, and §5
`track.ts`. Verified on localhost against `local-dev`: a solo order, a group
order in each §4 case, bank transfer PENDING and PAID, online PENDING with its
pay link, a wrong email, a bad token, and 360px; the one Resend sent went to
the owner only. **Decisions** (recorded here because the plan is deleted once
it landed): **D1** reference + email; **D5** *Complete Payment* on an unpaid
online order within the hold; **D7** proxy claiming with an authorization
letter + a copy of the runner's valid ID with signature, shown as text (a
prefilled letter PDF is a later nice-to-have); **D8** `/track`, linked from
the Navbar (as *Track*, one word, the owner's call), the footer (the main
site's and every client site's) and both registration emails; **D9** an address shows
city + province only; **D10** a birthdate shows month + year only; **scope**
status + submitted details only. Kit claimed / shipped / delivered tracking
(D2, D3, D4, D6) was dropped because it needs staff to mark every order by
hand; it could layer on later when the owner asks. Registration concerns go to
email or Facebook, not `/feedback`. **Each order is tracked on its race's own
site** (the owner, 2026-10-23): a CRC order on crc.runasone.ph, every other on
runasone.ph. A lookup on the wrong site points to the right one, `/track/<token>`
moves there, and the emailed link is built on the race's site. Known limits: the throttle is
per instance; the emailed link rests on `SITE_URL`, so a link in an email sent
from localhost points at runasone.ph (or the client's subdomain of it) unless
`NEXT_PUBLIC_SITE_URL` is set.

**Past events on `/events` (2026-10-23, `PAST_EVENTS_PLAN.md` Phase 1 + 1b
in `f265233` and `f60b7c9`, Phase 2 in `406c09c`; released 2026-10-23 at
`918c567`).** A finished race with no times — an
untimed fun run, a virtual run, a race whose times are not up — used to appear
nowhere public. `/events` now has two tabs, **Upcoming** and **Past**
(`?view=past`), and staff set a photo album and a timing override on the edit
page. Migrations `20261023025133_past_event_photos_timing` and
`20261023031425_past_event_photo_albums` (applied to local-dev and, on
2026-10-23, to production). **Phase 2** (§3 of the plan) adds three ways
into the Past tab, each shown only when it would have something to show: a
*Recently Held* strip of the last 3 past cards under the home page's upcoming
browser, a quiet *Looking for a race without timed results? See past events*
line under the `/results` grid (and *See Past Events* in its empty state), and
*See races we have run* on `/admin/register` (Our Services), in a new tab. The
past rule moved out of `events/page.tsx` into **`lib/past-events.ts`**
(`pastEventsWhere`, `pastWithoutResultsWhere`, `PAST_CARD`, `toPastCard`), so
all four places count the same races; every new read shares its page's
existing pass and goes through `publicDb`. The decisions code and docs cite:

- **D1** — Past is a tab on `/events`, `?view=past`, read on the server; a
  plain link, Upcoming the default, an unknown value falls back to it. Not
  `/events/past`, which would shadow an event slugged `past`. A press does not
  navigate: the page renders both tabs (cached `publicDb` reads, so no extra
  wake-up) and `EventsTabSwitch` swaps them with `history.pushState`, the pill
  sliding and the list easing across, so no tab switch goes through
  `events/loading.tsx` (owner's report that switching was not smooth).
- **D2** — Past = published, finished (`finishedEvents()`, wrapped in
  `AND: [...]` because it is an `OR`), in the client's scope on a subdomain;
  virtual runs included; a results-only race only once it has results, so no
  card opens onto a 404.
- **D3** — each card goes where its answer is: *Results* → `/results/[slug]`;
  *Results Soon* (timed, inside the D5 window), *Held Oct 5*, or *Ended Oct 5*
  for a virtual run → the event page. A camera chip when the race has any photo album.
  `EventGrid`'s third action, `'past'`.
- **D4** — newest first (`mostRecentFirst`), a year heading per group, 12 at a
  time with *Show more past events · N left*; one `findMany` of card fields
  plus `_count.raceResults`.
- **D5** — `RaceIsOver` promises official times only while `awaitingResults`:
  a timed race (`isTimed`) within **14 days** of race day. Buttons: *View Race
  Photos* (with an album), *Back to Past Events*, *Find Another Race*.
- **D6** — the empty states point at each other: *See Past Events* on
  Upcoming's, a link back on Past's *No Races Held Yet*. Both tabs always show
  their counts.
- **D7** — `Event.photoAlbums` (a list, up to 5 `{ url, label }`, each https
  only and ≤ 500 characters — widened from one `photosUrl` link by the owner
  the same day, since a race often has a page per photographer; shown on the
  past event page **and** `/results/[slug]`, `lib/photo-albums.ts`) and `Event.timedResults` (null follows
  the kind: race timed, fun run not; ignored on virtual and results-only), set
  in the edit page's **After the Race** panel (`AfterRacePanel.tsx`, switch
  *This race has timed results*).
- **D8** — no public runner count; turnout stays with staff and the client
  viewer.

Local-dev has **no `FUN_RUN` event and no finished virtual run** (Pink Run
2026 Virtual ends Oct 31), so the fun-run default (timing off) and the
*Ended* card were checked through the rule (`isTimed` / `awaitingResults`
cases), not on real rows.

**Previous release (2026-10-21, `a1b05df`).** Category changes and delivery
switches paid on the runner's link (online, or GCash/bank with a proof staff
validate), one **Pay ₱X** button in the category change email, the switch
link's two-step rail, and the Neon compute cut, with migrations through
`20261018120000_logistics_change`.
Pre-deploy QA passed on 2026-10-21 on `local-dev` with the owner's orders
RM-7B67DB3F (bank) and RM-98EEC0B5 (QR Ph), every email to the owner only: a
bank upgrade 5K → 10K by proof link and Validate Payment; an online upgrade
3K → 5K (₱203.05) through PayMongo test mode, applied on the `?paid=1` return;
an online switch (₱152.29) and a bank switch re-priced on the link from ₱200
to ₱150 with a receiver, proof and Validate; back to pickup; and the link at
375px. **A real PayMongo webhook settling an upgrade or a switch is still to
be seen** (the return path settled them; the webhook cannot reach localhost).
Strix `run-as-one-scan_4695` found vuln-0001 (a switch rode free on another
order's paid parcel; fixed in `234c782` by the owner's rule below, one
delivery fee per order) and vuln-0002 (staff recording a payment with a fee or
proof the runner had just changed; fixed in `a1b05df`); the re-scan
`run-as-one-scan_aaa6` found nothing. **`crc.runasone.ph` answers in
production; `racecore.runasone.ph` does not resolve yet** (`ON_HOLD.md`).
`TOTP_ENCRYPTION_KEY` and the Google sign-in credentials are set in Vercel.
The live PayMongo account is not yet a business account, so the online wizard
offers **QR Ph only** (`OFFERED_PAYMONGO_METHODS` in `lib/free-checkout.ts`)
until it is. Where an entry below says something is "not released" or
"production is N migrations behind", it predates this release.

**Promo price lock (2026-10-22, `fb90815` `24f30b6` `39c5759` `a5ac5da`
`906ef42` `6757bcb`, released 2026-10-22; **one migration**,
`20261022090000_registration_price_locked_at`, applied in production).** After the Oct 18–19 incident — a 5+1
group filled out near midnight saw ₱6,985 (early bird + 5+1), paid it by
GCash, submitted after 12MN and was asked for more because the early bird had
closed — a runner now **keeps the promotions running when they started the
form, for 45 minutes** (§5 `price-lock.ts`, `price-lock-window.ts`,
`price-changed.ts`; §6 `/api/price-lock` and both checkouts; §7). What runners
see: the order summary prices with the lock in both wizards (one shared
`usePromoPricing.ts`); a countdown appears **only** when an applied promotion
ends inside the window — "<promo> ends in mm:ss" before the lock (the price
flips live at the deadline), "<promo> price held for you · mm:ss" after it,
amber under five minutes; a bank transfer's payment step says *Wait for a
fresh price before you send payment* in the last five minutes; a renewal that
moves the total says old → new; and a refused total is an inline notice with
the server's figure and, for a bank transfer, "If you already sent ₱X, don't
send again", instead of the old `alert()`. Batch 4 on `local-dev` passed 7/7
scenarios: an early bird ₱999 + 5+1 on 6 runners, locked before the deadline
and submitted after it, was **stored at the held price in both wizards** (bank
RM-AB0D0577 ₱4,995; QR Ph RM-6D2A3C2B ₱5,071.07, matching the PayMongo test
checkout) with its `Price lock held:` log line; no lock → ₱6,000; the
bank-transfer warning shown; a promo paused after the lock → 409 with the
"already sent" notice; and before any lock, "ends in" flipping both the
category card and the summary at the deadline (the card stayed on the sale
price until `a5ac5da`, which also silenced a countdown hydration warning). `scripts/check-price-lock.ts` checks the pricing.
The pre-deploy review's fixes (`6757bcb`): a bank-transfer runner with a
deposit slip picked keeps the old lock into the server's grace (renewed a
minute before it lapses), so a runner who paid the held total is not
re-priced at minute 45, and the *Wait for a fresh price* notice is hidden for
them; a lock that could not be had (failed or 429) is asked for again at the
next keystroke, at most once a minute; under a lock each category card quotes
the lower of its sale prices at the lock and at now, as the summary does; and
locks are signed with their own key, `PRICE_LOCK_KEY` (HMAC of the app secret),
so a lock can never verify as a session or payment link. What was left out
is in `ON_HOLD.md`. The plan's numbered decisions, cited in code and §5:
**D1** the lock and countdown start at the first keystroke in the form, never
on page load, and last 45 minutes; **D2** the countdown shows only when an
applied promotion ends inside the lock window, otherwise the lock is
invisible and renews silently; **D3** typed codes and automatic promotions are
both covered; **R1** only the date window is frozen — paused, usage, seats and
group size stay live, nothing is reserved; **R2** the order gets the better
of the discount at the lock and at now; **R3** a renewal is a new lock with a
new `lockedAt`; **R4** the server honours the token 10 minutes past the
countdown (55 minutes); **R5** a token is bound to one event; **R6** the token
carries a time, never a price; **§7** an order the lock priced records it:
both checkouts write **`Registration.priceLockedAt`** (the lock's moment) in
the same `create` as the order, only when `heldByLock` says the lock decided
the discount, and keep the `Price lock held:` log line beside it. The column
was first left out for the log alone; the owner approved it on 2026-10-22,
because Vercel Hobby keeps runtime logs too briefly to answer a complaint
days later. Staff see it as *Promo price held from <Manila time>* under the
Discount in the registrant detail, and in the CSV's *Promo Price Held From*
column; the client viewer shows no discount, so not this either.

**Event add-ons, Batches 0–4 (2026-10-28, Batches 0–3 on `dev`, Batch 4 in
the working tree; not released;
`ADD_ONS_PLAN.md`, migration `20261028031230_event_add_ons`).** Optional items
a runner buys with their entry — a commemorative shirt, a cap. Batch 0 split
the wizard's runner card (`RunnerCard.tsx`) and the two checkouts' shared
pricing (`checkout-pricing.ts`). Batch 1 is the schema (`EventAddOn`,
`RunnerAddOn`, `Registration.addOnTotal` / `addOnRunAsOneTotal`), the rules
(§5 `add-ons.ts`, `add-on-stock.ts`, `scripts/check-add-ons.ts`) and the
staff side: **Event edit › Add-ons** and its two routes (§6). **Batch 2:
runners buy them.** The event page's *Add-ons* block; *Add-ons (optional)*
on each runner's card in **both** wizards (`RunnerAddOns.tsx` — the
bank-transfer-form wizard has its own inline card, so it got the same
component rather than being left unable to sell what the event page shows);
summary lines and totals (`useAddOnTotals.ts`); `priceCheckout` repricing
them, `reserveAddOnStock` under row locks in both checkouts' transactions,
`RunnerAddOn` rows and the two totals written with the order; each line its
own PayMongo goods line, rebuilt from stored lines on the resume path; and
Risk 2 closed (`raceEntryIsFree` in `category-change.ts`). Decided in
Batch 2 beyond the plan: "was the entry free?" takes off the **transaction
fee** as well as `addOnTotal` (a pacer's free entry plus a shirt paid by
QR Ph has a fee on the shirt); no add-on figure is posted on its own — the
posted total covers it, and the 409 `PRICE_CHANGED` figures carry
`addOnTotal`; a sold-out or closed item at checkout is a 409 through
`SlotsUnavailableError` with its own sentence; closed items are *shown*,
marked, in the wizard and on the event page (`addOnsShownFor`), while the
server sells only `availableAddOns`; a shirt-size item starts on the race
shirt size and, added before that size is chosen, takes it once it is
(`withRaceSizeFilled`). Checked on localhost 2026-10-28 on `local-dev`'s
PRICE LOCK TEST (switched to the Online form for the PayMongo run, then
back): a ₱350 COMMEMORATIVE SHIRT (sizes, stock 20, 2 per runner, poster
reused from an existing blob, nothing uploaded); a bank-transfer order of one
runner with the shirt (RM-C26C6F75: ₱1,200 + ₱350 = ₱1,550, one
`RunnerAddOn` row); a group of two on the PayMongo test page, runner 1 with
the shirt in M, runner 2 without (RM-094FFE68: ₱2,400 + ₱350 + ₱41.88 QR Ph
fee = ₱2,791.88, the page listing *Runner 1 · COMMEMORATIVE SHIRT (M) × 1*
as its own line; not paid, so it stays PENDING until the sweep); stock set to
what was sold, then a direct order with the shirt refused 409 *has just sold
out*, a total that kept the shirt's price refused 409 `PRICE_CHANGED`, an
unknown item 400; the missing-size error on step 1; the card at 360px.
**Batch 3: money after payment.** Risk 1 closed: `settle()` takes Run As
One-sold add-ons (`addOnRunAsOneTotal`, summed in the existing aggregate) off
owed as a figure of their own, never inside `platformFees`, and organizer-sold
ones stay owed (§5 `settlement.ts`; `scripts/check-add-ons.ts` checks the
₱800 + ₱60 + ₱350 example both ways). Per screen, decided: **Remittances**
list and settlement name add-on sales by seller (§6); the **Overview**'s
*Total Revenue (Net)* adds the organizer's add-on sales, so it still agrees
with Remittances, and says so under the figure, while *Platform Fees
Collected* stays fees and names Run As One's add-on sales under it; the
**client payout** leaves Run As One's add-on sales out of *Collected* and
names its own; **`splitOrderMoney`** gives each runner their own lines and the
registrants CSV an *Add-ons* money column (`check-runner-money.ts`: mixed
sellers, a 20% code, a 5+1 deal, a ₱0 pacer plus a shirt, a removed runner;
all 183 `local-dev` orders with a live runner split exactly).
`client-summary.ts`, `client-race-report.ts` and `promo-redemptions.ts` read
no order money beyond discounts, so they needed nothing. Checked on localhost
2026-10-28 on PRICE LOCK TEST, with local-dev data made by script: RM-C26C6F75
and RM-094FFE68 marked PAID with a ₱60-per-runner platform fee added, and a
RUN AS ONE TOWEL item (₱350, Run As One, switched off) put on runner 2 of
RM-094FFE68 — owed ₱4,300 (₱3,600 entries + ₱700 organizer shirts), the towel
on its own line, the client payout ₱4,521.88 − ₱180 − ₱41.88 = ₱4,300, no
horizontal scroll at 360px. **Batch 4: every screen that reads an order
after checkout.** One read include (`ADD_ON_LINES_READ`) and one spelling
(`addOnItemLabel`, `COMMEMORATIVE SHIRT (M) × 1`) for all of them (§5
`add-ons.ts`). **Registrants**: an Add-ons column (hidden on a race nobody
bought one on), card field, filter (*Any add-on* or an item), the lines in the
detail modal with the order's add-on amount, and an *Add-on Items* CSV column
beside the *Add-ons* money (§6). **Race Report** (screen and PDF): an
Add-ons block, pieces per item and option, every seller's item. **Client
runner list** and its CSV: each runner's items, no price. **Emails** (both
registration emails and the payment link): the lines under each runner and one
amount line each in the summary, so the lines sum to the total — the rows moved
to `email-order-rows.ts` (§5) and every sending route queries
`EMAIL_RUNNER_INCLUDE`. **Track**: the items on each runner's own card.
Split before editing: `email.ts`, `RegistrantsTable.tsx` (row patches) and
`RegistrantDetailModal.tsx` (guardian consent). Decided in Batch 4 beyond the
plan: the **Race Report counts add-ons on the same registrants as its shirt
sizes** — PAID orders *and* bank transfers awaiting verification
(`registrantOrders`) — so the two blocks of one supplier order agree; **Track
shows no add-on price**, because `track.ts` / `track-status.ts` keep what was
paid off that page (only money still owed is shown); the emails print each
add-on as its own amount line (as the wizard and PayMongo do) rather than one
*Add-ons* total. Checked on localhost 2026-10-28 on PRICE LOCK TEST
(RM-C26C6F75, RM-094FFE68): the column, *Any add-on* (3 runners) and the
shirt filter (2), the detail modal, the CSV (runner totals still sum to the
order), the cards at 375px, the Race Report and its print copy, the client
list and its export, Track; both emails rendered from the stored orders by a
read-only script (lines sum to ₱3,261.88 and ₱1,610), none sent. Phase 2 and
D4 are `ON_HOLD.md` §15. The owner's decisions, cited by
number in code: **D1** each item is *Sold by* `ORGANIZER` (default, owed in
the remittance) or `RUN_AS_ONE` (kept), snapshotted per line; **D2** no
platform fee on add-ons; **D3** bought per runner; **D4** buying after
registration is Phase 2; **D5** promotions never touch add-ons; **D6** no
extra delivery fee; **D7** one price for every size; **D8** a ₱0 entry plus
an add-on is a paid order; **D9** stock and a sales cutoff are optional, and a
sold-out item stays visible marked *Sold out*. Batch 1 also settled: an item
any order ever named (even a cancelled one) can only be switched off, not
deleted; stock may not be set under what live orders hold.

**Image compression on upload (2026-10-21, `875a1fc` on `dev`, not released).** Every image
upload but certificate templates is shrunk in the browser before it is sent
(`lib/image-compress.ts`, `IMAGE_COMPRESSION_PLAN.md` C1–C6): both
registration wizards' proof, the category change and delivery switch links,
staff-recorded payments, remittance receipts and feedback screenshots
(`proof`); event cover, size chart, posters, highlights and a client's hero
(`photo`); client logo, site icon and bank QR (`graphic`). Stored files are
left as they are (C6). Checked on localhost 2026-10-21 with the upload request
stopped in the page, so nothing reached the shared Blob store: a 1080×2400
PNG screenshot 1,876 KB → 0.30 MB JPEG (900×2000, every reference number
legible); a 4032×3024 camera JPEG 6,187 KB → 227 KB for cover, poster and
highlights, and accepted where the 4 MB check used to refuse it (feedback
6.04 MB, remittance receipt 5.51 MB); a 2000×2000 transparent PNG logo
148 KB → 72 KB, 1024×1024, PNG, corners still transparent; a 1600 px QR PNG
sent unchanged (resizing made it no smaller); a GIF untouched. *Optimizing
image* shows and the form's submit waits while it runs. The bank-transfer
wizard's proof step was walked on `local-dev`'s Pink Run 2026 Virtual (the
owner's pick, nothing submitted, `/api/checkout` stopped in the page): a
picked 1,804 KB PNG screenshot → 0.27 MB, a dropped 5,634 KB camera JPEG →
0.19 MB, a PDF untouched, a photo overtaken by a PDF picked straight after
left the PDF, and *Submit & Finish Registration* disabled while a
replacement was optimizing. **Not clicked through in the browser**: the
online wizard's proof step (`RegistrationWizardClient`, the same change as
the bank-transfer wizard's), and the category change and switch proofs
(unchanged call, preset now 2000 px instead of 1600). Decisions the code
cites, from `IMAGE_COMPRESSION_PLAN.md` (deleted once this landed): **C1** in
the browser, before upload — a Vercel function refuses a body over ~4.5 MB,
a phone on mobile data sends less, and the server needs no `sharp`; the
server's type and 4 MB checks stay the guard; **C2** one helper,
`compressImage(file, preset)`, that hands back the original whenever it
cannot do better, so it never blocks an upload; **C3** presets by purpose —
`proof` 2000 px JPEG 0.82, `photo` 1920 px JPEG 0.85, `graphic` 1024 px with
PNG kept (transparency, crisp QR) — and certificate templates, PDFs and GIFs
untouched; **C4** JPEG, not WebP (older iPhone Safari, `pdf-lib`); **C5**
*Optimizing image* while it runs, and the original goes up if it throws;
**C6** files already stored are never re-encoded, since a payment proof is
evidence.

**Neon compute cut (2026-10-18, on `dev`, not released).** By Oct 18 the
free plan's 100 CU-hours for October were 93% used: production ~77.5, the
`local-dev` branch ~15. The compute averaged 0.26 CU, so queries were not the
cost — it woke ~49 times a day and stayed up ~85% of hours, through the night
too. The public pages read the database on every request, so every crawler
hit kept it awake, and the dashboard bell asked every minute. Fixed with
cached public reads (`lib/public-db.ts`, cleared by any write in `lib/db.ts`),
`src/app/robots.ts`, and the bell asking every 10 minutes and not at all after
15 idle minutes. `pg_stat_statements` is not installed and Neon logs are not
on, so which callers woke it overnight was inferred, not seen. Still worth
doing by hand: Vercel Firewall's bot protection, and watching the CU-hours
after release.

**Delivery switches (2026-10-19, complete on `dev`, not released; `LOGISTICS_CHANGE_PLAN.md`
Sessions 1, 2, 2b, 3 and 4 and Revisions 1–3b — the plan was deleted on
2026-10-21 (it lived in the git-ignored `docs/plans/`, so it is not in
history); every decision is below and what is open is in `ON_HOLD.md`).**
Staff switch one PAID receipt at a time between kit pickup and delivery from
the **registrants table's row menu** (Revision 2, below): any runner's row
switches that runner's whole receipt, so a group registration moves as one.
Session 1 (`aa2f7dd`): the `LogisticsChange` and `LogisticsChangeOrder`
tables and `Event.logisticsChangeUntil` (migration
`20261018120000_logistics_change`, in `ON_HOLD.md`'s release steps), the pure
quote and rules `lib/logistics-change.ts`, and the event form's *Delivery
switch deadline*. Session 2 (`12db630`): the writer
`lib/logistics-change-store.ts` (with `logistics-change-context.ts` and
`logistics-change-view.ts`), the routes `admin/registrations/[id]/logistics-change`
and `admin/logistics-changes/[id]/cancel`, and a registrants-table modal.
**Session 2b (Revision 1, the owner's call after trying Session 2):** the
switch moved off the registrants table onto Pickup & Delivery, one row per
receipt (the owner then asked for a table on desktop, cards only on a phone); the store takes one receipt per switch (no `includeIds`, no
same-email candidates, no rider pre-ticking, no preview read); new
`lib/logistics-change-parcels.ts` (riders, R4's check and both sentences) and
`lib/logistics-receipts.ts` (the page's one read); the registrants Logistics
cell keeps the chip, "Ships with" and the export's *Logistics Note* but no
action, modal or history. **Session 3 (payment):** a switch with a fee is
paid through a third kind of payment-link token and `/pay/logistics/[token]`
(`api/logistics-change/checkout`, the category change's checkout with its claim
hardening), or by GCash or bank recorded on the card with a reference and an
optional proof (`admin/logistics-changes/[id]/record-payment`, `…/proof`);
both apply through `applyLogisticsChange` under the switch locks, moving the
order's logistics and never its amounts. The PayMongo webhook settles a switch
after orders and category changes; a payment for a cancelled or expired switch,
or one arriving after the switch deadline, is written as
`logistics_change.payment_late` and never applied
(`lib/logistics-change-payment.ts`). The daily sweep expires lapsed switches
(`lib/logistics-change-expiry.ts`; the three sweeps now run from
`lib/expiry-sweep.ts`). Two emails to the order's contact
(`lib/email-logistics-change.ts`): *payment needed* (link, or accounts and QR
codes) and *switched* (where it ships, or the pickup details from `pickup.ts`),
stamped on the switch, with a by-hand send. The waiting receipt's card and
opened row carry *Copy payment link*, *Email payment link* (both methods since Revision 3),
*Record payment* and *Cancel switch*, each on its own permission. The trail
vocabulary was split out of `activity.ts` into `activity-actions.ts` on the way.
**Session 4 (money, client view):** an APPLIED switch that charged something
is its own settlement line (`settlement.ts` `SwitchTotals`, summed by
`settlement-store.ts` while its order is PAID): what it charged is collected,
its PayMongo cut is processing, and owed rises by exactly the fee (L8). A
waiting, cancelled or expired switch, a payment flagged late (never applied)
and a ₱0 ride never count. `/admin/remittances` shows "₱… delivery switches"
under Owed, the race's breakdown *Paid for delivery switches* and *Delivery
switches*, and the client payout summary a *Delivery switches* sentence
(`client-payout.ts`). The client viewer's runner list and export read
"Switched from pickup" and "Ships with RM-…" (`client-runners.ts`, through the
registrants' own `logisticsMove` and `shipsWith`; no amount, status, payment
or reason of a switch leaves its select). **The owner's addition, *Already
paid, record it now*:** a fee the runner already sent by GCash or bank is
recorded as the switch is made, with its reference and an optional proof
compressed in the browser: one form post to the create route, the proof
uploaded to the private store first and deleted again if the switch is
refused, the switch written APPLIED in the store's own transaction and locks
(money as *Record payment* writes it: `BANK_TRANSFER`, `totalCharged = fee`,
no transaction fee), one `logistics_change.applied` row saying "recorded as
the switch was made" (`recordedAtCreation`), and only the *switched* email.
Offered on every receipt with a fee to staff with `registration:validate`
(the route asks it too), whatever the entry was paid with, since the money is
already in (`switchPaymentChoices` in `category-change-hold.ts`).
Session 4 verified on the same QA event with two temporary orders (removed,
the event restored, the proof deleted): *Already paid* through the panel on a
QR Ph order with a reference and a proof — applied at once, one audit row,
`createdEmailSentAt` empty and `appliedEmailSentAt` stamped, the receipt's
amounts unchanged; owed moved from ₱3,500.00 to ₱3,650.00, exactly the ₱150.00
fee, on the breakdown and the list (desktop and card); a ₱100 switch waiting
for payment left owed alone and was cancelled; *Already paid* with a proof on
a switch that had become a ₱0 ride was refused and its upload deleted; the
₱0 ride added nothing; and the client runner list, its export and the payout
summary read through the lib functions with a client viewer actor ("Switched
from pickup · Ships with RM-…", *Delivery switches* 1, ₱150.00). **Not seen:**
the client race page signed in as a client viewer (the only viewer accounts on
local-dev are real clients'), and the *Already paid* fields at 375px (they are
single-column inside the shared panel). The Overview's *Total Revenue (Net)*
counts paid switches the same way since (`admin/overview-data.ts`, split out of
`admin/page.tsx` with `OverviewPanels.tsx` first): with one temporary ₱100
online switch (₱5.25 PayMongo cut) on the QA event, the tile and Remittances'
owed both rose by exactly ₱100.00 and *Platform Fees Collected* did not move.
Verified on `local-dev`'s QA event `qa-virtual-run-test` with four temporary
orders (removed after, the event's settings restored): a ₱0 switch riding on a
paid parcel (the host's card gained *Also in this parcel*), a ₱100 switch saved
as waiting and cancelled from its card, R4 refused in the panel and at the
route, R5 refused in the panel and at the route and then the rider back first
and the host after, the panel empty when opened on the next receipt, no
receipt amount changed, the registrants row menu without a switch, and the page
at 375px with no sideways scroll. Session 3, on the same event with three
temporary orders (all removed, the event restored, the test proof deleted from
the private store): a ₱101.53 switch paid through PayMongo test mode (QR Ph,
simulated) and applied on the return through `settleSwitchOnline`, the
webhook's own path (a webhook cannot reach localhost); the real webhook route,
called in-process with a signed test event, ignoring a retry and flagging a
payment for an expired switch and one after the deadline as late; a bank
payment recorded with a proof (lib) and one through the card's *Record
payment*; a switch expired by the sweep; *Copy payment link*, *Email payment
link*, *Cancel switch* and the by-hand send from the card, at desktop and
375px; and both emails, including back to pickup, rendered and delivered to the
owner's own address.
Decisions the code cites: **L2** whole order; **L3** PAID only; **L4** the
receipt is never edited; **L5** staff never type a fee; ~~**L6** one fee per
parcel, ₱0 on a paid parcel~~ (retired 2026-10-21: one fee per order, above);
**L7** no Run As One fee; **L8** the fee is the organizer's; **L9** back to
pickup is free and refunds nothing; ~~**L10** a parcel others ride on cannot go
back alone~~ (retired with L6); **L11** deadline, default 7 days
before race day; **L12** hold windows as an upgrade's; **L13** one awaiting
switch per order. Revision 1 (owner, 2026-10-19, final): **R1** a screen of its
own, Pickup & Delivery, `registration:view` to see and `registration:edit` to
switch; **R2** one card per receipt with counts, search and filters; **R3** one
receipt per switch, the panel mounted fresh per receipt; ~~**R4** a second
receipt to an address whose switch still waits for payment is refused~~ and
~~**R5** a receipt others ride on goes back to pickup after them~~ (both
retired with L6 on 2026-10-21: no receipt rides on or waits on another);
**R6** the registrants table only reads switches.
**One address per group (owner, 2026-10-20).** Shipping each kit to its
runner's own home is gone everywhere: the wizards' *Where the kits go* choice
(`DeliveryStep.tsx`, `useDeliveryPlan.ts`), both checkout routes
(`checkoutDelivery` no longer takes `deliverySplit`) and the *Ship kits*
panel's *One address* / *Each runner's home*. Every new order and switch is
`deliverySplit: false`; orders already split keep reading right through
`shipmentsFor`.
**Revision 2 (owner, 2026-10-20, final): per transaction, from the
registrants.** The Pickup & Delivery screen was removed (R1, R2 and R6 are
superseded; R3 and L2–L13 stand, less L6, L10, R4 and R5, retired on
2026-10-21). Each runner's row menu offers *Switch to
Delivery* / *Switch to Pickup* for its receipt — the same *Ship kits* panel,
mounted per receipt, every runner on the order moving with it — plus
*Delivery Payment* while a switch waits for its fee (`OrderSwitchModal.tsx`,
wired by `useOrderSwitch.tsx`); past switches are in the row's one *History*
since 2026-10-21 (below). The
registrants page reads `readEventReceipts` beside its own list, and the table
takes the fresh rows after a switch re-reads the page.
**Ship kits like the wizard (owner, 2026-10-20).** RM-1D5EEF1B's panel showed
empty pickers under "from Runner 1's home address" because its runners have no
home address at all (registered 2026-09-20, before `RUNNER_ADDRESS_PLAN.md`;
the street text was the placeholder). The panel now lays the address out like
the wizard's Logistics step (`ship-kits-address.tsx`): Runner 1's home as a
card with *Change*, or empty fields and no claim when there is none; the fee
line; ZIP, landmark and *Someone else will receive the kit*. The receiver is
stored in `deliveryAddress` as checkout stores it. Both switch emails show a
*Delivery* card with the landmark and receiver (`deliveryAddressDetails`).

**Revision 3 (owner, 2026-10-20): the runner confirms their own delivery
details on the link**, for online and GCash/bank switches alike (T1–T11 at the
top of `LOGISTICS_CHANGE_PLAN.md`). Staff pick only how the fee is paid; the
*confirm and pay* email (one for both methods) links to `/pay/logistics/[token]`,
now two steps (`SwitchConfirm.tsx`; since 2026-10-21 each opens with the
wizards' `StepRail`, *Delivery details* → *Payment*, and "Step n of 2"): the wizard's `DeliveryStep` from the
switch's address, re-quoted under the locks on *Confirm Details*
(`lib/logistics-change-runner.ts`, `api/logistics-change/details`: a new tier
re-prices it; until 2026-10-21 a paid parcel there applied it at ₱0 and R4
refused, both now gone), then *Pay now*
or the accounts, QR codes and the screenshot and reference
(`api/logistics-change/proof`). The page shows the whole address while a switch
waits (T4, reversing the masking). "Proof submitted" is a waiting bank switch
with a proof (`lib/logistics-change-proof.ts`, no migration): it stops the hold
until the switch deadline (T6), the runner may replace it (T7), the registrants
cell and *Delivery Payment* show it with *View proof*, and *Record payment*
starts from its reference and keeps its screenshot. The checkout route refuses
a bank switch (T10). Verified on `local-dev` with the owner's orders only
(RM-7B67DB3F by bank: Ship kits → Copy link → address moved from Pangasinan to
Tarlac, ₱200 → ₱150 with a receiver → proof → replaced, the first file gone →
*Proof submitted* on the row → Record payment applied with the runner's proof
kept; RM-98EEC0B5's existing online switch: confirm, step 2 with ₱152.29 *Pay
now*, then its address moved onto RM-7B67DB3F's paid parcel applied at ₱0 and
showed *Kits Switched to Delivery*), all test data removed and RM-98EEC0B5's
switch restored. **Not exercised:** pressing *Pay now* after an edit (the
open-page close path) and the sweep skipping a proof past its hold, which the
check script covers as a rule only.

Revision 3 and 3b decisions the code cites (the owner's, settled by grilling
on 2026-10-20): **T1** staff pick only how the fee is paid (narrowed by T12);
**T2** the runner may change the address on the link, re-quoted live and
re-checked under the event's locks on confirm (a new tier rewrites `fee`,
`transactionFee` and `totalCharged`; the hold never moves); **T3** confirm,
then pay: editable until payment starts, an edit after *Pay now* closes the
open PayMongo page first, read-only once bank proof is in; **T4** while a
switch waits the link shows the whole street and the receiver's name and
mobile (the link goes only to the order's contact and dies with the hold);
applied, cancelled and expired switches show none of it; **T5** GCash/bank on
the link: the event's accounts and QR codes and the exact amount, then the
screenshot and reference on `LogisticsChange.proofOfPayment` /
`transactionNumber` ("proof submitted" is a waiting bank switch with a proof,
no migration), and nothing applies until staff validate; **T6** proof stops
the clock: the sweep ignores `holdUntil` and waits until the switch deadline;
**T7** the runner may replace the proof until staff record it (the old file is
deleted), and staff get no *Reject*: they message the runner or cancel;
**T8** no staff email, the registrants row shows it, the runner gets a short
*proof received* email; **T9** one *confirm and pay* email for both methods,
with no account list and no "reply with the screenshot"; **T10** the link
offers only the method staff picked, and the checkout route refuses a bank
switch; **T11** no *Keep pickup* button, an unpaid switch lapses on its own;
**T12** *Ship kits* has no address fields: *Send to Runner*, quoted from Runner
1's home address when there is one, otherwise sent with no address and no fee
for the runner to type on the link; **T13** only *Already paid* opens the
address fields, because it switches at once.

**Revision 3b (owner, 2026-10-20): Ship kits is confirm and send.** Trying
RM-1D5EEF1B (runners with no home address on file) opened the whole address
form with *Switch to Delivery* disabled. Now staff type no address: the panel
says where the switch starts from, how the runner pays, and **Send to Runner**;
with no home address it is sent with none (`switchAwaitsAddress`, no fee) and
the runner types it on the link, where the fee is set. Only *Already paid*
opens the address. Record payment, checkout, the proof upload and apply all
refuse a switch with no address. `logistics-change-store.ts`
was split first (`logistics-change-outcome.ts` holds apply and cancel).
Verified on `local-dev`: RM-1D5EEF1B's panel viewed only (its contact is not
the owner, so nothing was sent); RM-7B67DB3F with its home address blanked for
the test: *Send to Runner* → "Waiting for address · to delivery" → the email
listed ₱150/₱200 with *Pay Delivery Fee* → the page opened on empty
fields, refused a proof before an address, showed ₱200 for Lingayen →
confirmed → ₱200 due on the row. The test switch was removed and the address
restored.

**Delivery Payment like validating a payment (owner, 2026-10-20).** The modal
(`OrderSwitchModal.tsx`) now reads like checking a registrant's bank transfer:
once the runner sent GCash or bank proof on the link, the proof shows at once
(a PDF as a card), opens full screen in the registrants' own `ProofLightbox`
(new `src` and `amountLabel` props; the view gained `proofIsPdf`), and
**Validate Payment** sits in the footer and in the viewer
(`useValidateSwitch`: one press, the record-payment route with the runner's
reference, their screenshot kept). Fewer buttons, as the owner chose: *Copy
payment link*, *Email payment link* and the *Record payment* form are gone (the
runner pays on the link in the email; proof sent another way is recorded with
*Already paid* on *Switch to Delivery*); *Send email by hand* shows only when
Resend refused the *confirm and pay* email; *Cancel switch* stays, and once
proof is in its confirm says the runner paid and is not refunded. The
history's *View proof* opens the same viewer. The cramped gap under "Kits ·
Pickup" was Tailwind 4's `space-y` losing to the children's `m-0`; the body
and the cards use flex gaps. The `payment-link` route has no caller left.
Verified on `local-dev` with RM-7B67DB3F-L1 (the owner's test switch, PDF
proof): the modal, the viewer, the by-hand email with the send marked failed,
Cancel's warning (kept), Validate from the viewer (applied, *switched* email to
the owner), then the switch, the order and the audit rows put back as they were.

**BALANCE DUE and FOR VALIDATION for delivery switches (owner, 2026-10-20).**
The Status column's display-only rule (`displayStatus`) now covers a switch:
a PAID order with a switch waiting for its fee reads **BALANCE DUE**, as an
unpaid upgrade did, and one whose runner sent GCash or bank proof reads
**FOR VALIDATION** (blue; not PENDING, which is an entry's own payment) until
staff validate it. That row joins the *Needs Validation* filter and count, and
the bell lists *Delivery fee to validate* (`notification-store.ts`). Category
changes got their proof link the same day (below). Verified on
`local-dev`, data untouched: RM-7B67DB3F (the owner's L2 with proof) reads FOR
VALIDATION and the queue went 6 → 7; RM-98EEC0B5 reads BALANCE DUE; the bell
shows the item.

**A proof link for GCash or bank category changes (owner, 2026-10-20; was
`ON_HOLD.md` §14 and `CATEGORY_CHANGE_PROOF_UPLOAD_PLAN.md`, deleted
2026-10-21).** That plan's staff *Reject* with a reason was not built: as on a
switch (T7), the runner replaces the proof and staff cancel the change. An upgrade paid by GCash or bank used to have no link:
staff emailed how to pay, the runner replied with proof, and staff recorded it,
so it never read FOR VALIDATION. Now its *payment needed* email carries the
change's link (since 2026-10-21 one **Pay ₱X** button for online and GCash/bank
alike, with no accounts or QR codes in the email, as a delivery switch's), and
`/pay/change/[token]` shows the accounts and takes the screenshot and reference
(`ChangeBankProof.tsx` around the switch's `SwitchBankProof`, posted to
`api/category-change/proof`, written by `submitChangeProof` in the new
`category-change-runner.ts` with a `category_change.proof_submitted` row and a
*proof received* email). No schema change: the change's own `proofOfPayment`
and `transactionNumber` carry it, and `changeProofSubmitted` reads them, as
`switchProofSubmitted` does. **Proof stops the clock** (the owner's choice, as
a switch's T6): `changeHeldUntil` drops the hold once the proof is in, so the
page, the sweep (`category-change-expiry.ts`), the seat count (`slot-holds.ts`)
and the apply (`applyCategoryChange`) keep the seat until staff validate or
cancel, or the change deadline closes it; the link of a GCash or bank change
lasts until that deadline. The row reads **FOR VALIDATION**, joins *Needs
Validation* (`proofForValidation`) and the bell (*Category change to
validate*). In the runner's *Category Payment* modal (below), the waiting card shows the
screenshot (`ProofPreview`, shared with the switch's modal), opens it in
`ProofLightbox`, and **Validate Payment** (`useValidateChange`) records the
runner's reference and keeps their screenshot (`recordChangePayment` no longer
blanks a proof when no file is sent). The online checkout now refuses a GCash
or bank change. Verified on `local-dev` on RM-7B67DB3F (a QA upgrade 5K → 1K
PAWMAKER, ₱200): the email's button, the page, *Submit My Proof*, the row, the
trail, the bell, the card's proof, the viewer and Validate (applied, screenshot
kept); then the runner, the change and the proof blob put back (the trail rows
stay). Not exercised in the browser: a hold lapsing with proof in.

**Category changes moved to their own modal (owner, 2026-10-21).** The
*Category Changes* section left *Registrant Details*, which had grown long, for
`CategoryChangesModal.tsx`, opened from the row menu the way a delivery switch's
*Delivery Payment* is: **Category Payment** while an upgrade waits for its
money (`useCategoryChanges.tsx`); while *Category Payment* is offered, *Change
Category* is not, as *Switch to …* goes while a switch waits. It carries the order and runner, the Category line
and the history, and **Validate Payment** in its footer once the runner's proof
is in (the hook moved up from `CategoryChangeHistory`, which the card and the
viewer share). The detail modal keeps only the Category line. Verified on
`local-dev` on RM-7B67DB3F: the menu item, the modal, Validate from the footer
(the modal turned into *Category Changes* at once), the detail modal without
the section; the order put back after. **The same day the two histories
became one** (owner: fewer menu items): the row menu's **History**
(`RegistrantHistoryModal.tsx`, `useRegistrantHistory.tsx`) replaces *Category
Changes* and *Switch History*, with the runner's category changes and the
receipt's pickup / delivery switches as two sections; *Category Payment* and
*Delivery Payment* stay only while a payment waits. Verified on RM-7B67DB3F:
the menu (View Details, Edit Registrant, Change Category, Switch to Delivery,
History, Delete), both sections, and a switch's read-only *View proof*.

**One delivery fee per order (owner, 2026-10-21, final; Strix vuln-0001).**
In the owner's words: "Wala dapat libreng delivery kung different transaction
or reference order. Even same address, kung magkaibang transaction or
reference order, separate ang bayad sa delivery fee. Ang pwede lang
magsabay-sabay sa iisang delivery ay kung group registration yun." A delivery
fee is charged per order (orderRef, receipt); only the runners inside one
order, a group registration, share one parcel, which they already do because a
switch moves a whole order (L2). This **retires L6** (a ₱0 ride on an address
another PAID order already ships to, `ridesOnRegistrationId`), and with it
**L10, R4** (refusing a second receipt to an address whose switch still waits
for payment) and **R5** (a host receipt going back to pickup only after its
riders). Strix scan `run-as-one-scan_4695` (vuln-0001, MEDIUM) showed why:
since Revision 3 the runner types the address on the public link, so anyone
with a switch link could type the street of a stranger's paid delivery (their
own unit and receiver in the landmark) and have the switch applied at ₱0,
learn the stranger's order reference from the email and "Ships with RM-…", and
block the stranger's own switch back to pickup through R5. Fixed at the root:
`quoteLogisticsChange` takes no other order (`existing`, `paidParcels` and the
quote's `ridesOnRegistrationId` are gone) and refuses two orders in one quote
(`MANY_ORDERS`); `readSwitchContext` reads only the switching order (its own
open switch for L13); `logistics-change-parcels.ts` keeps only `refsOf`; the
runner's *Confirm Details* (`confirmSwitchDetails`) can no longer apply a
switch or move an order — every tier the event delivers to is above ₱0, so it
only rewrites the figures, and refuses (409) should a quote ever come back
with nothing to pay; the store refuses a delivery with no fee the same way.
The *Ship kits* panel, *Delivery Payment*, the registrants Logistics cell and
CSV note, the client runner list and its export, and the *switched* email no
longer say "Ships with" or "Also in this parcel". Back to pickup stays free and
refunds nothing (L9), and any receipt may go back on its own. The
`LogisticsChange.ridesOnRegistrationId` column stays (no migration; the
release already carries `20261018120000_logistics_change`) and is never
written; no screen reads it, so the few riding rows on `local-dev` read as a
plain ₱0 switch in the history. `lockSwitch`'s advisory lock stays.

**Staff's payment record pins what it was judged on (2026-10-21, Strix
vuln-0002, LOW).** `recordSwitchPayment` read the switch's `fee` and
`proofOfPayment` before taking `lockSwitch`, and `applyLogisticsChange`
claimed the row on its status alone, so a runner re-quoting the address
(`confirmSwitchDetails`) or replacing the proof (`submitSwitchProof`) on the
link while staff pressed *Record payment* / *Validate Payment* could apply the
switch with `totalCharged` from the old fee (settlement then disagrees with
`fee`) or with a proof staff never saw. The apply now takes an optional
`expected` (`{ fee, proofOfPayment }`) pinned in its claim, as the online
checkout route already pins `fee`; when it moved, staff get a 409 telling
them to reload. Category changes got the same: `applyCategoryChange` takes
`expected` (`{ proofOfPayment }`) from `recordChangePayment`, and
`submitChangeProof` now judges `payable` and reads the proof it replaces under
`lockChange`. The webhook and `settleSwitchOnline` / `settleChangeOnline` pass
nothing and are unchanged.

The decisions in full, as the owner accepted them (L1–L14, before Revision 1;
L6 and L10 were retired on 2026-10-21, above):
**L1** staff only, started by staff like a category change; runner
self-service is out of scope. **L2** a switch moves a whole order (logistics
is an order-level fact); a group ships to one address (the option to ship to
each runner's home was removed on 2026-10-20, at checkout and here). **L3** PAID orders only; a
PENDING bank transfer or an unpaid checkout cannot switch; a complimentary
order can, and pays the fee. **L4** the receipt is never edited: on apply the
order's `logisticsMethod`, `deliveryZone`, `deliveryAddress` and
`deliverySplit` move, its `deliveryFee`, `totalAmount` and other amounts
stay, and the money lives on the `LogisticsChange` row. **L5** staff never type
a fee: it is computed from the address with the checkout's own functions;
with the event's province unknown, staff pick the zone; an address in a zone
the event does not deliver to is refused. **L6** (retired 2026-10-21 for one fee per order, above) shipping was charged
per parcel, not per receipt: an address that already received a PAID delivery
in the event rode on it at ₱0 and recorded the order it rode on. **L7** no Run As One fee in v1:
the delivery fee is the whole price, PayMongo's transaction fee on top when
online; a configurable fee could come later like `categoryChangeFee`
(`ON_HOLD.md`). **L8** the fee is the organizer's, added to what it is owed
like a checkout delivery fee; the transaction fee is PayMongo's. **L9**
delivery → pickup is allowed, at once and at ₱0, with no refund (staff may
refund by hand outside the app). **L10** (retired with L6) a parcel others rode on could not be reversed
alone. **L11** a per-event
deadline, `Event.logisticsChangeUntil`, null meaning 7 days before race day,
00:00 Manila; after it the action is hidden and the routes refuse. **L12** an
awaiting switch waits with an upgrade's windows (`changeHoldUntil`: hours
online, days by bank), never past the deadline, then expires and the order
stays pickup; no seat is held. **L13** one `AWAITING_PAYMENT` switch per
order; a category change on the same order is independent. **L14** out of
scope for v1: runner self-service, switching some runners of a group order,
changing only the address of an order already on delivery, refunds on a
reverse switch, and kit release or shipment tracking.

**Category changes (2026-10-18, on `dev`, not released; `CATEGORY_CHANGE_PLAN.md`
Sessions 1–4, `e7e091f`, `f0907f5`, `9d141f5` — the plan is deleted (it lived
in the git-ignored `docs/plans/`, so it is not in history); every decision is
below and what is open is in `ON_HOLD.md`).** Staff with
`registration:edit` move a runner on a PAID order to another category from the
registrants row menu (*Change Category*). The move is its own `CategoryChange`
row with every figure snapshotted (§4); an upgrade waits for its payment — a
PayMongo link (`/pay/change/[token]`) or a GCash/bank payment staff record,
whichever way the entry was paid —
and holds a seat in the new category while it waits; downgrades are on hold
(below), their refund flow built but not offered;
every step has an audit row and the runner an email. Remittances, the client
payout summary, both runner lists and both exports show the change (§5
`settlement.ts`, §6). Migration `20261018090000_category_change` is the only
one; it is in `ON_HOLD.md`'s release steps. Settlement was verified on
`local-dev`'s QA event `qa-virtual-run-test`: two orders (₱1,500) and nine
moved changes — a lateral move, a NO_REFUND downgrade with and without a ₱50
fee, a REFUND_DIFFERENCE downgrade refunded (₱150) and one still to refund
(₱250, ₱50 fee kept), upgrades paid by QR Ph (test mode and a signed webhook)
and by GCash recorded, one with a ₱50 fee — read collected ₱2,362.19 =
platform and change fees ₱150 + processing ₱12.19 + owed ₱2,200, the same on
`/admin/remittances`, the race's breakdown and the race page's payout summary
(seen as the owner, who reads the client's page; no client viewer was signed
in). Not seen: a real PayMongo webhook delivery for an upgrade (none reaches
localhost) and the real cron route expiring one. Decisions (the plan's D1–D13
and the owner's changes after it):
**D1** a change is its own row; the original order and receipt are never
edited, and settlement adds the change as its own line. **D2** staff-initiated
only; runner self-service is Phase 2 (`ON_HOLD.md`). **D3** the basis (what the
runner paid for the entry) is `promoPrice ?? fromCategory.price` less the
runner's even share of an order-level deduction (`isPricedIn` false); an
order-level discount or a ₱0 order marks the quote *estimated*, and staff may
override the basis with a required reason, logged. **D4** the new category is
charged at its list price, never a running sale, and spends no promo seat.
**D5** the downgrade refund is per event, `NO_REFUND` (default) or
`REFUND_DIFFERENCE`, paid by hand and recorded. **D6** the change fee is per
event, ₱0 default, and Run As One's — counted with platform fees on every
moved change, paid or not (Session 4: on a downgrade it comes out of money the
order line counted as the organizer's, so owed falls by it). **D7** *Kit
changed* with the inclusions that differ, wherever staff and the client see
the category, and in the exports; only when the two kits differ, measured
from the first move to the last. **D8** one formula: `amount = (toPrice −
basis) + changeFee`; above zero waits for payment, at or below zero applies at
once, refunding `−amount` under REFUND_DIFFERENCE and nothing under
NO_REFUND. **D9** PAID orders only. **D10** at most one open
(`AWAITING_PAYMENT`) change per runner. **D11** an awaiting upgrade holds a
seat in its target (`slot-holds.ts`); the runner keeps the old one until it
applies. **D12** a deadline per event, `categoryChangeUntil`; null means
changes close 00:00 Manila on race day (confirmed by the owner); every open
change expires at it; a runner with a race result (matched by name) cannot
move. **D13** the transaction fee on an online upgrade is the runner's, on top,
as at checkout; a bank or outside-GCash payment carries none. **Payment
follows the entry (owner, 2026-10-18):** an upgrade is paid the way the
registration was — online stays online (tracked by PayMongo, no hand check),
bank stays bank; free orders may use any. While it waits, the registrant's
status reads **BALANCE DUE** instead of PAID (display only; the order stays
PAID). The *Runner paid a different amount?* field stays, without its
explanation paragraph. **Downgrades are on hold (owner, same day):**
`DOWNGRADES_ON_HOLD` (`category-change-settings.ts`) — a change whose quote direction is
DOWNGRADE is disabled in the modal and refused by `createCategoryChange`; the
event form hides the refund policy. See `ON_HOLD.md`. **promoPrice:**
applying a change sets `Runner.promoPrice` to null in the same transaction —
the only reader on a paid runner is `releaseRedemption` after staff move the
order PAID → PENDING and cancel it, where a kept snapshot would hand back a
seat in the *new* category's sale; the figure survives as `basis`.

**Virtual runs, Phase A (2026-10-17, on `dev`, not released).** An admin
picks **Virtual Run** at the top of the normal Create Event form and fills a
run window instead of a race day and venue; everything else — categories,
price, logistics (pickup and delivery unchanged), payment, promos, results
upload, certificates — is the same event. New `Event.format` and
`Event.virtualEndDate` (`lib/event-format.ts`, §4, §5). A virtual run is
upcoming and open through the last day of its window and finished after it
(`lib/event-schedule.ts`). Decisions, from `VIRTUAL_RUN_PLAN.md`: **D1**
revise the existing form, no separate flow; **D2** `format` is its own axis,
not a third `eventType`; **D3** one Create Event button, format cards first,
default On-site; **D4** `date` is the window's start, `virtualEndDate` its
end, required when virtual; **D5** logistics unchanged, `LogisticsPanel`
untouched; **D6** venue (saved as *Virtual*), times and pacers hidden; **D7**
format locked once the event has a registration; **D8** Phase A only —
**Phase B** (runner submission of a GPS screenshot and time, an admin
validation queue, approved → `RaceResult`) is **dropped** (the owner,
2026-10-21): the site handles registration for a virtual run and nothing
more, with no runner submissions and no system of its own for a virtual run's
results. The runner-side work built for it on 2026-10-17 was never committed;
its stash, its `VirtualSubmission` table on `local-dev` and
`VIRTUAL_RUN_PHASE_B_PLAN.md` were deleted the same day. **Results are switched off for a virtual run too** (the owner, the same day): no results upload, no Results workspace and no public results pages (`RESULTS_EVENTS` and `takesResults` in `lib/event-format.ts`, §5), so no e-certificate either; the e-certificate's *Oct 15–31, 2026 · Virtual* line below is left in `lib/e-certificate.ts` but no longer reachable. The only virtual run on `local-dev` (`pink-run-2026-virtual`) had no results. Verified on `local-dev` with the owner's dev server: its `/results` pages redirect to `/`, the upload, *Add runner* and pacer-tag routes answer 404, it is gone from *Add Results* and its row menu and edit form lose *Manage Results* and the E-Certificate panel, while an on-site race (BizRun V2.0's results, 32KM BEYOND 21's edit form, Pink Run 2026's menu) is unchanged. `events/[slug]/page.tsx` lost its closed-sidebar panels to `ClosedSidebarPanels.tsx`, and the edit form its E-Certificate panel to `CertificatePointer.tsx` (both were split candidates). Public card, event page and wizard heading show two rows like an on-site
race — calendar icon with *Nov 1–30, 2026*, globe icon with *Virtual · Run
anywhere* (the owner's call, 2026-10-17, after one combined line read badly); confirmation emails say *Run
Window* and *Where* instead of Date and Location. Both registration
wizards' sidebar heading (`WizardEventHeader`, split out of the two wizards
on 2026-10-17) prints the same window line and no venue. The owner then
chose (2026-10-17) that the e-certificate prints the window — *Oct 15–31,
2026 · Virtual* — and that a virtual run calls kit pick-up *Kit Pickup*
(`pickupLabel` in `lib/pickup.ts`: event page, both wizards' pick-up card and
the delivery refusals); on-site events still say *On-site Pickup*.
**Release:** migration `20261017120000_event_format` (additive, defaults
every existing event to on-site) must run before the code ships; the local
dev server must be restarted after it, because a running one keeps the old
Prisma client and `/events` errors on the new `where`. Checked on `local-dev`
2026-10-17 in the browser: a virtual run created from Create Event (window
Oct 15–31) saved as a draft with location *Virtual* and no times, showed
*Virtual* and *Oct 15–31, 2026* on the events table with no *Pacers* item,
and once published listed on `/events` and its page as open although its
first day had passed; shortening the window to end yesterday took it off
`/events` and its page said the run had ended. A format change on an event
with registrations answered 400 and the edit form showed the lock; on-site
Create still asks for date, venue and times. The test event,
`qa-virtual-run-test`, is still on `local-dev`, its window now Oct 15–31
so its register page opens; both wizards were checked on it (the bank-transfer
one by switching its form for the check and back), and the on-site
`32km-beyond-21` and `run-and-reachout-2026` headings still show one day. Its
event page reads *Kit Pickup Available*, `32km-beyond-21` still *On-site
Pickup Available*; the two certificates were rendered with
`buildCertificatePdf` and read back. The wizards' step-2 pick-up card was
checked through `pickupLabel` only, not by filling step 1 in the browser.

**Event publishing: draft, publish and scheduled publish (2026-10-17, on
`dev`, not released).** Creating an event no longer puts it on the site: it
starts as a **draft** unless the create form's new Publishing panel says
*Publish Now* or schedules it. One column, `Event.publishAt`
(`lib/event-visibility.ts`, §5). A scheduled event goes live by itself — the
public reads compare against the clock, there is no cron. The events table
gains *Draft* / *Scheduled · Goes live …* badges and a **Publish Event** row item with its
modal; staff can preview an unpublished event page, nobody can register for
one. Decisions, from `EVENT_PUBLISH_PLAN.md`: **D1** one nullable instant for
all three states; **D2** read-time, not cron; **D3** the migration stamps
every existing event published at its `createdAt`; **D4** a draft still needs
every field a published event needs — Publish only changes visibility; **D5**
back to draft only while the event has no registration (409 otherwise);
**D6** a results-only race is published on creation; **D7** client viewers do
not see drafts; **D8** a publish time after a still-future `registrationOpensAt`
is refused on create, the publish route, the edit PUT and the opening PATCH
(an opening already past never conflicts: sign-ups start on publish), and
checkout re-reads `publishAt` under its event lock so an order and a
back-to-draft cannot both land; **D9** staff preview on the event page
only. Both event forms now end with one **Publishing & Sign-ups** panel asking
the two "when" questions in order, with a plain sentence of what runners will
see (§6); Registration Opening left *Registration & Fees* — kept, not removed,
because it is the only way to list a race as a teaser before sign-ups open.
**Not done:** the edit form only shows the publish state (changing it is the
row menu's job). **Release:**
migration `20261017090000_event_publish_at` must run before the code ships.
`migrate deploy` runs its backfill once, so an event the old code creates
between the migration and the deploy going Ready stays a hidden draft. Create
no events in that window, or right after Ready run
`UPDATE "Event" SET "publishAt" = "createdAt" WHERE "publishAt" IS NULL AND "createdAt" < '<Ready time, UTC>'`
on production (`npx prisma db execute --stdin`); the bound keeps real drafts
made by the new code as drafts. Checked on `local-dev`
2026-10-17 in the browser: a draft is the same 404 as a missing slug on its
page and `/register`, absent from `/events`, refused by checkout (*Event not
found*) and by promo lookup; staff see the preview line; a publish scheduled
90 seconds ahead appeared on `/events` by itself; back-to-draft on a race with
registrants answered 409; every change is on Activity. **Client viewer hiding
(D7) was not exercised** — no viewer session was signed in.

**Move to Results switch removed (2026-10-15, on `dev`, not released).** The
owner's call, so staff follow one flow: a race is Events or Results from the
form that created it (`/admin/events/new` or `/admin/results/new`) and never
moves. The edit form lost `ResultsOnlyPanel`, and the event PUT ignores
`resultsOnly` in the body and keeps the stored value (the D3 registration
guard went with it, since nothing can flip the column now). A race made in
the wrong place is recreated in the right one. Production still has the
switch until this is promoted, so the 3 existing races must be moved there
first (`ON_HOLD.md`). No migration.

**Combinable promotions (2026-10-15, on `dev`, not released; migration
`20261015090000_combinable_promos`, applied to `local-dev`).** The marketing
form has a **Combine with other promotions** switch (`AdminSwitch`, `PromoCode.combinable`,
off by default; the table and cards say "Combines with other promotions").
When a price promotion (`CATEGORY_PRICE`, `PERCENTAGE`, `FIXED`) and a
`BUY_X_GET_Y` deal are **both** ticked and both qualify, one order gets both:
the early bird prices every runner, then the deal frees the cheapest at their
sale price — six on a ₱1,200 10K with a ₱900 early bird and "5+1 FREE" pay
5 × ₱900 (owner's example, Run and Reachout 2026). Only that pairing exists
(owner's call); two price promotions still never stack. Rules in
`promo-winner.ts` (§5); stored as `Registration.combinedPromoCode` /
`combinedDiscountAmount` beside `promoCode`, with `discountAmount` still the
whole discount. Both wizards print a line per promotion; the receipt email
prints the deal as its own `Discount (…)` row; expiry, cancel and failed
checkouts hand both redemptions back; each promotion's *Given* counts its own
share. **Verified** by `scripts/check-combined-promos.ts` (31 checks), the
typecheck, `resolveDiscount` against `local-dev` (₱2,249 off six 10K runners:
₱900 early bird + ₱1,349 free runner) and the bank-transfer wizard on
`local-dev` `run-and-reachout-2026` (five runners: early bird only, ₱6,945;
six: both lines, "Free: Runner 6", ₱6,985; Add Another Runner stops at six).
There, 🐦 EARLY BIRD RATES EXTENDED and 5+1 FREE are left combinable. The
marketing table's "Combines with other promotions" line and the form's switch
were seen on `local-dev` (toggled, not saved; `promoTermsFromInput` was checked
by script). **Not walked**: saving a promotion with it, a placed order, and the
receipt email.

**Client subdomains, Batch 4 and the site icon (2026-10-14, on `dev`, not
released; `CLIENT_SUBDOMAIN_PLAN.md`, deleted 2026-10-14, all five batches
landed).** Pre-deploy QA passed on 2026-10-13: build, a review of
`origin/main..dev`, and the plan's whole checklist on `local-dev` (root
redirect; filtering on both lists, results-only races on `/results` only;
cross-host moves on every event and result page, `[bib]` included, query
kept; main cards opening on the subdomain; `/admin`, login, reset, invite,
two-factor and forgot-password sent to the main host; unknown labels to main;
a forged `x-rao-site` ignored; no horizontal scroll at 375px). **A no-client
event moving to main was never walked**: every `local-dev` event has a
client (`ON_HOLD.md` §13). The review's fixes: in production a new subdomain
is refused on save until `https://<label>.runasone.ph/` answers with the
proxy's 307 (so a subdomain saved before its DNS cannot take a client's races
offline); an unknown or archived label keeps its path and query on the way to
main; `/pay/[token]` calls `ensureEventHost`, so it wears its own order's
branding. **Site icon** (owner, 2026-10-14, after the logo stretched as a
favicon): migration `20261014014104_client_site_icon` adds
`Client.faviconUrl`, a square upload (Site & branding refuses a non-square
picture before uploading) used as a client site's tab and Apple icon; null
keeps Run As One's mark, and the logo is never used. To make that possible
`icon.svg`, `favicon.ico` and `apple-icon.png` moved from `app/` to `public/`
and are declared by the root layout's `generateMetadata` (§9). CRC's site
icon is the "CRC" letters cropped from its own logo. The Hero Image field
spans the panel's full width. Release and DNS steps: `ON_HOLD.md`, top.

The plan's decisions (owner, 2026-10-06), which code and docs cite by number:

| # | Decision |
| --- | --- |
| D1 | No home page of its own: a subdomain's `/` redirects to its `/events`, filtered to the client. |
| D2 | Same navbar (Events, Results); the logo is the client's and links to `/events`. |
| D3 | Registration and payment stay on the subdomain: register, pay, confirmation. |
| D4 | A client event opened on `runasone.ph` goes to the client's subdomain; a no-client event stays on main. |
| D5 | Results likewise: the subdomain's `/results` lists only the client's; a client's `runasone.ph/results/[slug]` redirects to its subdomain; main `/results` lists everything. |
| D6 | Wrong host goes where it belongs: another client's event to that client, a no-client event to main, `/admin/**` to main, an unknown or archived subdomain to main. `/privacy`, `/terms`, `/feedback` and `/pay/[token]` work on a subdomain. |
| D7 | Branding is edited by staff only (`platform:manage`) on `/admin/clients`. |
| D8 | Phase 1 branding: logo, a square site icon (added 2026-10-14), footer contacts and socials, and a hero (image, headline, tagline) on the subdomain's `/events`; `/results` gets a plain heading. |
| D9 | Subdomain footer: client logo, name, email/phone, socials; Run As One stays the contact for payment concerns; Privacy/Terms and "Powered by Run As One"; no Organizers column. |
| D10 | A client event's email links point to the client's subdomain; sender and design stay Run As One's. |
| D11 | `runasone.ph` DNS is at an outside registrar: no wildcard, each subdomain added by hand. |

How it works (the plan's §2) is in §6 "Hosts", §7 (security: the host is a
lens, never a permission) and the `site-host.ts` / `site-client.ts` rows of §5.

**Client subdomains, Batch 3 (2026-10-13, on `dev`, not released;
`CLIENT_SUBDOMAIN_PLAN.md`), payment and links on the event's site.**
`api/checkout`'s return URLs, `api/pay/[token]`'s success and cancel URLs and
the staff payment link (`issuePaymentLink`, now given the request URL rather
than an origin) are built on `eventOrigin(event, request.url)`, so a client's
runner pays and comes back on the client's subdomain. The payment-link email
is the only registration email with a link. Checked: `eventOrigin` for main,
client, other-client, no-client, archived, preview and production hosts; and
on `local-dev` (owner's go-ahead): a bank transfer on `crc` and a PayMongo
test order on `racecore` both returned to their subdomain with the
`orderRef`, PayMongo's cancel came back there too, the staff link and the
email's *Finish Payment* asked for on `localhost` pointed at `racecore`, and
that link opened on `crc` still opened a page returning to `racecore`.
Batch 4: the entry above.

**Client subdomains, Batch 2 (2026-10-13, on `dev`, not released;
`CLIENT_SUBDOMAIN_PLAN.md`), the subdomain site.** A client's subdomain now
wears its branding and lists only its races (§6, "Hosts"): the root layout
reads `getSiteClient()` and passes it to `Navbar` (client logo → `/events`)
and `Footer`, which renders `ClientSiteFooter.tsx` there (D9); `Footer` was
split into `FooterParts.tsx` first. `/events` filters by client under
`ClientSiteHero.tsx` (D8); `/results` filters by client, results-only races
included. The five event and result pages call `ensureEventHost` and set
`alternates.canonical` on the event's own site; main-site cards link client
races straight to their subdomain. Layout metadata is host-aware (client
name in the title, `metadataBase` on the client's origin). On `local-dev`,
CRC is `crc` and RaceCore `racecore`. Next: Batch 3 (checkout return URLs,
pay links and emails on `eventOrigin`).

**Client subdomains, Batch 1 (2026-10-13, on `dev`, not released;
`CLIENT_SUBDOMAIN_PLAN.md`), data and plumbing, no public change.**
Migration `20261013090000_client_site_branding` adds `Client.subdomain`
(unique) and the site's branding columns (§4) — **production needs it before
this ships**. New modules `site-host.ts` (which host is which, the subdomain
rule, `eventOrigin`), `site-client.ts` (`getSiteClient`, `ensureEventHost`,
not yet called by any page) and `client-branding.ts` (§5). `src/proxy.ts` now
runs on every page: it forwards `x-rao-site` / `x-rao-url` (stripping the
browser's), sends a subdomain's `/` to `/events` and its `/admin/**` to the
main host before the session check; the admin check itself is unchanged (§7).
`/admin/clients`' panel gained **Site & branding** (subdomain with the live
link and the DNS note, logo and hero uploads through `/api/upload`
`folder: clients`, headline, tagline, public email / phone, socials), saved by
`PATCH /api/admin/clients/[id]` `{ branding }` and audit-logged as
`client.branding.changed`. `ClientsClient.tsx` gave its invite / reset /
archive handlers to `useClientActions.ts` first. Next: Batch 2, the
subdomain site itself.

**Service inquiry, Batch 4 (2026-10-13, on `dev`, not released;
`SERVICE_INQUIRY_PLAN.md`), the staff side.** `clients/ApplicationPanel.tsx`
was split first with no behavior change (`application-rows.ts`,
`useApplicationDialog.ts`, `SignInsSection.tsx`, `ApplicationAnswers.tsx`,
`ApplicationSection.tsx`), and `ClientsClient.tsx` gave its moves to
`client-actions.tsx`. **The services read in their groups**, an Online line
and a Race day line (`servicesByGroup`, §5). The panel's footer says **No
sign-in needed** beside Send invite when the application did not choose
Online Registration (`signInComing`, the thank-you panel's rule; Send invite
still works), and offers **Add Results** for a Results application, opening
`/admin/results/new?client=<id>` on Results only with the client linked and
its first event's name, location and (if today or past, R6) date filled in.
The page honours `?client=` only for `platform:manage` and a live client;
otherwise it opens as before. Verified on `local-dev` with the owner signed
in, including 375px; the refusal for an actor without `platform:manage` was
not exercised (no such account there), nor was Save. Test row
`batch4-results@example.test` left in `local-dev`. With this, every batch of
the plan has landed.

**Service inquiry, Batch 3 (2026-10-13, on `dev`, not released;
`SERVICE_INQUIRY_PLAN.md`).** The form is titled **"Inquire About Our
Services"** (heading and metadata title: `register/page.tsx` is now a server
half over `RegisterClient.tsx`), and the Footer and sign-in links read **"Our
Services"**; the URL is unchanged. The subtitle, step blurbs, services
question, event label, consent line and two refusal messages read as an
inquiry for any service, with no price or date promised. **The thank-you panel
follows the services** (`signInComing` in `lib/organizer-application.ts`):
with Online Registration its third step is the sign-in, described as a view
of the race's registrations and results that our team runs; without it, "No
sign-in needed". **A duplicate address** is refused under Email with
`ALREADY_APPLIED_MESSAGE` (route and form share it) and the form draws
`ReachUs.tsx` under it: the saved contact email and any saved social links.
**`POST /api/auth/register` is throttled**: `APPLICATION_RULE`, 5 every 10
minutes per address, 429 with a plain `error` the form shows in its banner.
Checked on `local-dev` (by hand through the form): a registration
application's panel and a results-and-timing one's; the duplicate refusal
returning to step 2 with the email link (no social links are saved on
`local-dev`, so that branch was not seen rendered); the new labels in the
Footer and on login; a burst of posts refused on the sixth with the banner
shown, after hand submissions went through; the form at 375px with no
horizontal scroll (the thank-you panel was not re-checked at 375px, since the
throttle was then closed). Build clean; lint adds nothing. Test rows
`batch3-registration@example.test` and `batch3-timing@example.test` were left
in `local-dev`. No migration. `/admin/clients` does not read `signInComing`
yet: that is Batch 4.

**Service inquiry, Batch 2 (2026-10-13, on `dev`, not released;
`SERVICE_INQUIRY_PLAN.md`).** The services question offers every service Run
As One sells, in three groups. **Online**: Online Registration (`REGISTRATION`,
relabelled from "Registration System") and Results and E-Certificates.
**Race day**, fulfilled through suppliers: Race Timing, Race Bib Production,
Race Kit Fulfilment (`TIMING`, `BIB_PRODUCTION`, `KIT_FULFILLMENT`). Not Sure
Yet still clears the others. **Coming soon**: Custom Website, Kit Claiming
System, Email Blast, Chip Check (`COMING_SOON_SERVICES`; Chip Check is a scan
station where runners see their details from their bib chip, moved here by the
owner until it is offered),
shown greyed with a tag and not tickable; `servicesOf` drops them like any
unknown code, so the route never stores one. Old codes are unchanged, so
stored applications read as before. The page title, subtitle, step blurb and
thank-you panel were left to Batch 3 (above). **Custom Website** (`WEBSITE`)
went on offer on 2026-10-14 by the owner's call: it moved out of
`COMING_SOON_SERVICES` into `ORGANIZER_SERVICES` under **Online**, after
Results, so it is now tickable and stored.
Checked on `local-dev`: Timing + Bibs (by hand and posted) stored as those two
codes, Not Sure Yet plus others stored as `NOT_SURE`, Coming soon and unknown
codes dropped (Coming soon alone is refused as "choose at least one"), 375px
with no horizontal scroll. `/admin/clients` was not opened (no staff sign-in
in the browser); its `organizerServiceLabel` was checked directly. Test rows
`batch2-*@example.test` were left in `local-dev`. No migration.

**Service inquiry, Batch 1 (2026-10-13, on `dev`, not released;
`SERVICE_INQUIRY_PLAN.md`).** A split with no behavior change, so Batches 2–4
land in small files. `/admin/register` is now a frame (`page.tsx`) over
`apply-steps.ts` (the steps, their fields, the form's shape),
`useApplicationForm.ts` (the per-step checks and the post), one component per
step (`OrganizationStep`, `ContactStep`, `EventStep`), `ServicesQuestion` and
`ThankYouPanel`. The four vocabularies, their copy, `servicesOf` and the label
helpers moved from `lib/organizer-application.ts` to
`lib/organizer-vocabulary.ts`; the limits and `readOrganizerApplication` stayed.
Checked on `local-dev`: the same application sent before and after the split
gave the same request body and the same `Client` row, and each step's markup
was unchanged. No migration.

**Checkout return URLs (2026-10-13, on `dev`, not released;
`CLIENT_SUBDOMAIN_PLAN.md` Batch 0).** `POST /api/checkout` builds PayMongo's
success and cancel URLs itself, from the request origin and the event's slug,
and ignores any `successUrl`/`cancelUrl` in the body. Before, a free order
returned the posted `successUrl` as its `checkout_url`: an open redirect (§7).
No migration.

**Login convenience, Batch 1 (2026-10-11, on `dev`, not released;
`LOGIN_UX_PLAN.md`).** The sign-in page has a reveal button (the shared
`admin/PasswordField.tsx`), password-manager autocomplete, the new wording
("Sign in", for staff and client organizations), and returns to the page that
sent the person there (`?next=`, `lib/next-path.ts`); a signed-in person who
opens it goes on to the dashboard. `/api/auth/login` is throttled per address
and per email and answers in even time (§7). No migration.

**Login convenience, Batch 2 — forgot password (2026-10-11, on `dev`, not
released; `LOGIN_UX_PLAN.md`).** *Forgot password?* on the sign-in page leads
to `/admin/forgot-password`; the owner, staff and client viewers get a link
(60 minutes, once) at `/admin/reset-password/[token]`, choose a new password,
every session ends, and they sign in again under a "Password updated" banner;
a "password changed" email follows. Every address gets the same answer
(§7). Migration `20261011083751_password_reset` (one small table), applied to
`local-dev` only.

**Login convenience, Batch 3 — Google sign-in (2026-10-11, on `dev`, not
released; `LOGIN_UX_PLAN.md`).** *Continue with Google* on the sign-in page
signs in staff and client viewers whose account already exists, linking the
Google account on first use (`StaffAccount.googleSub`); the owner keeps
password-only sign-in (D5). Settings › Security shows the link and *Unlink
Google*. Both doors share `lib/sign-in.ts`. **The owner asked for this on
2026-10-11**, reversing the "no SSO" call of `STAFF_ACCESS_PLAN.md`. The
button stays hidden until `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are
set (they are, in the local `.env`, as of 2026-10-12); the round trip through
Google was checked on localhost with a real client viewer's Gmail.
Migration `20261011120000_staff_google_sub` (one nullable column), applied to
`local-dev` only.

**Login convenience, Batch 4 — "Keep me signed in" (2026-10-12, on `dev`, not
released; `LOGIN_UX_PLAN.md`).** An opt-in box on the sign-in page makes the
session 30 days instead of one, for the password form and the Google button
alike; a profile edit or password change keeps the length chosen. Revocation
is unchanged, since `getActor()` checks every request (§7). Built before 2FA
by the owner's call. No migration.

**Two-step sign-in, all 4 batches (2026-10-12, on `dev`, not released;
`TWO_FACTOR_PLAN.md`).** Batch 1 laid the ground: migration
`20261012025827_two_factor` (applied to `local-dev` only), `secret-box.ts`,
`totp.ts`, `two-factor.ts`, `qrcode`. Batch 2: Settings › Security has a
**Two-step Sign-in** panel for everyone — turn on with an authenticator app
(QR or typed key, then a code), ten recovery codes shown once, new recovery
codes, and turn off with password and code (which emails the person). Turning
it on or off signs out every other device. Batch 3: **sign-in asks for the
code** — after the password and after Google (D2), on `/admin/two-factor`,
with a recovery code as the fallback; the account is checked again when the
code arrives, five wrong codes send the person back to sign in, and the
sign-in row records `twoFactor`. Batch 4: an owner or admin **resets
someone's two-step sign-in** for a lost phone — a team member from the Team
page's row menu, a client viewer from the client's Sign-ins — which signs the
person out everywhere and emails them; a *Two-step on* chip shows who has it.
Nobody resets the owner's in the app (runbook in `ON_HOLD.md` §2). Making it
required (D7) stays on hold. Needs `TOTP_ENCRYPTION_KEY` in Vercel (Production + Preview); without it
the panel stays hidden.

**Bank transfers expire, failed orders keep no slip (2026-10-13, on `dev`, not
released; owner's rulings on Strix vuln-0003 of run a8b3 and vuln-0001 of run
fca9).** An unverified bank transfer now stops holding its slot after
`BANK_TRANSFER_EXPIRY_DAYS` (7) — before, a script could fill a capped race
with junk slips through `/api/checkout/manual` for good. It stays on the
registrants screen as `EXPIRED`, with no email to anyone; the detail modal
gives a pending transfer's *verify by* date, and **Validate Payment is still
offered on an expired transfer**, taking a slot back only if the race has room
(the status route now runs `reserveSlots` on any move into PAID or PENDING
from a status that holds no slot — `EXPIRED`, `CANCELLED` or `REFUNDED`, online
orders included; Strix vuln-0001 of run 9cda found CANCELLED/REFUNDED → PAID
skipping the count). The promo is not spent again on such a reinstate. And a slip
whose order then fails to save (slots ran out, promo used up, results only, a
database error) is **deleted on a Vercel deployment and kept, logged, on a
developer's machine**, because the private store is production's. No
migration.

**`LOGIN_UX_PLAN.md` and `TWO_FACTOR_PLAN.md` are deleted** (2026-10-12, every
batch landed). Both were gitignored and never committed, so neither can be
read back from git. What they left undone is in `ON_HOLD.md` §2 and §12. The
code and the other guide files still cite their decisions by number; this is
what each number settled:

- **`LOGIN_UX_PLAN.md`.** D1: the page reads "Sign in", for staff and client
  organizations, with the apply link in its footer. D2: a reset link lasts 60
  minutes, works once, and a newer request kills older ones. D3: a reset
  signs nobody in; the person signs in again under a banner. D4: an invited
  account that never chose a password gets no link and the same answer as
  everyone. D5: **no Google sign-in for the owner**, so `Organizer` has no
  `googleSub`. D6: Google on the invite page was left out (on hold). D7: Google
  can be unlinked from Settings › Security, with the password. D8: "Keep me
  signed in" is opt-in and lasts 30 days; the default stays one day.
- **`TWO_FACTOR_PLAN.md`.** D1: optional, per account, for everyone. D2: both
  doors (password and Google) ask the code. D3: ten one-use `xxxx-xxxx`
  recovery codes, stored as bcrypt hashes, shown once. D4: owners and admins
  (`team:manage`) reset a member's or a client viewer's; **nobody resets the
  owner's in the app** (the runbook is in `ON_HOLD.md` §2). D5: no "remember
  this device". D6: turning it off needs the password and a code. D7: making it
  required waits a race season (on hold). D8: the `qrcode` package for the QR,
  the TOTP maths on Node's `crypto`. D9: turning it on or off ends every other
  session. D10: an email only when it is turned off or reset by an admin. D11:
  the screens say "Two-step sign-in", never "2FA".

**`SERVICE_INQUIRY_PLAN.md` is deleted** (2026-10-13, all four batches
landed, entries above). It was gitignored and never committed. Nothing was
left undone, so nothing went to `ON_HOLD.md`. The code and guide cite it by
batch and by number; this is what each number settled:

- **S1.** The services offered, modelled on myrunti.me/services plus what the
  app does. **Online:** Online Registration (`REGISTRATION`), Results and
  E-Certificates (`RESULTS`). **Race day:** Race Timing (`TIMING`), Race Bib
  Production (`BIB_PRODUCTION`), Race Kit Fulfilment (`KIT_FULFILLMENT`).
  **Coming soon:** Custom Website (`WEBSITE`), Kit Claiming System
  (`KIT_CLAIMING`), Email Blast (`EMAIL_BLAST`). **Not Sure Yet**
  (`NOT_SURE`) clears the others. Existing codes kept their values, so stored
  applications read the same; `Client.services` is a `String[]`, so no
  migration. **Chip Check** (`CHIP_CHECK`) was first offered under Race day
  and moved to Coming soon after Batch 2 by the owner's call: it is a scan
  station (a runner scans their bib chip and their details show on a screen,
  a photo moment and a check that each bib went to the right runner), not a
  U-turn mat, and it does not depend on Race Timing. **Custom Website**
  (`WEBSITE`) went the other way on 2026-10-14, by the owner's call: out of
  Coming soon and on offer under Online, after Results.
- **S2.** Race-day services are fulfilled through suppliers, so the form is an
  inquiry, not an order: it promises a reply, never a price or a date.
- **S3.** One application per email stays. The refusal sends the applicant to
  Run As One's contact email and social links from the settings, never a
  hard-coded address.
- **S4.** The same three steps (Organization → Contact → Your event); only the
  services question and the copy changed.
- **S5.** No sign-in for a client who did not choose Online Registration. The
  thank-you panel says so, and `/admin/clients` shows *No sign-in needed*
  beside Send invite. **Send invite stays available and keeps its primary
  tone** (the owner confirmed this after Batch 4, rather than hiding or
  demoting it), because a client may later want registration.
- **O1.** A Coming soon service cannot be ticked: greyed, with a "Coming soon"
  tag.
- **O2.** The form is titled **"Inquire About Our Services"**; the Footer and
  sign-in links read **"Our Services"**; the URL stays `/admin/register`.
  "Work with Run As One" was rejected because a client **hires** Run As One and
  only views its dashboard (*Client Viewer*), so every line reads as an
  inquiry for a service, never a partnership or a self-serve tool.
- **Batch 4's link is named "Add Results"**, after the page it opens, not the
  plan's "Create Results".

**Results row actions, all 5 batches (2026-10-11, on `dev`, not released;
`RESULTS_ROW_ACTIONS_PLAN.md`).** Batch 1 (`9d842c3`) split the workspace's
results table and moved the ranking into `results-ranking.ts`. **Batch 2
(`01d2b1e`): pacer tags.** On a
results-only race, staff with `results:manage` mark a finisher as a pacer from
their row (*Mark as pacer*, optional pace group), change the group, or remove
the tag; a tag is a `ResultPacer` keyed by bib (migration
`20261011062955_result_pacer`, applied to `local-dev` only), so it holds
through a re-upload, and every page that prints a rank follows through
`pacerLookupForEvent`. A pacer from a code reads *Pacer · from Events* with no
tag item. Pacer setup under Events is unchanged. **Batch 3 (uncommitted):
*Edit details*.** Every runner's row, on any race under Results, opens a form
for name, bib, gender, category, status and chip / gun time
(`PATCH results/[resultId]`); the whole race is re-ranked in the same
transaction, a tag follows a changed bib, and the row is marked `editedAt`
(migration `20261011064837_result_edited_at`, `local-dev` only), wears
*Edited*, and is counted in the re-upload's warning. **Status (owner's Q1):**
a DNF, DNS or DQ row keeps its row and time, reads "-", and the finishers
behind move up (`rankResults` now counts finishers only); its public page
shows the status instead of FINISHER and has no certificate. **Batch 4
(uncommitted): *Add runner*.** Beside *Upload results*, staff with
`results:manage` add one finisher the sheet left out (`POST results`), with
the same form and checks as *Edit details*; the race is re-ranked, and the row
is stamped `editedAt` (equal to its `createdAt`), so it wears *Added*
(*Edited* once corrected) and the re-upload warns it will be replaced. No migration. **Batch 5 (uncommitted): delete.** Every row's menu
ends with *Delete result*, and the table's checkboxes delete in bulk (*Delete
Selected* from `lg` up, the bulk bar below), through `DELETE results`; asks
first, removes any pacer tag on those bibs, re-ranks the race, and names each
runner on the trail. No migration.

**Results menu, all 4 batches (2026-10-09, on `dev`, not released).** The
sidebar has **Results** under Races, and `/admin/results` lists every
results-only event and every normal event with results, with a *Registered
here* / *Results only* badge, finishers, certificate (Custom/Default) and
client; its row menu opens the results, the public page, the edit form, and
deletes a results-only race. **Batch 2:** one race's results live at
`/admin/results/[id]` (the old `/admin/events/[id]/results` 308-redirects; the
upload API stayed). With no results it is a three-step create layout —
read-only Details, Upload, E-Certificate — and with results it is Details, the
table and re-upload, and E-Certificate. **The certificate has one home**: it
is saved from the workspace through the new `PUT
/api/admin/events/[id]/certificate` (`event:edit`), the edit form shows a
line linking there and no longer sends the certificate fields, and the full
event PUT now keeps them when they are absent. Manage Results on the Events
row menu opens the workspace either way. **Batch 3:** *Add Results*
(`event:create`) opens `/admin/results/new`, which asks first whether the race
is already in the system, then shows the whole job on one page — 1. pick a
finished race without results, or fill a results-only race's short form;
2. its results file and 3. its e-certificate, both optional — saved by one
Save that names what it will save, then opens the race's workspace. The
Events table no longer lists results-only events, the create form lost its
Results only switch, and the edit form's switch now reads **Move to Results**
/ **Move back to Events** (still locked once anyone registered) and lands the
save where the race now lives — which is how the owner moves the 3 existing
races over after release (R5; the step is in `ON_HOLD.md`'s release steps).
**Batch 4:** the Events table's results-only row code went (`isResultsOnlyRow`
and its branches in the row menu, the Registrants cell and the card), since no
such row reaches it; the `EXTERNAL` state and its badge stay for the server
gates. `CertificateSettingsPanel` moved to `admin/results/[id]/`, beside its
only users. No behavior change, and no migration for the whole plan.

**Results-only events, all 6 batches (2026-10-08, on `dev`, not released).**
Batch 6: on a results-only event the uploader's Target Category offers
*Create category from sheet name* (distance guessed from the name or typed),
and the upload route creates those categories in the same transaction as the
results, refusing it on any other event; so the flow is create the event
(title, date, poster), upload the Excel, done. The route now also refuses a
row pointing at another event's category. Batch 5 split
`ResultsUploaderClient.tsx` (573 lines → modal, `results-sheet.ts`,
`SheetMappingPanel`, `TargetCategoryPicker`) with no behavior change.
Batch 4 split `EventsTableClient.tsx` (972 lines → table, `event-columns`,
`EventRowCells`, `DeleteEventModal`, `useEventRowActions`) and gave a
results-only row a menu of only Manage Results, Edit Event and Delete, a muted
"—" for Registrants and no Registrants chip on its card (removed again by
`RESULTS_NAV_PLAN.md` Batch 4, once those rows left the table). Batch 3 put a *Results only* switch at the top of the create and edit forms
(`ResultsOnlyPanel`): on, they keep only client, title, date, location,
province, an optional cover and each category's name and distance, and hide
every panel about selling an entry; on edit it is disabled once the event has
registrations. `/results` cards already fell back to a default image for an
empty cover (`EventImage`). With Batch 3 in, `dev` may be promoted; after
release, run the migration and turn the switch on for the 3 existing
results-only events (the plan's owner steps). Batch 2 split the two event forms with no
behavior change: both now build on shared panels in `admin/events/`
(`BasicInfoPanel`, `RegistrationFeesPanel`, `EventFormResultModals`,
`useEventImageUpload`, the `EventFormDraft` type in `event-form-draft.ts`),
and the edit form's API-to-draft mapping is `[id]/edit/event-edit-draft.ts`.
Batch 1: `Event.resultsOnly` (migration
`event_results_only`) marks a race whose client runs registration elsewhere:
`registrationState` answers `EXTERNAL` (badge *Results only*), both checkout
routes refuse it (400), `/` and `/events` leave it out, `/events/[slug]` is a
404 until results exist and then redirects to `/results/[slug]`, `/register`
renders no wizard, and `/admin/remittances` and client summaries skip it. The
admin API accepts the flag (PUT refuses to flip it once anyone has
registered). The working plan is `docs/plans/RESULTS_ONLY_EVENT_PLAN.md`.

**What is still open lives in `ON_HOLD.md`** at the repo root: the clean-up of
the retired test accounts and the features
the owner put on hold. Every `*_PLAN.md` cited below is finished and was deleted
on 2026-10-01 (read one with `git show 3126357:docs/archive/<NAME>_PLAN.md`). Where an entry below says "Read the plan's
Status table" or describes a batch as still to come, `ON_HOLD.md` has the
current answer.

**Every runner gives a home address on Step 1** (2026-10-01,
`RUNNER_ADDRESS_PLAN.md`, all three batches **live on production** since
2026-10-01, `main` at `e64266e`, both migrations applied): four parts per
runner in both wizards, Runner 2 onward defaulting to "Same address as Runner
1", validated and stored on each `Runner` row by both checkout routes (§5
`runner-address.ts`; migration `runner_home_address`). **Batch 2**: Step 2 delivers to Runner 1's home address with
*Change*, and a group whose addresses differ may ship each kit to its runner's
own address at one fee per distinct address (§5 `delivery-split.ts`); both
wizards' delivery state moved into `useDeliveryPlan.ts` / `DeliveryStep.tsx`.
Migration `delivery_split` (`Registration.deliverySplit`). **Batch 3**: the registrants screen shows the address (Province
column and filter, detail modal), staff edit it in the edit modal (now
`RunnerEditModal.tsx`), the CSV exports *Home Address* and *Province*, and a
split order shows each runner's own parcel and the order's parcel list (§6). No
migration. The plan's "manual entry at `/admin/register`" was not built: that
route is the organizer application, and no screen adds a runner by hand.

**A client viewer has a page per race** (2026-10-07, on `dev`, not released,
`CLIENT_RACE_PAGE_PLAN.md` — Batches 1–4): `/admin/your-events/[id]`,
opened by pressing its Overview card (**View race details and report →**) — slots per category
with *Almost full* / *Full*, registrations over time (a bar per day, per week
past 62 days, with the last 7 days and the busiest day), shirt sizes per
category, and race kits by pickup or delivery, plus **Save as PDF** of the
whole page (2026-10-08). Counts only (§5 `client-race-report.ts`); no
migration. The print portal is now shared: `admin/PrintableCopy.tsx` and
`admin/print-copy.css` serve both this page and the e-certificate guide.
**Batch 3 (2026-10-08)**: a **Payout Summary** at the foot of the page, screen
only — collected, Run As One fees, payment processing fees, paid out, still
owed, and the payouts as
day, method and amount — behind a new viewer permission `event:view-payout`
(§5 `client-payout.ts`, §7); no migration. Seen as Super Admin on local data
with no payouts recorded, so the list's rows and the *Overpaid* wording have
not been seen on screen. **Batch 4 (2026-10-08)**: a **Runners** list after
the payouts, screen only, for releasing and shipping kits — name, ref,
category, shirt size, *Paid* / *Awaiting verification*, pickup or delivery,
phone, email, home and ship-to address (no birthdate, emergency contact or
medical notes) — with search, Filters, mark / unmark and an audited **Export
to CSV**, behind a new viewer permission `event:view-runners` (§5
`client-runners.ts`, §7); no migration. The owner first ruled the list should
carry no contact details, then reversed it the same day because the client
releases and ships the kits. The Privacy page's *Who sees your data* says what
a client organization sees and that it can download it, and the legal date
(shared with the Terms) moved to October 8, 2026. Still not seen
signed in as a real client viewer (no seeded viewer account).
**Shirt sizes count garments, not runners** (2026-10-08, on `dev`, not
released, `SHIRT_COUNT_PLAN.md`): the Shirt Sizes panel, on screen and in the
PDF, lists one block per singlet or shirt named in the categories' *What's
Included*, with its pieces per size and the categories it comes with, under a
totals line by type. The per-category runner breakdown the panel used to
show is gone (owner, 2026-10-08): kits are packed from the Runners list. The
registration form is unchanged (§5 `shirt-size.ts` `wearableItems`,
`client-race-report.ts` `garments`). Staff reach the page from the Events row
menu as **Race Report**, with an *Events* breadcrumb. No migration. Seen as
Super Admin on local data; 32KM Beyond 21 has registrants in the 21K only, so
its singlet-only 5K has not been seen with runners.

**The e-certificate template guide is a dashboard page** (2026-10-07, on
`dev`, not released, `ECERT_GUIDE_PAGE_PLAN.md`): `/admin/certificate-guide`,
for everyone signed in including client viewers, with **Save as PDF** for a
designer who has no account (§6). It replaces the private claude.ai artifact,
which the owner can now delete. No migration, no API route.

**One order carries at most 20 runners** (2026-10-06, on `dev`, not released): both checkout routes refuse a longer list with a 400 and both wizards stop adding runners at 20 (§5 `order-size.ts`), so one throttled request can no longer hold a whole category. No migration.

**The Overview answers the morning question** (2026-09-23, `OVERVIEW_PLAN.md`
Batch 1, on `dev`, uncommitted): pending bank transfers as an oldest-first
queue with their age, one row per live race with its fill, the tiles and
recent orders all links, every figure counted by the database instead of in
JavaScript, and Manila dates. No migration. See §6 `/admin`.

**`FEATURES_CHECKLIST.md` and `IMPROVEMENTS_PLAN.md` are deleted.** Both were
finished — every major section of the roadmap ticked through the results and
e-certificate module, and all fourteen improvements across `IMPROVEMENTS_PLAN`'s
seven batches landed — and the decisions each recorded are settled, not open
questions a future session needs to re-derive from the file. This guide is
where that reasoning now lives (§9 and this section); the plan files themselves
added nothing once their queue was empty.

**`PROMOTIONS_PLAN.md` is finished.** All three batches have landed; like
`IMPROVEMENTS_PLAN.md` it is now kept only for the reasoning behind each and for
the decisions it records as not to be relitigated. It is no longer a queue, and
the file itself says it may be deleted.

**`MARKETING_DISCOUNTS_PLAN.md` and `PACER_DISCOUNT_PLAN.md` are open queues**
(both written 2026-09-19 from the owner's decisions). The first brings
**percentage and fixed-amount** codes back to `/admin/marketing`, with an
optional per-code category restriction (`PromoCategory`) and shared-code
limits **counted in runners**; a voucher covers one runner, the most expensive
entry. **Both batches are in (2026-09-19)**: both kinds are fully operational, including checkout runner counting, expiry restocks, and partial application messages on the wizards. Releasing it needs `npx prisma migrate deploy` against production. The second, which runs only after the first, adds
**pacer codes**: one free entry per named pacer, one category, solo orders
only, managed at `/admin/events/[id]/pacers`, and never listed in Marketing.
Staff send each code themselves, so the screen reminds them which pacers have
not been sent theirs (`codeSentAt`). A
Super-Admin-only admin-fee waiver makes such an order ₱0, and it completes as
`COMPLIMENTARY` without reaching PayMongo.
**Batches 1 and 2 of the pacer plan are in (2026-09-22)**. Batch 1: migration
`20260922100000_pacer_codes`, the `PACER` kind, the `promo:waive-fee` verb, the
`pacer.ts` / `pacer-store.ts` rules, both routes, the Pacers screen and its
*Pacers* item on the events row menu, and pacer codes excluded from
`/admin/marketing` and from `spendByCode`. **Batch 2 makes a pacer code
spendable**: `discountAmountFor` now takes off the whole entry line,
`promoCodeError` refuses a group and a wrong category by name, a pacer code
wins `bestDiscount` outright, `platformFeeAfterDiscount` applies the waiver in
all four places, and `lib/free-checkout.ts` is the ₱0 path — both wizards drop
their payment half and both checkout routes write `PAID`/`COMPLIMENTARY` at ₱0
and send the receipt instead of the acknowledgement, never touching PayMongo.
Two defects found while verifying were fixed with it: a `COMPLIMENTARY` order
would have sat in the unsent-email backlog for good (`outstandingEmail` now
knows about it), and both wizards' success screens read the stored total with
`||`, which threw a free order's ₱0 away. **Batch 3 finishes the dashboard side (2026-09-22)**: the
registrants list marks each row `isPacer` from the order's own `discountType`
snapshot and wears a blue *Pacer* chip under the status — where it explains a
PAID row with nothing collected — with a **Type → Pacers** option in the one
Filters sheet and a **Pacer** column in the CSV; the detail modal repeats the
chip, prints *Complimentary: pacer entry* under the payment method, and no
longer claims PayMongo settled a free order (`statusProvenance` now takes
`{ isBankTransfer, isComplimentary }`). A complimentary order cannot reach the
*Needs Validation* queue or the bell, which both ask for PENDING **and** bank
transfer. `settlement.ts` needed no arithmetic — a ₱0 order adds nothing to
collected and nothing to Run As One's share — and now says so in its header,
naming the breakdown's *Discounts* line as where a pacer shows. The Pacers
screen gained **"N of M pacers registered"**. **The registrants screen was split
in the same change**, from 2,571 lines to 2,017: `RegistrantDetailModal.tsx`,
`registrant-display.tsx` and `registrant-csv.ts` beside it. `dev` may be
promoted whenever the owner says. Releasing it still needs
`npx prisma migrate deploy` against production for Batch 1's migration. Each file holds its decisions,
batches and open questions; the behaviour described in §4–§7 is unchanged
until a batch lands.

**`DASHBOARD_SHELL_PLAN.md` Batch 2 is in (2026-09-23).** The dashboard's quick
jump now reaches a race by name: `GET /api/admin/search` (§6) matches event
titles behind `reachableEvents(actor, 'registration:view')` and
`DashboardQuickJump` merges the hits under an **Event registrants** heading
below the menu's own rows, each row carrying the race's day so two similar
titles are told apart. Typing "pink" and pressing Enter lands on Pink Run
2026's registrants. Verified signed in on `localhost:3000` and at 360px, where
the list has no horizontal overflow and long titles ellipsise against the date.
The palette's Batch 1 behaviour is untouched when the search is short, slow or
failing, which is the point — see §9 for the three rules that hold that, and
copy them into any other search-as-you-type screen. **Batch 3 has landed too:**
every page draws its header with `DashboardHeader`, the bell and account menu
ride in its row through context, `--dash-accessory-w` and its `ResizeObserver`
are gone, and the back arrows on the eight deep pages are breadcrumb trails
(`Events › Pink Run 2026 › Registrants`). The plan is finished.

**`GUARDIAN_CONSENT_PLAN.md` is finished — all four batches have landed**, and
the file is kept only for the owner's decisions and the reasoning behind them.
A birthdate can no longer be in the future anywhere it is written:
both wizards pick it with the custom `BirthdatePicker` (§9; Batch 2), which
cannot select a day after today in Manila, step 1 validation gives the specific message from
`lib/minor-consent.ts` and highlights the field, both checkout routes refuse it
with `participantBirthdateError`, and the admin runner edit refuses it (its
modal now picks it with `AdminDatePicker`, capped at today). **Batch 3**
asks for guardian consent: a runner 12 or under on race day gets a
*Parent/Guardian Consent* panel in their card (`register/GuardianConsent.tsx`:
name, `SelectField` relationship, a tick naming the child), step 1 validation
owes all three, both checkout routes refuse an order missing them
(`participantGuardianError`) and write `Runner.guardianName` /
`guardianRelationship` / `guardianConsentAt` through `storedGuardianConsent`.
Migration `20260919120000_runner_guardian_consent` adds the three nullable
columns — **run `npx prisma migrate deploy` against production when this is
promoted to `main`**. **Batch 4** lets organizers see it (§6, registrants):
a *Minor* chip, the Parent/Guardian Consent block in the detail modal (amber
*No guardian consent on file* for a minor without it), the printable sheet at
`/admin/events/[id]/registrants/[runnerId]/consent`, three CSV columns, an
*Age → Minors* filter, guardian fields in the runner edit (warns, never
blocks; audited as sensitive), and the guardian in both registration emails.

**The dashboard has a Dark Mode switch and a complete light theme**
(2026-09-18, on `dev`, uncommitted). The account menu's switch works and
persists (`dash_theme`, §6), and **all three batches of `LIGHT_THEME_PLAN.md`
have landed**: the palette is tokens (§9); `Admin.css`, the shared table
primitives, modals, bell and toasts read them; and every dashboard page's TSX
has been swept onto them, with brand-coloured words on the new
`--accent-*-ink` pair and status words on `--status-*`. The plan file is now
kept only for its reasoning and its list of deliberate literals. `--bg-dark` is
finally defined (the collapse knob's ring is back), the duplicate
`.action-dropdown-item` rules are merged, and the date pickers and chevrons
follow the theme. `Auth.css`'s field rules are scoped to `.auth-container`:
the dashboard loads that file through `admin/loading.tsx`, and its unscoped
`.form-input` was stripping the border off dashboard fields (it read an
undefined `--color-border`) and painting them grey on the light theme. **A
stylesheet imported anywhere under `/admin` reaches every dashboard page**, so
its generic class names must be scoped to the page they belong to. The
sign-in, register and invite pages stay dark by decision. No schema change.

**Settings is grouped into four pages** (2026-09-18, on `dev`, uncommitted):
Profile, Security, Site Settings and Your Access, listed in the account menu in
place of its single Settings row (§6). No schema change.

**Settings got its panels** (2026-09-18, on `dev`, uncommitted): profile
photo, phone for staff, email change behind the current password, sign-in
activity and the read-only role panels (§6). **Carries a migration,
`20260918100000_account_avatar`** (`avatarUrl` on Organizer and StaffAccount) —
applied to `local-dev`; **releasing it needs `npx prisma migrate deploy` against
production**, and a running `next dev` must be restarted after `prisma generate`
or every dashboard page fails on the unknown field. **What is left is tracked
in `SETTINGS_PLAN.md`**; all four batches have landed, and only 2FA
(on hold) remains.

**Social links are a setting** (2026-09-18, Settings Batch 2, on `dev`,
uncommitted): the Social Links panel on `/admin/settings`, four nullable columns
on `SiteSettings`, and a footer that shows only the channels with a saved link
(none saved → the whole "Follow the community" block is hidden). **Carries a
migration, `20260918110000_site_social_links`; releasing it needs
`npx prisma migrate deploy` against production.**
**Two-factor sign-in** was on hold then; it was built in `TWO_FACTOR_PLAN.md`
(2026-10-12).

**Everyone can sign out their other devices** (2026-09-18, Settings Batch 3, on
`dev`, uncommitted): Sign-in Activity on `/admin/settings` now shows for the
owner too, with a **Sign out other devices** button (`admin/profile/sessions`);
the owner's sessions are checked against `Organizer.sessionsValidFrom`, the
owner's sign-in is recorded (`lastLoginAt`, also on the Team table), and an
owner password change ends the owner's other sessions like a staff one does.
**Carries a migration, `20260918120000_organizer_sessions`; releasing it needs
`npx prisma migrate deploy` against production** — without it every owner
request fails on the unknown column and Run As One is locked out of its own
dashboard, so run the migration *before* promoting `dev` to `main`.

**The default platform fee is a setting** (2026-09-18, Settings Batch 4, on
`dev`, uncommitted): the Super Admin's Default Platform Fee panel on
`/admin/settings` writes `Organizer.adminFee` (no longer a dead column) through
`admin/platform-fee`, and the create-event form starts from it. It only affects
new events. **No migration.**

**The dashboard has notifications** (2026-09-18, on `dev`, uncommitted): the
header bell and its modal (§6), fed by `notification-store.ts` (§5) through
`admin/notifications` — derived from existing rows, no schema change, no
migration. Read state is per browser. Not yet a notification: remittances owed
on a finished race (it has no instant of its own to be "new" at), and no
screen deep-links to one client, club or feedback message yet, so those three
open their list.

**The account lives in the header** (2026-09-18, on `dev`, uncommitted): the
sidebar's user block and its Settings and Log Out rows moved into
`AccountMenu` beside the bell (§6), so the sidebar is the pages alone.

**Every admin table filters through one Filters chip** (2026-09-17, on `dev`,
uncommitted): `FiltersMenu` was lifted out of the events list and now carries
the filters of registrants (its `sm`-up per-column chips are gone), results (its
private `FilterOptions` copy is gone), clients, feedback and remittances (their
`FilterChip` rows, and the component, are gone) and activity (its four
`AdminSelect` pickers became sheet groups, and Person / Event / Activity became
many-valued in `lib/activity.ts` and `activity-store.ts`). Screens with no
filter (marketing, team, communities, a race's settlement) were left as they
are. No migration.

**`ADMIN_MERGE_PLAN.md` is the active queue — Batches 1–5 have landed on `dev` (2026-09-17); nothing is released to production yet.**
The owner decided there is no super admin any more: one dashboard at `/admin`,
run by Run As One staff, who create every event and validate every payment;
runners' money goes to Run As One, which remits to the organizer. An organizer
becomes a **Viewer** that sees only its events and registrant counts. The
application form stays (password removed) and feeds a submissions list with a
**Send invite** instead of approve/reject. The organizer owner account that
signs in today **is Run As One's own account**, so its row stays the one tenant
and a new `Client` record is added. Six batches, the last being remittance
tracking. **Read the plan's Status table before touching `/admin`,
`actor.ts`, `permissions.ts` or the `Organizer` model**, and
tick it as work lands. **Batch 1:** the production
audit confirmed Run As One's row is `seed-crc-organizer` ("Cresendo Running
Community", `cresendorunningcommunity@gmail.com`, owner of all four events,
every promotion and both staff memberships), and the owner confirmed that
"System Owner" (the `SUPER_ADMIN` row), "Super Admin Test" and "Test" are test
accounts; the `Client` model, `Event.clientId`, `StaffMembership.clientId`,
the `VIEWER` membership role, `lib/client.ts` and the viewer scoping in
`actor.ts` are in, verified on localhost (plan's Batch 1 notes). Migration
`20260917120000_clients_and_viewer_role` is on `local-dev`; **run `npx prisma
migrate deploy` against production when this is released** — until then a
production build of this code fails every staff sign-in, because `getActor()`
selects the new column. Nothing a
viewer sees exists yet. **Batch 2 (one shell):** `/superadmin` is gone — its
Organizers, Communities and Feedback screens are `/admin/organizers`,
`/admin/communities` and `/admin/feedback` behind the new `platform:manage`
permission (owner and admin), their routes moved to `/api/admin/*` behind
`platformActor()`, its Activity merged into `/admin/activity` (an *Organizer
decisions* shelf; the scope split is gone), and its dashboard became the
Overview's *Platform Fees Collected* tile — the owner's two calls. Every old
`/superadmin` URL is a permanent redirect (`next.config.ts`), `proxy.ts` sends
nobody to a second dashboard, and `SuperAdminShell`, `OrganizerSwitcher` and
`api/auth/switch-organizer` are deleted (the audit showed one tenant). No
migration. Verified on localhost at 360 / 767 / 820 / 1280 with throwaway
`local-dev` accounts (plan's Batch 2 notes). **Batch 3 (submissions and Send
invite):** the application form has no password and writes a `Client`
submission; `/admin/organizers` became `/admin/clients` (chips, the application
panel with a Sign-ins section, Send / Resend invite, Archive / Restore) and
redirects there; Send invite makes a `VIEWER` membership through the team
invite machinery with its own email and accept-page wording, and acceptance
makes the client ACTIVE; the event forms gained a Client picker for
`platform:manage`; `RejectDialog` and the approve / reject / suspend UI are
deleted, and so is `SUPERADMIN_APPLICATIONS_PLAN.md`. No migration. Verified on
localhost with throwaway `local-dev` rows (plan's Batch 3 notes). **Then, at the owner's word, on `local-dev` only:**
Run As One's row signs in as `runasoneph@gmail.com`, named "Run As One" and
labelled **Super Admin**; Cresendo Running Community
(`cresendorunningcommunity@gmail.com`) is a client with all four events linked
and an invite sent — **production needs the same at release** (plan's notes).
**Batch 4 (the Viewer dashboard):** a viewer's `/admin` is *Your Events* —
count tiles and one card per race with its total, paid vs pending (since
UNPAID_ORDERS_PLAN Batch 1: paid, awaiting verification and unpaid apart) and
per-category counts, no money (`client-summary.ts`, `ViewerDashboard.tsx`); its
sidebar is Dashboard and Settings; every team screen answers it with the
designed *Not Part of Your View* page through `requireTeamActor()` /
`forbidden()` (`experimental.authInterrupts` turned on); an archived client's
viewer gets client wording at sign-in. No migration. Verified on localhost with
throwaway `local-dev` rows (plan's Batch 4 notes). **Batch 5 (link, retire,
clean up):** the `SUPER_ADMIN` session kind, `SUPER_ADMIN_REACH`, every super
admin branch, the `admin/organizers` routes, the decision emails, the approval
parts of `organizer-status.ts` and the `seed.ts` / `seed-superadmin.ts` scripts
are gone; **owner sign-in is pinned to Run As One's row**
(`RUN_AS_ONE_ORGANIZER_ID`) at login, in `jwt.ts` and in `getActor()`, because
production's "Super Admin Test" row was `APPROVED` and would otherwise have
become a Super Admin. Migration `20260917180000_retire_super_admin` deletes the
two test rows by id and drops the Organizer application and decision columns.
**Production is four migrations behind `dev`** (Batch 1's three and Batch 5's);
the release order — `migrate deploy` first, then the in-app data steps, then
`main` — is the checklist in the plan's Batch 5 notes. **Batch 6 (remittance
tracking) is built on `dev`, ahead of that release at the owner's request:**
`/admin/remittances` and its per-race settlement page, the `Remittance` model
(migration `20260917200000_remittances`, additive — production then needs
**five** migrations), `settlement.ts` / `settlement-store.ts`, the
`remittance:manage` permission, three API routes, three trail verbs on a
*Remittances* Activity shelf, and an event DELETE that refuses a race with
remittances. The owner's calls: Run As One keeps the platform fee, the
transaction fee is PayMongo's (deducted from the organizer's side but shown as
*payment processing fees*, never as Run As One's — owner's correction,
2026-10-08), the organizer absorbs discounts, per event, a refund makes the balance
go negative, and a viewer sees no settlement. See the plan's Batch 6 notes for
what was verified.

**`STAFF_ACCESS_PLAN.md` is an open queue, with Batches 1–3 landed.** Five batches
for giving an organizer's personnel their own accounts instead of sharing the
organizer's one login. **Batch 1 is in:** the `StaffAccount` /
`StaffMembership` / `EventAssignment` / `AuditLog` models and the soft-removal
columns (§4), `actor.ts` / `permissions.ts` / `audit.ts` (§5), typed session
claims with `orgId`, every admin page and `/api/admin/**` route rewired onto
`getActor()` / `requireActor()` and `can()`, and every existing admin action
written to the trail. **Batch 2 is in too:** `/admin/team` (invite by email,
Admin or Staff with per-event roles, edit access, suspend / reinstate, resend
or revoke an invitation, remove), the public `/admin/invite/[token]` accept
page, per-membership suspension (migration
`20260913180000_staff_membership_suspension`), the organizer switcher for staff
who work for several organizers, and a sidebar and events table that only offer
what the role allows. **Batch 3 is in too:** `/admin/activity` (the trail with
Person, Event, Activity and Dates filters, server-paged and pinned so it never
shifts under a reader), a *Validated by* line and an activity link in the
registrant detail modal, and a registrants screen that offers each role only
the buttons its routes allow. No migration. Its Batch 4 (TOTP) was later built as
`TWO_FACTOR_PLAN.md` (2026-10-12); of its optional extras only the retention
sweep is left (`ON_HOLD.md` §3). **Read the plan before touching admin auth, the `Organizer`
model, or any `/api/admin/**` route's ownership check** — its "Batch 1" notes
record the calls made in the batch, and the file records which decisions are
closed (no unified account table; "no SSO" was reversed by the owner on
2026-10-11 — Google sign-in landed in `LOGIN_UX_PLAN.md` Batch 3).

**`SUPERADMIN_APPLICATIONS_PLAN.md` is deleted** (`ADMIN_MERGE_PLAN.md` Batch
3). Its four landed batches built the application panel, the `REJECTED` status
with its reason (`statusNote`, `statusChangedAt` — migration
`20260916120000_organizer_status_decision`, which production needs at release),
the decision emails and the `organizer.*` trail rows; its optional Batches 5–6
extended the approval screen that Batch 3 replaced with `/admin/clients`. The
panel lives on there; the columns, routes and emails were removed in
`ADMIN_MERGE_PLAN.md` Batch 5 (the `organizer.*` verbs stay for old rows).

**`MOBILE_RESPONSIVE_PLAN/` is finished, and the folder is deleted.** All six
batches landed and the convention itself lives in §9, which needs nothing from
the plan; what follows is the summary kept here instead. Batch 1
added `DashboardShell` (the frame both dashboards share: one collapsible
sidebar menu at every width, a rail that opens over the page on a phone), `AdminCardList`, the `.dash-desktop-only` /
`.dash-mobile-only` switch, and the toolbar, header, metrics, popover and
modal-frame rules in `Admin.css`, all on the public site's breakpoints (§9,
"One responsive dashboard"). The Dashboard's Recent Registrations is cards
below `lg`. **Batch 2 is in too.** `/admin/events` and `/admin/team` are cards
below `lg`, on the new shared `AdminTablePager`, `MobileSortMenu` and
`placeRowMenu`. The event schedule and delete modals and the team invite form
wear `.admin-modal-panel`. Below `lg`, the team's permission matrix is a
`RolePicker`: one role at a time, on a sliding-tabs control. **Batch 3 is in
too.** `/admin/events/[id]/registrants` is cards below `lg`, with a Filters
sheet below `sm`, a bulk bar at the foot of the screen, a full-height detail
sheet, all five modals on `.admin-modal-panel`, the row menu on
`placeRowMenu`, and the proof lightbox's tools in a bar under the image on a
phone. **Batch 4 is in too.** `/admin/marketing` and
`/admin/events/[id]/results` are cards below `lg`, on the shared pager, Sort
chip and `.toolbar-popover`s. A voucher batch opens inside its card through a
"Show N codes" accordion (`.t-acc`). The promotion form, the Redemptions panel
and the results uploader wear `.admin-modal-panel`, the uploader's column
mapping is `AdminSelect`, `PromoActionsMenu` is on `placeRowMenu`, and the edit
screen's Promotions panel stacks on a phone. **Batch 5 is in too.**
`/superadmin/organizers`, `/communities` and `/feedback` are cards below `lg`.
The club rename opens as a full-width `AdminCardEdit` block on
the card (the admin fee's went with the fee editor), a feedback card opens its message in a modal from a "Read Message" button
(the accordion is gone; the table row opens the same `MessageModal`), the dashboard's tile icons sit in their `.metric-icon` box, and
Approve / Suspend / Remove wear the `.is-success` / `.is-danger` chip tones.
**Batch 6 is in too.** The create and edit forms keep Save in a bar at the
foot of a phone's screen and their dialogs wear `.admin-modal-panel`; uploads,
settings and the three sign-in pages fit 360px. `<body>` clips its overflow-x
instead of hiding it, so sticky boxes stick. `AdminSelect` flips above its
trigger when it must, every route's wait draws its page's phone shape
(`route-loading-shape.ts`), the organizers list has status chips in place of a
dead Filter button, Add a club sits on one row from `sm` up, and the results
and registrants screens answer a missing event with `AdminNotFound`. The batch
file carries the route × width sweep. The six batches, one file each, made
`/admin/**` and `/superadmin/**` fully manageable on a phone with no
horizontal scroll:
1. the shared shell, menu and card component;
2. Events and Team;
3. Registrants;
4. Marketing and Results;
5. Superadmin;
6. forms, sign-in pages and a full sweep.

The README records the closed decisions — breakpoints that follow the
public site's Tailwind scale (the menu opens over the page below `md`, cards
below `lg`), cards reading the same TanStack rows as the table, a CSS switch
rather than a `matchMedia` hook, and one collapsible sidebar at every width
rather than a phone-only drawer or bottom bar. Don't relitigate them.

**Releasing Batch 1 needs a migration-history fix on production first.**
Production's `_prisma_migrations` stops at `20260911120000_category_sort_order`
although its schema already holds what `20260912044340_registration_opens_at`
and `20260912055118_feedback_inbox` create, so a bare `migrate deploy` fails
with P3018. The exact three commands are in the plan's Batch 1 notes.

Known open threads:

- The **admin email and the social links are settings** (`/admin/settings`,
  `SiteSettings`). Until somebody saves a link, the footer shows **no** social
  icons. **Releasing them needs `npx prisma migrate deploy` against
  production** for `20260918090000_site_settings` and
  `20260918110000_site_social_links`.
- **Owner sessions can be ended** (`SETTINGS_PLAN.md` Batch 3). **Releasing it
  needs `npx prisma migrate deploy` against production** for
  `20260918120000_organizer_sessions`, before the code reaches `main`.
- PayMongo runs in **test mode**.
- Registration emails send via **Resend** from the admin email when it is on
  `@runasone.ph`, else from
  `info@runasone.ph` (Resend only handles outbound sending, not the inbox;
  the domain moved from `cresendorunningcommunity.com` in October 2026, and
  `runasone.ph` must be verified in Resend before `EMAIL_SENDING_DOMAIN`
  names it, or every email stops) — a "received" email at submission
  plus a "receipt" email once PAID (see `email.ts`). No results-ready or
  reminder emails yet. The app stays on Resend's **free tier in production** —
  100 recipients a day, and it stops rather than bills — which is a decision,
  not an oversight. Dropping the bcc archive brought a registration back to two
  recipients, so the ceiling is roughly 50 registrations a day. That ceiling is
  now **visible rather than silent** (Batch F): every send is recorded on the
  registration, a row whose email never went out is marked in the registrants
  table and listed by the *Unsent Email* filter, and a staff member sends the
  missing email themselves from the manual-send modal — copying the formatted
  email for Gmail, or opening their own mail app through a `mailto:` — then
  marks it sent.
- **Discounts are live end to end** (Batch G, extended). An organizer scopes a
  promotion to one event or to all of theirs, picks **a discounted category
  price or buy-X-get-Y**, gives it an optional date window, and chooses how it
  is claimed: one shared code, a batch of
  single-use vouchers, or **automatically, with no code at all**. A runner types
  a code in step 3 of either wizard — **and the box is only there when the
  event has a code that could be typed right now** (`acceptsPromoCodes`), so a
  race running only automatic promotions, or none, never shows registrants a
  box that makes them think they are missing a discount; an automatic promotion is on their order
  from the first render and named on the event page before they start. Both
  checkout routes recompute whichever applies, and only one discount is
  given — unless two are combinable (see the 2026-10-15 entry at the top).
- **A promotion can reprice a race's own options** (Category Prices). The
  organizer picks the event, and the form lists its categories with each one's
  own price beside a box for the promotion's — blank leaves that option alone,
  so an early bird on the 10K need not invent a number for the 5K. What a
  runner then sees is the old price struck through and the new one beside it,
  in both places a price per option appears: the event page's category
  list and the picker in the registration wizard, all through
  `components/CategoryPrice.tsx`. The "What's Included" headings deliberately
  carry no price — costs are compared in the sidebar, and repeating them beside
  every inclusions list only added noise. **In the
  order summary and on the receipt it stops being a discount and becomes the
  price**: the runner's line says ₱900, there is no credit row under it, and
  the promotion is named with the saving stated as a fact rather than
  subtracted a second time. A typed code is the opposite and unchanged — the
  goods stay at list and the code shows what it took off. The stored row is
  the same in both cases (list `subtotal`, `discountAmount`, `promoCode`,
  `discountType`), so the organizer's *Given* column, the *Given Away* card
  and the revenue tile all keep counting the same money.
- **A repricing promotion can be capped per category, in runners** (Category
  Prices, extended). The form carries a second box
  beside each price — 50 at ₱900 on the 10K, 30 at ₱600 on the 5K — and it
  counts runners rather than orders, so a group of three takes three. The event
  page and the picker carry an **"N left at this price" chip** once a category
  is within `LAST_CALL` (20, matching `LAST_CALL_SLOTS`), and a filled category
  simply returns to its own price rather than showing a sale nobody can get.
  Seats are claimed inside the checkout transaction by `redeemPromoCode` under
  the same `FOR UPDATE` lock and id ordering `reserveSlots` uses, and handed
  back by the abandoned-checkout sweep — which counts `Runner.promoPrice` rather
  than recomputing from the promotion, so an order that took two of the last
  three seats gives back two. An edit cannot cap a category below what it has
  already sold. `scripts/check-category-price-math.ts` guards the invariant that
  the summary's line items reconcile with its total. This kind is
  **automatic only and always scoped to one race** — categories belong to an
  event, and a struck-through price is the most public thing a promotion can
  be. `PERCENTAGE`, `FIXED` and `FREE_DELIVERY` were removed in the same change
  and their rows deleted (the first two came back per runner in 2026-09 — see
  `MARKETING_DISCOUNTS_PLAN.md` above); receipts are unaffected, because `promoCode` and
  `discountAmount` on a registration are snapshots.
  A promotion can be edited, paused or deleted from the row menu on
  `/admin/marketing`, and its Status column names all five states rather than
  calling an expired code "Active". **What a promotion cost is now on the same
  screen** (Promotions Batch A): a **Given** column of pesos beside Used, a
  *Given Away* metric card totalling it, and a *View redemptions* panel listing
  the orders that spent it, each linking through to that event's registrants
  with the order reference already in the search box. Money is counted on paid
  orders only and redemptions on placement, and the Used column reads
  `12 redeemed · 9 paid` whenever the two disagree rather than letting the gap
  look like an arithmetic error — see `promo-redemptions.ts`.
  The organizer dashboard's revenue tile
  subtracts `discountAmount` — it did not until the promotions work landed,
  and was reporting money that had been given away. An abandoned online
  checkout no longer keeps its redemption or its slot for ever: the daily sweep
  in `pending-expiry.ts` releases both after 24 hours, and its trigger is
  `POST/GET /api/cron/expire-pending`. The four smaller gaps are closed too
  (Promotions Batch C). The public code-lookup route is **throttled** — 20 tries
  a minute per address, answering a throttled caller exactly as it answers a
  code we do not have (`lib/rate-limit.ts`, honest in its own comment about
  stopping the naive script and not a distributed one). A promotion can be
  **duplicated** from the row menu, which is the create form prefilled from the
  row rather than a route of its own. An event's edit screen ends with a
  **read-only panel of the promotions running on that race**, so a price is
  never set with the discounts against it out of sight. And a promotion in its
  last three days says so in amber under its Active badge (`promoEndingSoon`),
  rather than letting EXPIRED be the first an organizer hears of it — in-app
  only, for the same free-tier reason as the sweep.
- **Abandoned online checkouts are swept daily** (Promotions Batch B). An
  unpaid online order older than 24 hours becomes `EXPIRED`, gets an
  `expiredAt` stamp, gives its promo redemption back and — by the act of
  leaving `PENDING` — its category slot too. A **bank transfer gets seven
  days** for a person to look at the proof (it was never swept until
  2026-10-13; see the entry at the top). The
  rule is `lib/pending-expiry.ts`, the trigger is `/api/cron/expire-pending`
  behind `CRON_SECRET`, and the schedule is the single entry in `vercel.json`.
  The runner is not emailed; the organizer sees the neutral `EXPIRED` badge on
  the registrants screen, and the detail modal says when it happened and what
  went back.
- **One meaning of "registrant" on every screen** (`UNPAID_ORDERS_PLAN.md`
  Batch 1, 2026-10-05). A client read four registrants on the overview and the
  events table where the registrants screen listed one: the counts took every
  PENDING runner, the list hid unpaid online checkouts. A registrant is now a
  runner on a PAID order or a bank transfer awaiting verification; an unpaid
  online checkout is shown beside the count ("+N unpaid", "Unpaid Checkouts"),
  never in it. The events table, the overview's live rows and the client
  viewer all count through `heldPlacesByCategory` in `pending-expiry.ts`, and
  the overview's awaiting-verification queue skips an order with no live
  runner. Slot capacity is unchanged.
- **Unpaid checkouts tab** on the registrants screen (`UNPAID_ORDERS_PLAN.md`
  Batch 3, 2026-10-05): the online orders never paid, one row per order, with
  the contact to copy and when each expires, for staff on every event role to
  follow up by hand. "+N unpaid" on the events table and the overview link to
  it (`?tab=unpaid`). **Check payment** (Batch 4) on each row asks PayMongo
  whether the order was in fact paid, and a missed webhook is recovered by it:
  the order goes PAID through the webhook's own path (`lib/online-payment.ts`)
  with its receipt and a trail row. Tested against PayMongo test mode for both
  stored shapes (`cs_` checkout session, `pi_` GCash intent).
  **Row menu and follow-up log** (`UNPAID_FOLLOWUP_PLAN.md` Batch 1,
  2026-10-05): the row's buttons became a ⋮ menu — Check payment, Call, Text
  (SMS), Email, Copy contact, Log follow-up… — and each logged follow-up is an
  audit row (`registration.followed_up`) shown in a Follow-up column and
  filter, open to every event role. **Cancel order…** (Batch 2,
  2026-10-05) closes a pending order with a required reason through the
  status route, freeing the slot and handing the promo back at once; the
  order stays on the tab under Filters → Status → Cancelled until race day
  and never becomes a registrant. **The resume-payment link** (Batch 3,
  2026-10-05): *Copy payment link* hands staff a signed `/pay/[token]` link
  (`lib/resume-payment.ts`) that lets the runner finish paying the same order
  without registering again; the public page shows no name, email or phone,
  and *Pay now* closes the order's earlier PayMongo page before opening a new
  one with the same reference, so the order cannot be paid twice. The first
  link moves the hold 24 hours from that moment (`Registration.holdUntil`,
  never past race day), and the sweep leaves the order alone until then. An
  expired order gets *Copy registration link* instead. **Sending it** (Batch
  4, 2026-10-05): *Send payment link* emails it through Resend (one of the 100
  a day, confirmed first), *Send by hand…* prepares the same email to send
  from staff's own mailbox at no quota, and both log the follow-up *Link
  sent*; marked rows can be sent in bulk behind a confirm naming the count. A
  send Resend refuses opens the by-hand path with the reason. Walked end to
  end in PayMongo test mode (QRPh) on 2026-10-05/06, the whole flow again on
  2026-10-06 at desktop and 360px (Batch 5). **Carries migration
  `registration_hold_until`**, still to run on production (`ON_HOLD.md`'s
  release steps). Not done, by choice: reinstating an expired order,
  reminder emails on a timer, SMS from the app (`ON_HOLD.md` §9).
- **No more empty orders** (`UNPAID_ORDERS_PLAN.md` Batch 5, 2026-10-05).
  Removing the last live runner of a PENDING order — one at a time or in bulk —
  cancels the order in the same transaction and hands its promo back
  (`cancelEmptiedOrders` in `pending-expiry.ts`), with a trail row for the
  runner and one for the order; the delete confirmation says so first. A PAID
  order is never cancelled this way: the confirmation tells the admin to
  settle any refund separately. Cancelling a PENDING order on the status route
  now hands its promo back too, through the sweep's own `releaseRedemption`.
- A **Prisma schema change needs the dev server restarted** before it takes
  effect: `next dev` bundles the generated client, so a running server keeps
  the pre-migration data model and rejects a write to a brand-new column with
  a 500 even though the column exists. `npx prisma generate` alone is not
  enough, and Next 16 refuses to start a second `next dev` on the same
  directory, so there is no way around restarting the one that is running.
- **`/` and `/events` are prerendered at build time** (they take no dynamic
  API), so on Vercel their cards — including the FULL, PAUSED and `Opens …`
  badges — are a snapshot of the last deploy rather than live. This predates
  the badges and applies equally to a newly published event; the event page,
  the register page and both checkout routes are dynamic and always current, so
  nothing can be *registered* against a stale listing. Making those two pages
  dynamic is a decision that has not been taken yet.

  **A scheduled opening makes this sharper than the other badges do**, because
  it is the one closure that lifts on a clock rather than on someone pressing
  something: after the opening passes, those two listings keep showing
  `Opens Oct 5` and a *View Event* button until the next deploy, while the
  event page beside them is already open and taking sign-ups. Nobody is
  wrongly charged or wrongly turned away — the dynamic pages and both checkout
  routes decide for themselves — but the card under-sells a race that is live.
  The fix is either `export const revalidate = <seconds>` on the two listings
  or making them dynamic, and it is the owner's call because both spend Vercel
  invocations the current build does not.


<!-- Part of the Run As One project guide. This file is §6, the routes; the index is PROJECT_GUIDE.md at the repo root.
     Section references like "§5" point to the other parts listed in the guide's routing table. -->

## 6. Routes

### Public
| Path | What it is |
| --- | --- |
| `/` | Home. Hero + up to 6 **upcoming** events, soonest first. Events are the point of this page. Under them, **Recently Held** (`(home)/RecentlyHeld.tsx`, `PAST_EVENTS_PLAN.md` §3): the last 3 past events as the Past tab's own cards (`EventGrid` `action="past"`) and *See all past events* → `/events?view=past`; the Past tab's rule (`lib/past-events.ts`), read in the page's one `Promise.all`; left out when nothing has been held. Never client-scoped — on a client's subdomain `/` redirects to its `/events` (`src/proxy.ts`). The hero is a product stage (`HeroSection`): a headline naming the provinces of the upcoming races (`groupBy province`, same pass) and the next race's poster whole; the search sits in the listing's head and shows only past three cards; the page closes on an *Organizing a race?* band → `/admin/register` — §9 "The home hero is a product stage". Paper look (§9). |
| `/events` | **Two tabs** (`EventsTabs.tsx`, `PAST_EVENTS_PLAN.md` D1): **Upcoming (N)**, the default — the upcoming listing — and **Past (N)** at **`?view=past`**, so a tab can be shared and the back button returns to it; any other `view` falls back to Upcoming. The page renders **both** tabs in one pass and `EventsTabSwitch` (`EventsTabs.tsx`) picks one from `useSearchParams`; a press `pushState`s the address instead of navigating, the pill slides (`.t-tabs-pill`) and the list eases across (`.t-tab-panel`), with no fetch and no loader. Both tabs always show with their counts. **Past** (D2) is every published finished race in scope — virtual runs included, a results-only race only once it has results — newest first under a year heading, 12 at a time with **Show more past races · N left** (`PastEvents.tsx`, client-side reveal, focus to the first new card). Each card goes where its answer is (D3, `EventGrid` `action="past"`): *Results* → `/results/[slug]`; *Results Soon* (timed, inside the 14-day window, `awaitingResults`), *Held Oct 5* or, for a virtual run, *Ended Oct 5* → `/events/[slug]`; a camera *Photos* chip when the race has any photo album. The empty states point at each other (D6, `EventsEmptyStates.tsx`): Upcoming's *Every Race Has Been Run* gains **See Past Events** when Past has any, and Past's *No Races Held Yet* links back. On a client subdomain the tabs sit under the client's hero and both tabs hold only that client's races. `events/loading.tsx` draws the tab row above the runner when arriving at `/events` (only for `/events` itself, never an event page). No public runner count (D8). |
| `/events/[slug]` | Event detail and registration entry point. **Layout (Paper, §9):** `RaceHeader` (name, date, time, venue), then the poster whole with the details under it as flat blocks split by hairlines (Race details, About the race, offers, What's included, add-ons, Race kit and highlights) on the left, and **`EventSidebar.tsx`** — options with prices and Register, or the panel that says why not — beside the poster from `lg` (7/5 columns, 8/4 from `xl`), sticky under the navbar; **on a phone the sidebar comes first**, right under the name. **A draft or scheduled event (`Event.publishAt`, `lib/event-visibility.ts`) is a 404**, except to signed-in staff who may open it, who get the page with an amber *Preview* line (`lib/event-preview.ts`; a browser carrying `admin_token` is served the per-request copy, `app/preview`, §6 Hosts); its `/register` is a 404 to everyone. **Redirects to `/results/[slug]` once the race is over and its times are uploaded** — see the section rule below. **A results-only event** (`Event.resultsOnly`) redirects there as soon as it has results, whatever its date, and is a **404 until then**; it is never on `/` or `/events`, and its `/register` redirects back here instead of rendering a wizard. A finished race with no times yet stays here and says so (`RaceIsOver`, D5): *This race was held on …*, adding that official times are coming **only for a timed race (`isTimed`) in the first 14 days after race day**, so a fun run with no timing, a virtual run and a timed race whose times never came stop promising them; its buttons are the race's photo albums (`RacePhotoLinks`: one is **View Race Photos**, several sit under a *Race Photos* heading, each named by the organizer or its site; new tab, `rel="noopener noreferrer"`), **Back to Past Events** (`/events?view=past`) and **Find Another Race**. Carries `PromoHighlights`: the automatic promotions running on this race, named before the runner starts. Codes are never listed there — those are the organizer's to hand out. **Each row of the Categories / Packages sidebar is a link into the wizard with that option already chosen** (`registerPath(event, cat)`), wearing Register Now's chevron and its `LinkPendingIcon`. Only while Register Now itself shows: a full option, or every option while the race is paused, not yet open, full or over, stays plain text. **A race whose sign-ups have not opened yet** puts *Registration Opens Soon* and the date where Register Now stands, and its listing card wears an `Opens Oct 5` chip with a *View Event* button instead of the gradient one — the race is listed early on purpose, so the card and the page both stay readable **Race Details** (`RaceDetails.tsx`, 2026-11-21; *Run Details* on a virtual run) is the first block of the left column, so on a phone it sits right under the categories and Register Now: what a runner used to message the organizer about, each row only when the event holds it (the block is never empty: the organizer row is always there) — *Registration Closes* (`registrationClosesAt`, while `closesLater` and the race is not closed or over), *Race Start* / *Ends* (`startTime` / `endTime`, in-person only), *Venue* with **View on Google Maps** (`venueMapUrl`, a plain search link in a new tab; none on a virtual run), *On-site Pickup* / *Kit Pickup* (`pickupLabel`; `pickupLocation` with `pickupSchedule` under it, or `PICKUP_FALLBACK` when the organizer has said neither — pickup.ts's rule), *Kit Delivery* (each tier priced above ₱0, named *Within / Outside <province>*), *Organizer* (the client's name, with *Registration and payment by Run As One* under it, else Run As One), and **View Size Chart** (`sizeChartImageUrl` only, opened in `ZoomLightbox`). Pickup and delivery drop off once the race has been run. These replaced the sidebar's old *On-site Pickup Available* / delivery-fee lines. Category and pickup/delivery switches are **not** shown on the public page: staff make them only as special cases (owner, 2026-11-21). **A closing date within three days** (`closesSoon`) also stands above Register Now as `ClosingCountdown`: *Registration closes in 2 days, 4 hours*, counted in the browser (`useSyncExternalStore`, 30-second steps, no live region), while the cached page renders only the date. **Add-ons** (`ADD_ONS_PLAN.md` Batch 2): when the event has switched-on add-ons (`publicAddOns`), an *Add-ons* block in the left column after *What's Included* shows each one's poster, name, price and description, marked *Sold out* or *Sales closed* (D9) and *With 10K only* when limited to some options; hidden when there are none, and on a race already run. **Structured data**: one `application/ld+json` `SportsEvent` block (`lib/event-structured-data.ts`, §5) so the race can appear in Google's event listings — only facts the page shows, escaped against `</script>`; the closing date is each offer's `validThrough` and the venue's map link its `hasMap`, and the `<head>` description adds the start time and *Registration closes …* (`eventPageMetadata`). Phase 2 fields (route map, cut-off per distance, FAQ) are not built: see `ON_HOLD.md`. |
| `/events/[slug]/register` | **Runner list** (`COUPLE_CATEGORY_PLAN.md` Batch 3): both wizards share `useRunners.ts`, `AddRunnerSection.tsx` and `RunnerCard.tsx`. Picking a couple category on any card, by `?category=` link or because it is the only one open makes the order exactly two runners in it: Runner 2 is added, has no picker and no Remove, Add Another Runner and the group promo disappear, and the summary has one couple row. With more than two runners a dialog asks before it drops Runner 3 onward. Going back to solo drops an untouched Runner 2 and keeps a typed one. **Price lock** (`PROMO_PRICE_LOCK_PLAN.md` Batch 3): the first input or change takes a lock (`usePriceLock.ts`) that keeps the promotions running at that moment for 45 minutes and goes with the order as `priceLock`; the order summary shows a countdown only when an applied promotion ends inside that window, the payment step of a bank transfer says *Wait for a fresh price before you send payment* in its last five minutes, a renewal that moves the total says old → new, and a 409 `PRICE_CHANGED` is an inline notice (`PriceLockNotices.tsx`) with the server's total (plus, for a bank transfer, "If you already sent ₱X, don't send again") and a *Reload page* button — which clears the form, since no draft is saved (`ON_HOLD.md`). The wizard — `RegistrationWizardClient` (ONLINE: 3 steps, plus step 4 for proof when the runner picks bank transfer) or `BankTransferWizardClient` (3 steps). Steps: **1** runners & categories, **2** logistics, **3** checkout/payment, **4** proof upload. **The waiver sits directly above the button that submits:** on step 3 for online and free orders (above *Pay*), on step 4 for a bank transfer (after the deposit slip and transaction number, above *Submit & Finish Registration*) — the same order as `BankTransferWizardClient`, whose single step 3 already runs upload, waiver, submit. **`?category=`** preselects the first runner's option (`initialCategoryId` on both wizards); the page resolves it against this event and its slot counts, so an unknown or since-filled option is not preselected. **With no usable `?category=`, an event with only one option still open (`soleOpenCategory`) opens with that one already chosen** — a single-distance race, or one whose other options are full — and `CategoryPicker` then heads it "Your Category" / "Your Package" with a line saying it is the only one open, instead of "Select …" over a choice of one. Two or more open options wait for the runner. Runners added later inherit runner 1's choice as before. The **proof upload on step 4 takes a PDF as well as a photo** — a bank confirmation arrives as one — and both its `accept` attribute and the hint under the drop zone are built from `uploads.ts` rather than typed out, so what the picker offers is what the server will take. **Beside the reference number, *Where did you send the payment?*** (`PaidToPicker.tsx`, both wizards, `PAYMENT_CHANNELS_PLAN.md` D2): a required radio of the event's accounts when it has more than one, posted as `paidTo` (submit stays disabled until one is picked; a server refusal shows under it); not shown with one account (that account is sent) or on a free order. **When the order comes to ₱0 both wizards drop their payment half** (`isFreeOrder`, `PACER_DISCOUNT_PLAN.md` Batch 2): the last step is headed *Review & Confirm*, the online wizard hides every payment method (and can therefore never reach step 4, so the counter stays at three), the bank-transfer wizard hides the bank panel, the drop zone and the reference-number box, the total box reads *Nothing to Pay* with a line saying so rather than leaving a runner to infer it from a zero, and the button reads **Complete registration**. A waived admin fee is shown **struck through beside ₱0.00**, not removed: the pacer was told the fee was covered, so the line that says so has to stay visible — and no transaction fee is computed or shown, because there is nothing for it to be a share of. Hidden rather than disabled throughout: a bank panel on an order worth nothing would have a pacer hunting for a payment to make. The bank wizard's success screen reads the **saved** registration (`status === 'PAID' && totalAmount === 0`) rather than its own state, which is back at defaults after the round trip, and then says *Registration Confirmed* / *Total Paid* instead of promising a verification that will never come. Both success screens read the stored total with `??`, never `||`, or a free order's ₱0 would be thrown away for a freshly-defaulted local figure. **The sidebar's event heading is one component both wizards share (`WizardEventHeader`):** the picture, the title and the race day — or, for a virtual run (`isVirtual`, `lib/event-format.ts`), two rows — the calendar icon with the window from `formatEventRange`, the globe icon with *Virtual · Run anywhere* — and no venue, the same line the public card prints. Step 2's pick-up card is titled by the same `pickupLabel` (*Kit Pickup* on a virtual run). **Add-ons (optional)** on each runner's card in both wizards (`RunnerAddOns.tsx`, inside `RunnerCard.tsx` online and inline in `BankTransferWizardClient`), after the shirt size and club: one card per item open to that runner's category (`addOnsShownFor`) with its poster (opens `PosterLightbox`, which shows every poster and the description), name, price and an **Add** toggle; once added, a size select pre-filled from the runner's race shirt size (still changeable) or the item's options, and a − / + quantity up to `maxPerRunner`. Sold-out and closed items stay visible with Add disabled. Changing a runner's category drops picks the new one is not offered, with a note on the card. The summary lists `Runner 2 · COMMEMORATIVE SHIRT (M) × 1` lines under *Add-ons* and the total moves at once (`useAddOnTotals.ts`); a pick missing its size is a step-1 error under the add-ons. A ₱0 entry plus an add-on is a paid order (D8): the payment step stays. **Paper look** (2026-11-21): the frame marks it `.site-checkout`, so the runner stays on the event page's light ground through payment — §9 "The checkout is Paper too". |
| `/results` | Finished-event landing, most recent first — the same `EventGrid` card as `/events`, with `action="results"` **Never a virtual run** (`RESULTS_EVENTS`, `lib/event-format.ts`, the owner on 2026-10-21): it has no results, so `/results/[slug]`, `/full` and `/[bib]` treat one as missing (redirect to `/`, the same as an unknown slug). Under the grid, one quiet line — *Looking for a race without timed results? See past races* → `/events?view=past` — and *See past races* beside *Browse races* in the `NoResultsYet` empty state, both only when a past event without results exists (`pastWithoutResultsWhere`, `lib/past-events.ts`; counted in the same pass as the grid, in the client's scope on a subdomain). |
| `/results/[slug]` | Winners board (`.winners-*` in `site.css`). Categories separate on hairlines rather than giant gaps, and each division (`Male` / `Female`) is one compact flat list card (`DivisionPanel`) instead of cards nested inside a card — no decorative `<User>` tile, a 28px flat medal badge, `Chip time` aligned over the right column, and only the rows themselves respond to hover/focus/press. **Every winner row carries a trailing chevron** (`LinkPendingIcon`, swapping to the running figure while opening) and `Bib #…` so touch and desktop visitors alike can see at rest that selecting a winner opens their full result and e-certificate (`/results/[slug]/[bib]`). With the nested-card inset and 48px medal gone, the medal, `name + bib` stack, chip time and chevron share one horizontal centreline on both phone and desktop. The category heading always reads `{name} ({distance}) winners` — "10K (10KM)" included, so every category reads alike — and carries no icons; a package, having no distance, drops the brackets; its onward link reads `All {distance} times (N)` so the reader sees how many finishers sit behind the top three. The page opens on `RaceHeader` titled *Race winners*, with a `lead` naming the podium scope, the race's finisher count, that each winner opens their result and e-certificate, and that searching by name or bib lives on the full leaderboard — right above *See the full leaderboard* and the race's photo albums (`RacePhotoLinks` `align="start"`, new tab, `PAST_EVENTS_PLAN.md` D7), plus a quiet foot link (`Search the full leaderboard`) for runners who scroll past the podiums. **Pacers are left off the podium** (`pacerResultMatcherForEvent`, §5 `pacer.ts`): matched by bib, or by name within the pacer's category, and dropped before each division's top three is taken, so the next finisher moves up |
| `/results/[slug]/full` | Full searchable table. **The view lives in the address** so a runner can share a link that opens on their row: `?q=` (search), `?category=` and `?gender=` (each repeated for several), `?page=` (1-based); a param at its default is left out (`fullResultsView.ts`). Reading forgives — a category may be its name or its id (the Race Winners page links `?category=<id>`), case is ignored, unknown values are dropped, a page past the end lands on the last one — and params it does not own (`?cert=1`) are kept. The address follows with `window.history.replaceState` (search after a 300 ms pause), never a push, so Back leaves the leaderboard; `router.replace` was tried and refetched the page payload on every change, whose fresh rows reset the table to page 1. Clear Filters clears the params. Read only in the browser (`useSearchParams` under the Suspense boundary below); `page.tsx` never reads `searchParams`, so the route stays ISR. **The table shows from `lg` only**; below that it is cards — one column on a phone, two on a tablet — because seven columns need ~800px and between `md` and `lg` the table overflowed behind a hidden scrollbar, cutting off the Certificate column. **The column header row is sticky** (2026-11-24): it holds under the navbar (`top: var(--nav-offset)`) on the page scroll, a card-coloured row with a `--site-line` hairline. Sticky needs no scroller in between, so the card clips its corners with `overflow-clip`, not `overflow-hidden`, and there is no `overflow-x-auto` wrapper; cells are `px-3.5` at `lg` (`px-5` from `xl`) so the seven columns fit the card at 1024px. **There is no row-number column**: rows come grouped by category in category-rank order, so a running count read like a place but was not one — it ran on across categories (the 10K winner showed as No. 201) and counted pacers, who hold no place. Category Rank and Gender Rank carry the placing. Tapping a row (or a phone card) opens the runner's result and turns its E-Cert button into the running figure until the runner's page loads. A count line says how many finishers match; **Clear filters** sits at its right end, faded in only while the search or a filter narrows the list. It clears the search and both filters with `setColumnFilters([])` — not `resetColumnFilters()`, which would restore a category that came in the link — and moves focus to the count, not the search box, so a phone does not raise its keyboard. It is always laid out (no line-height jump) with a 44px target held inside the line by negative margins. The pager has first/last as well as prev/next, 40px targets, and **turning the page scrolls the top of the list back under the navbar** when it has scrolled away. The two filter menus split the row on a phone, the second opening from its right edge; both, and the rows-per-page menu, close on an outside press or Escape (`useDismissableMenu`); the rows-per-page menu and the pager live in `FullResultsPager.tsx` (split out of the client 2026-11-22). All three menus are `--site-card` panels on Paper, the filter triggers and search a card with the field edge. The search field is 16px on a phone — see §9. **A row's one action is a labelled *E-Cert* button** (`CertButton` in `FullResultsMenus.tsx`, under the table's *Certificate* column and at a card's top right) **that opens the e-certificate in place** (`useECertificate`, §5). It replaced a ⋮ menu (2026-11-24) whose *View Details* did what tapping the row already did. *View E-Cert* once linked to the runner's page with `?cert=1`, costing the reader their place in the list; now the button reads "Generating…" (`aria-busy`) until the certificate is drawn, then the dialog opens over the leaderboard. It stops its click and keys, so the row does not open underneath; 44px tall on a phone. **A pacer's row carries an orange *Pacer* tag** beside the bib and gender (table and card alike), stays where its time puts it, and shows "-" for Category and Gender Rank; everyone behind moves up (`withPacerRanks`, §5 `pacer.ts`); the page sends the client only an `isPacer` flag per row, never the pacer list |
| `/results/[slug]/[bib]` | One runner's result, addressed by **the number they wore** — `/results/bizrun-v2-0/1042`, not a 25-character cuid — because this is the link a runner shares and should be able to read, recognise and even type. `@@unique([eventId, bibNumber])` is what makes a bib a valid address. The segment is read as a bib first and as a row cuid only if that finds nothing, so every cuid link already sent to a runner still resolves and is then redirected to its bib address. Build these with `runnerResultPath(event, result)`. Plus `ECertificateGenerator` — the button, over the shared `e-certificate.ts` / `ECertificate.tsx` (§5); `?cert=1` still opens the certificate on arrival. Container is `max-w-5xl`, wide enough that the four analytics tiles get a real column each — they go four across from **860px**, the width at which a tile can hold "Overall Rank" on one line, and sit two across below that. The hero splits into name + time panel at `md`, where the name column is at its narrowest (~300px); the name sizes are tuned against that width so no word ever has to break in half. The card is built to hold **any** name: the time panel never shrinks and the name's display size steps down as the name gets longer (see §9), so a 30-character name and a 9-character one produce the same card. The certificate shrinks the drawn name to fit the page for the same reason. The *View e-certificate* button (`.site-btn--action`, centred by a wrapper because the class is inline-flex) is full-width on phones and a centred `w-fit` on desktop. **The certificate dialog is Paper** (2026-11-22, `components/ECertificate.tsx`): a `.site-modal` card on a navy scrim, *Your e-certificate* in Archivo, the preview on the surface tone and sized by the room's height so the PDF viewer's grey never shows beside the page, *Download PDF* the one solid action and *Share result* the quiet one (action first in the markup and on a phone, rightmost from `sm`); the phone's summary card reads tokens too. Download, share and the PDF are unchanged. The card's padding and the tiles' step down on a phone (and again under 360px) so every tile label holds one line down to 320px; the gender tile reads "in Male division", not "in M". **Back to Leaderboard** opens `/full`, where the search is — it used to say "Back to Search" and open the winners board. **The certificate opens as a bottom sheet on a phone** and a centred dialog from `sm`, closes on Escape and locks the page's scroll. The PDF is previewed inline (`#view=Fit`) only where `navigator.pdfViewerEnabled` and a fine pointer both hold — Chrome on Android paints an empty grey box and iOS Safari a cropped corner — and a phone instead gets a summary of what the certificate says, with the download as the way to see it. *Share Result* uses the share sheet where there is one and otherwise copies the link and raises a toast. **A pacer wears an orange *Pacer* pill** beside *Finisher*. Both rank tiles and the certificate use the pacer-free ranks (`withPacerRanks`, §5 `pacer.ts`): a pacer's tiles read "-" with no total and their certificate has no rank tile; everyone else's totals leave pacers out |
| `/feedback` | **The one place a runner or an organizer tells us about the app itself** — a broken page, something that could be easier, something they wish it could do. A page rather than a floating widget on purpose: a persistent bubble covers the bottom-right corner, which on a phone is where the wizard's Next button and the leaderboard's pager live, and the home page is meant to showcase events rather than argue with a badge. So the entry points are **placed**: the footer's Legal & Support column, on every public page, and the button beside *Return to Homepage* on both registration success screens — the one moment we know somebody has just used the app end to end. The form asks the kind first and **the prompt in the message box changes with it** (`FEEDBACK_KIND_COPY`, §5); name and email are optional and say so, because a required contact field is how a feedback form ends up collecting nothing. `?from=` carries the page the sender came from, validated by `asSitePath` and **shown to them** rather than collected quietly, along with the browser version. Paper (§9, 2026-11-21): heading and lead beside the form card from `lg`, kind cards as `.site-choice`, the drop zone `.site-drop`, no load reveal; the thank-you replaces the form in the same card. Split into `FeedbackForm` (fields), `useFeedbackForm` (state, checks, post), `KindPicker`, `FeedbackSent`, `ScreenshotField`. The support address stays on the page under the form: some things need a screenshot, and a form is the wrong shape for those |
| `/contact` | **Contact Us** (2026-11-24): an inquiry form whose message is **emailed to the site's contact address** (`getContactEmail()`, info@runasone.ph today) by `api/contact`. There is no table: the email is the record, and staff answer with Reply (the sender is the Reply-To). It replaced the bare `mailto:` that the footer's and the 404's *Contact Us* used to open; both now link here, and the page still shows the address (`.site-link`) as the other way in. Fields: name, email, mobile (optional, the wizard's `PhoneField`), topic (`CONTACT_TOPICS`: Registration, Payment, Race Kit and Delivery, Results and E-Certificate, Organizing a Race, Other; the wizard's `SelectField`), the race (optional; `contactRaces()`: this site's published races from the last six months on, a client's own on its subdomain) and the message (20 to 3,000 characters, with a counter). Choosing *Organizing a Race* shows a note linking to Our Services (`/admin/register`), worded as clients **hiring** Run As One, and the form still sends. Checks are `lib/contact-inquiry.ts`, the same on both sides; each names its field and the caret goes to the first. A hidden honeypot box (`website`). Sent: the card becomes *Message Sent* with what happens next and *Back to Home*; **no auto-reply** to the sender. A failed send keeps everything typed and offers the mailto; the throttle says to wait. Served on every host (a header page, `REQUEST_SITE_PAGE`), and it wears the checkout's palette bridge (`isContactPath`, `lib/site-look.ts`) because its phone and select controls are the wizard's. No reply time is promised until the owner sets one. Files: `page.tsx`, `ContactForm.tsx`, `useContactForm.ts`, `ContactSent.tsx`. Listed in the main site's sitemap |
| `/pay/[token]` | **The resume-payment page** (`UNPAID_FOLLOWUP_PLAN.md` Batch 3): where a runner lands from the payment link staff copied, to finish paying an abandoned online order without registering again. `noindex`, throttled (`PAY_LINK_RULE`). Shows the race, race day, the runner count, the method, the reference, *Pay by* (`expiresBy`, the same time the tab shows) and the amount, and **no name, email, phone or birthdate** — the link gets forwarded. **Pay now** (`PayNowButton`) posts to `api/pay/[token]` and follows its URL; an answer with a `state` refreshes into that state's panel. Every other case is its own designed `StatusPanel`: already paid, cancelled, expired (both offer *Register Again*), online payment unavailable, link not valid or expired, too many tries **Paper look** (2026-11-21): the frame marks it `.site-checkout`, so the runner stays on the event page's light ground through payment — §9 "The checkout is Paper too". |
| `/track` | **Track My Registration** (`TRACK_PAGE_PLAN.md`, 2026-10-23): a registrant answers "am I paid?", "was my bank transfer validated?" and "are my details right?" without messaging staff. `noindex` (metadata, and `X-Robots-Tag` from `next.config.ts`). A reference + email form (`TrackLookup`) POSTs to `api/track` (**never in the URL**) and the answer replaces the form (`TrackResult`); the page itself holds nothing about anybody. The form checks the two fields by the route's own rules (`lib/track-input.ts`) and names a bad one on its field; every other miss is one "not found" sentence under the form. The result, in the order a runner asks: the **status card** (`TrackStatusCard`: *Validated* / *For validation* for a bank transfer with the time, *Paid*, *Not paid yet* with **Complete Payment** (the resume-payment link) inside the hold, *Expired* with *Register Again*, *Cancelled*, *Refunded*; plus any upgrade or delivery switch awaiting money, with what is owed and its pay link; a delivery switch, and *Resend*, only for a lookup that proved the contact's email), results after race day (each runner's own result page when exactly one result carries their name), **pickup or delivery** (place and schedule or `PICKUP_FALLBACK`, the proxy rule D7 as text; delivery area and city + province only), **what you submitted** (`TrackRunnerCard`, masked on the server, §7), and the **help card** (`TrackHelpCard`: *Email Us* mailto with subject `[REF] Registration concern – <event>`, *Message Us* + *Copy Reference* only when the Facebook link is set, *Resend My Confirmation Email*, and a small *Send feedback* → `/feedback?from=/track`). No kit claimed / shipped status (out of scope). **An order is tracked on its race's own site** (the owner, 2026-10-23, as `/pay/[token]`): a match for a client's race asked on the main site, or for any other race asked on a client's site, is not drawn under the wrong branding; the form shows *This registration is for (race), on (site)'s site* with **Open on (site)**, a `/track/<token>` link there. Linked from the Navbar (as *Track Registration*, owner 2026-11-23) and the Footer's Explore column, on the main site and on every client site (`ClientSiteFooter`) Each runner card lists that runner's **Add-ons** (`ADD_ONS_PLAN.md` Batch 4) under the singlet size: item, option and quantity, never a price. |
| `/track/[token]` | **The emailed Track My Registration link** (D8): the same `TrackResult`, opened by the signed token in both registration emails (`lib/track-link.ts`), so the runner types nothing. Moved to its order's own site first (`ensureEventHost`, as `/pay/[token]`). Throttled with the lookup (`TRACK_LOOKUP_RULE`), dynamic (so Next sends `private, no-store`), `noindex`. A forged, expired or removed-order token gets one `StatusPanel`, *This Link Does Not Work*, pointing at `/track` |
| `/pay/change/[token]` | **A category change's payment page** (`CATEGORY_CHANGE_PLAN.md` Session 3): where a runner lands from an upgrade's payment link (copied, emailed, or in the created email). `noindex`, throttled (`PAY_LINK_RULE`, its own bucket). Reads the change through the second kind of token (`resume-payment.ts`) and shows the race, race day, the change reference, **old → new**, the method and *Pay by*, then the breakdown — the new price, *Already paid for* the old option as a minus, the change fee, the transaction fee for the offered method (D13) and **Amount due** — never the runner's name, email or phone. *Pay now* (`PayNowButton kind="change"`) posts to `api/category-change/checkout`. **Back from PayMongo (`?paid=1`) it asks PayMongo first** and settles a paid page through `settleChangeOnline`, since a webhook can be late and never reaches a laptop; otherwise *Confirming Your Payment* with *Check Again*. Designed panels for *Category Changed*, *This Change Was Cancelled*, *This Change Has Expired*, an invalid link and too many tries (`changePayableState`). On the event's own host (`ensureEventHost`). **A GCash or bank upgrade is paid here too** (the owner, 2026-10-20; its created email now carries the link, with *Send Your Payment Proof* under the accounts): no *Pay now*, but the event's accounts (`BankDetailsModal`), the screenshot and the reference (`ChangeBankProof.tsx` around the switch's `SwitchBankProof`, posted to `api/category-change/proof`), and, when the event has more than one account, *Where did you send the payment?* (`PaidToPicker`, required; with one account it is not asked). With the proof in, *Pay by* goes and the page reads "We received your proof, reference …" with *Replace proof*; such a link lasts until the change deadline, past its hold (`changeHeldUntil`). **Paper look** (2026-11-21): the frame marks it `.site-checkout`, so the runner stays on the event page's light ground through payment — §9 "The checkout is Paper too". |
| `/pay/logistics/[token]` | **A delivery switch's link: confirm the delivery details, then pay** (`LOGISTICS_CHANGE_PLAN.md` Session 3, Revision 3): where the order's contact lands from the switch's link (copied, or in the *confirm and pay* email), online or GCash/bank alike. `noindex`, throttled (`PAY_LINK_RULE`, its own bucket). Reads the switch through the third kind of token (`resume-payment.ts`) and shows the race, race day, the order and switch references, the kits, the method and *Pay by* (hidden once the proof is in), then `SwitchConfirm.tsx` in two steps. **1. Confirm your delivery details**: the wizard's own `DeliveryStep` / `useDeliveryPlan`, starting from the address on the switch (or, sent with none, on empty fields — `startTyped` — with "Fill in the address to see it" for the fee, and step 1 first whatever `?step` says), with Runner 1's home address one tap away, ZIP, landmark and *Someone else will receive the kit*; the fee shown is the event's tier for the address as typed (plus the transaction fee online); *Confirm Details* posts to `api/logistics-change/details`, whose answer is final: the address's own tier, never ₱0 and never applied here (a delivery fee is charged per order, so no other receipt's parcel counts; the owner, 2026-10-21). **2. Pay for the delivery**: the saved address and receiver with *Edit details*, the fee lines and **Amount due**, then *Pay now* (`PayNowButton kind="switch"`, online) or, for GCash or bank, the event's accounts (`BankDetailsModal`, number and QR), the screenshot upload and the reference (`SwitchBankProof.tsx`, shrunk by `image-compress.ts`, posted to `api/logistics-change/proof`), and *Where did you send the payment?* when the event has more than one account (`PaidToPicker`). With the proof in, step 2 is all there is: read-only details, "We received your proof, reference …" and *Replace proof*. Only the method staff picked is offered (T10). **A waiting switch shows the whole street and receiver and takes edits** (T4, reversing Session 3's masking: the link goes only to the order's contact and dies with the hold); the closed panels show none of it. `?step=pay` (PayMongo's cancel) opens on step 2. **Back from PayMongo (`?paid=1`) it asks PayMongo first** and settles a paid page through `settleSwitchOnline`; otherwise *Confirming Your Payment*. Designed panels for *Kits Switched to Delivery*, *This Switch Was Cancelled*, *This Switch Has Expired* (hold lapsed without proof, or the switch deadline passed), an invalid link and too many tries (`switchPayableStateOf`). On the event's own host. **Paper look** (2026-11-21): the frame marks it `.site-checkout`, so the runner stays on the event page's light ground through payment — §9 "The checkout is Paper too". |
| `/coming-soon`, `/privacy`, `/terms`, `not-found` | Real designed pages — see the no-dead-links rule in §8. All Paper since 2026-11-21: the legal pages share `LegalPage` (one centred block — header, jump list and a 40rem reading column — so no blank strip on the right; numbered clauses on hairlines; the `LegalToc` jump list is a sticky rail marking the current clause from `lg` and a folded `<details>` above the text below it; still prerendered); `/coming-soon` and the 404 share `.site-notice` (left-aligned code line, heading, lead, the button pair; the 404 adds three onward links — races, results, contact — relative, so on a client's subdomain they open that client's pages). The 404 is Paper at **any** address (main site, client subdomain, under the wizard path), because `isPaperPath` takes every non-`/admin` path. Nothing links to `/coming-soon` any more (the footer hides a channel with no link); it stays for addresses already shared, and `?channel=Facebook` **redirects to the saved link** once there is one |

**Every page above reads through `publicDb`** (`lib/public-db.ts`, §5): the
rows are cached and cleared by any write, the pages stay `force-dynamic` and
judge the clock per request. The register wizard and `/pay/[token]` are the
exceptions — they read live, being the start of an order. `/robots.txt`
(`src/app/robots.ts`) keeps crawlers off `/admin`, `/api/`, `/pay/`, the
register wizard and `/coming-soon`, since every page a crawler opens is a
database read, **except `/admin/register`** (Our Services), allowed by name so
organizers can find it (2026-11-26; the longest rule wins, and the page is a
cached read). Its `Sitemap:` line names **the sitemap of the host it is
served on**.

**Every listed page says its own title, description and canonical**
(2026-11-26, SEO pass): `/`, `/events` and `/results` through
`sitePageMetadata` (`lib/site-metadata.ts`; main-site copy names fun runs, road
races and the Philippines, a client's names the client; `/events?view=past`
canonicalises to `/events`); event and results pages through
`eventPageMetadata` (`lib/site-client.ts`; `/results/<slug>/full` reads
"— Full Results", never the overview's title); `/contact`, `/privacy`,
`/terms` and `/admin/register` canonicalise to the **main site's** copy, since
they are served the same on every host. The main site's `/` also carries
`Organization` + `WebSite` JSON-LD (`lib/site-structured-data.ts`).

**`/sitemap.xml`** (`src/app/sitemap.ts`) lists the pages of the host it is
asked on, each at its canonical URL (`eventOrigin`, as `eventPageMetadata`).
The proxy leaves `.xml` / `.txt` alone and a metadata sitemap gets no route
params, so both files are one route for every host and read the `Host` header
(`parseSiteLabel`); a lens, never a permission. That makes them dynamic, so the
sitemap's list is cached per site for **6 hours** (`unstable_cache`) over
`publicDb` reads — a crawler never wakes Neon; robots reads no database at all.
Listed: on the main site `/`, `/events`, `/results`, `/admin/register`,
`/contact`, `/privacy`, `/terms`; on a client's site `/events`, `/results` (its
`/` is a redirect, and the policies are the main site's). **Never `/track`**:
it is `noindex`, and Search Console flags a listed `noindex` page as an error
(the cache key is `['sitemap', 'v2']` so no older list is served); then every **published**
event on that host — `/events/<slug>` unless that page only redirects (a race
over with results, a results-only race), and `/results/<slug>` plus `/full`
when it has results. Never drafts or scheduled events, never one runner's own
page. A label no live client holds gets an empty list.

**A race lives in one section at a time, and the URL says which.** While a race
can still be entered it is under `/events`. The moment its organizer uploads
times it moves wholesale to `/results` — it drops off the `/events` listing, and
`/events/[slug]` itself redirects to `/results/[slug]`. The reason is that the
address should tell a runner which part of the site they are in, judged by what
the page actually shows them: nobody opening a finished race is looking at an
event any more, they are reading a result. A finished race whose times are *not*
up yet — or that will never have any: an untimed fun run, a virtual run — stays under
`/events`: it is listed on the **Past** tab (`?view=past`, `PAST_EVENTS_PLAN.md`),
and `/events/[slug]` keeps it, saying registration is closed and promising times
only while a timed race is inside its 14-day window (D5). A race on the Past tab
that does have times links straight to `/results/[slug]`.

Old `/events/[slug]/results...` URLs are permanent (308) redirects in
`next.config.ts` rather than deleted routes, because they are already out in the
world. They pass the event segment straight through, so a stale **cuid** link
still resolves: the destination reads either form via `eventByParam` and sends
the visitor on to the canonical slug via `canonicalResultsPath`
(`src/lib/event-slug.ts`). Build results links with `resultsPath(event)` from
that module rather than writing the path out by hand.

**A runner is addressed by their bib, not by a row id.** `runnerResultPath`
(same module) spells `/results/[slug]/[bib]`. The one exception it carries is a
results sheet imported with a blank bib column — the importer does not reject
those — and such a row falls back to its cuid, because the bare event path is
the winners board and would otherwise swallow it.

### Hosts: the main site and client sites (`CLIENT_SUBDOMAIN_PLAN.md`)
`src/proxy.ts` runs on every page (not `/api`, `_next` or static files) as well
as on `/admin/**`, `/s/**` and `/preview/**`. It reads the host's client label
(`lib/site-host.ts`) and hands it to the app one of two ways
(`PUBLIC_PAGE_CACHE_PLAN.md` Batch 1):

- **The site tree.** Every public page path is **rewritten** to
  `/s/<label>/<path>` (`/s/_main/<path>` on the main site), served by
  `src/app/s/[site]/` (a plain `s`, not the plan's `_s`: an underscore folder
  is private and unrouted, and the `%5Fs` escape breaks Next's dev typegen,
  so `next build` fails after `next dev`). That tree holds the home page, `/events` and
  `/events/[slug]`, `/results`, `/results/[slug]`, `/results/[slug]/full` and
  `/results/[slug]/[bib]` (with their `loading.tsx` and CSS), plus a
  `[...missing]` catch-all, so an address nobody serves gets **that site's own
  branded 404** (`s/[site]/not-found.tsx`). The site is `params.site`, and
  nothing in the tree reads a request API, so **every page is cached per site
  and address (ISR, Batch 2)**: `revalidate = 60` plus a
  `generateStaticParams` returning `[]`, so nothing is built ahead and each
  address is rendered on its first visit, then served from the cache (the
  build table marks them ●; only the `[...missing]` catch-all stays ƒ, so a
  bot's random paths do not each become a cache entry). **Any write drops
  them at once** — the pages carry the `PUBLIC_DATA_TAG` their reads were made
  under (`lib/public-db.ts`). Between writes, what the clock decides (a
  scheduled event going live, sign-ups opening, a race finishing, a promo
  starting or ending) shows **up to 60 s late** (the owner's D1); the wizard
  and checkout judge it live. A render that throws (a dropped Neon
  connection) caches nothing: the previous copy stays and is retried. The
  query is not part of a cached page, so `?view=past` on `/events` and
  `?q=`/`?category=`/`?gender=`/`?page=` on `/results/[slug]/full` are read in the browser, behind a
  Suspense boundary whose fallback is the Upcoming tab and the unfiltered
  table. The browser's URL never shows `/s`; a browser that asks
  for `/s/…` itself is rewritten like any path, to `/s/<this site>/s/…`,
  which is the 404 — nobody picks a site by path.
- **The staff preview.** A cached page cannot read a session, so
  `/events/<slug>` from a browser that carries `admin_token` is rewritten to
  `/preview/<site>/events/<slug>` instead (`app/preview/[site]/`, the same
  `EventDetails` in the same frame, rendered per request), which is where a
  team member's preview of a draft or scheduled event happens. The cached
  copy 404s an unpublished event for everyone. Typed by a browser,
  `/preview/…` is rewritten into the site tree like `/s/…`, and 404s.
- **The header pages.** `/events/[slug]/register`, `/pay/**`, `/track/**`,
  `/feedback`, `/contact`, `/privacy`, `/terms` and `/coming-soon` (`REQUEST_SITE_PAGE` in
  the proxy — **a new page outside the tree must be added there**, or it is
  rewritten into the tree and 404s) and `/admin/**` get the label as
  `x-rao-site`, with the URL as `x-rao-url`, after deleting any the browser
  sent. Each of those folders has a one-line `layout.tsx` re-exporting
  `app/RequestSiteLayout.tsx`, which reads the header for the metadata and the
  frame. The root `not-found.tsx` (a miss under one of those paths) wears the
  main site's frame and reads no request API, because Next renders every
  not-found into each page's payload; the wizard has its own, inside its
  site's frame.

The root layout reads **no** request API: the document, fonts, platform
settings and the main site's metadata (what the dashboard keeps). **On a
client's site** (`crc.runasone.ph`, `crc.localhost:3000`):
`/` → 307 `/events`, and `/admin/**` — the public admin pages included — →
307 to the same path and query on the main host, **before** the session check,
because `admin_token` is host-only. (Under `next dev` that second move is a
refresh page, since Next rewrites a `Location` on the host it thinks it serves
into a bare path.) Staff set a client's subdomain and branding in the client
panel's **Site & branding** section on `/admin/clients`.

**What a client's site shows** (Batch 2). The layout over the page —
`s/[site]/layout.tsx` from the param (`findSiteClient`), `RequestSiteLayout`
from the header (`requestSiteClient`), `lib/site-client.ts` — hands the client
to the navbar and footer (`app/SiteFrame.tsx`): the **client's logo** (its name as a wordmark when none is uploaded)
linking to `/events`, and the client footer (`components/ClientSiteFooter.tsx`,
D9: logo, name, public email / phone, website, socials, Run As One's address
for payment concerns, Privacy / Terms / Feedback, "Powered by Run As One"; no
Organizers column). The developer's credit, "Powered by Triqova" linked to triqova.com
(`components/PoweredBy.tsx`), is in the main site's footer, at the foot of the
dashboard's sidebar (hidden on the collapsed rail) and under the sign-in card,
**never on a client's site**, whose "Powered by Run As One" links to the main site of the same deployment instead (`deploymentOrigin`). `/events` lists only that client's upcoming races
(`clientId`, still `resultsOnly: false`) under its **hero**
(`components/ClientSiteHero.tsx`, the event page's `.event-hero` banner: hero
image, headline — the client's name when only an image is set — and tagline;
none when neither image nor headline is saved, and the usual heading instead).
`/results` lists only its races with results, **results-only races
included**, under the plain heading. The page title is "*Client* | Events &
Results", `metadataBase` is the client's origin, and the **tab icon is the
client's site icon** (`faviconUrl`, a square upload; Run As One's mark when
none is saved — never the logo, which would be stretched). `/privacy`, `/terms`,
`/feedback` and `/track` (linked from the shared Navbar and the client's footer) work there unchanged; `/pay/[token]` is moved to its order's own
site by `ensureEventHost`, so it wears that organizer's branding. An unknown
or archived label is sent to the main site: by `requestSiteClient` on a header
page, path and query kept; in the site tree by the page (the layout cannot see
its path), so `/events` and `/results` go to that path on the main site **with
the query dropped**, and an event or result page goes on to its event's own
site through `ensureEventSite`. Meanwhile the layout brands it as the main
site.

**Wrong host.** `/events/[slug]`, `/results/[slug]`, `/results/[slug]/full`
and `/results/[slug]/[bib]` call `ensureEventSite(event, site, path)` first,
and `/events/[slug]/register` `ensureEventHost(event)`: a client's event
opened anywhere but its client's site goes there, a no-client event goes to
the main site, path kept. The wizard keeps the query too (PayMongo's
`?success=true&orderRef=…`); the site-tree pages drop it, since a page cached
per site cannot read it. Those pages stream
under `loading.tsx`, so the move arrives as Next's in-stream redirect (the
client router, with a meta-refresh fallback) rather than a header 307; same as
the canonical-slug redirects they already made. Each sets
`alternates.canonical` to the page on `eventOrigin(event)`, and its own link
preview — the event's title, date, venue, distances and lowest price, and its
poster as `og:image` (`eventPageMetadata`, §5 `site-client.ts`; results pages
read "<Event> — Official Results"). **On the main site, event and result cards** (home,
`/events`, `/results`) link a client's race straight to its subdomain
(`EventGrid`'s `siteOrigin`, from `eventLinkOrigin(site)`), with no redirect hop.
Off production the site tree's origins come from `deploymentOrigin()`
(`lib/site-host.ts`), not the request: the branch's `*.vercel.app` host on a
preview, `http://localhost:<port>` / `http://<label>.localhost:<port>` in dev —
so in dev those links and canonicals name `localhost` even when the page was
opened on a LAN address.

**Payment comes back to the event's site** (Batch 3). `api/checkout`'s
return URLs, `api/pay/[token]`'s success and cancel URLs, and the
`/pay/[token]` link staff copy or email (`lib/payment-link.ts`) are all built
on `eventOrigin(event, request.url)`: a client's race returns to its
subdomain whichever host the request came from, a no-client race to the main
site. The registration emails carry no other link. Staff's *Copy registration
link* (Unpaid checkouts) still builds on the admin host and reaches the
client's site through `ensureEventHost`.

### The dashboard (`/admin`, gated by `src/proxy.ts`)
**Every dashboard page carries the notification bell** at the right end of its
header (`admin/NotificationsCenter.tsx`, drawn once by `AdminShell` through
`DashboardShell`'s `headerAccessory` — never by a page). It is the owner's
reference component, `components/ui/NotificationBell.tsx` (a bell that swings
and a badge whose digits roll when the unread count rises), ported onto
`framer-motion` without its Radix slot. It sits in a zero-height slot at the
top of `<main>`, sticky from `md` up like the header, scrolling with it below;
every `.admin-header` beside it keeps its right edge clear for it. **Beside
the bell is the account menu** (`admin/AccountMenu.tsx`, the owner's
reference: a round avatar, the name over the role line, a chevron): it
replaced the sidebar's user block and its Settings and Log Out rows. Pressing
it drops the row menus' dropdown (`.action-dropdown-menu` + `.t-dropdown`)
under it — the person again, **the settings pages** (`settings/sections.ts`:
*Profile*, *Security*, *Site Settings* — only with `nav.platform` — and *Your
Access*, each with its `LinkPending` marker and `aria-current` on the page
already open; the
route change folds the menu), then **the *Dark Mode* switch** in a group of
its own, then *Log Out* in red, which shows `BusyLabel` while it signs out.
Dark Mode sits after the pages and before Log Out because the rows above it
go somewhere and it changes the screen in place. The whole 44px row is the
control (`role="switch"`, `aria-checked`), pressing it leaves the menu open,
and the track is transitions.dev's toggle (27, `.t-toggle`, `--toggle-*` in
`globals.css`) — accent blue when on. **The row shows the theme that is on**:
a moon and *Dark Mode*, or a sun and *Light Mode*, the icons crossing over
with the icon swap (09, `.t-icon-swap`) and the words with the text swap
(04, `.t-text-swap` in `globals.css`, its three phases driven by
`swapLabel`). Its accessible name stays *Dark Mode* whatever it shows, since a
switch's name is what it turns on and `aria-checked` says whether. The choice is
**the app's one light/dark choice** (`lib/color-theme.ts`, localStorage
`rao-color-theme`, the system setting until someone picks), the same one the
public navbar's sun/moon writes; the `dash_theme` cookie is gone (2026-11-24).
The colours are right before paint (`<html data-color-theme>`, Paper tokens via
`admin-paper.css`); `useDashboardTheme` puts `data-theme` on `.admin-layout`
after hydration and mirrors it onto `<html>` so portals follow, deleting it on
unmount. The bare sign-in pages follow the same switch.
**The light palette is tokens** (`LIGHT_THEME_PLAN.md` Batches 1–2): the frame,
sidebar, header, this menu, dropdowns, modals, badges, buttons, form
controls, the shared table primitives and toolbar popovers, the bell and the
notification centre, `AlertModal`, `Toast` and every modal panel follow the
switch; what is still dark on the light setting is the pages' own TSX
(Tailwind `white/…` and `gray-…` classes), which Batch 3 converts (§10). From `lg` down the trigger is the avatar and chevron
alone. Both sit in `.dash-header-tools`, the last flex item in every page's
`DashboardHeader` row (handed down from `DashboardShell` through context), so
a long name pushes the title to ellipsise rather than running under it. Pressing the bell
opens **a dialog** — under the bell from `md` up, a bottom sheet on a phone,
portalled to `<body>` — with *All / Unread* sliding tabs (`.t-tabs`), *Mark all
as read*, and the feed under Manila day headings: a tone-coloured icon per
kind, the title (with a *Needs action* chip on the kinds that ask for one), the
sentence, the age and a blue unread dot. **Each row is a link** to where it is
about — a payment to validate opens that race's registrants searched to the
order — which marks it read and keeps the modal up with the row's
`LinkPending` marker until the route changes, which folds it (as the phone
menu does); a notification for the page already on screen folds at once. The wait draws skeleton rows; a failed load offers
*Try Again*. What it lists is §5 `notification-store.ts`, fed by `GET
/api/admin/notifications`, asked on mount, every 10 minutes while the tab is
in view and in use (no click, key or scroll for 15 minutes stops the timer, so
an idle dashboard lets Neon sleep), on return to the tab, on the first touch
after an idle spell and on each open. A bare path (sign-in, register,
invite) has no bell.

**A client viewer's `/admin` is its own page** (`ADMIN_MERGE_PLAN.md` Batch 4,
`admin/ViewerDashboard.tsx`, reading `client-summary.ts`): *Your Events* — four
tiles (Registered Runners, Paid, Awaiting Verification, Unpaid Checkouts) over one card per race: the
poster at 16:9, the events table's own registration badge
(`events/registration-state-badge.ts`, shared so the two never word a state
differently; *Opens …* under Scheduled), title, date and place, the total (paid plus awaiting verification — **an unpaid online checkout is
never a registered runner**), a paid / awaiting / unpaid bar that is
`aria-hidden` with the numbers written beside it in words (unpaid the lighter,
neutral segment), a one-line explanation of unpaid checkouts when a race has
any (the viewer has no list to open), and each category's total with
`N paid · N awaiting` (`· N unpaid` when there are some). **No money, names
or references.** The whole card is pressable: its foot is a tinted bar,
**View race details and report →**, whose link is stretched over the card, so
the card lifts and its border turns blue under the pointer while staying one tab
stop. Each card's **By category (N)** is a closed `<details>` above that link
(opening it does not open the race), so cards in a row share one height with
their bars aligned; while one is open, the grid's cards keep their own heights.
Races still ahead sit under **Upcoming events (N)**; races already run fold
under **Past events (N)**, closed unless nothing is ahead; opened, it shows six
cards and a **Show N more past events · M left** button that adds six at a time
in the browser (`PastEventsGrid.tsx`; no URL change, focus moves to the first
new card). The grid is one
column on a phone and ~340px columns after; a category's counts drop under its name when they cannot share
the line. With no linked race the tiles read 0 over *No events linked yet*,
naming the client. The wait draws four tiles over a section title and three
event cards (`VIEWER_OVERVIEW_SHAPE`). Between the tiles and the cards, one link row —
*Preparing your e-certificate?* … **Read the template guide →** — opens
`/admin/certificate-guide`. A viewer's sidebar is **Dashboard and the
E-Certificate Guide**, Settings in the account menu, and **every other
`/admin` screen answers it with *Not Part of Your View*** (`admin/forbidden.tsx`,
§7) — Settings stays, name, email and password as for anyone.

**`/admin/your-events/[id]` is one of a client viewer's races**
(`CLIENT_RACE_PAGE_PLAN.md` Batches 1–3, `admin/your-events/[id]/page.tsx`, its
sections in `RaceReport.tsx`, reading `client-race-report.ts`). `requireActor()`, then the report decides: a race
the person may not see — another client's, removed, or a made-up id — is the
same *Race not found* panel. Breadcrumb *Your Events*, the race as title, and
Dashboard stays lit in the sidebar (`isActivePath`). **Staff read the same
page** (`SHIRT_COUNT_PLAN.md` D5; `event:view-summary` is every role's),
reached from the Events table's row menu as **Race Report**, under
Registrants; for staff the breadcrumb, and the not-found panel's way back,
is *Events* (`/admin/events`), since their `/admin` is the team dashboard. A wrapping line of the
registration badge, date and place; the four count tiles; then four panels,
each with one sentence saying what it counts: **Slots per Category** (registered,
`N of M slots left` with a fill bar, *Almost full* at 90%, *Full* at the limit,
*No slot limit* when unlimited — taken slots include unpaid checkouts, as on the
public page), **Registrations over Time** (`RegistrationTrend.tsx`: *Last 7
days* and *Busiest day* over a bar chart, a bar per day since the first order —
per week past 62 days — one series and one axis, no library; hovering a bar's
column shows its day and count, and *Show the numbers* opens the same counts as
a grid of day chips across the panel's width, only the days someone
registered; the PDF prints those chips open under *Runners per day*, since a
printed bar has no hover), **Shirt Sizes** (**pieces to order, not runners**,
`SHIRT_COUNT_PLAN.md`: a totals line by type — *8 singlets · 5 T-shirts · 13
pieces*, a type nobody gets left out, the pieces total only when there are two
types — then one block per garment named in the categories' *What's
Included*, singlets first: its name, a *Singlet* / *T-shirt* tag in words,
its piece count, *With* the categories it comes with, and its sizes as
wrapping tiles in chart order. No runners-per-size-by-category view (owner,
2026-10-08): its runner counts read as wrong next to piece counts, and kits
are packed from the Runners list. Spelled-out sizes such as *Large* count as
their code), and **Race Kits**
(pickup, with the pickup place and schedule or a line saying none is set, and
delivery, split *Inside / Outside Province* only where the race asked). On a
race that has add-ons, **Add-ons** sits between Shirt Sizes and Race Kits
(`ADD_ONS_PLAN.md` Batch 4: a block per item with its pieces and a chip per
size or option, the same registrants as the shirts, every item whatever its
seller, in the PDF too). Counts
only; no wide tables, so nothing scrolls sideways on a phone. **Save report as
PDF** prints a light copy of the same sections with a title block (`PrintableCopy`,
below; paper layout in `race-print.css`) — the sizes are what goes to the shirt
supplier. The button is in the page, never the header, and not in a column of
its own: from 640px up it sits at the end of the race's status line
(`.race-toolbar`), above the tiles; on a phone it comes right after Race Kits,
the last printed section, in the guide's *Sending this to your supplier or
team?* panel (`SavePdfPanel`) with a line naming what the PDF holds. The
button says "report", not "Save as PDF", and the screen-only panels below sit
under a dashed rule and a **Not in the PDF** heading (`.race-screen-only`), so
an organizer does not read the six panels as one export. The four tiles sit four, two
or one to a row by the report's own width (a container query), never three
and an orphan. **Payout Summary** (Batch 3, `PayoutSummary.tsx`, reading
`client-payout.ts`) opens the *Not in the PDF* group, **on screen only** — the printed copy is
for a shirt supplier and never carries money, whatever is passed. It is drawn
only for someone holding `event:view-payout` on the race (the race's client
viewer, an owner or an admin; a per-event staff member sees the page without
it): five figures that add up — *Collected*, *Run As One fees* (platform
fees only), *Payment processing fees* (the transaction fee, never naming
PayMongo to a client), *Paid out to you*, *Still owed* (read *Overpaid* when
negative) — five across, or two pairs with *Still owed* across the bottom, or
one column, one plain sentence on where the race stands, then the payouts
latest first as day, method and amount, a return listed as a negative amount
*Returned to Run As One*. Its hint says confirmed payments only. A race
where a runner changed category gets one more sentence under the figures —
"Category changes: 2 category changes added ₱400.00 to Collected, of which
₱150.00 is still to be refunded to runners." — because the changes are already
inside the five figures and a sixth would break the sum. A race with a paid
delivery switch gets one more the same way — "Delivery switches: 1 receipt
switched from pickup to delivery, adding ₱150.00 in delivery fees to what you
are owed." (`LOGISTICS_CHANGE_PLAN.md` L8). A race whose organizer sold
add-ons gets "Add-ons: runners paid ₱700.00 for your add-ons, inside Collected
and owed to you." (`ADD_ONS_PLAN.md` D1); **Run As One's own add-on sales are
left out of *Collected*** — no part of the client's payout — and the note
under it then reads *What runners paid, less Run As One's own add-ons*, with
no amount. **Runners** (Batch 4, `RunnerList.tsx`, reading
`client-runners.ts`) follows it, also **screen only** and only for someone
holding `event:view-runners` on the race: the list a client releases and
ships race kits from, built like the staff Registrants table. Columns: mark
checkbox, runner (name over runner ref), category (the current one, "(from
5K)" and the staff screen's blue **Kit changed** chip when a category change
moved the runner — never its money; `RunnerCells.tsx`), size (the size table's
code; *No shirt* for a package with nothing to wear), a *Paid* / *Awaiting
verification* badge, race kit (*Pickup* / *Delivery*, with the delivery area
under it and, after a delivery switch, "Switched from pickup" — never its
money, nor another receipt's reference (every order ships in its own parcel,
the owner on 2026-10-21), `LOGISTICS_CHANGE_PLAN.md` Session 4; and under
that, *+ COMMEMORATIVE SHIRT (M) × 1* for the add-ons packed in the kit,
`ADD_ONS_PLAN.md` Batch 4 — items and counts, never a price), contact (tap-to-call phone, mailto email that wraps only at its
`@`) and address (the ship-to address for a delivery, the home address for a
pickup, *Not given* on rows from before addresses were asked). A table from
`lg` up, `AdminCardList` with mark boxes and *Mark all on this page* below,
`AdminTablePager` under both (25 a page). Every runner arrives with the page;
the search (name, ref, phone or email, every word must match), the **Filters**
chip (Category, Status, Race Kit, Shirt Size in chart order, Province) and the
paging all run in the browser. **Export to CSV** (`runner-csv.ts`, the screen's columns
with *Changed From* and *Kit Changed* after Category and *Kit Note* — the
switch note, "Switched from pickup" — after Race Kit, the staff
export's quoting, phone-as-text and BOM; `runners_<race>.csv`; an **Add-ons**
column after Shirt Size, `ADD_ONS_PLAN.md` Batch 4) takes the
marked rows when any are marked — the button reads *Export Marked (n)*, with
*Unmark All* beside it — and every filtered row otherwise; it tells the
activity trail first (`list: 'client'`). On a phone, marking slides up the
staff screen's bulk bar (*n marked*, Export, Clear). Left out on purpose
after the owner's look at a competitor's portal: withdrawals, a per-order money
ledger, promo-code tools, inventory allocation and courier stages.

**`/admin/certificate-guide` is the e-certificate template guide**
(`ECERT_GUIDE_PAGE_PLAN.md`, `admin/certificate-guide/`), for **everyone signed
in, client viewers included** — `requireActor()`, not `requireTeamActor()`,
because it is static text with no data in it (§7). It tells an organizer's
designer how to make artwork the app can print on: the layout diagram
(`GuideDiagram`, its content-area band drawn from `CONTENT_AREA_PRESETS`), the
file specs (the size limit read from `MAX_UPLOAD_MB`), what is printed for each
runner (Always / Optional tiles, and a line on the pacer edition), do and
don't, what to send with the file, and a 7-item checklist that is not saved
(`GuideChecklist`). Every number that is a constant in code is read from it, so
the guide cannot drift from the certificate (`GuideDocument`'s header lists
which rule lives where). **Save as PDF** is `window.print()`
over a light copy portalled onto `<body>` (`admin/PrintableCopy.tsx` with
`admin/print-copy.css`, shared with the client race page; the consent
sheet's pattern; the copy sets `data-theme="light"`, so the tokens turn light),
because the designer usually has no account. On paper (`guide-print.css`) a
section is a heading over a hairline rather than a boxed panel, only small
units are kept whole, and the page margin is 0 with the copy inside a
one-cell table whose empty header and footer rows repeat as the margin, so
the browser has nowhere to stamp its date and URL: three A4 pages. **The
button is not in the page header** (no other dashboard screen puts an action
there on a phone): from `xl` up it heads an aside to the right of the
article, sticky under the header, over an **On this page** list (`GuideToc`)
that marks the section being read; a link scrolls to it (instantly under
reduced motion) and replaces the hash, so Back still leaves the page. Below
`xl` the aside is not drawn and the button closes the page in its own
*Sending this to a designer?* panel. Either way its one-line hint says the
print dialog opens with "Save as PDF" as a destination. It is reached from
the sidebar's **Help** group (its own trailing group; unlabelled in a viewer's
two-row sidebar), the quick jump, the viewer's Overview, and a **Template
guide** link under the template upload in E-Certificate Settings, which opens
in a new tab so an unsaved edit is not lost. `robots: noindex`. Its wait is a
document shape (`route-loading-shape.ts`). Everyone else's `/admin` is the
dashboard's **Overview** (`OVERVIEW_PLAN.md` Batch 1), four blocks and no more
— the owner wants the work queue and the numbers, but not a long page:
**tiles** — **Total Revenue (Net)** (`subtotal + deliveryFee − discountAmount`
of PAID orders, plus what moved category changes on them leave the organizer
after their fees and refunds, plus what paid delivery switches on them charged
less PayMongo's cut — the switch fee, all the organizer's — plus the add-ons
the organizer sold (`addOnTotal − addOnRunAsOneTotal`, `ADD_ONS_PLAN.md` D1),
named under the figure as *Includes ₱X in add-on sales* — the settlement
lines' reading, so the tile agrees with Remittances), **Total Registrants** (runners on PAID orders and on bank transfers awaiting verification — the same registrants every screen counts, never an unpaid checkout), **Active
Events** (races not finished, `upcomingEvents`), plus **Platform Fees
Collected** (the `platformFee` of PAID orders plus their moved category
changes' change fees; Run As One's own add-on sales are never in it, and
appear under it as *Plus ₱X in Run As One add-on sales*) for `platform:manage` only — all
**all-time**, with no period selector (per-period money is
`/admin/remittances`). **Every tile is a link**: the money tiles to
`/admin/remittances` for `remittance:manage`, otherwise to `/admin/events`; the
other two to `/admin/events`. Then **Awaiting Verification** — PENDING **bank
transfers** only (an online PENDING waits on PayMongo and is swept by
`pending-expiry.ts`) that still have a live runner (an order emptied by
removing its runners is nobody to verify), the count in the heading (*N orders*), the five **oldest first**, each
with the customer, race, reference, runners, amount and **how long it has
waited** (amber from 48h), each opening
`/admin/events/[id]/registrants?search=<orderRef>`. **With nothing waiting it
is one quiet line** (`.overview-quiet`), not an empty state, so a calm morning
does not lengthen the page. Then **Live Events** — one row per race not
finished, soonest first, up to six (then *All N* to `/admin/events`): title,
runners paid, awaiting verification and — when there are any — on unpaid
checkouts (`heldPlacesByCategory`; only the first two are registrants; on a
multi-category race the words count people through `heldPeopleByEvent`, with
*(N items)* beside them, while the bar and slots count items), a fill
bar with unpaid as a lighter neutral segment, and *N of M slots* (all three
hold a slot) when every option is
capped (else *No slot cap*, the same reading `fullEventIds` gives), and the
date; each opens its registrants, and its *N unpaid checkouts* is its own link
to `?tab=unpaid` (the title's link stretches over the row,
`.overview-row.has-links`, since a link cannot hold another). Hidden when nothing is live. Last, the five
most recent PAID registrations, each reference opening its order the same way
(*View Order* on a phone's card); empty, it offers *Create Event* (or *Go to
Events* without `event:create`). **Everything is counted by the database**
(`overview-data.ts`; the three lists are `OverviewPanels.tsx`) — three
`aggregate`s, two `count`s, two `runner.groupBy`s and three bounded `findMany`s,
run together — never a whole table reduced in JavaScript, and every query goes
through `reachableEvents(actor, 'registration:view')`, so a STAFF member's
queue and numbers cover only assigned races. Dates are the **Manila** day
(`formatInstantDay`). The wait draws the tiles, the queue as its quiet line,
two live rows and the recent list (`route-loading-shape.ts`, `linkPanels`).
There is no *Page Views* tile: it was a placeholder that only ever read `N/A`,
and a metric card that never carries a number teaches an organizer to stop
reading the row. Do not re-add a tile until something real counts behind it · **The sign-in pages are Paper** (2026-11-22): `/admin/login`, `/admin/two-factor`, `/admin/forgot-password`, `/admin/reset-password/[token]` and `/admin/invite/[token]` — and the wait before each (`AuthRouteLoading`) — stand in `admin/AuthPaperFrame.tsx`, which `AdminShell` draws round every bare path except the inquiry; `admin/auth-paper.css` restyles their Auth.css classes inside `.auth-paper` (§9). No navbar or footer: *Back to Run As One* at the foot of the card (no rule above it) and the lockup are the ways home · **`/admin/login`** — a server `page.tsx` that sends a signed-in person (`getActor()`, so a revoked session gets the form, not a loop) on to `next`, and otherwise draws `LoginClient.tsx`, which returns there after sign-in and has a "Keep me signed in" box (30 days, off by default) that the password form sends and the Google link carries as `?keep=1`; `next` is set by `src/proxy.ts` and always read through `safeNextPath` (`lib/next-path.ts`, §7). The password box is the shared `admin/PasswordField.tsx` (reveal button), and both boxes carry autocomplete tokens for password managers (`LOGIN_UX_PLAN.md` Batch 1). It links *Forgot password?* under the password box, and `?reset=1` shows a green "Password updated" banner (Batch 2). Above the form, once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set, **Continue with Google** (`login/GoogleSignInButton.tsx`, Google's light-theme button on the Paper card, Roboto Medium via `next/font`) and an "or" divider; `?error=<code>` shows that code's sentence from `lib/sign-in-errors.ts` and nothing for an unknown code (Batch 3) · **`/admin/two-factor`** (**public**, `noindex`; `TWO_FACTOR_PLAN.md` Batch 3) — the second sign-in step, where both doors land for an account with two-step sign-in on; without a valid pending cookie it redirects to `/admin/login`. `TwoFactorClient.tsx`: one 6-digit box (`inputMode=numeric`, `autocomplete=one-time-code`), *Use a recovery code instead* (swaps the box), *Back to sign in*. A refusal that ends the pending sign-in goes to `/admin/login?error=<code>`; a recovery code shows how many are left before *Continue*, and links Settings › Security when 3 or fewer · **`/admin/forgot-password`** (**public**, `noindex`; Batch 2) — an email box, then "Check your email" whatever the address was; it says an invitation not yet accepted cannot be reset · **`/admin/reset-password/[token]`** (**public**, `noindex`, `referrer: no-referrer`) — a server page that reads the link through `findReset` (`lib/password-reset.ts`): open → `ResetPasswordClient.tsx`, a new password and its confirmation (`PasswordField`, `new-password`), then `/admin/login?reset=1`; used → "already used"; expired, unknown, or an account no longer allowed → "expired"; both with *Request a new link* · **`/admin/register` — the service inquiry,
titled "Inquire About Our Services" and linked as "Our Services" from the
Footer and the sign-in page (`SERVICE_INQUIRY_PLAN.md` O2; the URL is kept so
shared links still work), which since `ADMIN_MERGE_PLAN.md` Batch 3 creates a
`Client` submission and no account** (the sign-in page is drawn without the sidebar and
carries `AuthHomeLink` back to the public site — §8). **Since 2026-11-21 the inquiry is a
public Paper page**: its `page.tsx` wraps it in `SiteFrame` (the main site's navbar and
footer; `isInquiryPath` in `lib/site-look.ts` lets this one `/admin` path through
`ClientLayoutWrapper`), the heading, lead, *See races we have run* and *Already working
with us? Sign in* sit beside the form card from `lg` (above it on a phone), and
`register/inquiry-paper.css` restyles the steps' Auth.css classes inside `.inquiry`; the
frame's `.site-checkout` mark turns PhoneField, StepRail, AdminSelect and
AdminDatePicker (its calendar portal included) light. `admin/loading.tsx` answers a click
to it with the runner on paper, not the dark auth card. The submit button reads *Submit
inquiry* (§9 "The public site is Paper"). A server `page.tsx` carries the
metadata title; the form is `RegisterClient.tsx`. Its copy reads as an inquiry
for a service, never a partnership or an order (S2): the subtitle names every
service, and nothing promises a price or a date. Under the subtitle, while the
form shows and only when a past event exists, one line: *See races we have run*
→ `/events?view=past`, the track record (`PAST_EVENTS_PLAN.md` §3), opening in
a **new tab** because nothing typed is kept until the last step; `page.tsx`
counts the past events (`pastEventsWhere`, a cached `publicDb` read). It is a **three-step form**, not
a sign-up box: *Your organization* (name, kind, city + province, website or
Facebook page, how many events they have run), *You and how to reach you* (the
contact person and their role, email and a `+63` mobile number — **no password**:
its two boxes were removed in Batch 3, and the step's blurb says we reply by
email or phone)
and *What you need* (the services, the event they are for — name, date
and place — the size they expect, a free-text note, and a consent line). The
mobile number is the **runner wizard's own `PhoneField`** — flag, dial code and
country menu — rather than a second phone control built for this page; there is
one right way to type a number on this site and it already existed. It brings
its own `.input-group`, so only its radius and ground are reconciled to this
card, and it gained an optional **`hint`** prop in the same change so small
print lands *above* the error rather than under it (a hint below a red line
reads as part of the complaint). The wizards pass none and are unchanged. "Which
services do you need?" (`ServicesQuestion.tsx`, Batch 2) offers every service
Run As One sells in groups: **Online** (Online Registration, whose hint carries
the payments and promo codes; Results and E-Certificates; Custom Website), **Race day**,
fulfilled through suppliers (Race Timing, Race Bib Production, Race Kit
Fulfilment), *Not Sure Yet* — which cannot share the answer with any other, a
rule `servicesOf` enforces on the route too — and **Coming soon**, greyed,
tagged and not tickable (`COMING_SOON_SERVICES`, dropped by the route). It asks all of it because Run As One decides from it whether and how to run
a race for somebody, and a name and an address are everything a stranger needs
to *look* like an organizer. Required is the
default and the rest is marked *Optional*, because a form that demands an event
date from somebody who has not booked a venue gets a made-up one. The rail's
dots are not buttons (nothing is saved until the last step, and Back is what
goes back); the step's labels are hidden below `sm`, where its own heading says
the same thing. Every rule comes from `lib/organizer-application.ts`, run per
step here and again in the route, with a count at the top of a failed step and
the caret sent to the first control that caused it. Both presses go through
**one submit button** whose label changes: a `type="button"` Continue beside a
`type="submit"` Submit shares its DOM node with React, so the press that
reached step 3 re-typed that node and the form posted itself on arrival. A
sent application replaces the form with what happens next, rather than a green
ribbon (`ThankYouPanel.tsx`) — three numbered steps that **follow the services
chosen** (`signInComing`, §5, which `/admin/clients` will share): with Online
Registration, we read it; we call or email to agree the details, the price and
settlement; **you get your sign-in**, described as a view of the race's
registrations and results while our team runs the rest. Without it, the third
step is **"No sign-in needed"** (S5). Then the address the
reply will go to, which is what stops somebody applying twice an hour later.
Its button goes back to the public site, not to sign-in, since the applicant
has no account yet. **A second application from the same address** is refused
under Email with `ALREADY_APPLIED_MESSAGE` (§5), the route's exact text; the
form recognises it and draws `ReachUs.tsx` beneath it — the saved contact
address and each social channel with a saved link (S3) ·
`/admin/events` (**the list is in the order staff work it**: races still to
come first, soonest at the top, then the races already run, most recent first —
sorted in `events/page.tsx`, which also fixes each row's **No.** (`listNo`) so a
search, filter or column sort never renumbers it. A **Registrants** column
counts the registrants — runners on PAID orders and on bank transfers awaiting
verification, in people not orders, removed runners excluded, the same people
the registrants screen lists (`heldPlacesByCategory` in `pending-expiry.ts`,
three grouped queries for the page; on a multi-category race, people through
`heldPeopleByEvent`, with *N items in all* in the tooltip). The count is a **link to the registrants
screen**; hovering or focusing it opens a tooltip (`.reg-count-tip`, the rail
tooltip's `--tt-*` tokens) splitting it into *Paid / Validated* and *Awaiting
verification*. **Unpaid online checkouts are never in the count**
(`UNPAID_ORDERS_PLAN.md`): a dashed **"+N unpaid"** chip sits beside it, whose
hover or focus explains *Online checkout not paid yet. Expires
automatically.* It links to the registrants screen's **Unpaid checkouts** tab
(`?tab=unpaid`). **One
*Filters* chip at every width** (`FiltersMenu`, §9 — the pattern every table
filter copies) opens a popover (a bottom sheet on a phone) holding **Client** (only
for `platform:manage`, built from the listed races' clients plus *No client
yet*) and **Registration Status** (the `REGISTRATION_STATES` labels); the
filters narrow the data before the table, so search, sort and the pager work
inside the result. The row menu carries **Race Report** under Registrants
(the race's `/admin/your-events/[id]` page, which staff read as the client
does),
**Publish Event** (**Change Publishing** on a live row; `PublishModal`, the
same `PublishPicker` as the create form, `EVENT_PUBLISH_PLAN.md`): publish now,
schedule it, or — only while the event has **no registrations** — back to
draft. A draft row wears a neutral *Draft* badge beside its title, a scheduled
one an amber *Scheduled* badge with *Goes live Oct 20, 8:00 AM* quietly under it (the hour matters for a same-day schedule); a published row wears none. And
**Manage Sign-Ups** (`ManageSignUpsModal` + `useManageSignUps`, 2026-11-08),
which replaced the three items Schedule, Pause and Close Sign-Ups and the old
`RegistrationScheduleModal`: one item, hidden on a race already run, opening a
modal that shows the row's badge and dates at the top, then **when sign-ups
open** and **when they close** (the same `RegistrationOpeningPicker` the forms
use, `kind="closing"` for the second), and **Pause Registration** with its
note — all three under one **Save Changes**, which PATCHes only what changed
and always sends the pause with a date so the route infers nothing. Apart from
them, in a red box, **Close Sign-Ups** (after a confirm) ends registration for
good, and on a closed row the same box offers **Reopen Sign-Ups**, which sends
whatever the settings above changed in the same PATCH, so an edit made first is
not lost; Close sends only the closure. Reopening a race whose stored closing
date has passed sends a date still ahead or none, so it really reopens (the
owner's Q3). A
scheduled row shows *Opens …* under its badge, a row with a closing date ahead
*Closes …*, and a row closed by its date *Closed …*. Runners see *Registration
Closed* on the event page (naming the date when a closing date did it), a
*Closed* chip on listing cards, and both checkout routes refuse with 409.
**The table lists only races that take sign-ups here**: `reachableEvents(actor)`
AND `resultsOnly: false` (`RESULTS_NAV_PLAN.md` R5, Batch 3) — a results-only
event lives under Results alone, so every row here has registrants, a race
report and sign-ups to schedule, pause or close. The special results-only row
(a muted **—** for Registrants and a menu cut down to Manage Results, Edit and
Delete) was removed in that plan's Batch 4 once none could reach the table;
the `EXTERNAL` registration state and its *Results only* badge stay, because
the server gates and the edit form still use them. The table is
`EventsTableClient` (toolbar, table, cards) over `event-columns.tsx`,
`EventRowCells.tsx` (the cells the table and card share), `DeleteEventModal`
and `useEventRowActions` (the delete request) and `useManageSignUps` (the sign-up requests).
Plus `/new` and `/[id]/edit` — both open on an optional **Client** picker
(`events/EventClientField.tsx`, `AdminSelect`: *No client yet* plus every live
client, and an archived one only when the race is already linked to it), drawn
**only for `platform:manage`** — it asks `admin/clients/options` and renders
nothing on a 403, and the form sends `clientId` only when it drew the picker;
below `sm` both keep Cancel and Save in a bar
stuck to the foot of the screen, below `lg` an uploaded image's Remove is a bar
under it rather than a hover overlay, and the certificate preview comes above
its controls. **The edit screen's E-Certificate is one line** linking to the race's results workspace
(*Open in Results* → `/admin/results/[id]`), and the form no longer sends the certificate fields
(`RESULTS_NAV_PLAN.md` Batch 2), so two screens never edit the same setting. **Both forms' Publishing & Sign-ups panel** (`events/PublishingPanel.tsx`) asks, in order, when runners see the event (create only; edit points at Publish Event), when they can register, and **when registration closes** (*Until Race Day* / *On A Set Date*, default 11:59 PM, checked before Save with the routes' own `closingProblem`); **the edit form adds Pause Registration and a Close Registration switch** under them (`[id]/edit/RegistrationHoldFields.tsx`), and a newly switched-on Close asks for a confirm before the save (`[id]/edit/useSignUpWindow.ts`); a race closed by its date says so under the switch and names what reopens it. **The edit screen's After the Race panel** (`events/AfterRacePanel.tsx`, `PAST_EVENTS_PLAN.md` D7) holds the **photo albums** (`photoAlbums`, every event: up to 5 cards — *Album 1*, *Album 2*… — each a link, https only and at most 500 characters, and an optional name for its button; *Add Album* and a remove per card; a refusal names the album by number and shows under its card) and the switch **This race has timed results** (`timedResults`), hidden on a virtual run and a results-only race; it starts where the event's kind puts it (on for a race, off for a fun run) and pressing it stores staff's choice. The registration hold's switch and note are `[id]/edit/RegistrationHoldFields.tsx`. **Both forms' category cards, race events only,** carry an *Offer a Bib + Medal Option* switch (`events/BibMedalFields.tsx`) revealing its price, slot limit, inclusions (prefilled Race Bib / Finisher Medal) and runner count, a clearable **Goes On Sale** date and time (`AdminDatePicker` `withTime`, default 8:00 AM, blank meaning the save itself; `Category.opensAt`) and a sentence under it saying what runners are offered until then and that the full option stops selling by itself from then on. There is no *Stop Selling the Full Option* switch any more (owner, 2026-11-10): shirts running out early is answered by bringing the date forward or clearing it, and the sentence says so. An option already closed by hand (`closed`) shows *Full Option Closed by Hand*, on, as the way to reopen it; it disappears once switched off. It saves with the form; the child row is folded into its parent's card and never listed as its own, and a refusal comes back as `bibMedalFault` and shows under its field (§5 `bib-medal.ts`). **The edit screen's Add-ons panel** (`events/AddOnsPanel.tsx`, `ADD_ONS_PLAN.md` Batch 1, between the distances-or-packages panel and Bank Accounts; hidden on a results-only race) lists the optional items sold with an entry as cards at every width — poster thumbnail, name, price, options, per-runner limit, a *Sold by Organizer* / *Sold by Run As One* badge, *Off* / *Sold out* / *Sales closed*, `sold / limit` (or "N sold · no stock limit"), categories and cutoff — each with an *On sale* `AdminSwitch` and icon-plus-label chips **Edit**, **Move Up**, **Move Down** and **Delete** (red; replaced by "Already bought, so it can only be switched off." once any order named it). **It saves as it goes** through `/api/admin/events/[id]/add-ons`, not through Update Event, and says so. *Add Add-on* / *Edit* open `events/AddOnFormModal.tsx`, **portalled to `<body>`** (the edit screen is one `<form>`; its submit stops propagation so the event is not saved too): Name (uppercase as typed), Description, Price (₱), Poster (`PosterField` with its new `label` / `hint`), *What the runner picks* (`AdminSelect`: No options, Shirt sizes, Custom options → a comma list), Most per runner, Stock (blank is no limit), Sales close (`AdminDatePicker` `withTime`, clearable), *Who can buy it* (the promo form's segmented category picker, when the event has more than one) and *Sold by*; each refusal from `addOnFromInput` shows under its own box. **E-Certificate Settings**
(under Results only: the workspace and step 3 of `/admin/results/new`) is
`results/[id]/CertificateSettingsPanel.tsx`, moved there from `events/` in
`RESULTS_NAV_PLAN.md` Batch 4: the
template upload with a **Template guide** link under it (`/admin/certificate-guide`, new tab), then — once there is a template — the designed layout's controls (content area top/bottom with *With sponsors* / *Clean template* presets,
text color, accent, which fields show, byline position and height) or, for a legacy event, its three sliders and a
*Switch to designed layout* button; beside them the **real PDF** drawn by `buildCertificatePdf` on a sample
runner (with a *Long name* sample), regenerated 500ms after the last change and always a link away for a
phone (§5 `e-certificate.ts`); the edit screen ends with a **read-only
Promotions panel**: what a runner registering for this race can be given, its status and
its conditions, with a link through to the marketing screen. Read-only on
purpose — one screen owns promotions, and a second place to edit them is a
second place for them to drift) · `/admin/events/[id]/registrants/new`
(**Add Registration**, `STAFF_REGISTRATION_PLAN.md` step 4: a full page, not a
modal, reached from the registrants toolbar's *Add Registration* button (user-plus
icon + label), which shows only for `registration:create` holders and never on a
results-only race; anyone else reads *Event not found*. Staff encode a runner — or a
group, *Add Another Runner* up to `MAX_RUNNERS_PER_ORDER` — who registered over
Messenger or a call. Each runner is a panel (`StaffRunnerFields.tsx`) with
`RunnerEditModal`'s field set (`AdminSelect`, `AdminDatePicker`,
`RunnerAddressEditor` with an `idPrefix` per runner) plus the category, shirt size
when the category asks it, *Same as Runner N* for the address, the guardian (name,
relationship, tick) for a runner 12 or under on race day, and the add-ons on sale
for that category. `StaffOrderPanel.tsx` holds the kit (pickup, or delivery to
Runner 1's home with ZIP and landmark, the area asked when the tiers differ), the
payment screenshot (compressed like the correction modal's), the Reference No., *Paid to*
(`PaidToSelect`), for `registration:validate` holders an optional tick *I checked
the money landed in {account}* (off by default; on, the order is saved **PAID**
and the button reads *Save as Paid*), and the required tick *The runner agreed
to the waiver (over Messenger or a call)*. *Phone* and *Contact Phone* are the website's `PhoneField` (country picker, digits
only, capped at that country's length, stored E.164), and the email and both
phones are checked by the wizard's `validateRunner` as staff leave them, not
only on Save. *Running Community* is `AdminCommunityField` (the
website picker's rules in the admin's look: approved clubs suggested, a
write-in via *Add "…"* that the save sends to the Communities review queue and
that the order's other runners are then offered). Runner 2 onwards has *Same email as
Runner 1* and *Same emergency contact as Runner 1*, both on by default, showing
Runner 1's values read-only; the copy is made when the order is checked and
sent (`resolvedRunners`), and a copied field's error is reported on Runner 1. The **Total** panel takes a promo code (Apply / Remove) and
shows the server's quote of the order as it stands (`…/registrations/quote`,
re-asked 350 ms after a priced field changes, never polled); a ₱0 order is
refused. Runners are checked with the wizard's `validateRunners`; a failed save
keeps every value and puts a focusable *things to fix* list at the top, each
item a link to its field; a runner already registered names the other order as a
link, a reused reference its holder. A save goes to the registrants list
searched to the new order ref. Rows of a STAFF order carry an **Encoded by
{name}** chip (neutral) under the status, in the table, the cards and the
detail modal (`registrant-rows.ts` `encodedBy`, `EncodedByBadge`)) ·
`/admin/events/[id]/registrants` (**one row per runner on a multi-category event**, `person-rows.tsx`: the medals listed in it, *Which item?* (`ItemPicker.tsx`) before an action on one of them, the CSV one line per item; **Change
category** (`CATEGORY_CHANGE_PLAN.md` Session 2): a row-menu item with icon and
label, on a PAID order and for `registration:edit`, opens `CategoryChangeModal`
— the options as radio tiles with seats left (full ones and the current one
disabled), the live quote computed in the browser by `quoteCategoryChange` on
the preview's numbers — **an option that would be a downgrade is disabled,
"Downgrade not offered yet", while `DOWNGRADES_ON_HOLD` (`category-change-settings.ts`)** — (the amount paid beside the order's real total, an
*Estimated* chip with `BASIS_ESTIMATE_COPY` when it is a guess, the list price,
the fee, then *Nothing to pay* / *Refund due* / *Not refunded*), the kit
difference, *Runner paid a different amount?* (the amount actually paid, with a
required reason, D3), and a button
naming its effect ("Change to 10K"). **An upgrade** (Session 3) asks *How does
the runner pay?* (`CategoryChangePaymentChoice.tsx`), offering **only the way the
entry was paid** (`paymentChoicesForOrder`; a single way is shown already chosen):
*Send a payment link* for an online payer (the
transaction fee joins the quote, seat held 24 hours, the created email goes out
with the link), *Will pay by GCash or bank* (no fee, held 7 days, the email says
where to send it) or *Already paid by GCash or bank* for a bank-transfer payer (reference number and an
optional screenshot, shrunk in the browser, recorded in the same step so the
runner moves at once); the button says what happens ("Hold Seat & Send Link").
The quote panel is `CategoryChangeQuote.tsx`. The Category cell, card and detail modal read the row's
`categoryChanges` through `category-change-display.tsx`: **"10K (from 5K)"**
measured from the first applied change, a blue **Kit changed** chip (its list
in the title on the table, in words on the card and modal), and an amber
"₱X to refund" while a downgrade's refund is unrecorded, and an amber
**"₱X due · to 10K"** while an upgrade waits for its payment — and while it
waits the row's status reads **BALANCE DUE** (amber) in place of PAID, in the
table, the card, the detail modal and the export's Status column
(`displayStatus`); it reads PAID again once the change applies, is cancelled or
expires. Display only: the order stays `PAID` underneath, so the status filter
and the tab counts still count it as paid. A delivery switch waiting for its fee
reads **BALANCE DUE** the same way, and once the runner sent its GCash or bank
proof on the link the row reads **FOR VALIDATION** (blue, `FOR_VALIDATION`; not
PENDING, which is an entry's own payment) and joins the *Needs Validation*
queue and the bell (`needsValidation`, `proofForValidation`; the owner,
2026-10-20). So does a GCash or bank upgrade whose runner sent proof on its link
(`changeForValidation`), validated in its *Category Payment* modal. **Paid to** (`PAYMENT_CHANNELS_PLAN.md` Batch 3, `registrants/paid-to.tsx`): the race's account names come from page.tsx through `PaidToAccountsProvider`; the detail modal shows *Paid to* (or *Untagged*) on every bank transfer, and where Validate Payment is offered it is a picker that starts at the runner's pick, shared with the receipt lightbox (`usePaymentStatus`); the row menu's one-press Validate keeps the runner's pick. *Category Payment* and *Delivery Payment* show the same picker under the proof, *Record payment* and both *Already paid* forms ask it beside the reference, and *Correct Payment* has a *Paid to* section. An *Untagged* order is tagged through *Correct Payment* (D3); there is no separate row-menu item. **Paid to filter** (Batch 5): the Filters sheet's *Paid to* group lists the race's accounts in the runner's order, any other account name a row carries, then *PayMongo* and *Untagged* when a row has one (`paidToFilterOptions`); it filters a **Paid To** column that is hidden by default (`initialColumnVisibility`; the View chip shows it), matching by channel key so "GCash" and "gcash" are one wallet. `?paidTo=untagged` (or `paymongo`, `account:<name>`) starts it on (`paidToFilterFromUrl`), read once like `?search=`. **Correct Payment** (`PAYMENT_CORRECTION_PLAN.md` Batch 2) is a row-menu item (receipt icon + label) for `registration:correct-payment` holders on a bank-transfer order (`isManualPayment` on the row) that is PENDING or PAID (`payment-correction-rules.ts`, client-safe). `PaymentCorrectionModal.tsx` shows the Transaction No. and proof on file beside the corrected field (prefilled) and a proof drop zone (`uploads.ts` accept list, `image-compress.ts` `proof`), the method read-only as *Bank transfer*, and a required reason (≤200, counted). PENDING, or a *Paid to*-only change on PAID (owner, 2026-11-21): a confirm, then save. PAID with a new Transaction No. or proof (`correctionNeedsStepUp`): a *Resend the receipt with the corrected details* tick, and Save opens `StepUpDialog` first (action `registration.correct-payment`, the order id); the token is kept for a retry after a 400 / 409 and dropped after a 200 / 403 (a 403 reopens the dialog). It sends `expectedStatus`, shows the route's errors as they come, and on a 200 patches every row of the order and the open detail modal (`withPaymentCorrection`) and toasts what was corrected and whether the receipt went. The detail modal then reads *Corrected Nov 7 by Ana — see history* (`latestPaymentCorrections`, one query per page, linking to `orderActivityPath`). **Switching a receipt between kit pickup and delivery** (`LOGISTICS_CHANGE_PLAN.md` Revision 2, the owner on 2026-10-20: per transaction, from the registrants; the Pickup & Delivery screen was removed) is in each runner's **row menu**, for the runner's whole receipt — every runner of a group registration offers the same switch and moves with it (L2). The page reads `readEventReceipts` (`logistics-receipts.ts`) beside its own list and hands it to `useOrderSwitch.tsx`, which decides each row's items: *Switch to Delivery* or *Switch to Pickup* (`registration:edit`, while `canSwitch` allows it, L3/L11/L13), **Delivery Payment** while a switch waits for its fee (`OrderSwitchModal.tsx`; a receipt's past switches are read in the row's one **History** since 2026-10-21, below: the kits' method, where each parcel ships (never another receipt's: one fee per order), the waiting switch and, read like validating a registrant's bank transfer (the owner, 2026-10-20), once the runner sent GCash or bank proof on the link: that proof at once (`proof:view`; a PDF as a card), full screen in `ProofLightbox` (its `src` and `amountLabel` props, *Delivery Fee*), and **Validate Payment** (`registration:validate`, `useValidateSwitch`) in the footer and the viewer — one press, the record-payment route with the runner's reference, their screenshot kept. `WaitingSwitchActions.tsx` adds only *Send email by hand* (`registration:email`) when Resend refused the *confirm and pay* email (`lastEmailError` with no `createdEmailSentAt`) and *Cancel switch* (`registration:edit`) after a confirm that, once proof is in, says the runner paid and is not refunded. No payment-link buttons and no *Record payment* form: the runner pays on the link in the email, and proof sent another way is recorded with *Already paid*. The history, `SwitchHistory.tsx`, gives a paid switch's reference, *View proof* (the same viewer) and *Send email by hand* through `SwitchEmailModal.tsx`). *Switch to …* opens `ShipKitsPanel` (state in `useShipKits.ts`, sections in `ship-kits-fields.tsx`) **for that receipt alone, mounted with `key={receipt.id}`** so nothing typed for one receipt shows on another (R3): to delivery, **confirm and send** (Revision 3b T12, the owner after trying RM-1D5EEF1B): no address to type — a card says the switch starts from Runner 1's home address (the runner may change it on the link) or, with no home address on file (or the area to pick, L5), that the runner types it on the link and the fee follows, with the tiers listed; then how the runner pays and **Send to Runner**, which sends the switch with no address (`awaitsAddress`; the row reads "Waiting for address · to delivery", *Delivery Payment* "Waiting for the runner to give the address on the link", no *Record payment*). Only *Already paid* (T13) opens the address, laid out like the wizard's Logistics step (`ship-kits-address.tsx`) — *Deliver to Runner 1's home address* as a card with *Change* (which opens `RunnerAddressEditor` holding it, with *Use Runner 1's home address* to go back), or, when Runner 1 has no whole home address on file (registered before `RUNNER_ADDRESS_PLAN.md`), the editable fields straight away with no claim it came from home; the zone's fee line under it ("Inside Tarlac: delivery fee ₱150.00"); *ZIP Code* and *Landmark / Delivery Instructions* (optional); and *Someone else will receive the kit* with the receiver's name and mobile (`PhoneField`), all joined by the checkout's `composeDeliveryAddress` so a switched order reads like one that chose delivery at checkout (a receiver ticked but left blank holds the save), every kit to that one address as one parcel (no per-runner shipping since 2026-10-20), the delivery area when it is not and the tiers differ, the live `quoteLogisticsChange` quote (the address's tier, whatever other receipts ship there), *Online* or *GCash or bank* by how the order was paid, **or *Already paid, record it now*** for staff with `registration:validate` on any receipt (the owner's addition to Session 4: a runner who sent the fee by GCash or bank before asking; it asks the reference and an optional screenshot shrunk by `image-compress.ts`, applies at once and emails only *switched*), and an optional reason; *Switch to Delivery*, *Send to Runner* or *Record & Switch to Delivery*; with a fee to come, a line says the runner gets a link to confirm the address and receiver and pay (Revision 3 T1), so staff need only pick how it is paid. Back to pickup refunds nothing (L9), and any receipt may go back on its own. A save or a Cancel toasts and re-reads the page (`router.refresh()`), since it moves other rows and the counts; a refusal alerts and re-reads. After a switch, a payment or a Cancel the page re-reads itself (`router.refresh()`) and the table takes the fresh rows. The **Logistics cell** and card read the row's `logisticsChanges` through `logistics-change-display.tsx` — a blue **Pickup → Delivery** (or Delivery → Pickup) chip measured from the first applied switch, and an amber **"₱X due · to delivery"** while a switch waits, or a blue **"Proof submitted · to delivery"** once the runner sent the GCash or bank proof on the link (the modal adds the reference and that it waits until the switch deadline). The export keeps **Logistics Note** after *Delivery Address* ("SWITCHED FROM PICKUP", or "DELIVERY SWITCH PROOF SUBMITTED"). The order's status is not changed by an awaiting switch. **A runner's category changes have their own modal** (`CategoryChangesModal.tsx`,
the owner, 2026-10-21: out of *Registrant Details*, which had grown long, and
opened like the switch's *Delivery Payment*): the row menu offers **Category
Payment** while an upgrade waits for its money (`useCategoryChanges.tsx`, read
by anyone who sees the row). **Past changes are in the row's one History**
(the owner, 2026-10-21, fewer menu items): **History** (`useRegistrantHistory.tsx`,
`RegistrantHistoryModal.tsx`) replaces *Category Changes* and *Switch History*,
offered once the runner has a category change or the receipt a switch, with
two sections — the Category line and `CategoryChangeHistory` (*Category
changes*), then the kits' method, where they ship and `SwitchHistoryList`
(*Pickup & delivery switches*, whose *View proof* opens a read-only viewer). While *Category Payment* is offered, *Change
Category* is not (one open change per runner, D10), as *Switch to …* goes while
a switch waits. It shows the order and runner, the Category line with
its chips, and the history (`CategoryChangeHistory.tsx`), with **Validate
Payment** in its footer once the runner's proof is in. The detail modal keeps
only the Category line. The history lists each move newest first with its money line,
who and when, *Record refund* (`registration:validate`) and, when the applied
or created email never went out, *Send by hand* through `CategoryChangeEmailModal`
— the same `ManualEmailModal` panel. An upgrade waiting for its payment says how
it is to be paid and until when its seat is held, with `AwaitingChangeActions`:
the buttons following how it is paid — **online**: *Copy payment link* /
*Email payment link* (`registration:email`) and no *Record payment*, because
PayMongo's webhook (or the runner reopening the link) applies it; **GCash or
bank**: *Email how to pay* (`registration:email`, the accounts and QR codes, no
link to copy) and *Record payment* (`registration:validate`; reference +
screenshot, applies it) — and *Cancel change* (`registration:edit`, after a
confirm). **Once the runner sent GCash or bank proof on the link** (the owner,
2026-10-20) the card says so with the reference and that the seat is held until
it is validated or the deadline, shows the screenshot at once (`ProofPreview`,
`proof:view`; a PDF as a card), full screen in `ProofLightbox` (*Category
Change*), and **Validate Payment** (`registration:validate`, `useValidateChange`)
replaces *Email how to pay* and *Record payment*, in the card and the viewer —
one press, the record-payment route with the runner's reference, their
screenshot kept; *Cancel change*'s confirm then says the runner paid and is not
refunded. The routes enforce the same: `payment-link` refuses `copy` on a bank
change (400) and `record-payment` refuses an online one (409). A paid one says how it
was paid, the fee and reference, and *View screenshot* (`proof:view`, the same
viewer). The
**export** (`registrant-csv.ts`) carries the move too: **Changed From** (the
category the runner started in) and **Kit Changed** ("Added: Medal · Removed:
Singlet") after *Category*, read by the same `categoryMove`, blank for a runner
who never moved or moved back. **Paid To** (`PAYMENT_CHANNELS_PLAN.md` Batch 5)
follows *Payment Method*: *PayMongo* for an online order, the account name for
a tagged bank transfer, blank for an untagged one and for a complimentary
order (§5 `payment-channel.ts` `channelOf`, through `rowChannel` in
`paid-to.tsx`, from the row's `paymentMethodCode`). The Unpaid checkouts
export has no Paid To: those orders were never paid, so there is no channel
to report. Rows are built in `registrant-rows.ts`. **An online
order appears only once PayMongo has confirmed it** — an unpaid or expired card /
QRPh / GCash / Maya order is filtered out by `listedRegistrationWhere()` in
`lib/pending-expiry.ts`; bank transfers are always listed. **Two tabs**
(`RegistrantsTabs`, the `.t-tabs` sliding tabs, chosen in the URL as
`?tab=unpaid`, switched with `history.replaceState` and both panels kept
mounted): *Registrants (n)* is everything below, so it counts every listed
row, a CANCELLED or REFUNDED order that kept its runner included, and can
read higher than the overview and the events table (kept by the owner,
2026-10-05) (its Reference cell carries,
under the reference, when the order was placed: `registeredAtLabel`, the
order's `createdAt` in Manila, shared by every runner of a group; the CSV
export carries it as *Registered At*, spelled `2026-10-03 08:46` so Excel
sorts it as a date), and **Unpaid checkouts (n)**
(`UnpaidCheckoutsList`, `UNPAID_ORDERS_PLAN.md` Batch 3) lists the online
orders that list leaves out, from its own query (`unpaidFollowUpWhere`) so they
never reach the registrants count, selection or CSV. Built like the
registrants table (owner, 2026-10-05): search (reference, any runner's name,
email, phone), a Filters chip (Status, Payment), the View chip
(`ColumnsViewMenu`, shared with the registrants toolbar), mark / unmark
checkboxes (`selectionColumn`, shared), a **No.** fixed per order oldest first
(`listNo`), sortable headers, Sort below `lg`, **Export to CSV** (its own file,
`unpaid_checkouts_<event-title>_<YYYY-MM-DD_HHmm>.csv` (timestamp since 2026-11-18),
`buildUnpaidCheckoutCsv`: one line per order with *Submitted At*, the marked
rows or every filtered row), and `AdminTablePager`, all off one TanStack
table. One row per order:
reference and created time, runners, the first runner's email and phone,
method and amount, and *Awaiting payment · Expires by …* (`expiresBy`, the real
sweep schedule) or *Expired …*. Expired ones stay until race day. n counts
runners still awaiting payment, the same number as "+N unpaid" (except that covered orders below are left out of n; "+N unpaid" elsewhere still counts them). **Covered orders** (`DUPLICATE_ORDERS_PLAN.md`, §5 `runner-match.ts`): an order whose every runner is already on a PAID order or a pending bank transfer is hidden until the toolbar's **Show Covered (n)** and reads *Registered in RM-…*; its status is untouched, so it is back if that transfer is rejected or cancelled. One only partly covered stays listed with *2 of 5 runners registered in RM-…*. The registrants tab marks a runner on two live orders with a red **Possible Duplicate · RM-…** chip in the Status cell, linking to the other order. Nothing on a
row is editable. **Each row has a ⋮ menu** (`UnpaidCheckoutActions`,
`UNPAID_FOLLOWUP_PLAN.md` Batch 1), icon and label on every item, in the order
staff need it: **Check payment** first (`UNPAID_ORDERS_PLAN.md` Batch 4), which
asks PayMongo whether the order was paid before anyone chases the runner — a
QRPh payment can land while its webhook never does. A found payment on a
PENDING order marks it PAID and the page refreshes, moving it to the
Registrants tab; on an EXPIRED order it says *Paid after it expired* and
changes nothing; otherwise *No payment found*. Then **Call**, **Text (SMS)**
and **Email** (`tel:`, `sms:`, `mailto:` with the reference in the subject,
opened in place so a phone hands them to its dialer or apps), **Copy contact**
(name, email, phone, reference; a toast confirms) and **Log follow-up…**
(`FollowUpModal`: one of *Contacted*, *No answer*, *Will pay*, *Not
interested*, *Wrong number*, and an optional note up to 300 characters). The
**Follow-up** column (and a line on the card) shows the latest one — outcome,
who, "2h ago", the note — or *Not contacted yet*, read with
`latestFollowUps` in one query; Filters gains **Follow-up** (Not contacted yet
and each outcome). Every event role sees the tab and may use the contact items
and log a follow-up (`registration:view`); Check payment only
`registration:validate` (OWNER, ADMIN, EVENT_MANAGER, VALIDATOR).
**Cancel order…** (`UNPAID_FOLLOWUP_PLAN.md` Batch 2, danger tone, last in the
menu, `registration:validate`, PENDING rows only) opens `CancelOrderModal`: a
required reason (*Runner declined*, *Duplicate order*, *Test order*, or
*Other* in the staff member's words, up to 200 characters), then the status
route's PENDING → CANCELLED with that `reason` and `expectedStatus: 'PENDING'`,
so the slot and promo go back at once and the trail line says why. A
cancelled order leaves the default view and the count but stays on the tab
until race day under **Filters → Status → Cancelled**, its badge reading who
cancelled it, when and why; its menu keeps only Call, Text, Email and Copy
contact. It never reaches the Registrants tab (`isCancelledCheckout`).
**Copy payment link** (`UNPAID_FOLLOWUP_PLAN.md` Batch 3,
`registration:email`, PENDING rows) asks `payment-link` for a `/pay/[token]`
URL, copies it (or shows it to copy by hand when the browser refuses the
clipboard) and refreshes, since the first link moves the hold and the row's
*Expires by* with it. An EXPIRED row offers **Copy registration link**
instead (the event's `/register`, decision D5).
**Send payment link** and **Send by hand…** (Batch 4, same gate, PENDING
rows) sit under it. The first asks for an `info` confirm naming the quota
(1 of the 100 a day), emails the link through Resend and refreshes; a send
Resend refuses opens Send by hand with the rendered email and Resend's reason.
Send by hand opens `PaymentLinkEmailModal` — the registrants tab's
`ManualEmailModal` panel (preview, *Copy formatted email*, *Open in my
email app*) whose *Mark as sent* logs the follow-up *Link sent*. With rows
marked, the toolbar shows **Send payment link to N** (pending rows only,
behind a confirm naming the N emails and how many marked rows are skipped),
sending one order at a time and naming at the end any that did not go out.
Rows are keyed by order id, so a mark stays on its order when filters change.
**The list is
in registration order, oldest first, and nothing an organizer does to a row ever
moves it.** Both levels of the fetch say so — `orderBy: { createdAt: 'asc' }` on
the registrations and `orderBy: { runnerNo: 'asc' }` on the runners inside each
one. Neither had an ordering before, and without one Postgres returns rows in
whatever order it finds them on disk: every `UPDATE` rewrites its row at the end
of the heap, so validating a payment or saving a remark silently reshuffled the
table, and a group's `-2` could print above its `-1`. The **No.** column is the
registrant's own number, assigned on the server off that order (`regNo`) rather
than being the row's position on screen — filter down to the unpaid orders and
the numbers still read 3, 7, 12, which says who those people are, where a row
index renumbered everyone 1, 2, 3 and said nothing; how many rows are in view is
what the footer's "1-25 of 143" is for. It is a reading of the list as it stands
and **not a bib number** — cancel an early order and everyone behind it shifts up
— so anything that must survive that needs a column of its own.
A validator's queue is therefore a **filter, never a sort**: the *Needs
Validation* toolbar chip collects the rows that are `PENDING` **and** bank
transfer (`needsValidation`, the same pair that decides whether the detail modal
and the lightbox offer a Validate button — an online PENDING is an abandoned
checkout `pending-expiry.ts` sweeps on its own, with nothing for a person to do),
and it wears the amber of the PENDING badge it collects. Sorting those to the top
instead would pull a row out from under the cursor the moment it was validated,
costing the admin their place in the list and the sight of the badge turning
green where they clicked — the same reason the feedback screen
*finds* unread messages rather than sorting them up. The Status column stays
sortable for anyone who wants to group by it deliberately.
Rows whose email
never went out carry an **Email Unsent** badge, the *Unsent Email* queue lists
exactly those, and a mail icon opens the manual-send modal. **The toolbar**
(2026-11-25, the owner) is one line on a desktop: Search · Filters · **Needs
Attention** · View … **More** · **Add Registration**. *Needs Attention*
(`NeedsAttentionMenu.tsx`) holds the work queues — *Needs Validation* and
*Unsent Email*, each with its count — and shows the total on the chip even
closed (red while an email is unsent, else amber); one queue at a time, named
on the chip with a ✕ beside it. *More* (`ToolbarMoreMenu.tsx`) holds *Export
to CSV*, its note saying whether it takes the ticked rows or the filtered list.
*Add Registration* (`registration:create`, not on a results-only race) is the
one filled button. On a phone: Search, then Filters · Sort, then Needs
Attention, then More · Add Registration. **`?search=`
prefills the search box**, which is how the marketing screen's redemptions panel
links straight to one order. **Home address** (`RUNNER_ADDRESS_PLAN.md` Batch 3):
each row carries the four `Runner` address parts raw (for the edit modal) and
`homeAddress` joined by `formatRunnerAddress`; a hideable **Province** column
(also on the cards) feeds a *Province* group in the Filters sheet, with "NOT ON
FILE" for rows from before addresses were collected; the detail modal prints the
whole address; the CSV gains *Home Address* and *Province* columns. On a
**`deliverySplit`** order page.tsx groups the runners with `shipmentsFor` (the
rule the checkout charged by), so each row's *Delivery Address* / *Delivery Area*
— on screen and in the CSV — is that runner's own parcel rather than "N/A", and
the detail modal lists every parcel of the order and who is in it
(`DeliveryParcels` in `registrant-display.tsx`, grouped from the rows on screen
so a corrected address regroups at once). The edit modal lives in
`RunnerEditModal.tsx` (split out of the table) with the address in
`RunnerAddressEditor.tsx`: AdminSelects over the PSGC lists, falling back to text
where a list is missing, optional, but all four parts once any is typed. **Minors** (`GUARDIAN_CONSENT_PLAN.md` Batch 4):
page.tsx marks each row `isMinor` / `ageOnRaceDay` against `event.date` and
carries the guardian columns (the consent time worded in Manila by
`formatEventInstant`). A minor wears a blue *Minor* chip (`.status-badge.info`,
the informational tone) beside the name in the table, the card and the detail
modal; the modal's Birthdate adds "· N on race day", and a **Parent/Guardian
Consent** block shows the guardian, relationship and when consent was given — or
an amber *No guardian consent on file* line for a minor without one — with a
*Print guardian consent* link (new tab). The block also shows for a non-minor
who has a guardian on file, so a birthdate corrected upward does not hide what
was agreed. The *Filters* sheet gains an **Age → Minors (12 and under)** option,
offered only when the race has one, applied to the data like the two queues.
The CSV adds *Guardian Name*, *Guardian Relationship* and *Guardian Consent At*
after Birthdate. The edit modal shows *Guardian Name* (uppercase, uppercase
sample placeholder) and a *Relationship* `AdminSelect` whenever the edited
birthdate makes the runner a minor or a guardian is on file, and **warns but
never blocks** when a minor has no consent from the form — staff are correcting
data, not registering. **Pacers** (`PACER_DISCOUNT_PLAN.md` Batch 3): page.tsx
marks each row `isPacer` from the order's own `discountType` snapshot — never
from the promo code, which staff may since have paused or deleted — and
`isComplimentary` from its payment method. A pacer's order wears a blue *Pacer*
chip **under the status rather than beside the name**, because it explains the
status: the row reads PAID with nothing collected, which without the chip looks
like a payment somebody forgot to record. It is drawn in `RegistrantStatusBadges`
(`registrant-display.tsx`), so the table cell and the card's badge row carry it alike. The *Filters* sheet
gains a **Type → Pacers** option, offered only when the race has one and applied
to the data like Age and the two queues; the CSV gains a **Pacer** column
(`YES` or blank) between *Payment Method* and *Promo Code*, so the race-day
sheet can be sorted on it. The detail modal repeats the chip beside the name and
prints *Complimentary: pacer entry* under the payment method, and its status
line now reads "Free entry — nothing was charged, so there was nothing to
settle." instead of claiming PayMongo settled it (`statusProvenance`, §5). A
complimentary order **cannot** reach the *Needs Validation* queue or the bell:
both ask for PENDING **and** bank transfer, and it is neither. (Both also take a
paid order whose delivery switch's or upgrade's proof waits, FOR VALIDATION,
since 2026-10-20.) **An order the promo price lock priced** (2026-10-22,
`Registration.priceLockedAt`) prints a quiet *Promo price held from <Manila
time>* under its Discount in the detail modal
(`RegistrantTransactionFields.tsx`), and the CSV gains a **Promo Price Held
From** column right after *Promo Code*, blank on every other order. The client
viewer's runner list shows no discount, so it shows no lock either.
**The export's file is `registrants_<event-title>_<YYYY-MM-DD_HHmm>.csv`** (2026-10-23, the
owner; local 24h `fileTimestamp` added 2026-11-18; it was `registrants_event_<id>.csv`), slugged by `fileSlug` as the
client's `runners_<race>.csv` is, and its last column is **Payment Remarks**
— the validator's `Registration.remarks`, on every runner of the order, which
until then stayed on screen only.
**Per-runner money columns** (2026-10-26, staff's request): *Order Discount*
and *Order Total* repeat on every runner of a group, so they cannot be summed.
After them come **Entry Price, Runner Discount, Registration Fee, Admin Fee,
Delivery Fee, Transaction Fee, Runner Total** and **Free Entry** (`YES` on the
free runner of a deal or a pacer). These are this runner's own share, split by
`runner-money.ts` (§5) in `registrant-rows.ts` as `runnerMoney`, so a group's
Runner Totals sum to its Order Total once. Delivery and transaction fees sit
on the order's first runner only (the owner's call).
**Add-ons** (`ADD_ONS_PLAN.md` Batch 4): an **Add-ons** column after Size
(`COMMEMORATIVE SHIRT (M) × 1, CAP × 1`, in the View chip, **hidden by default
on a race where nobody bought one**, `initialColumnVisibility`), an *Add-ons*
field on the cards for a runner who bought one, an **Add-ons** filter group
(*Any add-on*, then each item bought; offered only when someone bought one;
picks by item, not size), the runner's lines under *Race Details* in the detail
modal and the order's *Add-ons (whole order)* amount above *Order Total*, and
an **Add-on Items** CSV column (the lines as text) right before the *Add-ons*
money column. **Split before that edit:** the order-wide remark and email-mark
row patches moved to `registrant-row-patches.ts`, the guardian consent block
to `RegistrantGuardianConsent.tsx`.
**The screen was split in the same change** — it was the repository's largest
file at 2,571 lines. `RegistrantDetailModal.tsx` is the panel (it holds no state
of its own; every way onward calls back to a modal the table owns),
`registrant-display.tsx` the tones and chips the table, the cards and the modal
must agree on, and `registrant-csv.ts` the export's columns and its
Excel-proofing. `RegistrantsTable.tsx` keeps the toolbar, the table, the cards
and the four write modals. **Split again** for `UNPAID_ORDERS_PLAN.md` Batch 2,
when it had grown back to 1,737 lines, with no change in behaviour: the columns
are `registrant-columns.tsx`, a row's Remarks/Email buttons and menu
`RegistrantRowActions.tsx`, the toolbar and its filters `RegistrantsToolbar.tsx`
(`useRegistrantQueues` holds the four filters that narrow the data rather than
a column), and the remarks, manual-email and delete/bulk-delete modals
`RemarksModal.tsx`, `ManualEmailModal.tsx` and `DeleteRegistrantModals.tsx`,
each with a `use…Modal` hook that owns its state and hands the result back.
`RegistrantsTable.tsx` keeps the runners, the one table instance, the desktop
table, the cards, the bulk bar and the edit modal's state. ·
`/admin/events/[id]/registrants/[runnerId]/consent`
(**the printable guardian consent**, Batch 4): the dashboard frame with a back
link and a *Print* button (`window.print()`, **no PDF library**) over a
white paper sheet — headed by the Run As One lockup (`RunAsOneLogo`, its `--logo-*` pinned to the light palette so the wordmark is dark on paper whatever the dashboard theme; **the owner wants the client's or event's own logo there once a dashboard setting for one exists**, with Run As One kept as the fallback) — the event, the runner (reference, category, birthdate and
age on race day), the guardian and when they consented online, the consent
sentence naming the child, the event's resolved waiver, and blank signature and
date lines for the guardian and for the staff member at kit claiming. With no
consent on file the guardian's name and relationship print as blanks to fill in
by hand. Scoped like the registrants screen (the organizer's event,
`registration:view`); a runner not on this event is *Runner not found*. A
runner who is not a minor still gets the sheet, under an amber screen-only note
saying so. Printing works by portalling a second copy of the sheet onto
`<body>` (`PrintableSheet`), because the dashboard shell is a fixed-height
scroller that would clip it; `consent-sheet.css` is scoped to its own classes
and its print rules fire only on a page carrying that copy
(`body:has(> .consent-print-copy)`), so printing any other dashboard page is
untouched. The paper's black-on-white is a deliberate literal, not theme
tokens. The **detail modal has two doors** — a click anywhere on
the row (`RegistrantsDataTable` `onRowClick`; the Reference is also a button for a
keyboard; a click on a checkbox, button, link or the menu is left to it, and the
eye that sat beside the Reference was dropped, owner 2026-11-21) and *View
Details* at the top of the row's actions menu — because
an organizer who has already opened the menu to edit or validate should not have
to close it to read the order first; both open the same modal, and the menu's
entry looks the runner up in the live list rather than carrying a captured row,
so it never shows a stale copy. **Below `lg` the list is cards** (Mobile
Batch 3): the Category, Logistics and Payment lists sit in the one *Filters* chip at every
width (`FiltersMenu`; the two queue chips stay chips beside it), below `sm` selecting
rows raises a bulk bar at the foot of the screen in place of the toolbar's red
chip, and the detail modal is a full-height sheet whose footer carries Proof,
Remarks and Email beside Validate. A card does not open on a tap (the owner's
call covered the table rows only); its ⋯ menu's *View Details* is the door there. The **proof of payment opens full screen**
(`ProofLightbox.tsx`) — from the thumbnail itself or the *View fullscreen* link
beside the heading — with zoom (buttons, wheel, pinch, double-click, anchored on
the point being read), pan (drag or arrow keys, so the drag is never the only
way), rotate (phone photos of deposit slips arrive sideways) and *Open in a new
tab*; the 300px thumbnail says a slip was uploaded, it does not let anyone read a
reference number off one. **A receipt is not always a photo** — a transfer done
in a banking app is confirmed by an emailed PDF, and a runner may upload that
rather than screenshot it — so a proof whose stored pathname ends in `.pdf`
(`isPdfProof`, carried onto the row as `proofIsPdf` by the server page) gets a
labelled card where the thumbnail would be, and a frame holding the document
where the image would be. The browser's own PDF viewer owns zoom, rotation and
paging there, so those tools leave the toolbar rather than sitting dead in it,
and *Open in a new tab* is repeated in words under the frame for a browser that
will not display a PDF inline. The order's own **Order Total, Transaction No. and
status are printed under the image**, and a PENDING bank transfer carries
*Validate Payment* there too, because matching the receipt against the order was
otherwise done across two screens from memory. Portalled to `<body>`, since the
detail modal's frame is `overflow-hidden` and would clip it) ·
`/admin/results/[id]` (moved from `/admin/events/[id]/results`, which redirects — see the Results menu below; the uploader detects the sheet's real header row —
timing exports open with banner rows — and maps columns by sheet index, not by
label; Chip and Gun Time print to whole seconds like everywhere else —
§5, `race-time.ts`. **Below `lg` the finishers are cards** (Mobile Batch 4):
the name truncating, a Bib chip, then category, gender, both ranks and both
times. **A pacer's row carries a blue *Pacer* badge** (beside the name in the
table, beside the Bib chip on a card), and the same
pacer-free Category and Gender Rank the public pages print (`withPacerRanks`):
a pacer reads "-" and sorts after every ranked finisher, everyone behind them
has moved up. The stored upload is untouched. Every picker in the uploader is `AdminSelect`, one to a row with its
label above it on a phone. The Header Row picker lists each row's first labels
as small print and spells out the chosen row's columns under the field, and
*Process & Upload Results* sits in a footer that stays on screen. **On a results-only event each sheet's Target Category also offers *Create category from sheet name*** (`TargetCategoryPicker`, RESULTS_ONLY_EVENT_PLAN Batch 6), its small print naming the category as it will be stored (uppercase); chosen, a required Distance field opens under it, pre-filled from the sheet name (`guessDistance`: "5K Results" → 5K, "10KM" → 10K) or left blank to type. A blank distance, or a sheet whose name the event already has as a category, is named in the error and marked on that sheet before anything is sent; the success line names the categories created. So a results-only event can be created with no categories at all and get them from the upload) · `/admin/events/[id]/pacers` (**this race's pacers**, `PACER_DISCOUNT_PLAN.md` Batch 1, reached from the events table's row menu as *Pacers*, which also carries the count — "Pacers · 3 not sent" — so a forgotten pacer is visible without opening the screen. `promo:manage`, the same verb its routes ask, and a no-permission reads as "Event not found." exactly as Registrants and Results do. Rows are **grouped by category** in the event's own order, each group naming its distance beside its name, and each row carries the pacer, their bib (or a quiet *Not set*), the code in monospace with a copy button, the state (*Registered* with a link to that order on the registrants list, *Paused*, or *Not yet used*), the amber *Code not sent* chip and the blue *Admin fee waived* chip. The amber reminder line sits above everything as a `role="status"`, so a *Mark as sent* is heard as well as seen; every chip carries an icon as well as a colour, because a colour on its own is not a message. *Add Pacer* opens `.admin-modal-panel` with Category (`AdminSelect`, preselected when the race has one), Pacer name (an **uppercase** sample placeholder, because the name is stored and shown uppercase), an **optional Bib number** (it is what keeps the pacer off the Race Winners podium, and bibs often come later), an optional **Pace group** ("SUB1", "1:00" — printed on the pacer's e-certificate; also on *Edit*, and a *Pace group* column beside *Bib*) and the *Include admin fee in discount* switch — the new shared `.admin-switch-row` (`role="switch"`, the whole row is the target, `.t-toggle`'s motion), **disabled with its reason in the hint** for anyone but the Super Admin, since the person who may not use a control is exactly the person who needs to be told why. The row menu says what each item does with an icon and a label — Copy code, Mark as sent, *Edit details* (`EditPacerModal.tsx`: name, bib and pace group; it replaced Rename when the bib arrived — a late or swapped bib and a mistyped name are the same kind of correction), Pause, *Waive / Charge admin fee* (Super Admin only, withheld by not passing its handler) and Delete — and the Actions cells sit under their column header. **Copying is not sending**: the copy button never marks a code as sent, or the reminder would hide the one pacer it exists for. Delete is offered only while the code is unclaimed; once a pacer has registered, Pause is the answer and the route refuses the other. Under the intro sits **"N of M pacers registered"** (Batch 3), counted in the client from the rows on screen with the same `isPacerRegistered` each row's chip reads, so adding or deleting a pacer moves it at once and the line can never disagree with the list; the amber reminder above says what is still owed to the pacers, this says what they have done with it. Cards below `lg`, and the route fallback draws this shape) · `/admin/marketing` (promotions: the kind, the event it is scoped to, what it
requires — the form runs *Discount type → value (a `%` or `₱` box, for the per-runner kinds) → Event → Applies to* (per-runner kinds with an event: *All categories* and one toggle per category with its distance, in the claim picker's frame, cleared when the event changes) *→ How runners get it* (Automatic disabled with a reason for the per-runner kinds) *→ Runner limit* (shared per-runner code only; vouchers show "Each voucher covers one runner" instead); the Discount column prints "20% off" with "10K, 21K only" in small print and Used reads "12 of 50 runners" for a shared per-runner code; the page has **no Filters sheet** yet, so there is no type filter, whether it is claimed by a code, a voucher batch or automatically,
**how much it has given away**, and a row menu to view its redemptions, edit,
duplicate, pause or delete — *Duplicate* is the create form with the row's own
values in it and no route of its own, blanking only what has to be unique (the
code or name, the batch label and its size) and dropping the dates when the
promotion being copied has already ended, so a copy is never born expired;
a promotion in its last three days carries an amber *Ends in 3 days* line under
its Active badge — a batch collapses into one row that opens to be copied, on
the same searchable, sortable, paginated table the events and registrants
screens use. Three metric cards: Running Now, Times Redeemed and **Given
Away**, the last being the Given column added up. **Below `lg` the promotions
are cards** (Mobile Batch 4), with *Redemptions* as the footer's shortcut beside
⋯. A voucher batch opens inside its card through a **"Show N codes"
disclosure** (transitions.dev's accordion, `.t-acc` in `globals.css`), which
reads the same `expanded` state as the table's second row, with a 44px
*Copy all codes*. The create / edit / duplicate form and the Redemptions panel
are on `.admin-modal-panel`, with Save in a footer that stays in reach. Below
`sm` the claim picker and every pair of boxes stack, and each category's price
row becomes one block, with a visible caption on each box) ·
`/admin/settings` (**grouped into four pages, reached from the account menu** — the owner's call, 2026-09-18, after the single page grew too long; there is **no section tab strip on the pages themselves**, the menu is the navigation. The groups live in `settings/sections.ts`; `settings/account.ts` `loadOwnAccount(actor)` is the one read of the person's own row, redirecting to sign-in when it is gone. **`/admin/settings` = Profile** — an optional **profile photo** (picked, centre-cropped and shrunk to a 256px JPEG in the browser, saved at once through `admin/profile/avatar`, shown in the account menu in place of the initial), then name, sign-in email and, for a StaffAccount only, an optional mobile number (`PhoneField`; the Organizer row has no phone column). **Changing the email opens a Current Password box** and the route requires it. **A client viewer's email is read-only** and names the admin email to write to — only Run As One's staff change it. **`/admin/settings/security`**: **Password** (a change signs out every other device, owner and staff alike); **Two-step Sign-in** for everyone (`settings/TwoFactorPanel.tsx`, `TWO_FACTOR_PLAN.md` Batch 2; left out while `TOTP_ENCRYPTION_KEY` is unset unless it is already on): *Off* with **Turn On Two-Step Sign-in** → step 1 a server-drawn QR plus the key in fours, step 2 the first 6-digit code (`one-time-code`, numeric) → the ten recovery codes, shown once, with Copy, Download .txt and an **I saved these codes** tick that unlocks Done; *On* says since when and how many recovery codes are left (a warning at 3 or fewer), with **New Recovery Codes** (asks a code) and **Turn Off** (asks the password and a code). Sign-in does not ask for the code until Batch 3; **Google Sign-in** for staff and client viewers, never the owner (`settings/GooglePanel.tsx`; shown once Google sign-in is set up, or while a link remains): *Linked* with a Current Password box and **Unlink Google** (`admin/profile/google`), or *Not linked* with how a link is made; **Sign-in Activity** for everyone — the last sign-in (`lastLoginAt`, recorded on both account tables) and **Sign out other devices**, which asks first, posts to `admin/profile/sessions` and keeps this browser signed in. **`/admin/settings/site`** (Site Settings; `forbidden()` for anyone holding neither `platform:manage` nor `org:settings`, and hidden from their menu): for `platform:manage` (Super Admin *and* Admin, by the owner's call) the **Admin Email** panel — the one address the footer, the 404, feedback, coming-soon, Terms, Privacy and organizer sign-up pages and every email use; its hint warns when the address is off the Resend-verified domain, so mail keeps its default sender — and beside it the **Social Links** panel, one box per channel (brand glyph on the label, sample address as placeholder), each checked on blur and on Save with `socialLinkError`; an empty box hides that icon in the footer. The two save separately. Then, for `org:settings` only (the **Super Admin** — an Admin does not see it), the **Default Platform Fee** panel: one peso box (`readPlatformFee`), saving through `admin/platform-fee`, whose hint says plainly it **only affects new events** — existing events keep their own fee. **Both forms end with a "Publishing & Sign-ups" panel** (`PublishingPanel`, 2026-10-17, the owner's call after staff read the publish and registration-opening controls as duplicates): two numbered questions, **1. When can runners see this event?** (`PublishPicker`: *Save As Draft* — the default — *Publish Now*, *Schedule Publishing* with a Manila date and time; on the edit form a read-only sentence pointing to the events list's Publish item instead) and **2. When can runners register?** (`RegistrationOpeningPicker`, its cards now *When It Goes Public* / *On A Later Date*; it left *Registration & Fees*), then the edit form's Pause Registration (an `AdminSwitch`, like Logistics' delivery toggle, not a browser checkbox), then a live blue sentence (`describeTimeline` in `publish-draft.ts`) saying what runners will experience — while paused on a live event it says only that sign-ups are paused, since a hold outranks the schedule. An opening set before a scheduled publish time is refused under the opening field (`openingBeforePublish`, D8). The create form's submit button says which publish answer it carries (*Save As Draft* / *Publish Event* / *Schedule Event*). **`/admin/events/new` is a server shell** (`page.tsx`, `requireTeamActor`) that reads `Organizer.adminFee` and hands the client form (`NewEventForm.tsx`) its starting Admin Fee, so there is no flash of a hardcoded ₱60. **Both forms open with an Event Format panel** (`EventFormatPanel`, `VIRTUAL_RUN_PLAN.md` D3): two cards, *On-site Race* / *Virtual Run*, drawn like the distances-or-packages cards; locked with its reason once the event has a registration, and absent on a results-only race. Choosing *Virtual Run* swaps Basic Information's Date and Location for **Run Window Starts / Run Window Ends** and hides Start / End Time (the hidden values stay in the draft); `basicInfoProblem` in `event-form-draft.ts` names a missing or backwards window under its field. One Create Event button either way. On the events table a virtual run carries a blue **Virtual** badge beside its title, its Date reads as the range, and its row menu has no *Pacers* item; `/admin/events/[id]/pacers` on a virtual run says *Virtual runs have no pacers.* **The create and edit forms share their panels** (`admin/events/`: `BasicInfoPanel`, `EventOptionsPanel`, `BankAccountsPanel`, `LogisticsPanel`, `RegistrationFeesPanel`, `PublishingPanel` — whose `children` slot holds the edit form's registration hold — and `EventFormResultModals`), so a change to a section is made once; each form file keeps only its draft, validation and save. **Neither form moves a race between Events and Results** (the Move to Results switch was removed 2026-10-15, the owner's call): the create form makes races that take sign-ups, a results-only race is made from `/admin/results/new`, and the event PUT ignores `resultsOnly` and keeps the stored value; a race made in the wrong place is recreated. A save lands where the race lives (`/admin/results/[id]` or `/admin/events`), and a results-only race's edit form reads **Results › {title}** / *Edit Details* with Cancel back to its workspace. For a results-only race the form shows only client, title, date, location, province (`EventProvinceField`, moved up from Logistics), an optional cover and each category's name and distance — the type picker, prices, slot limits, inclusions, posters, description, times, highlights, size chart and the Bank Accounts, Logistics, Registration & Fees and (on edit) Promotions panels are hidden, the opening and delivery checks are skipped. The edit form's E-Certificate is only the line linking to the results workspace (see the edit screen above). **`/admin/settings/access`** (Your Access), read-only (`settings/AccessPanels.tsx`): **Your Role** with its `ROLE_HINTS` sentence, for Super Admin / Admin the matrix's list of what the role may do, for Staff each assigned race with its event role and a link to its registrants, for a client viewer its organization) · `/admin/team` (**who can sign in to
this organizer, and to what** — `team:manage` only, anyone else gets the
admin's 404. Three metric cards (Active Members, Invitations Waiting — expired
ones included, since each needs a resend — and Suspended) over the admin's one
table: the **owner is always the first row and has no menu**, because the
owner is the Organizer row and not a membership, then everyone else in
invitation order, which never changes under an action. Columns: Member (with a
*You* chip, and a *Two-step on* chip — `admin/TwoStepChip` — for anyone with
two-step sign-in on, the owner included), Role, Events (a STAFF member's races with their role on each),
Status (with *Link expires Sep 20* under a waiting invitation), Last Sign-In.
The row menu (`TeamActionsMenu`) offers Edit Access, then **Resend
Invitation** for someone who has not accepted or **Suspend / Reinstate** for
someone who has, then **Reset Two-Step Sign-in** for a member who has it on
(`TWO_FACTOR_PLAN.md` D4: a `confirm` saying they are signed out and
emailed), then Remove from Team / Revoke Invitation. A row the viewer
may not manage — the owner, themselves, or an admin when they are only an
admin — shows a dash with a tooltip saying why. **Invite and Edit Access are
one form** on the t-modal frame: name and email (invite only), a Role picker
offering only what `grantableRoles` allows, and for Staff a list of event +
role rows whose pickers never offer an event already chosen in another row.
Every refusal lands under its field. A failed invitation email is an `alert`,
not a toast, because it needs acting on. Under the table, `RolesPanel` draws
the permission matrix straight from `permissions.ts`) · `/admin/activity` (**the
trail read back — "sino ang gumawa nito"**. `activity:view` only (owner and
admin); anyone else gets the admin's 404. **Paged on the server**, unlike every
other admin table: the filters are the URL (`activity.ts`, §5) and one page of
rows crosses the wire. Search (order reference, name, event) and the one
*Filters* chip (`FiltersMenu`, like every table): **Dates** (Today, Last 7 days,
Last 30 days, Choose dates — one at a time, nothing checked is any time; Choose
dates opens From / To boxes on the page under the toolbar), **Person** (everyone
who appears in the trail, removed members included, with *Staff · email* as
small print), **Event**, and **Activity** (the shelves such as *All personal
data*, then each verb). Person, Event and Activity **take several values**:
checked values within one filter widen it, the filters narrow one another, and
the URL carries them comma-separated (`person=a,b`). **Newest first and never re-sorted**: no sortable headers, no
select or `No.` column, and once a reader pages past the first screen the
reading is pinned (`asOf`), so new entries wait in a blue *N newer entries ·
Show* chip rather than shifting the rows being read. Entries sit under Manila
day headings (*Today · Sep 15*). Columns: Time, Person (name, then *Staff ·
email*), What happened (the verb's label, a failed sign-in as a red badge, and
the entry's sentence), Event (*Deleted event* when the race is gone), and a
Details chevron opening a second row (plain content, no boxed panel) with what changed field by field, the
exact instant, IP address and device; a payment correction's details add **Open old proof** / **Open new proof** (`activity-row-parts.tsx`, through `admin/proof/[id]?path=`; the screen is split into `ActivityTable.tsx`, `ActivityCards.tsx` and `activity-row-parts.tsx`). **Below `lg`** the same page is
`AdminCardList` cards per day, the details behind a *Show details* accordion
(`.t-acc`). The pager is `AdminTablePager` at 25 / 50 / 100 a page) ·
`/admin/invite/[token]` (**public**, `noindex`, `referrer: no-referrer` — where
the invitation email lands, a team member's or a client viewer's (Batch 3: a
`VIEWER` invitation is titled *Your sign-in for {client}* and says what the
view shows instead of listing races and roles; an archived client's link reads
as expired). It says which organizer and exactly which races and
roles before asking for anything; a new person confirms their name and chooses
a password, **someone who already has an account enters the one they have**.
An unknown, used, expired or malformed link all get the same designed "This
link has expired" page with the way back to sign-in) · `/admin/[...missing]` →
the admin's own 404.

**`/admin/results` is the Results menu** (`RESULTS_NAV_PLAN.md` Batch 1),
under Races after Events, with the `Trophy` icon and the same `nav.events`
check. It lists every race whose results live here: `reachableEvents(actor)`
AND (`resultsOnly` OR at least one `RaceResult`), the most recent race first.
Nothing is stored to mark a race as listed — a results-only event is on it
from creation, a normal one from its first result, and a normal event without
results is not. Columns: No., Event Name, Date, **Type** (*Registered here*,
`info`, or *Results only*, `neutral` — `results/result-row.ts`), **Finishers**
(`_count.raceResults`; *No results yet* instead of 0), **Certificate**
(*Custom* when `certificateTemplate` is set, else *Default* — Run As One's own
is always there) and **Client**; search also reads the hidden location. One
*Filters* chip holds **Type** and, for `platform:manage`, **Client**. Below
`lg` the rows are `AdminCardList` cards. The row menu is `RowActionsMenu`,
icon and label on every item: **Open Results**
(`/admin/results/[id]`), **View Public
Page** (`/results/[slug]`, new tab, only with results), **Edit Details**
(`/admin/events/[id]/edit`, `event:edit`) and **Delete** (results-only rows
only, `event:delete`, through the Events table's `DeleteEventModal` and
`useEventRowActions`; the modal names the uploaded results that go with it).
**Add Results** (`event:create` only) opens `/admin/results/new`.
`RowActionsMenu` items take **`to`** for an in-app page (a `next/link` that
keeps the menu open on `LinkPending`, as `EventActionsMenu` does), beside
`href` for a new tab. Files: `results/page.tsx`, `ResultsListClient.tsx`,
`result-columns.tsx`, `result-row.ts`.

**`/admin/results/new` starts a race's results, the whole job on one page**
(`RESULTS_NAV_PLAN.md` Batch 3, R2). `event:create`, the verb its POST asks;
without it the page is `AdminNotFound` with the way back to Results.
Breadcrumb **Results › Add Results**. It first asks with two large radio cards,
built like the create form's event type (`EventOptionsPanel`), then shows that
choice's three numbered steps — **1** the race, **2. Upload results** and
**3. E-Certificate**, both marked *- optional* — and **one Save at the foot**
whose label names what it will save (*Save Race*, *Save Race and Results*,
*Save Race, Results and Certificate*, *Save Results*…). The owner chose this
over details-then-*Save and Continue*, which confused staff. Steps 2 and 3 only
gather: the uploader runs in its **prepare mode** (`ResultsUploaderClient`
`onPrepared`; its modal's button reads *Use These Results*), and the step holds
a summary — finishers, sheets, the categories it will create, skipped sheets —
with *Change file* (the modal reopens with its mapping) and *Remove*; the
certificate step is the shared `CertificateSettingsPanel` on the page's draft
(its template image uploads when picked, as everywhere; the setting waits).
**Event is already in the system**: step 1 is a searchable picker (`EventPicker`)
— loaded on the server as `reachableEvents(actor)` AND `resultsOnly: false` AND
no `RaceResult` AND `date <= today()` (R6), most recent first, with each race's
categories and current certificate, searched on the page by title or client;
choosing one folds the list into the race with *Change race*, and steps 2 and 3
show locked ("Choose the race first.") until then. With nothing to save, Save
is disabled and the line above it says why. **Results only, registration was
elsewhere**: step 1 is `BasicInfoPanel` with `resultsOnly` and the title
*1. Details*; a missing title, date or location is named in the error.
**Save** (`save-new-results.ts`) is up to three requests to existing routes in
order — `POST /api/admin/events` (`resultsOnly: true`, `eventType` RACE,
`categories: []`; results-only only), the upload route, the certificate PUT —
then opens `/admin/results/[id]`. A failure before anything is stored keeps the
page as it was and says why; one after opens the race's workspace anyway and
names the part that did not save and where to redo it, so a second Save can
never make a second race. The upload and certificate requests are
`results-upload.ts` `postResults` and `certificate-draft.ts` `saveCertificate`,
which the workspace uses too. **`?client=<id>`** is *Add Results* on a
client's application (`SERVICE_INQUIRY_PLAN.md` Batch 4): the page reads the
client on the server and opens with **Results only** already chosen (the
question stays, so staff can switch), the client linked and its first event's
name, date and location filled in, all editable. The date is kept only when it
is today or past (R6); a future one is left blank. The parameter is honoured
only for `platform:manage` and a client that is not archived; anyone else, or
an unknown id, gets the page as if it had none, and the form still sends
`clientId` only once its picker says the actor may link one. Files: `results/new/page.tsx`,
`NewResultsClient.tsx`, `EventPicker.tsx`, `ExistingRaceFlow.tsx`,
`ResultsOnlyFlow.tsx`, `ResultsSteps.tsx`, `save-new-results.ts`.

**`/admin/results/[id]` is one race's results workspace** (`RESULTS_NAV_PLAN.md`
Batch 2). It moved from `/admin/events/[id]/results` with its uploader pieces
(`git mv`); the old address is a **308 in `next.config.ts`**, so bookmarks and
old links land on the same race. The upload API did not move
(`/api/admin/events/[id]/results/upload`). Breadcrumb **Results › {title}**;
scope and gate are the old page's — `organizerId: actor.orgId` and
`event:view`, a miss is `AdminNotFound`. **Two shapes, decided by the rows**:
with **no `RaceResult`** it is the create layout, three numbered panels —
**1. Details**, **2. Upload results** (the existing `ResultsUploaderClient`
button and modal; on a results-only event it says a sheet can make its own
category) and **3. E-Certificate**; **with results** it is Details, the
results table with its re-upload, and the E-Certificate. **Details is
read-only** (`EventDetailsPanel.tsx`, R4): event, date, location, client,
categories and the *Registered here* / *Results only* badge, with **Edit
Event** (registered here) or **Edit details** (results only) to
`/admin/events/[id]/edit`, shown only with `event:edit`. **E-Certificate**
(`CertificateWorkspacePanel.tsx`) mounts the shared `CertificateSettingsPanel`
on `useEventImageUpload` and saves with **Save Certificate** through `PUT
/api/admin/events/[id]/certificate`, enabled only once something changed;
without `event:edit` the panel is shown disabled with a line saying why and
no Save. Its starting state is `certificate-draft.ts` (moved from the edit
form's draft, rules unchanged). **Manage Results** in the Events row menu
links here, which covers R3: the table when there are results, the create
layout when there are none. **The results table has a row menu**
(`RESULTS_ROW_ACTIONS_PLAN.md` Batches 2–3, `use-runner-actions.tsx`), shown
with `results:manage` on every race. **Every row has Edit details** first
(`ResultFormModal.tsx`, Batch 3): name (uppercased as typed), bib, gender
(`AdminSelect`, Male / Female, or the sheet's own word kept), category and
status (`AdminSelect`), chip and gun time; one column on a phone, two from
`sm`, Cancel and Save in the footer; a refusal lands under the field it names.
**Changing the bib warns** that the runner's page moves to
`/results/[slug]/{new bib}` and a shared link to the old one stops working. A
hand-edited row wears a quiet **Edited** badge, and a row not FINISHED its
status (**DQ**); its ranks read "-". The re-upload modal names the count of
edited rows above *Process & Upload Results* ("3 results were corrected by
hand. Uploading this file replaces them."). **Add runner** sits beside
*Upload results* (`AddRunnerButton.tsx`, Batch 4, `results:manage` only): the
same form with nothing filled (a race of one category has it chosen) and a
bib required, for a finisher the sheet left out. It shows above the table, and
in the create layout's Upload step once the race has a category (a race with
none makes its categories from the sheet). A runner added here wears **Added**
(its `editedAt` equals its `createdAt`; `handMade` in `runner-row.ts`) until
it is edited, when it reads *Edited*; both are counted in the re-upload
warning, which names each kind ("1 result was added and 2 were corrected by
hand."), since a new sheet replaces them. **Every row ends with Delete result**
(red, Batch 5), and the table's checkboxes delete in bulk: **Delete Selected
(N)**, a red chip in the toolbar from `lg` up, and below it the bulk bar
(`.bulk-bar.is-no-export`: the count and Clear, Delete beneath on a phone);
the cards have select-all for the page. Both ask first (`AlertProvider`
`confirm`, naming the runner or the count, saying a re-upload brings back
whoever is still in the sheet), and the selection is keyed by result id. On a
results-only race, a runner's row also has **Mark as pacer** (`PacerTagModal.tsx`,
`.admin-modal-panel`: names the runner, bib and category, says what a pacer's
ranks do, and takes an optional pace group); a pacer tagged here reads
**Pacer** and has **Edit pace group** and **Remove pacer tag** (asks first,
saying the runners behind move back down); a pacer from a code reads **Pacer
· from Events** and has no item, since it is changed on the Events Pacers
screen. A normal race has no pacer items, unless a tag was left on it, which
can still be removed. Each change refreshes
the page, so badges and ranks move at once; cards below `lg` carry the same
badge and the menu in their footer, and a card with nothing to offer has no
footer.

**The sidebar and the events table follow the permission matrix.** Marketing
Tools shows only with `promo:view` somewhere, **Clients, Communities and
Feedback only with `platform:manage`** (between Marketing Tools and Team),
Team only with `team:manage`, Activity only with `activity:view`, and
the account menu's role line reads **Super Admin** (the OWNER role's label), or `Admin · ORGANIZER` /
`Staff · ORGANIZER`. There is no organizer switcher: it was removed with
`api/auth/switch-organizer` in `ADMIN_MERGE_PLAN.md` Batch 2, because Run As
One is the one tenant and nobody has a second organizer to move to. On `/admin/events`, Create Event needs `event:create`, and each
row's Edit Event, Manage Sign-Ups and Delete Event follow
`event:edit` / `event:delete`, decided on the server per row. **The registrants
screen follows it too**: `registrants/page.tsx` builds a `RegistrantPermissions`
object with `can()` and the table offers only what the role holds — Edit
(`registration:edit`), Delete, Delete Selected and the bulk bar's Delete
(`registration:delete`), Validate Payment in the menu, the modal and the
lightbox (`registration:validate`), the Remarks and Email buttons and links
(`registration:remark` / `registration:email`), and the proof block
(`proof:view`). Remarks stay readable to everyone; a phone's modal footer is
hidden when it would hold nothing. The routes still refuse on their own.
**The detail modal says who settled the order**, under its status: "Validated
by Ana Cruz · Sep 13, 2026, 4:02 PM" (`statusProvenance`, §5), updated in place
when somebody validates, and for an owner or admin a *See this order's
activity* link into `/admin/activity` filtered to that event and order
reference.

#### `/admin/events/[id]/kit-claim` — the kit-claim desk (`QR_KIT_CLAIM_PLAN.md`)

`kit:claim` on the race (OWNER, ADMIN, EVENT_MANAGER, VALIDATOR, ENCODER), else the event 404. Opened from **More → Kit Claim Desk** on the Registrants toolbar, beside Export to CSV. Web app on the staff member's own phone: **Turn On Camera** reads the runner's QR (`BarcodeDetector`, else `jsqr` for iPhone Safari; needs HTTPS, so test on the Vercel Preview, not a LAN address); the search box takes a typed or USB/Bluetooth-scanned code (dashes and case ignored), a runner's name, the contact's name or an order ref. An order opens with its not-yet-released runners ticked; **Release N Kits**; a released runner shows when and by whom, with **Undo** (confirmed). Warnings, not blocks: a delivery order, a minor with no guardian consent on file. **Works offline:** the roster lives in IndexedDB (`kit-claim-store.ts`), every release is queued there first and synced by `useKitDesk.ts` (after a release, on reconnect, on page show, every 2 minutes while visible; never while hidden). The strip says Online / Offline, how many releases wait to sync, `n / total released`, and when the roster was downloaded; **Update Roster** fetches orders paid since; **Remove From This Phone** deletes the race's data (refused while releases are unsynced). `public/kit-claim-sw.js` (registered only here, scope `/admin/events/`) lets the page reopen with no signal. On **Registrants**, a strip shows `n / total kits released` once the first is out, and lists duplicate releases with **Mark Checked**; the table has a **Kit** column (hidden until a kit is out) and the cards a *Kit Released* line. The client's race report shows *n released at kit claim* under Pickup.

### Run As One's own screens (`/admin`, `platform:manage`)
**Communities and Feedback were the super admin's portal at `/superadmin` until
`ADMIN_MERGE_PLAN.md` Batch 2**, Clients replaced its organizer accounts
screen in Batch 3, and the super admin account itself was retired in Batch 5. They sit in the one dashboard's sidebar for owners and
admins, each behind a server `page.tsx` that asks `can(actor,
'platform:manage')` and answers anyone else with the admin's own 404, wrapping
a client screen (`ClientsClient`, `CommunitiesClient`, `FeedbackClient`).
**`/superadmin` and `/superadmin/:path*` are permanent redirects** in
`next.config.ts` to `/admin` and `/admin/:path*` — same names, so query strings
survive, and an address that never existed lands on `/admin`'s own 404 in the
sidebar — **except `/superadmin/organizers` and `/admin/organizers`, which go
straight to `/admin/clients`**. The super admin's dashboard became the
Overview's fee tile, and its Activity screen merged into `/admin/activity`
(below).

`/admin/clients` (**the client submissions, and Send invite** — Batch 3. Every
application from `/admin/register` lands here as `NEW`; **nothing is approved
or rejected**. Search (name, contact, email) and the **Filters** chip's **Status**
group — New (with its count) / Invited / Active / Archived, several at once —
which finds rather than sorts; with nothing checked the list is every *live* submission, archived ones being out of the
queue by definition, and the empty state says how many sit under Archived.
Columns: Client (name, email), Contact, Applied, Events, Status, Actions. **A
row opens the application** in `clients/ApplicationPanel.tsx` — the old
organizer panel, same frame, keyboard and full-height sheet below `sm`, the
organization / the person / what they are planning grouped as the form asked,
labels from `organizer-vocabulary.ts`, a blank answer reading *Not given*, a
pre-form row saying so in one sentence — whose *The decision* section is gone
and whose **Sign-ins** section (shown once anybody was invited) lists each
viewer with the team screen's own state badge (Active / Invited / Invite
Expired / Suspended, `memberState`), a *Two-step on* chip for a viewer who has
it on, and beside that viewer a labelled **Reset Two-Step Sign-in** button (a
`confirm`, D4). **The services read in their groups** (`servicesByGroup`,
§5): an *Online* line and a *Race day* line of chips, Not Sure Yet on its own,
so a registration client, a race-day job or both shows at a glance
(`SERVICE_INQUIRY_PLAN.md` Batch 4). The panel is split along its seams:
`application-rows.ts` (the row types and date / phone / website formatting,
which the list shares), `useApplicationDialog.ts` (open, close, focus, Escape,
Tab), `SignInsSection.tsx`, `ApplicationAnswers.tsx` and `ApplicationSection.tsx`
(`Section`, `Detail`); the moves, the status badge and the invite dialog's
opening values left `ClientsClient.tsx` for `client-actions.tsx`, which the
menu, the card and the footer share. The row's ⋮ menu offers **Read
Application** and the moves; the panel's footer spells the moves out as
labelled chips, and adds two things only it carries: **Add Results** (an
application that chose Results and E-Certificates, not archived) linking to
`/admin/results/new?client=<id>`, and **No sign-in needed** beside Send invite
when the application did not choose Online Registration (`signInComing`, the
rule its thank-you panel used; a pre-form row gets no note). Send invite still
works either way. The moves come from `canMoveClient`, the
routes' rule: **Send invite** (worded *Resend invite* while an invitation is
waiting) from New, Invited or Active, **Archive** from anything live (a
`confirm` — it signs the client's viewers out; nothing is deleted), **Restore**
from Archived (back to New). Send invite opens `clients/InviteDialog.tsx` —
`AlertModal` with Name and Email boxes, **opening on the person the
application named** (or on the waiting invitation's person for a resend, or
empty when the contact's address already signs in, since then the press is
for a second person), checked by `readInvitee` as it is pressed, with the
route's refusals landing under the field. A sent invitation is a toast; one
whose email did not go out is an alert. Cards below `lg` open the panel from
*Read application*, as feedback cards do. The approve / reject / suspend
controls and `RejectDialog` were deleted with the organizers screen, and the
`admin/organizers` routes in Batch 5) · `/admin/communities` (approve, rename, reject clubs; the
Add a club box and its button share one row from `sm` up) · `/admin/feedback` (**the reading end of the public form** —
three metric cards over the messages, newest first. It is Run As
One's screen and not a per-event one for the same reason the club list is: feedback is
about the platform rather than about any one race, and it carries strangers'
email addresses. A message is a paragraph rather than a field, so the table shows
one line of it and **a click on the row opens it in a modal**
(`feedback/MessageModal.tsx`) — the whole message, the screenshot, the page and
browser it came from, a **Status** row of four chips (New · Seen · In Progress ·
Resolved — the pressed one is where it stands, one press moves it), and a footer
with Delete on the left and *Reply by Email* (a `mailto:`) and *Copy AI Prompt*
on the right. **Opening a New message marks it Seen on its own**, quietly (no
toast); the other moves are by hand. A status change shows in the open modal at
once; a delete closes it. The metric cards are Unread, In Progress, Open
Problems (issues not yet Resolved) and the total. The Filters chip's Status
(the four states, each with its count) and Kind groups filter; the order changes only when somebody clicks
a header, which is why the unread ones are **found** rather than sorted to the
top). All three are TanStack tables on `AdminDataTable` (§9) — sortable
headers, View, the pager and a Sort chip below `lg`; the club rename opens in
the Club cell with Save / Cancel chips. A club's Approve / Rename / Remove from
List and a message's View Message / a move to each other state / Copy AI
Prompt / Delete Message sit in the row's ⋮ menu (`RowActionsMenu`), the red item below its
divider. **Copy AI Prompt** (`feedback/feedbackPrompt.ts`) copies the message as
a prompt for a coding agent — kind, page, browser, the message fenced as
untrusted text, and per-kind steps (an issue is checked and fixed if real; a
suggestion or feature is weighed and proposed, not built) — and leaves the
sender's name and email out on purpose; a club card's
footer shortcut is Approve while it waits and Rename once approved, a feedback
card's is *Read Message*, which opens the same modal. **The platform trail is `/admin/activity`.** Organizer
decisions are made inside Run As One's tenant now, so they are rows of the one
trail under an *Organizer decisions* shelf; the older decisions and sign-ins of
the retired "System Owner" test account stay under that account's own `orgId`,
where no session reads them (the trail is append-only; the account row is gone).
**Below `lg` the three lists
are cards** (`AdminCardList`): the club rename becomes a
full-width edit block on the card (`AdminCardEdit`, §9), and a feedback card
opens its message modal from a *Read Message* button rather than a tap anywhere.

**`/admin/remittances`** (`remittance:manage`, `ADMIN_MERGE_PLAN.md` Batch 6 —
*Remittances* in the sidebar, first among Run As One's own screens; anyone else
on the team gets the admin 404, a viewer the forbidden page). A **server page**:
four tiles — *Collected from Runners* (PAID orders, plus paid delivery switches and moved category
changes less their refunds), *Run As One's Share* (platform and change fees;
the transaction fee is PayMongo's), *Balance Due to
Organizers* (the sum of **positive** balances only, so one race's overpayment
never hides another organizer still waiting) and *Remitted* — over every race,
latest first, with Collected, Run As One, Owed, Remitted, Balance and a state
badge (`SettlementBadge`). Search by event or client; the **Filters** chip's
**Settlement** group — Balance Due (count) / Overpaid / Settled / No Orders —
**finds, never sorts**. A row (or its
labelled **View Details** under Actions — the eye the registrants screen uses,
a real link; a bare chevron there confused staff) opens **`/admin/remittances/[eventId]`**:
the state, date and client under the title, tiles for *Owed to Organizer*,
*Remitted*, *Balance* (read *Balance (Overpaid)* when negative, with the state's
sentence) and *Run As One's Share*; a **Collected by Channel** panel
(`ChannelBreakdownPanel.tsx`, `PAYMENT_CHANNELS_PLAN.md` Batch 4, §5
`settlement-channels.ts`) in the same `.settlement-lines` look — one line per
bank-transfer account name with its count and gross, then *PayMongo* with
*Less PayMongo fees* and *PayMongo net* inset, then *Untagged bank transfers*
(with a note linking to the race's registrants with the *Paid to* filter on *Untagged*, `?paidTo=untagged`, to tag them), *Total received*,
*Less refunds to runners* (runner and downgrade refunds, only when non-zero,
never off an account) and **Collected from runners**, the very figure the
ledger below starts from; a red status line if the two ever disagree; and,
when any, an **Awaiting Validation** list by account (bank transfers with
proof nobody has checked) counted in no figure on the page; *No payments have
come in for this event yet* when there is nothing — then a **How the Balance Is Worked Out** ledger
(`.settlement-lines`: collected, less platform fees (Run As One) and payment
processing fees (PayMongo), owed — with list-price
entries, discounts and delivery inset under it as explanation — less remitted,
balance). **The Category changes line** (`CATEGORY_CHANGE_PLAN.md`) appears only
on a race with a moved change: inset under collected, *Paid on orders*, *Paid for
category changes*, *Less category change refunds paid* and *… still to refund*
(each refund line only when non-zero); the fee line reads *Platform and change
fees (Run As One)* when a change fee was taken; and under owed, *Category
changes, after their fees and refunds*, so the inset lines still sum to owed.
**The Delivery switches line** (`LOGISTICS_CHANGE_PLAN.md` L8) appears only on
a race with a paid switch: *Paid for delivery switches* inset under collected
(with *Paid on orders* above it), and *Delivery switches* — the fees, all the
organizer's — under owed; the intro says a switch counts once paid and
applied. **The Add-ons lines** (`ADD_ONS_PLAN.md` Batch 3, D1) appear only on a
race that sold any: *Of which add-on sales* inset under collected, **Add-ons
sold by Run As One** as a deduction of its own between the platform fees and
the processing fees (never inside the platform fee line), and *Add-ons sold
by the organizer* inset under owed; the *Run As One's Share* tile (here and
on the list) stays the platform and change fees, with *Plus ₱X in Run As One
add-on sales* under it. On the list, owed carries a small "₱W add-ons · ₱X
category changes · ₱Y to refund · ₱Z delivery switches" line under it (the
organizer's add-ons), and collected a "₱V Run As One add-ons" line under its
Run As One share, each part only when non-zero, on the table and the card alike; and the **Remittances** list (sent day, kind, amount — a return shown
negative — method, reference and note, recorded by and when, Recorded / Voided
with who voided it, when and why, and a ⋮ menu under Actions — **Statement** (or **Generate Current Statement** on payouts recorded before snapshots shipped, R3) on `PAYOUT` rows, Open Receipt,
then Void in red — which a voided `RETURN` row without a receipt leaves empty; a card's
footer shortcuts are Statement / Generate Current Statement and Receipt, never Void). Both lists are TanStack tables on `AdminDataTable` (§9) with sortable
headers, View and the pager; the race's list stands under a *Remittances*
heading row holding Record Remittance. **Record Remittance** opens `RecordRemittanceDialog` (the team modal's
frame, with `RemittanceProofField` split out): Kind and Method (`AdminSelect`), Amount in pesos (with a *Use Full Balance* quick-fill on positive balances and a live **Full Settlement** / **Partial Payout** / **Final Settlement** / **Advance Payout** preview), a **Mark as Full Settlement** / **Mark as Final Settlement** `AdminSwitch` (on by default whenever the remaining balance hits ₱0.00, toggleable off to record a `PARTIAL_PAYOUT` when registration is still ongoing and more payouts will follow; disabled with reason when the remaining balance is non-zero), Sent On (today by
default, no future day), optional reference, note and receipt (JPG/PNG/WEBP/GIF/
PDF, 4 MB, checked before upload). **Void** opens
`VoidRemittanceDialog` (`AlertModal` danger with a required reason). Both
refuse per field and `router.refresh()` afterwards, so the figures are summed
again by the server rather than patched in the browser. Each active payout row also shows its frozen settlement label (*Full Settlement*, *Partial Payout · Payout n*, *Final Settlement · Payout n*) under Kind. The receipt opens in a
new tab through its API route. A missing race and one this person may not
settle both read *Event not found.* with a way back to Remittances.
**`/admin/remittances/[eventId]/statement/[remittanceId]`** (`remittance:manage`,
`REMITTANCE_STATEMENT_PLAN.md` Batch 3): one `PAYOUT` row's printable A4
**Remittance Statement** (`PrintableStatement.tsx` + `statement-sheet.css`,
wrapping `PrintableCopy` so the dashboard shell never clips multi-page sheets
and browser URL stamps are suppressed; dynamic `generateMetadata` names saved
PDFs `{Event} — Remittance Statement ({Full Settlement | Partial Payout n | …})`).
Shows the Run As One header with a prominent **Full Settlement** / **Partial
Payout** / **Final Settlement** / **Advance Payout** pill and two-card summary
strip (*This Payout* vs *Remaining Balance*), company-level payout details
(staff names shown only in the on-screen admin bar, never on paper, R2), race
entries by category + large-shirt upcharges, order-level discounts, organizer
add-ons, delivery fees by tier, adjustments when present, the cumulative
settlement computation with itemized prior payouts/returns (R1) and runner-paid
fee wording (*Less Platform Fee (Runner-Paid · Run As One)* and *Less Online
Payment Processing Fees (Runner-Paid)*, PayMongo unnamed, R5), and `Statement
Ref RAO-<shortId>` in the footer (R4), with zero runner PII (D3). Voided payouts
stay viewable stamped **VOIDED** with date and reason and switch the header
action to *Print Voided Copy* (R2); pre-snapshot payouts render live figures
with a **Current Statement** notice and are not stored (R3); `RETURN` rows
answer *Statement Not Found* (R1).
The sheet itself is `statement/StatementSheet.tsx`, shared with the
breakdown below; `PrintableStatement.tsx` and `statement-sheet.css` sit
beside it in `statement/`.
**`/admin/remittances/[eventId]/statement/current`** (`remittance:manage`):
the **pre-remittance breakdown**, opened by **Generate Breakdown** on the
race's settlement status row (beside the balance badge), for an organizer who asks for the numbers before
asking for the money. The same sheet on current figures with no payout
attached (`readCurrentBreakdown`, `thisPayout` 0): no *Payout Details*, no
*This Payout* line, no statement ref, a pill and summary worded by the
balance alone (*Balance Due to Organizer* / *Fully Settled* / *Overpaid*),
any payouts so far itemized under *Less Payouts So Far (Net of Returns)*, and
a notice that it is not a payout record or proof of payment. Built on every
visit and never stored; PDFs are named `{Event} — Remittance Breakdown
(Pre-Remittance)`.

### API (`src/app/api/**/route.ts`)
| Route | Methods | Notes |
| --- | --- | --- |
| `auth/login`, `auth/logout`, `auth/register` | POST | Sets / clears `admin_token`. **The account email is lowercased at the door** on both `login` and `register` (`normalizeAccountEmail`, §5) — and on `admin/profile` PATCH, which is the third place one can be written. Postgres compares text exactly, so until this landed a single capital from a browser autofill found no row and the login answered "Invalid credentials" for a password that was perfectly correct; `register` had the matching gap, where two accounts could exist for one address differing only in case and the unique index would not have stopped them. All three normalise through one helper, because this is precisely a rule two screens must never disagree about. **`login` checks the password and hands the rest to `checkSignIn` and `finishSignIn`** (`lib/sign-in.ts`, §5), which Google sign-in shares. **An account with two-step sign-in on gets no session here** (`TWO_FACTOR_PLAN.md` Batch 3): the answer is `{ twoFactor: true }` and the `two_factor_pending` cookie (`lib/two-factor-pending.ts`), carrying `keep` and the body's `next` (through `safeNextPath`), and the page goes to `/admin/two-factor`. An optional `keep: true` in the body (the page's "Keep me signed in" box, `LOGIN_UX_PLAN.md` Batch 4) makes the session 30 days instead of one (`SESSION_SECONDS`, `lib/jwt.ts`). **It looks the address up in both account tables** through `findAccountByEmail` (§5): **only Run As One's Organizer row signs in as the owner** (`organizerOwnerCanSignIn`, §5) — any other Organizer row is answered *Invalid credentials* before its password is checked and is not logged, exactly like an address with no account, and Run As One's row in any status but `APPROVED` is refused as `NOT_APPROVED` — a `StaffAccount` signs in to its earliest-accepted membership of an active organizer (an invitation not yet accepted has no password and is answered like a wrong one). Every sign-in and every failed or refused one is written to the audit trail, except an address that matches no account; `register` and `admin/profile` refuse an address either table already holds. **`register` is the organizer application, and since `ADMIN_MERGE_PLAN.md` Batch 3 it writes a `Client` (`NEW`) and nothing else** — no Organizer row, no password, no session, no email: the gate is staff pressing Send invite on `/admin/clients`. It validates the whole body through `readOrganizerApplication` (§5) — the same module the form runs, so a tab left open cannot post past a rule the form enforces — and writes the fifteen application columns, empty strings stored as null so a screen reading them back has one absent value to test for. It refuses, under `errors.email`, an address either account table holds and an address a client submission already holds (the unique index backs that for two presses at once); the latter's text is `ALREADY_APPLIED_MESSAGE` (§5), which the form matches to show the contact links. A refusal carries `errors` keyed by field beside the catch-all `error` string. **Throttled** (`SERVICE_INQUIRY_PLAN.md` Batch 3): `APPLICATION_RULE` in `lib/rate-limit.ts`, 5 posts every 10 minutes per address, checked before the body is read and answered `429 { error }`, which the form shows in its banner |
| `admin/events/[id]/registrants/export` | POST | **The audit entry for a CSV export**, which is built in the browser from rows already on screen. The registrants table calls it fire-and-forget (with `keepalive`) before building the file, so a failed log never costs the organizer their download. Records the row count and whether it was a selection — never who was in it. The Unpaid checkouts tab's export calls it too with `list: 'unpaid'`, recorded as its own action, `unpaid_checkouts.exported` (*Exported unpaid checkouts*), so the trail never counts those orders as registrants. A client viewer's runner list (`your-events/[id]/RunnerList.tsx`) calls it with `list: 'client'`: accepted under `event:view-runners` with the race's `clientId` beside staff's `registration:view`, recorded as `registrants.exported` worded *from <race>'s client runner list*. Answers 204 |
| `admin/events/[id]/registrations` | POST | **A staff member encodes a runner's order** (`STAFF_REGISTRATION_PLAN.md` step 3). `registration:create` on the race (401 without a session, 403 without the verb, 404 for no race). The bank-transfer checkout with staff at the keyboard: the same multipart form read by `readManualCheckoutForm` (the form's `eventId` must match the path), `checkoutGateRefusal`, `priceCheckout` with the same 409 *Prices have changed*, and `placeOrder` — so promos, add-ons, slots, pause/close and the duplicate-runner guard are the website's, with no overrides. PENDING · BANK_TRANSFER with `source: STAFF` and `createdById/Name` — or **PAID on entry** when `paymentChecked` is `"true"`, which also needs `registration:validate` (403 before the upload), writes the status route's own `registration.status.changed` line (*Marked RM-… as PAID on entry: {staff} checked the money landed in {account}.*, changes `status: [PENDING, PAID]`) and sends the receipt instead of the received email; a ₱0 order is refused (400, no complimentary path here); proof, Reference No. (`readTransactionNumber`) and *Paid to* (`staffPaidTo`, so a race with no account records none) are required; `consentGiven` is the staff tick and `consentSignature` Runner 1's name. The audit row `registration.created` (*Encoded RM-… for {name} · consent confirmed by {staff}*; changes: source, runners, reference, paid to, total) is written in the same transaction. Then the held-price log, write-in communities and the *registration received* email to the runner. Staff refusals name what staff may see: a reused reference is 409 `staffBody()` with its holder, a runner already registered 409 with the other `orderRefs`. No public rate limit. A refusal after the upload discards the proof (on a deployment only, as manual checkout does). Answer `{ success, id, orderRef, emailSent }`. |
| `admin/events/[id]/registrations/quote` | POST | **The staff form's live total.** Refuses (400) a group the checkout would refuse, the couple rule included (`participantGroupError`). `registration:create`; JSON `{ participants, logisticsMethod, deliveryZone, deliveryAddress, promoCode }`; `priceCheckout` in quote mode (`posted: null`, no price lock, bank transfer) → `{ subtotal, deliveryFee, discount, platformFee, addOnTotal, transactionFee, total, free, promoApplied }`, or the checkout's own refusal sentence (bad code, add-on off sale, delivery area). Reserves and writes nothing. |
| `checkout` | POST | PayMongo checkout session. **Price lock and "Prices have changed"** (`PROMO_PRICE_LOCK_PLAN.md` Batch 2): an optional JSON `priceLock` field (a token from `/api/price-lock`) is read with `readPriceLock` once the event loads and passed to `resolveDiscount`, so the order gets the better of the promotions running at the lock and now; a missing, forged, expired or other event's token is no lock, exactly as before. An order the lock decided is logged once it is written (`logHeldPrice`: order ref, event id, `lockedAt`, both discounts, no personal data). Every posted amount that is not the server's gets a **409** `{ error, code: 'PRICE_CHANGED', subtotal, deliveryFee, discount?, platformFee?, transactionFee?, total? }` in centavos (`lib/price-changed.ts`, `isPriceChanged` to read it): `error` is the old sentence unchanged; the subtotal/delivery refusal comes before the promotions are read and carries only those two, the admin-fee and total refusals carry every figure. **A results-only event is refused with 400** (`RESULTS_ONLY_MESSAGE`) the moment the event loads, before anything is priced — `checkout/manual` does the same, before any proof is uploaded. **Throttled** first (`CHECKOUT_RULE`, 10 a minute per address, one window shared with `checkout/manual`; 429 with a plain `error` the wizard alerts), because every order placed here holds slots and promo uses until paid or swept. **At most 20 runners an order** (`participantCountError`, `MAX_RUNNERS_PER_ORDER` in `lib/order-size.ts`): a longer `participants` list is refused with a 400 and a plain `error` the wizard alerts, since each runner reserves a slot — the wizard stops adding runners at the same number. Re-derives every amount from the database. The **admin fee is checked after the promo code is resolved**, not before, because a pacer code can waive it (`platformFeeAfterDiscount`) — a client posting a waiver it had not earned would be handing itself Run As One's commission. When the recomputed chargeable total is **0** the order takes the free path (`lib/free-checkout.ts`): the transaction fee must be 0 too, `FREE_ORDER_COLUMNS` writes it `PAID`/`COMPLIMENTARY` at ₱0, the confirmation email goes out instead of the acknowledgement, and the route **returns the success URL without ever calling PayMongo**, which rejects a zero-amount charge. The PayMongo key check moved down to cover only orders that will actually be charged — still before the write, so a misconfigured key cannot leave an unpayable registration behind, but no longer in the way of an order PayMongo will never see. **Online orders (not bank transfer, not free) are sent no email here** — the PayMongo webhook sends the one receipt once paid — **and are discarded if PayMongo rejects the request or anything throws** before a checkout URL is returned (`discardFailedCheckout` in a `finally`), so a failed attempt leaves no registrant, no email and no held slot or promo. GCash and Maya (`MAYA` or legacy `PAYMAYA`) use a Payment Intent; card and QRPh a Checkout Session. The transaction fee is priced from the **stored** (uppercased) method, and a chargeable order whose method is neither a currently offered PayMongo one (`isPayMongoMethod`, which reads `OFFERED_PAYMONGO_METHODS` — QR Ph only for now) nor a bank transfer is refused with a 400 — otherwise `"gcash"` or an unknown method would reach PayMongo carrying no fee. **Add-ons** (`ADD_ONS_PLAN.md` Batch 2): each `participants[i].addOns` is `[{ addOnId, option, quantity }]`; repriced from the items (400 for an item no longer offered to that runner, a missing size, a quantity over the limit), included in the posted total (a disagreeing total is the usual 409 `PRICE_CHANGED`, whose figures now carry `addOnTotal`), stock and cutoff checked under row locks in the order's transaction (409 *… has just sold out* / *Only N … left*), and written as `RunnerAddOn` rows with `addOnTotal` / `addOnRunAsOneTotal`. Each line is its own PayMongo goods line. **A runner already on a live order in this event** (PAID or a pending bank transfer; same name + birthdate, §5 `runner-match.ts`) is a **409** `{ error: '<NAME> is already registered for this race. Check your confirmation email, or contact us.', code: 'runnerAlreadyRegistered' }`, checked under the event lock before any slot or promo is spent; the wizard alerts it. An abandoned QRPh order does not block. |
| `checkout/manual` | POST | Bank transfer: multipart, proof file → private blob. The same price lock and 409 `PRICE_CHANGED` as `checkout`, from a `priceLock` form field (its `transactionFee` is always 0). Throttled by the same `CHECKOUT_RULE` window as `checkout`, before the form or the upload is read (429). The same 20-runner cap as `checkout` (400, `participantCountError`). The file is validated by `uploadPrivateProof` under the `proof` kind — JPG, PNG, WEBP, GIF or PDF, 4 MB — which is the same list the wizard's picker offers. The same free path as `checkout`, and the **proof is required a little later than it used to be**: an order that costs nothing has no deposit slip to show, and whether it costs nothing is only knowable once the event and the promo code have been read. A free order stores no proof and no reference number — there is nothing either could be evidence of — and a file attached to one is ignored rather than kept. **The payment method is always `BANK_TRANSFER`** (a free order is rewritten `COMPLIMENTARY`), whatever the form posts: a posted `GCASH` would write an order the registrants list hides and the 24h sweep expires despite its slip. The order itself is swept after `BANK_TRANSFER_EXPIRY_DAYS` (7) if nobody validates it. **A slip whose order then fails to save is deleted** (`discardUnclaimedProof`, Strix vuln-0001 of run fca9) — on a Vercel deployment only; locally it is kept and logged, because the private store is production's The same add-ons as `checkout`, inside the `participants` JSON field; a free entry plus an add-on needs its deposit slip like any paid order (D8). **One reference, one payment** (§5 `payment-reference.ts`): the Transaction No. goes through `readTransactionNumber` (blank or over 100 refused, `field: 'transactionNumber'`), and one already on a live order, upgrade or switch anywhere is a **409** with the runner sentence and `field: 'transactionNumber'`, shown under the wizard's field; the stored slip is deleted. **Which account it went into** (`PAYMENT_CHANNELS_PLAN.md` D2): a `paidTo` form field, checked by `checkoutPaidTo` against the event's own accounts and stored on `Registration.paidTo` in the account's spelling; required when the event has several (400 `field: 'paidTo'`, shown under the wizards' `PaidToPicker`), the only account when it has one, null on a free order. **The same runner-already-registered 409 as `checkout`** (§5 `runner-match.ts`), checked under the event lock; the stored slip is deleted. |
| `pay/[token]` | POST | **Public**, Pay now on `/pay/[token]`; throttled (`PAY_LINK_RULE`, 429). Trusts only the signed token (`resume-payment.ts`, 404 when invalid) and bills only the stored order (`paymongoOrderFromRegistration`). Refuses an order that is not payable with `{ state }` (409). Then, in order: asks PayMongo whether the stored page was paid and, if so, settles it through `settleOnlinePayment` and answers `{ state: 'paid' }`; **closes the stored page** (`retirePaymongoPage`, 409 if it will not close — a payment may be in flight); opens a new one; and **claims it** with a conditional update on the old `checkoutSessionId`, closing its own page again if another press won (409). Answers `{ checkout_url }`. Success returns to the wizard's own `?success=true&orderRef=` screen; cancel returns to the link Add-ons are billed again from the stored `RunnerAddOn` lines. |
| `track` | POST | **Public**, Track My Registration's lookup. Throttled before the body is read (`TRACK_LOOKUP_RULE`, 10 a minute per address) and again per reference as typed (`TRACK_REF_RULE`, 10 every 10 minutes, whether or not the order exists), both 429 with a plain sentence. A reference or email that cannot be one is a 400 `{ errors: { ref?, email? } }` in the form's words. Then the §4 group rule (`findTrackScope`, §5 `track.ts`); **every miss is the same 404 and `TRACK_NOT_FOUND`**. A match whose race lives on another site (`trackHome`; this host read from `Host` by `requestPublicUrl`, since the proxy skips `/api`) answers `{ elsewhere: { url, siteName, eventTitle } }`, the url a `/track/<token>` on that site with the lookup's own scoped token. Otherwise answers `{ view }`, already masked, with a 60-minute track token for Resend; a view that did not prove the contact's email carries no delivery switch and `resend: null`. Every response is `Cache-Control: no-store` |
| `track/resend` | POST | **Public**, *Resend My Confirmation Email*. Proved by the page's track token (401 when invalid, expired or the order is gone), never by a posted email. Refuses (403) a token whose lookup did not prove the contact's email (`provesContact`: not the whole order and no runner shown with the contact's email), so another runner cannot spend the order's sends. Sends the order's own email to **its contact only** (the receipt once PAID, the "received" email while a bank transfer is PENDING; 409 otherwise) through `email-delivery.ts`, so the outcome is stamped like any send. Throttled per order (`TRACK_RESEND_RULE`, 2 an hour, 429) and per address (`TRACK_LOOKUP_RULE` in a bucket of its own, so lookups from a shared address never use up Resend); a failed send is a 502 that points at the contact channels. Answers `{ sentTo }`, masked. `no-store` |
| `kit-qr/[code]` | GET | **Public**, the picture of a kit-claim QR for the payment-confirmed email and the Track page (`QR_KIT_CLAIM_PLAN.md` D13). Draws only a well-formed kit code (`normalizeKitCode`, else 404) and reads nothing: no database wake, nothing revealed the caller did not hold. PNG, cached a year (`immutable`). |
| `admin/events/[id]/kit-claim/roster` | GET | **The roster a staff phone keeps offline** (`readKitRoster` + `readKitClaims`). `kit:claim` on the race (401 / 404). `no-store`. |
| `admin/events/[id]/kit-claim/sync` | POST | **One phone's queue of releases and undos** `{ deviceId, actions: [{ id, runnerId, action, undoes?, at }] }` (up to 300). Applies them in order (`applyKitActions`), answers `{ outcomes: { [id]: APPLIED \| DUPLICATE \| IGNORED }, claims, syncedAt }`; `claims` is every kit now out on the race, so the phone learns what other phones did. Safe to resend. `kit:claim` (401 / 404; 400 on an unreadable body). |
| `admin/events/[id]/kit-claim/review` | POST | **Mark a duplicate release checked** `{ claimId }`. Records who and when; changes nothing about whose kit is out. `kit:claim`; 409 when already cleared. |
| `category-change/checkout` | POST | **Public**, *Pay now* on `/pay/change/[token]` (Session 3); throttled (`PAY_LINK_RULE`, 429). Body `{ token }`, trusting only the signed change token. In the order `pay/[token]` keeps: the change must be `payable` (else `{ state }`, 409); an earlier page already paid is settled (`settleChangeOnline`) and answers `{ state: 'applied' }`; the earlier page is closed (`retirePaymongoPage`) or nothing new opens; a QR Ph page is opened for `amount` plus its transaction fee (D13), one line *Category change: 5K to 10K* and the fee line, `reference_number` = `changeRef`, back to `/pay/change/[token]?paid=1`; then **claimed** only if the change still points at the closed page and still waits, writing `checkoutSessionId`, `paymentMethod`, `transactionFee`, `totalCharged` — the loser closes its own page and asks for a reload. 503 without PayMongo keys. **A GCash or bank change is refused, 409** (since its runner holds the link too, 2026-10-20): it is paid with its proof on the page and never turns online here. |
| `category-change/proof` | POST | **Public**, *Submit My Proof* / *Replace My Proof* on a GCash or bank upgrade's link (the owner, 2026-10-20), the switch's `logistics-change/proof` for a category change; throttled (`PAY_LINK_RULE`, its own bucket). A form: `token`, `transactionNumber` (`readTransactionNumber`, 400 with `field`) and `proofFile` (required, 400 with `field`), checked before the upload, and `paidTo` (the account it went into, `checkoutPaidTo` against the event's accounts, saved on `CategoryChange.paidTo`; 400 with `field: 'paidTo'`); the file goes through `uploadPrivateProof` and is deleted again when `submitChangeProof` refuses (400 for `paidTo`; 409: online change, no longer payable, moved meanwhile). Answers `{ ok: true }`; the runner gets the *proof received* email. **One reference, one payment** (§5 `payment-reference.ts`): a reference another live payment holds is a **409** with the runner sentence (`field: 'transactionNumber'`); the upgrade's own earlier proof does not count. |
| `logistics-change/checkout` | POST | **Public**, *Pay now* on `/pay/logistics/[token]` (`LOGISTICS_CHANGE_PLAN.md` Session 3), a copy of `category-change/checkout` with its claim hardening (`b689956`); throttled (`PAY_LINK_RULE`, 429). Body `{ token }`, trusting nothing but the signed token. The switch must be `payable` (else 409 with its `state`); a page already paid is settled here (`settleSwitchOnline`, 409 `applied`); the last page is closed before a new one opens (409 if it will not close). The page charges the switch's `fee` plus the transaction fee for the offered method, as one *Kit delivery* line and a *Transaction Fee* line, carries `changeRef` as its reference, and returns to `/pay/logistics/[token]?paid=1` (cancel: `?step=pay`). **A switch with no address yet is refused, 409** (Revision 3b). **A GCash or bank switch is refused, 409** (Revision 3 T10): it is paid with its proof on the page and never turns online here. After PayMongo answers, the switch is judged payable again (a hold or deadline that lapsed meanwhile closes the new page, 409), and the page is **claimed** with a conditional write (still `AWAITING_PAYMENT`, still pointing at the page closed, **still at the fee it charges** — the runner may re-price the switch on the page meanwhile — hold not lapsed) that stores the page id, the method, `transactionFee` and `totalCharged`; a lost claim closes its page, 409. 503 when PayMongo is not set up. |
| `logistics-change/details` | POST | **Public**, *Confirm Details* on `/pay/logistics/[token]` (`LOGISTICS_CHANGE_PLAN.md` Revision 3 T2, T3); throttled (`PAY_LINK_RULE`, 429). Body `{ token, deliveryAddress, deliveryZone }` as the wizard composes them, trusting nothing but the signed token (404 when it is not valid). `confirmSwitchDetails` re-quotes under the switch locks from this order alone (one delivery fee per order, the owner on 2026-10-21; Strix vuln-0001): 400 for an incomplete or undeliverable address, 409 for a switch no longer payable, a proof already in, an order that can no longer switch, a quote with no fee (never expected: every delivered tier is above ₱0), or a PayMongo page that would not close (a page already paid is settled instead, 409). Answers `{ outcome: 'saved', fee, totalCharged }`; it never applies a switch or moves an order. |
| `logistics-change/proof` | POST | **Public**, *Submit My Proof* / *Replace My Proof* on a GCash or bank switch's link (Revision 3 T5, T7); throttled (`PAY_LINK_RULE`). A form: `token`, `transactionNumber` (`readTransactionNumber`, 400 with `field`) and `proofFile` (required, 400 with `field`), checked before the upload, and `paidTo` (the account it went into, `checkoutPaidTo` against the event's accounts, saved on `LogisticsChange.paidTo`; 400 with `field: 'paidTo'`); the file goes through `uploadPrivateProof` (the bank checkout's type and size rules) and is deleted again when `submitSwitchProof` refuses (400 for `paidTo`; 409: online switch, no longer payable, moved meanwhile). Answers `{ ok: true }`; the runner gets the *proof received* email. **One reference, one payment** (§5 `payment-reference.ts`): a reference another live payment holds is a **409** with the runner sentence (`field: 'transactionNumber'`); the switch's own earlier proof does not count. |
| `webhooks/paymongo` | POST | HMAC-verified, failing closed: with `PAYMONGO_WEBHOOK_SECRET` unset it logs an error and answers 500 without reading the event (PayMongo retries, so nothing is lost once it is set); an unsigned or malformed header is refused 401, the signature is read from the slot the event's own `data.attributes.livemode` names (`li=` for live, `te=` for test — never whichever is filled; a missing slot is 401, a body without a boolean `livemode` is 400) and compared with `crypto.timingSafeEqual`, a mismatch also 401. **A genuine event is then refused (400) when its signed `t=` is more than 3 hours old or more than 5 minutes ahead** (`MAX_EVENT_AGE_SECONDS`, `MAX_CLOCK_SKEW_SECONDS`), so a captured delivery cannot be replayed later (Strix vuln-0001). Three hours because PayMongo does not document whether a retry gets a fresh `t=`, and its 12 automatic retries span about 136.5 minutes: a tighter window could refuse real retries, and three events that fail every retry disable the webhook. A real payment refused for its age (a dashboard *Resend* of an old event) is settled with "Check payment" instead. Reads the event name from `data.attributes.type` (`data.type` is always `"event"`). `checkout_session.payment.paid` matches the stored `cs_` id or `reference_number`→`orderRef` (card, QRPh); `payment.paid` matches `attributes.payment_intent_id` against the stored `pi_` (GCash, Maya). Marks the registration `PAID` and sends the receipt once — a retried delivery for an already-PAID row is acknowledged and skipped. The flip and the receipt are `settleOnlinePayment` (`lib/online-payment.ts`), shared with the admin's payment check so the two cannot disagree. **Only a `PENDING` row is flipped**, with a conditional update so racing deliveries cannot both send a receipt: a payment that lands on an `EXPIRED` (slot and promo already released), `CANCELLED` or `REFUNDED` order is acknowledged with 200, left as it is, and logged as needing a manual reinstate or refund. **Not an order** — no registration matched by page id or `orderRef` — it looks for **a category change** (Session 3) by its stored page id or by `changeRef` as the `reference_number`, and settles it through `settleChangeOnline` under the event lock: an awaiting change applies with the figures its checkout wrote, a retry finds it applied, and one already `EXPIRED` or `CANCELLED` (or refused on apply) is answered 200, never applied, and written as `category_change.payment_late` for a person. **Nor a category change** — it looks for **a delivery switch** (`LOGISTICS_CHANGE_PLAN.md` Session 3) the same two ways and settles it through `settleSwitchOnline` under the switch locks: an awaiting switch applies (the order's logistics move, never its amounts) and the *switched* email goes out; a retry finds it applied; one `EXPIRED` or `CANCELLED`, or refused on apply (the switch deadline passed, the order no longer PAID or no longer on pickup), is answered 200, never applied, and written as `logistics_change.payment_late`. Test and live mode each need their own PayMongo webhook with its own `whsk_` secret: Preview → `run-as-one.vercel.app` (dev), Production → the production domain |
| `upload` | POST | Organizer-only image upload (public store). `folder: clients` (a client site's logo or hero, `CLIENT_SUBDOMAIN_PLAN.md`) also asks for `platform:manage` and lands under `clients/`; anything else lands under `events/` |
| `admin/events/[id]/publish` | PUT | **When the public first sees the event** (`EVENT_PUBLISH_PLAN.md`): `{ publishAt: 'now' | <ISO> | null }` — publish, schedule, or back to draft. Its own route so nothing that saves the rest of the event can publish or hide it. `event:edit`, 404 otherwise. **409 when it would hide an event that has any registration** (D5); 400 for an unreadable time or one after a still-future `registrationOpensAt` (`publishConflict`). The registration recount for the 409 is repeated under a `FOR UPDATE` lock inside the write. Records `event.published`, `event.publish.scheduled` or `event.unpublished` with the before/after instants. Answers `{ id, publishAt, publishState }` |
| `admin/events`, `admin/events/[id]` | POST / GET, PUT, PATCH, DELETE | Event CRUD including categories and bank accounts. **PUT also takes `photoAlbums` and `timedResults`** (After the Race, `PAST_EVENTS_PLAN.md` D7), each written only when sent: `photoAlbums` through `readPhotoAlbums` (`lib/photo-albums.ts`) — blank rows dropped, a repeated link kept once, otherwise every album an `https://` URL of at most 500 characters with a name of at most 60, at most 5 (400 with `errors.photoAlbums` and `photoAlbumIndex` otherwise); `timedResults` is a boolean, or null to follow the event's kind, and is **dropped on a virtual run or a results-only race**, where `isTimed` ignores it. **POST and PUT take `format` and `virtualEndDate`** (`lib/event-format.ts` `readFormatFields`): a virtual run's venue and times are ignored and stored as *Virtual* / none, a missing or backwards window end is refused under `errors.virtualEndDate`, and **PUT refuses a format change once the event has a registration** (`errors.format`, D7), recounted under a `FOR UPDATE` lock on the event row inside the save's transaction so a checkout in flight cannot slip past it. **Both refuse `resultsOnly` together with a virtual `format`** (`RESULTS_ONLY_VIRTUAL_ERROR`, 400 under `errors.format`): a results-only race takes no registrations and a virtual run no results, so the pair could take neither; on PUT `resultsOnly` is the stored value, since a save never changes it. The `[id]` handlers are split: `route.ts` keeps GET and DELETE, PUT is `update-event.ts`, PATCH is `registration-controls.ts`. **POST takes `publishAt`** (`'now'`, an ISO instant, or null for a draft — the create form's **Publishing** panel; a results-only race is published on creation regardless) and refuses one after the registration opening; PUT never touches it. **A PUT without `certificateTemplate` / `certificateCoordinates` keeps what is stored** (`RESULTS_NAV_PLAN.md` Batch 2): the edit form no longer sends them, since the certificate is saved from the results workspace. **`resultsOnly`** on POST only (a strict `true` counts); **PUT ignores it and keeps the event's value**, since a race never moves between Events and Results (the switch was removed 2026-10-15). When on, every category saves at price 0 with no slot limit, and the poster stays optional as it always was. **`clientId`** (Batch 3) goes through `readClientLink` (§5) on POST and PUT: only `platform:manage` may set it, anyone else's is ignored, and a refusal answers 400 under `errors.clientId`, which the form puts under its Client picker; PUT records it in `event.updated`'s changes like any column. Categories keep the position they were created in across every `PUT` — see `category-order.ts`. `PATCH` is **when sign-ups are open, on its own**, all from the Manage Sign-Ups modal — `{ registrationPaused }` (with an optional `registrationPauseNote`), `{ registrationOpensAt }` and `{ registrationClosesAt }` under its Save, `{ registrationClosed }` from its Close / Reopen (a boolean on the wire; the server stamps `registrationClosedAt`, keeps the first instant on a repeat close, and records `event.registration.closed` / `.reopened`), so the events table changes one thing without re-posting a form it never rendered; a body carrying none is refused rather than treated as a no-op. An opening sent on its own also clears `registrationPaused`, or the date would arrive to a paused event. **A closing date** (`closingProblem`, `lib/registration-window.ts`) must fall after the opening and on or before race day (`virtualEndDate` for a virtual run), and a changed one must still be ahead — 400 with the sentence otherwise; **a Reopen that would leave a passed closing date standing is refused** (`REOPEN_PAST_CLOSING_ERROR`). **POST and PUT take `registrationClosesAt` too, and PUT takes `registrationClosed`** (the edit form's Close switch), both read by `[id]/sign-up-window-input.ts`, each written only when sent, refused under `errors.registrationClosesAt`; the closing date is re-checked on every PUT, since moving race day earlier can strand it. **Each category takes `groupSize`** (1 solo, 2 couple; `readCategoryGroups`, §5 `category-group.ts`): the posted price is what a person reads and is stored per runner, missing keeps the stored value, and a bad couple price or slot limit answers 400 with `categoryGroupFault` (`{ index, field, message }`), which the form puts under that row's field. PUT refuses a change of it with 409 once anything is tied to the category or its Bib + Medal version (runners, results, category changes, promotion prices, one-runner codes; `category-group-lock.ts`), counted under the event row lock; GET sends `groupLocked` per category by the same rule. The form's **Who Enters** control is `events/CategoryGroupField.tsx`; switching a row to Couple drops its Bib + Medal option and its hand-closed flag. Scoped to the signed-in organizer's own events. **`DELETE` answers 409 for a race with any remittance** (voided ones too), naming how many, before it removes anything. `GET` also carries `promotions` — what `eventPromotions` says is running on this race — for the read-only panel at the foot of the edit screen |
| `admin/events/[id]/certificate` | PUT | The race's e-certificate on its own (`RESULTS_NAV_PLAN.md` Batch 2), for the results workspace: **only `certificateTemplate` and `certificateCoordinates`**, never the rest of the event. `event:edit`, scoped to the actor's organizer; a miss is a 404, and so is a virtual run (`RESULTS_EVENTS`), which has no results and so no certificate. The template must be an `https://` URL (the upload's) or empty for Run As One's own — anything else is a 400, since runners' browsers fetch it; the layout is required and is stored through `parseCertificateSettings` → `serializeCertificateSettings`, so the column only holds a shape the drawer reads. A change is on the trail as `event.updated` naming the fields |
| `admin/events/[id]/results/upload` | POST | CSV/XLSX results import; dedupes by bib, computes seconds and the three ranks. **`newCategories`** (`[{ name, distance }]`, RESULTS_ONLY_EVENT_PLAN Batch 6) founds categories from sheet names, and a row joins one with `newCategory: name` instead of a `categoryId`: they are created **in the same transaction as the results** (name uppercased, price 0, no cap, at the end of the event's order), only if some row survives the bib dedupe, and the audit summary names them. **Refused with 400 on an event that is not `resultsOnly`**, for a blank name or distance, and for a name the event already has. **Every row must point at a category of this event** (by id, or a declared new one; a Bib + Medal option does not count, §5 `bib-medal.ts`), or the whole upload is a 400 — before, a row could carry another race's category id **A virtual run answers 404** (`RESULTS_EVENTS`), as do the *Add runner*, edit, delete and pacer-tag routes through `resultPacerEvent`. |
| `admin/events/[id]/results` | POST | *Add runner* (`RESULTS_ROW_ACTIONS_PLAN.md` Batch 4, any race under Results): `{ name, bibNumber, gender, categoryId, status, chipTime, gunTime }`, one finisher the sheet left out. Same verb, scope and checks as *Edit details* below (`results/result-fields.ts`, shared by both routes), except the **bib is always required** (a runner's page is found by it) and the gender must be Male or Female. **One transaction:** the row, **stamped `editedAt` equal to its `createdAt`** (one clock reading, so it reads *Added*; the re-upload warning counts it), every result of the race re-ranked (`rerankRace`), and `results.added` on the trail naming the runner, the category and how many results moved. A pacer tag already on the bib applies at once. 201 `{ result: { id } }` |
| `admin/events/[id]/results` | DELETE | *Delete result* and *Delete Selected* (`RESULTS_ROW_ACTIONS_PLAN.md` Batch 5, any race under Results): `{ resultIds }`, one or many. Same verb and scope as *Add runner*. 400 for none; **409 and nothing deleted** when any id is not a result of this race (a stale table reloads rather than deleting part of it). **One transaction:** the rows, a `ResultPacer` on any of their bibs (with no row it could never be seen or removed), the race re-ranked (`rerankRace`), and `results.deleted` naming up to 20 runners ("and N more"), the tags removed and the results moved; `changes.results` is the count before and after. A re-upload brings back whoever is still in the sheet. `{ deleted }` |
| `admin/events/[id]/results/[resultId]` | PATCH | *Edit details* on one runner (`RESULTS_ROW_ACTIONS_PLAN.md` Batch 3, any race under Results): `{ name, bibNumber, gender, categoryId, status, chipTime, gunTime }`. **`results:manage`**, scoped like the pacer routes (`resultPacerEvent`), a miss is 404. Checked as the upload reads a sheet, each refusal `{ field, error }`: name required and stored `upperCaseForStorage`; bib trimmed, required unless the row had none, **409 naming whose** when another result of the race holds it (case-blind); gender Male / Female, or unchanged when it reads as the same division; the category one of this race's; status one of `RESULT_STATUSES`; a chip time `isRaceTime` reads, required for a FINISHED row; a gun time blank or readable. An unchanged save writes nothing. **One transaction:** the row with `editedAt`, a `ResultPacer` on the old bib moved to the new one (a stale tag already on the new bib is dropped), **every result of the race re-ranked** with `rankResults` (the changed ranks written in one `UPDATE … FROM unnest`), and `results.edited` on the trail with the old and new value of each changed field (category by name) |
| `admin/events/[id]/result-pacers` | POST | *Mark as pacer* on a results-only race (`RESULTS_ROW_ACTIONS_PLAN.md` Batch 2): `{ bibNumber, paceGroup? }` writes a `ResultPacer`. **`results:manage`** (the upload's verb), scoped by `organizerId` like the upload, a miss reads "Event not found". Refused **400** on a race that is not `resultsOnly` (its pacers are its codes, under Events), **400 naming the bib** when no result of this race has it, **409** when the finisher is already a pacer — by a tag here, or by a pacer code under Events (by bib or by name in its category, the results' own match), saying which. The pace group goes through `paceGroupFromInput`. Audited `result_pacer.added`, naming the runner and the race; a race past the check meets the unique index and gets the same 409 |
| `admin/events/[id]/result-pacers/[pacerId]` | PATCH, DELETE | One pacer tag. PATCH `{ paceGroup }` only (the bib is not editable: a tag on the wrong runner is removed and the right one marked), refused 400 on a race that is not results-only; an unchanged group writes nothing. DELETE is allowed on any race, so a tag can never be stranded. Same scope and verb as the POST; audited `result_pacer.updated` / `result_pacer.removed` |
| `admin/events/[id]/pacers` | GET, POST | This race's pacers, and adding one (`PACER_DISCOUNT_PLAN.md` Batch 1). `promo:manage`, scoped to the signed-in organizer's own event — without the `organizerId` any admin handed another's event id could mint free entries in their race. POST refuses a couple category (400, field `categoryId`: a pacer code is one free entry), and the Add modal does not offer one. POST takes an optional `bibNumber`, refused **409 with the field** when another pacer in the race has it. POST writes the code, `discountType: 'PACER'`, `usageLimit: 1`, `automatic: false` and **exactly one `PromoCategory` row in the same statement**, since a pacer code with no category would be a free entry to whichever distance the pacer chose. Uniqueness is the `[organizerId, code]` index: the route retries a fresh `pacerCodeFor` on `P2002` five times rather than checking first, because a check before a write is one two simultaneous requests both pass, and answers 409 if it somehow loses every time. `waiveAdminFee` is refused **403 with the field** without `promo:waive-fee`, never silently dropped. Creating with the waiver on writes **two** trail entries: `pacer.created` and `pacer.fee_waived`. GET is the same scope and permission as the write; the screen itself is server-rendered and re-reads through `router.refresh()` |
| `admin/events/[id]/pacers/[pacerId]` | PATCH, DELETE | Changing or removing one pacer. PATCH takes any subset of `assigneeName` (a rename — **the code never changes**, or a pacer already holding it would find it dead), `bibNumber` (set, changed, or cleared with a blank; 409 when another pacer here has it; audited as "bib set to …" / "bib cleared"), `paceGroup` (set, changed or cleared; `paceGroupFromInput`, audited as "pace group set to …" / "pace group cleared"), `paused`, `codeSent` (whose timestamp is taken on the server: a client that could name it could name yesterday) and `waiveAdminFee` (`promo:waive-fee`, else 403 with the field). A body that changes nothing answers the row unchanged rather than writing a trail entry saying so. The **category is not editable** — it is in the code's own text and it is the slot the organizer set aside, so moving it would silently move a held place between distances; deleting and re-adding is the honest way. DELETE answers **409 once the code has been used**, saying to pause it instead: the registration survives on its snapshot either way, but removing the code would leave a runner in the race whose free entry nothing on the screen can account for. `discountType` is in the `where` alongside `organizerId` and `eventId`, so this is not a second way to pause or delete ordinary promotions |
| `admin/events/[id]/add-ons` | GET, POST | One event's add-ons (`ADD_ONS_PLAN.md` Batch 1). **`event:edit`**, scoped to the actor's organizer; a miss and a no-permission both read "Event not found." (404). GET returns `{ addOns, categories }` — each item with `sold` (pieces on live orders, `add-on-stock.ts`) and `hasSales`, and the event's saved categories for the form's *Who can buy it*. POST checks the body with `addOnFromInput` (400 with the `field`), adds the item last in the order, and audits `add_on.created` with its fields (lists written as words: the options, the categories by name) |
| `admin/events/[id]/add-ons/[addOnId]` | PATCH, DELETE | One add-on; same verb and scope, and the item must belong to the event in the URL. PATCH takes one of three bodies by its keys: **`{ active }`** alone (the on/off switch, `add_on.toggled`), **`{ move: 'up' or 'down' }`** (renumbers the whole list in one transaction, so items that shared a `sortOrder` still move; `add_on.updated` with the position), or **the full form** (`addOnFromInput`; `active` is kept from the row unless sent; refused **409 on `stockLimit`** under what live orders hold; `add_on.updated` with `changedFields`, no entry when nothing changed). An edit never touches a past purchase — every line is a snapshot. DELETE answers **409** once any order, of any status, has bought the item, saying to switch it off; otherwise deletes and audits `add_on.deleted` |
| `admin/registrations/[id]/follow-up` | POST | **"Log follow-up…" on the Unpaid checkouts tab** (`UNPAID_FOLLOWUP_PLAN.md` Batch 1). Body `{ outcome, note? }`, the outcome one of `FOLLOW_UP_OUTCOMES` (`lib/follow-up.ts`), the note trimmed and at most 300 characters (400 otherwise, saying which). Gated by `registration:view` and scoped to the order's race — every event role, VIEWER included, since staff doing follow-up is the tab's point — and only for an order `unpaidFollowUpWhere` would list and not CANCELLED (409 for a paid or cancelled one). Writes one `registration.followed_up` audit row (`changes: { outcome, note }`) and nothing on the order. `LINK_SENT` (Send by hand's *Mark as sent*, Batch 4) also needs `registration:email` (403 otherwise) and records `via: 'hand'`. Answers `{ followUp: { outcome, note, by, at } }` |
| `admin/registrations/[id]/payment-link` | POST | **A payment link for an unpaid order** (`UNPAID_FOLLOWUP_PLAN.md` Batches 3–4), the checks and the hold in `lib/payment-link.ts`. Body `{ via }`: `copy` (the default, no body needed) answers `{ url, expiresBy, untilLabel }`; `manual` renders `paymentLinkEmail` and answers `{ message: { to, subject, html, text }, expiresBy, untilLabel }`; `email` sends it through Resend and answers `{ sent: true, to, … }`, or `{ sent: false, error, message, … }` when Resend refuses, so the client falls back to by hand; any other `via` is a 400. One trail row per call: an email that went out is a `registration.followed_up` row (`outcome: 'LINK_SENT', via: 'email'`), everything else a `registration.payment_link.copied` row saying what became of the link; the row of the call that moved the hold carries `holdUntil`. Gated by `registration:email` (decision D3) and scoped to the order's race; only for an order `unpaidFollowUpWhere` lists that `payableState` calls payable (409 naming why otherwise — an expired one is told to send the registration link). The first link sets `holdUntil` through `extendedHold` with a conditional claim (`holdUntil: null`), so two copies at once move it once. The link is valid until the order's `expiresBy` and built on the event's own site (`eventOrigin`: a client's subdomain, else the main host; `CLIENT_SUBDOMAIN_PLAN.md` Batch 3) |
| `admin/registrations/[id]/payment-check` | POST | **"Check payment" on the Unpaid checkouts tab** (`UNPAID_ORDERS_PLAN.md` Batch 4). Gated by `registration:validate` and scoped to the order's race, like the status route; refuses a bank transfer or complimentary order (400) and a CANCELLED / REFUNDED one (409). Looks the stored `checkoutSessionId` up through `lookUpPaymongoPayment` (`lib/online-payment.ts`: `cs_` → `GET /v1/checkout_sessions/{id}`, `pi_` → `GET /v1/payment_intents/{id}`). Answers `{ result, message }`: `marked_paid` (a PENDING order PayMongo has paid — flipped through `settleOnlinePayment`, the webhook's own path, which sends the receipt and writes one `registration.status.changed` row in the same transaction), `already_paid`, `paid_after_expiry` (EXPIRED but paid — never flipped, needs a reinstate or refund) or `not_paid`. Only a check that changes the status writes to the trail. PayMongo unreachable or answering badly is a 502 with the reason |
| `admin/registrations/[id]/status` | PATCH | Confirm or reject a manual payment, and write the validator's internal `remarks`. Takes either or both; the status is guarded against a fixed list and the receipt email fires only on the *transition* into `PAID`, so a later remarks-only PATCH cannot send a second receipt. Auth-checked and scoped to the signed-in organizer's own events — **this route had none at all until Batch E**, which made it the one way for anyone on the internet to mark a registration `PAID`. When the status moved, the answer carries `statusChange` (`by`, `at`, `from`, `to`, `reason` — the same name the trail entry snapshotted), which the registrant modal's *Validated by* line reads. Two optional fields serve Cancel order… on the Unpaid checkouts tab (`UNPAID_FOLLOWUP_PLAN.md` Batch 2) and on a pending bank transfer's row menu: `reason` (text, at most 200 characters, **required for a move to CANCELLED**, 400 with `field: 'reason'` otherwise) goes into the status change's trail summary and `changes.reason`; `expectedStatus` refuses with 409 and changes nothing when the order is no longer in that status, checked after the permission check and again inside the transaction's PENDING claim, so an order paid while the dialog was open is never cancelled. **PENDING → CANCELLED hands the order's promo back** (`releaseRedemption`, `pending-expiry.ts`) and the trail row says so; cancelling from any other status hands nothing back. **Moving an order that holds no slot (`EXPIRED`, `CANCELLED`, `REFUNDED`) to PAID or PENDING takes its slot again** through `reserveSlots`, under the category lock checkout uses, and is refused with 409 when the race has refilled (the promo is not spent again); this is how an organizer validates a bank transfer the 7-day sweep already expired, and it stops an undone cancellation from overselling a full race (Strix vuln-0001, run 9cda). **It takes the order's add-ons back too** (`retakeAddOnStock`, `add-on-stock.ts`, right after `reserveSlots`, item rows locked after the categories): refused with 409 only when an item's stock has sold in the meantime, in a sentence naming the item and what is left, never because the item was switched off or its cutoff passed after the order bought it (Strix vuln-0001, run 388e). **Moving an order out of `PAID` to any other status needs `stepUpToken`** (action `registration.leave-paid`, bound to the order id, spent in the status transaction and judged on the status read under the row lock): refused with 403 and nothing changed without a fresh one (Strix re-scan 6d50, `security.md`). No admin screen makes this move today **One reference, one payment** (§5 `payment-reference.ts`): moving an EXPIRED or CANCELLED order back to PENDING, PAID or REFUNDED claims its Transaction No. again; a reference another live payment holds is a **409** `{ error: 'Reference … is already on RM-…', referenceHolder: { kind, ref, href } }`, the holder shown to staff as a link (`registrants/reference-held.tsx`). **Paid to** (`PAYMENT_CHANNELS_PLAN.md` Batch 3): validating a bank transfer (into PAID, from any other status) may send `paidTo`, one of the event's accounts (`asPaidTo`, else 400 with `field: 'paidTo'`); blank keeps the runner's pick, and sent on anything else it is a 400. A change is in the status trail line and `changes.paidTo`; the answer's `registration.paidTo` is what the rows patch. **Possible duplicate** (`DUPLICATE_ORDERS_PLAN.md`): a move that makes the order live (into PAID, or a bank transfer back to PENDING) while its runners are on another live order (§5 `runner-match.ts`, read under the row lock and the event lock checkout takes) is a **409** `{ code: 'possibleDuplicate', error, matches: [{ orderRef, status }] }` unless the body has `confirmDuplicate: true`; `usePaymentStatus` asks *Validate Anyway?* and re-sends, and the trail line says *Confirmed despite the same runners on RM-… (PAID)* with `changes.confirmedDuplicateOf`. |
| `admin/registrations/[id]/payment` | POST | **Correct a manual order's Transaction No., proof or method** (`lib/payment-correction.ts`, `PAYMENT_CORRECTION_PLAN.md` Batch 1). Multipart: optional `proofFile`, `transactionNumber`, `paymentMethod` (`BANK_TRANSFER` only), `paidTo` (one of the event's accounts, Batch 3 of `PAYMENT_CHANNELS_PLAN.md`; never cleared); required `reason`; `expectedStatus` (409 when the order moved, like the cancel flow); `stepUpToken`; `resendReceipt` (`"true"`). Needs `registration:correct-payment` on the race (refused as 404, like the status route). **A PAID order needs a step-up token** to change its Transaction No., proof or method (`correctionNeedsStepUp`; a `paidTo`-only correction needs none, owner 2026-11-21) for action `registration.correct-payment` and this order's id, spent with `consumeStepUp` inside the correction's transaction (403 *Confirm it's you again* when missing, forged, for another order or replayed; a refused correction leaves it good). A PENDING order needs none. Online / complimentary / expired / cancelled orders → 409; no reason, nothing to change, a non-manual method or a bad file → 400. Cheap refusals come before the proof upload (`uploadPrivateProof`); a later refusal discards the blob on a deployment only (local keeps it and logs, as manual checkout does). Never moves the status. With `resendReceipt` on a PAID order, sends the receipt again after commit (`deliverConfirmationEmail`, to the order's contact email). Answer: `{ corrected, changes, receipt, by, at }` **One reference, one payment** (§5 `payment-reference.ts`): a new Transaction No. is claimed with `except: this order` (C7); a reference another live payment holds is a **409** `{ error: 'Reference … is already on RM-…', referenceHolder: { kind, ref, href } }`, the holder shown to staff as a link (`registrants/reference-held.tsx`). |
| `admin/registrations/[id]/email` | GET, POST | The email a registration is owed, rendered for a person to send by hand — `GET` returns the recipient, subject and **both** renderings (HTML for the clipboard, plain text for a `mailto:`), `POST` records that a staff member sent it. Auth-checked and scoped like the status route, which matters more here than most: the rendered email carries every runner's contact details, birthdate and emergency contact |
| `admin/registrations/[id]/logistics-change` | POST | **Switching one paid receipt between kit pickup and delivery** (`LOGISTICS_CHANGE_PLAN.md` Session 2, R3, Revision 2), from a runner's row on the registrants table; `registration:edit` on the order's race, a refusal reads as "Order not found". Body `{ deliveryAddress?, deliveryZone?, paymentChoice?, reason? }` as JSON (reason at most 300): `createLogisticsChange` re-checks and re-quotes under its locks from this order alone (one delivery fee per order); back to pickup applies at once, a delivery fee waits `AWAITING_PAYMENT` with nothing moved. **`OUTSIDE_PAID`** (*Already paid*, Session 4) is sent as a **form** with the same fields plus `transactionNumber` (`readTransactionNumber`, 400 `field`) and an optional `proofFile`, and also needs `registration:validate` (403 otherwise): the proof goes to the private store first (`uploadPrivateProof`, as *Record payment* stores it; 400 `field: 'proofFile'` for a bad file), the switch is written `APPLIED` in the store's transaction with the money as a recorded payment, and any refusal after the upload — including 409 when the switch has nothing to pay now — deletes the proof again. 409 for an ineligible order or a delivery quoted with no fee; 400 for an address the event does not deliver to. After the write commits the order's contact is emailed (Session 3): *payment needed* for a fee still to come, *switched* for one applied at once, already paid included; a failed send never undoes the switch. Answers `{ change, email }`; the screen re-reads itself and opens the by-hand send when `email.sent` is false. There is no `?preview=1` and no `includeOrderIds` any more. **One reference, one payment** (§5 `payment-reference.ts`): *Already paid* claims its reference before the switch is written; a reference another live payment holds is a **409** `{ error: 'Reference … is already on RM-…', referenceHolder: { kind, ref, href } }`, the holder shown to staff as a link (`registrants/reference-held.tsx`). *Already paid* also sends `paidTo` (`staffPaidTo`, `PAYMENT_CHANNELS_PLAN.md` Batch 3), saved on the switch and in its trail line. |
| `admin/logistics-changes/[id]/cancel` | POST | **A switch to delivery withdrawn before it is paid**: `AWAITING_PAYMENT` → `CANCELLED` (`cancelledAt`/`cancelledBy`, `logistics_change.cancelled`); its orders never moved. Pressed in a receipt's *Delivery Payment* modal on the registrants table, after a confirm. `registration:edit` on the switch's race; 409 otherwise. Its PayMongo page, if any, is closed after the write (`retireSwitchPage`). Nobody is emailed. Answers `{ change }`, like the create route. |
| `admin/logistics-changes/[id]/payment-link` | POST | **A switch's payment link** (Session 3), `registration:email` on the switch's race, only while `payable` (409 naming why not). Body `{ via }`: **`copy`** (default) answers `{ url, expiresBy, untilLabel }`, for online and GCash/bank switches alike since Revision 3 (the page is where either is paid); **`email`** sends the *confirm and pay* email with the link and answers `{ email, change }`, with the rendered message when Resend refused it. Every call writes `logistics_change.payment_link.copied`. Never moves the hold. No screen calls it since the *Delivery Payment* rework (2026-10-20). |
| `admin/logistics-changes/[id]/record-payment` | POST | **A switch's fee paid by GCash or bank, recorded by staff** (Session 3), `registration:validate` on the switch's race; pressed as *Validate Payment* in *Delivery Payment*, with the runner's reference and no file. A form: `transactionNumber` (`readTransactionNumber`, 400 with `field`), `paidTo` (`staffPaidTo`, `PAYMENT_CHANNELS_PLAN.md` Batch 3: the runner's pick or the validator's correction; 400 with `field: 'paidTo'`) and an optional `proofFile`, already shrunk in the browser, uploaded to the private store and deleted again if the write fails. 409 unless `AWAITING_PAYMENT` (checked before the upload), for a switch paid online (PayMongo reports it), and when a page opened for it was already paid (settled from that payment instead). `recordSwitchPayment` applies it with `totalCharged = fee`, no transaction fee, the reference and the proof — **the runner's screenshot from the link stays when no file is sent**, and a sent one replaces it (the old file deleted); the deadline and eligibility refusals of `applyLogisticsChange` answer 409. Then the *switched* email. Answers `{ change, email }`. **One reference, one payment** (§5 `payment-reference.ts`): the recorded reference is claimed with `except: this switch`; a reference another live payment holds is a **409** `{ error: 'Reference … is already on RM-…', referenceHolder: { kind, ref, href } }`, the holder shown to staff as a link (`registrants/reference-held.tsx`). |
| `admin/logistics-changes/[id]/proof` | GET | **The screenshot recorded with a switch's payment**: `proof:view` on the switch's race, a short-lived signed URL from the private store after a `proof.viewed` row (entity `LogisticsChange`). A refusal reads exactly like a switch with no proof (404). |
| `admin/logistics-changes/[id]/email` | POST | **A switch's email by hand** (Session 3), `registration:email` on the switch's race. Body `{ via: 'manual' | 'mark-sent', kind: 'created' | 'applied' }`: `manual` answers the rendered message (writes nothing); `mark-sent` stamps `createdEmailSentAt` or `appliedEmailSentAt`, clears `lastEmailError` and writes `logistics_change.email.sent_by_hand`. `created` only while the switch waits, `applied` only once it applied (409 otherwise). |
| `admin/runners/[id]/category-change` | POST | **Moving one paid runner to another category** (`CATEGORY_CHANGE_PLAN.md` Session 2), `registration:edit` on the runner's race; a couple category on either side is 409; a refusal reads as "Runner not found". `?preview=1` writes nothing and returns the runner, the order's money, the event's change settings, every option with `taken`/`full`, `eligibility` (`canChangeCategory`, plus a results-only race refused) and, with `toCategoryId`, the server's quote. Otherwise body `{ toCategoryId, reason?, basis?, basisReason?, paymentChoice? }`: `createCategoryChange` recomputes the quote under the event lock and, with nothing to pay, writes the change `APPLIED` or `REFUND_DUE` and moves the runner (clearing `promoPrice`) in one transaction. **With something to pay** `paymentChoice` (`ONLINE` · `OUTSIDE_LATER` · `OUTSIDE_PAID`, `category-change-hold.ts`) is required (400 without it) and must be one `paymentChoicesForOrder` allows for the order's own `paymentMethod` (400 otherwise; the preview returns them as `paymentChoices`). **A downgrade answers 409 while `DOWNGRADES_ON_HOLD`.** With an allowed choice the change is written `AWAITING_PAYMENT` with its method, fee and hold, holding a seat in the target; the runner does not move. A full target answers 409 naming the count. After the commit the applied email, or for an upgrade the created email (none for `OUTSIDE_PAID`, whose record follows at once), is sent and stamped; the answer is `{ change, category, email, emailKind }` (`category` null while it waits), where a refused send carries the rendered message for the by-hand panel. |
| `admin/category-changes/[id]/record-payment` | POST | **An upgrade paid outside the app** (Session 3): multipart `transactionNumber` (required, at most 100), `paidTo` (`staffPaidTo`, `PAYMENT_CHANNELS_PLAN.md` Batch 3: required when the race lists several accounts; 400 with `field: 'paidTo'`) and `proofFile` (optional, already shrunk in the browser by `image-compress.ts`, stored in the private blob store, deleted again if the write fails). `registration:validate`; 409 unless `AWAITING_PAYMENT`. `recordChangePayment` asks PayMongo first about any online page the change opened (paid → that payment settles it and this answers 409), applies with `totalCharged = amount`, `transactionFee = 0`, method `BANK_TRANSFER`, closes the page, then sends the applied email. **Without a file it keeps the runner's own screenshot from the link** (*Validate Payment*); a file replaces it and the old one is deleted. Answers like the create route. **One reference, one payment** (§5 `payment-reference.ts`): the recorded reference (also an upgrade opened as already paid, which records through here) is claimed with `except: this upgrade`; a reference another live payment holds is a **409** `{ error: 'Reference … is already on RM-…', referenceHolder: { kind, ref, href } }`, the holder shown to staff as a link (`registrants/reference-held.tsx`). |
| `admin/category-changes/[id]/cancel` | POST | **An upgrade withdrawn before it is paid**: `AWAITING_PAYMENT` → `CANCELLED` (`cancelledAt`/`cancelledBy`, `category_change.cancelled`), releasing the held seat by the status alone; then its PayMongo page is closed. `registration:edit`; 409 otherwise. Nobody is emailed. |
| `admin/category-changes/[id]/payment-link` | POST | **An upgrade's payment link**, `registration:email` on the change's race, only while `payable` (409 naming why not); never moves the hold. Body `{ via }`: `copy` (default) answers the `/pay/change/[token]` URL; `email` sends the created email and stamps it (a refusal carries the rendered message); `manual` renders it for the by-hand send. One `category_change.payment_link.copied` row per call. |
| `admin/category-changes/[id]/proof` | GET | The screenshot recorded with an upgrade's payment, as `admin/proof/[id]` serves an order's: `proof:view`, a `proof.viewed` row (entity `CategoryChange`) before a short-lived signed URL; a refusal reads as no proof. |
| `admin/category-changes/[id]/refund` | POST | **A downgrade's refund recorded as paid** (D5): body `{ reference }` (the GCash or bank reference, at most 100 characters), `REFUND_DUE` → `REFUNDED` with `refundedAt`/`refundedBy` and a `category_change.refunded` audit row. `registration:validate`; 409 when nothing is due. |
| `admin/runners/[id]/refund` | GET, POST | **Refund one runner** (`REFUND_PLAN.md`). GET is the modal's figures and any refusal; POST (multipart: reason, approver, date, `paidBy`, `entryAmount`, `approvalProof`, `stepUpToken`, `expectedStatus`, and `partnerId` for a couple) opens it. A couple is refunded whole at one total: GET names the `partner`, and a POST without the live partner's id is 409. `registration:refund`. A failure after the upload discards the approval (`discardUnclaimedProof`, deployment only). |
| `admin/refunds/[id]/record` | POST | `REFUND_DUE` → `REFUNDED` with reference and proof, then the runner's email. A ₱0 refund needs neither. Either partner's id records both of a couple, one email per distinct address. A failure before the record commits discards the uploaded proof (`discardUnclaimedProof`, deployment only). |
| `admin/refunds/[id]/void` | POST | `{ reason }`. Only `REFUND_DUE`. Puts the runner back, or refuses when the race has refilled. A couple comes back whole or not at all. |
| `admin/refunds/[id]/proof` | GET | `?kind=approval\|payment`, a signed URL, each opening in the trail. |
| `admin/category-changes/[id]/email` | POST | **A change's email after the fact**, `registration:email`. Body `{ via, kind? }`; `kind: 'created'` is an upgrade's payment-link email (only while `payableStateOf` calls it `payable`, the payment-link route's rule, so a lapsed hold or change deadline is a 409 even before the sweep; stamping `createdEmailSentAt`), otherwise the applied email, for an applied change only (409 otherwise). `via`: `manual` returns the rendered email for the by-hand send (for `created`, writing the payment-link route's `category_change.payment_link.copied` row, since it carries a signed link); `mark-sent` stamps `appliedEmailSentAt` and writes `category_change.email.sent_by_hand`; `email` tries Resend again and stamps the outcome. |
| `admin/runners/[id]`, `admin/runners/bulk-delete` | PUT/DELETE, POST | Registrant editing. **Removal is soft** — `deletedAt`/`deletedById` are stamped and the row stays (§4), so a runner already removed answers "Runner not found". **Half a couple is never removed** (`partedCoupleError`, 409): the single DELETE always refuses one, `bulk-delete` takes both ids or neither and removes nothing on a refusal; editing a partner's details to replace them stays allowed. An edit needs `registration:edit`, a removal `registration:delete`. **Removing the last live runner of a PENDING order cancels the order** in the same transaction and hands its promo back (`cancelEmptiedOrders`, `UNPAID_ORDERS_PLAN.md` Batch 5), with a `registration.status.changed` trail row; the answer lists it in `cancelledOrders`, and the delete confirmation warns first. A PAID order left empty stays PAID — the confirmation tells the admin to settle it separately. Each edit writes one audit row naming the fields that changed (sensitive columns as "changed", never their values), and each removed runner — bulk included — gets its own row carrying their name and runner reference. The PUT refuses an email that is not an address (`email-address.ts`), and when the edited runner is **runner 1 it also writes `Registration.customerEmail`**: every email about an order is addressed to that column, it was previously written once at checkout and never again, so correcting the typo on the runner fixed the list and left the mail just as undeliverable. The sync is unconditional, which makes re-saving runner 1 the repair for an order whose contact address drifted out of step before this existed. It also takes `guardianName` (uppercased) and `guardianRelationship` (`asGuardianRelationship`; an unknown value is refused with "Select a relationship"; a blank name clears both), both audited as sensitive; it **never writes `guardianConsentAt`** and never requires a guardian, even for a minor. A body without the two keys leaves them alone. It also takes the four home-address parts (`RUNNER_ADDRESS_PLAN.md` Batch 3): all blank clears them, anything else must pass `runnerAddressProblems` ("Home address — Barangay: choose a barangay") and is stored with `storedRunnerAddress`; audited as sensitive; a body without the keys leaves them alone |
| `admin/proof/[id]` | GET | Auth-checked redirect to a short-lived signed proof URL (`proof:view`, a `proof.viewed` row first). Optional `?path=`: an earlier or replaced slip, served only when that pathname is in a `registration.payment.corrected` row's `changes.proofOfPayment` for **this** order (else the same 404 as no proof); the history's *Open old / new proof* links |
| `feedback` | POST | **Public**, and the only route on this site that writes a row on a stranger's say-so — the people most worth hearing from here are signed out, so an auth check would silence exactly them. Three things hold it: the `FEEDBACK_RULE` throttle (§5) applied **before the body is read**, every length and vocabulary rule from `lib/feedback.ts` enforced here and not only in the form, and the fact that nothing a sender writes is rendered anywhere but the dashboard's feedback inbox, as text. A refusal names the field it is refusing and hands back that field's key, so the form puts the caret in the right box (§8, rule 4) rather than showing a catch-all over a form the sender has to re-read themselves. The browser is read from the request headers rather than from the body — a client that can be asked to describe itself can be asked to lie — and the created row's id is deliberately **not** in the answer |
| `contact` | POST | **Public**, Contact Us. The one route that **sends an email** on a stranger's say-so, so: the `CONTACT_RULE` throttle (5 per 10 minutes per address, §5) **before the body is read**; a filled `website` honeypot is answered as a success and sends nothing; the input goes through `cleanContactInput` / `contactInputErrors` (`lib/contact-inquiry.ts`), a refusal naming its field; a race must be on `contactRaces()` for the asking host, so a forged slug never reaches the email. Sent with `sendEmail` to `getContactEmail()` only, never to an address from the body, From the sending domain and **Reply-To the sender** (`EmailMessage.replyTo`). Subject `[Contact] {Topic} — {Name}`, the name on one line (`oneLine` strips control characters and line breaks). The body (`email-contact.ts`) lists name, email, phone, topic, race, the host it came from and the time in Manila, every value escaped by the document renderer. A Resend failure answers 502 `{ error, unsent }`; the address is never in an answer. No row is written |
| `promos/lookup` | POST | **Public.** The terms of a code a runner just typed, scoped to the event they are registering for. Returns the *terms*, not a computed discount — the order keeps changing under the runner, so the wizard recomputes with `applyPromo` and nothing here is trusted at checkout. A code we do not have comes back as `{ promo: null }` with a 200, since "we don't have that" is an answer rather than a failure; the response carries no id, organizer or batch. **Throttled** by `lib/rate-limit.ts` (20 a minute per address) before the body is read, and a throttled caller gets that same `{ promo: null }` — a distinct "slow down" would make this endpoint a *better* oracle when throttled than when open |
| `price-lock` | POST | **Public.** A runner's price lock (`lib/price-lock.ts`, `PROMO_PRICE_LOCK_PLAN.md`): body `{ eventId }`, answers `{ token, lockedAt, expiresAt }` — `expiresAt` is the 45-minute deadline the runner is shown, the token lives 10 minutes past it. **No database read**, so a lock never wakes Neon; an id that names no event gets a token no checkout will match. Throttled (`PRICE_LOCK_RULE`, 20 a minute per address, 429); a missing `eventId`, or one over 64 characters, is a 400. The token carries a time, never an amount. Both checkouts read it as `priceLock` (Batch 2), and both wizards send it (Batch 3): they ask for it once, at the first input or change in the form, never on page load |
| `admin/promos` | POST | Creates one code, a whole batch of single-use vouchers in one call, or an automatic promotion. Refuses rather than repairs, naming the field it refused, and scopes `eventId` to the signed-in organizer's own events. A `CATEGORY_PRICE` promotion's price rows are written **in the same statement** as the promotion, since one with no prices is one the event page would advertise and the checkout would ignore. A couple category's price is posted as the couple price and stored per runner, its seats even (§5 `promo-input.ts`; the form's list is `marketing/PromoPriceList.tsx`, whose couple boxes are disabled for vouchers). A promotion for one runner (free entry, pacer, voucher, limit of 1) that targets couples only, or a group deal on a couples-only event, is a 400; the PATCH too. A `PERCENTAGE`/`FIXED` promotion's `PromoCategory` rows likewise — for a voucher batch, for every voucher in the same transaction (read back by the generated codes, not the label). The audit entry records the value, the runner limit and the category count. A `FREE_ENTRY` promotion also needs `promo:waive-fee`, refused with 403 on `discountType` (`FREE_ENTRY_REFUSAL`) |
| `admin/promos/[id]/redemptions` | GET | Which orders used this promotion — order reference, event, runner count, status, `discountAmount`, `createdAt`, and for a voucher batch the specific code that was used. Covers **all** of the promotion's codes, since a batch is one promotion, and is capped at 500 with a flag saying when it was cut short. Auth-checked and scoped to the organizer's own events, which matters twice here: an id from the browser is not proof of ownership and neither is the code text. Each order also carries `feeWaived`: the admin fee a `FREE_ENTRY` order did not pay (the event's current fee × runners − `platformFee`), 0 for every other kind |
| `admin/promos/[id]` | PATCH, DELETE | Edits, pauses or removes a promotion. A body carrying **only** `{ paused }` is the hold on its own and touches nothing else — the row menu has no form open, so it has no terms to re-post, exactly as `admin/events/[id]` PATCHes its registration hold. Any fuller body is a real edit and is validated in full. **A batch is one promotion, not two hundred**, so an operation on any of its vouchers is an operation on all of them, and the response says how many rows it touched. An edit runs in a **transaction**, because the terms and the price list have to move together: a promotion whose columns saved and whose prices did not is one advertising numbers the checkout no longer holds. The price list is updated in place (never reset, since its rows carry `usageCount`), so a category the organizer cleared loses its row. The `PromoCategory` restriction is **replaced** for every member of the batch, since those rows carry no count, and the trail records `discountValue` and the category count when they change. What a promotion *is* cannot be edited — a code cannot become codeless, a batch's shared label and its random codes stay put, and a voucher stays single-use — because those changes would take the promotion away from people already holding it. Deleting is safe for history: `Registration.promoCode` and `discountAmount` are snapshots, so it removes the ability to redeem, not the record of a redemption. Auth-checked and scoped to the organizer's own rows. Turning a promotion into a `FREE_ENTRY` or editing one that is needs `promo:waive-fee` (403 on `discountType`); pause and delete stay `promo:manage` |
| `cron/expire-pending` | GET, POST | The daily abandoned-checkout sweep (`lib/pending-expiry.ts`). **Not an admin route** — a scheduled job has no cookie — so it is guarded by the `CRON_SECRET` shared secret in `Authorization: Bearer …` (what Vercel Cron sends) or `x-cron-secret` (a person with curl). With the secret **unset it returns 503 rather than running unguarded**, since the deployment that forgot the variable is exactly the one nobody would check. GET and POST do the same thing because Vercel Cron only issues GET; nothing reaches the sweep without the secret. Returns what it did — how many expired, how many redemptions went back, and whether `MAX_SWEEP` cut it short — and logs the order references, since the caller reads nothing; the same run (`runExpirySweep`, `lib/expiry-sweep.ts`) expires unpaid category changes (`changesExpired`, `changeRefs`, `lib/category-change-expiry.ts`) and unpaid delivery switches (`switchesExpired`, `switchRefs`, `lib/logistics-change-expiry.ts`), each logged by reference |
| `admin/profile/avatar` | POST, DELETE | **The signed-in person's own profile photo** (any account, a client viewer too). POST takes `file` (multipart) through `uploadPublicFile` into `avatars/` in the public store and sets `avatarUrl`; DELETE clears it. **The replaced blob is never deleted** — the blob stores are shared with production (§2), so deleting from a laptop could take the live photo. Audited as `profile.updated` |
| `admin/step-up` | GET, POST | **The signed-in person's step-up confirmation** (`lib/step-up.ts`, `PAYMENT_CORRECTION_PLAN.md` C2a). GET → `{ methods }` (`'code'` \| `'password'` \| `'google'`), what `StepUpDialog` shows. POST `{ method: 'code' \| 'password', code \| password, action, targetId }` → `{ token, expiresAt }`: a 5-minute, one-use token the guarded route spends with `consumeStepUp`. Wrong → `errors.code` / `errors.password` 400 and `auth.step_up_failed`; a method the account cannot use → 400; `STEP_UP_RULE` / the trail's failure count → 429. Never changes the session |
| `admin/profile/sessions` | POST | **Sign out other devices** — self-service like the rest of `admin/profile`, any account including a client viewer. Moves the person's own `sessionsValidFrom` (StaffAccount for staff and viewers, the Organizer row for the owner) to `sessionsCutoff()`, audits `profile.sessions.ended`, and reissues this session's cookie. No password asked: it only takes access away |
| `admin/profile`, `admin/profile/password` | PATCH | Self-service only; the id comes from the cookie, never the body. `admin/profile` takes `{ name, email, phone?, currentPassword? }`: **an email change requires `currentPassword`** (`errors.currentPassword`), **a client viewer's email change is refused** (`errors.email`, naming the admin email), and `phone` is saved only on a StaffAccount (E.164 via `phoneOf`, checked by `phoneNumberError`; absent leaves it alone, empty clears it) |
| `admin/team` | POST | **Invites a person.** `team:manage`, and the role must be one `canManageMember` allows. Validated by `readInvitee` + `readAccess` (§5), refusing per field (`errors`). An address that signs in as an **Organizer** is refused; an address that already has a **StaffAccount** gets a second membership on that same account (keeping the name they gave themselves) unless it already has one here. The account (if new), the membership with its hashed token, the assignments and the `staff.invited` trail row are one transaction; the email goes after and **never fails the invite** — the answer carries `emailSent` / `emailError`. Answers 201 |
| `admin/team/[id]` | PATCH, DELETE | One membership of this organizer. Every call first runs **`loadManagedMember`** (`team/[id]/member.ts`): a session with `team:manage`, a membership of *this* organizer ("Team member not found." otherwise), **not the actor's own**, and a role the actor may manage. `PATCH { suspended }` on its own suspends or reinstates (accepted memberships only — an invitation is revoked, not suspended); `PATCH { role, assignments }` changes access, re-checking the new role, updating assignments in place, and writing nothing when nothing changed. `DELETE` removes the membership and its assignments, and the StaffAccount too only if it never set a password and has no other membership. Each change writes one trail row. Takes effect on the person's next request, since `getActor()` reads the membership every time |
| `admin/team/[id]/two-factor` | DELETE | **An admin resets a member's two-step sign-in** (`TWO_FACTOR_PLAN.md` D4). Same `loadManagedMember` guard (never one's own row, an admin never another admin, the owner has no membership). `resetTwoFactor` (§5): 409 when it is not on; otherwise the four columns cleared, the member's `sessionsValidFrom` moved, `auth.two_factor_reset` on their StaffAccount with the admin as actor, then `sendTwoStepResetEmail` in `after()` (D10) |
| `admin/team/[id]/invite` | POST | **Resends** an unaccepted invitation with a **new** token and a new week — the old link dies. Same guard; reports `emailSent` like the invite |
| `admin/profile/google` | PATCH | **Unlink Google sign-in** (`LOGIN_UX_PLAN.md` D7) — the signed-in StaffAccount only (400 for the owner). `{ password }` → 400 with `errors.password` when empty or wrong; otherwise clears `googleSub` and writes `auth.google_unlinked` (nothing written when nothing was linked). Ends no session |
| `admin/profile/two-factor/start` | POST | **Two-step sign-in, step 1** (`TWO_FACTOR_PLAN.md` 2.1) — self-service, any account. 503 when `TOTP_ENCRYPTION_KEY` is unset, 409 when already on. Writes a fresh sealed secret **unconfirmed** (overwriting an unfinished one; it counts for nothing until confirmed) and answers `{ qrSvg, secret }` — the QR drawn on the server with `qrcode`, the secret in fours |
| `admin/profile/two-factor/confirm` | POST | `{ code }` (6 digits, else `errors.code`). Throttled per account (`TWO_FACTOR_RULE`, bucket `two-factor`, shared by the three code routes). A wrong code → 400 `errors.code` and `auth.two_factor_failed`. Right: one conditional transaction on the secret that was read (409 if another tab restarted setup) sets `totpConfirmedAt`, `totpLastStep`, ten recovery-code hashes and `sessionsValidFrom` (D9), writes `auth.two_factor_enabled`, then reissues this session. Answers `{ codes }`, the only time they exist in plain text |
| `admin/profile/two-factor/disable` | POST | `{ password, code }` — both required (D6); a recovery code counts as a code. Same throttle. The password is checked first (a Google-only account with none gets `errors.password` saying to set one), then the code (`checkSecondStep`). Clears all four columns (`TWO_FACTOR_OFF`), moves `sessionsValidFrom`, writes `auth.two_factor_disabled` (`changes.with`: `totp` or `recovery`), reissues this session and emails "Two-step sign-in was turned off" in `after()` (D10) |
| `admin/profile/two-factor/recovery-codes` | POST | `{ code }` (app or recovery code). Same throttle. Replaces all ten hashes and answers the new `{ codes }` once; writes `auth.recovery_codes_renewed`. No email, no sessions ended |
| `auth/two-factor` | POST | **Public; the second sign-in step** (`TWO_FACTOR_PLAN.md` 3.3). `{ code }` — an authenticator code or a recovery code. Needs a valid `two_factor_pending` cookie (`lib/two-factor-pending.ts`), else `{ code: 'two_factor_expired' }` 401. **Checks the account again** (`signInSubject` + `checkSignIn`): suspended or archived in the meantime → that refusal's `{ code }` and the cookie is cleared; two-step turned off meanwhile → `two_factor_expired`. Then `checkSecondStep` (spends the code). Right → the cookie goes, `finishSignIn` with the carried `method` and `keep`, the `auth.signed_in` row records `twoFactor: 'totp' \| 'recovery'`, a recovery code also writes `auth.recovery_code_used`, a pending Google link is written; answers `{ next, recoveryCodesLeft? }`. Wrong → `errors.code` 400 and `auth.two_factor_failed`; the fifth wrong code on one pending cookie clears it (`{ code: 'two_factor_tries' }`). Throttled per address (`LOGIN_RULE`, bucket `two-factor-sign-in`) and per account (`TWO_FACTOR_RULE`, bucket `two-factor`, the one Settings › Security uses) |
| `auth/google` | GET | **Public.** Starts "Continue with Google" (`LOGIN_UX_PLAN.md` Batch 3): `?next=` through `safeNextPath`, then a redirect to Google with state, nonce and a PKCE challenge, kept in the `google_oauth` cookie (`lib/google-oauth.ts`), together with `?keep=1`, the "Keep me signed in" box (Batch 4). The redirect URI is this request's origin + `/api/auth/google/callback`, so every host it runs on must be listed on the Google OAuth client. Not configured → back to `/admin/login?error=google_unavailable` |
| `auth/google/callback` | GET | **Public.** Throttled with `LOGIN_RULE` (bucket `google-callback`). Refuses a `state` that does not match the cookie (deleted either way), exchanges the code, verifies the ID token, finds the account (`googleSignInAccount`), then `checkSignIn(subject, { method: 'google' })` — the password route's own rules — and `finishSignIn` with the cookie's `keep` for a 30-day session. Success links the `sub` the first time and redirects to `next`. **An account with two-step sign-in on is asked the code too** (D2): it gets the pending cookie and a redirect to `/admin/two-factor`, and a first sign-in's `sub` rides in that cookie, linked only once the code is right; every refusal redirects to `/admin/login?error=<code>` (keeping `next`), never with text |
| `auth/google/step-up` | GET | **Signed in; "Confirm with Google" for a step-up** (`lib/step-up.ts`), opened in a popup by `StepUpDialog`. `?action=` (from `STEP_UP_ACTIONS`), `?target=`, `?ref=` (the dialog's random id). Refuses — as the popup page (`step-up/popup.ts`), never a redirect — without a session, with an incomplete link, or for an account whose methods do not include Google. Otherwise redirects to Google with `prompt=login`, `max_age=60`, and the pending cookie carrying `stepUp` (account, action, target, ref, start time); Google returns to `auth/google/callback`, which confirms without touching the session |
| `auth/forgot-password` | POST | **Public** (`LOGIN_UX_PLAN.md` Batch 2). `{ email }` → always `200 { success: true }`, held to a 1-second floor, whether or not a link was made; 400 only for an empty email, 429 past `PASSWORD_RESET_RULE` (per address and per email). Makes a link only when `canResetPassword` allows it, writes `auth.password_reset_requested`, and emails it in `after()`. |
| `auth/reset-password/[token]` | POST | **Public.** `{ password, confirmPassword }` → 400 with field errors (`newPasswordErrors`), 410 `{ error, state }` (`used` or `expired`), 403 when the account may no longer reset, else `{ success: true }`. One transaction claims the link, writes the hash, ends every session and writes `auth.password_reset`; the "password changed" email goes in `after()`. Does not sign in. Throttled with `LOGIN_RULE` (bucket `reset-password`). |
| `auth/invite/[token]` | POST | **Public.** Accepts an invitation — a team member's, or a **client viewer's** (Batch 3), whose acceptance also moves the client INVITED → ACTIVE **in the same transaction** (conditional on the status read; if the client moved, the whole acceptance rolls back and answers 403), writes `client.invitation.accepted` instead of `staff.invitation.accepted`, and is refused for an archived client. Unknown, used, expired or malformed tokens all answer 410 with one sentence. A new account must send `name`, `password`, `confirmPassword`; an existing account must send its **current password** (a wrong one is written to the trail as a failed sign-in). The membership is claimed with a conditional `updateMany`, so a double press cannot accept twice; then the account becomes `ACTIVE`, the trail gets `staff.invitation.accepted` + `auth.signed_in`, and the session cookie is set for that organizer |
| `admin/clients` | GET | **The client submissions** (Batch 3), `platform:manage` (`platformActor()`). Every client newest first with its fifteen application columns, `invitedAt`, its event count and its **viewers** (the VIEWER memberships on Run As One's tenant: name, email, account status, invited / accepted / suspended / expiry instants — never a token hash) |
| `admin/clients/options` | GET | The event form's Client picker: `id`, `name`, `status` of every client, archived included so an edit form can name a race's existing link. `platform:manage`; **a 403 is how the form knows not to draw the picker** |
| `admin/clients/[id]` | PATCH | **Archive or restore**, `{ status: 'ARCHIVED' \| 'NEW' }` and nothing else (400). The move is checked by `clientStatusAfter` (409 naming the status), the write is conditional on the status read (409 if it moved), and `client.archived` / `client.restored` is written in the same transaction. A status, never a delete; archiving ends the client's viewer sessions on their next request **Or `{ branding: {…} }`, the client's own site** (`CLIENT_SUBDOMAIN_PLAN.md` Batch 1): the whole Site & branding section, checked by `readBranding` (400 with `errors` per field), a subdomain held by another client refused by name (409, the index catching a race), and in production a new subdomain refused (409) until `https://<label>.runasone.ph/` answers with the proxy's 307 to `/events`, so one saved before its DNS record and Vercel domain cannot take the client's races offline, written with one `client.branding.changed` trail row naming only the fields that moved; never touches the status. |
| `admin/clients/[id]/viewers/[viewerId]/two-factor` | DELETE | **The same reset for a client viewer** (D4, task 4.2). `platformActor`; the membership must be a VIEWER of *this* client in this organizer (404 otherwise, whoever's it is) and not the actor's own (403). Then exactly the team route's `resetTwoFactor` and email. The clients list (`GET admin/clients`) carries each viewer's `twoFactorOn` as a yes/no, never the secret |
| `admin/clients/[id]/invite` | POST | **Send invite / Resend invite** (Batch 3). `{ name, email }` through `readInvitee`, refusing per field. Creates the viewer through the team machinery — a `StaffAccount` if the address has none, a `VIEWER` `StaffMembership` on the actor's tenant with `clientId`, a hashed token (`newInvitation`) — or, for a person whose invitation to this client is still waiting, **replaces the token** (the old link dies). Refuses an archived client (409), an address that signs in as an Organizer, one already on the team or signing in for another client (a membership is unique per person per tenant), and one already signing in for this client while it is ACTIVE. **A restored client whose old sign-in was never removed** is the one non-refusal: inviting that same person makes the client ACTIVE again and emails nobody (`reactivated: true`). The client moves via `clientStatusAfter` (INVITED, or stays ACTIVE), `invitedAt` is stamped, and `client.invited` / `client.invitation.resent` is written — all one transaction, conditional on the status read. The email (`clientInvitationEmail`) goes after and never fails the invite; the answer carries `emailSent` / `emailError`, `resent` and `expiresAt` |
| `admin/remittances` | POST | **Records a remittance** (Batch 6; `REMITTANCE_STATEMENT_PLAN.md` Batch 2). Multipart: `eventId`, `kind`, `amount` (pesos as typed), `paidOn`, `method`, `reference`, `note`, optional `markPartial`, optional `proof` file. The race is read `{ id, organizerId: actor.orgId }` and needs `remittance:manage` on it (404 *Event not found.* otherwise, 401 signed out); fields through `readRemittance`, refusing per field under `errors` (a bad receipt under `errors.proof`). The receipt is uploaded to the private store before the write; inside `$transaction` an `Event` `FOR UPDATE` lock serializes concurrent remittances per race while `buildLiveStatementSnapshot` computes the `v: 1` breakdown on `PAYOUT` rows (`RETURN` rows leave `statement` null, R1); the row (with `remittanceShortId` stamped on `statement`) and `remittance.recorded` commit together. **A payout larger than the balance is allowed.** Answers 201 `{ id }` |
| `admin/remittances/[id]` | PATCH | **Voids one**, `{ void: true, reason }` and nothing else (400). Same reach (404 *Remittance not found.*), a reason through `readVoidReason`, 409 when already voided; the write is conditional on `RECORDED`, and `remittance.voided` (carrying the reason) is in the same transaction. There is no edit and no delete |
| `admin/remittances/[id]/proof` | GET | The receipt, as a redirect to a 5-minute signed URL, after writing `remittance.proof.viewed`. Same reach; 404 when there is no receipt |
| `admin/notifications` | GET | **The bell's feed** (§5 `notification-store.ts`): `{ items, viewerKey, now }`, `no-store`. Any signed-in person (401 otherwise) — each kind is gated by its own permission inside the store, so the route adds no check of its own. `viewerKey` is the person's id, under which the bell files its read marks |
| `admin/search` | GET | **What the quick jump can reach beyond the menu** (`DASHBOARD_SHELL_PLAN.md` Batch 2): `?q=` matched against event titles, case-insensitively, answering `{ events: [{ id, title, day, href }] }` — `href` is that race's **registrants** screen, because a person typing a race's name on event day is looking for the people in it. Any signed-in person (401 otherwise), but what they get back is `reachableEvents(actor, 'registration:view')` — the same gate the registrants page itself enforces — so a STAFF member sees only their assigned races and a **client viewer**, holding only its counts and payout verbs, gets an empty list and keeps the Batch 1 palette. **The filtering has to be here rather than in the browser**: shipping every title to the client so it could match them there would hand a staff member the names of the races they were deliberately not assigned to. A query under 2 characters is answered `{ events: [] }` without a database call, and the result is capped at 8 — the palette is a way to *one* known thing, and the menu's own rows have to stay in view underneath it |
| `admin/communities`, `admin/communities/[id]` | GET/POST, PATCH/DELETE | Club curation. `platform:manage` (`platformActor()`) |
| `admin/site-settings` | PATCH | **The admin email and the social links**, `{ contactEmail }` or `{ socialLinks: { facebook, instagram, tiktok, youtube } }` — **only the fields sent are validated and written**, so each panel saves alone. `platform:manage` (`platformActor()`). Email trimmed and shape-checked (`errors.contactEmail`); each link checked with `socialLinkError` (`errors.<channel>`), stored through `normalizeLink`, empty → null; 400 on any error. An unchanged value writes nothing. Upserts the `SiteSettings` row and writes `settings.contact_email.changed` and/or `settings.social_links.changed` (on the *Site settings* Activity shelf) in one transaction, then `revalidateTag(SITE_SETTINGS_TAG, { expire: 0 })` so the next page and email already carry it. Answers `{ settings: { contactEmail, socialLinks } }` |
| `admin/platform-fee` | PATCH | **The default platform fee** (`SETTINGS_PLAN.md` Batch 4), `{ adminFee }` in pesos as typed. `org:settings` (Super Admin only; 403 otherwise). Checked with `readPlatformFee` (`errors.adminFee`, 400). Writes `Organizer.adminFee` on the actor's tenant and `settings.platform_fee.changed` (`entityType: 'Organizer'`, old and new centavos in `changes`, on the *Site settings* shelf) in one transaction; an unchanged value writes nothing. **Existing events are not touched.** Answers `{ adminFee }` (centavos) |
| `admin/feedback`, `admin/feedback/[id]` | GET, PATCH/DELETE | The feedback inbox. `platform:manage` only (`platformActor()`) — a client or a per-event staff member reading it would be reading others' complaints about the software, and strangers' email addresses. `GET` returns everything newest-first rather than paged: the whole table is the messages people took the trouble to write, and if it ever outgrows one call that will be a good problem. **`PATCH` moves the triage mark and nothing else** — the message, the name and the address are what somebody else wrote, and an inbox that can edit its own mail is one whose contents cannot be trusted later. `DELETE` is a genuine delete, unlike anything on a registration: there is no person waiting on the row, nothing in the product reads it, and a kept-"in case" spam row is one more thing between the owner and the messages that matter. The screen confirms first |

**Registrants screen, Cancel Order…** (owner, 2026-11-24): on a PENDING bank transfer the row menu offers *Cancel Order…* under *Validate Payment*, for anyone who may validate. It opens the Unpaid checkouts tab's `CancelOrderModal` with `bankTransfer` (`useBankTransferCancel`): reasons *Duplicate Order*, *Payment Not Received*, *Runner Declined* or *Other*, and **a written note is always required**; it sends `status: 'CANCELLED', expectedStatus: 'PENDING', reason: '<Reason>: <note>'` to the status route, which frees the slot and hands the promo back, then re-reads the page. The order stays on the Registrants tab as CANCELLED, and its status line reads *Cancelled by … · when · <reason>* (`statusProvenance`). Nothing is sent to the runner.

**Couple categories in the admin** (`COUPLE_CATEGORY_PLAN.md` Batch 4): the registrants table tags both partners *Couple* (the partner named in the title, in full on the phone card and the detail modal), and the CSV has *Couple With* after *Category*; money columns stay per runner and sum to the order. The staff form (`useStaffRunners.ts`, `withCategoryPicked`) follows the runner's rule: picking a couple sets exactly two runners, Runner 2 has no category picker and neither has Remove, three or more asks first, and the total reads *Subtotal · 1 couple* at the couple price.

**Registrants screen, refunds** (`REFUND_PLAN.md`): the row menu's *Refund Runner…* (PAID orders, owners and admins) opens `RunnerRefundModal`; on a PENDING order the item is shown switched off with why (validate the bank transfer first, or nothing was paid), so staff do not take the refund for missing (2026-11-10); the *Refunds* tab (`?tab=refunds`, `RefundsList`) lists Refunded, Of, Kept, Paid by and Reference, with Record Refund and Void. Refunded runners have no row in the table or CSV. `admin/registrations/[id]/status` refuses to move an order with an active refund. A couple's menu reads *Refund Couple…* and *Delete Couple* and acts on both; its figures are `RunnerRefundFigures.tsx`, and the Refunds tab shows the couple as one card. Track shows a refunded runner as refunded, not as not found; an order with every shown runner refunded reads Refunded while staying PAID.

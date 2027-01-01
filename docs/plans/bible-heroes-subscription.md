# Bible Heroes subscription

Approved by David on Jan 1, 2027 for `feature/people`. D108 governs the work.
H1 and H2 cover the rules and distribution of content. Sales stay off until the later tasks,
store tests and content review are complete. David runs every cloud operation.

## What people get

Simple Bible and Deeper Bible stay free forever. Browse any hero and learn the first lesson of
each story for free. An active subscription gives access to the rest in story order. No trial.
The current import has 36 heroes, 36 free and 816 paid lessons per language. All are drafts.
Only approved translations can ship in production (R23, D39, D99).

Keep Support separate. Neither purchase grants the other. Heroes gives no badge or lamps.
Guests can currently see Support on Me but must sign up to see prices, buy or restore. Guest
Support is a separate task on a separate branch before the first iPhone submission.

| Period | US store setting | Apple product in group Bible Heroes | Google base plan under bibleheroes |
|---|---:|---|---|
| 1 month | $1.99 | `bibleheroes.monthly` | `monthly` |
| 3 months | $4.99 | `bibleheroes.quarterly` | `quarterly` |
| 1 year | $15.99 | `bibleheroes.yearly` | `yearly` |

## Work in order

### H1 · Rules and wording

Record D108, update R22, R26, related documentation, the Support card, introduction,
plan changes and thank-you in all three languages. Update presentations and speaker notes.
Remove claims that all lessons are free and the assumption of an Apple fee waiver.

### H2 ★ · Separate free and paid lessons

- In the shared domain classify by course and position within each hero. Keep stable IDs.
  Check that the generated indexes match validated content. Bundle each hero's first lesson
  on all channels, subject to approval. Keep ordinary courses' bundled first levels.
- Keep safe outlines (IDs, names, order and counts) separate from bodies. Use complete story
  IDs for progress and completion so downloading only an introduction cannot finish a story.
- Build public packs under `dist/packs/<target>/packs/` for regular levels 2+ and free
  introductions for heroes 2+ as updates. Build paid packs under the sibling `private/`,
  one per hero and language including level 1. Each set has a separate manifest and hashes.
  Never serve the parent directory. Local and dev include drafts. Production filters both sets.
- Validate the two sets and check that `heroes-premium` exists and is private before publishing
  the catalog. Send private files only there and public files only to `content`. Publish both
  manifests after all files, public last. Abort on error. Never fall back to public storage.
- Reject pre-split downloads and cached mixed packs. Keep learning results. Inspect exports
  for paid exercises even when an introduction shares its title with other course metadata.
- Done when real counts, all languages, approved and draft fixtures, old packs, upload routing,
  missing or public private bucket, failed uploads and all build channels are covered.
  Run related tests, full verification and
  `npm run check:release-bundle -- development preview store-test production`.

**Before using the uploader** David provisions private storage with no client read, write or list
policies, audits existing public files including old hash versions, and retires mixed packs
and cached public responses. Publish a safe manifest and verify old URLs are inaccessible.
Changing the manifest alone leaves earlier public objects available. Previously distributed
copies cannot be recalled. Avoid older app builds and rollback updates containing full stories.

### H3 ★ · Database and access history

Create `heroes_subscriptions` with nullable `user_id`, store, environment, unique purchase identity,
plan, state, renewal and expiry, replacement links, test flag and last check. Track verified
periods in `heroes_subscription_periods` for delayed results and minimal deduplication information
in `billing_events`. RLS everywhere, writes through Edge Functions (D24). Keep tokens restricted
to the server. Minimize retention, remove account associations on deletion and review R26–R28,
consent versions, store disclosures and legal pages. No guest identity or reviewer tables.

### H4 ★ · Shared billing and store verification

Use the installed expo-iap, **one active purchase listener** and shared store connections.
Route by verified product. Keep Support's eligibility, ownership, lamps, gifts, notifications,
review accounts and test restrictions unchanged. Add regression tests for both products together,
including concurrent purchases, restores, refunds and unrelated notifications.

Extend the two existing notification endpoints. Verify Apple signed data, app, environment and
current subscription group status. Verify Google's package, product, base plan and current
subscriptionsv2 response. Track Apple's original transaction and Google's replacement token chain.
Save before acknowledging or finishing, retry interrupted transactions and reconcile missed
notifications. Process duplicate and out-of-order events idempotently. Do not log proofs or
personal data. Pending payments grant nothing. Cancellation lasts to the paid date. Respect
store-confirmed grace, lock on hold or retry outside grace, restore on recovery and revoke
refunded access. Apply plan changes at the next billing date. Prevent duplicate cross-store buys.

**H4 operations** — keep the existing Apple and Google notice endpoints and credentials.
For recovery, configure a trusted scheduler to POST to `reconcile-subscriptions` every hour
(David, Jan 2, 2027; store notifications are the main way) with the server-only `BILLING_RECONCILE_SECRET` in the `x-billing-secret` header.
Use an independent random value, held only by the scheduler and the function. No schedule
is created by the migration. Each call leases up to ten due purchases for an hour.
Monitor failed batches and backlog age. Normal checks run within six hours or near expiry.
Retries cover unacknowledged payments and missing predecessors. H5 must reject claims and
guest access while any replaced predecessor still needs verification. Never treat the
acknowledgment decision as permission to download.

For [Google base-plan changes](https://developer.android.com/google/play/billing/subscriptions),
choose charge at the next billing date. Play can replace the token immediately. Keep the
paid duration as the current plan and show the new duration as scheduled until renewal.
Apple reports the next product through signed renewal information. H5 wires the Heroes
adapter to verification behind the existing native module guard. H8 supplies store offers.

### H5 ★ · Guests, restore and claims

Guests present the full Apple signed transaction or Google purchase token over HTTPS to
`verify-heroes`. Ask the store again before granting access. A transaction number alone never
suffices. Read proofs from the store, keep them out of URLs, analytics, logs and persistent
phone state. Rate-limit verification. Anyone holding a copied valid proof could present it
before the first claim. A fresh status lookup establishes validity, not who supplied the proof.

On sign-in with consent, `claim-heroes` verifies again and atomically assigns an unclaimed
purchase to the authenticated user. Lock the entire purchase chain. Repeating the same claim
is safe. Reject a different owner and all guest downloads once claimed. Never disclose who
owns it. Test simultaneous claims, replacements, account switching and deletion. Restore an
unclaimed purchase through the same store. Once linked, use the account across devices and
platforms. After deletion, require a fresh store check before a new claim. Guest progress remains
local until sign-in (D104). Restore does not recover lost local learning history.

### H6 ★ · Protected downloads and offline learning

`heroes-access` and `heroes-pack` check the account or an unclaimed guest proof. Return
short-lived downloads scoped to one hero and language. Check hash, schema and version before
replacing a pack. Keep paid downloads in app-private storage without extra encryption. No
expo-secure-store. Delete them on loss of access, account switch or sign-out. Separate offline
permission from download URL expiry. Limit offline use to seven days from server verification
and never beyond the verified paid date. Recheck on reconnect and after clock rollback.
A disconnected phone can learn of a refund only on reconnect or permission expiry.
Keep valid progress. Sync must check historical access and offline authorization before
applying R29–R31, D104 and challenge rules. Reject unauthorized results.

### H7 · Learning and Practice

Show locked rows without exposing bodies. Preserve D98 ordering and independent stories. Guard
every lesson entry including deep links, repeats and development shortcuts. Hide paid exercises
and exclude them from due counts on phone and server while locked. Preserve review strength,
due dates, completions, streak history and challenge points. Resume on renewal.

### H8 · Paywall and management

Make the screen easy to close or go back from. Explain full stories, Practice, offline access,
free courses and the free first lesson of every story. Explain optional sign-in for use on other
phones. Monthly selected first. Display localized full renewal amounts and periods from the
store only. Show yearly savings only when positive, calculated against twelve comparable
monthly payments in the same currency. No countdowns or pressure. Show auto-renewal, how to
cancel, Restore purchases, Terms of use and Privacy policy. If prices fail, allow restore and
retry. Show current plan, dates, plan changes and a management link to the billing store.
Test hy/en/ru, day and night, small phones, screen readers, 48 dp controls, 4.5:1 contrast,
200% text and reduced motion.

### H9 · Test payments, reviewers and deletion

Development and preview only may simulate purchases and protected downloads on non-production
servers (D106). Label simulated payments. Exclude that source from store-test and production.
Production accepts **store-verified** sandbox and license-test purchases for Heroes access only,
marked test, expiring on the store's schedule, excluded from income. No Heroes reviewer allowlist.
Support retains D92. Test all states including offline expiry and interrupted purchases.
Warn before account deletion in app and on the web that deleting does not cancel either store
subscription. Link to manage each separately and still allow deletion.

### H10 ★ · Release

Release as 1.3.0 using clean builds. No new native dependency planned. Follow D90 if native
configuration changes. Require approved free and paid stories, tested private storage and
revocation, genuine release settings, current terms and privacy, store disclosures and an
ongoing content plan. Never promote a store-test build (D102). Run full checks, pgTAP, Edge
tests, device checks and a fresh review. Only David publishes.

## David's store checklist

1. Apple — complete paid agreements, banking and tax setup. Create the separate group and
   three equal-level auto-renewing products above. Set US prices and review local prices and
   availability, including Armenia. No Family Sharing or introductory offer. Configure grace
   and verify Notifications V2 in both environments. Localize descriptions and prepare review
   screenshots, legal links and sandbox testing through TestFlight. Submit products with the
   production version. [Apple setup](https://developer.apple.com/app-store/subscriptions/)
2. Google — confirm merchant setup and Play Billing build. Create the subscription and activate
   all three renewing plans above. Check local prices, next-billing-date changes, grace and hold.
   Verify Developer API access and real-time notifications. Use license testers on the internal
   track. Complete App access and submit a production build.
   [Play setup](https://support.google.com/googleplay/android-developer/answer/140504)
3. Both — give review instructions for Courses → Bible Heroes → any story → first lesson →
   subscription and restore. Provide working access to paid content without charging reviewers.
   Test as guest, after sign-in, after reinstall, on another platform and with a second account.
   Confirm Support still works independently, including when both subscriptions renew or cancel.

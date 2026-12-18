# Bible Steps app audit

Original audit on 18 December 2026 · local checkout at `59dc2be`

**Start with account boundaries, saving offline and the lesson feedback sheet.** The local checks passed, but they do not cover every sequence of events. I reproduced a delayed Friends response restoring a cleared list, counted seven storage writes on an empty sync and found a mismatch between the server’s challenge outcome and the screen. The largest readily identifiable bundle saving is in fonts.

## Fixes verified locally on 19 December 2026

Nine of the original Top 10 are fixed on `audit-fixes`. Finding 31 remains open pending the real invite domain and support email. The original findings, source lines and estimates below describe the December 18 checkout. Their status lines and the Top 10 reflect this follow-up.

| Finding | Commit | Rules and decisions | Regression checks |
| --- | --- | --- | --- |
| 01 | `f1a752a` | R26, R35, D59, D77–D78 | `friendsFlow.test.ts` and `challengesFlow.test.ts` cover late replies, failures, refreshes and actions after clearing an account. |
| 19 | `6a4e408` | R34, D28, D77 | `friends.test.tsx` checks the stacked header and request actions with Armenian text on narrow screens and at 200% text size. |
| 02 | `c031c7d` | R27, D57, D62 | `account.test.ts`, `upkeep.test.ts` and `sync.test.ts` cover an outdated terms version, offline startup, overlapping checks and server refusal until consent is current. |
| 03 | `6237427` | R25, R29, R31, D13, D31 | `progress.test.ts` and `LessonComplete.test.tsx` cover a failed write, visible retry, restart with one result and ordering against a later result or reset. |
| 04 | `2542846` | R25–R28, D18, D58 | `accountFlow.test.ts`, `SignUpScreen.test.tsx` and `upkeep.test.ts` cover failed cancellation, a changed or vanished session and preserving the first lesson. |
| 06 | `01f2080` | R26, R40, D24, D79, D84 | `15_push_ticket_expiry.test.sql` checks the active hourly schedule, runs the stored SQL twice, checks both sides of the cutoff and denies client deletes. |
| 18 | `f3bd1ac` | R16, R36, R38, D26, D28, D77–D78 | `motion.test.tsx` and `challenges.test.tsx` cover scrollable feedback with a separate action and an 80-person invitation list. Check keyboard and safe areas on phones. |
| 07 | `fc72271` | R26, D79 | `delete-account/handler.test.ts` and `_shared/push.test.ts` inject exceptions and check the exact logged categories and the deletion error response. |
| 23 | `72f9596` | D28–D29 | Production-channel Android and iOS exports compared by SHA-256. See the byte counts below. |

**Local verification.** `npm run verify` passed with 1,128 tests in 119 suites, 510 UI keys with zero issues and 28 current domain copies. `npm run functions:test` passed 25 Deno tests with 117 steps. `npm run db:test -- --local` passed 400 pgTAP assertions in 15 files. No cloud changes, new packages or native changes. Phone checks remain below.

**Ticket retention.** Migration `20261221120000_expire_push_tickets.sql` installs `pg_cron` and schedules `expire-push-tickets` at the top of each hour. The job deletes tickets aged at least 22 hours directly in Postgres, including on days without sends. That allows an hour until the next run plus an hour of scheduling margin. Local job history showed four successes and zero failures when checked. A prolonged database or scheduler outage can exceed the margin. Check job history after deployment. No dashboard setup, HTTP request, secret or extra delivery attempt is required.

### Export comparison for finding 23

Both production-channel exports used the same offline settings as the original audit and two Metro workers. The baseline includes the other eight fixes. Counts below are uncompressed bytes per platform. Store downloads and startup times still need device measurements.

| Platform | Fonts before → after | Hermes before → after | Total before → after | Bytes saved |
| --- | ---: | ---: | ---: | ---: |
| Android | 5,503,260 → 1,615,972 | 7,602,674 → 7,264,133 | 13,201,373 → 8,975,544 | 4,225,829 |
| iOS | 4,526,784 → 639,496 | 7,387,273 → 7,041,416 | 12,009,882 → 7,776,737 | 4,233,145 |

Each export dropped 18 icon files and four unused Armenian weights, saving 3,887,288 font bytes. All remaining asset hashes matched, including Ionicons and Noto Sans Armenian weights 400, 600, 700, 800 and 900. Android retained Material Symbols.

### Cloud deployment for David

After confirming the linked project, review the dry run for pending migrations. These commands have **not** been run. The migration schedules cleanup automatically. The six functions share the logging or consent changes.

```powershell
npx supabase db push --remote --dry-run --skip-vault
npx supabase db push --remote --skip-vault
npx supabase functions deploy --remote sync update-profile enrollment friends challenges delete-account
```

## Scope and evidence

I inventoried 344 TypeScript/TSX files under `src/`, 85 under `supabase/functions/` (including the generated domain copy) and all 14 SQL migrations. I traced onboarding, account changes, lessons, Practice, progress, packs, reminders, social features, challenge notifications and deletion through the relevant implementations and tests. This is a source and local behavior review. The privacy review compares intended controls and data handling with the project’s own rules. It does not attest to a deployed environment.

The reference documents were AGENTS.md, product, design, architecture, decisions and privacy. The line references below use the checkout above.

- **Measured** means a local run or calculation from the checked-in assets. **Traced** means the behavior follows from the source. **Risk** means the visible effect or failure still needs a device or integration check.
- **High** covers privacy, loss of progress, blocked core actions or a release prerequisite. **Medium** covers recurring friction, misleading state or material cost. **Low** covers smaller polish and maintenance items. Effort estimates for one developer include targeted tests. S is roughly half a day or less, M is one to two days, L is more than two days or involves several systems.
- No source changes, new tests, new packages, cloud access, migration runs or deployments. The existing local Docker stack was available for rollback-only database tests. No phone Speed readings or device screenshots were available. I did not run the Deno integration suite, time a live sync, or measure a store download. No conclusion about those budgets follows from a desktop run.

### Local checks

| Check | Result |
| --- | --- |
| `npm run verify` | Passed. 119 suites, 1,110 tests, 506 UI keys with zero issues, 28 domain copies current. Includes typecheck, lint, content and username checks. |
| `npm run db:test -- --local` | Passed. 394 pgTAP assertions in 14 files, including read isolation, client write restrictions, social views and moderation. |
| Production-channel Expo export | Android and iOS succeeded with dotenv loading and Expo network access disabled. No project secrets or live configuration were needed. |
| Additional local probes | Node 26.13.1 with the installed TypeScript loader, synthetic data, in-memory storage and mocked responses. Windows font metrics and file hashes for the font checks. No personal data. |

### Size and speed

Run the export in PowerShell from the project root. Use a new shell so the environment settings last only for that shell.

```powershell
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_OFFLINE = '1'
$env:EXPO_NO_TELEMETRY = '1'
$env:EXPO_PUBLIC_CONTENT_CHANNEL = 'production'
$out = Join-Path $env:TEMP ("bible-audit-" + [guid]::NewGuid())
npx expo export --platform android --platform ios --output-dir $out --max-workers 3
```

These are uncompressed bytes from the platform bundles and each platform’s asset list in `metadata.json`. Assets shared across platforms are counted once per platform. Native code, packaging, app icons and store compression require an actual build to assess the 50 MB download target.

| Export component | Android | iOS |
| --- | ---: | ---: |
| Hermes bytecode | 7,591,967 | 7,376,464 |
| Fonts | 5,503,260 (29) | 4,526,784 (28) |
| PNG | 22,131 (24) | 23,136 (23) |
| XML | 619 | 0 |
| Six MP3s | 72,689 | 72,689 |
| Total bytes | 13,190,666 | 11,999,073 |

| Probe | Median | p95 | Interpretation |
| --- | ---: | ---: | --- |
| D4 replay, 2,000 consecutive studied dates | 0.460 ms | 0.648 ms | Below 5 ms here. Keep the replay. |
| Fresh loader parsing the 20 bundled lesson translations and two course records | 0.223 ms | 0.367 ms | Excludes module load, SQLite and rendering. |
| 30 calls to `getLesson`, 5 lessons in the course | 0.145 ms | 0.261 ms | Current bundled size, preview channel. |
| Same, 100 lessons | 2.277 ms | 3.383 ms | Synthetic bilingual expansion. |
| Same, 500 lessons | 42.702 ms | 49.793 ms | Stress case for Practice planning, separate from exercise transitions. |

Each probe had 10 warmups and 100 timed samples, except the 500-lesson case with 30 samples. I used `performance.now()` and nearest-rank percentiles. The expanded cases added paired language entries in memory, cycling through the first 30 available IDs. These numbers exclude React, device layout and network time. The 3 s cheap-Android cold start and 100 ms Continue targets remain unmeasured. D70 records the first Home and subsequent exercise frame callbacks (`src/lib/speed.ts:40–69,97–100`, `src/features/home/HomeScreen.tsx:66–67`). Use a returning user for cold starts. Time spent choosing a language or signing in can otherwise be included. Record native start and JS fallback separately.

For sync, I serialized `src/api/backend.ts:97–100` payloads with distinct UUIDs, Asia/Yerevan, a review cursor, six exercises, one wrong ID and no Practice answers. Empty, 1, 10 and 50-result JSON bodies were **79, 438, 3,678 and 18,078 bytes**. Headers and responses are excluded. Actual Practice answers and initial full review downloads vary. The 1.5 s p95 budget for 10 results needs an end-to-end test. Start with at least 100 independent batches and record response bytes and transaction times separately, without logging bodies.

## Privacy, accounts and reliable saving

### 01 · A late reply can restore a cleared Friends list — High / S

**Fixed locally in `f1a752a`.**

**Measured** · R26, R35, D59, D77, D78 · `src/features/friends/appFriends.ts:33–39`, `src/features/friends/friendsFlow.ts:82–88,101–112`, `src/features/challenges/challengesFlow.ts:99–115,123–139`.

Changing accounts clears the in-memory stores. A previous Friends load still writes its reply unconditionally. With a synthetic one-row reply, starting a load, immediately clearing the store and then awaiting the load left it ready with one row. That creates a risk of showing the previous account’s social data. Challenge list successes already check a revision, but errors and action replies need the same lifetime check.

**Fix and check.** Capture an account generation when each load or mutation starts. Increment it on clear and ignore successes, errors and retries from earlier generations. Keep request ordering separate from account identity. Test delayed success and failure across sign-out, switching accounts and signing back into the same account.

### 02 · A reconnect can race the new-terms check — High / M

**Fixed locally in `c031c7d`.**

**Traced** · R27, D57, D62 · `src/app/_layout.tsx:55–67`, `src/features/account/upkeep.ts:14–40`, `src/state/account.ts:212–229`, `src/data/syncTriggers.ts:40–46`, `src/data/sync.ts:93–100`, `supabase/functions/_shared/store.ts:25–30`, `supabase/functions/sync/run.ts:63–68`.

The saved consent value can still be “none needed” from the previous terms. Startup registers triggers while profile verification is pending. The first online event qualifies and an offline startup can return before checking the version. The server’s shared flag checks the learning consent timestamp alone. This can let learning data sync before the updated checkboxes appear.

**Fix and check.** Persist the accepted version, use the shared consent rule on the server, and hold outbound account work until current consent is known. Preserve offline study and the outbox. On reconnect, finish the check before flushing changes. Extend `src/features/account/upkeep.test.ts:90` and `src/data/sync.test.ts:324` with a delayed profile, changed terms, offline launch and early network event. Assert zero uploads until agreement.

### 03 · A failed SQLite save looks like success in memory — High / M

**Fixed locally in `6237427`.**

**Traced** · R25, R29, R31, D13, D31, D43 · `src/data/storage.ts:27–32`, `src/state/progress.ts:151–156`, `src/features/lesson/useLessonPlayer.ts:143–174`.

The adapter catches a rejected write and only warns. Completion proceeds from memory. If the phone stops while offline, a just-finished lesson can disappear, including the first lesson before sign-up. The existing read-recovery policy cannot recover data that never reached disk.

**Fix and check.** Give the progress writer an observable durable-write result, serialize retries by store key and keep the same result ID. Allow the celebration, but show a quiet bilingual local-save warning with Retry if persistence fails. Test a failed write, retry and recreation of the store. Confirm exactly one result survives and D61’s server states stay distinct.

### 04 · Cancel can leave a new account behind — High / M

**Fixed locally in `2542846`.**

**Traced** · R25–R28, D18, D58 · `src/features/account/accountFlow.ts:125–139`, `src/features/account/SignUpScreen.tsx:97–108`, `src/app/sign-up.tsx:75–79`.

If deletion fails, Cancel signs out and resets account state anyway. The new Auth identity can still exist even though it has no synced learning progress. The screen has no result to explain that deletion is unfinished.

**Fix and check.** Return a typed failure and keep a recoverable deletion step for that identity, with clear copy, retry and no progress upload. Reconcile an ambiguous timeout against the same session before trying again. Cover offline cancellation, recovery, and preservation of the pre-account lesson. Keep the existing-account Cancel path separate.

### 05 · Account deletion can partially remove challenge data — High / L

**Traced** · R28, D75, D78 · `supabase/functions/delete-account/handler.ts:28–38`, `supabase/functions/delete-account/cleanup.ts:9–27`, `supabase/migrations/20261217120000_step4_challenges.sql:48–69`.

Membership cleanup commits before the Auth delete succeeds. If that second operation fails, the account survives but points, invitations or a last-member challenge may already be gone. The existing test at `supabase/functions/delete-account/delete_account.test.ts:230–235` explicitly checks the ordering.

**Fix and check.** Preserve the lock order. Move membership cleanup into the same database deletion transaction through a reviewed deletion trigger if compatible with Auth, or use a durable, resumable deletion workflow with an explicit incomplete state. Test failed Auth deletion, retry, last-member removal and concurrent leave. Keep database changes subject to David’s approval.

### 06 · Push ticket retention depends on another push — High / M

**Fixed locally in `01f2080`.**

**Traced** · R26, R40, D79 · `supabase/functions/_shared/push.ts:145–181`, `supabase/functions/_shared/push_store.ts:92–95`, `supabase/functions/_shared/endpoint.ts:40–41`, `supabase/functions/sync/handler.ts:40–41`, `supabase/migrations/20261218120000_step4_push.sql:6–26`.

Expired ticket cleanup runs during delivery, and delivery runs only with outgoing notices. A quiet period can leave ticket IDs, tokens and user associations beyond the documented 24 hours.

**Fix and check.** D84 replaces the original maintenance function proposal with an hourly SQL delete. The migration and pgTAP checks above cover quiet periods, the retention margin and client access. Receipt checks and single-attempt delivery stay unchanged.

### 07 · Some failure logs can include exception text — Medium / S

**Fixed locally in `fc72271`.**

**Traced risk** · R26, D79 · `supabase/functions/delete-account/handler.ts:30–31`, `supabase/functions/_shared/push.ts:139,164–165,187–188`.

Deletion logs the caught object and push handling logs a slice of its message. An unexpected database or provider error may carry sensitive context. Truncation gives no privacy guarantee. No actual disclosure was observed.

**Fix and check.** Use fixed operation names and an allowlist of safe error categories, with an unknown fallback. Inject synthetic exceptions containing a marker and assert the marker never reaches logs or responses.

### 08 · Apple revocation is still a release prerequisite — High / L

**Known open item** · R28, O13 · `src/api/nativeSignIn.ts:29–41`, `supabase/functions/delete-account/handler.ts:28–38`.

The Apple flow returns the identity token and nonce. The deletion path has no Apple revocation step. The project requires this before the first real Apple tester.

**Fix and check.** Complete O13 with a server-side exchange at sign-in, protected server storage of the revocation credential, and a tested revocation step during deletion. Cover retries and provider outages. Keep credentials out of app storage and logs. This needs provider setup.

## Learning, onboarding and social UX

### 09 · Back can enroll a new learner in two courses — Medium / S

**Traced** · R1, R7, R9, D14 · `src/features/onboarding/CourseStep.tsx:20–23`, `src/app/onboarding/goal.tsx:8–14`, `src/state/settings.ts:154–155`, `src/domain/enrollment.ts:19–24`.

The first tap immediately saves an enrollment. Choose A, go back from Goal and pick B. Both are active, so the daily goal is split and the suggestion can change even though onboarding asks for one course.

**Fix and check.** Pass a tentative course ID to Goal and commit that choice once on Finish. Preserve previously restored enrollments. Extend `src/features/onboarding/onboarding.test.tsx:58–78` with Back, reselection and restart.

### 10 · The first-lesson button can lead to no lesson — Medium / S

**Measured and traced** · R1, R22–R23, D27, D39, D44 · `src/content/generated/bundled.ts:4–25`, `src/content/loader.ts:94–104`, `src/features/onboarding/GoalStep.tsx:28–38`, `src/app/onboarding/goal.tsx:9–14`.

The production bundle input has 20 lesson translations, zero approved. The loader correctly hides drafts. Goal still promises to start a lesson, finishes onboarding and falls back to Home. This is a content readiness issue with a misleading action in the current production channel.

**Fix and check.** Label unavailable courses clearly, give the empty case an honest action and require a playable approved first lesson in each offered language in the store-release check. Preserve the D44 empty Home and preview draft access. Test empty, mixed and approved catalogs.

### 11 · Home and Practice can contradict the offline catalog — Medium / S

**Traced** · R19–R24, D64–D65, D67 · `src/features/home/HomeScreen.tsx:126–153`, `src/features/home/CoursePath.tsx:76–85`, `src/features/practice/PracticeScreen.tsx:37–64`, `src/features/practice/practicePlan.ts:17–35`.

With every installed lesson done and another level waiting, Home announces completion above a download notice. A due count can lead to “nothing to practise” if no exercise is installed. Even if a pack arrives, the initial null plan is frozen for that visit.

**Fix and check.** Use waiting levels in the main Home action, distinguish no due items from missing lessons, and freeze a Practice session only once playable. Keep missing exercises due. Test starting offline, restoring the pack while the screen stays open and ensuring an active session never changes.

### 12 · The celebration can disagree with the corrected result — Medium / M

**Traced** · R8, R10, R29, D11, D60–D61, D71, D73 · `src/features/lesson/useLessonPlayer.ts:143–174`, `src/features/lesson/LessonComplete.tsx:53–103`, `src/state/selectors.ts:165–171`, `src/ui/CountUp.tsx:16–30`.

The ring and streak follow the latest snapshot, but the large plus value and hero line come from the original estimate and moment. A fast lesson can be saved as progress only, leave the official minutes unchanged and still show a positive increment or streak claim. The count-up also retains its old state when its target becomes zero.

**Fix and check.** Keep the immediate D73 preview. Reconcile the headline and spoken line with the verdict, using a neutral effort message when credit changes. Keep D61’s quiet Saved state and rejection details only in Me. Reset the counter on target changes without replaying sounds. Extend `src/features/lesson/LessonComplete.test.tsx:29–54` with progress-only and corrected streak cases.

### 13 · A repeat can earn a temporary challenge point — Medium / S

**Traced** · R29, R39, D9, D60, D78 · `src/features/lesson/useLessonPlayer.ts:131–138`, `src/domain/preview.ts:108–128`, `src/features/challenges/challengesFlow.ts:191–217`.

Repeat detection checks only phone results. After 60-day pruning or a second-device restore, a lesson already finished in the snapshot can look new. The challenge preview can rise, then fall at sync.

**Fix and check.** Use the existing `doneLessonIds` with the snapshot and this account’s visible results before saving. Test a snapshot-only completion, an older progress-only completion and a genuinely new lesson. Preserve repeat minutes and server authority.

### 14 · An ending tomorrow can say “today” — Medium / S

**Traced** · R38, D68, D78 · `src/domain/challenge.ts:96–100`, `src/features/challenges/ChallengeScreen.tsx:51–62,85–92`, `src/app/challenge/[id].tsx:17–22`, `src/app/(tabs)/friends.tsx:81–86`.

The final 24 hours are labeled “today” even at 20:00 for an end at 09:00 tomorrow. Both screens sample time on render. An idle screen can retain outdated actions across the deadline.

**Fix and check.** Keep the fixed 168-hour window. Format the end as local date and time when the date differs, and refresh on focus, foreground and the next relevant boundary. Test both languages across midnight, DST and expiry with the screen open.

### 15 · Challenge success can reverse after deletion — Medium / S

**Traced** · R28–R29, R38–R40, D78 · `supabase/functions/_shared/challenges.ts:71–77,153–167`, `src/features/challenges/ChallengeScreen.tsx:85–86,126–155`.

The screen chooses the hero and end summary using the current total. D78 keeps a completed challenge completed if a deleted member’s points leave. A completed group at 28 of 30 can get the below-target ending after receiving a success notification.

**Fix and check.** Use the server’s completed status for attained success and show the current contribution number separately. Present a pending crossing as a preview. Extend `src/features/challenges/challenges.test.tsx:147–167` with completed-but-below, pending-above and active-below cases.

### 16 · Failed challenge loads can look like an empty group — Medium / M

**Traced** · R38, R40, D77–D79 · `src/lib/notifications.ts:151–166`, `src/app/_layout.tsx:51,78–85`, `src/app/challenge/[id].tsx:13–29`, `src/features/challenges/ChallengeScreen.tsx:75–81`, `src/features/challenges/ChallengesSection.tsx:31–39,73–76`, `src/features/challenges/challengesFlow.ts:123–129`.

A cold notification can arrive before the navigator and in-memory summaries are ready. Detail looks up the ID without initiating a load and treats a miss as unavailable. The list does not receive the challenge store’s loading or error state. A failed challenge request alongside successful Friends data can look like no challenges.

**Fix and check.** Wait for navigation and account readiness before consuming the tap, preserving busy-screen exclusions. Load the missing summary list on focus, expose independent loading, stale and retry states, then show unavailable only after a successful miss. Test a cold tap, offline retry and a removed invitation.

### 17 · Sign-up gives feedback on the wrong control — Medium / S

**Traced** · R25, R27, D34, D57 · `src/features/account/SignUpScreen.tsx:85–96,145–162,202–212`, `src/app/sign-up.tsx:80–84`.

On iPhone, tapping Apple sets the shared busy flag, which shows a spinner on Google. A policy or terms link that fails to open only generates a log warning. Both make the required sign-up step harder to trust.

**Fix and check.** Track which provider is pending, disable both and mark only the selected one busy. Return an accessible bilingual error with a retry action for document failures. Test Apple, Google, cancellation and failed document opening while preserving the three checks.

## Design and interaction

### 18 · Tall sheets can put content outside the screen — High / M

**Fixed locally in `f3bd1ac`.**

**Layout risk** · R16, R36, R38, D26, D28, D77–D78 · `src/ui/Sheet.tsx:67–95,100–111`, `src/features/lesson/FeedbackSheet.tsx:82–106`, `src/features/friends/SafetySheets.tsx:119–175`, `src/features/challenges/ChallengeScreen.tsx:242–269`.

The bottom-aligned modal has no bounded scroll area or keyboard handling. A long Armenian explanation, the report form with its keyboard, or a list of invitees can grow beyond the viewport. The first items can become unreachable. The parent screen’s ScrollView cannot scroll a separate modal.

**Fix and check.** Bound the sheet to the safe viewport, scroll its body and keep primary actions reachable when the keyboard opens. Use a bounded list for invitations. Preserve focus and reduced-motion fades. Try 200% Armenian, landscape, 30 friends, a long wrong-answer explanation and a report note on both platforms.

### 19 · Armenian request actions crowd out the person — High / S

**Fixed locally in `6a4e408`.**

**Measured width risk** · R34, D28, D77 · `src/features/friends/FriendsScreen.tsx:98–123,176–181`, `src/features/friends/PersonRow.tsx:28–36,60–69`, `src/ui/Button.tsx:105–116`, `src/ui/tokens.ts:132,141,163,171`.

Windows glyph advances in the bundled 800 weight at 19 dp give about 91.1 dp for Ընդունել and 71.8 dp for Մերժել. Two 48 dp horizontal padding allowances, a 4 dp gap, a 36 dp avatar and two 12 dp gaps bring the natural width to **323 dp before the username**. A 320 dp screen has 288 dp after padding. Actual shaping and wrapping need device checks. The header has the same competition with Add friend.

**Fix and check.** Stack the actions under the identity row at narrow widths or large font scales. Allow button text to shrink and wrap, with full-width actions when necessary. Test 320 and 360 dp, long usernames and 100% and 200% Armenian. Keep role labels and 48 dp touch targets.

### 20 · The light-theme flame lacks contrast — Medium / S

**Calculated** · D29, D71 · `src/ui/StreakChip.tsx:63–84`, `src/ui/tokens.ts:23–24,29–30,61–67`, `src/ui/tokens.test.ts:25–33`.

The flame is the visible cue for what the number represents. The project contrast function gives **2.23:1** on the light background and **9.67:1** on dark. The meaningful-icon target is 3:1. Existing tests cover the number and fill labels, but omit this pair.

**Fix and check.** Retain the bright fill with a sufficiently contrasting silhouette, or use the existing streak text color for the small glyph. Add tests on actual light and dark surfaces. Verify the number remains understandable without relying on color.

### 21 · Hidden path animation can keep running — Low / S

**Risk** · D36–D37 · `src/ui/PathStone.tsx:49–70`, `src/ui/hero/useHeroActive.ts:15–26`, `src/ui/CountUp.tsx:14–31`, `src/ui/Confetti.tsx:45–75,95–106`.

The current stone’s infinite pulse stops on unmount, state change or reduced motion. It has no focus check when Home stays mounted under a lesson. The hero already observes focus and app state. The stone, particles and hero transforms use Reanimated styles on the UI thread. The count-up uses a JS timer and React updates once per integer, a small bounded cost. No frame drops were measured.

**Fix and check.** Share the existing activity check with the pulse, cancel on blur and restore once on focus. Verify reduced motion and compare idle frame activity with Home covered. Keep the bounded count-up unless profiling shows a visible delay.

### 22 · Daily progress text stops scaling at 135% — Medium / S

**Traced** · R8, D28 · `src/ui/ProgressRing.tsx:23–25,38–41,94–101`, `src/features/home/TodayCard.tsx:18–33`, `src/features/lesson/LessonComplete.tsx:80–82`.

The 120 dp ring protects its center by clamping both text lines. The accessible label helps screen-reader users, but someone relying on large visible type cannot enlarge the numbers to the design’s 200%.

**Fix and check.** At large scale, move the numeric summary below or beside the ring as wrapping text, with a single accessible label. Test a three-digit total in Armenian at 135%, 150% and 200%, in both themes.

## Performance and maintenance

### 23 · Export includes extra icon families and Armenian weights — Medium / S

**Fixed locally in `72f9596`.**

**Measured** · D28–D29 · `src/ui/Button.tsx:1`, `src/app/(tabs)/_layout.tsx:1`, `src/features/lesson/FeedbackSheet.tsx:1`, `src/features/lesson/LessonComplete.tsx:1`, `src/features/lesson/LessonIntro.tsx:1`, `src/features/milestones/Certificate.tsx:1`, `src/features/profile/ProfileEditScreen.tsx:1`, `src/ui/fonts.ts:1–20`.

Seven imports take Ionicons through the package root. Hash matching identified 18 other icon files totaling **3,687,116 bytes** per platform, plus **200,172 bytes** for unused Armenian weights 100, 200, 300 and 500. Android also has a 976,476-byte Material Symbols asset, excluded from the potential saving. These are packaged bytes. The splash waits for the five requested Armenian weights.

**Fix and check.** Follow `src/ui/ProgressRing.tsx:1` for direct Ionicons imports and use the five existing weight entry points. Re-export both platforms and compare hashes. The 3.89 MB is a candidate reduction before compression. Other imports may retain some files. Verify Armenian and Latin text, icons and dark mode. The tiny PNG and sound totals do not justify new media dependencies.

### 24 · Rechecking unchanged packs repeats SQLite and parsing work — Medium / M

**Measured** · R22–R24, D62, D65 · `src/app/_layout.tsx:30–46`, `src/state/hydration.ts:9–18`, `src/data/appPacks.ts:29–31`, `src/data/packSync.ts:48–59`, `src/content/packs.ts:76–99,122–127`, `src/state/packs.ts:22–25`.

Four persisted stores gate the splash. Pack work starts afterward. With two valid installed language packs and an unchanged manifest, running the real load and update against a counting in-memory adapter gave **11 reads** (three installed indexes, two saved manifests and six pack bodies). Offline it gave **8 reads**. Both paths published the same ten translations twice and incremented the revision twice. This can rebuild paths and Practice shortly after Home appears. These counts exclude Auth and other storage.

**Fix and check.** Carry the initial validated pack map into the update, check new or damaged entries, publish only changed content or waiting levels, and skip the second load after a failed manifest request. Keep D65’s all-pack policy and the last good pack. Test read counts, unchanged revisions, damaged files, removals and partial failures.

### 25 · An empty sync writes both stores repeatedly — Medium / M

**Measured** · R29, D31, D60, D64 · `src/data/sync.ts:99,130–139,153–175`, `src/state/progress.ts:115–123,130–145,157–161`, `src/state/server.ts:60–75`, `src/data/storage.ts:27–31`.

I ran the real engine and Zustand stores with empty progress, a stub successful snapshot and an empty review delta. The adapter received **three progress and four server writes**. Pending conversion, verdicts and pruning call the persistence wrapper even with no effective change. Status-only updates also serialize the persisted server slice. The cost grows with history and the uncapped review queue.

**Fix and check.** Skip unchanged actions before calling the persisted setter, keep transient status outside it and commit snapshot plus review together. Retain the initial durable outbox write. Add a counting-adapter test for no-op, partial verdict, pruning, restart and changed cursor cases.

### 26 · Home duplicates date subscriptions and review sorting — Medium / M

**Traced** · R7–R10, R19–R20, D2, D64 · `src/features/home/HomeScreen.tsx:55–64,79–82`, `src/state/course.ts:32–55,63–68`, `src/state/selectors.ts:34–38,50–61,73–76,95–99`, `src/state/review.ts:20–27`, `src/lib/clock.ts:45–65`.

Each `useToday` instance sets up a timer, a foreground listener and date calculations. Home reaches it through at least seven calls including two suggestions, the split, minutes, goal, streak and due items. The root hero bridge also reads the streak. Each results hook independently filters ownership. Home sorts the due queue just to display its length.

**Fix and check.** Share one subscribed date source with midnight, foreground and travel handling. Reuse account-scoped visible results. Derive the count through an unsorted domain selector sharing the same due predicate. Test one timer, midnight and account changes, and count equality with the ordered Practice queue.

### 27 · Practice rebuilds the course for each exercise — Medium / M

**Measured scaling risk** · R19–R20, R23, D8, D32, D64 · `src/features/practice/PracticeScreen.tsx:37–52`, `src/features/practice/practicePlan.ts:22–42`, `src/content/loader.ts:59–65,95–106,111–122`.

Practice renders one exercise at a time. Its planning step calls a single-lesson lookup that rebuilds the course list and searches the translations twice per lesson ID. Missing exercises can require probing more than 30 items. Even after freezing the session, changes to the queue can recompute and discard the plan. The local 500-lesson probe took about 43 ms median for 30 lookups.

**Fix and check.** Build a lookup by ID and language once per content revision, preserving channel filtering and the fallback badge. Resolve due items against it until full. Stop planning while a playable session is active. Benchmark the same sizes and test missing items, language changes and removed content.

### 28 · Course paths and Friends mount every row — Medium / L

**Scaling risk** · R4, R20, R34, R38, D41, D77 · `src/ui/Screen.tsx:39–54`, `src/features/home/CoursePath.tsx:43–76`, `src/features/friends/FriendsScreen.tsx:65–74,93–164`, `src/features/challenges/NewChallengeScreen.tsx:92–111`.

The path filters all lessons per level and creates every SVG stone with animation state. Friends maps all requests and people, then puts challenges below them. Opening a sheet or changing one request’s busy state can revisit the whole list. For a large group, invitations and active challenges also require scrolling past every friend. No device render duration was available.

**Fix and check.** Group levels once. Profile 5 and 100 lessons and 100 friends with React Profiler. Start with stable row props and a prominent jump to Challenges. If commits or memory grow materially, use a single React Native SectionList per screen with headers, variable-height rows and stable IDs. Preserve path order, current stone, refresh, accessibility and scroll position. Keep the bounded exercise player simple.

### 29 · Overlapping triggers can cause extra full sync passes — Medium / M

**Traced** · R29, R31, D4, D13, D62, D64, D71, D78 · `src/features/account/appAccount.ts:89–91`, `src/features/account/upkeep.ts:33–40`, `src/data/syncTriggers.ts:26–46`, `src/data/sync.ts:104–114,166–175`, `supabase/functions/sync/run.ts:98–117,133–168,191–206,245–291`, `supabase/functions/sync/review_step.ts:25–38`.

Startup, foreground, network restoration, lesson finish, sign-in and manual refresh can overlap. One request runs at a time, but another trigger during it queues another pass even when nothing changed. Empty calls still read catalog, completions, review and days, recount challenges and rewrite the streak. Changed review rows are written one at a time. The incremental review cursor limits transfer, while repeated full state and database work remain.

**Fix and check.** Coalesce equivalent automatic refreshes while preserving explicit refresh and work created mid-flight. Track a dirty revision for outbox, profile, course or zone changes. Measure calls per foreground and aggregate query timings before batching writes. Keep user locks, D71 repair, D4 replay, D78 recount, 50-result ordering, retries and idempotency. Extend `src/data/sync.test.ts:264–298,359–387` with overlapping foreground and initial online events, with and without a second completion.

### 30 · Large modules mix several responsibilities — Low / M

**Measured** · D23, D29, D55, D80–D81 · `supabase/functions/_shared/store.ts:13–521`, `src/features/profile/ProfileEditScreen.tsx:49–80,94–100,250–334`, `src/features/dev/GallerySections.tsx:1–302`.

The 521-line SQL module covers locks, catalog, results, daily records, profiles and review. The 334-line profile screen mixes validation messages, input state and avatar rendering. Two mappings repeat several username reasons. The profile badge also uses local dimensions at lines 319–328. The 302-line development gallery is marginal. The 372-line social migration is historical and should stay intact.

**Fix and check.** Split SQL helpers by data area behind the existing exports, preserving shared transactions. Extract the avatar picker, name badge dimensions in tokens and share validation message mapping while retaining D81’s fallback. Use existing profile and integration tests. Leave generated domain copies and D80’s deliberate SQL moderation parity checks intact. Defer the gallery until it needs changes.

## Release dependencies and privacy documentation

### 31 · Invite and support destinations are placeholders — High / M

**Known open item** · R34, R36, D77, D80, O10 · `src/config/inviteDomain.ts:7`, `src/config/support.ts:7–14`, `src/features/friends/friendsFlow.ts:144–161`.

The default HTTPS invite origin and support mailbox still use the reserved example domain. A link can be generated while the recipient lacks a working public destination. A prepared support email is equally dependent on a real mailbox.

**Fix and check.** Once David selects the domain and mailbox, configure the existing constants, association files and fallback page. Verify installed and uninstalled flows, expiry, new-link revocation and the mailbox before public use. **Native configuration change** under the runtime-version D74. Bump the app version and rebuild both platforms. No new package.

### 32 · The data inventory understates local identity storage — Medium / S

**Traced** · R26, R35, D74, D76–D78 · `src/state/account.ts:212–234`, `src/features/profile/ProfileEditScreen.tsx:94–97`, `src/domain/usernameSuggestion.ts:25–37`, `docs/privacy.md:10–20`.

The inventory places provider email and profile details on the server and describes friends-only sharing. The phone also persists an account copy, and the initial username draft derives from the email’s local part. A saved name can appear in the approved search, invitation and challenge contexts. The draft is editable. I found no evidence that the email field itself is sent to friends.

**Fix and check.** Document the local copy, sign-out behavior and exact audience per field. Explain visibility before Save and avoid duplicating identity fields where the existing session suffices. Verify sign-out clears the profile and social responses omit email. Keep D76–D78’s limited audiences and opaque action identifiers.

## Controls worth keeping

- **RLS and API scope, D24, D75, D77, D80.** The migrations enable RLS on the 16 public tables and the admin word table. Client policies are SELECT-only. The signed-in catalog is intentionally shared. The final challenge policy requires joined membership. See `supabase/migrations/20261209120000_step2_schema.sql:154–175`, `supabase/migrations/20261215140000_step4_social.sql:191–226,252–263,371–372` and `supabase/migrations/20261220120001_challenges_rls_tighten.sql:5–16`. The five-field Friends projection and separate pending and blocked projections are deliberate. Local pgTAP passed. This says nothing about which migrations are deployed.
- **Edge inputs, D55, D64, D76, D78.** The shared authenticator verifies claims and uses the subject (`supabase/functions/_shared/auth.ts:15–24`). Strict schemas cover sync, profile, enrollment, friends, challenges and deletion in `supabase/functions/sync/schema.ts:21–67`, `supabase/functions/update-profile/run.ts:34–46`, `supabase/functions/enrollment/run.ts:11–14`, `supabase/functions/friends/schema.ts:17–39`, `supabase/functions/challenges/schema.ts:12–27` and `supabase/functions/delete-account/handler.ts:8–26`. Keep the batch bound, validation, social rate limits, generic client errors and server-side ownership checks.
- **Game feel, D36–D38 and D73.** The hero rests off-screen, feedback has distinct moods, and the moment dispatcher coordinates haptics and sound (`src/lib/moments.ts:56–133`, `src/ui/hero/useHeroMotion.ts:171–184,223–234`). The six sounds are prepared after readiness. Silence, vibration strength, reduced-motion transitions and the physical feel still need device checks. Keep the cooperative tone, the prominent Continue action and one sound per screen.

## Decision changes

The original audit proposed no rule changes. David subsequently approved D84 for finding 06. It permits only server-side ticket maintenance in Postgres under D24 and preserves D79. The documented O10 and O13 dependencies remain open. Finding 32 documents current behavior without expanding collection.

## Phone checks for the nine fixes

Use test accounts on the local stack. Run the layout checks on a small Android phone and an iPhone, with Armenian at 200% and again in English. Try both themes and TalkBack or VoiceOver.

1. **01** Start a Friends refresh and a challenge action on a slow connection. Sign out and switch accounts before the replies arrive. Check that no old names, errors or notification prompts appear. Repeat when signing back into the same account.
2. **19 and 23** Check a long username, Add friend, Accept and Decline. Verify that the actions stack, remain readable and respond to taps. Check icons and letter shapes on tabs, lesson buttons, the certificate and Edit profile.
3. **02** With a test profile on older terms, launch offline, study and reconnect. Check that the lesson stays pending until the updated terms are accepted. Accept and check that it syncs once.
4. **03** Finish a lesson offline, reopen and reconnect. Confirm one result and the official streak. If a local write fails, use Retry before closing the app and check the warning clears. The automated test forces the failure safely.
5. **04** On a new test account, go offline before cancelling at first consent. Check that cancellation can be retried and agreement stays disabled. Reconnect, retry and check the first lesson remains available. Repeat Cancel with an existing account and verify it only signs out.
6. **18** Scroll a long feedback explanation, use Continue, open the report keyboard and reach the form actions. Scroll a long invite list to the last friend and dismiss it. Check the reminder picker and safe areas in landscape.
7. **06 and 07** With a test sender, check that a failed push leaves the challenge usable and produces no duplicate notification. Verify retention and log redaction with the server tests above. A phone alone cannot confirm either.


## Phone checks to finish the measurement

1. On a low-memory Android device and an iPhone, use the same minified non-production build with a returning learner. Force close and launch ten times online and ten offline. Read Me → Speed, record native and fallback values separately, and repeat with packs installed. Check the 3 s target.
2. Complete lessons and Practice in both languages. Record last and slowest Continue times and sample count over at least 30 transitions per phone. Compare with 100 ms. Check a wrong-answer repeat, a fast progress-only verdict, a first streak day, a later goal and a milestone.
3. At 200% Armenian in light and dark mode, try a long explanation, a long username, incoming requests, an invitation list, the report keyboard and both provider buttons. Repeat with TalkBack or VoiceOver, reduced motion and silent mode.
4. Finish offline, close and reopen, reconnect during a refresh, then confirm one result, the official streak and the correct reminder. Check due items with an unavailable pack. Use test accounts to verify old social responses cannot reappear after a switch.
5. Open a challenge notification from a cold start, retry offline, cross local midnight and check the exact end time. Compare the detail and summary after a completed group loses a member. Use a store build’s actual delivery size for the 50 MB check.

## Top 10

Impact points are High 8, Medium 3 and Low 1. Effort weights are S 1, M 2 and L 4. Score equals impact divided by effort. Ties favor privacy, durability and frequently used flows. Release gates still apply regardless of score.

| Rank | Finding | Impact | Effort | Score | Local status |
| ---: | --- | --- | :---: | ---: | --- |
| 1 | 01 · Ignore stale social replies after account changes | High | S | 8 | Fixed in `f1a752a` |
| 2 | 19 · Stack Armenian friend-request actions when space is tight | High | S | 8 | Fixed in `6a4e408` |
| 3 | 02 · Check current terms before syncing on reconnect | High | M | 4 | Fixed in `c031c7d` |
| 4 | 03 · Make failed local saves recoverable | High | M | 4 | Fixed in `6237427` |
| 5 | 04 · Preserve a retry path when cancelling a new account | High | M | 4 | Fixed in `2542846` |
| 6 | 06 · Expire push tickets even on quiet days | High | M | 4 | Fixed in `01f2080` |
| 7 | 18 · Keep feedback, report and invite sheets reachable | High | M | 4 | Fixed in `f3bd1ac` |
| 8 | 31 · Replace the invite and support placeholders before release | High | M | 4 | Open · domain and email needed |
| 9 | 07 · Restrict error logs to safe categories | Medium | S | 3 | Fixed in `fc72271` |
| 10 | 23 · Remove unused font imports and compare exports | Medium | S | 3 | Fixed in `72f9596` |

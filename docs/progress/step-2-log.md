# Step 2 log

NEXT: Step 3, starting with the Follow-ups below. Step 2 is done on Android (Dec 9, 2026); the
iPhone checks are deferred (see "Deferred iPhone items").

## Tasks

- [x] 2.1 Development builds (Android; iPhone deferred)
- [x] 2.2 Supabase: local setup, tables, security and tests ★
- [x] 2.3 Server rules in the domain ★
- [x] 2.4 Lesson catalog on the server
- [x] 2.5 The sync function ★★
- [x] 2.6 Sign in with Apple and Google, consent, profile ★
- [x] 2.7 The phone's sync engine ★★
- [x] 2.8 Delete account in the app ★
- [x] 2.9 Two-phone acceptance test ★ (Android; iPhone deferred)

## Deferred iPhone items

To build before the first real Apple sign-in by any iPhone tester, not only before App Store
review:

1. Apple token storage and revocation (O13): save Apple's authorization code at sign-in, and revoke
   the token in `delete-account` (a new Apple key as a server secret). Accounts made before this
   can't be revoked, so until then Apple sign-in is for David's own test accounts only.

Also deferred: the iPhone development build and the acceptance checks on the iPhone
(`docs/checklists/step-2-acceptance.md`, iPhone column).

## Follow-ups (do at the start of Step 3)

From the third review (the seven second-round commits; no blockers):

1. Should fix: treat `AuthSessionMissingError` (what auth-js raises for `session_not_found`, and
   for a refresh with no stored session) as gone in `readSessionError`
   (`src/api/sessionErrors.ts:17`), with a library test and a sync-engine test.
2. Should fix: stale comments say Cancel on new terms keeps lessons (`src/domain/ownership.ts:6`,
   `src/features/account/accountFlow.ts:184`); check 10 step 4 says nothing is left, but unsent
   lessons stay (`docs/checklists/step-2-acceptance.md:247`).
3. Nit: D63 says a rate limit "changes nothing", but auth-js drops the session, so the next start
   ends the account; say so (`docs/decisions.md:299`).
4. Nit: the phone's repeat hint counts other accounts' lessons; filter with `visibleTo`
   (`src/features/lesson/useLessonPlayer.ts:106`).
5. Nit: the other-account question should be a heading for screen readers
   (`src/features/account/OtherAccountsLessons.tsx:25`).
6. Nit: reuse `LoseUnsavedSheet` instead of the inline copy in
   `src/features/account/AccountScreen.tsx:83`.
7. Nit: the `configure` assertion passes from an earlier test; count the calls instead
   (`src/api/nativeSignIn.test.ts:36`).

Step 1 left open when Step 2 started (Dec 9, 2026): 1.9 (new preview build after the crash fix, a
friend installs it, a test update) and 1.10 (David's check of the Armenian lessons). The Step 1
review is in `docs/checklists/step-1-review.md`; David will say which "Should fix" items to do.

## 2.1 Development builds

Plan: `expo-dev-client` → `eas.json` `development` and `production` profiles → AGENTS.md command →
David's commands in `docs/sharing.md`. Not ★, built without waiting.

Choices:

- `development`: development client, internal distribution, EAS `development` environment,
  content channel `development`. No update channel: a development build loads code from the PC.
- `production` skeleton: `autoIncrement` (build numbers go up by themselves, with
  `appVersionSource: remote`), update channel `production`, content channel `production`.
- `npx expo install --fix` lined up five packages with the SDK's latest patch versions
  (`react-native-screens` 4.31, `expo` 58.1.2, `expo-router`, `expo-status-bar`, `@expo/ui`) before
  the first development build, so native code doesn't change right after it. `expo-status-bar` now
  adds its own config plugin to `app.json`. `expo-doctor`: 20/20.
- AGENTS.md: the run command is now `npx expo start --dev-client`. START-HERE.md line 57 still says
  Expo Go (a general guide; not changed).
- Adding a native package means the next preview build needs a rebuild anyway (the 1.9 fix needs
  one too).

Waiting for David: the Android and iPhone development builds, the app running with
`npx expo start --dev-client` and reloading, and the SHA-1 added to the Google Android OAuth client.

## 2.2 Supabase: local setup, tables, security and tests ★

The first chat for 2.2 was lost before anything was saved; 2.2 was redone from scratch on Dec 9,
2026. Plan approved by David, including the `supabase` CLI as a devDependency (not listed in
architecture).

Choices:

- Supabase CLI 3.5 writes `supabase/config.jsonc` (not `config.toml`); CLI defaults kept. It offers
  an experimental lighter local stack; not used (ask David first, it rewrites the config).
- One migration, `20261209120000_step2_schema.sql`. Columns as in architecture, plus:
  `time_zone_changes.id` (identity; no natural key); no foreign key from `lesson_results.lesson_id`
  or `course_enrollment.current_lesson_id` to the catalog (rejected results may name unknown
  lessons; the catalog is republished); no `lang` on `lesson_results`; a lesson result must name its
  lesson (Practice may not); `streaks.longest >= current`.
- `profiles.time_zone` and `ui_language` stay null until the first sync or `update-profile`.
- Indexes: results by (user, date), (user, lesson), (user, finished_at) for the D10 rate check;
  time zone changes by (user, changed_at); catalog by (course, level, position).
- Privileges: anon has none; authenticated has SELECT only; `service_role` (Edge Functions,
  `catalog:publish`) gets read and write explicitly. Default privileges in `public` give clients
  nothing on future tables, so each new table grants SELECT to authenticated itself.
- pgTAP: 5 files, 109 tests, checked across the whole schema, so a later table without RLS or with a
  client grant fails test 01 (update its table count when a step adds tables). Every check was
  seen to fail after weakening the local database by hand.
- `db:types` runs Prettier on the generated file so diffs stay readable.
- Reviewer: no blockers; both "should fix" items done (service_role grants with tests, the
  finished_at index); sequence and default-privilege revokes added from its suggestions.

For David: link `bible-steps-dev` when ready (docs/sharing.md, "The Supabase database"). Pushing
the migration to the cloud isn't needed until a later task uses it there.

## 2.3 Server rules in the domain ★

Plan approved by David with answers recorded as D45–D50 (Dec 9, 2026): `late` is a verdict flag but
not a review flag (D45); an unknown lesson is `rejected` with `unknown_lesson`, and the catalog is
published before lessons ship (D46, added to Task 2.4 item 3 and Task 6.4); no enrollment means
only the first lesson is unlocked (D47); a batch is judged oldest first and each completed lesson
unlocks the next before the next result (D48); official days use each result's stored date (D49);
protected-date details (D50).

Choices:

- `computeStreak` returns a `Result` with a typed `duplicate_date` error in both modes. The Step 1
  test "duplicates are fine" now expects that error (the task asks for it); the phone can't hit it,
  because `dayRecords` gives one record per day.
- The replay visits only recorded days and treats gaps as runs of missed days; `dayNumber` in
  `time.ts` is now integer arithmetic. 2,000 days: about 1 ms (tsx), under 5 ms in Jest with
  coverage. The timing test takes the best of 5 batches of 10 replays (the test clock is coarse and
  other test files share the CPU).
- `judgeResult` checks in this order: future clock and unknown/locked lesson (`rejected`), then
  too fast, hourly limit and 48 hours (`progress_only`). Boundaries: exactly 5 minutes ahead,
  exactly 48 hours old and exactly 15 s per exercise all still count. The hourly window is the 60
  minutes up to and including this result's finish time.
- The server decides `isRepeat` from completed lessons, never from the phone. `Verdict` gains
  `isRepeat` (architecture updated). Practice minutes are `ceil(items / 3)` (D8).
- `judgeBatch` also judges a `clientResultId` sent twice in one batch only once (D13).
- `sync:domain` / `check:domain`: copies are committed; `verify` fails if any copy differs or is
  extra.
- Reviewer: one blocker, decided by David as D51 (the hourly limit counts the result itself, per
  R30; the code already did this). David also chose D52 (an unreadable time rejects only that
  result, flag `invalid_time`). Should-fix items done: tests for the rate window's edges (exactly
  60 minutes; results finished later don't count), Task 6.4 now publishes the catalog first, the
  `dailyActivity` signature fixed in the step and architecture. Nits done: an unreadable
  `lastChangedAt` no longer blocks changes; a protected date while the streak is 0 doesn't start
  the 7 days (D50 updated); generated copies are in `.prettierignore`.

## 2.4 Lesson catalog on the server

Not ★: plan posted, built without waiting.

Choices:

- `scripts/catalog.ts` (pure, tested) merges a lesson's language versions into one row. The
  languages must agree on course, place, minutes and number of exercises, or nothing is published.
  The status is the least advanced language; the version, the highest.
- Targets: `local` and `dev` publish every lesson (drafts included), so development and preview
  builds never send a lesson the server doesn't know (D46); `prod` publishes lessons approved in
  every language (D27, D39), validated on the production channel.
- Rows are added or updated, never deleted; rows only on the server are listed as kept.
- `local` reads the URL and key from `supabase status` (the local stack's standard demo key), so it
  needs no secret file. `dev` and `prod` read `SUPABASE_DEV_URL` / `SUPABASE_DEV_SECRET_KEY` (or
  `_PROD_`) from `.env.server.local` only, without copying them into `process.env`; a missing key
  or a publishable key stops the script. Cloud targets ask for "yes".
- `@supabase/supabase-js` installed (listed in architecture for Step 2).
- Local run: 5 lessons published; a second run changes nothing. `dev` and `prod` were not run.
- `docs/sharing.md`: "Publish the catalog first" before builds and updates (D46), and how to set
  the two `.env.server.local` lines.

For David: after linking and `npx supabase db push`, add the two lines to `.env.server.local` and
run `npm run catalog:publish -- --target dev`.

## 2.5 The sync function ★★

Plan approved by David with D53 (the goal of a day first recorded late; `update-profile` writes
today's goal, added to Task 2.6), D54 (storing an unreadable time) and D55 (Deno from npm, tests
against the local database plus one HTTP test, every statement filtered by the user ID, one pool of
at most 3 connections per instance).

Choices:

- Layout: `_shared/deps.ts` pins every `npm:` package (zod 4.6.7, postgres 3.4.10, supabase-js
  2.120.0), so tests and deploys resolve the same versions without import maps. postgres 3.4.11 was
  under a day old and Deno's supply-chain age check refused it; 3.4.10 is used instead.
- `sync/`: `schema.ts` (Zod, unknown fields refused, real IANA zone, at most 50 results; times are
  any short string so D52 can judge them), `store.ts` (every SQL statement; each filters by the
  token's user ID except the catalog read), `run.ts` (the transaction), `handler.ts` (HTTP, auth,
  body limit, errors without SQL), `index.ts` (wiring).
- Auth: `supabase.auth.getClaims` with the publishable key; only role `authenticated` with a UUID
  `sub` passes. `config.jsonc` sets `verify_jwt: false` for `sync` because the function checks the
  token itself (works with the new asymmetric keys).
- The root `tsconfig`, Jest and ESLint skip `supabase/functions/` (Deno code); `deno check` covers it.
- Verdicts sent again are rebuilt from the stored row; `late` is re-derived from received − finished
  (D45). The response lists each `clientResultId` once, in the order sent.
- Tests: 16 paths + 3 concurrency steps + 2 HTTP steps (`npm run functions:test`, which starts and
  stops `supabase functions serve`). The first concurrency tests still passed with the lock removed,
  so a deterministic one was added: the test holds the user's lock and the sync must wait; it fails
  without `lockUser`.

For David: deploy and the real-session check are in docs/sharing.md ("The sync function").

Reviewer fixes (it confirmed every SQL statement is filtered by the token's user ID, catalog read
excepted, and that the ID can only come from the token):

- Blocker: times Postgres can't store (before 2000 or after 9999) and a lesson result without a
  lesson ID made the whole sync fail with a 500, blocking the phone for good. `readableTime` in
  `src/domain/serverChecks.ts` now treats such times as unreadable (D52: that result alone is
  rejected, `invalid_time`), and the hourly-limit window ignores them. A lesson without its lesson
  ID is a malformed request (400 `invalid_request`); the app always sends one.
- The enrollment now stores the highest unlocked lesson, as D16 says (`highestUnlockedId`), not
  "Continue" (`nextLessonId`); they differ only after a lesson is inserted (D41).
- D53 as written: a day before every recorded day uses the current goal.
- New tests: the three crash inputs, a result from yesterday counting on yesterday, both D53 cases,
  D49 (a stored date survives a time zone change).
- `deno.lock` is committed and frozen; `@std/assert` is pinned; `functions:test` runs `deno lint`
  too. Deno's `no-import-prefix` lint rule is off because `_shared/deps.ts` is where versions are
  pinned (D55). Anonymous tokens are refused explicitly; the body is read in chunks and cut at
  256 KB even without a Content-Length; the HTTP test passes just after midnight; Jest ignores only
  `supabase/functions/`.

## 2.6 Sign in with Apple and Google, consent, profile ★

Plan approved by David with: sign-up required, no "Not now" (O6 closed, D34 confirmed);
`delete-account` built now (D58), Task 2.8 adds its screen; Google with "Skip nonce check", Apple
with a full nonce (D56); `TERMS_VERSION = '2026-12-09'` (D57); and his addition: sign-out first
tries a sync and warns about unsaved results (D59).

Choices:

- Packages: `expo-apple-authentication`, `@react-native-google-signin/google-signin` (the free
  "original" API). Only the email scope is asked from Apple: no name is stored (R26), unlike
  Supabase's example.
- `app.config.ts` adds the Google plugin with its iOS URL scheme, made from
  `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (`src/config/googleScheme.ts`, imported with its `.ts`
  extension because Expo's config loader needs it). `app.json` gets `ios.usesAppleSignIn` and the
  Apple plugin; identifiers unchanged.
- App settings: Supabase URL and publishable key, the two Google client IDs, privacy and terms
  links. A missing or bad Supabase setting turns accounts off with a warning (D44), so the app
  still runs without them (and tests run without them).
- Server: `update-profile` (goal, language, consent; a goal change writes today's
  `daily_activity` row and replays the streak, D1/D53) and `delete-account` (admin API, body
  `{"confirm":"delete"}`). Both share `_shared/endpoint.ts`; `store.ts` and the test helpers moved to
  `_shared/`. `functions:test` now waits for `supabase functions serve` to say it is ready: a
  runtime left from the previous run could answer first and then disappear (502s).
- App: `src/api/backend.ts` (interface, Zod-checked replies), `supabaseBackend.ts`,
  `nativeSignIn.ts`; `src/features/account/accountFlow.ts` holds every path and is tested with a
  fake server; screens get their actions as props (S11 `SignUpScreen`, S13 `AccountScreen`).
- The phone sends a sync right after consent and at app start (one call of up to 50 results);
  Task 2.7 adds the real engine. On a new phone, sign-in restores the goal, language and active
  courses; finished lessons and the official streak show once 2.7 keeps the server snapshot.
- The D34 gate is read once when a lesson opens and again on Complete's Continue, so finishing the
  first lesson doesn't throw the user out of its Complete screen.
- Goal and language changes (Me or onboarding) are queued in the `account` store and sent one
  request at a time; app start re-checks the session and the terms version (D57).

For David: setup and checks in docs/sharing.md ("Sign-in with Apple and Google"); new development
builds are needed (two native packages).

Reviewer fixes (it confirmed: every SQL statement filtered by the token's user ID; delete-account
only deletes the caller; the Apple nonce is right; only the email scope; identifiers unchanged):

- Blocker: lessons finished after sign-in stayed `local` and were never sent (and D59 would always
  warn). Every sync now turns `local` into `pending` first when consent is given; the tests use
  results as the lesson player saves them.
- Blocker: starting the app offline with an expired token signed the phone out. `currentUser` now
  returns a Result: offline keeps everything; only a session that is gone signs out.
- The server refuses learning data without consent: `sync` and profile changes answer 403
  `consent_required` (consent itself, alone or with a goal, is accepted). Test users get consent by
  default; the tests about accounts without it say so.
- `update-profile` uses the domain's `goalMet`; a failed streak replay throws, so the transaction
  rolls back and the answer is 500, as from sync.
- D58 wording extended: an existing account keeps its goal and language, and the phone takes them.
- Accounts are off (with a warning) without both document links (R27) or when the "publishable" key
  is a secret one (`sb_secret_…` or a service-role JWT). Google on iPhone without the iOS client ID
  answers "not available" instead of crashing.
- Nits: a failed delete on Cancel is logged; sign-out clears the account before the settings; a
  failed Continue on the boxes says the choice wasn't saved.

Done when, item 3 ("signing in on the second phone restores the progress"): goal, language and
courses come back now; finished lessons and the official streak need Task 2.7's server snapshot.

## 2.7 The phone's sync engine ★★

Plan approved by David with: the simpler preview (D60); a third Complete text, "Saving…" (D61);
rejected results removed as D11 says, with a small note shown only on Me → Sync status (D61).

Choices:

- `expo-network` added (listed in the architecture for Step 2): new development builds needed.
- `src/data/sync.ts`: one sync at a time; a request during a sync starts exactly one more pass
  afterwards. Batches of 50, oldest first, until nothing pending is left (it stops if the server
  answers without judging a batch, so it can't loop). Network trouble, 5xx and 429 retry after
  1 s × 2ⁿ with jitter (half to all of it), capped at 5 min; a success starts over. 401 refreshes
  the session once (`Backend.refreshSession`); other 4xx and missing consent don't retry. A reply
  that arrives after sign-out is dropped.
- Triggers (`src/data/syncTriggers.ts`): a new `local` result, the app coming to the front, the
  network coming back (offline → online), sign-in (the account flow calls the engine), app start
  (upkeep) and pull-to-refresh on Home.
- New `server` store: the full snapshot (checked with Zod), the time of the last sync, and the
  sync status (not saved). Sign-out clears it.
- Preview rules in `src/domain/preview.ts`; `computeStreak` gained an optional starting state,
  tested to give the same result as one replay. Selectors use the preview when a snapshot exists,
  and the Step 1 rules otherwise (signed out).
- Finished lessons come from the snapshot plus the phone, so a second phone now gets them back
  (Task 2.6's "Done when" item 3), and pruning old results never loses an unlock.
- `src/api/testing.ts`: a fake sync function that remembers verdicts (D13) and replays the streak
  with the domain code, for the engine tests.

Reviewer fixes (no blockers; it confirmed the one-at-a-time logic, the single retry timer, the
refresh-once rule, late replies after sign-out, rejected results leaving minutes, streak and unlocks,
pruning, and that the preview carries on exactly from the server's replay point):

- A reply that never comes no longer blocks every later sync: the Supabase call gives up after
  30 s, and the engine itself treats 45 s without an answer as offline and retries (tested with a
  held fake reply).
- "The server corrects the streak" now shows a real correction: the preview counts an unsent
  lesson, then the server's `progress_only` verdict takes the day back.
- A token that expires between two batches is refreshed again; sign-in is rechecked before each
  call; every engine test name starts with a rule ID; a refused lesson turning back to "current" is
  tested on the path; D60 notes the protected-date (D50) limit.
- Me gets "Sync now": the same as pulling down on Home, reachable with a screen reader.
- Not changed: the D4 speed test (2,000 days under 5 ms) failed once while the whole suite ran in
  parallel. The new code is not slower (about 0.6 ms against 0.7 ms before, measured alone), and the
  test was left as it is.

Fix after 2.7 (David, Dec 9): the installed development build has no expo-network, so the app
crashed at start ("Cannot find native module 'ExpoNetwork'"). No new build now: the network
listener is off (D62), and all sync event sources are in `src/data/syncSources.ts`, where
expo-network plugs in with the next build. A failed request counts as offline and is retried on the
backoff timer, on foreground, after each lesson, on pull-to-refresh and Me → Sync now.

## 2.8 Delete account in the app ★

Plan approved by David with: Apple token revocation left for later as O13, but due before the
first real Apple sign-in by any iPhone tester, and listed under "Deferred iPhone items" above.

Choices:

- `deleteAccount` in `accountFlow.ts`: the server deletes first; only when it confirms does the
  phone sign out (also from Apple or Google) and clear every store (shared with sign-out). Offline
  or refused: nothing changes, and the screen says nothing was deleted.
- S13: a red Delete account button; the first sheet lists what is deleted (account and consent,
  finished lessons and minutes, streak and daily history, courses) and says it can't be undone; the
  second asks "for good?". Friends and challenges are not listed: they don't exist until Step 4.
- `delete_account.test.ts` now finds every public table that points at a user from the database's
  foreign keys, checks each is empty after deleting, checks every `user_id` column deletes with its
  user (so a new table can't be missed), and that signing up again with the same email starts from
  zero. `newUser` in the test helpers accepts an email.

Reviewer fixes (no blockers; it confirmed the phone wipes only after the server confirms, Cancel at
either question deletes nothing, focus starts on Cancel, all texts in both languages, nothing
logged):

- A lost reply can no longer leave the phone stuck as a deleted user: `delete-account` treats a user
  who is already gone as deleted (a retry gets 200, not 500), and the phone refreshes a refused
  token once; if the session is gone, it signs out and clears. The offline text no longer claims
  "nothing was deleted". Tests for both paths, and for deleting twice on the server.
- The server test now requires a row in every linked table before deleting (a new table fails until
  the test fills it) and also follows foreign keys to `profiles`; a note marks Step 4's reports
  exception (reporter set to null).
- The error after the sheet closes is announced to screen readers; list bullets are hidden from
  them; Delete account waits while sign-out is running.

## 2.9 Two-phone acceptance test ★

Plan approved by David. `docs/checklists/step-2-acceptance.md`: the ten checks of the step file,
each with steps, the expected result and a box per phone, plus read-only SQL for the dashboard
(results, streak and days, time zone changes, duplicates) and a "Problems" table.

Choices:

- Order: checks 1–7 and 9 on day one; 8 (time zone, the account must be a day old, D3) and 10
  (deletion) on day two, 10 last.
- Check 4 expects `rejected` + `future_clock` (D10 clock sanity), shown only on Me (D61). Check 6
  uses the developer panel's test lesson to reach ten accepted lessons within an hour. Check 7
  moves the clock back 3 days offline: `progress_only`, no stored flag (`late` isn't stored, D45).
- No "network is back" trigger in this build (D62): every check that goes online says to pull down
  on Home or tap Sync now.
- Correction to the 2.8 report: `delete-account` changed in its review fixes and must be redeployed;
  `docs/sharing.md` and the checklist's "Before you start" say so.

Reviewer fixes (it confirmed the flags, the 15 s, rate and 48 h rules, the D3 24-hour rule, the SQL
column names and every quoted text):

- Code fix: a phone whose session is gone (e.g. the account was deleted on the other phone) now
  also drops the official snapshot, so Home stops showing the deleted account's streak and lessons
  (`checkAccountAtStart`, with a test). Its own lessons stay, as before.
- A lesson plan for the five lessons (check 4 needs a never-done lesson to show it turning back to
  "current"; a refused repeat stays done), and one phone only for sign-up, the time zone check and
  deletion.
- Check 8: one phone, at least 24 hours after the last Q3 row; the switch back to automatic shows
  up a day later as a row with a protected date. Check 9 proves the kill landed during the sync
  (airplane mode before reopening; the row is on the server while the phone still waits). Check 6:
  the real button name, only accepted lessons count, and it runs last on day one.
- Settings paths for iPhone, Pixel and Samsung; Q1 adds `is_repeat` and sorts by arrival; Q5 for
  courses; check 10 expects streak 0 and checks the new consent date.

Open until David reports: the ten checks.

## Step 2 review

`docs/checklists/step-2-review.md`: the agent's checks plus the reviewer's final review. One
blocker and five "should fix" items; David chose option (a) for the blocker and asked for all five.

- Blocker → D63: a phone whose account is gone (deleted on the other phone, or a revoked session)
  clears itself as at sign-out, and so does Cancel on new terms. It replaces the earlier 2.9 fix,
  which kept the lessons: they were never sent again, so a new account refused the next ones as
  `locked`. Check 10 step 4 now expects the clear-out and a sign-in that joins the new account.
- Deleting with a session that is gone no longer counts as deleted (it could be a revoked session
  of an account that still exists): "Your sign-in has ended, so the account was not deleted…".
  This replaces the 2.8 choice above.
- Practice over 30 items (D8) is `progress_only` with the new flag `too_long`; D10 and
  architecture updated; `sync` must be redeployed. Two R33 tests.
- The D4 timing test takes the best of 20 batches spread over time (limit unchanged); the sign-up
  route tests get 20 s for their cold first render.
- Google sign-out is set up inside `nativeSignOut`, so it works after an app restart.

Left as nits: `sync` returning an error after writes (paths unreachable today) and no server check
of `terms_version`.

### Second review round

The reviewer found no blockers in the six fix commits; two "should fix" items and three nits were
done, one commit each:

- D63 changed by David: an ended account's unsent lessons stay, stored with its user ID (`owner`,
  `src/domain/ownership.ts`). The same user signing in again sends them; another user never sees or
  sends them and S11 asks "There are N unsaved lessons from another account on this phone. Delete
  them?"; lessons from before any sign-up still go to the first account (D18).
- Only the server's "no such session" answers end an account (`src/api/sessionErrors.ts`); a rate
  limit or an odd reply is retried. The sync engine retries such a refresh too.
- Cancel on new terms asks the sign-out question (D59) before it loses unsent lessons.
- Nits: a failing native sign-out never stops the clearing; "We couldn't confirm the deletion…";
  `too_long` in D11.

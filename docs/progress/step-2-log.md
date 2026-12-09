# Step 2 log

NEXT: Task 2.6 (2.1 still waits for David's development builds and the Android SHA-1)

## Tasks

- [ ] 2.1 Development builds
- [x] 2.2 Supabase: local setup, tables, security and tests ★
- [x] 2.3 Server rules in the domain ★
- [x] 2.4 Lesson catalog on the server
- [x] 2.5 The sync function ★★
- [ ] 2.6 Sign in with Apple and Google, consent, profile ★
- [ ] 2.7 The phone's sync engine ★★
- [ ] 2.8 Delete account in the app ★
- [ ] 2.9 Two-phone acceptance test ★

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

# Step 2 — Accounts and server

> **Built.** Where this differs, docs/decisions.md wins.

**In short:** sign in with Apple or Google after the first lesson, keep the official progress on a
Supabase server, check every result so nobody can cheat, and let people delete their account.

**Roadmap:** Phase 5, Accounts and server (Apr 5 – Jun 27 2027). **Runs in:** development builds made
with EAS on your phones (Expo Go can't do native sign-in).

## Goal

The phone keeps working offline, but the server decides the official daily totals and streak (R29).
Two phones with the same account show the same streak, and changing the phone's clock changes
nothing official.

## Done when

- Sign-in works on Android (Google) and iPhone (Apple and Google), with consent recorded.
- The two-phone acceptance test (Task 2.9) passes completely.
- Deleting an account removes every row of that user.
- `npm run verify`, `npm run db:test` and `npm run functions:test` pass.

## In this step

Rules: R10 (server time zone), R11–R13, R25–R27, R28 (in the app), R29–R33. Decisions: D1–D7,
D9–D13, D16, D18, D22–D24, D34, D35. Docs: architecture ("Server", "Sync API"), privacy.

## Not in this step

Usernames and avatars (Step 4) · review items and Practice (Step 3) · the web page for deletion
requests and the final legal texts (Step 5).

## Before you start (you)

1. **Apple Developer Program** ($99 a year): needed for Sign in with Apple and iPhone development
   builds.
2. **Google Cloud:** a project with an OAuth consent screen and OAuth client IDs: Web (used by
   Supabase), iOS, and Android (it needs the SHA-1 fingerprint that EAS shows after the first Android
   build; the agent tells you when).
3. **Supabase:** a free account and a project `bible-steps-dev` in the Frankfurt region. In
   Authentication → Providers, turn on Apple and Google with the IDs above.
4. **Docker Desktop** (with WSL 2) for the local Supabase used in development and tests.
5. Decide **O6** (is sign-up required after the first lesson?) and start **O7** (the legal check).
6. Keep `.env.local` for app values and create `.env.server.local` for the Supabase secret key; both
   are gitignored. You type the secrets in yourself; never paste them into a chat.

## How to run a task

```text
Do Task 2.N from steps/02-accounts-and-server.md. Read AGENTS.md first. Plan, then wait for my OK.
```

★★ = the hardest tasks in the project: use your strongest model and always run the reviewer.

## Tasks

### Task 2.1 — Development builds

**Docs:** architecture ("Environments") · **Decisions:** D35

What to build:

1. Add `expo-dev-client`. In `eas.json`, add a `development` profile (development client, internal
   distribution, content channel `development`) next to `preview`, and a `production` skeleton.
2. Guide David through the first builds: Android (`eas build -p android --profile development`) and
   iPhone (register it with `eas device:create`, then `eas build -p ios --profile development`).
3. From now on the app runs with `npx expo start --dev-client`. Update the commands in AGENTS.md.
4. Read the Android SHA-1 fingerprint from EAS credentials and tell David to add it to the Google
   Android OAuth client.

Done when:

- [ ] The development build runs on both phones and reloads when code changes.

### Task 2.2 — Supabase: local setup, tables, security and tests ★

**Docs:** architecture ("Tables"), privacy · **Rules:** R26, R29 · **Decisions:** D1, D24

What to build:

1. `npx supabase init`; the local stack runs with `npx supabase start` (Docker). Explain to David how to
   link the cloud dev project (`npx supabase login`, `npx supabase link`); the agent never runs these
   against a cloud project without his OK.
2. The first migration: `profiles`, `lessons_catalog`, `course_enrollment`, `lesson_results`,
   `daily_activity`, `streaks`, `time_zone_changes`, with the columns in `docs/architecture.md`, foreign
   keys to `auth.users` with `ON DELETE CASCADE`, check constraints (goal in 5/10/15/20, status values)
   and indexes for the queries `sync` makes.
3. A trigger creates the `profiles` row when an auth user is created (default goal 10; the time zone
   is set by the first sync).
4. RLS on every table: each user may `SELECT` only their own rows; signed-in users may read
   `lessons_catalog`; no insert, update or delete policy for clients anywhere (D24).
5. pgTAP tests in `supabase/tests/`: anonymous users read nothing; user A can't read user B's rows; no
   client can insert, update or delete in any table; the catalog is readable when signed in.
6. Scripts: `db:test` (`supabase test db`), `db:reset`, `db:types` (generate TypeScript types into
   `src/api/database.types.ts`).

Done when:

- [ ] `npm run db:reset` builds the database from nothing, and `npm run db:test` passes.

### Task 2.3 — Server rules in the domain ★

**Docs:** architecture ("Business rules") · **Rules:** R11–R13, R30–R33 · **Decisions:** D3–D7,
D9–D12, D23

All in `src/domain/`, tests first:

1. `streak.ts`: grace days (R11, R12, D5, D6) and protected dates (R13, D3) behind
   `{ graceDays: true }`. Tests: the first day ever; goal met today; yesterday missed with 0, 1 or 2
   grace days; three missed days with 2 grace days; earning at 7 and 14; the cap of 2; a protected
   date; records out of order; a duplicate date (typed error). Properties: `0 ≤ graceDays ≤ 2`;
   `current ≤ longest`; replaying 2,000 days takes under 5 ms.
2. `timeZone.ts`: `applyTimeZoneReport(saved, lastChangedAt, reported, now)` → keep or change, and the
   protected date (R32, D3).
3. `serverChecks.ts`: `judgeResult(input)` → `Verdict` per D9–D12: unlocked, duration, rate, clock
   sanity, the 48-hour window, repeats. One named test per path.
4. `dailyGoal.ts`: `dailyActivity(acceptedResults, goalHistory, protectedDates)` → day records with
   minutes, goal, goal met and protected. Each result counts on its stored `local_date`, never
   recomputed (D49).
5. `scripts/sync-domain.ts` (`npm run sync:domain`): copies `src/domain` into
   `supabase/functions/_shared/domain/` with a "GENERATED – do not edit" header; `check:domain` joins
   `npm run verify` and fails if the copies differ (D23).

Done when:

- [ ] Every path of `judgeResult` and every streak case above has a test named after its rule.
- [ ] `npm run verify` includes and passes `check:domain`.

### Task 2.4 — Lesson catalog on the server

**Docs:** architecture ("Content pipeline") · **Decisions:** D7, D27

What to build:

1. `scripts/publish-catalog.ts` (`npm run catalog:publish -- --target local|dev|prod`): reads the
   lesson files and upserts `lessons_catalog` (lesson ID, course, level, position, est_minutes,
   exercise_count, version, status). `prod` publishes approved lessons only.
2. It reads the Supabase URL and secret key from `.env.server.local`, never from `EXPO_PUBLIC_*`, and
   refuses to run if the key is missing. It prints what it will change and asks for confirmation for
   `dev` and `prod`.
3. In `docs/sharing.md`, add "publish the catalog first" to the build and update steps: a build
   or update that ships new lessons goes out only after `catalog:publish` for that target, or the
   server rejects those results as `unknown_lesson` (D46).

Done when:

- [ ] The local database lists the five lessons; David runs it for `dev` himself.

### Task 2.5 — The sync function ★★

**Docs:** architecture ("Edge Functions", "Sync API") · **Rules:** R10–R13, R29–R33 · **Decisions:**
D1–D4, D7, D9–D13, D16

What to build:

1. `supabase/functions/sync/` with the request and response in "Sync API". Shared helpers in
   `supabase/functions/_shared/` (auth, http errors, database).
2. Per call: verify the JWT → validate with Zod → open one transaction with a per-user advisory lock
   → apply the time zone report (D3) → for each result, oldest first: idempotency (D13), `judgeResult`
   with the catalog, the unlock state and the recent count, insert into `lesson_results`, update
   enrollment and unlocks (D16) → rebuild `daily_activity` for the touched dates → replay the streak
   and write `streaks` → commit → return the verdicts and the state.
3. An empty `results` list returns the state (the app-open call).
4. Limits: at most 50 results per call; reject bodies over 256 KB.
5. `functions:test`: Deno tests with an injected clock for each path (accepted, too fast, rate limit,
   locked, future clock, older than 48 hours, repeat lesson, the same result twice, an invalid token,
   too many results, a time zone change twice in a day), and an integration test against local
   Supabase with two syncs for the same user at the same time.
6. Give David the deploy command for the dev project; he runs it.

Done when:

- [ ] All function tests pass locally, including the concurrency test.
- [ ] Calling the dev function with a real session returns a correct state.

### Task 2.6 — Sign in with Apple and Google, consent, profile ★

**Docs:** screens (S01, S11), privacy ("Consent") · **Rules:** R25–R27 · **Decisions:** D18, D22, D34

What to build:

1. `src/api/supabase.ts`: the Supabase client with its session stored through the kv-store adapter.
   Sign-in uses `expo-apple-authentication` (iPhone) and `@react-native-google-signin/google-signin`
   (both platforms), then `signInWithIdToken`. Follow Supabase's current guides for native Apple and
   Google sign-in in React Native, including the nonce settings.
2. S11 after the first lesson's Complete screen when signed out (R25, D34): why sign up, the three
   required checkboxes (learning data with the privacy link, terms with the terms link, age 16+),
   Apple and Google buttons on iPhone, Google on Android, enabled only when all three are checked.
3. Starting the second lesson while signed out opens S11. (If David chose "Not now" in O6, add that
   button and its rules instead.)
4. S01 gets "I already have an account" → S11 in sign-in mode; after sign-in, the first sync restores
   the user's progress. If the profile has no consent yet (the person had no account after all), show
   the three checkboxes before anything is synced; Cancel signs out and deletes the empty account.
5. `supabase/functions/update-profile/`: daily goal (D1), language, consent and terms with timestamps,
   age confirmation. Tests. When the goal changes, also write it into today's `daily_activity` row
   (create it with 0 minutes if needed), so late results find the right goal (D53).
6. After sign-up, local results become `pending` (a store migration) and sync under the new account
   (D18).
7. Sign out (Me → Account, S13): confirm, sign out, clear this phone's data, back to S01.
8. Privacy policy and terms links read `EXPO_PUBLIC_PRIVACY_URL` and `EXPO_PUBLIC_TERMS_URL`
   (placeholders until Step 5).

Done when:

- [ ] Sign-in works with Google on Android and with Apple and Google on iPhone.
- [ ] The profile row shows the consent fields; the first lesson appears on the server.
- [ ] Signing in on the second phone restores the progress.

### Task 2.7 — The phone's sync engine ★★

**Docs:** architecture ("The phone's sync engine") · **Rules:** R29, R31 · **Decisions:** D11–D13

What to build:

1. `src/data/sync.ts`: one sync at a time; triggers (session finished, app to foreground, network back
   with expo-network, sign-in, pull-to-refresh on Home); batches of 50, oldest first; backoff with
   jitter from 1 s to 5 min; on 401 refresh the session once.
2. Apply the response: save each verdict on its result; save the official snapshot in
   `src/state/server.ts`; remove `rejected` results and recompute unlocks.
3. Home and Complete show the official values plus the pending results as a preview, computed with
   the domain functions. When the server corrects the preview, the numbers just update; no alarms.
4. Complete shows "Saved" or "Will save when you're online". Me shows the pending count and the last
   sync time.
5. Keep 60 days of synced results on the phone; prune older ones.
6. Tests with a fake API: offline then online; retry after errors; the same result sent twice; the
   server corrects the streak; a rejected result rolls back an unlock; two quick finishes with one sync
   in flight.

Done when:

- [ ] A lesson done in airplane mode is accepted after going online.
- [ ] Both phones show the same official streak.

### Task 2.8 — Delete account in the app ★

**Docs:** privacy ("Deleting an account") · **Rules:** R28

What to build:

1. Me → Account → Delete account (S13): the list of what will be deleted, two confirmations.
2. `supabase/functions/delete-account/`: deletes the auth user with the admin API; every row cascades.
   Tests prove that no row with the user's ID remains in any table.
3. The phone wipes its data and returns to S01.

Done when:

- [ ] After deleting, signing in again with the same Apple or Google account starts from zero.

### Task 2.9 — Two-phone acceptance test ★

What to build: `docs/checklists/step-2-acceptance.md` with numbered checks and expected results.
David runs them on his Android phone and iPhone against the dev project; the agent fixes what fails.

1. Fresh install → lesson 1 → sign up → the lesson is on the server, accepted.
2. Same account on the second phone → same streak and progress.
3. Airplane mode → two lessons → online → both accepted, today's total updated.
4. Phone clock moved one day ahead → a lesson → the official streak doesn't change; the preview
   corrects itself after the sync.
5. A lesson finished faster than 15 seconds per exercise → progress only, flagged.
6. An 11th lesson within one hour (repeat lessons) → progress only, flagged.
7. Results kept offline for more than 48 hours → progress counts, no streak days.
8. Time zone changed twice in one day → the second change is ignored.
9. The app killed during a sync → no duplicates after restarting.
10. Account deleted → signing up again with the same account starts at zero.

Done when:

- [ ] All ten checks pass. Then Step 2 is done.

## Gate before Step 3

- All ten acceptance checks pass on both phones.
- The legal check (O7) has started, and testers sign up only with the consent text the lawyer has
  seen.
- The reviewer found no blockers in a final review of the whole step.

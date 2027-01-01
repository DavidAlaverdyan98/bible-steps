# Architecture

An offline-first phone app (whether it stays offline-first is open question O15 in
`docs/decisions.md`). In Step 1 everything lives on the phone. From Step 2, Supabase owns
accounts, friends, challenges and the **official** daily totals, streaks and challenge points (R29),
so changing the phone's clock or data can't fake progress. The business rules are written once, in
`src/domain/`, and run on both sides.

## Overview

```mermaid
flowchart LR
  subgraph PHONE["Phone: Expo app"]
    UI["Screens<br/>src/app, src/features"]
    DOM["Business rules<br/>src/domain"]
    ST["Stores and results list<br/>Zustand + kv-store"]
    LP["Lessons: level 1 bundled,<br/>packs downloaded (Step 3)"]
  end
  subgraph SB["Supabase (from Step 2)"]
    AUTH["Auth<br/>Apple, Google"]
    EF["Edge Functions<br/>same src/domain code"]
    DB[("Postgres + RLS")]
    STO["Storage<br/>lesson packs"]
  end
  UI --> DOM
  UI --> ST
  UI --> LP
  ST -- "results" --> EF
  EF -- "verdicts + official state" --> ST
  EF --> DB
  UI -.-> AUTH
  LP -. "download" .-> STO
  UI -. "Read the passage" .-> BIB["bible.com reader"]
  EF -. "push (Step 4)" .-> PUSH["Expo push service"]
  UI -. "after consent (Step 5)" .-> PH["PostHog"]
  UI -. "crashes (Step 5)" .-> SEN["Sentry"]
```

## Stack

| Part | Choice | From |
|---|---|---|
| App | Expo (latest SDK, 58 at the time of writing), React Native, TypeScript `strict` | Step 1 |
| Navigation | Expo Router, typed routes, routes in `src/app/` | Step 1 |
| State and storage | Zustand + `persist`, stored in `expo-sqlite/kv-store` (D31) | Step 1 |
| Validation | Zod (lesson files, env, API payloads) | Step 1 |
| Languages | i18next, react-i18next, expo-localization (`hy`, `en`; `ru` later) | Step 1 |
| Font | `@expo-google-fonts/noto-sans-armenian` + expo-font (D28) | Step 1 |
| UI | react-native-svg, react-native-reanimated, expo-haptics, `@expo/vector-icons`, react-native-safe-area-context | Step 1 |
| Game feel | Reanimated for motion and confetti; every reaction through `src/lib/moments.ts` (D37) | Step 1 |
| Hero | the App lamp, drawn with react-native-svg and moved with Reanimated (D36); no Rive | Step 1, Step 3 |
| Sound effects | expo-audio (with its native peer expo-asset; no microphone, no background playback) | Step 3 |
| Reader link | expo-web-browser (D25) | Step 1 |
| IDs | expo-crypto `randomUUID()` | Step 1 |
| Tests | jest-expo, `@testing-library/react-native`, fast-check | Step 1 |
| Tooling | ESLint (`expo lint`), Prettier, tsx, cross-env | Step 1 |
| Sharing builds and fixes | EAS Build, EAS Update (expo-updates); runtime version = `version` in `app.json`, bumped on every native change (D90) | Task 1.9 |
| Development builds | expo-dev-client (D35) | Step 2 |
| Server | Supabase: Postgres with RLS, Auth, Edge Functions (Deno), Storage | Step 2 |
| Client | `@supabase/supabase-js` | Step 2 |
| Sign-in | expo-apple-authentication, `@react-native-google-signin/google-signin`; email codes through Supabase Auth (PKCE; D105) | Step 2; D105 |
| Network status | expo-network | Step 2 |
| Database tests | pgTAP via `supabase test db` | Step 2 |
| Function database access | `npm:postgres` with a direct connection, for transactions | Step 2 |
| Store purchases (server) | `npm:@apple/app-store-server-library@4.0.0`, pinned exactly (Apple's own signed-data checks and App Store Server API); Google Play through its REST API with WebCrypto, no library (D92) | 4f |
| Store purchases (app) | expo-iap (native: installed in Step 4f with a version bump, D90, D92) | 4f |
| Files | not used: lesson packs live in the SQLite key-value store (D65) | Step 3 |
| Notifications | expo-notifications (local reminders, inexact, D66; push in Step 4) | Step 3 |
| Push delivery | Expo push service; on Android through Firebase Cloud Messaging (FCM V1, D79), on iPhone through APNs (once there is an Apple account) | Step 4 |
| Sharing | expo-sharing and react-native-view-shot (the S16 certificate, D67; in the Task 3.6 development build), react-native-qrcode-svg (invites) | Steps 3–4 |
| Analytics | posthog-react-native, EU hosting, after consent (R41) | Step 5 |
| Crash reports | `@sentry/react-native`, no personal data | Step 5 |

Anything not in this table needs David's OK first (AGENTS.md). `package.json` also still holds
packages from the create-expo template that no code imports (`@expo/ui`, expo-glass-effect,
expo-symbols, expo-image, expo-device, expo-linking, expo-system-ui,
react-native-gesture-handler); removing one is a native change (D90), see the backlog.

## Folder layout

```text
src/
  app/                      routes (Expo Router); thin screens
    _layout.tsx             fonts, theme, i18n, redirect to onboarding, sheet host (D88)
    +native-intent.tsx      invite links into the app (D77); old course-page links open Home (D106)
    (tabs)/_layout.tsx      Home, Courses, Friends, Me (the road-style tab bar, RoadTabBar)
    (tabs)/index.tsx        Home with the lamp-lit road (S04, S05)
    (tabs)/courses.tsx      Courses (S14)
    (tabs)/friends.tsx      Friends (S19)
    (tabs)/me.tsx           Me (S10, D87)
    settings/               index.tsx (Settings, D87), blocked.tsx (blocked users)
    onboarding/             index.tsx (language; then the start page, sign-up?mode=start, D106)
    lesson/[lessonId].tsx   lesson player (with S09 and S16 inside)
    practice.tsx            Practice (S15)
    sign-up.tsx, account.tsx  start page and sign-up with consent (S11, D106), account (S13)
    profile/edit.tsx        username and avatar (S18)
    friends/                add.tsx (S20), [userId].tsx (S21)
    invite/[code].tsx       invite landing (S22)
    challenge/              [id].tsx (S23), new.tsx (S24)
    dev/components.tsx      component gallery (development only)
  domain/                   pure business rules, fully tested
  content/                  schema.ts, rules.ts, loader.ts, generated/bundled.ts, packs.ts (Step 3)
  state/                    Zustand stores and selector hooks
  data/                     storage adapter; sync engine (Step 2)
  api/                      Supabase client, typed function calls, database types (Step 2)
  features/                 onboarding, home, lesson, exercises, me, account, courses, practice,
                            reminders, milestones, hero, profile, friends, challenges, push, dev
  ui/                       tokens, theme, components (HeroSheet, D88; RoadTabBar; SceneCard …);
                            hero/ (the App lamp, D36)
  i18n/                     setup, locales/en.json, locales/hy.json
  lib/                      clock, ids, log, moments (haptics, sounds, hero reactions), sounds,
                            notifications, shareImage, speed (3); analytics, crash (5)
  config/                   env.ts (validated EXPO_PUBLIC_* variables), reader.ts (D25),
                            support.ts (D80), inviteDomain.ts (D77)
assets/                     images (icon, splash, notification icon), sounds/ (D73); fonts come
                            from @expo-google-fonts; the hero is drawn in code (no animation files)
content/                    lessons in courses/<course>/<lang>/ (docs/content-format.md), glossary-hy.md
scripts/                    validate-content, bundle-content, check-strings, strings-report,
                            check-release-bundle; sync-domain, publish-catalog, functions-test (2);
                            build-packs, upload-packs (3); start-local, username-words (4)
supabase/                   migrations/, functions/, tests/ (Step 2)
docs/, steps/               the plan
```

## Data on the phone (D31)

A finished lesson or Practice session becomes one `SessionResult`. Results are only ever added;
everything else on Home is computed from them.

```ts
type Lang = 'hy' | 'en';
type LocalDate = string & { readonly __brand: 'LocalDate' }; // YYYY-MM-DD
type SyncState = 'local' | 'pending' | 'accepted' | 'progress_only' | 'rejected';

type SessionResult = {
  clientResultId: string;      // UUID v4, made when the session finishes (D13)
  kind: 'lesson' | 'practice'; // 'practice' from Step 3
  courseId: string;
  lessonId: string | null;     // null for Practice
  lang: Lang;
  startedAt: string;           // ISO 8601 instant, UTC
  finishedAt: string;
  timeZone: string;            // the phone's IANA zone when it finished
  localDate: LocalDate;        // finishedAt in that zone; the server recomputes it (D12)
  estMinutes: number;          // preview only; the server uses its catalog (D7)
  exerciseCount: number;       // distinct exercises (D10)
  mistakes: number;            // all wrong answers (D26)
  wrongExerciseIds: string[];  // unique; wrong at least once
  isRepeat: boolean;           // lesson already finished before (D9)
  practiceAnswers?: { exerciseId: string; correct: boolean }[]; // Step 3
  sync: SyncState;             // always 'local' in Step 1
  flags?: string[];            // from the server, Step 2
};
```

| Store | Saved | Holds |
|---|---|---|
| `settings` | yes | uiLanguage, dailyGoal, goalHistory `[{ from: LocalDate, minutes }]`, onboardingDone, activeCourses `[{ courseId, addedAt, active }]`; reminders (3); analyticsConsent, crashReports, installId (5) |
| `progress` | yes | `results: SessionResult[]`; from Step 2 also `rejected`: short notes of refused results (D61) |
| `session` | no | the lesson in progress (leaving discards it) |
| packs | yes, Step 3 | not a Zustand store: each downloaded pack under its own key, the installed list and the last manifest (D65); `usePacks` (not saved) tells screens when they change |
| `server` | yes, Step 2 | the last official snapshot from `sync` and when it arrived; from Step 3 the official review queue and its cursor (D64); the sync status (not saved) |
| auth | yes, Step 2 | the Supabase session, stored through the same kv-store adapter |
| `account` | yes, Step 2 | userId, email, what consent is still needed (D57, D58), a goal or language change waiting to be sent |

Each saved store has a `version` and a `migrate` function, tested with an old snapshot. Selector
hooks compute today's minutes, goal met, the streak, lesson states and the next lesson with
`src/domain` functions. From Step 2 the preview is the official snapshot plus the results still
pending; the phone keeps 60 days of synced results and prunes older ones (the server has them).

## Business rules (`src/domain/`)

| Module | Main functions | Rules | Step |
|---|---|---|---|
| `config.ts` | every tunable number (goals, repeats, R30/R31 thresholds, protected-date window, intervals) | R33 | 1 |
| `time.ts` | `LocalDate`, `localDateFor(instant, timeZone)`, `addDays`, `diffDays`, `compareLocalDate` | D2 | 1 |
| `grading.ts` | `grade(exercise, response)` for all five types | R15 | 1 |
| `shuffle.ts` | `displayOrder(exercise, random)` | D33 | 1 |
| `lessonSession.ts` | `start`, `answer`, `next`, `progress`, `finish`; `finishPractice` (Step 3) | R8, R15, R16, R19, D26 | 1, 3 |
| `dailyGoal.ts` | `dailyTotals`, `goalFor`, `goalMet`; `dayRecords` (the phone's streak days); `dailyActivity` (server days, with `sessions`); `splitGoal`, `suggestCourse` | R7–R10, D14, D49, D71 | 1, 2, 3 |
| `streak.ts` | `computeStreak(days, today, { start? })` → `Result`; a day counts with one finished lesson or Practice; protected dates | R10, R11, R13, D3, D4, D50, D71 | 1, 2 |
| `unlock.ts` | `lessonStates`, `nextLessonId` | R4, D16 | 1 |
| `timeZone.ts` | `applyTimeZoneReport(saved, lastChangedAt, reported, now)` | R13, R32, D3 | 2 |
| `serverChecks.ts` | `judgeResult(result, context)` → accepted, progress_only or rejected, with flags; `judgeBatch` (oldest first); `flagsForReview` | R30–R33, D9–D12, D45–D48, D51, D52 | 2 |
| `review.ts` | `afterLessonAnswer`, `afterPracticeAnswer`, `applyResult`, `dueItems`, `practiceSize`, `practiceMinutes`, `practiceCourse`, `removedExercises`; `mergeReview`, `previewReview` (phone) | R16–R20, D8, D15, D17, D64 | 3 |
| `reminders.ts` | `reminderSchedule(now, settings, studiedToday)` → next 7 reminders | R21, D71 | 3 |
| `username.ts` | `checkUsername(name, lists)` | R37, D19 | 4 |
| `challenge.ts` | `pointsFor(result, challenge, member)`, `memberPoints`, `challengeWindow`, `challengeProgress`, `timeLeft`, `isRecounting`, limits (`canHoldAnother`, `hasRoomFor`, `isChallengeTarget`), `orderMembers` | R38, R39, D21, D38, D78 | 4 |
| `preview.ts` | the phone's preview on top of the server's snapshot | R29, D60 | 2 |
| `ownership.ts` | whose unsent results are whose on a shared phone | D18, D63 | 2 |
| `consent.ts` | the consent fields at sign-up | R27, D22, D57, D58 | 2 |
| `enrollment.ts` | the courses a user takes; a removed course stays inactive | R2, R3, R5, R6 | 3 |
| `completion.ts` | level and course complete | R4, D67 | 3 |
| `usernameSuggestion.ts`, `avatars.ts` | a username suggested from the email; the preset avatars | R26, R37, D74, D83 | 4 |
| `friends.ts`, `inviteLink.ts` | friendship pairs, invites, rate-limit windows; invite link format | R34–R36, D20, D75–D77 | 4 |
| `push.ts` | who gets which challenge notice, and its words | R40, D79 | 4 |
| `totals.ts` | all-time totals on Me (`lifetimeTotals`, `previewTotals`) | R10, R29, D86 | 4 |
| `week.ts` | the Monday-first week on Me | D87 | 4 |

Key shapes:

```ts
type DayRecord = { date: LocalDate; studied: boolean; protected?: boolean };  // studied: 1+ session (D71)
type StreakState = { current: number; longest: number; lastStreakDate: LocalDate | null };
function computeStreak(days: DayRecord[], today: LocalDate, opts?: { start?: StreakStart }):
  Result<StreakState, { kind: 'duplicate_date'; date: LocalDate }>;

type Verdict = {
  status: 'accepted' | 'progress_only' | 'rejected';
  flags: ('future_clock' | 'invalid_time' | 'locked' | 'unknown_lesson' | 'too_fast' | 'too_long' | 'rate_limit' | 'late' | 'before_account')[];  // D45, D46, D52, D104
  localDate: LocalDate; minutes: number; isRepeat: boolean; countsForChallenge: boolean;
};

// D49: days come from each result's stored local date, never recomputed in today's time zone.
function dailyActivity(accepted: { localDate: LocalDate; minutes: number }[], goalHistory: GoalChange[],
  protectedDates: Iterable<LocalDate>): (DayRecord & { minutes: number; goalMinutes: number; protected: boolean })[];
```

### One lesson, step by step

```mermaid
stateDiagram-v2
  [*] --> Intro
  Intro --> Answering: Start
  Answering --> Feedback: Check
  Feedback --> Answering: Continue, more in the queue
  Feedback --> Complete: Continue, queue empty
  Answering --> [*]: Leave, nothing saved
  Complete --> [*]: one result saved
```

On a wrong answer the feedback shows the right answer and the explanation, and the exercise goes to
the end of the queue unless it has already been repeated twice (D26). The progress bar's total grows
with each repeat.

## Content pipeline

```mermaid
flowchart TB
  W["Lesson files in content/"] --> V["validate:content"]
  V --> B1["bundle:content<br/>ordinary level 1 and Heroes introductions (R22, D108)"]
  V --> PC["catalog:publish (Step 2)<br/>lessons_catalog on the server"]
  V --> BP["build-packs (Step 3)<br/>separate files and manifests with sha256"]
  BP --> STO["Free packs in public bucket 'content'"]
  BP --> PRIVATE["Paid stories in private bucket 'heroes-premium'"]
  STO --> APP["The app checks the manifest when online<br/>and keeps the old pack if a download fails (R24)"]
```

Production builds include only approved lessons; development and preview builds also show drafts
with a "Draft" badge (R23, D27). The bundled index is generated because Metro, the bundler, only
includes files named in static imports.

**Packs (Step 3, D65).** `npm run packs:build -- --target local|dev|prod` writes one JSON file per
course, language and level (2+) to `dist/packs/<target>/`, plus `packs/manifest.json` with each
file's sha256, version, size and level title (`prod`: approved lessons only). `npm run packs:upload
-- --target …` builds and checks both sets and requires the private bucket before publishing
the catalog. It sends only free packs to `content`. The `private/` files, including paid lessons of
level 1, and their own manifest go to `heroes-premium`. Both manifests follow all pack files,
public last. See [H2](plans/bible-heroes-subscription.md) before migrating old public packs. The app reads
`<EXPO_PUBLIC_SUPABASE_URL>/storage/v1/object/public/content/packs/manifest.json` at start and when
it comes to the front, downloads new or changed packs, checks each hash and contents, and keeps
each pack under its own key in the SQLite key-value store; a failure keeps the old pack (R24).
Code: `scripts/packs.ts`, `scripts/build-packs.ts`, `scripts/upload-packs.ts`,
`src/content/packFormat.ts`, `src/content/packs.ts`, `src/data/packSync.ts`.

## Server (from Step 2)

### Tables

Every table has RLS on. Clients may only `SELECT` their own rows (friends' data only through the
`get_friends()` function). No client write policies anywhere (D24). Every user-owned row references
`auth.users` with `ON DELETE CASCADE`, so deleting the auth user deletes everything (R28).

| Table | Key columns | Step |
|---|---|---|
| `profiles` | `user_id` PK, `time_zone`, `time_zone_changed_at`, `daily_goal_minutes`, `ui_language`, `consent_learning_data_at`, `terms_version`, `terms_accepted_at`, `age_confirmed_at`, `created_at`; Step 4 adds `username` (citext, unique), `avatar_id`, `challenge_push_muted`, `username_reset_at` (set by a rename, D80) | 2, 4 |
| `lessons_catalog` | `lesson_id` PK, `course_id`, `level`, `position`, `est_minutes`, `exercise_count`, `version`, `status`; Step 3 adds `exercise_ids text[]` (D17, D64) (written only by `catalog:publish`; readable when signed in) | 2, 3 |
| `course_enrollment` | PK (`user_id`, `course_id`), `added_at`, `active`, `current_lesson_id` | 2 |
| `lesson_results` | `id`, `user_id`, `client_result_id`, `kind`, `lesson_id`, `course_id`, `started_at`, `finished_at`, `received_at`, `local_date`, `minutes`, `exercise_count`, `mistakes`, `is_repeat`, `status`, `flags text[]`; UNIQUE (`user_id`, `client_result_id`) | 2 |
| `daily_activity` | PK (`user_id`, `local_date`), `minutes`, `sessions` (accepted sessions; 1+ is a streak day, D71), `goal_minutes`, `goal_met` (the goal only), `protected` | 2 |
| `streaks` | `user_id` PK, `current`, `longest`, `grace_days` (always 0 since D71; to drop), `last_goal_date` (the last streak day since D71; to rename), `computed_at` (a cache of the replay, D4) | 2 |
| `time_zone_changes` | `user_id`, `changed_at`, `from_tz`, `to_tz` | 2 |
| `review_items` | PK (`user_id`, `exercise_id`), `course_id`, `lesson_id`, `level` 1–5, `due_date`, `last_reviewed_at`, `rev` (the user's change number), `deleted` (D17, D64) | 3 |
| `friendships` | PK (`user_a`, `user_b`) with `user_a < user_b`, `status`, `requested_by`, `created_at`, `responded_at` | 4 |
| `invites` | `id` PK, `token_hash` UNIQUE (SHA-256 hex, D75), `user_id`, `created_at`, `expires_at`, `uses`, `max_uses`, `revoked_at` | 4 |
| `blocks_reports` | `id`, `reporter_id` (`ON DELETE SET NULL`, so reports outlive the reporter's account), `target_id`, `kind` (block or report), `reason`, `note`, `created_at`, `handled_at`; blocks are deleted with either account | 4 |
| `challenges` | `id`, `created_by`, `target_points`, `starts_at`, `ends_at` (exactly 7 × 24 h later, D78), `status` (`active` until the group reaches the target, then `completed` once); deleted when no joined member is left | 4 |
| `challenge_members` | PK (`challenge_id`, `user_id`), `status` (invited, joined, left), `joined_at`, `invited_at`, `points` (recounted by `sync`, D78) | 4 |
| `push_tokens` | PK (`user_id`, `token`), `platform`, `updated_at` | 4 |
| `push_tickets` | `ticket_id` PK, `user_id`, `token`, `created_at`; server-only, kept until the receipt is checked (24 h at most, D79) | 4 |
| `admin.username_words` | PK (`kind`, `word`): the username word lists, written only by generated migrations. The `admin` schema (also the report views and admin functions) is for the SQL editor only and never exposed to the API (D80) | 4 |

### Edge Functions

All in Deno and TypeScript. Each one (except the two store-notice functions, which check the store's own signature instead) verifies the user's JWT and takes the user ID only from the
verified token, validates its input with Zod (unknown fields rejected), and answers errors as
`{ error: { code, message } }` with the right HTTP status, never with SQL or stack traces. Pure logic
comes from `_shared/domain` (generated from `src/domain`, D23); handlers take `now()` and the database
as parameters so they can be tested.

| Function | What it does | Step |
|---|---|---|
| `sync` | receives results and the phone's time zone, returns verdicts and the official state | 2 (review 3, challenges 4) |
| `update-profile` | daily goal, language, consent; username, avatar, mute (Step 4) | 2 |
| `delete-account` | deletes all the user's data and the auth user | 2 |
| `enrollment` | add a course, or remove it from my courses (the progress stays, R5) | 3 |
| `friends` | invites, exact username search, requests, remove, block, report | 4 |
| `challenges` | list, create, invite, join, leave (D78); `friends` block and remove cancel pending invitations | 4 |
| `verify-support` | the app sends a store purchase (Google token or Apple transaction ID); the server asks that store, saves it, acknowledges or consumes it on Google, gives at most one lamp per paid period, and says if the person already supports through the other store (D92) | 4f |
| `support-google-notify`, `support-apple-notify` | store notices, without a user JWT: each proves it comes from the store (Google: Pub/Sub OIDC token; Apple: signed payload chained to Apple Root CA G3), then the server asks the store for the current state (D92) | 4f |

### Sync API

```ts
// POST /functions/v1/sync   (Authorization: Bearer <user JWT>)
type SyncRequest = {
  timeZone: string;                 // phone's IANA zone (D3)
  appVersion: string;
  results: SessionResultPayload[];  // at most 50, oldest first; SessionResult without `sync`, `flags`, `owner`, `held`
  reviewCursor?: number;            // Step 3 (D64): the last review change the phone has; none = whole queue
};
type SyncResponse = {
  verdicts: { clientResultId: string; status: 'accepted' | 'progress_only' | 'rejected';
              flags: string[]; localDate: string; minutes: number }[];
  unreadable: string[];             // D101: results the server couldn't read: not judged, not stored; the phone holds them
  deferred: string[];               // D101: later lessons of an unreadable one's course: not judged yet, sent again
  review: {                         // Step 3 (D64)
    cursor: number;                 // the phone sends it back next time
    full: boolean;                  // true: `items` is the whole queue; false: only the changes
    items: { exerciseId: string; courseId: string; lessonId: string; level: number; dueDate: string }[];
    deleted: string[];              // exercise IDs removed from the queue (D17)
  };
  state: {
    serverTime: string; timeZone: string; today: string; dailyGoal: number;
    todayMinutes: number; goalMetToday: boolean;
    streak: { current: number; longest: number; graceDays: 0 };  // graceDays: always 0, for older phones (D71)
    days: { date: string; minutes: number; sessions: number; goalMinutes: number; goalMet: boolean; protected: boolean }[]; // last 35
    courses: { courseId: string; active: boolean; addedAt: string; currentLessonId: string; completedLessonIds: string[] }[];
    totals: { lessons: number; minutes: number; bestStreak: number; firstDay: string | null }; // D86: all time, from every day row
    reviewDueToday: number;           // Step 3: due today in active courses (R20)
    challenges?: ChallengeSummary[];  // Step 4 (D78): kept in memory on the phone, never saved; left out if the server fails to read them (the results still sync)
  };
};
```

An empty `results` list is also the "give me my state" call when the app opens.

D101: each result is read on its own, so one the server can't read never blocks the others. The
request itself (time zone, app version, cursor, no unknown fields) is still checked as a whole.
Per result, strict fields (a bad value makes that result unreadable): `clientResultId`, `kind`,
`courseId`, `lessonId` (required for a lesson), `startedAt`, `finishedAt` (an unreadable time is
still judged and rejected, D52), `exerciseCount`, `wrongExerciseIds`, `practiceAnswers` (one answer
per item, each once), and no unknown fields. Lenient fields (a new or bad value becomes a safe one,
because the server never judges by them): `lang` → `en`, `timeZone` and `localDate` → empty (the
server uses its own), `estMinutes` → 0 (the catalog's count is used), `mistakes` → 0, `isRepeat` →
false (the server decides, D9). Size limits stay. A server older than D101 answers 400
`invalid_request` for the whole upload instead; the phone then splits it (see D101).

The challenge summary (D78), also the reply of the `challenges` function. Other members appear by
username, avatar and contribution only; `userId` is there only for Block and Report on S23:

```ts
type ChallengeSummary = {
  id: string; target: number; startsAt: string; endsAt: string;
  status: 'active' | 'completed';      // "ended" is derived from endsAt on the phone
  myStatus: 'joined' | 'invited'; myJoinedAt: string | null; createdByMe: boolean;
  creator: { username: string | null; avatarId: string | null } | null;
  total: number;                       // everyone who joined or left, hidden members included
  members: { userId: string; username: string | null; avatarId: string | null; points: number;
             status: 'joined' | 'invited'; isMe: boolean }[];  // join order; invited: creator only
};
```

```mermaid
sequenceDiagram
  participant P as Phone
  participant F as sync function
  participant D as Postgres
  P->>P: lesson finished, result saved as pending
  P->>F: POST sync (time zone, results)
  F->>F: verify JWT, validate input
  F->>D: BEGIN, lock this user
  F->>D: read profile, catalog, enrollment, recent results
  loop each result, oldest first
    F->>F: seen before? return its first verdict (D13)
    F->>F: judgeResult (D10 to D12)
    F->>D: insert lesson_results, update enrollment
  end
  F->>D: update review_items (Step 3, D64)
  F->>F: rebuild touched days, replay the streak (D4)
  F->>D: write daily_activity and streaks, COMMIT
  F-->>P: verdicts and official state
  P->>P: apply verdicts, save the snapshot, recompute the preview
```

**One transaction per sync.** The function connects to the database directly (`SUPABASE_DB_URL` with
`npm:postgres`; `prepare: false` when going through the transaction pooler) and runs the whole batch
in one transaction after `pg_advisory_xact_lock` on the user ID, so two phones syncing at the same
moment can't count anything twice.

**Time.** The server's clock is the truth. A result's day is `finished_at` in the user's saved time
zone (D2, D12); a `finished_at` in the future (a phone set fast) is moved back to the server's
time, with its start, and judged normally (D10); an unreadable time is progress only (D52).

### The phone's sync engine (Step 2)

- One sync at a time. Triggers: a session finished, the app comes to the foreground, the network
  comes back (not until the next development build, D62), sign-in, pull-to-refresh on Home.
- Batches of at most 50, oldest first. On network or 5xx errors: exponential backoff with jitter,
  from 1 second up to 5 minutes. On 401: refresh the session once, then retry.
- A result stays pending until it gets a final verdict. The phone never drops a result for being old;
  the server decides (D12).
- `rejected` results are removed from local progress and their unlocks recomputed.
- Code: `src/data/sync.ts` (the engine) and `src/data/syncTriggers.ts`; the preview rules are in
  `src/domain/preview.ts` (D60).

## Notifications

- **Reminders (Step 3, R21):** local notifications, no server. Schedule one-off reminders for the next
  7 days at the chosen time (default 19:00), cancel today's once a lesson or Practice is finished
  today (D71), and reschedule each
  time the app opens. Android channel "Reminders". Permission is asked only after the first lesson of
  the second day (S17), never at launch. Inexact (no exact-alarm permission); a tap opens Home (D66).
  Code: `src/domain/reminders.ts` (the schedule), `src/data/reminderSync.ts` (cancel and schedule
  through a port), `src/data/appReminders.ts` (when), `src/lib/notifications.ts` (expo-notifications).
  All the Step 3 native packages (expo-notifications, expo-audio, expo-network, expo-sharing,
  react-native-view-shot) are in one development build, made after Task 3.10. Rive was removed
  before it (D36).
- **Push (Step 4, R40, D79):** permission is asked after the first challenge created or joined; the Expo
  push token is saved in `push_tokens` through `update-profile` and forgotten at sign-out. The
  `challenges` (join) and `sync` (target reached) functions collect the notices in their
  transaction and send them through the Expo push API after the commit
  (`supabase/functions/_shared/push.ts`), unless the user muted challenge notifications. Tickets wait
  in `push_tickets`; their receipts are checked on later sends and dead tokens deleted. An hourly
  server-only SQL job removes tickets aged 22 hours or more even without sends (D84). Android
  channel "Challenges"; a tap opens S23. Code: `src/domain/push.ts` (who and what),
  `src/features/push/` (the phone), `src/lib/notifications.ts`. Android needs FCM V1 credentials
  (`google-services.json` as the EAS file variable `GOOGLE_SERVICES_JSON`, the service-account key
  in EAS credentials); iOS needs an APNs key in EAS (TODO until the Apple Developer account).

## Analytics and monitoring (Step 5)

- PostHog (EU hosting) only after consent (R41), with a random install ID that is never linked to the
  account. Events: app_opened, onboarding_step, lesson_started, lesson_finished (lessonId, mistakes
  bucket), practice_finished, goal_met, streak_extended, course_added, friend_added,
  challenge_started. Never usernames, emails, answers or reflections.
- Sentry for crashes, `sendDefaultPii: false`, breadcrumbs scrubbed; a switch in Settings (O8).
- Supabase logs and a saved SQL query for flagged results (R33), reviewed weekly.

## Environments, configuration and secrets

| Variable | Step | Notes |
|---|---|---|
| `EXPO_PUBLIC_CONTENT_CHANNEL` | 1 | `development`, `preview` or `production` (D27) |
| `EXPO_PUBLIC_FEEDBACK_URL` | 1 | Google Form for testers (optional) |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 2 | the publishable key is safe in the app because RLS protects the data |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | 2 | Google sign-in |
| `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL` | 2 | placeholders until Step 5 |
| `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_POSTHOG_HOST`, `EXPO_PUBLIC_SENTRY_DSN` | 5 | |

- `src/config/env.ts` validates every variable at startup with Zod; nothing else reads `process.env`.
- The invite-link domain (O10) is not a variable: it is the constant `INVITE_DOMAIN` in
  `src/config/inviteDomain.ts`, read by `app.config.ts` and the app (D77).
- `.env.local` (gitignored) holds David's development values. EAS environment variables hold build
  values per profile.
- **Secrets never go into the app.** The Supabase secret (service-role) key is used only by Edge
  Functions (Supabase provides it to them) and by `catalog:publish` and `packs:upload` on David's
  PC, from `.env.server.local` (gitignored). The Sentry auth token, FCM and APNs credentials live in
  EAS; `google-services.json` is the EAS file variable `GOOGLE_SERVICES_JSON` (D79). Free lesson packs
  are read from the Supabase URL's public bucket `content`, so they need no variable of their own.

| EAS profile | Used for | Content channel | Update channel |
|---|---|---|---|
| `development` | development builds with expo-dev-client (Step 2) | development | — |
| `preview` | testers: Android APK, internal iOS or TestFlight | preview | `preview` |
| `store-test` | Play internal testing (`.aab`) and TestFlight: real store payments, dev server, no developer tools (D102) | preview | `store-test` |
| `production` | the stores; build numbers increase automatically | production | `production` |

| Supabase project | Plan | Used for |
|---|---|---|
| local (Docker) | free | development and automated tests |
| `bible-steps-dev` | free (pauses after a week without use) | phone testing |
| `bible-steps-prod` | Pro, $25 a month from the beta | real users, daily backups (created in Step 5) |

## Testing

| Layer | Tool | Bar |
|---|---|---|
| `src/domain` | Jest + fast-check | 95% branch coverage; every rule ID has a named test |
| Components and flows | React Native Testing Library | every exercise type; lesson happy path and wrong-answer path; onboarding |
| Stores and sync engine | Jest with an in-memory kv-store and a fake API | migrations, duplicates, offline then online, corrections |
| Database | pgTAP via `supabase test db` | RLS: a user can't read another's rows; no client writes; the friend view shows only R35 fields |
| Edge Functions | `deno test` (the `deno` npm package, D55) with an injected clock, against local Supabase, plus one call over HTTP via `supabase functions serve` | every R30–R33 path, the same result sent twice, auth failures, two syncs at once |
| Content | `validate:content` | on every `npm run verify` and in CI |
| Phones | checklists in each step | cheap Android and iPhone, Armenian UI, largest text, screen reader, dark mode, airplane mode |

## Performance budgets

- Cold start under 3 seconds on a cheap Android phone (2 GB RAM).
- Next exercise appears within 100 ms of Continue.
- Streak replay of 2,000 days under 5 ms (D4).
- `sync` answers within 1.5 seconds for a batch of 10 results (95th percentile).
- Download size under 50 MB.

# Backlog — bugs & improvements

One place for every non-blocking bug, should-fix item, and improvement found during tasks, phone
checks, or reviews. Agents append new unfixed items here instead of leaving them only in chat;
mark an item `[x]` with its commit hash once fixed.

## Bugs & should-fix

- [ ] **EAS build fails at "Configure expo-updates" with the fingerprint policy** (`app.json`
  `runtimeVersion`, D72 → D74) — preview and development builds failed on EAS although
  `npx expo-updates runtimeversion:resolve` worked locally, so the hash differs between this PC and
  EAS. Back on `appVersion` for now, which relies on remembering to bump `version` on native changes.
  *Fix:* run `npx expo-updates fingerprint:generate --platform android` locally and compare its
  sources with the EAS build log (`EXPO_DEBUG=1`), find the differing source (likely the environment
  read by `app.config.ts`, or line endings), then decide whether to return to fingerprint.
  *(Dec 17, 2026)*

- [ ] **Offline course add/remove sync gaps** (`src/features/courses/courseFlow.ts:44-60`) — `sendCourses`
  does not re-check that the same user is still signed in after `await deps.backend.enroll(...)`
  (a sign-out mid-flight could write the old account's courses into cleared settings, D59), does
  not refresh the session and retry once on `401 unauthorized`, and does not retry queued
  `coursesToSend` on app foreground/sync (only on cold start).
  *Fix:* capture `userId` before `enroll` and bail out if changed; refresh once on `unauthorized`;
  call `pushCourses(deps)` (and `pushProfile(deps)`) from foreground/sync triggers. *(Step 3 review, Dec 15, 2026)*
- [ ] **Modal sheets missing `focusRef`, Close button, and separate Reset refs**
  (`src/features/me/MeScreen.tsx:67,138-151,153,170`; `src/features/reminders/ReminderSettings.tsx:68-93`) —
  Language, Daily goal, and Reminder time sheets have no `focusRef` and no explicit Close button
  inside the modal (important for iOS VoiceOver), and the two Reset confirmation sheets share one
  `cancelRef`.
  *Fix:* use separate refs for the two Reset sheets; add a `focusRef` and ghost Close button to
  Language, Daily goal, and Reminder time sheets. *(Step 3 review, Dec 15, 2026)*
- [ ] **Hero moments incomplete on Home and FeedbackSheet**
  (`src/features/home/CoursePath.tsx:65`; `src/features/lesson/FeedbackSheet.tsx:80-84`) —
  `CoursePath` hardcodes `mood="idle"` instead of `happy` when today's goal is met or `sleepy` in
  late evening when unmet; `FeedbackSheet` never renders `checked.moment.line` (`hero.correct.1..4`
  / `hero.wrong.1..2` are unused at runtime).
  *Fix:* pass `heroMood` from `HomeScreen` to `CoursePath`; either render `checked.moment.line` in
  `FeedbackSheet` or remove the unused lines if static headings are intentional. *(Step 3 review, Dec 15, 2026)*
- [ ] **Ignored left-tile tap in MatchPairs still plays tap sound/haptic**
  (`src/features/exercises/MatchPairsExercise.tsx:82-85`) — While a wrong pair is flashing,
  `pickLeft` ignores taps and returns the same state, but `onSelect()` still runs unconditionally.
  *Fix:* compute `next = pickLeft(state, i)` and return early without calling `onSelect()` if
  `next === state`. *(Step 3 review, Dec 15, 2026)*
- [ ] **ProgressRing centre can crowd at 200% font scale when goal is met**
  (`src/ui/ProgressRing.tsx:80-90`) — Inside the fixed 120 px ring, the checkmark + `heading` +
  `caption` at 200% font scale (especially in Armenian) can exceed the 96 px inner diameter.
  *Fix:* hide or shrink the decorative checkmark at large font scales, or cap the inner ring text
  scale while keeping `TodayCard` and `accessibilityLabel` at full scale. *(Step 3 review, Dec 15, 2026)*
- [ ] **Case-sensitive Windows path comparison in Metro test-course guard**
  (`scripts/metro-dev-content.js:23`) — `path.resolve(resolution.filePath) === DEV_BUNDLE` is
  case-sensitive; differing drive-letter casing on Windows could miss the swap (caught by
  `check:release-bundle` and `loader.ts`, but fragile in Metro).
  *Fix:* compare `.toLowerCase()` when `process.platform === 'win32'`. *(Step 3 review, Dec 15, 2026)*
- [ ] **Network listener still disabled until next native build**
  (`src/data/syncSources.ts:30`, D62) — `onNetworkBack` is a no-op because the Step 2 dev build
  lacked `expo-network`. Once the Step 3 native build (which includes `expo-network`) is on both
  phones, plug `Network.addNetworkStateListener(whenBack(run))` back in. *(Step 2 / D62)*

## Improvements & nits

- [ ] **CourseComplete confetti colour** (`src/features/milestones/CourseComplete.tsx:117`) — Pass
  `courseId={courseColorId(courseId)}` to `<Confetti>` so Deeper Bible and Apologetics completions
  burst in their own course colour instead of Simple Bible's green. *(Step 3 review, Dec 15, 2026)*
- [ ] **Hero flame reduce-motion cross-fade & hardcoded timings**
  (`src/ui/hero/useHeroMotion.ts:88-89,149,155,215`) — Add `reduceMotion: ReduceMotion.Never` to
  the `still` cross-fade on line 215 (matching `Hero.tsx:31-32`) so reduce-motion flame changes
  cross-fade instead of snapping; move `80`, `140`, `150` ms into `heroMotion` in `src/ui/tokens.ts`.
  *(Step 3 review, Dec 15, 2026)*
- [ ] **Practice completion line** (`src/features/lesson/useLessonPlayer.ts:166`) — A Practice
  session that is neither the first session of the day nor goal-met can still pick
  `hero.lessonComplete.2` ("Lesson done. Well done!"). Add a Practice-specific line or pick only
  minute-based variants for Practice. *(Step 3 review, Dec 15, 2026)*
- [ ] **Clean up unused placeholder hero colour tokens** (`src/ui/tokens.ts:41-45,80-83`) — Remove
  unused Step 1 `heroBody`, `heroBodyEdge`, `heroFace`, `heroCheek` tokens now that the App lamp
  uses `heroColors`. *(Step 3 review, Dec 15, 2026)*
- [ ] **Minor i18n polish** (`src/i18n/locales/hy.json:49`, `src/i18n/locales/en.json:42-44`) —
  Add trailing `։` to `hy.json` `hero.correct.4` (`"Ապրե՛ք։"`) for consistency; remove or wire
  unused `hero.goal.1`. *(Step 3 review, Dec 15, 2026)*
- [ ] **`cloudConnection` env cleanup** (`scripts/connection.ts:44-50`) — Restore every key
  added/modified by `process.loadEnvFile` (not only the requested target's two keys) so the other
  target's secret key does not stay in `process.env`. *(Step 3 review, Dec 15, 2026)*
- [ ] **Preserve server `addedAt` when restoring courses on a new phone**
  (`src/features/account/accountFlow.ts:135-138`) — Pass `c.addedAt ?? at` to `addCourse` (or use
  `applyServerCourses`) to preserve D14 "most recently added" ordering immediately. *(Step 3 review, Dec 15, 2026)*
- [ ] **Clean temp dir on `check:release-bundle` failure** (`scripts/check-release-bundle.ts:38-42`)
  — Wrap `expo export` + scan in `try ... finally { rmSync(out, ...) }`. *(Step 3 review, Dec 15, 2026)*
- [ ] **Normalize SHA-256 hex case in pack check** (`src/content/packs.ts:129`) — Compare
  `(await deps.sha256(text.value)).toLowerCase() !== entry.sha256`. *(Step 3 review, Dec 15, 2026)*
- [ ] **Allow removing a retired course in `enrollment`** (`supabase/functions/enrollment/run.ts:45-56`)
  — Only require `ordered.length > 0` when `input.action === 'add'`, so removing a course still
  works if it ever leaves `lessons_catalog`. *(Step 3 review, Dec 15, 2026)*

## Done

- [x] **Reject empty Practice results on the server (R10/D71, R30/D10)** — fixed in `245a50b`
  (`src/domain/serverChecks.ts`, `supabase/functions/sync/schema.ts`). *(Step 3 review blocker, Dec 15, 2026)*
- [x] **Home course switcher chip contrast (4.5:1 / 3:1 large bold) & 200% text wrapping** — fixed
  in `1022776` (`src/features/home/HomeScreen.tsx`). *(Step 3 review blocker, Dec 15, 2026)*

# Step 3 log

NEXT: Task 3.11 Sounds and the game-feel pass, when David's sound files are in assets/sounds/. Waiting on David: the device checklist (3.9, now with the hero in section 11)

## Tasks

- [x] 3.1 Match pairs, put events in order, fill the gap
- [x] 3.2 Course catalog and several courses
- [x] 3.3 One daily goal across courses
- [x] 3.4 Review queue and Practice ★
- [x] 3.5 Lessons downloaded as packs ★
- [x] 3.6 Gentle reminders
- [x] 3.7 Level and course complete
- [x] 3.8 Armenian and English, complete
- [ ] 3.9 Polish, accessibility and speed (checklist and speed readout built; waiting for the phone checks)
- [ ] 3.10 The animated hero (built in code; waiting for the phone checks)
- [ ] 3.11 Sounds and the game-feel pass

Constraint from David: no new package with native code without asking first.

## Follow-ups from Step 2 (done first)

The seven follow-ups listed in `docs/progress/step-2-log.md`, one commit each (`fix(3.0)`,
`docs(3.0)`, `refactor(3.0)`, `test(3.0)`). Follow-up 5 took two commits: the first only changed
the text size (the `heading` variant is not a screen-reader heading; only `title` is) and was
committed with its test failing; the second added the header role.

## 3.1 Match pairs, put events in order, fill the gap

Plan (not ★, built without waiting):

- Pure helpers with tests in `src/features/exercises/`: `matchPairs.ts` (picking, first tries,
  locked pairs, the wrong pair shown and cleared), `orderEvents.ts` (place, take back, the
  response), `answers.ts` (the question and the right-answer text of all five types).
- `src/ui/Tile.tsx`: a 3D tile for pairs and order items (idle, selected, right, wrong, locked),
  role button, words and icons for the states, a shake on wrong (none with reduce motion).
- `MatchPairsExercise`, `OrderEventsExercise`, `FillGapExercise`; `ExerciseView` picks the one for
  the type and enables Check once the answer is complete. The player takes a full `Response`
  (`grade()` is unchanged) and plays all five types (the Step 1 filter goes).
- A `mismatch` moment in `src/lib/moments.ts` (a light warning haptic for a wrong pair, D36).
- Gallery samples with made-up text; hy and en strings.

Done. Choices made:

- A wrong pair counts as the exercise's answer: each left item's first try is graded, so after a
  wrong try the exercise is wrong (D26) even though the user then matches every pair to go on. A
  wrong pair stays on show for 700 ms (`motion.mismatchShow`), is read out as "Not a pair. Try
  again." and gives a gentle warning haptic (`moments.mismatch()`, no hero line until Check).
- Screen readers: the left column ("Items") and the right column ("Partners") are lists of buttons;
  a picked left item reads as selected, a matched one as "Ant, matched with Small". Put in order has
  "Your order" (placed items read "1. Wake up", tap takes it back) above "Events to place"; after
  Check each placed item says "right place" or "wrong place". Fill the gap reads the sentence with
  "blank" or the chosen word; its word bank is the same radio group as multiple choice.
- After a wrong answer, the sheet shows the right answer of every type: the pairs ("Ant: Small;
  …"), the numbered order, or the whole sentence with the right word.
- No bundled lesson uses the three new types yet (lesson writing is content work), so the gallery
  has made-up samples of each, and `fiveTypes.test.tsx` plays a made-up five-type lesson in both
  languages. The gallery doesn't play a whole sample lesson: it would save a result the server
  rejects as `unknown_lesson`.
- New design component `Tile` (added to docs/design.md).

Questions for David: none.

## 3.2 Course catalog and several courses

Done. Choices made:

- **Remove = pause.** `docs/architecture.md` said "add, pause or remove"; since removing already
  keeps the progress (R5), there is one action, "Remove from my courses" (`active = false`). The
  architecture table now says so.
- **Adding a course again makes it "the most recently added"** (its `added_at` is set again, D14).
  Adding a course that is already active changes nothing.
- **Signed in, a change is a preview first**, queued in the account store (`coursesToSend`, one per
  course, the last change wins) and sent to `enrollment`; the server's list then wins (R29),
  except for changes still waiting. Each new sync snapshot brings changes made on the other phone.
  Courses added before sign-up are sent right after it (D18).
- **Home's course switcher** (tap the course name) lists the active courses and "All courses"; the
  choice lasts until the app closes. With every course removed, Home says "Pick a course to keep
  learning." and links to Courses.
- **Starting a lesson of a course not in my courses adds it** (R3: every course is open).
- `sync` now returns each course's `addedAt` (needed for D14 in Task 3.3).
- Only Simple Bible exists in `content/` (Deeper Bible and Apologetics are David's content work),
  so the Courses tab shows one card until they are added; the tests use two made-up courses.
- The Armenian strings of Task 3.1 used the informal "you"; the app uses the formal one, so they
  were changed (Լրացրեք, ընտրեք, Հպեք…).

Deploy (David): `npx supabase functions deploy enrollment` and `npx supabase functions deploy sync`
on the dev project. No migration.

## 3.3 One daily goal across courses

Done. Choices made:

- `splitGoal`, `suggestCourse` and `minutesByCourse` in `src/domain/dailyGoal.ts`. "Most recently
  added" uses each course's `addedAt` (set again when a removed course is added back, Task 3.2).
- "Progress today" per course is the minutes of today's lessons on this phone; the server's
  snapshot has only the day's total, and a suggestion doesn't need more (D14).
- Home shows the suggested course unless the user picked one in the switcher (until the app
  closes); the switcher lists the suggested course first. After a lesson the suggestion can move
  to another course, by design (R9).
- The hint ("About 4 min of Simple Bible today") appears only with two or more active courses; the
  ring, the streak and the official total still use the overall goal (R10, D14).

## 3.4 Review queue and Practice ★

Plan approved by David (together with 3.5). His answers are recorded as D64: sync sends the review
queue incrementally (a cursor), a Practice result belongs to the course with the most items, and
`lessons_catalog` gets `exercise_ids`.

Done. Choices made:

- **Server.** Migration `20261210120000_step3_review.sql`: `review_items` (RLS, own rows readable,
  no client writes) and `lessons_catalog.exercise_ids`. Each change takes the user's next `rev`; a
  removed exercise's row stays, marked `deleted`, so a phone that missed it still hears about it.
  `sync` applies the results that weren't rejected, oldest first, deletes the items of removed
  exercises (D17), and answers `review` (the whole queue or the changes) and
  `state.reviewDueToday`.
- **A Practice result must list one answer per item** (`practiceAnswers.length ===
  exerciseCount`), or sync refuses the request (400). Its minutes come from that count (D8).
- **A lesson's wrong IDs** count only if they are that lesson's exercises (once its list is
  published), so a phone can't fill the queue with made-up IDs.
- **Phone.** The `server` store keeps the official queue and its cursor; Home and Practice show it
  plus the unsent results, with the same domain code. Signed out, the queue comes from the phone's
  own results, so Practice works without an account too.
- **Practice (S15)** asks each item once (no repeats at the end), weakest first, sized by D8. It
  reuses the lesson player (a `practice` option: no Intro, no repeats, `finishPractice`), the
  exercise view (with a header: the hero's line on the first item, then "Practice · N due today")
  and the Complete screen (with "N items strengthened"). Leaving asks "Leave Practice?".
- A due item whose lesson isn't on this phone (not downloaded yet, Task 3.5) is skipped and stays
  due. "Due today" counts active courses only.
- Home shows "Practice · N due" (a secondary button under Continue) only when N > 0.
- After the review: a Practice answer counts once per item and only for an item due that day
  (R19); sync refuses a result that answers an item twice.

Deploy (David, after the commit): the migration on the dev project first, then the `sync` and
`enrollment` functions (both read the new catalog column) and the catalog; the commands are in
the report.

Questions for David: none.

## 3.5 Lessons downloaded as packs ★

Plan approved by David together with 3.4. His answer (no expo-file-system: each pack under its own
key in the SQLite key-value store, the manifest apart) is D65.

Done. Choices made:

- **No new setting.** The packs live in the bucket `content` of the app's own Supabase project, so
  the address comes from `EXPO_PUBLIC_SUPABASE_URL` (the plan had proposed
  `EXPO_PUBLIC_CONTENT_BASE_URL`; not needed). A build without Supabase keeps level 1 only.
- **The bucket is made by a migration** (`20261210130000_step3_content_bucket.sql`): public to
  read, JSON only, 5 MB per file, and no client can write (pgTAP `07_content_bucket`).
- **File names carry the hash** (`level-2-<16 hex>.json`), so a cached old file can't pass for a new
  one; the manifest is cached for a minute and uploaded last; old files stay for phones mid-download.
- **The manifest carries each level's title**, because `course.json` ships inside the app: a new
  level shows its title without an app update. David still adds the level to `course.json` (the
  validator asks for it).
- **Every pack in the manifest is downloaded** (they are small), at start and when the app comes to
  the front, with or without an account. A level in the manifest but not on the phone yet shows its
  banner and "This level downloads when you're online."
- `packs:upload` runs `catalog:publish` first, so the server knows a lesson before a phone can
  play it (D46).
- Checked against the local stack: the uploaded file downloads through the public URL with the
  same sha256 (Armenian text included), with the right headers, and an anonymous upload is refused.
- After the review: a pack damaged or missing on the phone downloads again; a pack the manifest
  no longer lists is removed (R23); packs are also checked when the network comes back (once D62's
  listener exists); a level missing from course.json stops packs:build.
- There is no level 2 in `content/` yet, so a real build has 0 packs; the phone checks wait for it.

Questions for David: none.

## After 3.5

- David decided (Dec 10, 2026): Practice minutes keep D10's checks only; whether they need
  stronger ones before friends and challenges ship is open question O14 (Step 4).
- The skills installer had installed vercel-react-native-skills for every agent (about 50 tool
  folders, `skills/`, `data/`, `skills-lock.json`); all removed. David reinstalls it for Claude Code
  only, in `.claude/skills/`.

## 3.6 Gentle reminders

Plan approved by David with changes (Dec 10, 2026): all Step 3 native packages in one go
(expo-notifications, `@rive-app/react-native`, expo-audio, expo-network) so one development build
covers the rest of the step; no exact-alarm permission; a placeholder notification icon in white
with the primary colour; a tap opens Home; his Armenian main line. Recorded as D66.

Done. Choices made:

- **Native batch.** expo-notifications, `@rive-app/react-native` and expo-audio added
  (expo-network was already in package.json). Their required native peers came too:
  `react-native-nitro-modules` (Rive) and expo-asset (expo-audio, flagged by expo-doctor).
  react-native went from 0.88.1 to 0.88.2, the version SDK 58 expects, in the same build.
  expo-doctor: 20/20. Android and iOS bundles build; `expo prebuild` applies every plugin. Rive and
  expo-audio stay unused until Tasks 3.10 and 3.11; expo-network's listener waits for David's go
  (`src/data/syncSources.ts` says how).
- **expo-audio without the microphone.** Its plugin adds RECORD_AUDIO and background playback by
  default; both are off in app.json (`microphonePermission`, `recordAudioAndroid`,
  `enableBackgroundPlayback` false). We only play short sounds.
- **No exact alarms:** no SCHEDULE_EXACT_ALARM or USE_EXACT_ALARM in any manifest; reminders are
  "best effort" and may come a few minutes late (D66).
- **Notification icon:** `assets/images/notification-icon.png` (96×96, white on transparent,
  three rising steps), tinted #1C7ED6. **Placeholder: the final icon comes with the hero (O12,
  Task 3.10).**
- **Settings version 2:** `reminders { enabled, time, asked }`, off until the user says yes;
  older settings migrate with reminders off.
- **Only this app's reminders are touched** (IDs `reminder-<date>`), so Step 4's push
  notifications won't be cancelled by a reschedule.
- **A tap opens Home**, except in a lesson, Practice, onboarding or sign-up, where it stays so
  nothing is lost.
- **New Armenian strings** are listed in `docs/progress/hy-review.md` for David's check (Task 3.8).

Questions for David: none. Warning in the report: `runtimeVersion` is `appVersion`, so an EAS
Update from this commit would reach the old builds and crash them (they lack the new native
modules).

## 3.7 Level and course complete

Plan approved by David, with react-native-view-shot and expo-sharing added now so they go into the
same development build as Task 3.6's packages (he had not run `eas build` yet). Recorded as D67.

Done. Choices made:

- **Shown once without saving a flag:** only a first finish completes a level, judged against this
  phone's results and the server snapshot (`src/domain/completion.ts`, read before the result is
  saved).
- **Level complete is calm.** The `levelComplete` moment lost its confetti (one test changed with
  it, to the new expectation); the new `courseComplete` moment has it.
- **The next level's `about`** is a new optional field per level in course.json, validated and
  carried in the pack manifest. Simple Bible has only level 1, so nothing uses it yet; add it with
  level 2.
- **Certificate:** no name, no sacred imagery; gold border and a ribbon icon. Share uses the
  phone's share sheet.
- expo-sharing's config plugin (a share extension for receiving) is not added.
- New Armenian strings added to `docs/progress/hy-review.md`.

Questions for David: none.

## 3.8 Armenian and English, complete

Plan approved by David, including a 12-hour clock in English. Recorded as D68.

Done, except David's check of the Armenian. Choices made:

- **Already clean before the task:** `validate:content` passed on the production channel, there
  was no `TODO-HY`, and `hy` and `en` had the same keys and placeholders.
- **`npm run check:strings`** now guards all of that (and plurals and number formats) in `verify`.
- **Plurals:** "Add a test lesson (N minutes)" got its forms; four "label: number" strings
  (`onboarding.goalOption` and three in the developer panel) switched from `count` to named
  placeholders, so they show as "changed" in the report even though only the placeholder moved.
- **Numbers** in 47 strings per language now use `{{…, number}}`.
- **Dates and times:** `src/i18n/format.ts` replaces the S16 date helper and the inline format on
  Me ("Last saved"); reminder times show as "7:00 PM" in English and "19:00" in Armenian. Two
  reminder tests were updated to the English 12-hour form.
- **Report:** `docs/progress/hy-review.md` now lists all 169 Armenian strings new or changed since
  Step 1, by screen. Lesson texts are not in it: lessons carry their own review status
  (content-format).

Questions for David: please check the report and mark rows `checked` or write corrections.

**Armenian checked (Dec 12, 2026).** David went through a first pass by Claude and chose:

- Grammar: singular noun after a number (`account.otherLessons_other`), ը → ն before a vowel
  (`account.signOutBody`, `account.deleteSureTitle`), formal Ձեր in `lesson.yourOrder`, and a
  capital Ձեր in five account-deletion strings.
- Wording: `lesson.item` («3-ը 5-ից»), `lesson.placeHint`, `account.body`, `account.faithNote`,
  `account.deleteSureBody`, `me.remindersNote`.
- Words, now in `content/glossary-hy.md`: streak «անընդմեջ օրեր», Practice «Վարժանք», Sync
  «Սինխրոնիզացիա» (`me.sync`, `me.syncNow` changed). Grace day is still to decide: no UI shows it yet.
- The report now lists 176 strings (strings added by 3.9 and 3.10 too); all are `checked`, and
  `reminders.lines.0` keeps "given by David". `validate:content` passes on production.

## 3.9 Polish, accessibility and speed

Plan approved by David, with: a made-up test course on the development channel only, a check that
it can't reach any other channel (D69); the iPhone column marked "later (no Apple account yet)";
dev-client speed numbers only a guide, repeated on a preview build at the Step 3 Gate; an optional
low-end Android column for speed and largest text.

Done so far. Choices made:

- **Code check first:** the screens added since Step 1 were checked against the accessibility
  checklist in the code (roles, labels, 48-point targets, reduced motion, colours from tokens,
  locked stones). Nothing needed fixing; the shared components already carry it. The phone checks
  may still find things.
- **Test course (D69):** `content/courses/test-course/`, "TEST – do not ship", two lessons. Kept
  out of other channels by a Metro rule (new `metro.config.js`), the loader, the validator and the
  catalog and pack scripts. `npm run check:release-bundle` exported the real bundles: development
  has it, preview and production don't. With no variable in the shell, the `.env` files make the
  local Metro bundle the development one, so `npx expo start` shows it. A shell variable wins
  over `.env.local`.
- **Speed readout (D70):** a Speed card on Me (every channel except production) with start → Home
  and Continue → next exercise. Whether the phone reports React Native's launch mark is checked
  on the phone; without it the card says so and the start is timed with a screen recording.
- **Checklist:** `docs/checklists/step-3-device.md`. Pack checks wait for a real level 2 (the test
  course is never in packs).
- **Cloud (David):** to test the test course signed in, `npm run catalog:publish -- --target dev`.

Questions for David: none.

## 3.10 The animated hero

David decided the hero (Dec 11, 2026, closes O12): the App lamp in `docs/hero/`, built in code
with react-native-svg + Reanimated instead of Rive. D36 rewritten; design.md, D37, D67,
architecture.md, AGENTS.md and the task updated. Also decided: a right answer is `happy`; `cheer`
only for completions, including level complete. Two additions: the streak moment on Complete, and
the loops resting off screen and in the background.

Done, except the phone checks. Choices made:

- **Layers, not one drawing:** each part is its own full-size SVG layer with the drawings' viewBox,
  so parts line up exactly and move as native view transforms (cheaper on the cheap Android than
  redrawing the SVG every frame).
- **The flame:** the spec's formula for the height; the shapes are blended from the four streak
  drawings (a test checks the paths equal those drawings). Note for David: `hero-streak-30.svg` is
  drawn at height 62, but the formula gives 72 for 30 days; the code follows the formula, so a 30-day
  flame is a little bigger than that drawing. David: keep the formula (D36).
- **The streak moment:** the first hero on a screen in view after the streak goes up grows the flame
  from the size last shown, once. In a lesson that is the Complete screen's hero (Home's hero, out of
  view underneath, doesn't use it up). A test plays a lesson that meets the goal and checks it.
- **Dimmer flame:** `graceDayShowing` in `src/domain/streak.ts` (a grace day covered a missed day,
  no goal met since).
- **The streak reaches the hero** through `HeroStreakProvider`, set at the app's root by
  `HeroStreakBridge`; without it (gallery, tests) the flame is a 3-day one.
- **Size `xl` removed** (nothing used it; the spec has 48, 96 and 160).
- The old placeholder (`LampFigure.tsx`) is gone.
- `@rive-app/react-native` and `react-native-nitro-modules` were unused; removed afterwards (below).

Questions for David: none.

Follow-up (David, Dec 11, 2026): the phone's development build from Step 2 crashed on the Step 3
native modules (ExpoPushTokenManager, ExpoSharing). One new Android development build will carry
them all. David kept expo-sharing and react-native-view-shot (approved; a no-native share would be
text only) and asked to remove `@rive-app/react-native` and `react-native-nitro-modules` before
that build: removed, no code or `app.json` plugin used them. D36, architecture.md and AGENTS.md
updated. Build command for David: `eas build --profile development --platform android`.

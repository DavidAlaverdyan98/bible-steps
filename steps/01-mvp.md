# Step 1 — Simple MVP

> **Built.** Where this differs, docs/decisions.md wins.

**In short:** one course, five lessons, two exercise types, wrong answers coming back, a daily goal
and a streak, in Armenian and English, all on the phone. No server, no accounts, no paid services.

**Roadmap:** Phase 3, Prototype (Jan 11 – Mar 14 2027), then Phase 4, testers and pastors
(Mar 15 – Apr 4). **Runs in:** Expo Go on your Android phone and your iPhone.

## Goal

The smallest app that shows the whole idea: pick a language, a course and a goal, do a lesson, see
your minutes and streak grow, come back tomorrow. It is small but built properly (typed, tested,
translated, accessible), because Steps 2–6 build on it.

## Done when

- A person who has never seen the app installs it, picks a language, course and goal, and finishes a
  lesson without your help.
- Progress, today's minutes and the streak survive closing the app and restarting the phone.
- `npm run verify` passes, and every rule this step touches has a test.
- Friends can install it from a link (Task 1.9).

## In this step

Rules: R1, R4, R8, R10 (with the phone's time zone), R14, R15 (multiple choice and true/false), R16
(explanation and repeat at the end; the review queue comes in Step 3), R22 (level 1 inside the app),
R23. Decisions: D2, D9, D16, D17, D25–D33, D35–D38.

## Not in this step

Accounts, server, sync, grace days (Step 2) · other exercise types, more courses, Practice,
reminders, downloads (Step 3) · friends, challenges (Step 4) · analytics, crash reports, store
release (Step 5).

## Before you start (you)

- The one-time setup in START-HERE.md.
- Skim `docs/product.md` and `docs/screens.md` (S01–S10) so you recognise what the agent builds.
- Decide O3 (Armenian «Դուք» or «դու») and O4 (Bible versions), or keep the defaults.

## How to run a task

```text
Do Task 1.N from steps/01-mvp.md. Read AGENTS.md first. Plan, then wait for my OK.
```

★ = rules that are easy to get subtly wrong; the agent asks the reviewer before reporting.

## Tasks

### Task 1.1 — Create the project

**Docs:** architecture (Stack, Folder layout), AGENTS.md (Commands, Windows) · **Decisions:** D27, D35

What to build:

1. Scaffold the Expo app into this folder without touching the kit files (`START-HERE.md`,
   `AGENTS.md`, `CLAUDE.md`, `setup/`, `docs/`, `steps/`, `content/`): run
   `npx create-expo-app@latest _scaffold --no-install` (default template: TypeScript and Expo
   Router), move its files here, and delete `_scaffold`. If the template has a file with the same
   name as a kit file, keep the kit's file. Then `npm install`.
2. Remove the template's example screens (its reset script if it has one, then delete the example
   folder). Routes live in `src/app/`. Add the path alias `@/*` → `src/*`.
3. `app.json`: name "Bible Steps", slug `bible-steps`, scheme `biblesteps`, `ios.bundleIdentifier`
   and `android.package` `am.david.biblesteps` (O2), portrait only, `userInterfaceStyle: automatic`.
   Keep the template's typed-routes and new-architecture settings.
4. TypeScript: `strict` and `noUncheckedIndexedAccess`.
5. Tooling (dev dependencies): Jest with `jest-expo`, `@testing-library/react-native`, `fast-check`,
   Prettier, `tsx`, `cross-env`; ESLint through `npx expo lint`. Scripts: `typecheck`, `lint`,
   `format`, `test`, `validate:content` (a stub that exits 0 until Task 1.3), and `verify` = typecheck,
   lint, test and validate:content (the last with `cross-env EXPO_PUBLIC_CONTENT_CHANNEL=development`).
6. `src/config/env.ts`: reads and validates `EXPO_PUBLIC_*` variables with Zod. For now
   `EXPO_PUBLIC_CONTENT_CHANNEL` (D27: unset → `production`; any unknown value → a clear startup error
   naming the variable) and the optional `EXPO_PUBLIC_FEEDBACK_URL`. `.env.example` documents both;
   tell David to create `.env.local` with `EXPO_PUBLIC_CONTENT_CHANNEL=development`. Tests.
7. `src/lib/log.ts` (silent in production), `.gitattributes` (`* text=auto eol=lf`), `.gitignore`
   (the template's, plus `.env*.local`, `coverage/`).
8. A placeholder Home screen that says "Bible Steps", with a test that renders it.
9. `.github/workflows/ci.yml`: Node LTS, `npm ci`, `npm run verify` on every push (useful once David
   pushes to GitHub).
10. Move `setup/reviewer-agent.md` to `.claude/agents/reviewer.md` (where Claude Code looks for
    subagents) and delete the empty `setup/` folder.
11. `git init` and the first commit: `chore(1.1): create project`.

Done when:

- [ ] `npm run verify` passes on Windows.
- [ ] `npx expo start`, then scanning the QR code in Expo Go, shows "Bible Steps" on both phones.
- [ ] The kit files have the same content as before the task.

### Task 1.2 — Design system, font and two languages

**Docs:** design (all), screens (S25) · **Decisions:** D28, D29 · **Rules:** AGENTS.md #8

What to build:

1. `src/ui/tokens.ts` with every colour (brand, status, course colours, neutrals), the type scale,
   spacing, radius, the 3D edge depth, sizes and motion values from `docs/design.md`, for light and
   dark. `tokens.test.ts` checks both contrast rules in both themes: text colours at least 4.5:1 on
   their backgrounds, fills at least 3:1 with their labels (compute the WCAG ratio).
2. Theme: follows the phone's light or dark setting; a `useTheme()` hook.
3. Font: Noto Sans Armenian 400, 600, 700, 800 and 900 from `@expo-google-fonts/noto-sans-armenian` (D28); keep
   the splash screen until the fonts are loaded.
4. Components in `src/ui/`, each with a test: Screen, Text, Button (3D, with the press-down
   animation), Card, OptionCard, PathStone, LevelBanner, ProgressBar, ProgressRing (react-native-svg),
   StreakChip, Badge, IconButton, Sheet, SpeechBubble, Confetti, ListItem, EmptyState, as described in
   `docs/design.md`.
5. The hero (D36): `src/ui/hero/Hero.tsx` with the contract in `docs/design.md` (`mood`, `size`,
   `say`), drawn as a simple placeholder with react-native-svg and Reanimated (it blinks; bounces,
   wiggles or jumps by mood; stays still with reduce motion). Screens will only ever use `<Hero />`,
   so the real character replaces the placeholder in Step 3 without touching them.
6. `src/lib/moments.ts` (D37): one function per moment (`select`, `correct`, `wrong`,
   `lessonComplete`, `goalMet`, `streakExtended`, `levelComplete`) that fires the haptics now and
   gives the screen the hero's mood and line; sounds plug in here in Step 3.
7. Languages: i18next, react-i18next and expo-localization; `src/i18n/locales/en.json` and `hy.json`,
   keys grouped by screen. Before the user chooses, the app uses Armenian if the phone's language is
   Armenian, otherwise English. Switching language updates every screen at once. Write natural Eastern
   Armenian with the form of address from O3 (default polite «Դուք») and the terms in
   `content/glossary-hy.md`; list every new Armenian string in your report for David to check.
8. `src/app/dev/components.tsx`: a gallery of every component (and the hero's eight moods) in both themes, with a language switch.
   Only reachable in development (`__DEV__`).

Done when:

- [ ] The gallery looks right on both phones, in both themes, in both languages, at the largest text
      size, with nothing cut off.
- [ ] Armenian and Latin text in one line use the same font.
- [ ] Buttons and options press down like physical keys; the hero placeholder shows all eight moods.
- [ ] Tests pass, including the contrast test.

### Task 1.3 — Lesson format, validator, loader and reader link ★

**Docs:** content-format (all) · **Rules:** R14, R15, R22, R23 · **Decisions:** D17, D25, D27, D30, D32

What to build:

1. `src/content/schema.ts`: Zod schemas for Course, Lesson and all five exercise types (a
   discriminated union on `type`), exactly as in `docs/content-format.md`. Strict objects (a misspelt
   key is an error). Export the inferred types. The MVP shows two types, but the format covers five.
2. `src/content/rules.ts` and `scripts/validate-content.ts` (replacing the stub): parse every file in
   `content/` and enforce every rule in "Validator rules". Print `path › field: message`; exit 1 on
   errors; warnings don't fail. Tests use obviously fake text, never Scripture.
3. `scripts/bundle-content.ts` (`npm run bundle:content`): writes `src/content/generated/bundled.ts`
   with static imports of every `course.json` and every level-1 lesson. A test fails if the committed
   file is out of date. In the report, explain why a generated index is needed.
4. `src/content/loader.ts`: `getCourses()` and `getLessons(courseId, lang, channel)` → lessons sorted by
   level and position, each with `isDraft` and `isFallbackLanguage`. Production keeps approved
   lessons only (R23, D27); a missing language falls back as D32 says. Returns a `Result`.
5. `src/config/reader.ts`: `readerUrl(passageRef, lang)` →
   `https://www.bible.com/bible/{versionId}/{BOOK}.{chapter}.{verses}` with the version IDs from D25
   (en 111, hy 2860). A list such as `1-5,7` uses the span from first to last verse (`1-7`). Tests.
6. The content already in `content/` (course.json and five English drafts) passes the validator in the
   development channel.

Done when:

- [ ] `npm run validate:content` passes on the five lessons, and each bad fixture fails with a clear
      message.
- [ ] A test shows that production hides drafts and development shows them with `isDraft`.
- [ ] David opens the reader link for sb-1-01 in his phone's browser and sees the right passage, in
      English and in Armenian.

### Task 1.4 — Business rules: time, grading, lesson session, minutes, streak, unlocks ★

**Docs:** architecture ("Business rules", "One lesson, step by step") · **Rules:** R4, R8, R10, R15,
R16 · **Decisions:** D2, D9, D16, D26, D33

Everything in `src/domain/`, pure, tests first:

1. `config.ts`: every number in one place (goal options 5/10/15/20, default 10, maximum repeats 2…).
2. `time.ts`: the `LocalDate` type (`YYYY-MM-DD`), `localDateFor(instantIso, timeZone)` using `Intl`
   with the given zone, `addDays`, `diffDays`, `compareLocalDate`. Never add 86,400,000 ms to an
   instant. Tests: Asia/Yerevan, America/Los_Angeles and Europe/Berlin across daylight-saving changes,
   Pacific/Kiritimati, the end of a year, a leap day.
3. `grading.ts`: `grade(exercise, response)` for all five types (match pairs: every pair right; order:
   exact order; the others: equality).
4. `shuffle.ts`: the display order of options per D33, with an injected random function.
5. `lessonSession.ts`: the state machine for one lesson (D26): `start`, `answer` → feedback
   `{ correct, correctResponse, explain, willRepeat }`, `next`, `progress` (done and total; repeats
   grow the total), `finish({ finishedAt, clientResultId, timeZone, isRepeat })` → `SessionResult`
   (shape in `docs/architecture.md`; the caller knows whether the lesson was finished before). Typed
   errors for calls in the wrong state.
6. `dailyGoal.ts`: `dailyTotals(results)` → minutes per `LocalDate` (a lesson adds its estMinutes, R8;
   repeats count too, D9), `goalFor(goalHistory, date)`, `goalMet`.
7. `streak.ts`: `computeStreak(days, today, { graceDays: false })` → `StreakState`. R10: a day counts
   when its total reaches that day's goal; today never breaks the streak before it has ended; a missed
   day sets it to 0. Grace days arrive in Step 2, so keep the shape from `docs/architecture.md`.
8. `unlock.ts`: `lessonStates(orderedLessonIds, completedIds)` → done, current or locked (D16), and
   `nextLessonId`.
9. fast-check properties: a session always ends within 3 × exercises answers; mistakes equal the wrong
   answers given; current streak ≤ longest; `addDays(addDays(d, n), -n) = d`; marking one more day as
   met never lowers the streak.
10. A Jest coverage threshold of 95% branches for `src/domain`.

Done when:

- [ ] Every rule and decision listed above has at least one test whose name starts with its ID.
- [ ] `src/domain` imports nothing from React, Expo or outside `src/domain`.

### Task 1.5 — Saving progress on the phone ★

**Docs:** architecture ("Data on the phone") · **Rules:** R1, R4, R8, R10 · **Decisions:** D31

What to build:

1. `src/data/storage.ts`: a storage adapter for Zustand `persist` backed by `expo-sqlite/kv-store`,
   plus an in-memory version for Jest.
2. `src/state/settings.ts` (saved): uiLanguage, dailyGoal, goalHistory, onboardingDone,
   activeCourses, with actions. Changing the goal adds a goalHistory entry starting today.
3. `src/state/progress.ts` (saved): `results`, `addResult` (ignores a duplicate `clientResultId`),
   `resetAll`.
4. Every saved store has `version` and `migrate`; a test migrates a version-0 snapshot without losing
   results.
5. `src/lib/clock.ts`: `now()` and `deviceTimeZone()`; a `useToday()` hook that changes at local
   midnight and when the app returns to the foreground.
6. `src/state/selectors.ts`: `useTodayMinutes`, `useGoalMet`, `useStreak`, `useLessonStates(courseId)`,
   `useNextLesson(courseId)`, all computed with `src/domain` functions.
7. `src/lib/ids.ts`: `newId()` with expo-crypto `randomUUID()`.

Done when:

- [ ] Tests: add and reload from storage, a duplicate ignored, reset, migration, and selectors with a
      fixed clock, including a change of day.
- [ ] On the phone, closing the app and restarting the phone keep everything.

### Task 1.6 — Lesson player

**Docs:** screens (S06–S09) and their sketches in `docs/sketches/`, design · **Rules:** R8, R14, R15, R16, R23 · **Decisions:** D25, D26,
D32, D33

What to build:

1. The route `src/app/lesson/[lessonId].tsx`; feature code in `src/features/lesson/` and
   `src/features/exercises/`.
2. Intro (S06): title, passage label, "Read the passage" (opens `readerUrl` with expo-web-browser),
   summary, Start. A "Draft" badge when `isDraft`; "Not translated yet" when `isFallbackLanguage`.
3. Exercise (S07): a top bar with × and a progress bar; `MultipleChoice` and `TrueFalse` built from
   `OptionCard` (a radio group) and a Check button that stays disabled until a choice is made.
4. Feedback (S08) in a `Sheet`: right → "Correct!" in success colours, the check pops in; wrong →
   "Not quite", the chosen option shakes, the right answer, the explanation, and "This one comes back
   at the end of the lesson" when it will repeat; a small hero reacts; Continue. Every reaction goes
   through `moments.correct()` and `moments.wrong()`. The screen reader reads the result and focus
   moves to Continue. After three right answers in a row, a short "Three in a row!" banner (D38).
5. Complete (S09): confetti, "+N minutes" counting up, today's ring filling (gold when the goal is
   met), the streak flame, the hero celebrating (all through `moments.lessonComplete()`, no movement
   with reduce motion), the reflection question under "Something to think about", Continue → Home.
   Saves exactly one `SessionResult`.
6. × and Android back ask "Leave the lesson? This lesson's progress won't be saved." Leaving discards
   the session.
7. Loading and error states (lesson not found: a message and a way back Home).

Done when:

- [ ] Test: finish a lesson with one wrong answer; it comes back at the end; exactly one result saved.
- [ ] Test: leaving mid-lesson saves nothing.
- [ ] Test: no text rendered during a whole lesson matches a chapter:verse pattern (R14).
- [ ] On the phone: a whole lesson in English and in Armenian, and at least one exercise with
      VoiceOver or TalkBack on.

### Task 1.7 — Onboarding, Home and Me

**Docs:** screens (S01–S05, S10) and the sketches of S01, S03 and S04 in `docs/sketches/` · **Rules:**
R1, R4, R8, R10 · **Decisions:** D9, D16

What to build:

1. Onboarding in `src/app/onboarding/`: Language (S01: the hero waves; «Հայերեն» and "English",
   each in its own language) → First course (S02: course cards from `getCourses()`; only Simple Bible exists, then
   "More courses are coming") → Daily goal (S03: 5, 10, 15, 20 minutes, 10 preselected) → the first
   lesson. Onboarding counts as done once a goal is chosen.
2. The root layout loads fonts, theme and languages, and sends the user to onboarding until it is done.
3. Tabs: Home and Me. (Courses comes in Step 3, Friends in Step 4.)
4. Home (S04 with the path S05): the course name in its colour, the streak chip, today's ring ("6 of
   10 min today"), "Continue: <next lesson>", the level banner and the stepping-stone path (done,
   current with the hero beside it, locked). Tapping a done stone offers to repeat the lesson (D9). States: new user, goal met ("Goal met. Well done."), every lesson done ("You've
   finished every lesson for now. New ones are coming.").
5. Me (S10, Step 1 part): app language (instant), daily goal, Send feedback (opens
   `EXPO_PUBLIC_FEEDBACK_URL` when set), About (version and content channel), Reset progress (two
   confirmations; development and preview channels only).

Done when:

- [ ] Tests: onboarding end to end; the redirect; Home in its four states.
- [ ] On the phone: fresh install → onboarding → lesson → Home shows the minutes and streak 1. The
      next day, before doing anything, Home still shows streak 1.

### Task 1.8 — Polish and device pass

**Docs:** design ("Accessibility checklist"), architecture ("Performance budgets")

What to build:

1. Write `docs/checklists/step-1-device.md` for David to fill in on both phones: largest text, dark
   mode, VoiceOver and TalkBack through onboarding and a lesson, reduce motion, Armenian everywhere,
   airplane mode (everything works except Read the passage), the app open across midnight, speed on
   the cheap Android phone (start under 3 s, no visible lag between exercises).
2. Search the code for hard-coded strings, raw colours or sizes, `any`, `console.log`, and TODOs
   without a task ID; fix them or list them.
3. Run `npm run verify` and fix anything red.
4. When David sends his checklist results, fix each problem as its own commit.

Done when:

- [ ] David's checklist is all green on both phones.

### Task 1.9 — Share the MVP with friends

**Docs:** architecture ("Environments") · **You need:** a free Expo account; for iPhones, an Apple
Developer membership ($99 a year, needed in Step 2 anyway)

What to build:

1. `eas.json` with a `preview` profile: Android APK, internal distribution,
   `EXPO_PUBLIC_CONTENT_CHANNEL=preview`, update channel `preview`. Add `expo-updates` with the
   `appVersion` runtime-version policy.
2. Explain to David, command by command, how to log in (`npx eas-cli@latest login`) and link the
   project (`eas init`). The agent never logs in for him.
3. Android: David runs `eas build -p android --profile preview` and gets a link that friends open on
   their phones to install the app.
4. iPhone, only with an Apple Developer account: register friends' iPhones (`eas device:create`) and
   make an internal iOS build, or use TestFlight. Without the membership: let iPhone users try it on
   your own phone in person.
5. Fixes without a new build: `eas update --channel preview --message "…"`; phones get it at the next
   start.
6. "Send feedback": David makes a Google Form and sets its link as `EXPO_PUBLIC_FEEDBACK_URL` for the
   preview build.
7. `docs/testers.md`: a short message to friends in English and Armenian: how to install, what to try,
   how to send feedback.

Done when:

- [ ] A friend installs the app from the link and finishes a lesson.
- [ ] An update David publishes reaches that phone after a restart.

### Task 1.10 — Armenian lesson drafts (content)

**Docs:** content-format ("Writing lessons"), `content/glossary-hy.md` · **Decisions:** D17, D30, D32

What to build:

1. For each English lesson in level 1, write `content/courses/simple-bible/hy/level-1/<same id>.json`:
   the same IDs, types and order, natural Eastern Armenian, terms from the glossary, the same passage,
   `status: "draft"`, `meta.author: "AI draft, to be checked by David"`.
2. Don't translate word for word; keep sentences simple. Never quote Scripture; summarise.
3. Run `npm run bundle:content` and `npm run validate:content`.

Done when:

- [ ] The validator passes, and the Armenian UI shows Armenian lessons without the "Not translated
      yet" badge.
- [ ] David has read and corrected every Armenian lesson and changed `meta.author` to show it.

## Check on your phone (end of step)

1. Fresh install in Armenian: onboarding, lesson 1 with one wrong answer, Complete, Home.
2. The same in English, with dark mode and the largest text size.
3. Airplane mode: everything works except "Read the passage", which needs the internet.
4. Close the app, restart the phone: progress, minutes and streak are still there.
5. Next day: the streak stays until the day ends; meeting the goal makes it 2.
6. A draft lesson shows "Draft" in your build and is hidden in a production-channel build.

## Gates before Step 2

- **Gate 1, friends:** give the app to at least six friends. After a week, at least one in three is
  still doing lessons. If not, ask why, fix the two most common reasons, and try again.
- **Gate 2, testers and pastors:** four of five people who have never seen the app finish a lesson
  without help (watch them, don't help), and at least two reviewers (pastors, priests or Bible
  teachers) agree to keep reviewing lessons.
- Write what you learned as new D entries in `docs/decisions.md` or as new tasks before Step 2.

## Your work during this step (not for the agent)

- Edit the five English lessons and check every claim against the passage.
- Correct the Armenian drafts from Task 1.10.
- Find two reviewers and agree how they review (a shared document or printed lessons).
- Invite friends for Gate 1; plan the Gate 2 sessions.

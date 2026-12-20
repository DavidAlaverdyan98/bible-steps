# Step 3 — Core learning

> **Built.** Where this differs, docs/decisions.md wins.

**In short:** all five exercise types, more courses, Practice with the review queue, a shared daily
goal across courses, gentle reminders, lessons downloaded as packs, and a full polish pass.

**Roadmap:** Phase 6, Core learning (Jun 28 – Nov 14 2027).

## Goal

The app a learner can use every day for months: several courses, mistakes that come back in
Practice until they stick, a reminder when the goal isn't met, and new levels that arrive without an
app update.

## Done when

- A tester uses the app daily for two weeks with two courses and Practice, partly offline, in
  Armenian, without hitting a bug.
- New lesson levels reach phones as packs without a new build.
- Every screen passes the accessibility checklist in both languages.

## In this step

Rules: R2, R3, R5–R7, R9, R15 (all types), R16 (review queue), R17–R24. Decisions: D8, D14, D15,
D17, D32, D33, D36–D38. Docs: screens (S05, S07, S14–S17), design, architecture, content-format.

## Not in this step

Friends, challenges and push (Step 4) · analytics, crash reports, store release (Step 5).

## Before you start (you)

- Write (or have the AI draft) level 1 of Deeper Bible and Apologetics, at least five lessons each,
  using all five exercise types; get them reviewed.
- Write level 2 of Simple Bible to test downloadable packs.
- Decide the Armenian words for "streak", "grace day" and "Practice" with your reviewers
  (`content/glossary-hy.md`).
- **The hero (before Task 3.10):** done Dec 11, 2026: the App lamp, drawn in `docs/hero/` (D36). It is
  built in code; no Rive file is needed.
- **Sounds (before Task 3.11):** collect short sound effects you may use in an app (CC0 or bought).

## How to run a task

```text
Do Task 3.N from steps/03-core-learning.md. Read AGENTS.md first. Plan, then wait for my OK.
```

## Tasks

### Task 3.1 — Match pairs, put events in order, fill the gap

**Docs:** screens (S07), design · **Rules:** R15 · **Decisions:** D33

What to build:

1. `MatchPairs`: two columns; tap a left item, then its partner on the right; matched pairs lock; a
   wrong pair is shown briefly, then cleared. Screen readers: pick a left item, then choose its partner
   from a list.
2. `OrderEvents`: the items shuffled (never in the right order first); tap them in order to build the
   sequence; tap a placed item to take it back. No dragging (easier for everyone, accessible).
3. `FillGap`: the sentence with a visible gap and a word bank of 2–4 options; the chosen word fills the
   gap.
4. All three feed `grade()` and the same feedback sheet; the right answer is shown on a wrong answer
   (D26). Add them to the component gallery with fake samples.
5. Tests for each: right path, wrong path, screen-reader labels.

Done when:

- [ ] A lesson using all five types works in both languages, with VoiceOver and TalkBack.

### Task 3.2 — Course catalog and several courses

**Docs:** screens (S02, S04, S05, S14) · **Rules:** R2, R3, R5, R6 · **Decisions:** D16

What to build:

1. A Courses tab (S14): every course with its description, levels and your progress; Add, Continue,
   Remove from my courses (progress kept, R5). No limit on active courses (R6); none is locked (R3).
2. A course screen `course/[courseId]` with its path (S05); Home shows the suggested course's path
   and a way to switch course.
3. `supabase/functions/enrollment/`: add, pause or remove a course; `sync` returns every course's
   state. Local preview first, server confirms.
4. Onboarding S02 now lists every course.

Done when:

- [ ] Adding, removing and re-adding a course keeps its progress, on both phones.

### Task 3.3 — One daily goal across courses

**Docs:** screens (S04) · **Rules:** R7, R9 · **Decisions:** D14

What to build:

1. `splitGoal(goalMinutes, activeCourses)` and `suggestCourse(activeCourses, todayByCourse)` in
   `src/domain/dailyGoal.ts`, tests first: even split, remainder to the most recently added course;
   suggestion = least progress today, ties to the most recently added.
2. Home shows the suggested course first and the split as a hint ("about 4 min of Simple Bible
   today"). The streak still uses only the overall total.

Done when:

- [ ] Tests named R7, R9 and D14 pass; Home shows the suggestion with two and three courses.

### Task 3.4 — Review queue and Practice ★

**Docs:** screens (S15), architecture · **Rules:** R16–R20 · **Decisions:** D8, D15, D17

What to build:

1. `src/domain/review.ts`, tests first: an exercise enters the queue at level 1, due tomorrow, the
   first time it is wrong in a lesson; Practice moves it up a level when right and back to 1 when
   wrong; intervals 1, 3, 7, 14, 30 days; `dueItems` weakest first, then earliest due; `practiceSize`
   and `practiceMinutes` per D8.
2. Server: a migration for `review_items` (RLS, pgTAP tests); `sync` updates review items from lesson
   results and Practice answers (`practiceAnswers`), checks Practice with D10's rules, and returns
   `reviewDueToday`. Removed exercises' items are deleted (D17).
3. Phone: Practice (S15) builds a session from due items across active courses, using the existing
   exercise components and feedback; it ends with a short summary and saves one `practice` result.
4. Home shows "Practice · N due" only when items are due (R20: today's count, never the total).

Done when:

- [ ] Wrong answers come back in Practice the next day; right answers there push them further out.
- [ ] Practice minutes count toward the goal and the streak on the server.

### Task 3.5 — Lessons downloaded as packs ★

**Docs:** architecture ("Content pipeline"), content-format · **Rules:** R22–R24 · **Decisions:**
D17, D27, D32

What to build:

1. `scripts/build-packs.ts`: one JSON pack per course, language and level (levels 2+), plus
   `manifest.json` with versions and sha256 hashes. Production packs include approved lessons only.
2. Upload to a public Supabase Storage bucket `content` (`npm run packs:upload -- --target dev|prod`,
   run by David, with the secret key from `.env.server.local`). `catalog:publish` runs with it.
3. `src/content/packs.ts`: when online, check the manifest; download newer packs with expo-file-system;
   verify the hash; replace the old pack only after the new one is complete; keep the old pack if
   anything fails (R24). The loader merges bundled level 1 with downloaded levels.
4. A locked level that isn't downloaded yet says so and downloads when online.

Done when:

- [ ] Level 2 of Simple Bible appears on both phones without a new build and works in airplane mode.
- [ ] A broken download (test with a wrong hash) leaves the old pack working.

### Task 3.6 — Gentle reminders

**Docs:** screens (S10, S17), architecture ("Notifications") · **Rules:** R21

What to build:

1. `src/domain/reminders.ts`: `reminderSchedule(now, settings, goalMetToday)` → the next seven
   reminder times (tests across midnight and daylight-saving changes).
2. `src/lib/notifications.ts` with expo-notifications: schedule them, cancel today's when the goal is
   met, reschedule when the app opens; Android channel "Reminders".
3. S17 asks once, after the first lesson on the second day; Me gets Reminders on/off and the time
   (default 19:00).
4. Kind words in both languages, for example "A few minutes with the Bible today?" Never guilt.

Done when:

- [ ] With the goal unmet, exactly one reminder arrives at the set time; with the goal met, none.

### Task 3.7 — Level and course complete

**Docs:** screens (S16)

What to build:

1. After the last lesson of a level: a calm "Level complete" screen that says what the next level is
   about.
2. After the last lesson of a course: "Course complete" with the date, a simple certificate card that
   can be shared as an image (react-native-view-shot and expo-sharing; no sacred imagery), and other
   courses to try.

Done when:

- [ ] Both screens appear once, at the right moment, in both languages.

### Task 3.8 — Armenian and English, complete

**Decisions:** D30, D32

What to build:

1. A script lists every UI string missing in `hy` or `en` and every `TODO-HY`; fix them all.
2. Plurals with i18next (`one` and `other`) for minutes, days and items; dates and numbers formatted
   with `Intl` for `hy-AM` and `en`.
3. A report for David listing every Armenian string added since Step 1, grouped by screen, for his
   review.

Done when:

- [ ] `npm run validate:content` passes on the production channel (no placeholders), and David has
      checked the Armenian strings.

### Task 3.9 — Polish, accessibility and speed

**Docs:** design ("Accessibility checklist"), architecture ("Performance budgets")

What to build:

1. A device checklist (`docs/checklists/step-3-device.md`) covering every screen added since Step 1:
   largest text, dark mode, screen readers, reduce motion, airplane mode, two courses, Practice,
   reminders, pack download.
2. Measure start time and exercise transitions on the cheap Android phone; fix anything over budget.
3. Fix every issue David reports, one commit each.

Done when:

- [ ] The checklist is green on both phones.

### Task 3.10 — The animated hero

**Docs:** design ("The hero", "Motion"), `docs/hero/HERO-SPEC.md` · **Decisions:** D36, D37

What to build:

1. The App lamp in code (react-native-svg + Reanimated, not Rive): the groups of the drawings in
   `docs/hero/` as components in `src/ui/hero/`, with the same coordinates so the parts line up.
   The same `<Hero mood size say />`; reactions only from `src/lib/moments.ts`.
2. The eight moods and their motions, the blink, and the flame sized by the streak (formula in
   HERO-SPEC.md), every size change with a spring. When a lesson adds a streak day, the Complete
   screen's hero grows the flame from the old size to the new one.
3. Reduce motion: still poses and cross-fades only. Below 64 px, no extras. The loops rest while
   the hero's screen is not in view or the app is in the background.
4. Moods for moments: a right answer is `happy`; `cheer` only for completions (lesson, goal, level,
   course).
5. Check every moment in the hero table of `docs/design.md` on the phone: right mood, right line,
   right size, nothing covered. Measure on the cheap Android phone: the hero must not push the lesson
   screens over the performance budgets.
6. Later, if wanted: the hero in the app icon and the splash screen (O1).
7. `@rive-app/react-native` and `react-native-nitro-modules` are removed (done Dec 11, 2026).

Done when:

- [ ] The hero appears in every moment of the table on the phone, and no screen changed for it
      except to pass its mood.
- [ ] With reduce motion on, the hero shows still poses.

### Task 3.11 — Sounds and the game-feel pass

**Docs:** design ("Motion", "Sound", "Haptics") · **Decisions:** D37, D38

What to build:

1. expo-audio: load the sounds from `assets/sounds/` once and play them only from
   `src/lib/moments.ts`; a "Sound effects" switch in Me (on by default); follow the phone's silent
   switch.
2. Go through every moment in the Motion table on both phones and tune timing, springs and haptics
   so the app feels quick and alive. Nothing may delay the Continue button by more than one second.
3. Level complete: the milestone stone lights up and the hero jumps.
4. `assets/sounds/LICENSES.md` lists each sound and its licence.

Done when:

- [ ] Every moment has its motion, haptic and sound, and each can be turned off (reduce motion, Sound
      effects).
- [ ] The lesson screens stay within the performance budgets on the cheap Android phone.

## Gate before Step 4

- One or two testers use the app every day for two weeks with two courses and Practice, in Armenian,
  and report no blocking bug.
- The reviewer found no blockers in a review of the whole step.

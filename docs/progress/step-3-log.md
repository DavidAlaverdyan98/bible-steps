# Step 3 log

NEXT: Task 3.5 ★ (plan approved together with 3.4; build it)

## Tasks

- [x] 3.1 Match pairs, put events in order, fill the gap
- [x] 3.2 Course catalog and several courses
- [x] 3.3 One daily goal across courses
- [x] 3.4 Review queue and Practice ★
- [ ] 3.5 Lessons downloaded as packs ★
- [ ] 3.6 Gentle reminders
- [ ] 3.7 Level and course complete
- [ ] 3.8 Armenian and English, complete
- [ ] 3.9 Polish, accessibility and speed
- [ ] 3.10 The animated hero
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

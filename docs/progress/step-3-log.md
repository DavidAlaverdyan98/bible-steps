# Step 3 log

NEXT: Task 3.3

## Tasks

- [x] 3.1 Match pairs, put events in order, fill the gap
- [x] 3.2 Course catalog and several courses
- [ ] 3.3 One daily goal across courses
- [ ] 3.4 Review queue and Practice ★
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

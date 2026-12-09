# Step 3 log

NEXT: Task 3.2

## Tasks

- [x] 3.1 Match pairs, put events in order, fill the gap
- [ ] 3.2 Course catalog and several courses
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

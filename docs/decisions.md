# Decisions

The rules in `docs/product.md` leave some questions open. An AI agent would quietly guess them
differently in different files, which is how streak and anti-cheating bugs are born. Each entry
below fixes one reading.

Status: `DEFAULT` (proposed, David hasn't confirmed it yet) · `CONFIRMED` · `CHANGED` (David edited
it). Agents treat every entry as binding, whatever its status. A decision that isn't here: stop and
ask, then add it as a new `D` entry in the same change, with the date and the task that raised it.

## Time and days

**D1 — The daily goal lives on the server too** · `DEFAULT`
`profiles.daily_goal_minutes` (5/10/15/20). The phone changes it through `update-profile`. A change
applies to today at once (it is the user's own target, not a way to cheat), and
`daily_activity.goal_minutes` keeps the goal that applied on each day.

**D2 — What a day is** · `DEFAULT`
A day is a calendar date (`LocalDate`, `YYYY-MM-DD`) in the time zone saved on the server, starting
at local midnight. The phone's clock and time zone are never trusted for official results. Before
Step 2 there is no server, so the phone uses its own time zone and stores each result's local date.

**D3 — Time zone changes (R13, R32)** · `DEFAULT`
- The phone reports its IANA time zone on every sync. The server saves it only if the last change was
  more than 24 hours ago; otherwise it keeps the old one and returns it.
- Every change is recorded in `time_zone_changes`.
- The date on which a change takes effect is **protected**: if nothing was finished that day, it
  is not a missed day (D71). At most one protected date per 7 days.

## Streak

**D4 — The streak is a replay, not a counter** · `DEFAULT`
The official streak is the output of a pure function that replays the daily records (and protected
dates) from the first active date up to today in the user's time zone. The `streaks` table only
caches that output and is rewritten after every accepted result, so late results and goal changes
can never leave the streak inconsistent. Replaying 2,000 days must take under 5 ms.

**D5 — Missed days and grace days (R11)** · `CHANGED` (Dec 15, 2026: replaced by D71)
Only one part stays: today is never a missed day until it has ended. There are no grace days.

**D6 — Earning grace days (R12)** · `CHANGED` (Dec 15, 2026: replaced by D71)
Removed with R12: no grace days are earned or held.

**D71 — A streak day is one finished lesson or Practice (R10, R11, R19, R21)** · `CONFIRMED` (Dec 15, 2026, David)
- **What counts.** A day (D2) counts when the user finished at least one lesson or Practice session
  on it; each such day adds 1. A repeated lesson counts (D9). The daily goal plays no part: it
  stays a personal target (the ring and the goal-met moment, R7, R8).
- **Practice counts.** A finished Practice session is a streak day too, as R19 promised: real study
  between courses or on a review backlog keeps the streak. (Practice checks before Step 4: O14.)
- **Only accepted results.** On the server a day counts only with an `accepted` result. A
  `progress_only` result (too fast, over the hourly limit, `too_long`, or older than 48 hours, D11,
  D12, R31) and a `rejected` one add no streak day. The phone's preview counts unsent results and
  skips those the server didn't accept, or won't (too fast or over the hourly limit, D93).
- **A missed day ends it.** A day with nothing finished sets the streak to 0. There are no grace
  days: none are earned, held or used, and the hero's flame has no "dimmer" look (D36).
- **Travel still protects (R13).** A protected date (D3, D50) is still not a missed day, at most
  once per 7 days.
- **Reminders (R21, D66).** Today's reminder is skipped once a lesson or Practice was finished today,
  not when the goal is met.
- **Storage.** `daily_activity.sessions` counts each day's accepted sessions (1 or more is a streak
  day); it is a count, not `minutes > 0`, because a result may have 0 minutes. `goal_met` stays for
  the goal. `streaks.grace_days` is always 0 and `streaks.last_goal_date` holds the last streak
  day; a later migration drops and renames them, once every function writes the new way. Until
  then `sync` recounts `sessions` for a user's days still at 0 before each replay, which repairs
  rows a pre-D71 `sync` wrote between the migration and the new functions. The sync
  reply still sends `streak.graceDays: 0` for phones from before this change, and each day's
  `sessions`. A phone snapshot without `sessions` reads it as 1 if the day had minutes.
- **Existing streaks.** Each user's streak is replayed with this rule at their next sync, so it may
  go up (days under the goal now count) or down (a day a grace day covered now ends it).

## Minutes and results

**D7 — Minutes come from the server's catalog** · `DEFAULT`
For lessons the server uses `est_minutes` from its own `lessons_catalog`, never a number sent by the
phone. The phone uses the same number from its lesson file for the preview.

**D8 — Practice minutes and size (R19)** · `DEFAULT`
One Practice item counts as 20 seconds: minutes for a Practice session = ceil(items answered / 3).
Session size = minutes left in today's goal × 3 items (at least 6, at most 30), weakest first, then
earliest due date. If the goal is already met, a Practice session has 6 items.

**D9 — Repeating a finished lesson** · `DEFAULT`
Allowed from the lesson path. A repeat adds minutes to today's total (it is real study) but adds no
challenge points (R39) and changes no unlocks. It still has to pass the R30 checks to count.

**D10 — The R30 checks, exactly** · `DEFAULT` (duration changed Dec 25, 2026, David: 15 s → 5 s, D93; clock rule `CONFIRMED` Dec 31, 2026, David)
- *Unlocked:* the lesson's position is at or before the user's current position in that course (D16).
- *Duration:* `finished_at − started_at ≥ 5 s × exerciseCount`, where exerciseCount is the number of
  distinct exercises in the lesson (repeats at the end don't count).
- *Rate:* at most 10 accepted lesson results with `finished_at` in the 60 minutes before this one.
- *Practice:* at least 5 s per item, at most 10 accepted Practice sessions per hour, and at most 30
  items (D8); a bigger session is `progress_only` with the flag `too_long`.
- *Clock:* a wrong phone clock never loses a result (changed Dec 31, 2026, David; audit issue 8).
  A `finished_at` after the server's time (a phone set fast) is moved back to the server's time,
  and `started_at` moves by the same amount, so the session keeps its length and the duration
  check still applies. The result is then judged normally and stored with these times, so a resend
  returns the same verdict and counts once (D13). More than 5 minutes ahead adds the review flag
  `future_clock` (R33), which never blocks. A slow clock can't be told from a session done
  offline: its times stay as sent (R31's 48 hours apply). The phone never deletes a result because
  of its time: a server older than this change that still rejects one with only `future_clock` or
  `invalid_time` gets it held like an unreadable one (D101), never dropped
  (`refusedForTimeOnly` in `src/domain/syncOrder.ts`).
All thresholds live in `src/domain/config.ts`.

**D11 — What "not accepted" means (R30 versus R33)** · `DEFAULT`
R30 says "accepts only if", R33 says "flag, don't block". Reading:
- Lesson **not unlocked** (or unknown, D46) → `rejected`: nothing is saved except the flagged
  row; the phone rolls back its preview.
- Duration or rate check fails, or a Practice session is over 30 items (`too_long`, D8, D10) →
  `progress_only`: completion, unlocks and review items are kept; no minutes, streak days or
  challenge points; the row is flagged.
- Everything passes → `accepted`.

**D12 — The 48-hour window (R31)** · `DEFAULT`
Measured on the server as `received_at − finished_at`. Within 48 hours the result counts for the
`LocalDate` of `finished_at` in the user's saved time zone, and the streak is replayed (D4). Older
than 48 hours → `progress_only`, not flagged (being offline is normal).

**D13 — Each result is counted once** · `DEFAULT`
Every result carries a `client_result_id` (UUID v4, made on the phone when the session finishes).
`(user_id, client_result_id)` is unique on the server. Sending the same result again returns the
first verdict and never counts twice.

## Courses, lessons and review

**D14 — The daily goal split (R7) is a suggestion** · `DEFAULT`
The per-course split is shown as guidance ("about 4 min of Simple Bible today"). The goal and the
official total use only the overall total (the streak uses neither, D71). Remainder minutes go to
the most recently *added* course.

**D15 — Review items (R16–R18)** · `DEFAULT`
- An exercise enters the review queue at level 1, due tomorrow, the first time it is answered wrong
  in a lesson. If it is already in the queue, a wrong answer in a lesson sets it back to level 1.
- Only Practice moves items up a level; correct answers in lessons don't change levels.
- Level 5 + correct stays at level 5, due again in 30 days.
- Due dates are `LocalDate`s in the saved time zone. "Due today" means `due_date ≤ today`.

**D16 — Unlocks (R4)** · `DEFAULT`
Lessons are ordered by (level, position). Finishing lesson N with status `accepted` or
`progress_only` unlocks N+1; finishing the last lesson of a level unlocks the first lesson of the
next level. `course_enrollment.current_lesson_id` points at the highest unlocked lesson.

**D17 — Content IDs never change** · `DEFAULT`
Lesson IDs and exercise IDs are permanent. An exercise whose meaning changes gets a new ID. When an
exercise is removed, its review items are deleted at the next sync. Each language uses the same
lesson ID (`sb-1-01` in `hy` and in `en`).

**D26 — Wrong answers inside a lesson (R16)** · `DEFAULT` (changed from the old kit)
A wrong answer shows the right answer and the explanation at once (the explanation names the answer
anyway). The exercise then comes back at the end of the lesson. Wrong again: it comes back once more.
After that second repeat it is not repeated again, whatever the answer. `mistakes` = all wrong
answers; `exerciseCount` = distinct exercises.

**D32 — Lesson language** · `DEFAULT`
Lessons appear in the app language. If a lesson has no version in that language yet, development and
preview builds show the other language with a "Not translated yet" badge. In the production channel
every approved lesson must exist in every app language (`hy`, `en` and `ru`, D99); the validator
fails otherwise.

**D33 — Order of answer options** · `DEFAULT`
Multiple-choice and fill-the-gap options are shuffled each time the exercise is shown (the random
function is passed in, so tests are repeatable). True/false always shows True, then False. Grading
always uses the index in the lesson file.

**D39 — Approved in every language** · `CONFIRMED` (Dec 8, 2026; every language since D99)
Reading of D32 and validator rule 6. In the production channel, a lesson that is `approved` in one
language needs an `approved` version in every other app language too; a draft or missing version
there is a validator error. So Armenian, English and Russian users always see the same path.

**D40 — The goal before the first goal choice** · `CONFIRMED` (Dec 8, 2026)
For a day before the earliest entry in the goal history, the earliest goal applies; with no history at
all, the default (10 minutes). A goal change applies from the day it was made (D1).

**D41 — Lessons added later (D16)** · `CONFIRMED` (Dec 8, 2026; in force again since D98, Dec 29, 2026)
Every lesson up to the one after the highest finished lesson is unlocked. Unlocked lessons that aren't
finished show as current, and "Continue" opens the first of them, so a lesson inserted by a content
update is not skipped.

**D42 — Lesson progress bar (D26)** · `CONFIRMED` (Dec 8, 2026)
"Done" is the number of answers checked so far; the total is the number of exercises plus the
repeats added so far.

**D43 — Damaged data on the phone (D31)** · `CONFIRMED` (Dec 9, 2026)
Saved data is checked when the app starts. A saved result that fails the check is dropped and the
others are kept; only the number dropped is logged, never the content. Settings are checked field
by field: a damaged field goes back to its default and the other fields are kept (David, Dec 9,
2026). If the saved settings can't be read at all, the app starts with default settings instead of
crashing.

**D44 — A bad optional setting never stops the app** · `CONFIRMED` (Dec 9, 2026)
After the first preview build closed on start, David asked that no startup check except D27's
crash the app. A missing or bad `EXPO_PUBLIC_FEEDBACK_URL` (not an `https://` link) hides
"Send feedback" and logs a warning that names the variable, never its value. An unknown
`EXPO_PUBLIC_CONTENT_CHANNEL` is still a startup error (D27). A course with no visible lessons
(production before any lesson is approved) shows "The first lessons of this course are on their
way" on Home instead of "all done".

**D45 — The `late` flag (D12)** · `CONFIRMED` (Dec 9, 2026)
A result older than 48 hours gets `late` in its verdict's flags, so the phone can say why it added no
minutes. `late` is not a review flag: `sync` doesn't store it in `lesson_results.flags`, so the
developer review shows only suspicious results (`flagsForReview` in `src/domain/serverChecks.ts`).

**D46 — A lesson the server's catalog doesn't know** · `CONFIRMED` (Dec 9, 2026)
A lesson result whose lesson isn't in the server's catalog for its course is `rejected` with the flag
`unknown_lesson` (not `locked`), so a publishing mistake doesn't look like cheating in the review.
The phone rolls back its preview. To avoid it, the catalog is published before a build or content
pack ships its lessons (Task 6.4 and the release steps).

**D47 — A course with no enrollment yet (D16, D41)** · `CONFIRMED` (Dec 9, 2026)
The server finds the unlocked lessons from the course's catalog order and the user's completed
lessons, as the phone does (D41). With nothing completed, only the first lesson (level 1, position 1)
is unlocked.

**D48 — A batch is judged oldest first** · `CONFIRMED` (Dec 9, 2026)
`sync` judges a batch in `finished_at` order. Each lesson judged `accepted` or `progress_only` counts
as completed, and unlocks the next one, before the next result is judged. Each `accepted` result
counts toward the hourly limit of the results after it. So a tester's offline history of several
lessons uploads correctly after sign-up (`judgeBatch` in `src/domain/serverChecks.ts`).

**D49 — Official days use each result's stored date (D12)** · `CONFIRMED` (Dec 9, 2026)
The official day records are built from each result's `local_date`, fixed when it was judged. They
are never recomputed in the current time zone, so travelling later doesn't move old results to
other days.

**D50 — Protected dates in the replay (D3)** · `CONFIRMED` (Dec 9, 2026)
The protected date of a time zone change is today's date in the new zone when the change is saved.
The first time zone saved has none (there is no streak yet). The streak replay enforces "at most one
per 7 days": a protected date less than 7 days after the last one it applied counts as an ordinary
day. A protected date while the streak is 0 has nothing to protect and doesn't start the 7 days.

**D51 — The hourly limit counts the result itself (R30, D10)** · `CONFIRMED` (Dec 9, 2026)
R30 is the rule: no more than 10 lessons in the past hour, this one included. So a lesson is
`progress_only` with `rate_limit` when 10 accepted lessons already finished in the 60 minutes up to
its own finish time (inclusive); the 11th in an hour is flagged. D10's "at most 10 … before this
one" is read this way. Practice works the same with its own limit. Lessons accepted *after* this one
finished never count toward its limit (an offline result arriving late).

**D52 — A result with an unreadable time** · `CONFIRMED` (Dec 9, 2026; changed Dec 31, 2026, D10)
A result whose start or finish time can't be read is judged on its own with the server's time as
both times: `progress_only` with the review flag `invalid_time` (completion and unlock count,
no minutes, streak day or challenge point), dated today in the saved time zone. Before Dec 31, 2026
it was `rejected`, which deleted the lesson on the phone. A locked or unknown lesson is still
`rejected`, with `invalid_time` among its flags. The rest of its batch is judged
normally, and the phone gets a verdict, so it stops sending it. Only an unreadable server time or
saved time zone stops the whole batch.

**D53 — The goal of a day first recorded late (D1, D40)** · `CONFIRMED` (Dec 9, 2026)
When `sync` builds a `daily_activity` row for a day that had none (a result uploaded late), the goal
is that of the nearest earlier recorded day (D40's `goalFor` over the existing rows), or the current
goal when there is none. Days that already have a row keep their own goal; today always uses the
current goal (D1). To keep "the nearest earlier day" right, `update-profile` writes the new goal into
today's `daily_activity` row (creating it with 0 minutes if needed) whenever the goal changes
(Task 2.6).

**D54 — Storing a result with an unreadable time (D52)** · `CONFIRMED` (Dec 9, 2026)
Its row in `lesson_results` gets `received_at` as both start and finish time and the review flag
`invalid_time`, so it stays in the developer review and a resend returns the same verdict (D13).

**D55 — How the Edge Functions are tested** · `CONFIRMED` (Dec 9, 2026)
Deno comes from the `deno` npm package (a devDependency, pinned), so `npm run functions:test` works
on any PC. Function tests run against the local Supabase (Docker) with an injected clock, never a
fake database, plus one end-to-end test over HTTP through `supabase functions serve` with a real
user token. The functions connect to Postgres directly, which bypasses RLS, so every SQL statement
filters by the user ID taken from the verified token. One small pool (at most 3 connections) per
function instance, never one per request.

**D89 — Bible names and terms in Armenian lessons** · `CONFIRMED` (Dec 20, 2026, David)
Bible names and terms in Armenian lessons follow the New Etchmiadzin translation, the Armenian
version "Read the passage" opens (O4, D25), so the lesson and the passage use the same words. The
reviewer confirms each term once in `content/glossary-hy.md` ("Bible terms to confirm"), and later
lessons use the confirmed form. Where that translation's word would confuse readers (for example
Passover and Easter), the reviewer chooses and the glossary notes it.

**D94 — The 500-lesson import replaces the first 50 lessons; their results are retired, not deleted (R4, R29, D16, D64)** · `CONFIRMED` (Dec 26, 2026, David)
The first 50 draft lessons (25 IDs in hy and en: Simple Bible levels 1–3, Deeper Bible levels 1–2)
were replaced by 500 new draft lessons (levels 1–50 of both courses, each in hy and en) that reuse
their IDs. Old progress is cleared without touching streaks, minutes, challenge points, accounts,
lamps or purchases:
- **Retired ID.** A lesson result with one of those 25 IDs and 6 or more exercises (every old lesson
  had 6 or 7, every new one has 5) keeps everything but its lesson ID, which becomes `<id>.old`
  (`sb-1-01.old`), on the phone and on the server alike, so sync never brings the old ID back or
  makes a double (results are matched by `clientResultId`, D13). The rule is
  `src/domain/retiredLessons.ts`.
- **Effect.** Retired results still count for minutes, streak days, challenge points and the
  "lessons finished" total on Me, but never mark a new lesson done or unlock one: the new
  `sb-1-01` starts as not done. Their Practice items go (the exercises no longer exist).
- **Once only.** The phone does it when it loads data saved by an older build (progress store
  version 2, server snapshot version 2). The server does it with
  `supabase/scripts/retire-old-lessons.sql`, which backs up the rows it changes in `admin.d94_*`
  tables and does nothing on a second run. It is a script, not a migration, so it never reaches
  production, which never showed the old draft lessons.
- **Order on a cloud project:** the script, then the new catalog and packs, then the new build.
  A result of an old lesson that was still unsent when the new build arrived is refused by the
  server as an unknown lesson (D11): open the old build online and let it sync first.

**D95 — "Show all levels": a development-build switch to check every lesson (R4, S05, D69)** · `CONFIRMED` (Dec 26, 2026, David)
The road shows only the current level (S05), so checking 500 lessons would mean playing through
them. Development builds get a switch for that; everyone else keeps the road as designed:
- **Where.** Me → Settings, with the other development tools (D87). Off at every start, never
  saved. Only a development build (`__DEV__`) on the development channel shows it.
- **Never in other builds.** `src/features/dev/allLevels.tsx` is swapped by Metro for an empty
  twin on every channel but development (as D69, D81), and `check:release-bundle` fails if its
  marker appears in a preview or production bundle.
- **On.** Every level of every downloaded course shows on the road, in the app language. Locked
  lessons open from their stone in **test mode**: a "Test mode" badge on the intro and the Complete
  screen, and finishing saves no result, so no progress, minutes, streak, Practice items,
  challenge points, level reveal or sync. Unlocked lessons play and save as normal.
- **Off.** The road is exactly the designed one.

**D96 — People of the Bible, and when a lesson is open (R4, R14, R23, R29; replaced D41)** · `REPLACED by D98` (Dec 29, 2026; was `CONFIRMED` the same day)
*Replaced:* people now have their own lessons (D98), so no lesson is shared with a course and none of
this is needed: D41 applies again, and the `people_lessons` table, the mark rule and
`completedLessonIds` were removed before reaching a cloud project. The old text, for the record:
People of the Bible (`content/people.json`, 36 people) lists existing lessons of Simple Bible and
Deeper Bible per person, in story order. Lessons are never copied: a lesson is the same lesson
wherever it is played.
- **A person's list.** The first lesson is always open; each next one opens once the one before it
  is done. Only lessons known in that place count (on the phone, the lessons this build shows,
  approved ones in production, R23; on the server, the catalog), and a person with none is hidden.
- **A course road.** A lesson is open if it is done, if every lesson before it in the course is
  done, or if it is at or before the course's mark (below). A lesson done from a person's page
  shows as done on the road but opens nothing after it; the road goes on from the first lesson
  that isn't done. Done lessons can always be repeated (D9).
- **Accepted.** A result is accepted if its lesson is open in its course or in at least one
  person's list. One rule in `src/domain` (`unlock.ts`, `people.ts`, used by `serverChecks.ts`)
  serves the phone and `sync`. A batch is judged in the order the lessons were finished (D48),
  and the phone sends unsent results oldest first, so an offline chain is never refused.
- **Done everywhere, counted once.** Minutes, streak days and challenge points count exactly as
  before; a lesson done again is a repeat (D9) wherever it is played.
- **Practice.** A mistake in a person's lesson joins its course's review queue (R16) and is in
  Practice even if the user hasn't added that course (or removed it). It is due, counted and
  repeated like any other item; the course is never added for the user. One rule,
  `practiceItems` in `src/domain/review.ts`, serves the phone and `sync`'s `reviewDueToday`.
  (Added Dec 29, 2026, David.)
- **A person starting with a course's first lesson.** A brand-new user whose very first lesson is
  that one, played from the person's page, gets that course added (D47): the server can't tell
  where a lesson was played. Accepted for now; `validate:content` warns about such a person.
- **The mark ("kept open up to").** `course_enrollment.current_lesson_id` (D16). `sync` stores the
  later of the stored mark and the first lesson not done, so it only moves forward past done
  lessons and never back. Every lesson up to it stays open. **This keeps D41's case:** if an update
  adds a lesson in the middle, the new lesson is open and offered next (it is the first lesson not
  done), and nobody loses a lesson they had open. The phone uses the mark from the last server state
  it saved, so it works offline; a reinstall or a new phone gets it at the first sync.
- **Old marks (D94).** A mark on one of the 50 replaced lessons counts only once the lesson right
  before it is done again, so a mark set by retired progress never opens the new lessons. Check a
  project with `supabase/scripts/d96-old-marks.sql` (read-only).
- **Courses.** A lesson from a person's page never adds its course to the user's courses (R5, R7):
  `sync` creates a course's row only for a user's very first lesson played on its road (D47). The
  sync reply's new `state.completedLessonIds` lists every lesson done in any course, so the phone
  keeps them after pruning (D60); older apps ignore it.
- **Screens (S26, S27).** A folder on the Courses tab opens the people list; a person's page shows
  their lessons as the list rule says, plus a lesson its course road already opens. The lesson
  screen plays a lesson its road or any person's list opens. A lesson in a level not downloaded
  yet keeps its place in the chain and says it downloads when online, so the phone waits for it
  as the server does. Logos are objects drawn in code, one per person, never a face.
- **Server data.** `people_lessons` (`person_id`, `position`, `lesson_id`), written only by
  `catalog:publish` after the lessons, with only the lessons published to that target. No client
  can read or write it. `validate:content` checks people.json: every lesson exists in hy and en,
  every related person exists, nothing appears twice, names and subtitles in hy and en with no
  digits (R14).
- **Order on a cloud project** (David runs each; this repo's Supabase settings are
  `supabase/config.jsonc`, where every function has `verify_jwt: false` because each checks the
  sign-in itself with `getClaims` in `_shared/auth.ts`):
  1. `npx supabase db push --remote` (the migration; `--remote`, or it goes to the local database);
  2. `npm run catalog:publish -- --target dev` (or `prod`);
  3. `npx supabase functions deploy sync --no-verify-jwt` and
     `npx supabase functions deploy enrollment --no-verify-jwt`;
  4. the app update.


**D98 — People of the Bible is its own course (R2–R7, R14, R16–R20, R22, R23, R29; replaces D96)** · `CONFIRMED` (Dec 29, 2026, David)
Every person has their own lessons; nothing is taken from Simple Bible or Deeper Bible.
- **The course.** `bible-people`, code `pp` (`PEOPLE_COURSE_ID` in `src/domain/config.ts`). Each
  person is one level, level = `order` in `content/people.json`; lessons are `pp-<order>-<nn>`, in
  the usual format, hy and en. A person's `lessons` are exactly their level's lessons, in order.
- **Only through its folder.** The course is never in the course list, onboarding, the road, Home's
  course, "My courses" or course suggestions: `getCourses` leaves it out (`getCourse` still finds
  it), the phone never adds it from the server's courses, and `enrollment` refuses to add it.
  The server keeps its `course_enrollment` row like any course's (created by `sync`, D47), which
  carries its done lessons to the phone.
- **Unlocking.** In each person the first lesson is open and the next opens once the one before it
  is done; people never lock each other (`levelLessonStates` / `courseLessonStates` in
  `src/domain/unlock.ts`, used by the phone and by `serverChecks.ts`). Every other course keeps
  D41 exactly. A lesson added to a person later is next, and the person is no longer "Finished".
- **Counting.** Minutes, streak, challenge points and repeats (D9) count as in any course; finishing
  a lesson here changes nothing in other courses. Practice always includes this course's items
  (`practiceItems` in `src/domain/review.ts`, on the phone and in `sync`'s `reviewDueToday`).
- **Downloads (changed by D108).** Only the first lesson per hero ships in the app. Production
  shows approved lessons only and hides people without any.
- **Finishing a person.** After their last lesson: their name as the title, "You finished this
  story." (hy «Դուք ավարտեցիք այս պատմությունը։», which needs no case ending or quotation marks
  for any name), their logo, the lessons done, and up to three unfinished related people to read next, else the next unfinished
  person in the list. No level text and nothing "opened"; no extra points or lamps. In the list and
  on the page a "Finished" mark with a full bar; every lesson can be repeated.
- **People without lessons.** A person whose `lessons` in `people.json` is empty is hidden
  everywhere: the list, the folder count, related people and suggestions. So the app works while
  Adam and Eve (level 1) has none, and a person appears with no code change once
  an import gives them lessons.
- **Checks.** `validate:content`: every `pp-` lesson belongs to exactly one person, no person uses an
  `sb-` or `db-` lesson, each person's lessons are their level's in order, in hy and en. Screen
  tests use sample people; one test file also checks the real content, whatever it holds.
- **Import.** Each zip from the writer holds everything so far (`content/courses/bible-people/**`
  and `people.json`). `npm run people:import -- <zip>` checks it (nothing else may be in it; every
  lesson sits where it says; `people.json` matches), replaces that folder and `content/people.json`
  as a whole, copies lesson text unchanged, then runs `bundle:content` and `validate:content`.
  On any problem nothing changes. (Dec 29, 2026, David.)
- **Server.** No migration and no new table: `lessons_catalog` already has each lesson's level and
  position. `sync` and `enrollment` are as on main apart from the points above.

**D107 — Users see "Bible Heroes"; its folder card (D98, D99, S14, S26)** · `CONFIRMED` (Dec 30, 2026, David; renumbered from D99 on merge with Russian)
- **Name.** Everywhere users see or hear it (the card, S26's title, screen readers, any S16 title):
  "Bible Heroes" / «Աստվածաշնչի հերոսներ» / «Герои Библии»; card text "Follow one hero's story,
  lesson by lesson." / «Հետևեք մեկ հերոսի պատմությանը՝ դաս առ դաս։» / «Проживите историю одного
  героя, урок за уроком.»; count "36 heroes" (en "1 hero") / «36 հերոս» / «36 героев».
  The section's other texts say "hero" for "person" too. The name comes only from the `people.*`
  strings, never from `course.json`, so an import (D98) can't change it back. Internal names stay:
  `bible-people`, `pp-` IDs, `people.json`, the `people` routes and string keys.
- **Card.** Laid out like a course card: the stripe, a course-sized tile holding four logos two by
  two (David, Noah, Moses, Mary; one without lessons in this build is replaced by the next person
  after them who has lessons: `src/features/people/folderPeople.ts`), title and text at the course
  cards' left edge, the count, and an "Open" button as wide as its text, like "Add course". A tap
  anywhere on the card opens S26; screen readers hear its heading and one button.
- **Place.** Between "My courses" and "Add a course", since it isn't a course to add.

## Accounts

**D18 — Lessons before an account (R25)** · `DEFAULT` (widened Dec 31, 2026 by D104)
Lessons are saved on the phone without a user. Right after sign-up they are synced under the new
account, with the normal checks, including the 48-hour window (D12) apart from D104's exception for
a new account. Since D104 this covers every lesson made without an account, not only the first.

**D22 — Minimum age** · `DEFAULT`
`MIN_ACCOUNT_AGE = 16` in config, with an age confirmation at sign-up, until the legal check (O7) sets
the real value.

**D34 — When sign-up is required** · `CHANGED` (Jan 1, 2027, by D106; Dec 31, 2026, by D104; originally Dec 9, 2026)
Since D106 the app never opens sign-up by itself: the start page offers it (with "Continue as a
guest"), and the weekly Home card reminds a guest. Lessons, Practice and the streak work without an
account. (Until D106, S11 opened after the first lesson's Complete screen, with "Not now" since
D104; before D104 the second lesson needed an account, O6.)

**D56 — Nonce checks at sign-in (R25)** · `CONFIRMED` (Dec 9, 2026)
Apple sign-in uses a nonce: Apple gets its SHA-256 hash, Supabase the raw value. The free Google
sign-in library can't pass a nonce, so the Google provider has "Skip nonce check" on (Google only).
The token's signature, audience and expiry are still checked; only replay protection is lost for
Google.

**D57 — Terms version (R27)** · `CONFIRMED` (Dec 9, 2026)
`TERMS_VERSION = '2026-12-09'` in `src/domain/config.ts`. `update-profile` stores it with the
acceptance time. When the profile's version differs (a new version, or no consent yet), the app shows
the three checkboxes again at the next start before anything syncs.

**D58 — Cancelling consent after sign-in (R25, R28)** · `CONFIRMED` (Dec 9, 2026)
Someone who signs in through "I already have an account" but has no consent yet sees the checkboxes;
Cancel deletes that new account with `delete-account` (built in Task 2.6; Task 2.8 adds the Delete
account screen) and signs out. For an existing account with an old terms version, Cancel only signs
out. A new account takes this phone's goal and language; an account that already exists keeps its
own, and the phone takes them at sign-in.

**D59 — Sign-out with unsynced results** · `CONFIRMED` (Dec 9, 2026)
Sign-out first tries one sync. If results are still pending afterwards, the app says how many and
offers "Cancel" or "Sign out and lose them". Sign-out then clears this phone's data.

**D60 — The phone's preview after sign-in (R29)** · `CONFIRMED` (Dec 9, 2026)
Signed in, Home and Complete show the last official snapshot plus the results not yet judged
(`local` or `pending`). Minutes: the official minutes of the day plus the unsent ones. Streak: carried
on from the official streak with the same replay as the server: the snapshot's `today` counts if it
had an accepted session, otherwise it is replayed with the unsent results; a later day counts if it
has an unsent result; a day missed since the snapshot ends the streak (D71). An unsent result from before the
snapshot's day only adds minutes to that day, never a streak day, until the server answers (rare: a
lesson finished while a sync was running just before midnight). The preview also doesn't know when
the server last used a protected date (D50), so in the rare case of two time-zone changes within 7
days it may keep a streak the server then corrects. Finished lessons are the server's
list plus those on the phone. Synced results older than 60 days are pruned on the phone; unsent ones
never are.

**D61 — Saving, said quietly** · `CHANGED` (Dec 31, 2026, by D100; originally Dec 9, 2026)
Signed in, Complete says "Saving…" while a sync runs, "Saved" once the server judged the result, and
"Will save when you're online" otherwise (D100: only when the phone has no network); without an account it says nothing. A `rejected` result is
removed from progress (D11) with a small note (lesson ID, date, flags; the last 20). Only Me → Sync
status mentions it ("1 lesson couldn't be saved"); Home and Complete say nothing. Sign-out clears the
notes.

**D62 — Network listener for sync and packs** · `CHANGED` (Dec 18, 2026: turned back on; originally off Dec 9, 2026)
Originally disabled while the Step 2 development build lacked `expo-network`. Current builds
include `expo-network`, so `src/data/syncSources.ts` wires
`Network.addNetworkStateListener(whenBack(run))` back in for both sync and pack updates. The
backoff timer, foreground trigger, lesson-finish trigger, pull-to-refresh and Me → Sync now remain
in place as well.

**D63 — When a phone's account is gone (R28)** · `CONFIRMED` (Dec 9, 2026)
When the server no longer knows a phone's session (the account was deleted on another phone, or
the session was revoked), the phone ends that account at the next start as at sign-out. Only the
server's answer that the session no longer exists counts (codes such as `refresh_token_not_found`
or `session_not_found`, in `src/api/sessionErrors.ts`); offline, a rate limit or an odd reply
change nothing at that start. But when the token has already expired, auth-js drops the stored
session after any refresh error other than a network one, so the next start finds no session and
ends the account anyway; the kept unsent lessons (below) limit the harm, as they are sent when the
same user signs in again. Ending the account: the account, the official snapshot, the judged lesson
results, the settings and the native sign-in go, and the app returns to S01. Judged results go
because they are never sent again, so a new account would refuse the next lessons as `locked`.
Unsent results stay, stored with the user ID they were made under (`owner`):

- After a later sign-in by the same user, they are sent as usual.
- Another user never sees or sends them. After that sign-in, S11 asks "There are N unsaved lessons
  from another account on this phone. Delete them?"; yes deletes them; "Keep" leaves them unsent
  and hidden, and the next sign-in asks again.
- Lessons made before any sign-up have no owner and still go to the first account (D18).
- A deleted account never comes back: signing in again with the same Apple or Google account makes
  a new user ID, so its kept lessons count as another account's (R28).

Cancel on the checkboxes for new terms (D57, D58) clears the phone as at sign-out, and like
sign-out it first asks "N lessons are not saved yet… Sign out and lose them" when it would lose
unsent lessons (D59). Only Cancel on a
brand-new account (D58) keeps the lessons made before it. Sign-out (D59) and deleting the account
(R28) clear everything, other accounts' lessons included.

**D64 — The review queue on the phone (R16–R20, D17, D60)** · `CONFIRMED` (Dec 10, 2026)
The server keeps the official queue (`review_items`); the phone needs the items to start
Practice offline, so `sync` sends them, incrementally:

- Each change to a user's item (added, moved, deleted) takes the user's next change number
  (`rev`). The phone sends the last number it has as `reviewCursor`. Without one (first sync,
  or after sign-out), or with one the server never gave, the reply has the whole queue
  (`full: true`); otherwise only the items changed after the cursor and the IDs of deleted ones.
  A deleted item's row stays on the server, marked `deleted`, so a phone that missed the change
  still hears about it.
- The phone shows the official queue plus its results not judged yet, applied in the order they
  were finished, with the same `src/domain/review.ts` code (as D60 does for minutes). Without an
  account the queue comes from the phone's own results.
- Results `accepted` or `progress_only` change the queue; `rejected` ones don't (D11). A
  lesson's wrong IDs count only if they belong to that lesson, once its list is published.
- **Exercise lists (D17).** `lessons_catalog.exercise_ids` lists each lesson's exercises, written
  by `catalog:publish`. An item is deleted when its lesson leaves the catalog, or when its lesson
  has a list and no lesson lists the exercise. Rows published before the column have `'{}'` and
  delete nothing until the next publish.
- **Practice's course.** A session can mix courses, but a result names one: the course with the
  most items in the session; ties go to the first item's course.
- **Practice asks each item once** (no repeats at the end, unlike D26); its result lists one answer
  per item (`practiceAnswers`, as many as `exerciseCount`, each ID once, checked by `sync`).
  An answer moves only an item due that day (R19); one already moved (e.g. practised on the other
  phone first) stays as it is. A due item whose
  exercise isn't on the phone (its lesson not downloaded) is skipped and stays due.
- **Due today** (R20) counts items of active courses only; a removed course's items stay queued.

**D65 — Lesson packs on the phone (R22, R24)** · `CONFIRMED` (Dec 10, 2026: the storage; the rest `DEFAULT`)
- **No expo-file-system** (it has native code and would need a new development build). Each pack's
  text is kept under its own key in the phone's SQLite key-value store
  (`pack:<course>/<lang>/<level>@<sha256>`), outside any persisted Zustand store. The list of
  installed packs (`packs:installed`) and the last manifest (`packs:manifest`) are kept apart.
- **Checked before use.** A download counts only if its sha256 (expo-crypto) matches the manifest
  and it parses as the pack the manifest names. It is saved under its new key first; then the
  installed list points at it; then the old pack's key is removed. Any failure on the way leaves the
  old pack in use (R24).
- **Where.** For free packs only (D108), the public Storage bucket `content` of the app's own Supabase project
  (`<EXPO_PUBLIC_SUPABASE_URL>/storage/v1/object/public/content/packs/manifest.json`), so no new
  setting is needed. A pack's file name carries its hash, so it never changes and may be cached for
  a long time; the manifest is cached for a minute and uploaded last.
- **When.** At start (the installed packs first, offline), each time the app comes to the front
  and when the network comes back (once D62's listener exists); no account needed. A pack damaged
  on the phone downloads again; a pack the manifest no longer lists is removed (R23). Every pack in the manifest is downloaded (packs are small), so a level
  is there in airplane mode even before the user reaches it.
- **Titles.** `course.json` ships inside the app, so the manifest carries each level's title; a
  level in the manifest but not on the phone yet says "This level downloads when you're online."
- **Order of publishing.** `packs:upload` runs `catalog:publish` first, so the server knows a
  lesson before any phone can download it (D46).

**D66 — Gentle reminders (R21)** · `CONFIRMED` (Dec 10, 2026)
- **Local only.** The phone schedules one-off reminders for the next 7 days at the chosen time
  (default 19:00, local wall clock), at most one per local day. Today's is skipped once a lesson or
  Practice was finished today (D71; by the same results Home counts) or once the time has passed. They are rescheduled at start,
  when the app comes to the front, after each lesson or Practice, when the server's numbers arrive,
  and when the goal, the language or the reminder settings change. If the app isn't opened for a
  week, the reminders run out; the next opening schedules them again.
- **Inexact.** No `SCHEDULE_EXACT_ALARM` or `USE_EXACT_ALARM`: Android may deliver a reminder a few
  minutes late, which is fine.
- **Clock changes.** A reminder keeps its wall-clock time across daylight-saving changes; a time
  the clock skips comes an hour later, a time that happens twice comes the first time.
- **S17** is offered once, on the Complete screen of a lesson (not Practice) when this phone has
  finished lessons on two or more local days. Yes asks the system permission; reminders turn on only
  if it is given. Not now (or back) turns nothing on and S17 never comes back; Me → Reminders can
  turn them on later.
- **Me → Reminders:** on/off and a time chosen from every 30 minutes, 06:00–22:30 (no native time
  picker). If the phone blocks notifications, Me says so and opens the phone's settings.
- **Stays on the phone.** The reminder settings are not sent to the server (R26) and are cleared at
  sign-out with the other settings (D59).
- **Kind words, a different line each day** (by date, no randomness); never guilt. Tapping a
  reminder opens Home, unless a lesson, Practice, onboarding or sign-up is open, so nothing in
  progress is lost.
- **Android:** channel "Reminders" (named in the app's language); a white-on-transparent
  placeholder icon (`assets/images/notification-icon.png`) tinted with primary `#1C7ED6`; the final
  icon comes with the hero (O12).

**D67 — Level and course complete (S16)** · `CONFIRMED` (Dec 10, 2026)
- **When.** After the Complete screen of a lesson that is finished for the first time and that
  finishes its level: "Level N complete". If it also finishes the course: "Course complete" instead
  (not both). The course is complete when every level it has is on the phone and done; a level
  listed only in the pack manifest (not downloaded yet) keeps it open (R22).
- **Once, with nothing saved.** "Done before" is read from this phone's results and the server's
  snapshot, so repeating the last lesson, or finishing it on a second phone after the first, shows
  nothing. Two phones finishing it offline at the same time may each show it once.
- **Level complete:** the hero cheers (a big moment, D36, changed Dec 11, 2026) with its line, a
  tick, the course and level, and the next level with its `about` sentence (or "This level
  downloads when you're online."). No confetti.
- **Course complete is the celebration:** confetti, the date (the lesson's local date, written out
  with `Intl` for `hy-AM` and `en`), a certificate card and "Other courses to try" with Add.
- **The certificate** shows the app's name, "Course complete", the course title and the date in gold.
  No person's name (the app holds none, R26) and no sacred imagery. Share captures it as a PNG
  (react-native-view-shot) and opens the phone's share sheet (expo-sharing); the app sends nothing
  itself. expo-sharing's config plugin is not used: it is only for receiving shares.
- **Content:** each level in `course.json` may have `about` (`hy` and `en`, one sentence, checked like
  other texts); the pack manifest carries it with the title.

**D68 — Plurals, numbers, dates and times (Task 3.8)** · `CONFIRMED` (Dec 10, 2026)
- **Plurals.** `count` is used only for real plurals: every key with `{{count}}` has `_one` and
  `_other` forms in both languages (Armenian has the same two categories; its noun usually stays
  singular after a number, so both forms are often the same). A number shown after a label
  ("Minutes today: 3") uses a named placeholder instead.
- **Numbers** in strings use i18next's built-in `{{name, number}}` (`Intl.NumberFormat` in the
  current language). The placeholders that hold numbers are listed in `scripts/strings.ts`.
- **Dates and times** go through `src/i18n/format.ts`, with the locale `hy-AM` or `en`. English
  shows a 12-hour clock ("7:00 PM"), Armenian a 24-hour clock ("19:00"). Reminder times are still
  stored as `HH:MM`.
- **Armenian endings** (Dec 26, 2026, David). An ending is joined with a hyphen only after a
  number, a time, a price or a Latin word ("5-ից", "19:00-ին", "Google Play-ում", "@ani-ին"). After
  an Armenian word it is part of the word, so the string holds the whole word: "Learning since"
  takes the month from `me.sinceMonth` ("2026 թ․ դեկտեմբերից", never "դեկտեմբեր-ից"). A test
  (`src/i18n/armenianEndings.test.ts`) checks every Armenian string.
- **`npm run check:strings`** (part of `verify`) fails on a key missing in either language, an
  empty string, `TODO-HY`, placeholders that differ, an Armenian string with no Armenian letters
  (except a short list of names and layouts), a `{{count}}` without plural forms, or a number
  placeholder without `, number`.
- **`npm run strings:report`** rewrites `docs/progress/hy-review.md`: every Armenian string new or
  changed since `step-1-done`, grouped by screen, keeping each row's status while its Armenian is
  unchanged.

**D69 — The test course (development channel only)** · `CONFIRMED` (Dec 10, 2026)
- **What.** `content/courses/test-course/`, titled "TEST – do not ship" (code `tst`): one level,
  two short lessons in `hy` and `en` with placeholder exercises (one of each type) and no Bible
  text. It exists so two courses can be tested on a phone before the real second course is written.
- **Only on the development channel.** `npm run bundle:content` puts it in its own file,
  `src/content/generated/devBundled.ts`. `metro.config.js` swaps that file for an empty twin
  (`devBundled.empty.ts`) whenever `EXPO_PUBLIC_CONTENT_CHANNEL` is not exactly `development`
  (unset counts as production, as in D30), so preview and store bundles don't contain it. The
  loader adds it only on the development channel, as a second lock.
- **Never in production data.** `validate:content` and `catalog:publish` see it only on the
  development channel (`catalog:publish -- --target dev` and `local` include it, so a signed-in
  phone can add it; `prod` never does). Packs never include it, on any target, because preview
  builds read the dev project's packs too.
- **Checks.** `validate:content` fails on a preview or production run if `bundled.ts` imports the
  test course or the Metro rule would bundle it; the validator itself fails if test-course files
  reach a non-development channel; Jest tests cover the Metro rule and the loader (both in
  `verify`). `npm run check:release-bundle` exports the real Android bundle for preview and
  production and fails if the test course is in it (run it before every preview or store build;
  it takes about a minute).
- **Before the store.** Delete the folder once real second courses exist; nothing else depends on
  it.

**D70 — The speed readout (Task 3.9)** · `CONFIRMED` (Dec 10, 2026)
- `src/lib/speed.ts` measures app start → Home (from React Native's own launch mark when the phone
  reports it, else from the moment the app's code starts) and Continue → next exercise (last and
  slowest), against the budgets in `docs/architecture.md`. It only measures, keeps the numbers in
  memory and sends nothing.
- A "Speed" card on Me shows them on every channel except production, so it works in
  `--no-dev --minify` runs and preview builds; store builds never show it.

## Friends and challenges

**D19 — Usernames (R37)** · `DEFAULT`
3–20 characters from `a–z 0–9 _ .`, unique ignoring case, not starting or ending with `.`. Checked
against an offensive-word list (English, Eastern Armenian, Russian, and Latin spellings of Armenian
and Russian words) and a reserved list (admin, support, official, church names, the app's name).

**D74 — Username rules and profile editing (R26, R37, D19)** · `CONFIRMED` (Dec 15, 2026, David, Task 4.1)
- **Case & dots:** Usernames accept `A–Z` as well as `a–z`, preserving the typed letter case for display
  while Postgres `citext` enforces case-insensitive uniqueness. Consecutive dots (`..`) are rejected
  under the `dots` rule alongside leading and trailing `.`.
- **Pre-selected avatar:** On S18's first-time setup, the first preset avatar (`sunrise`) is
  pre-selected so the user can tap Save once their username is valid, or pick any of the 16.
- **Editing later:** Signed-in users can change their username or avatar any time via Me → Profile
  (`/profile/edit`); the same filter and uniqueness checks run on the server.

**D83 — Christian profile symbols (R26, D74, my-list 2)** · `CONFIRMED` (Dec 18, 2026, David)
The 16 presets are simple symbols drawn in code. Crosses are allowed. No depictions of Jesus,
saints or people. The original IDs remain stable for stored profiles, including `sunrise` for
the default dove. The translated labels name the new symbols. The picture is round and is shown
without a frame on every screen (Dec 26, 2026, David); with no picture yet, Me shows a round
frame of the same size.

**D20 — Invites (R34)** · `DEFAULT`
Invite link `https://<domain>/i/<code>` (universal link and Android app link), with the fallback
`biblesteps://invite/<code>`. A code works for 7 days and up to 5 uses, and its owner can revoke it.
Opening it creates a friend request that the inviter still has to accept.

**D21 — Challenge points (R38–R40)** · `DEFAULT`
1 point per accepted first completion of a lesson, 1 point per accepted Practice session, counted
only for results finished between `starts_at` and `ends_at` and after the member joined. The window
is 7 × 24 hours from creation. The creator invites accepted friends only; 2–5 members including the
creator. A user can be in at most 3 active challenges.

**D75 — Social tables, invites, cascades and `get_friends()` (R28, R34–R36, D20, D24, D71)** · `CONFIRMED` (Dec 15, 2026, David, Task 4.2)
- **`get_friends()` fields (R35):** Returns only `(friend_id, username, avatar_id, current_streak, active_course_ids)` and nothing else. `friend_id` is included as an opaque row identifier for friend actions (remove, block, report, invite to challenge), since usernames can change (D74, R37); every action is re-checked on the server. No user-ID parameter (uses `auth.uid()`), `SECURITY DEFINER` with `search_path = ''`, execute revoked from `public`/`anon` and granted only to `authenticated`, hiding users blocked in either direction.
- **Friend's `current_streak` (D71):** Read from the `streaks` cache (`current`, `last_goal_date`) and decayed to `0` when the friend has missed an unprotected day in their saved time zone (`profiles.time_zone`, fallback `UTC`), respecting D5 (today not ended) and D3/D50 (at most one protected travel day per 7 days).
- **`friendships`:** Stored once per pair via `PK (user_a, user_b)` with `user_a < user_b`, `requested_by in (user_a, user_b)`, and `status in ('pending', 'accepted')` (`responded_at` null while `pending`, non-null when `accepted`). Opening an invite sets `requested_by = opener` so the inviter must accept (R34, D20). Declining, cancelling, removing, or blocking deletes the row; therefore the `friends` Edge Function (Task 4.3) must rate-limit requests so a user cannot re-request the same person repeatedly after a decline.
- **`invites`:** Primary key is a UUID `id` (for revoking without returning the token) plus a unique 64-char lowercase hex SHA-256 `token_hash` (never the raw code), with `expires_at > created_at`, `uses`, `max_uses` (1–5), and `revoked_at`.
- **Account deletion (R28, `docs/privacy.md`):** `friendships`, `invites`, `challenge_members`, `push_tokens`, and `blocks_reports.target_id` cascade on `auth.users` delete. `blocks_reports.reporter_id` is `ON DELETE SET NULL`, paired with a `BEFORE DELETE ON auth.users` trigger that deletes `kind = 'block'` rows first and a check requiring `reporter_id is not null` for blocks — so blocks disappear with either account while reports outlive a deleted reporter with `reporter_id = null`. `challenges.created_by` is `ON DELETE SET NULL` so a creator deleting their account disappears from `challenge_members` while the challenge continues for remaining members.

**D76 — Friends rate limits, directional cooldowns and invite preview (R34, R36, D20, D75)** · `CONFIRMED` (Dec 15, 2026, David, Task 4.3)
- **Hourly limits per user:** at most 20 friend requests per hour (`send_request` + `open_invite`), at most 20 searches per hour (`search` + `preview_invite`), and at most 10 reports per hour (`report`), persisted in Postgres (`social_rate_events`, server-only, pruned on write, cascaded on account delete; reports counted from `blocks_reports`). Search and request misses/blocks still count toward the hourly limit to prevent probing.
- **Directional cooldowns after decline or cancel:** after B declines A's request, A cannot request B again (by search or invite) for **7 days**; after A cancels their own request to B, A cannot request B again for **24 hours**. Cooldowns apply only from A to B — B can always request A. Cooldown denials return the same generic `429 rate_limited` code as hourly limits.
- **Invite preview (`preview_invite`):** returns only the inviter's `username` and `avatarId` (no user ID, streak, or courses) for S22, rate-limited like `search`. Both `preview_invite` and `open_invite` return the same generic `404 invite_invalid` error for unknown, revoked, expired, used-up, or blocked cases so nothing leaks.

**D77 — Friends screens, invite links and the domain (R34–R36, D20, D59, D75, D76)** · `CONFIRMED` (Dec 15, 2026, David, Task 4.4)
- **One place for the domain:** `INVITE_DOMAIN` in `src/config/inviteDomain.ts` (placeholder `biblesteps.example` until O10). `app.config.ts` reads it for the iOS associated domain (`applinks:<domain>`) and the Android intent filter (`https`, `/i/`, `autoVerify`); the app reads it to build and recognise links. It replaces the planned `EXPO_PUBLIC_INVITE_DOMAIN`: the domain isn't secret and is the same for every build, so a committed constant is one place instead of four. Changing it is native config, so it needs new builds (D72).
- **Incoming links:** `src/app/+native-intent.tsx` turns `https://<domain>/i/<code>` and `biblesteps://invite/<code>` into the route `/invite/<code>` (S22). Only https links on our domain and codes matching the friends function's pattern (`[A-Za-z0-9_-]{1,64}`) count; every other link passes through unchanged.
- **Reusing the invite:** the server shows a code only once (only its hash is stored, D75), so the phone keeps the last invite it made (`friends.invite.v1` in the key-value store, with the account's user ID) and shares it again until less than an hour of its 7 days is left. "Make a new link" revokes it and makes another. Another account on the phone never reuses it, and signing out deletes it.
- **Signed-out invitees:** every friends call needs an account, so S22 can't name the inviter before sign-up: it says "A friend invited you" and offers Sign up / Sign in. The code is remembered in memory; when sign-up finishes, the app returns to S22, which asks for a username first (S18) if there is none, then shows the inviter and "Send friend request".
- **Read-only lists:** `get_friend_requests()` (pending only, both directions, with the other person's `user_id`, `username`, `avatar_id` and `direction`) and `get_blocked_users()` (only people the caller blocked, never who blocked the caller) follow `get_friends()`: no user-ID parameter, `SECURITY DEFINER` with `search_path = ''`, execute for `authenticated` only, blocked users hidden in both directions.
- **Nothing about friends is saved on the phone:** S19's list lives in memory and is reloaded each time the tab comes into view; offline, the tab says so. S21 shows the friend from that list and makes no call of its own. Another account (or none) clears the list (D59).
- **Report:** a reason from the fixed list (offensive username, spam, other) and an optional note of at most 200 characters, trimmed; an empty note isn't sent.
- **Challenges on S19** wait for Task 4.5.

**D78 — Challenges: points, the week, membership and blocks (R26, R28, R29, R31, R36, R38, R39, D4, D9–D13, D21, D38, D71, D75, D76)** · `CONFIRMED` (Dec 15, 2026, David, Task 4.5)
- **What earns a point (R39, D21, closes O14 for challenges).** A result earns 1 point only if the server marked it `accepted`. A lesson must also be a first completion: `is_repeat` false, which means a lesson first finished as `progress_only` earns no point when redone. A Practice session must have at least `PRACTICE_MIN_ITEMS` (6) items. A shorter accepted Practice still counts for minutes and the streak (D71), but earns no challenge point. `progress_only` (too fast, over the hourly limit, `too_long`, more than 48 hours late) and `rejected` results earn nothing. The hourly limits (D10) cap a person at 20 points an hour.
- **Recounted, never added up.** On every sync, `sync` recounts the user's points in each joined challenge still counting from their stored results with `memberPoints` (the same idea as D4). A result sent twice (D13) or a batch out of order can't count twice. A member who left keeps the points they had and is no longer recounted.
- **The week is a fixed moment, not anyone's midnight.** `starts_at` is the server's time at creation, and `ends_at` is exactly 7 × 24 hours later (`challengeWindow`). Every member, in any time zone, has the same end moment, and each phone shows it in its own local time. A result counts if it finished at or after `max(starts_at, joined_at)` and before `ends_at`. Results that finished inside the week and arrive within 48 hours (R31) still count, so the end total can grow for 2 days after the end.
- **Target reached once.** `sync` locks the user, then the user's challenge rows in ID order, recounts, and moves `status` from `active` to `completed` the first time the group total reaches the target. Task 4.6 sends its single push on that change. The group total counts members who joined or left; a deleted account's points leave it.
- **Who can be in it.** The creator invites only their accepted friends, re-checked at `create`, `invite` and `join`. Only the creator invites. Size is 2–5 people including the creator: those who joined plus pending invitations, never more than 5. Targets are 10, 20, 30 or 50. A person can be in at most 3 active challenges ("active" means joined and before `ends_at`; reaching the target early frees no slot; pending invitations don't count). This is checked at `create` and `join`. Joining is possible only before `ends_at`. At most 10 creates and invites an hour per user (`social_rate_events`, kind `challenge`); refused attempts count too, so nobody can probe who blocked whom (as D76).
- **Leaving, declining, no removal.** Leaving (or declining an invitation) sets `left`, and that person can't be invited again or rejoin. Their points stay in the group total and they leave the member list. Because it is final, S23 says "Decline" (not "Not now") and asks first. When the creator leaves, pending invitations are cancelled. When the last joined member leaves, the challenge is deleted. There is no "remove member" action.
- **Unfriending.** Challenges already shared go on. An invitation needs a friendship with the creator, so a pending one between the two is cancelled.
- **Blocks (R36).** Once a block exists in either direction, the two can never be put in the same new challenge: `create`, `invite` and `join` refuse it with the same generic error as an invalid invitation (`not_available`), so the block isn't named. Blocking cancels each one's pending invitations to a challenge the other is in. In a challenge both have already joined, both stay in: each is hidden from the other's member list (a hidden creator's name too), and both people's points still count in the total.
- **Account deletion (R28).** The member row is deleted with the account, so that person's points leave the total; a `completed` challenge stays completed. If the creator is deleted, pending invitations are cancelled. A challenge with no joined members left is deleted.
- **What members see.** Members who aren't friends see only each other's username, avatar and contribution, never streak or courses. Each member's opaque `userId` is included only so Block and Report can be used on a co-member from S23 (as with D75's `friend_id`; the friends function re-checks every action). Pending invitations appear only on the creator's S23. An invitation shows who has already joined, so the invitee knows before accepting.
- **No rankings (D38).** Members are sorted by join time (the creator first), each with a small plain number. There are no per-person bars, crowns, "top" or "behind" wording. The end summary speaks about the group only.
- **What the phone shows.** Summaries come from `sync` (`state.challenges`: joined and valid invited challenges, ended ones for 7 days) and from the challenges function. They are kept in memory only, never saved on the phone (D77). As a preview, the phone adds its own unsent results that would count to the user's own contribution (R29), and the next sync corrects it.

**D79 — Challenge push notifications (R26, R28, R40, D24, D59, D66, D78)** · `CONFIRMED` (Dec 16, 2026, David, Task 4.6)
- **Who gets what.** A friend joining sends one notice to the challenge **creator** only, if the creator is still joined and hasn't muted; nobody hears about their own join, and joining twice sends nothing. The target reached (the single `active` → `completed` change of D78) sends one notice to **each joined member** who hasn't muted, including the one whose sync reached it; invited-only members and those who left get nothing. Logic: `src/domain/push.ts`.
- **Generic words, no usernames.** "A friend joined your challenge…" and "Your group reached this week's target…", in the recipient's saved app language (`profiles.ui_language`; none saved → English, the app's fallback). The text passes through Expo and Google, so it names nobody. Tapping opens that challenge (S23), never while a lesson, Practice, onboarding or sign-up is open (as D66).
- **Only after the commit, never retried.** Functions only collect notices in their transaction (in a savepoint: if collecting fails, the join or sync still succeeds without a push). They are sent after the commit (`EdgeRuntime.waitUntil` when available), so a rolled-back join or target never notifies. If Expo can't be reached, that notice is lost; there is no outbox or retry in v1.
- **Tokens.** Asked for once per sign-in, after the user first creates or joins a challenge (never at launch); allowed or not, the challenge flow doesn't ask again (the system shows its dialog only while it still may). Turning Me → Challenge notifications on asks too. The Expo push token is saved through `update-profile` (`pushToken`), which also removes the same token from any other account (under an advisory lock on the token, so two sign-ins can't both keep it), so a phone that changed accounts never gets the old account's notices. It is sent again at app start and after sign-in when it changed or a day has passed (in case the server dropped it). `forgetPushToken` removes the phone's token from every account that holds it. Sign-out sends it first; if that fails (offline) or the session ended elsewhere, the phone keeps the token as `pushToForget` through the reset, and the next account signed in on it forgets it before anything else, without saving it for itself unless offered. Account deletion cascades. Anyone who knew another phone's token could claim or forget it; tokens are never shown or shared, so this is accepted.
- **Dead tokens.** Expo tickets go into the server-only `push_tickets` table (ticket ID, user, token). A send that Expo answers with `DeviceNotRegistered` deletes the token at once; on later sends, receipts of tickets older than 15 minutes are checked (300 at a time), dead tokens deleted, checked tickets removed, and tickets older than 24 hours dropped. D84 adds independent scheduled cleanup for the retention limit.
- **Mute.** Me → Challenge notifications (signed in) saves `profiles.challenge_push_muted` on the server first; if that fails the switch goes back and says so.
- **Credentials.** Android uses FCM V1: the Firebase `google-services.json` comes from the EAS file variable `GOOGLE_SERVICES_JSON` (or a gitignored local file) through `app.config.ts`, and the FCM service-account key is uploaded with `eas credentials`, never into the project. `EXPO_ACCESS_TOKEN` (a Supabase secret) is sent only if enhanced push security is turned on in Expo. **iOS: TODO** until there is an Apple Developer account: add an APNs key with `eas credentials -p ios`; no code changes are needed.

**D80 — Moderation for one person: the admin schema, renames and Contact us (R26, R36, R37, D19, D24, D74, D75)** · `CONFIRMED` (Dec 16, 2026, David, Task 4.7)
- **A schema the API never sees.** The report views (`admin.open_reports`, `admin.repeat_reported`) and the admin functions (`admin.rename_username`, `admin.mark_report_handled`, `admin.username_problem`) live in the `admin` schema, which is not in `config.jsonc`'s `api.schemas`. Schema usage, select, execute and default privileges are revoked from `public`, `anon`, `authenticated` and `service_role`; only `postgres` (the dashboard's SQL editor) uses them. The functions are not `SECURITY DEFINER`: they run with the caller's rights. The views never show who reported. pgTAP (`14_moderation`) proves `anon` and a signed-in user can reach none of it.
- **The same username checks as update-profile.** SQL can't run `checkUsername`, so `admin.username_problem` is a plpgsql copy of it (length in UTF-16 units, characters, dots, then offensive before reserved, with the same number-for-letter, edge-digit, separator and repeated-letter matching). The words come from `admin.username_words`, filled only by generated `*_username_words.sql` migrations (`npm run db:username-words`, from `usernameWords()` in `src/domain/username.ts`); `npm run verify` fails if the newest one differs from `src/domain/data/`. A Deno test gives both copies more than 6,000 names and requires the same answer for each. Uniqueness is the same `citext` unique index. A refused rename changes nothing.
- **The rename notice.** A rename sets `profiles.username_reset_at` (a timestamp, not the old name; the old name is kept nowhere). The user's app reads it with the profile when Friends or Profile opens and shows S18 with a neutral note: "Your username was changed because it didn't follow our community rules. You can choose a new one." Friends stays on S18 until a username is saved. Any successful username save through `update-profile`, even of the name David gave, clears it; S18 runs the same checks as always.
- **Contact us.** Me → Contact us (signed in or not) shows the support address and opens `mailto:` with only the subject "Bible Steps", never the username or user ID. The address is one constant, `SUPPORT_EMAIL` in `src/config/support.ts` (placeholder `support@biblesteps.example` until David gives the real one); it isn't secret and is the same in every build, so it is not an `EXPO_PUBLIC_` variable. It moves from Step 5 to Step 4 because the store rules for user content need it now.
- **How to moderate:** `docs/runbooks/moderation.md`.

**D81 — Local three-account testing and S18 error handling (R25, R27, R37, D19, D27, D69)** · `CONFIRMED` (Dec 17, 2026, David, Task 4.8)
- **Local Supabase over Wi-Fi:** `npm run start:local` (`scripts/start-local.ts`) reads the local stack's demo publishable key from `npx supabase status -o json`, detects the PC's LAN IPv4 address (`--host` override supported), and starts `npx expo start --dev-client --clear` with `EXPO_PUBLIC_SUPABASE_URL=http://<LAN-IP>:54321` without modifying `.env.local`. One development build works against both local Docker Supabase and cloud `bible-steps-dev`.
- **Dev-only local sign-in (Test A / B / C):** S11 offers three local test account buttons (`test-a@local.test`, `test-b@local.test`, `test-c@local.test`) ONLY when four guards all hold: (1) Metro's resolver (`scripts/metro-dev-content.js`) swaps `localTestAccounts.ts` to `localTestAccounts.empty.ts` whenever `EXPO_PUBLIC_CONTENT_CHANNEL !== 'development'` (as D69), (2) `__DEV__`, (3) `env.contentChannel === 'development'`, and (4) `env.supabase.url.startsWith('http://')` (never `https://` cloud projects). `npm run check:release-bundle` fails if `"local.test"` or the fixed local test password appears in any preview or production bundle. Cloud Supabase projects kept Auth → Providers → Email turned **OFF** until D105 (Dec 31, 2026), which turns it on for email sign-in; the Test A/B/C guards are unchanged.
- **S18 error mapping:** `username_taken` maps to `"That username is not available."`; `offline` and server-side username validation codes (`username_not_allowed`, `username_length`, `username_characters`, `username_dots`) keep their specific messages; every other error (`400`, `401`, `403`, `404`, `409` without `username_taken`, `500`, `invalid_reply`, `not_configured`) shows `"Couldn't save, try again."`.

**D82 — Moderation report response time (R36, R37, D80)** · `CONFIRMED` (Dec 18, 2026, David)
Open user reports in `blocks_reports` (read via `admin.open_reports`) are checked **daily**, acted
on within **24 hours** for objectionable content, and never left open more than **7 days**. This
updates `docs/privacy.md` and the Step 6 routine (Task 6.3) to match `docs/runbooks/moderation.md`
and Apple App Store guideline 1.2.

**D84 — Hourly push ticket cleanup (R26, R40, D24, D79)** · `CONFIRMED` (Dec 18, 2026, David)

- Supabase Cron (`pg_cron`) runs a plain SQL delete on `public.push_tickets` at the start of every
  hour in local and hosted databases. It deletes tickets aged 22 hours or more. This leaves room
  for the next hourly run plus one hour of delay before the 24-hour retention limit.
- This is the one narrow exception to D24 for server maintenance. The job runs inside Postgres
  without an Edge Function, HTTP call or application secret. Client access remains denied.
  D79 still checks receipts on later sends and never retries a notification.

## Engineering

**D23 — One copy of the business rules** · `DEFAULT`
`src/domain/` is the only place business rules are written. `scripts/sync-domain.ts` copies it into
`supabase/functions/_shared/domain/` with a "GENERATED – do not edit" header; `npm run verify` fails
if the copies differ. Domain files import each other with `.ts` extensions and import nothing outside
`src/domain/`.

**D24 — All writes go through Edge Functions** · `DEFAULT` (server maintenance exception in D84)
Clients may `SELECT` their own rows (friends' data only through a function). Every insert, update and
delete happens in an Edge Function after validation. No table has a client insert, update or delete
policy.

**D25 — The Bible reader link** · `DEFAULT`
"Read the passage" opens `https://www.bible.com/bible/{versionId}/{BOOK}.{chapter}.{verses}` in the
in-app browser (expo-web-browser), so returning to the lesson is one tap. Version IDs live in
`src/config/reader.ts`: English 111 (NIV), Armenian 2860 (New Etchmiadzin, Eastern Armenian),
Russian 400 (Synodal; its numbering is converted, D99). The reference itself is never shown as text
(R14). See O4.

**D27 — Content channel (R23)** · `CONFIRMED` (Dec 3, 2026)
`EXPO_PUBLIC_CONTENT_CHANNEL` is `development`, `preview` or `production`.
- Not set → `production` (approved lessons only). Forgetting it can only hide drafts, never show them.
- Any other value → a startup error from `src/config/env.ts` that names the variable.
- Developers set `development` in `.env.local`. Build profiles set it explicitly: `preview` builds →
  `preview`, store builds → `production`.
- The production channel's bundle holds only approved lessons (Dec 31, 2026, audit issue 12):
  Metro bundles `src/content/generated/bundledApproved.ts` instead of `bundled.ts`, so no draft text
  ships inside a store build; `npm run check:release-bundle` fails if an unapproved lesson's title
  is in it.

**D28 — One font for all text** · `CHANGED` (Dec 8, 2026; first confirmed Dec 6)
All text uses Noto Sans Armenian, weights 400, 600, 700, 800 and 900; the heavy weights give the game
look. It also contains Latin letters, digits and « » – — …, so mixed Armenian and Latin text never
switches fonts mid-line. It has no Cyrillic, so Russian text uses Noto Sans, the same design, picked
by the letters in the text (D99).

**D29 — Colours: bright and game-like** · `CHANGED` (Dec 8, 2026; replaces the muted indigo of Dec 6)
A bright palette: blue primary buttons (`#1C7ED6`), green, red and gold for results and
celebrations, an orange flame for the streak, white backgrounds, and one colour per course (Simple
Bible green, Deeper Bible blue, Apologetics purple). Fills carry only large bold labels or icons
(3:1); normal text uses text colours (4.5:1); `tokens.test.ts` checks both, in light and dark. Every
colour lives in `src/ui/tokens.ts`. Full palette: `docs/design.md`.

**D30 — No placeholder text in a store build** · `CONFIRMED` (Dec 6, 2026)
`npm run validate:content` fails on any string containing `TODO-HY` or `TODO-RU` (D99) in `content/` or
`src/i18n/locales/` when the channel is `production` (also when the variable is unset). Other
channels allow placeholders. `npm run verify` runs the validator as `development`.

**D31 — Data on the phone** · `DEFAULT`
- Zustand stores persisted in `expo-sqlite/kv-store` (works in Expo Go; no native setup).
- Finished sessions are kept as a list of results (`SessionResult`, see architecture). Progress,
  today's minutes and the streak are computed from that list with `src/domain` functions, the same
  functions the server uses later.
- The lesson in progress is never saved; leaving a lesson discards it.
- Every persisted store has a `version` and a `migrate` function. An app update never wipes data.

**D35 — Development builds from Step 2** · `DEFAULT`
Step 1 runs in Expo Go only: no package that needs native code outside Expo Go. Sign-in with Apple and
Google (Step 2) needs development builds made with EAS; from then on the app runs in its own
development build, not in Expo Go.

**D72 — Runtime version: the fingerprint policy** · `SUPERSEDED` by D90 (Dec 17, 2026)
`app.json` uses `"runtimeVersion": { "policy": "fingerprint" }` (it was `appVersion`). The runtime
version is a hash of everything that shapes the native app: native dependencies, config plugins and
the evaluated app config. An EAS Update only reaches builds with the same
hash, so an update can never reach a build that lacks its native modules (with `appVersion`, an
update made after adding a native package went to older builds and crashed them).
- **Any native change needs a new build.** Adding or upgrading a package with native code, changing
  a config plugin, `app.json` or `app.config.ts` changes the hash: updates made
  after it reach only builds made after it. Builds made before the switch (runtime `1.0.0`) get no
  more updates; testers install a new build once.
- **Same environment for the build and the update.** `app.config.ts` reads
  `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, so the hash depends on it: always publish with
  `--environment` matching the build profile (`preview` for testers, see `docs/sharing.md`).
- **npm scripts are left out** (`fingerprint.config.js`: the default "balanced" preset plus
  `PackageJsonScriptsAll`). No script runs during a build here, so adding or renaming one must not
  cut builds off from updates. If one ever does (`postinstall`, `eas-build-*`), remove that skip.
- **Checking.** EAS shows the runtime version of each build and of each update; they must match.
  Locally, `npx expo-updates runtimeversion:resolve --platform android` (or `ios`) prints it.

**D90 — Runtime version follows the app version; bump it on every native change** · `CONFIRMED` (Dec 17, 2026, David; numbered D74 until Dec 20, 2026, when it was renumbered because D74 is the username rules)
Supersedes D72. EAS builds failed at "Configure expo-updates" with the fingerprint policy (preview
and development profiles), although `runtimeversion:resolve` worked locally. Until that mismatch is
understood, `app.json` is back on `"runtimeVersion": { "policy": "appVersion" }`.
- **Bump the app version whenever native code changes**: a new or upgraded package with native code,
  a config plugin, or a native setting in `app.json` / `app.config.ts` (plugins, `ios`, `android`,
  permissions, icons, splash). Bump `version` in `app.json` in the same change and make new builds;
  updates then reach only builds with that version. JavaScript-only changes keep the version.
- **Version `1.1.0`.** The testers' Step 1 builds are `1.0.0`; their native code is older, so
  updates must never reach them. They install a new build once.
- `fingerprint.config.js` is deleted. If the fingerprint policy comes back, it needs a new decision.

## Game design

**D36 — The hero: the App lamp** · `CONFIRMED` (Dec 11, 2026: the character and code instead of Rive; closes O12)
The hero is the "App lamp" (`docs/hero/HERO-SPEC.md` and the drawings in `docs/hero/`): a small blue
oil lamp with a face, whose flame is the streak. It guides and cheers, with eight moods: idle, wave,
happy, cheer, oops, thinking, reading, sleepy. Screens use it only as `<Hero mood size say />` from
`src/ui/hero/`; reactions come only from `src/lib/moments.ts`.
- **Built in code**, with react-native-svg + Reanimated, not Rive (there is no `.riv` file). Each
  group of the drawings is a component with the same coordinates (viewBox `-10 0 220 215`), drawn in
  its own layer so it can move on its own as a native view transform.
- **Moods for moments:** a right answer is `happy` (a small hop); `cheer` (jump, sparkles, the
  flame flaring) is only for completions: lesson complete, goal met, level complete, course
  complete. `oops` for a wrong answer; `thinking` for Practice and loading.
- **The flame is the streak:** height `14 + 78 × min(1, ln(1 + streak) / ln(101))` (an ember at 0
  days, full from 100); shapes in between are blended from the four streak drawings. The formula
  wins over the drawings: `hero-streak-30.svg` is drawn at height 62 but a 30-day flame is 72
  (David, Dec 11, 2026). The flame always burns at full brightness: the dimmer "grace day" look
  was removed with grace days (D71, Dec 15, 2026). cheer ×1.25 and oops
  ×0.8 with a lean for a moment; sleepy ×0.4 while sleepy. Every size change springs. When a lesson
  adds a streak day, the Complete screen's hero grows the flame from the old size to the new one:
  the first hero on a screen in view after the change does it, once.
- **Reduce motion:** no loops, hops or shakes; still poses, and cross-fades between moods and flame
  sizes. Below 64 px (size `s`) the extras (thought dots, zzz, sparkles, wave lines) are left out.
- **Resting:** the loops (flicker, breathing, blink, reading's eyes) stop while the hero's screen is
  not in view or the app is in the background.
- It is never a person from the Bible, a saint, an angel or Christ, has no religious symbol as its
  body, and resembles no other app's mascot.
- `@rive-app/react-native` and its peer `react-native-nitro-modules` were removed (Dec 11, 2026),
  before the Step 3 development build, so no build carries them.

**D37 — Animation and sound** · `DEFAULT` (Dec 8, 2026)
UI motion, confetti and the hero (D36) use react-native-reanimated (with react-native-svg for the
hero's drawing). Sound effects use
expo-audio (Step 3). Every reaction (haptic, sound, hero mood, confetti) is fired from one module,
`src/lib/moments.ts` (`moments.correct()`, `moments.wrong()`, `moments.lessonComplete()` …), so
adding sounds or the animated hero later changes that module only. Reduce motion and the Sound
effects switch are respected there.

**D38 — Game mechanics in v1** · `DEFAULT` (Dec 8, 2026)
In: the lamp-lit road (S05, replaces stepping stones with David’s approval), the daily goal, the streak (no grace days, D71), celebrations, the hero,
sounds, a "Three in a row!" banner inside a lesson (nothing saved), cooperative challenges. Out:
hearts or lives, gems, coins or a shop, leagues or rankings, and anything that punishes mistakes or
compares people. Adding one of these needs a new decision.

**D73 — Sound effects and celebration priority (Task 3.11, sound files and mapping updated by D91)** · `CONFIRMED` (Dec 15, 2026, David)
- **Format:** six short `.mp3` files in `assets/sounds/` (`tap`, `correct`, `wrong`,
  `lesson-complete`, `streak`, `level-complete`), converted from Kenney's CC0 pack so the same
  files play on both iPhone (`AVPlayer` does not play `.ogg`) and Android (`ExoPlayer`).
- **Silent switch & mixing:** `expo-audio` runs with `playsInSilentMode: false` and
  `interruptionMode: 'mixWithOthers'`, so sounds respect the silent/vibrate switch and never pause
  background music or podcasts. Loaded once at startup and played only through `src/lib/moments.ts`.
- **One sound per screen.** Priority: level/course complete (`level-complete.mp3`, on S16) >
  streak extended (`streak.mp3`, on S09 when the session is the first finished lesson or Practice
  of the day, D71) > goal met (hero cheer + confetti + `lesson-complete.mp3`, no separate sound) >
  lesson complete (`lesson-complete.mp3`).
- **Setting:** `soundEffects` (default `true`) lives in the phone's `settings` store (version 3),
  never sent to the server (R26), and reset at sign-out (D59).

**D85 — The road follows the phone's light or dark setting (S05)** · `CONFIRMED` (Dec 19, 2026, David; replaces "a night road in both themes")
- **Dark mode: night.** Navy sky, stars, gold-lit sand behind the learner, cold blue lamps ahead,
  the rising sun at the level's end ([sketch](sketches/S05-road-night.png)).
- **Light mode: day.** Warm morning sky, soft hills with simple olive trees, sand road lit gold
  behind the learner, pale clay lamps ahead, the sun at the level's end
  ([sketch](sketches/S05-road-day.png)). Each level is one landscape: near green hills for its first
  two lamps, far sandy hills up to the fifth, open sky above. Static artwork, no motion.
- Both palettes live in `roadColors.light` / `roadColors.dark` (`useRoadColors()`), with the same
  contrast rules in `tokens.test.ts`. Home's cards on the scene use the matching theme.

**D86 — All-time totals on Me come from the server (S10, R10, R29)** · `CONFIRMED` (Dec 19, 2026, David)
- The sync reply's `state.totals` carries `lessons` (different lessons finished, a repeat counts
  once; progress-only lessons count, rejected ones don't), `minutes` (the official minutes of every
  `daily_activity` row, not only the 35 days sent), `bestStreak` (the replayed longest streak) and
  `firstDay` (the first day with a session, or null). Computed in `lifetimeTotals` (`src/domain/totals.ts`).
- The phone shows them plus results not sent yet (`previewTotals`). Without an account, every result
  on the phone counts. A server that doesn't send totals yet: lessons and best streak from what is
  known (refused results never count), minutes "–" ("shown after the next sync") and no "Learning
  since" line, never a sum of the recent days.
- "Learning since" is the month of `firstDay`, hidden when there is none. No new data is stored (R26).

**D87 — Me and Settings (S10)** · `CONFIRMED` (Dec 19, 2026, David)
- Me ([night](sketches/S10-me-night.png), [day](sketches/S10-me-day.png)) shows the profile row
  (avatar, @username, "Learning since…", Edit), the streak card (hero, streak, a kind line and this
  week's seven small clay lamps), three stat tiles (lessons, minutes, best streak; D86), My courses
  with progress bars, and three quick rows: Daily goal, Reminders, Language, then "All settings".
- **The week starts on Monday** in both languages. A lamp is lit on a day with a finished lesson
  or Practice (D71); today's lamp is dashed until one is done; later days are faded.
- The gear and "All settings" open a separate Settings screen (`/settings`) with everything Me
  listed before: profile, account (email, sign out, delete account), blocked users, sync status and
  Sync now, language, goal, reminders, challenge notifications, sound effects, feedback, contact us,
  about, reset (not in store builds) and the development tools (development and preview builds).

**D88 — Shared hero sheets (S08, D36, D37, D61, D67)** · `CONFIRMED` (Dec 20, 2026, David)
All app pop-ups use the day and night HeroSheet design. S09, S16 and S22 use the same panel
inside their existing routes. Quiet sync and offline status stays inline. System dialogs stay native.
Safe choices are primary. Only a final destructive action gets a red tint. Slide up in 180 ms
with ease-out, down in 120 ms, instantly with reduced motion. Input never waits for motion.

**D91 — Lamp sounds and reminder delivery (D37, D66, D73, D79, D90)** · `CONFIRMED` (Dec 20, 2026, David)
- Replace D73's six Kenney clips with the 17 original cues in `assets/sounds/`. Production and
  commercial use are documented in `assets/sounds/LICENSES.md`. Keep the silent switch, mixing,
  Sound effects setting and celebration priority. Goal and course completion have distinct sounds.
- A pair, placement, main action and panel opening have their own cues. Feedback and celebrations
  take precedence over the panel. The new level sounds once when revealed on the road.
- Friend acceptance, a friend joining the creator's challenge and a group reaching its target use
  in-app cues on confirmed changes. Keep D79's challenge notification delivery and mute setting.
- Bundle `reminder.wav` for background reminders and bump the app version to `1.1.1` (D90).
  In the foreground the app plays the reminder once. Turning Sound effects off reschedules
  reminders silently. On Android use separate audible and silent channels.

**D92 — Optional support (changes one v1 non-goal)** · `CONFIRMED` (Dec 22, 2026, David; flag removed Dec 31, 2026, see "First release")
People may support Bible Steps monthly or once, through Google Play billing, and Apple in-app
purchase later. Support grants no Bible Heroes access (D108). Monthly supporters get a badge and a
new lamp style each month, the same at every amount. One-time gifts get only a thank-you. The badge
is hidden from others unless the supporter turns it on, and nobody else ever sees an amount.
Collected lamps are kept after cancelling. The app says 'support', never 'donation' or 'charity'.
It was built behind a flag; since Dec 31, 2026 it is a normal part of the app, shown per store
("First release" below). Ads, a shop and coins stay ruled out.
- Built so far: the lamp styles (`src/ui/hero/lampStyles.ts`, colours in `lampStyleColors`,
  patterns in `src/ui/hero/patterns.tsx`; `<Hero lampStyle>`, default `original`) and
  `<SupporterBadge />` (on `/dev/lamps`, and with the flag on next to an active supporter's name
  on Me); My lamps (`/support/lamps`, from Me).
- Each style also has `accent` (thought dots, wave lines) and `zzz` colours: decorative, at least
  2.4:1 on both the day and the night background, as visible as the original lamp's own. The
  inline badge (18 px) grows with the phone's text size, up to 200%.
- (Until Dec 31, 2026 a flag, `SUPPORT_ENABLED`, kept support off; "First release" removed it.)
  Screens read support data only through `SupportSource`
  (`src/features/support/supportSource.ts`), a fake for now with four states: not a supporter,
  supporter, cancelled but still in the paid period (counts as active: badge, plan, "Manage or
  cancel", and the end date in place of the next lamp), and ended (no badge, plan, badge switch or
  next lamp; collected lamps stay and can be chosen; the Support card comes back). Step 4f
  swaps in the real source.
- The way into Support on Me (Dec 26, 2026, David; `src/features/me/SupportCard.tsx`): a card
  right under the profile and streak card, in place of the old "Support Bible Steps" row. It has
  the supporter badge (40 dp, still; Dec 26, 2026, David: the streak card above already shows the
  lamp), "Keep the lamp burning", "Help keep Simple Bible and Deeper Bible free for everyone."
  and a full-width "Support" button with a heart, in the collar gold
  (`supportAction`, its 3D edge `supportActionEdge`, dark text `onSupportAction`). The whole
  card opens Support. Only someone who isn't, or no longer is, a supporter sees it; an active or
  cancelled-but-paid supporter keeps the badge and My lamps instead. With this phone's store
  setting off, no products or payments here (First release), or signed out, nothing shows. No pop-ups, red dots or repeating motion,
  and never in a lesson.
- The chosen lamp is saved on the phone per account (Dec 22, 2026, David): another account on the
  same phone doesn't get it, it is forgotten when the account is deleted, and a saved lamp the
  person hasn't collected shows the original. Every hero wears it for the signed-in user;
  sign-up and onboarding always show the original lamp. No server copy.
- Store setup (Dec 24, 2026, David; `docs/runbooks/support-setup.md`): the purchase library is
  expo-iap, installed in Step 4f on its own branch with the version bump (D90). Google plan changes
  use "Charge at the next billing date"; Apple subscription levels are ordered by price (highest
  first). Each store has its own app switch (`SUPPORT_GOOGLE_ENABLED`, `SUPPORT_APPLE_ENABLED`),
  added with the support screen; both on since the first release. The database stores product and plan IDs only, never
  prices.
- Database (Dec 24, 2026, David; `supabase/migrations/20261224120000_support_purchases.sql`):
  - A paid period gives a lamp only if it starts on or after the end of the last period that gave
    that user a lamp, in either store, so plan changes (an Apple upgrade starts a new period at
    once) and support in both stores never give extra lamps. When every lamp is collected, the
    period is still recorded, with no lamp.
  - A Google plan change links the new row to the old one; only the newest counts. A replaced
    plan is not a refund. A cancelled plan counts until paid-until, a grace period counts, account
    hold and billing retry don't, and a refund ends support at once.
  - Test purchases (Google license testers, Apple sandbox, including App Review) count only where
    `admin.support_settings.count_test_purchases` is on: off by default and in production.
  - Deleting an account deletes its purchases and lamps (R28). It doesn't cancel the store
    subscription: the app warns first (backlog), and Google and Apple keep their own payment
    records.
- Checking purchases (Dec 24, 2026, David; `supabase/functions/_shared/support/`, rules in
  `src/domain/supportPurchase.ts`):
  - Each purchase is tied to our user with the store's own field (Google
    `obfuscatedExternalAccountId`, Apple `appAccountToken`), set to the user's random UUID, never
    an email. A saved purchase keeps its owner; another user is refused. If the account it was tied
    to was deleted while the person kept paying, the next account that restores it gets it. A notice
    for a deleted account (or none) saves nothing and answers OK.
  - Every notice is only a hint: it must prove it comes from the store, then the server asks the
    store for the current state. If saving fails the function answers an error so the store sends
    it again. Pending payments give nothing until paid. Google purchases are acknowledged (also the
    new one after a plan change) and gifts consumed, only after they are saved.
  - Apple's signed data is checked with Apple's own library, pinned at 4.0.0: Apple Root CA G3
    only, online revocation checks on, the bundle ID, the environment and (production) the app's
    Apple ID. Test certificates live only in `supabase/functions/_shared/support/testdata/`.
  - Both stores paid at once: both records are kept, one lamp a month, nothing is cancelled by us;
    `verify-support` returns `otherStores` so the app can stop someone paying twice.
- Support screens (Dec 24, 2026, David; `/support`, `/support/thanks`, rules in
  `src/domain/supportOffers.ts`): every amount shows at once, with no "More amounts": monthly 1,
  3, 5, 10, 50, 100, 300, 500 in two rows of four (3 chosen); once 10, 30, 50, 100, 500, 999.99 in
  two rows of three (30 chosen). Where a price wouldn't fit whole (narrow phone, large text, long
  local prices) the tiles use fewer columns; a price is never cut. The button names the amount; 50
  and above asks once more. "Manage or cancel" opens the subscriptions page of the store the plan
  was bought in as a web link (https://play.google.com/store/account/subscriptions or
  https://apps.apple.com/account/subscriptions), and says so if it can't open. Prices are the store's own text (the tiles drop a zero fraction). The words about
  cancelling name only this phone's store. Support already running through the other store shows
  the plan and where to manage it, with no monthly buy button; in this store another amount changes
  the plan. The thank-you shows only what the support data says (never text from the link). The
  screens open only with the flag and this phone's store switch on and someone signed in, from Me
  (never from a lesson); every other way in, links included, leads back to Me.
- Who sees the badge (Dec 24, 2026, David; `supabase/migrations/20261224130000_support_badge.sql`):
  `profiles.show_supporter_badge`, off by default, saved only through update-profile. Others get one
  boolean, `supporter`, from the server (`get_friends()`, challenge members and creator): true only
  while the person is an active supporter AND the setting is on; otherwise false, with nothing
  saying a badge is hidden. Nobody else can read the amount, plan, dates or purchases, and no
  client can make itself a supporter. The badge shows next to the name in the friends list, friend
  profiles and challenges; people always see their own on Me. When
  support ends the badge goes for everyone and the setting is kept. Older apps ignore the new
  field; the new app reads a missing field as false, and an older server refusing the setting
  puts the switch back. This adds the `supporter` field to R35.
- Real payments (Dec 24, 2026, David; expo-iap 6.8.0, app version 1.2.0, `src/features/support/`):
  prices are the store's own text; nothing is typed in the code. The thank-you, badge and lamp
  appear only when verify-support answers that it saved a paid, running purchase (status active,
  cancelled-but-paid or grace period). The app finishes a purchase in the store (iOS finish,
  Google acknowledge or consume) only after that; if the app closes, goes offline or the server
  fails, the purchase stays open and is checked again at the next start and after signing in
  (also on a new phone). Pending payments give nothing and aren't sent until the store says they
  are paid. Another account's purchase is refused and left open. On Google another monthly amount
  replaces the running plan with replacement mode `without-proration` (the plan changes at once,
  paid-until stays, the new amount is charged from the next payment; for base plans of one
  subscription Google allows only this or `charge-full-price`);
  on Apple the subscription group does it. "Manage or cancel" opens the store the plan was bought
  in (the store's web page from a phone of the other kind). Before deleting the account, a plan
  that will renew gets a warning and a link to cancel; deleting still works. Development builds
  use the test payment source unless "Use test data" is turned off in the dev gallery; release
  builds always use the real one (First release).
- Plan change text (Dec 24, 2026, David; `planChange` in `src/domain/supportOffers.ts`): Google: the
  new amount starts at the next payment. Apple: a higher amount starts now, with a refund for the
  unused part of the current month; a lower amount starts at the next renewal. The screen note
  and the thank-you both say this.
- First release (Dec 31, 2026, David; `src/config/supportFlag.ts`, `src/features/support/`):
  - Support is a normal part of the app: no flag. The one setting per store is
    `SUPPORT_GOOGLE_ENABLED` (Android) and `SUPPORT_APPLE_ENABLED` (iPhone), both on; turning one
    off hides the Support card and screens on that store's phones from the next build or update,
    so one store can start before the other. Badges, My lamps and collected lamps don't depend on
    it (they come from the server and exist only after a real purchase).
  - Development builds: support and this phone's store are on by default, with the test payment
    source; the dev gallery can turn support, the store or the test source off for one run.
  - (Changed Jan 1, 2027 by D106: preview builds now use the test payment source, labelled "Test
    payment, no money is taken"; store-test and production keep real payments only.)
    Preview and production builds: real store payments only. The test payment source is imported
    only by `src/features/support/devSupport.ts` and `src/features/dev/SupportDevPanel.tsx`;
    Metro bundles their empty twins on every channel but development
    (`scripts/metro-dev-content.js`, as D69). `npm run check:release` fails if another app file
    imports it or a twin reaches it (the EAS hook runs this part for preview builds too), and
    `npm run check:release-bundle` searches the real bundles for its marker.
  - (Changed Jan 1, 2027 by D106: the card no longer waits for prices; when the store can't load
    them, the support screen says so with "Try again".)
    The Support card shows only when this phone's store returned a price for at least one amount.
    No products, no store connection, no payment module or prices still loading: no card. An
    offer with an empty price is dropped. If the support screen opens anyway, it says "Support
    isn't available on this phone right now." in place of the amounts (also for a kind the store
    doesn't sell, e.g. gifts only), and a usual amount the store doesn't sell falls back to the
    first one it does.
  - expo-iap is loaded on first use, never at app start (`src/features/support/loadStore.ts`, as
    D95 does for Google sign-in), and only when the build has its native module `ExpoIap`. Expo
    Go and development builds made before app version 1.2.0 open normally, with real payments
    hidden and a warning in the log.
  - All three support functions deploy with `--no-verify-jwt` (`verify_jwt: false`):
    verify-support checks the user's Supabase token itself (`getClaims`, as the other
    functions), and the two notify functions get no Supabase token at all (Google sends its own
    OIDC token, Apple a signed body), so the gateway's check would refuse them.
- Review accounts (Dec 31, 2026, David; migration `20261231120000_support_review_accounts.sql`):
  Apple's and Google's reviewers use a test account David gives them. For an account on the private
  list `admin.support_review_accounts`, a test purchase (Apple sandbox, Google license tester)
  counts like a real one, also on production: the next lamp, the badge and the plan. Everyone
  else: no change (test purchases count only where `count_test_purchases` is on, never on
  production).
  - The list and its function `admin.support_counts_test_purchases_for(user)` are in the private
    admin schema (D80): no API role can use the schema, read the table or call the function, so the
    app can't read the list or see that it exists. Only David changes it, in the SQL editor; no Edge
    Function writes to it.
  - It only changes which test purchases count. Whether a purchase is a test is what Google or Apple
    said when the server checked it with them; a purchase the store didn't confirm is never saved,
    for anyone (as before).
  - Each entry has an end date (`active_until`, at most a year after it was added) and stops
    counting after it: the account's test lamps and plan no longer show. A new end date makes it
    count again.
  - The purchases stay marked as tests (`is_test`), so nothing that counts support money or real
    supporters includes them; no price is ever stored.
  - Deleting the account removes its entry (R28). The label names the entry ("apple-review"),
    never an email or a name (R26).

**D93 — A fair minimum lesson time, and a preview that never takes a day back (R30, D10, D11, D71)** · `CONFIRMED` (Dec 25, 2026, David)
Beta testers' real lessons were marked `too_fast` (6 exercises in 59 s and 81 s, 7 in 64 s): the
phone showed a new streak day, then the sync set it back to 0. So:
- The minimum is 5 seconds per distinct exercise (`LESSON_SECONDS_PER_EXERCISE`); Practice stays
  at 5 seconds per item. The rule is `minSeconds` in `src/domain/pace.ts`, used by the server's
  check and by the phone.
- The phone's preview (minutes, streak, the week's lamps, today's reminder, challenge points and
  the Complete moments) leaves out an unsent result the server will not count: too fast, or over
  the hourly limit counting this phone's accepted and unsent results (`forecast` in
  `src/domain/pace.ts`). Once judged, the server's verdict wins.
- Complete shows no "+N minutes" for such a result. A lesson that was too fast also says, kindly:
  "Lesson finished! It was very quick, so it doesn't count for today's streak. Take a little more
  time with the next one." It still counts as finished and unlocks the next lesson (D11).

**D94 — Tab labels on one line (S05, D85)** · `CONFIRMED` (Dec 27, 2026, David)
Equal tabs wrapped "Դասընթացներ" onto two lines. So:
- Each tab is as wide as its pill (at least 48 dp) or its label needs; the free space is shared
  equally. Labels are measured on the phone, in the bold face, never sized for one word or phone
  (`fitTabs` in `src/ui/tabFit.ts`).
- A label never wraps, is never cut and never shows "…". If the labels don't all fit, all four
  shrink by the same factor; never only one.
- Tab labels grow with the phone's text setting only up to 130% (`roadSizes.tabLabelMaxFontScale`),
  an exception to the 200% rule, because the bar has little room. Screen readers still get the
  full name.
- The label row has a fixed height, so the bar doesn't change height or jump when the tab or the
  language changes.

**D97 — The app also opens in Expo Go (D35)** · `CONFIRMED` (Dec 27, 2026, David; numbered D95 until Dec 29, 2026, when it was renumbered because D95 is "Show all levels")
The development build stays the way to run and test the app (D35), but the app must also open in
Expo Go on iPhone and Android, for a quick look without a build. In Expo Go:
- The Google sign-in package (`@react-native-google-signin/google-signin`, the only native package
  Expo Go lacks) is never loaded: `src/api/nativeSignIn.ts` loads it on first use, not at app
  start, and only outside Expo Go. Only type imports of it at the top of a file.
- The Google and Apple buttons are hidden: Expo Go has no Google module, and Apple signs Expo Go's
  app ID there, which our server doesn't accept. So Expo Go can't sign in to a cloud project; the
  dev-only local test accounts (D81) still work against the local Supabase.
- No push token is asked for (`expoPushToken` returns null): Android Expo Go has no push, and on
  iPhone the token would belong to Expo Go. Local reminders still work.
- Sign-out and account deletion work without the Google package.
In development and store builds nothing changes. If the Google module is missing there, the button
is hidden and the app logs a clear error naming the missing module. Expo Go is detected with
`inExpoGo()` in `src/lib/expoGo.ts`; Jest runs as a development build unless a test says otherwise.

**D99 — Russian, the third app language (R1, R14, D25, D28, D30, D32, D39, D68)** · `CONFIRMED` (Dec 30, 2026, David)
The app speaks Armenian, English and Russian. How it works:
- **One list.** `src/domain/languages.ts` lists the app languages (`hy`, `en`, `ru`, in the order
  the language choice shows them) with each one's own name, locale, clock, plural forms and
  letters. Types, settings, schemas, the strings and content checks, the review reports, push
  texts, the Edge Functions (through `_shared/domain`) and the database check all follow it.
  Adding a language means adding it there; the type checker and the checks then name every place
  that still lacks it.
- **Choosing.** Onboarding and Settings show Հայերեն, English, Русский, each in its own language.
  A phone set to Russian starts the app in Russian. Changing the language keeps all progress, and
  texts and lessons change at once.
- **Russian texts.** Simple, natural Russian with polite «вы» (small letter); always «ё»; He and
  His for God and Jesus with a capital (Он, Его); names as in the Synodal Bible; «поддержать»,
  never «пожертвование» (D92). Plurals use `_one`, `_few`, `_many`, `_other`. Dates use `ru-RU` and
  a 24-hour clock. `npm run check:strings` checks all of this; `npm run strings:report` writes
  `docs/progress/ru-review.md`, every Russian text next to the English and Armenian, for a Russian
  speaker to check. Names and key words follow `content/glossary-ru.md` (as D89 does for Armenian).
- **Font by letters (D28).** Noto Sans Armenian has no Cyrillic, so Cyrillic is drawn in Noto Sans
  (`assets/fonts/noto-sans/`, cut to Latin, Cyrillic and our signs: 5 weights, 171,696 bytes, OFL
  licence beside them). `<Text>` picks the font by the letters in the text, not by the app
  language, so «Русский» looks right in the Armenian app and «Հայերեն» in the Russian one; mixed
  text is drawn in runs. Text fields pick by their text too (a field mixing Armenian and Cyrillic
  falls back to the system font for one of them: rare, noted in the backlog). Tab labels stay on
  one line (D94); `tabFit.test.ts` measures the Russian labels in the real font.
- **Read the passage (D25).** Russian opens the Synodal translation on bible.com (400). It numbers
  the Psalms and a few chapters differently, so `passageRef` stays the same in every language and
  `readerUrl` converts it for Russian only (`src/config/synodalRules.ts`, generated by
  `npm run synodal:map` from the standard eng and rsc versification maps, plus the bible.com
  numbering of Daniel 3). A passage that Synodal splits over two chapters opens the chapter holding
  most of it (bible.com links can't cross chapters). Every psalm lesson and every other changed link
  was checked on bible.com (`docs/progress/ru-reader-links.md`, tested in `reader.test.ts`).
- **Lessons.** Russian lessons are files in `ru/` with the same IDs, exercise IDs and types as `en`.
  The 500 Russian lessons for Simple Bible and Deeper Bible were imported on Dec 30, 2026 as drafts
  (written with AI; a native Russian reader still has to check them). We don't edit their text. In development and preview, a course with no Russian lesson at
  all shows "Уроки этого курса на русском языке ещё не готовы." (never English lessons and never
  an empty screen); once a course has some Russian lessons, a missing one shows in English with the
  "Not translated yet" badge (D32).
- **Production needs every language (D30, D39).** In production an approved lesson needs an
  approved version in every app language, and every app text must exist in every language with no
  `TODO-HY` or `TODO-RU`. `npm run check:release` checks both and lists approved lessons per course
  and language. EAS runs it after installing packages (`eas-build-post-install`) and fails a
  production build; development and preview builds skip it. EAS Update runs no hook, so run
  `npm run check:release` before a production update. So production builds fail until the Russian
  lessons are approved. There is no switch to turn this off.
- **Server.** A profile may save `ru` (migration `20261230120000_russian_ui_language.sql`); `sync`
  and `update-profile` accept `ru`; challenge notifications go out in the saved language.
- **Lesson packs.** The manifest's level titles carry every language. An app build from before
  Russian reads the manifest strictly and refuses a `ru` field, so publish the app update
  (with Russian) before or together with `npm run packs:upload`.
- **Usernames.** Usernames are Latin letters only (D74). The offensive-word list already has
  Russian words in Cyrillic and in Latin spelling (D19), so nothing changes.
- **Branches merged after this one** (`feature/people`, `feature/support-payments`) must add, for
  Russian: `ru` in every course's `course.json` (title, description, level titles and abouts),
  `ru` names in `people.json` for People of the Bible, a Russian string for every new key in
  `ru.json` (with `_few` and `_many` plural forms), Russian push texts if they add any, `ru` in any
  new language enum, and Russian lessons with the same IDs. `npm run verify` (types, strings,
  content schema) names what is missing; `npm run check:release` names missing Russian lessons.

**D100 — Complete says why a result isn't saved yet (changes D61)** · `CONFIRMED` (Dec 31, 2026, David)
"Will save when you're online" appeared on Wi-Fi: D61 showed it after any sync that didn't save the
result, whatever the reason. Now the note says what is true. While a sync runs, or before the first
one: "Saving…". Judged by the server: "Saved". The last sync failed and the phone really has no
network (expo-network): "Will save when you're online". It has a network but the server didn't
answer, or answered with a passing error (5xx, 429): "Saved on this phone. Trying again soon" (the
backoff retries). The server refused the call (a 4xx, an unreadable reply) or the session is gone:
"Saved on this phone". In every case the result stays on the phone, waiting, and is sent by the next
sync that works; none is dropped. The reason is kept in memory only, and in development the sync
logs it (kind, HTTP status and error code, never any data). Without an account Complete still says
nothing (D61).

**D101 — One result the server can't read never blocks the others (R29, D11, D13, D48, D52, D100)** · `CONFIRMED` (Dec 31, 2026, David)
Before, the server checked an upload as a whole: one result it couldn't read (for example `lang: 'ru'`
on a server older than D99) refused all of them. Now:
- **Server:** each result is read on its own. One it can't read is not judged and not stored; its ID
  comes back in `unreadable`. Later lessons of the same course in the same upload come back in
  `deferred` (not judged yet), because judged now they would look locked and be rejected; the same
  lesson done again is not deferred. Strict and lenient fields are listed in docs/architecture.md,
  "Sync API": strict are the fields needed to judge a result or kept for the review queue; a new or
  bad value in the others becomes a safe one. The request as a whole, unknown fields and size
  limits are checked as before.
- **Phone, held results:** an unreadable result stays waiting (`pending`) with a `held` note (app
  version, last try, tries). It is never rejected or dropped and never counts twice (D13). It is
  tried again 6 hours after it was held (so lessons waiting behind it can still be sent within the
  48-hour window, D12), then once a day, and at once after an app update; while the app is open a
  timer does it, otherwise the next sync (app opened, network back, lesson finished).
- **Order:** results go oldest first (D48). Later lessons of the same course wait behind a held
  lesson until the server has that lesson; Practice and other courses never wait.
- **Never stuck:** the same lesson done again is sent normally, ahead of the lessons waiting behind
  it. Once the server has the lesson (that redo, or the lesson done on another phone and seen in the
  snapshot), the held result closes (removed, never counted) and the others follow. A held lesson
  still refused after its first retry puts one line on Me → Settings: "One lesson couldn't be saved.
  Please do it again: <lesson>"; a tap opens it. Learning on the phone continues meanwhile; Complete
  says "Saved on this phone" for a held or waiting result (D100).
- **Old servers** (400 `invalid_request` for a whole upload): the phone sends smaller uploads,
  oldest first, until it finds the result refused alone, and holds it. At most 12 refused calls per
  sync; after that, everything still waiting is held until its retry, so one upload is never sent
  again and again. An app closed mid-way loses nothing: what was judged is saved, the rest is sent
  again (D13 counts it once).
- **48 hours (D12) stays:** a held result sent later is usually progress only (unlock, no minutes).

**D102 — The store-test build: Play internal testing and TestFlight (D27, D69, D90, D92)** · `CONFIRMED` (Dec 31, 2026, David)
Real store payments can only be tested in a build installed from the store, so there is a fourth
EAS profile, `store-test` (eas.json): an `.aab` for Google Play internal testing and an iPhone
build for TestFlight. It has real store payments, the dev server (EAS environment `preview`),
preview content (drafts visible, D27), no test payment source (Metro's preview swaps, D69, D92) and
no developer tools: the dev gallery and other `__DEV__` tools are off in any store build, and the
speed panel and "Reset progress" are off too (`previewToolsShown` in `src/config/parseEnv.ts`,
from `EXPO_PUBLIC_BUILD_PROFILE=store-test`). Its updates go to its own channel, `store-test`.
The production profile stays as it was. A store-test build can't pass for the real app:
- It has its own update channel, so production updates never reach it and its updates never reach
  production phones.
- `eas submit --profile store-test` sends Android builds only to Play's **internal** track; on iPhone
  `eas submit` only uploads to TestFlight, and nothing reaches the App Store until someone picks a
  build for an App Store version and submits it for review.
- Me and Settings show "Test version · test server" (`TestBuildNote`), so the build is plainly a
  test build to testers and to any store reviewer.
- `npm run check:release` (in `npm run verify` through `releaseGate.test.ts`, and in every EAS
  build hook) fails if eas.json lets them mix: store-test on the production channel, environment or
  content, production with the store-test marker, or store-test submitting to another track. In
  EAS it also fails a build that got another profile's values.
- What code can't stop: a person pressing "Promote release" on the internal track in Play Console,
  or choosing a store-test build for an App Store version. The rule: only builds from the
  `production` profile are ever promoted or submitted for review.

**D103 — A store build needs real settings (R27, D44, D99, D102)** · `CONFIRMED` (Dec 31, 2026, David; audit issue 9)
D44 lets a build run with a setting missing (the feature just turns off). A store build may not:
`npm run check:release` (the EAS build hook for the `production` and `store-test` profiles)
fails when any of `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_PRIVACY_URL`
or `EXPO_PUBLIC_TERMS_URL` is missing, holds a `.example` placeholder, or would turn a feature
off (any D44 warning); the Supabase URL must be a cloud `https://` address; a set
`EXPO_PUBLIC_FEEDBACK_URL` may not be a placeholder. The shipped constants `SUPPORT_EMAIL` and
`INVITE_DOMAIN` may not be `.example` either; that part also runs by hand. By hand the settings
are checked only with `npm run check:release -- --settings`, since this PC's shell has no EAS
variables. Problems name the setting, never its value (`scripts/releaseSettings.ts`).

**D104 — "Not now" at sign-up: learning without an account (changes D34 and D18; R25, R29, R31, D12, D13, D63)** · `CONFIRMED` (Dec 31, 2026, David)
- **After lesson 1.** (Changed Jan 1, 2027 by D106: S11 no longer opens by itself; the first
  finished lesson only starts the weekly reminder.) S11 opens once after the first finished lesson, now with "Not now". Without
  an account every accessible lesson, Practice and the streak work on the phone (Heroes still
  requires a verified purchase beyond each introduction, D108), and results are saved there
  (`local`). S11 (sign-up mode, signed out) and Me say plainly: "Without an account, your progress
  is only on this phone. If you delete the app, it's lost."
- **Reminder.** At most once a week, a card on Home ("Save your progress", with "Not now"): it
  shows 7 days after "Not now" on S11 or after the card was last closed. No phone notification. Me
  shows a "Save your progress" card while there is no account.
- **Still need an account:** Friends, challenges, invite links and Support. They open S11 in
  sign-up mode, which has "Not now" (back to where the person came from). Signed out, the Support
  card on Me shows when this phone's store setting is on and opens S11 (no prices are loaded
  without an account, D92).
- **Lessons go to one account only.** Lessons saved without an account go to the first account
  that signs in on this phone after them: at sign-in they are claimed (marked with its ID, as D63
  marks kept lessons), so they never go to another account later. Lessons kept from another account
  (D63) stay that account's and are never sent for this one.
- **Sending them** is the normal sync: oldest first, 50 at a time, each counted once (D13). If it
  stops midway (no network, app closed), the rest is sent at the next sync; what was judged stays
  judged.
- **Server: the `before_account` exception to R31 and D12.** A result that finished before the
  account was created counts on its own date for minutes and a streak day even when it arrives more
  than 48 hours later, but only while the account is at most 7 days old and the result at most 365
  days old (both measured when it arrives). Otherwise D12 applies as before. The creation time is
  the server's (`profiles.created_at`), never the phone's; a phone could still send an old date after
  sign-up, which is why the exception closes after 7 days. Pace, hourly limit and unlock checks
  apply as usual. Such a result never earns challenge points (`countsForChallenge` is false; it also
  finished before any challenge membership, D78). It carries the review flag `before_account`
  (R33), which never blocks; a resend returns its first verdict (D13).
- **Signing in to an existing account** (one that already gave consent, or must accept new terms):
  the normal rule applies, so lessons finished more than 48 hours ago unlock what comes next but add
  no past streak days or minutes. When some saved lessons are that old, Home shows one friendly line
  with OK before they are sent: "Welcome back! Your saved lessons are being added to your account.
  Those from more than 2 days ago unlock what comes next but don't add past streak days." Until OK,
  sync sends no results (it still brings the snapshot). Sign-out clears the note.
- **An older server** (before D104) judges these results by the normal rule: every lesson is
  saved, unlocks and counts once, nothing is dropped; only days older than 48 hours add no streak
  days or minutes. Deploy `sync` before releasing an app with D104.
- Config (`src/domain/config.ts`): `SIGNUP_REMINDER_DAYS = 7`, `BEFORE_ACCOUNT_DAYS = 7`,
  `BEFORE_ACCOUNT_MAX_AGE_DAYS = 365`.

**D105 — Email with password (changes R25, R26 and D81; R27, R28, D18, D58, D63, D104)** · `CONFIRMED` (Dec 31, 2026, David; Facebook removed Jan 1, 2027, David)
- **Facebook removed (Jan 1, 2027, David's decision; it may come back later).** The ways in are
  Apple (iPhone only), Google and email. Facebook sign-in (a browser sign-in through Supabase
  behind the `FACEBOOK_SIGN_IN_ENABLED` setting, which was never on) is gone from the app, its
  texts, tests, the local auth tests and the runbook, with the app's `auth-callback` route that
  only Facebook used. Kept: the no-names migration (Google sends names too) and PKCE (the email
  codes use it; changing it back could sign people out). To bring Facebook back, start from commit
  `bd2b471` (its code, tests, texts, runbook steps and local fake login server) and record the
  decision here.
- **Ways in.** S11 offers, after Apple and Google, "Continue with email". It waits for the same
  three boxes (R27, D22), keeps "Not now" (D104), and ends in the same `finishSignIn`: consent
  (D58), saved lessons claimed and sent (D18, D104), other accounts' lessons (D63).
- **Email.** Password of at least 8 characters and at most 72 **bytes** (Supabase's bcrypt limit; an
  Armenian or Russian letter takes 2, so 36 of them; checked on the phone with a clear message, and
  on the server), with Show/Hide. Sign-up, "Forgot password" and resending send a **6-digit code,
  never a link**; a code works 15 minutes; a new one can be sent after 60 seconds. The code field
  has a numbers keyboard and accepts a pasted "123 456". The code screen says: "No code? Check
  spam. You may already have an account: sign in or reset your password."
- **Saying nothing about accounts.** Sign-up answers the same whether or not the address has an
  account (no email goes to an existing one), and so does "Forgot password". Sign-in errors are
  one general message. Only someone who typed the right password learns that the address isn't
  confirmed yet (a new code is sent). Supabase answers "User already registered" if phone
  auto-confirm is on, so "Confirm phone" must stay on even with SMS off (dashboard list). Supabase's
  API still shows an empty `identities` list for an existing address; the app never shows it.
- **One account per confirmed email.** Supabase links Apple, Google and email to the same
  user when the confirmed email matches. Apple's private relay address is a different address.
- **An unconfirmed email never opens an account.** Unconfirmed users can't sign in. Supabase keeps
  the password of whoever signed up first and doesn't replace it when the owner signs up again, so
  the migration `20261231130000_d105_no_names.sql` clears the password when an address that was
  waiting for a sign-up code is confirmed, and the app saves the typed password right after the
  code. Users an admin makes (dashboard, App Review accounts, test helpers) keep theirs. A Google or
  Apple sign-in on an unconfirmed address takes it over and clears the password too.
- **A password for any account.** "Forgot password" works for every account with an email, so an
  account made with Google or Apple can get a password and stays the same account.
- **Change password** (Settings → Account, only for accounts made with email): current and new
  password. "Secure password change" is on, which needs a recent sign-in; the app signs in again
  with the current password first, so it works however long ago the last sign-in was.
- **PKCE.** The Supabase client uses `flowType: 'pkce'`; that changes only the email-code flows,
  so Apple and Google ID tokens, refreshes and saved sessions are unchanged.
- **No names (R26).** Google sends a name and picture at every sign-in. Triggers on
  `auth.users`, `auth.identities` and `auth.audit_log_entries` keep only the keys Supabase needs
  (sub, email, email_verified, phone_verified, provider_id, iss) and `lang`; a later sign-in is
  cleaned again; an error in a trigger never blocks a sign-in. After every sign-in the phone takes a
  fresh token, read from the cleaned database. Supabase's own Auth server logs (outside the
  database) still see the name for their retention period; the privacy policy says so.
- **Email language.** The codes come in the app language: `lang` (hy, en, ru, nothing else) in the
  account's Auth metadata, saved at sign-up, after every sign-in and when the app language
  changes. With none, the email has all three languages. The emails print only the code, never
  the address or anything the person typed.
- **Deletion (R28)** deletes the auth user and its identities whatever the way in; signing in again
  makes a new account.
- **D81 changes:** cloud projects may turn Email on. The local stack also confirms emails; the
  dev-only Test A/B/C accounts are confirmed by `supabase/seed.sql` (local only).
- **Servers** are set by hand in the dashboard, never with `supabase config push`:
  `docs/runbooks/sign-in-setup.md`. `npm run auth:test` runs real sign-ins against the local
  stack (Supabase can't fake a Google sign-in, so Google accounts are written as Supabase writes
  them, and Google is checked once on the dev project).

**D106 — The start page, Courses open on Home, and test payments in preview builds (changes D34, D104, D92 and R1's questions; R2, R3, R5, R9, R25, R27, D22, D58, D102, D105)** · `CONFIRMED` (Jan 1, 2027, David; branch `feature/start-screen`)
- **First opening.** The language (S01), then one start page: the waving lamp, "Welcome to Bible
  Steps", one line, Sign in with Apple (iPhone only), Sign in with Google, Continue with email (the
  D105 panel; it opens on "create an account", with "I already have an account"), and "Continue
  as a guest" as a full button, with the line "As a guest, your progress is only on this phone." The start page is S11 in `start` mode (`/sign-up?mode=start`).
  Everything on it scrolls, so it fits small phones at 200% text. A build without accounts (D44)
  shows only the guest button. S01 no longer has "I already have an account".
- **Consent and the age check stay.** The start page ticks no boxes first: it signs in the way
  S01's "I already have an account" did (D58). An account that already consented goes straight
  on; a new one sees the three boxes (R27, D22) before anything syncs, and Cancel deletes it (D58)
  and comes back to the start page.
- **Removed from onboarding:** the first-course question (S02), the daily-goal question (S03) and
  the first lesson that followed them. After signing in or "Continue as a guest", Home opens with
  Simple Bible (the catalog's first course) at level 1, unless the phone or the account already
  has courses (an existing account's own courses win). The goal stays at its default, 10 minutes
  (R1), with no goal history written; Settings changes it. Reminders were never asked in onboarding
  (S17 comes after a lesson on the second day, D66) and stay in Settings. `completeOnboarding` now
  happens when the start page is left. Nothing is sent anywhere for a guest, so it works offline.
- **Only the first time and after signing out.** `onboardingDone` decides, as before: sign-out
  resets it (D59), so the language and the start page come back; guests and signed-in people open
  on Home. People who already use the app keep `onboardingDone` and lose nothing. Someone signed in
  on a phone where onboarding never ended (the app closed mid-way) gets Home with the defaults.
  Leaving the start page clears the screens behind Home, so Android's Back leaves the app.
- **No sign-up screen after lesson 1** (changes D34 and D104's "After lesson 1"). The lesson ends
  on Home. Without an account the first finished lesson starts the weekly reminder's clock
  (`startsSignUpReminder`, was `offerSignUpAfterLesson`): the Home card "Save your progress" comes 7
  days later, then at most once a week, as D104 says. Friends, challenges, invite links and Support
  still open S11 in sign-up mode with "Not now". On Home a guest sees one quiet line, "As a guest,
  your progress is only on this phone." (hidden while the weekly card, which says it already, shows).
- **Courses open on Home** (S14). Tapping a course card, or its button, shows that course on the
  Learn tab at its current lesson (the road centres it, S05). A course not in my courses is added
  first (R2, R3). No course page and no lesson opens from Courses. The course page
  (`course/[courseId]`, S05 as its own screen) is removed; an old link to it opens Home
  (`src/config/oldLinks.ts`).
- **Home remembers the course** (changes R9's "for this session"): the course chosen in Courses, in
  Home's switcher, or kept in view after a level (the lesson player) is saved on this phone
  (`settings.homeCourseId`, never sent to the server, R26) and shown after a restart, with its
  name at the top. If that course is removed, Home falls back to the suggestion (R9, D14). Each
  course keeps its own progress (R5). Sign-out forgets it.
- **Why the Support card was missing in preview builds.** A preview build is installed from a link,
  not from Google Play or the App Store, so the store sells nothing to it: it returns no products
  (or the build has no payment connection), and D92 hid the card until the store returned a price.
  Signed out, the card only ever opened S11.
- **Test payments in preview builds only** (changes D92's "Preview and production builds: real
  store payments only"). Preview builds use the test payment source, with "Test payment, no money
  is taken" on the Support card and the support screen. The rule is `testPaymentsOn` in
  `src/config/supportFlag.ts`: development builds follow the dev gallery switch; any other build
  only when the installed build's own update channel (`Updates.channel`, fixed in the build, so an
  update can't change it) is `preview` and it has no store-test marker. Metro bundles the test
  source (`devSupport.ts`) on the development and preview channels, but not in a store-test build
  (`EXPO_PUBLIC_BUILD_PROFILE=store-test`) and never on production. store-test and production
  always use real payments: `npm run check:release` fails if a store-test or production bundle
  would keep the test source, if the rule would turn it on for them, or if any profile but
  `preview` uses the `preview` update channel. `npm run check:release-bundle` now exports preview,
  store-test and production, and requires the marker in preview only. The dev gallery's support
  panel stays development-only. A store-test **update** is made with the same `preview` EAS
  environment, so its bundle can contain the test source; the installed store-test build's channel
  keeps it off.
- **When the store can't load the prices,** the Support card still shows (whenever the support
  screens exist: support and this store on, signed in). The support screen says "The store couldn’t
  load the support options right now. Please try again." with "Try again" (also offline, and when
  the store answered with no amounts at all). A store that sells only one kind here keeps "Support
  isn’t available on this phone right now." for the other kind, with no button.
- JavaScript only: no server, database or native change, so it ships to 1.2.1 builds as an EAS
  Update. `expo-updates` is already in those builds.

**D108 — Bible Heroes subscription (R4, R5, R16–R20, R22–R31, R39, D65, D92, D98, D104, D106)** · `CONFIRMED` (Jan 1, 2027, David)

The [approved plan](plans/bible-heroes-subscription.md) defines H1–H10. H1 and H2 establish
the rules and content split. Sales, server access checks and the paywall come later.

- Simple Bible and Deeper Bible stay free forever. Each hero's position 1 is free. Every later
  lesson, including repeats and its Practice exercises, needs active Heroes access. Keep D98
  story order and separate progress. Hide locked reviews but preserve history, progress, points
  and streak records. Testers keep progress and use test subscriptions.
- Apple group Bible Heroes uses `bibleheroes.monthly`, `bibleheroes.quarterly`, `bibleheroes.yearly`.
  Google `bibleheroes` uses `monthly`, `quarterly`, `yearly`. US prices are $1.99 per month,
  $4.99 per three months and $15.99 per year. Same access, monthly selected first, no trial.
  Prices and any yearly savings come from store offers. Change plans at the next billing date.
  Explain automatic renewal, cancellation, restore, terms, privacy and optional sign-in. Make it
  easy to close in all three languages, both themes and at 200% text.
- The server verifies store proof and current status. A guest presents the signed Apple
  transaction or Google purchase token. Keep `heroes_subscriptions.user_id` null until a
  verified, atomic claim on sign-in. No guest sessions or billing owner table. After claim,
  require the owning account on every phone. Restore against the store. Account deletion
  removes the association and permits a new claim only after fresh verification. Warn before
  deletion that store billing continues. Guest progress stays local until consent.
- Bundle only the introductions. Public packs can update free content only. Store all paid
  bodies privately in `heroes-premium`, including level 1. Issue short-lived downloads after
  verification. Keep downloads in app-private storage without additional encryption. Delete
  them when access ends. Offline permission expires at the earlier of seven days or the paid
  date. Keep valid delayed results. Renew on verification. Honour cancellation until paid
  expiry and verified store grace online. Suspend on hold, revoke refunded access and recheck
  on recovery. The server checks paid results and Practice.
- One expo-iap listener routes separate products. Heroes never gives lamps or badges. Regression
  tests must prove Support still behaves as D92 specifies. Guest Support is a separate branch
  and task before the first iPhone submission.
- Simulated payments only in development and preview (D106). Production accepts verified
  sandbox and test purchases for Heroes access only, marked as tests, excluded from income
  and expiring on the store schedule. No Heroes review accounts table. Support keeps D92.
  Release as 1.3.0. No new native dependency planned.
- **David's answers (Jan 2, 2027, H5–H9).** (1) `reconcile-subscriptions` runs every hour, not every
  five minutes; store notifications are the main way. (2) A purchase, a restore and a claim always
  ask the store; access and downloads may use a store check from the last hour
  (`HEROES_FRESH_CHECK_MINUTES`), so the app stays fast when the store is slow. (3) Purchase records
  that belong to no account are deleted 12 months after access ended; `replaced_by` links never
  make that fail (`deleteOldUnclaimed`). (4) A paused Google subscription is `on_hold`: no access,
  progress kept. (5) A plan change keeps the owner, and a claimed purchase is never claimed by
  another account. Rate limits: per clock hour, 120 proofs per IP and 60 checks per proof, stored
  only as HMAC hashes with the server secret `HEROES_RATE_LIMIT_SALT` in
  `admin.heroes_rate_limits`, deleted after 24 hours. The simulated store (D106) runs only on the
  local stack or where `HEROES_TEST_PAYMENTS=on`; its purchase IDs start with `sim-` and are test
  purchases.

**D109 — Late Bible Heroes results are not rejected (D108, D10, D52, R29–R31)** · `CONFIRMED` (Jan 2, 2027, David)

- A paid Bible Heroes lesson or Practice answer counts when the phone's finish time falls inside
  a verified paid period, however late it reaches the server: someone may finish offline and
  connect weeks later. There is no extra "received within seven days" limit. The 48-hour rule
  (D10, D52: late results count as progress only) already protects streaks and daily totals.
- The seven-day offline permission (D108) limits what the phone opens, not what the server
  accepts afterwards.

## Open decisions for David

Each has a default, so work can start. Confirm or change it before the task that needs it, then
update the entry above.

| ID | Question | Default | Needed by |
|---|---|---|---|
| O1 | App name in English and Armenian, and the icon | "Bible Steps"; Armenian name to choose | Step 5 (store listing) |
| O2 | Bundle ID / package name (permanent after the first store upload) | `am.david.biblesteps` | Task 1.9 (iOS) or Step 2 |
| O3 | Armenian form of address in the app | polite «Դուք» | Task 1.2 |
| O4 | Bible versions for "Read the passage" | English NIV (111), Armenian New Etchmiadzin (2860), Russian Synodal (400, D99) | Task 1.3 |
| O5 | Show the right answer on the first wrong answer (D26) | yes | Task 1.4 |
| O6 | Sign-up after the first lesson required, or allow "Not now" (D34) | decided Dec 9, 2026: required; changed Dec 31, 2026: "Not now" (D104) | done |
| O7 | Legal check in Armenia: consent text, minimum age (D22), notifying the data-protection agency, privacy policy | to do with a lawyer | before Step 2 reaches testers |
| O8 | Crash reports with no personal data on by default, or only after consent | on by default, with a switch in Settings | Step 5 |
| O9 | Declare learning progress as sensitive "religious beliefs" data in Apple's and Google's privacy forms | yes (the safe choice) | Step 5 |
| O10 | Domain for invite links and the website | buy one (about $11 a year) | Step 4 |
| O11 | Who reviews lessons, and how | two reviewers, ideally from different churches | Gate 2 |
| O12 | The hero: which character (D36) | decided Dec 11, 2026: the App lamp (`docs/hero/`), built in code | done |
| O13 | Revoke the Apple token when an account is deleted (Apple's App Store rule for Sign in with Apple, R28) | decided Dec 9, 2026: save Apple's authorization code at sign-in, revoke it in `delete-account` (needs a new Apple key as a server secret) | before the first real Apple sign-in by any iPhone tester, not only before App Store review (Step 5): accounts made before it can't be revoked |
| O14 | Before friends and challenges ship, do Practice minutes need stronger checks (e.g. item IDs must belong to lessons the user has finished)? Requiring items to be due in the queue was rejected (Dec 10, 2026): it would lose real practice (offline, the other phone, a stale queue, extra practice) | D10 as it is: 5 s per item, at most 10 sessions an hour, at most 30 items. Decided Dec 15, 2026 for challenges (D78): a Practice session needs at least 6 items to earn a challenge point; minutes and streak stay as D10 | done for challenges (D78) |
| O15 | Offline-first or online-first? Options: **A)** offline-first, as now; **B)** online-first: the internet is needed to start a lesson, a started lesson still finishes and saves later, level 1 stays bundled (about 1 task); **C)** online-only: remove the offline code (4–6 tasks, only after launch). B or C is built on its own branch | none yet: decide after the tester Gate, from the testers' offline use | Step 5, after the tester Gate (Task 5.8) |

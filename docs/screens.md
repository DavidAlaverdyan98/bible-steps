# Screens

Every screen the app has, with the step that built it (Steps 1–4 are built; Step 5 adds a few
settings). Layout, colours and components come from `docs/design.md`; words come from the
translation files, never hard-coded.

## Navigation map

```mermaid
flowchart TD
  subgraph ONB["First run (D106)"]
    S01["S01 Language"] --> START["Start page (S11, start mode)"]
  end
  START -->|"signed in, or guest"| S04
  subgraph LES["Lesson player"]
    S06["S06 Lesson intro"] --> S07["S07 Exercise"]
    S07 --> S08["S08 Feedback"]
    S08 --> S07
    S08 --> S09["S09 Lesson complete"]
  end
  S09 --> S04
  S04 -->|"weekly card, no account"| S11["S11 Sign up + consent"]
  S11 --> S04
  subgraph TABS["Tabs"]
    S04["S04 Home"]
    S14["S14 Courses (Step 3)"]
    S19["S19 Friends (Step 4)"]
    S10["S10 Me and settings"]
  end
  S04 --> S06
  S04 --> S15["S15 Practice (Step 3)"]
  S15 --> S07
  S14 -->|"a course (D106)"| S04
  S14 --> S26["S26 Bible Heroes (D98)"]
  S26 --> S27["S27 Person"]
  S27 --> S06
  S10 --> SET["Settings (D87)"]
  SET --> S13["S13 Account (Step 2)"]
  S19 --> S20["S20 Add friend"]
  S19 --> S21["S21 Friend profile"]
  S19 --> S23["S23 Challenge"]
  S22["S22 Invite link opened"] --> S19
```

The tabs are **Learn** (Home), **Courses**, **Friends** and **Me**. Practice opens from Learn.
Settings is its own screen, opened from Me (D87).

**Pop-ups (D88).** Every pop-up in the app is a HeroSheet: the day or night panel with the lamp, a
title, a kind line and the actions; the safe choice is the primary button, and only a final
destructive action is tinted red. That covers S08 feedback, leaving a lesson, S17, the course
switcher, lesson sheets on the road, setting pickers, sign-out and delete account, block and
report. S09, S16 and S22 use the same panel inside their own routes. Quiet sync and offline notes
stay inline; system permission dialogs stay native.

<!-- pdf:skip-start -->
## Sketches

Pictures of the main screens are in `docs/sketches/`. They show the layout and content of each
screen, not the final look: colours, type and components come from `docs/design.md`. Before building
one of these screens, open its picture.

| Screen | Picture |
|---|---|
| S01 | [S01-language.png](sketches/S01-language.png) |
| S03 | [S03-daily-goal.png](sketches/S03-daily-goal.png) (screen removed by D106; the goal options live on in Settings) |
| S04 | [S04-home.png](sketches/S04-home.png) |
| S05 | [Lamp-lit road](sketches/S05-lamp-road.png) |
| S06 | [S06-lesson-intro.png](sketches/S06-lesson-intro.png) |
| S07 | [S07-exercise.png](sketches/S07-exercise.png) |
| S08 | Correct [day](sketches/S08-correct-day.png) · [night](sketches/S08-correct-night.png), wrong [day](sketches/S08-wrong-day.png) · [night](sketches/S08-wrong-night.png) |
| S09 | [S09-lesson-complete.png](sketches/S09-lesson-complete.png) |
| S11 | [S11-sign-up-and-consent.png](sketches/S11-sign-up-and-consent.png) |
| S14 | [Day](sketches/S14-courses-day.png) · [Night](sketches/S14-courses-night.png) |
| S15 | [S15-practice.png](sketches/S15-practice.png) |
| S19 | [S19-friends.png](sketches/S19-friends.png) |
| S23 | [S23-challenge.png](sketches/S23-challenge.png) |
<!-- pdf:skip-end -->

## Screen list

| ID | Screen | Route | Step |
|---|---|---|---|
| S01 | Language | `onboarding/index` | 1 (then the start page, D106) |
| S02 | (removed by D106: Simple Bible by default) | — | — |
| S03 | (removed by D106: the 10-minute default, Settings) | — | — |
| S04 | Home | `(tabs)/index` | 1, grows in 3 and 4 |
| S05 | Course path | part of Home (the course page `course/[courseId]` was removed by D106) | 1, 3 |
| S06 | Lesson intro | `lesson/[lessonId]` | 1 |
| S07 | Exercise | inside the lesson route | 1 (2 types), 3 (5 types) |
| S08 | Feedback | sheet over S07 | 1 |
| S09 | Lesson complete | inside the lesson route | 1 |
| S10 | Me and settings | `(tabs)/me`, `settings`, `settings/blocked` (D87) | 1, grows in 2, 3, 4 and 5 |
| S11 | Sign up and consent; the start page (D106) | `sign-up`, `sign-up?mode=start` | 2 |
| S12 | (merged into S11) | — | — |
| S13 | Account | `account` | 2 |
| S14 | Course catalog | `(tabs)/courses` | 3 |
| S15 | Practice | `practice` | 3 |
| S16 | Level and course complete | inside the lesson route | 3 |
| S17 | Reminder permission | sheet after the first lesson of the second day | 3 |
| S18 | Username and avatar | `profile/edit` | 4 |
| S19 | Friends | `(tabs)/friends` | 4 |
| S20 | Add friend | `friends/add` | 4 |
| S21 | Friend profile | `friends/[userId]` | 4 |
| S22 | Invite landing | `invite/[code]` | 4 |
| S23 | Challenge | `challenge/[id]` | 4 |
| S24 | New challenge | `challenge/new` | 4 |
| S25 | Component gallery (development only) | `dev/components` | 1 |
| S26 | Bible Heroes | `people/index` (from S14) | after 5 (D98) |
| S27 | Person | `people/[personId]` | after 5 (D98) |

## Onboarding

**S01 Language (R1).** The hero waves at the top with a speech bubble ("Hi! Let's learn the Bible
together, a few minutes a day."). Below, one large button per language, each written in its own
language: «Հայերեն», "English", «Русский». Preselected from the phone's language. Choosing one
switches the UI at once and moves on to the start page (D106).

**Start page (D106, S11 in start mode).** Shown the first time and after signing out. The large
waving lamp, "Welcome to Bible Steps" and one line; Sign in with Apple (iPhone), Sign in with
Google, Continue with email (D105), and a full-width "Continue as
a guest" with "As a guest, your progress is only on this phone." under it. Everything scrolls (200%
text on small phones). No boxes here: a new account gets the three boxes right after signing in
(D58). Signing in or "Continue as a guest" opens Home with Simple Bible at level 1 and nothing
behind it (Android Back leaves the app). The old course (S02) and goal (S03) questions and the
first lesson are gone: the goal is 10 minutes until changed in Settings.

## Home

**S04 Home.**
- Top: the current course (its colour and name; switching course from Step 3) and the streak chip
  (flame + number).
- Today card: progress ring with "6 of 10 min today"; when met, the ring turns gold: "Goal met.
  Well done."
- Primary button: "Continue: <next lesson title>".
- Step 3: "Practice · 12 due" button when items are due (R20 shows today's count only); the
  suggested course (R9) and the per-course split as a hint (D14).
- Step 4: a small card for an active challenge (group progress).
- Below: the path (S05) of the current course, with the hero at the current lesson.
- States: first day; mid-course; goal met; every lesson done ("You've finished every lesson for now.
  New ones are coming."); offline (no visible change except the sync note from Step 2).

For a signed-in learner, the streak and minutes are shared across courses. Start and sign-in
refresh them from sync. Include unsent results only as a preview until the next verdict.
Use the server's day and saved time zone for confirmed totals (R29, D60, D71).

**S05 Course path (R4, D38, D85).** Home shows the scrolling road (D106: the separate course screen is gone): night
in dark mode, day in light mode.
Show the current road with finished levels below. Keep later roads hidden. Returning from
S16, play the sunrise once, reveal the next road, move the single marker to its top and
scroll to its first lesson. With reduced motion show it immediately and jump there.
On open or course switch, centre the last unlocked lesson. Respect manual scrolling.
No header bar: the course and streak are pills on the scene. The level card shows only the
level number, title, "N of M lamps lit" and a gold bar (R14).
The footer follows the theme and blends into the road. The selected tab shows its icon on a pill
(gold glow at night, light amber by day) with a bold label, on every tab.

Finished lamps offer Repeat. The current hero and Start open the next lesson. Other open lessons
offer Start, and numbered unavailable lamps cannot be pressed (D9, D41). Unavailable packs keep
their download message. See the S05 section in the design guide for artwork and accessibility.

## Lesson player

**S06 Lesson intro (R14, R23).** Lesson title; passage label in words ("The birth of Jesus in the
Gospel of Luke"); "Read the passage" button with a book icon (opens the reader in the in-app browser,
D25); the summary (2–3 sentences); "Start". Badges: "Draft" for draft lessons in non-production
builds; "Not translated yet" when shown in the other language (D32). Never any chapter or verse
numbers.

**S07 Exercise (R15).** Top bar: × (close) and a progress bar; repeats at the end make the bar a bit
longer. Body by type:
- *Multiple choice:* the prompt, then 2–4 option cards (radio group).
- *True or false:* the statement, then True and False cards.
- *Match pairs* (Step 3): two columns; tap a left item, then its partner on the right.
- *Put events in order* (Step 3): tap items in order to build the sequence; tap again to undo.
- *Fill the gap* (Step 3): the sentence with a gap, then a word bank of 2–4 options.
Options are 3D cards; a wrong choice shakes briefly (not with reduce motion). Bottom: "Check",
disabled until an answer is chosen. × and Android back ask "Leave the lesson? This
lesson's progress won't be saved." with Leave and Stay, in a HeroSheet (D88).

**S08 Feedback (R16, D26).** A sheet slides up over the exercise.
- Right answers show "Correct!", an encouraging line and a green "Continue". The hero is
  `happy` with a warm glow. D36 reserves `cheer` for completions. R14 excludes the numbered
  reference shown in the sketches.
- Wrong answers show "Not quite", a kind line, the correct answer and its explanation together,
  then an orange "Got it". The hero looks surprised (`oops`). Only questions that will repeat
  say "This one comes back at the end of the lesson."
- The answers stay visible (right or wrong alike). The sheet takes at most about 40% of the
  screen; a long explanation scrolls inside it and the action stays visible. It has no dark layer
  and lets the exercise scroll under it, with room at the bottom as tall as the sheet; the exercise
  scrolls by itself so the answer chosen and the right one sit above the sheet. The answers are
  locked, and × waits until the sheet closes. The chosen option is marked wrong (red, ✗) and the
  right one right (green, ✓); in match pairs each item whose first try was wrong is marked wrong,
  in put-in-order each misplaced item. When both can't fit above the sheet (small phone, large
  text), the sheet also says "Your answer" next to the right answer.
- The hero sits on the top edge. Sounds and haptics follow D37. With reduced motion the panel
  appears instantly and the hero stays still. The screen reader announces the result and the explanation,
  then focus moves to the action.

**S09 Lesson complete (R8, R10).** "+4 minutes"; the today ring moving toward the goal; streak
preview; confetti, the minutes counting up and the hero celebrating (none of the movement with
reduce motion); when today's goal is met, the ring turns gold and the flame grows. The lesson's reflection question under "Something to think about" (not graded, no
text box). Layout, the same in every language: the hero in the middle of the top edge, × in the
top-right corner; the title centred under the hero, at heading size so it stays on one line at
100% text (when large text wraps it, a short last word stays with the one before it); the hero's
line centred under it, never repeating the minutes; one row with the ring on the left and, centred
on its right, "+4 minutes" over the streak; the sync note on its own small centred line; then the
reflection and "Continue", which stays pinned while the rest scrolls. A lesson finished too quickly
(D71) shows its note in place of the hero's line and no "+ minutes". From Step 2, a quiet sync note ("Saving…", "Saved", or why it isn't saved yet, D100). "Continue" →
Home (D106: never S11; without an account the first lesson starts the weekly Home card's clock).

**S16 Level and course complete (Step 3, D67).** After the last lesson of a level: "Level 1
complete" and what the next level is about. After the last lesson of a course: "Course complete"
with the date, a simple certificate card that can be shared as an image, and suggestions of other
courses. Shown in the HeroSheet panel inside the lesson route (D88); back on the road, the sunrise
plays once (S05).

## Me and settings

**S10 Me and settings (D86, D87).** Me ([night](sketches/S10-me-night.png),
[day](sketches/S10-me-day.png)): profile row, streak card with this week's lamps (Monday first),
the Support card when support is on and the person is not a supporter (D92), lessons / minutes /
best streak tiles, My courses, and quick rows for Daily goal, Reminders and
Language plus "All settings". The gear opens Settings, which holds every item below. Grows by step:
- Step 1: app language (instant switch), daily goal, Send feedback (opens the feedback form URL if
  set), About (version, content channel), Reset progress (development and preview builds only; two
  confirmations).
- Step 2: Account (S13), sync status (pending results, last sync time), Privacy policy and Terms links.
- Step 3: Reminders (on/off, time; default 19:00).
- Step 4: Profile (username, avatar), Mute challenge notifications, Blocked users, Contact us (the
  support email, D80).
- Step 5: Share usage data (analytics consent, R41), Send crash reports.

**S13 Account (R28).** Signed in with Apple, Google or email (email shown); Change
password (accounts made with email, D105: current and new password); Sign out (confirm; clears this
phone's data, the account stays on the server); Delete account: lists exactly what is deleted
(profile, progress, friends, challenges), two confirmations, then the app returns to S01.

## Sign up

**S11 Sign up and consent (R25, R27, D22, D34, D104).** Title "Save your progress". One line on why (keep
your streak, learn on any phone, add friends later). Three required checkboxes: "I agree that Bible
Steps stores my learning progress" (link to the privacy policy; a one-line note that progress in a
Bible app can show interest in faith), "I accept the terms" (link), "I am 16 or older". Buttons:
Sign in with Apple (iPhone), Sign in with Google, Continue with email (D105); enabled only when all three are checked. Email opens a
panel on S11: sign up (email, password with Show/Hide, "I already have an account"), sign in
("Forgot password?", "Create a new account"), "Forgot password" (email, then code and new
password), and the 6-digit code with "Send a new code" after 60 seconds and "No code? Check spam.
You may already have an account: sign in or reset your password." with Sign in and Reset
password buttons. In
sign-in mode (from S01) the checkboxes are skipped for existing accounts that already consented.
Signed out in sign-up mode (D104): one more line, "Without an account, your progress is only on
this phone. If you delete the app, it's lost.", and a "Not now" button: back where the person came
from (Friends, an invite, Me, the Home card). Home shows a "Save your progress" card at most once a
week (first 7 days after the first lesson, D106), a guest's one line "As a guest, your progress is
only on this phone." otherwise, and Me shows a card while there is no account.

## Courses and Practice (Step 3)

**S14 Course catalog (R2, R3, R5, R6).** Every course as a card: title, description, levels, your
progress if added. Buttons: Add / Continue / Remove from my courses (keeps progress, R5). D106:
tapping a card or its Add / Continue button shows that course on Home (Learn tab) at its current
lesson, adding it first if needed; Home keeps that course after a restart.
Courses are unlimited and share one daily goal (R6, R7).
“Learning now” marks the course shown on Home (R9).

**S26 Bible Heroes (D98, D107; "People of the Bible" inside the code).** A folder card in S14,
between "My courses" and "Add a course" (hidden when the build shows nobody, as production does
until lessons are approved), laid out like a course card with four heroes' logos two by two in its
tile; a tap anywhere on it opens the list: each person's logo, name,
subtitle and "3 of 16" with a progress bar (people without lessons yet are not listed), or "Finished" with a check once all their lessons are
done. A person whose pack isn't on the phone yet says it downloads when online. The course itself
is never in the course list, onboarding, the road or "My courses".

**S27 Person (D98, R14).** Logo, name, subtitle and progress (or "Finished"); the person's own
lessons in story order, each done, open or locked, with the passage in words and "Read in the
Bible" (the reader link, never a reference). The first open lesson is "Up next"; a locked one says
it opens after the one before it. Done lessons can be repeated. Related people are links at the
end. Logos: one object per person, drawn in code (`src/features/people/personArt*.ts`), day and
night, never a face.

**Person finished (D98).** After a person's last lesson, instead of S16: their name as the title,
"You finished this story." under it, their logo, the number of lessons done and "Read next": up to three unfinished related
people, else the next unfinished person in the list, each opening S27. No level text, nothing
"opened", no extra points.

**S15 Practice (R17–R20, D8).** Header "Practice · 12 due today"; the hero (`thinking`) says a short
line at the start. Exercises of any type from any
lesson of active courses, weakest first; same exercise and feedback components as lessons; ends with
a short summary (items strengthened). Empty state: "Nothing to practise today. Nice."

**S17 Reminder permission (R21, D66, D71).** Shown once, after the first finished lesson of the
second day: "Want a gentle reminder at 19:00 on days you haven't studied yet?" Yes (asks the system
permission) / Not now. The reminder is skipped on a day with a finished lesson or Practice, not
when the goal is met (D71).

## Friends and challenges (Step 4)

**S18 Username and avatar (R26, R37, D19).** Username field with live checks (length, characters,
taken, not allowed); a grid of preset avatars; Save. After a rename by David, a calm note at the
top ("Your username was changed because it didn't follow our community rules. You can choose a new
one."); Friends shows S18 until a username is saved (D80).

**S19 Friends (R34, R35).** Requests at the top (Accept / Decline). Friends list: avatar, username,
streak, active courses. Active challenges section. "Add friend" button. Empty state explains invites.

**S20 Add friend (R34, D20).** "Share invite link" (system share sheet), "Show QR code", and "Find by
username" (exact match only; no suggestions, no browsing).

**S21 Friend profile (R35, R36).** Avatar, username, streak, active courses. Menu: Remove friend,
Block, Report (reason list: offensive username, spam, other). No messages.

**S22 Invite landing (D20).** Opened from an invite link: shows who invited you; "Send friend request"
(needs an account; otherwise sign up first, then continue).

**S23 Challenge (R38–R40, D21).** Target ("30 lessons together"), days left, a shared progress bar,
members with their own contribution as small numbers (no ranking order: sorted by join time), invite
status (pending invitations: creator only). Leave challenge. An invitation shows who is already
in, with Join / Not now. Each co-member has Block and Report (D78). At the end, a calm summary
about the group.

**S24 New challenge.** Pick 1–4 friends, pick a target (10, 20, 30 or 50 lessons), start. Explains:
7 days, everyone's lessons and Practice count. S19 lists invitations first, then the user's
challenges, and "Start a challenge".

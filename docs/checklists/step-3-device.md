# Step 3 device checklist

Fill this in on the Android phone; the iPhone column waits (no Apple account yet), so the checklist
can be finished on Android only. Tick a box when it passes; when it doesn't, write what you saw under
"Problems" at the bottom (screen, what you did, what happened, a screenshot if you can). Each problem
gets its own fix and commit (Task 3.9, item 3).

Phones: Android: ______________ (Android __, RAM __ GB) · Low-end Android (optional):
______________ (Android __, RAM __ GB) · iPhone: later (no Apple account yet)

This covers what Steps 2 and 3 added: Sign up and Account (S11, S13), Courses (S14), the course
path (S05), the three new exercise types, Practice (S15), Level and Course complete (S16), the
reminder offer (S17) and Me's new parts. `docs/checklists/step-1-device.md` still covers the rest.

## Before you start

1. Install the newest development build (`eas build --profile development --platform android`, the
   one with notifications, sharing and sound packages). Run `npx expo start --dev-client` and open it.
2. **The test course.** On the development channel, Courses shows a second course, "TEST – do not
   ship" (D69): two short lessons with placeholder questions, one of each exercise type. It never
   appears in a preview or store build. To use it signed in, the dev project's catalog must know
   it, once: `npm run catalog:publish -- --target dev`.
3. Me → About should say channel `development`.

## 1. Fresh install and two courses

| Check | Android | iPhone |
|---|---|---|
| Uninstall, reinstall, onboarding → first lesson → Home: everything as in Step 1 | [ ] | later |
| Courses lists Simple Bible and "TEST – do not ship"; Add the test course | [ ] | later |
| Home: the course name opens the switcher; both courses and "All courses" are listed | [ ] | later |
| With both courses: Home shows "About N min of …" for the suggested course; the ring and streak still count the whole day | [ ] | later |
| Play a test-course lesson: the minutes add to the same ring | [ ] | later |
| Remove the test course in Courses: it leaves Home; add it again: its progress is still there | [ ] | later |
| Finish both test lessons: "Course complete" with the certificate; Share opens the share sheet | [ ] | later |
| Repeat a test lesson: no "Course complete" again | [ ] | later |
| Signed in (after the catalog command above): adding and removing the test course reaches your second phone or a reinstall | [ ] | later |

## 2. Largest text

Android: Settings → Display → Font size (and Display size) → largest. iPhone: Settings →
Accessibility → Display & Text Size → Larger Text → on, slider to the far right.

| Check | Android | Low-end Android (optional) | iPhone |
|---|---|---|---|
| Courses: cards, Add and "Remove from my courses" readable; nothing cut off | [ ] | [ ] | later |
| Course path: banners, stones and the "downloads when you're online" note readable | [ ] | [ ] | later |
| Match pairs: every tile readable; the screen scrolls to Check | [ ] | [ ] | later |
| Put events in order: every item readable; Check reachable | [ ] | [ ] | later |
| Fill the gap: the sentence wraps; the options and Check reachable | [ ] | [ ] | later |
| Practice: header, exercises and the summary readable | [ ] | [ ] | later |
| Level and Course complete: certificate, Share and "Other courses to try" readable; Continue reachable | [ ] | [ ] | later |
| Reminder offer sheet: the question and both buttons readable | [ ] | [ ] | later |
| Me: reminders row, the time sheet (scrolls), sync lines, the Speed card | [ ] | [ ] | later |
| Sign up and Account: consent texts and buttons readable, nothing overlapping | [ ] | [ ] | later |

## 3. Dark mode

Android: Settings → Display → Dark theme. iPhone: Settings → Display & Brightness → Dark.

| Check | Android | iPhone |
|---|---|---|
| Courses, course path, Practice, S16, S17, Sign up, Account and Me readable; no white flashes | [ ] | later |
| Match pairs and order: selected, matched and wrong items told apart by icon or words, not only colour | [ ] | later |
| The certificate is readable; the shared image looks right | [ ] | later |

## 4. Screen reader

Android: Settings → Accessibility → TalkBack. iPhone: Settings → Accessibility → VoiceOver. (Swipe
right to move, double-tap to press.)

| Check | Android (TalkBack) | iPhone (VoiceOver) |
|---|---|---|
| Courses: each card reads its title and its button ("Add Simple Bible", "Continue …"); headers are announced | [ ] | later |
| Home's course switcher: "… Switch course"; the list reads which course is shown now | [ ] | later |
| Course path: stones read as done, current or locked; a locked stone can't be opened | [ ] | later |
| Match pairs: tiles read "…, matched with …" after a match; a wrong pair is announced | [ ] | later |
| Put events in order: items read their place ("1. …"); the order can be built and checked | [ ] | later |
| Fill the gap: the sentence is read with the gap; options read as "…, option 2 of 3" | [ ] | later |
| After Check in each type: the result and the explanation are read, focus lands on Continue | [ ] | later |
| Practice: the header and the summary are read | [ ] | later |
| S16: the title, the certificate (as one item: course, "course complete", date) and Share | [ ] | later |
| S17: focus starts on "Yes, remind me"; "Not now" can be reached | [ ] | later |
| Me: the Reminders switch reads its state; the time sheet reads "…, option N of 34" | [ ] | later |
| Sign up: each consent switch reads its text; the account buttons are named | [ ] | later |

## 5. Reduce motion

Android: Settings → Accessibility → Remove animations. iPhone: Settings → Accessibility → Motion →
Reduce Motion.

| Check | Android | iPhone |
|---|---|---|
| Match pairs and order: no shaking on a wrong answer | [ ] | later |
| Course complete: no confetti; Level complete never has confetti | [ ] | later |
| Sheets (S17, the reminder time, the course switcher) fade instead of sliding | [ ] | later |

## 6. Airplane mode

Turn it on after the app has loaded once.

| Check | Android | iPhone |
|---|---|---|
| Both courses' level-1 lessons play; Practice works | [ ] | later |
| Signed in: Me says lessons are waiting to be saved; after airplane mode is off they save (Me → "All saved") | [ ] | later |
| Courses: Add and Remove work offline and reach the server later | [ ] | later |
| Sign up and Account without a connection: a clear message, nothing breaks | [ ] | later |
| Share on Course complete still opens the share sheet | [ ] | later |

## 7. Practice

| Check | Android | iPhone |
|---|---|---|
| Answer some exercises wrong in a lesson; the next day Home shows Practice with a count | [ ] | later |
| Practice plays the due items; the summary says how many got stronger; the minutes count | [ ] | later |
| With nothing due, Practice isn't offered on Home | [ ] | later |

## 8. Reminders

| Check | Android | iPhone |
|---|---|---|
| On the second day with a lesson, after it: the offer sheet (S17) appears once | [ ] | later |
| "Yes, remind me" asks the phone's permission; allowing turns Reminders on in Me | [ ] | later |
| Me: change the time (shown as 7:00 PM in English, 19:00 in Armenian); a reminder arrives near that time on a day without the goal | [ ] | later |
| On a day the goal is met, no reminder comes | [ ] | later |
| Tapping the reminder opens the app on Home | [ ] | later |
| Block notifications in the phone's settings: Me shows the note and "Open settings" | [ ] | later |
| Turn Reminders off: no reminder comes | [ ] | later |

## 9. Pack download

These wait until Simple Bible has a level 2 (your content work). Then: `npm run packs:upload --
--target dev`.

| Check | Android | iPhone |
|---|---|---|
| Online: level 2 appears on the path without an app update | [ ] | later |
| A fresh install in airplane mode: level 2 shows its banner and "downloads when you're online"; turning the network on brings it | [ ] | later |
| After finishing level 1: "Level 1 complete" with the next level's sentence | [ ] | later |

## 10. Speed

Run `npx expo start --dev-client --no-dev --minify` for these (development mode is much slower than
the real app). Development-build numbers are only a guide: the build still carries the development
launcher. Me → the Speed card shows the numbers (on every channel except production).

How to measure:

- **Start:** close the app fully (swipe it away), open it, wait for Home, then open Me. The Speed
  card shows "App start → Home" when the phone reports its launch time; otherwise only "Code start
  → Home", and you time the start with a screen recording (from the tap on the icon to Home).
- **Next exercise:** play a lesson; the card shows the last and the slowest Continue → next exercise.

| Check | Android | Low-end Android (optional) | iPhone |
|---|---|---|---|
| Start (app closed → Home on screen) under 3 seconds; note the number: ______ | [ ] | [ ] | later |
| Continue → next exercise under 100 ms (the slowest in a lesson); note it: ______ | [ ] | [ ] | later |
| Scrolling Courses, the path and the reminder time sheet is smooth | [ ] | [ ] | later |
| **Step 3 Gate:** repeat the start and next-exercise checks on a preview build (`eas build --profile preview --platform android`) | [ ] | [ ] | later |

## 11. The hero (the App lamp)

Compare with `docs/hero/hero-overview.png`. Me → Developer → component gallery shows every mood and
the flame at 0, 3, 30 and 100 days.

| Check | Android | Low-end Android (optional) | iPhone |
|---|---|---|---|
| Every mood looks like its drawing; the parts line up (no gaps between arms, body and flame) | [ ] | — | later |
| Language screen: wave (the arm swings three times); Goal: happy | [ ] | — | later |
| Lesson intro: reading (eyes drift, blink); right answer: a small hop; wrong: a shake and the flame dips | [ ] | — | later |
| Lesson complete: cheer (jump, sparkles, the flame flares and settles) | [ ] | — | later |
| The first lesson that meets the goal today: on Complete, the flame grows from the old streak size to the new | [ ] | — | later |
| Level and course complete: cheer | [ ] | — | later |
| Practice: thinking, the dots appear one by one | [ ] | — | later |
| Home: the flame matches the streak (an ember at 0 days); a little dimmer after a grace day | [ ] | — | later |
| Size s (Sign up, the feedback sheet): no dots, zzz, sparkles or wave lines | [ ] | — | later |
| Reduce motion: still poses; moods change with a short fade; the flame change on Complete is a fade | [ ] | — | later |
| Dark mode: the lamp keeps its colours; the shadow is light | [ ] | — | later |
| The hero never covers a question, an answer or a button | [ ] | — | later |
| Speed: with the hero on screen, Continue → next exercise stays under 100 ms (Speed card) | [ ] | [ ] | later |

## Problems

| # | Phone | Screen | What happened |
|---|---|---|---|
| 1 | | | |

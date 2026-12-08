# Step 1 device checklist

Fill this in on both phones. Tick a box when it passes; when it doesn't, write what you saw in
"Problems" at the bottom (screen, what you did, what happened, a screenshot if you can). Each problem
gets its own fix and commit (Task 1.8, item 4).

Phones: iPhone: ______________ (iOS __) · Android: ______________ (Android __, RAM __ GB)

**Before you start:** run `npx expo start` and open the app in Expo Go. For the speed checks (section 8),
stop it and run `npx expo start --no-dev --minify` instead: development mode is much slower than
the real app.

## 1. Fresh start

Clear the app first. On Android: long-press Expo Go → App info → Storage → Clear data. On iPhone:
delete Expo Go and install it again.

| Check | iPhone | Android |
|---|---|---|
| The language screen appears; the button in the phone's language is highlighted | [ ] | [ ] |
| Onboarding → first lesson → Continue lands on Home with the minutes in the ring and streak 1 | [ ] | [ ] |
| Close the app fully and open it again: straight to Home, everything still there | [ ] | [ ] |
| Restart the phone and open the app: everything still there | [ ] | [ ] |

## 2. Largest text

iPhone: Settings → Accessibility → Display & Text Size → Larger Text → on, slider to the far right.
Android: Settings → Display → Font size (and Display size) → largest.

| Check | iPhone | Android |
|---|---|---|
| Onboarding: nothing cut off or overlapping; screens scroll where needed | [ ] | [ ] |
| Home: ring, greeting, Continue and the path readable | [ ] | [ ] |
| Lesson: intro, options, Check, the feedback sheet and Complete readable; Continue reachable | [ ] | [ ] |
| Me and its sheets readable | [ ] | [ ] |

## 3. Dark mode

iPhone: Settings → Display & Brightness → Dark. Android: Settings → Display → Dark theme.

| Check | iPhone | Android |
|---|---|---|
| Every screen readable; no white flashes; text clear on every colour | [ ] | [ ] |
| Right and wrong answers are told apart by icon and words, not only colour | [ ] | [ ] |

## 4. Screen reader

iPhone: Settings → Accessibility → VoiceOver. Android: Settings → Accessibility → TalkBack.
(Swipe right to move, double-tap to press.)

| Check | iPhone (VoiceOver) | Android (TalkBack) |
|---|---|---|
| Onboarding: every button is read with a sensible name, in order | [ ] | [ ] |
| Lesson: options read as "…, option 2 of 4"; the selected one as selected; Check as disabled until an answer is chosen | [ ] | [ ] |
| After Check: the result and the explanation are read, and focus lands on Continue | [ ] | [ ] |
| × asks "Leave the lesson?"; Stay and Leave can be reached | [ ] | [ ] |
| Home: the ring reads like "6 of 10 min today"; stones read as done, current or locked; locked ones can't be opened | [ ] | [ ] |
| The hero's lines are read; the hero picture itself is skipped | [ ] | [ ] |

## 5. Reduce motion

iPhone: Settings → Accessibility → Motion → Reduce Motion. Android: Settings → Accessibility →
Remove animations.

| Check | iPhone | Android |
|---|---|---|
| A wrong option doesn't shake; no confetti; "+N minutes" appears without counting up | [ ] | [ ] |
| Sheets fade instead of sliding; the hero stays still | [ ] | [ ] |

## 6. Armenian everywhere

Switch to Հայերեն in Me.

| Check | iPhone | Android |
|---|---|---|
| Every screen and sheet is in Armenian (no English left, no "TODO-HY") | [ ] | [ ] |
| Armenian letters look right (Noto Sans Armenian), also in bold titles | [ ] | [ ] |
| A whole lesson in Armenian; "Read the passage" opens the Armenian Bible | [ ] | [ ] |
| The wording sounds natural (note anything odd under Problems) | [ ] | [ ] |

## 7. Offline and midnight

Airplane mode: turn it on after the app has loaded once.

| Check | iPhone | Android |
|---|---|---|
| Airplane mode: onboarding, lessons, Home and Me all work | [ ] | [ ] |
| Airplane mode: only "Read the passage" fails (the browser can't load), and the app is fine after you close it | [ ] | [ ] |
| Leave the app open on Home across midnight: today's ring goes back to 0, the streak stays | [ ] | [ ] |
| Next morning, before any lesson: the streak from yesterday is still shown | [ ] | [ ] |

## 8. Speed (cheap Android phone first)

Run `npx expo start --no-dev --minify` for these.

| Check | iPhone | Android |
|---|---|---|
| Cold start (app fully closed → Home visible) under 3 seconds | [ ] | [ ] |
| No visible lag between Continue and the next exercise | [ ] | [ ] |
| Scrolling Home and the path is smooth | [ ] | [ ] |

## Problems

| # | Phone | Screen | What happened |
|---|---|---|---|
| 1 | | | |

# Design

## Feel

Bright, playful and game-like: bold colours, chunky buttons you want to press, a lamp-lit road, celebrations when you finish, and a friendly hero who cheers you on. The words stay kind:
the game rewards effort and never shames (see "Words and tone"). The design must work just as well
in Armenian (longer words, its own punctuation) as in English, on a cheap Android phone as on an
iPhone.

**What we take from language-learning games, and what we don't.** We take the style: bright colours,
3D buttons, a lesson path, a mascot, short celebrations, sounds. We don't copy any app's character,
colours, font, icons or screens (store rules and the law forbid it, and Bible Steps should look like
itself). We don't use mechanics that punish or rank people: no hearts or lives, no gems or shop, no
leagues (D38).

## Colours (D29)

All colours live in `src/ui/tokens.ts`; components never use raw hex values. Two kinds of colour:

- **Fills** (buttons and banners) carry only icons or large bold labels (19 px, weight 800
  or more): at least 3:1 contrast with their label.
- **Text colours** for normal-size text: at least 4.5:1 on every background they are used on.

`tokens.test.ts` checks both rules in both themes. Status is never shown by colour alone: always an
icon and words too.

### Brand and status

| Token | Light | Dark | Used for |
|---|---|---|---|
| `primary` | `#1C7ED6` | `#4DABF7` | main buttons (Check, Continue), selection, focus ring |
| `primaryEdge` | `#1864AB` | `#1C7ED6` | the 3D bottom edge of primary buttons |
| `onPrimary` | `#FFFFFF` | `#0B1F33` | label on primary |
| `primarySoft` | `#E7F5FF` | `#16304A` | selected option |
| `primaryText` | `#1971C2` | `#74C0FC` | links and small blue text |
| `success` | `#2F9E44` | `#51CF66` | right-answer button and sheet header |
| `successEdge` | `#237A33` | `#2F9E44` | 3D edge |
| `onSuccess` | `#FFFFFF` | `#0B2A12` | label on success |
| `successSoft` | `#EBFBEE` | `#16301F` | right-answer sheet |
| `successText` | `#237A33` | `#69DB7C` | "Correct!" and other small green text |
| `error` | `#E03131` | `#FF6B6B` | wrong-answer button, destructive buttons |
| `errorEdge` | `#B02525` | `#E03131` | 3D edge |
| `onError` | `#FFFFFF` | `#2A0B0B` | label on error |
| `errorSoft` | `#FFF0F0` | `#3A1A1D` | wrong-answer sheet |
| `errorText` | `#C92A2A` | `#FF8787` | "Not quite" and other small red text |
| `streak` | `#FF922B` | `#FFA94D` | the flame icon (icon only, never under text) |
| `streakText` | `#B25400` | `#FFA94D` | the streak number |
| `gold` | `#FAB005` | `#FFD43B` | celebrations, goal met, certificates (dark text on it) |
| `supportAction` / `supportActionEdge` / `onSupportAction` | `#FAB005` / `#B77D00` / `#1D2433` | `#FAB005` / `#A06C00` / `#1D2433` | the Support button on Me: the original lamp's collar gold, its 3D edge and dark text (D92) |

### Course colours

Each course has its own colour for its course chip and catalog card, so courses feel like
different worlds.

| Course | Fill (light / dark) | Edge (light / dark) | Label on fill |
|---|---|---|---|
| Simple Bible | `#2F9E44` / `#51CF66` | `#237A33` / `#2F9E44` | white / `#0B2A12` |
| Deeper Bible | `#4C6EF5` / `#748FFC` | `#3B5BDB` / `#4C6EF5` | white / `#0F1420` |
| Apologetics | `#AE3EC9` / `#DA77F2` | `#9C36B5` / `#AE3EC9` | white / `#0F1420` |

A new course adds a row here first (same contrast rules).

### Neutrals

| Token | Light | Dark | Used for |
|---|---|---|---|
| `background` | `#FFFFFF` | `#0F1420` | screens |
| `surface` | `#FFFFFF` | `#182031` | cards, sheets, options |
| `surfaceAlt` | `#F3F6FC` | `#1F2940` | quiet blocks |
| `border` | `#E1E6EF` | `#2B3650` | card and option borders |
| `edge` | `#CBD3E1` | `#3A4766` | 3D bottom edge of white cards, options and secondary buttons |
| `locked` | `#E1E6EF` | `#2B3650` | unavailable controls |
| `text` | `#1D2433` | `#EEF2FA` | main text |
| `textMuted` | `#5A6275` | `#A7B0C3` | secondary text |

## Type (D28)

One family, Noto Sans Armenian, in weights 400, 600, 700, 800 and 900; Cyrillic letters use Noto
Sans, the same design, chosen by the letters in the text (D28, D99). Bold weights do much of the
playful work. Text scales with the phone's text size up to 200% (`maxFontSizeMultiplier` 2); layouts
wrap instead of cutting text.

| Variant | Size / line height | Weight | Used for |
|---|---|---|---|
| `display` | 40 / 48 | 900 | celebration numbers (+4, streak count) |
| `title` | 28 / 36 | 800 | screen titles |
| `heading` | 21 / 28 | 800 | card titles |
| `prompt` | 20 / 28 | 700 | exercise prompts |
| `button` | 19 / 24 | 800 | button labels (large text, so 3:1 applies) |
| `body` | 16 / 24 | 400 | most text |
| `label` | 15 / 20 | 700 | chips, option text, tabs |
| `caption` | 13 / 18 | 600 | hints, passage labels in lists |

## Shape and depth: "chunky 3D"

- Radius: 16 for buttons, cards and options; 24 for sheets; round for pills.
- **Buttons** have a 4 px bottom edge in their edge colour. Pressed, the button moves down 4 px and
  the edge disappears (100 ms). Disabled: `surfaceAlt` with `textMuted` label, no edge.
- **Cards and options**: 2 px `border` plus a 4 px bottom edge in `edge`. A selected option gets a
  `primary` border, a `primarySoft` fill and a `primaryEdge` edge.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48. Screen padding 16 (24 on tablets).
- Touch targets at least 48 × 48; options at least 60 high; lamps at least 48 square.
- Content width at most 560 on tablets, centred.

## Tab bar

Learn, Courses, Friends and Me share one footer that follows the theme with the road (D85):
deep navy in dark mode, white in light mode (`roadColors.*.tabBar`), extending through the bottom
safe area with a thin divider against the scene. Use steps, book, people and person outlines. The
selected tab has a rounded pill behind its icon (`tabPill`: a gold glow at night, light amber by
day), and its icon and bold label use `tabActive` (lamp gold at night, warm brown by day). Muted
labels and icons, and the selected icon on its pill, meet 4.5:1 in both themes.
Give each tab at least 48 dp in both directions. Every label stays on one line (D94): each tab
is as wide as its pill or measured label needs, the free space is shared equally, and when the
labels don't fit, all four shrink by the same factor. Tab labels grow with the text setting only
to 130%, and the bar keeps its height when the tab or language changes. Announce the full tab
name and selected state.

## The lesson path (S05 and Home)

The road follows the phone's light or dark setting (D85): a night scene in dark mode
([sketch](sketches/S05-road-night.png)) and a day scene in light mode
([sketch](sketches/S05-road-day.png)). Follow the lamp-lit road from the bottom up. At night: navy
sky, stars, gold-lit sand behind the learner, cold blue lamps ahead, the rising sun at the level's
end. By day: warm morning sky, soft hills with simple olive trees (near green hills for the first two
lamps of a level, far sandy hills up to the fifth, then sky), sand road lit gold behind, pale clay
lamps ahead, the sun as the level's end. Colours come from `roadColors.dark` / `roadColors.light`
through `useRoadColors()`; the artwork is static in both. The road curves smoothly through
alternating points based on lesson count and available width.

There is no separate header bar ([S05 top](sketches/S05-road-night.png)). The course and the
streak are chunky rounded pills (`RoadPill`: panel fill, 3D edge, 48 dp) on the scene: the course
pill has its colour dot, title and a chevron and opens the course switcher; the streak pill shows
the flame and number and reads "Streak: 7 days".

At the top of each level, a see-through level card shows "LEVEL 1", the title, the localized
count "2 of 7 lamps lit" and a gold progress bar (hidden from screen readers, because the words say
it). These are the only contents of the card (R14). A level whose pack isn't downloaded yet has no
bar and says "0 lamps lit".
Only the current and completed roads are visible. On first level completion the sun rises
when the learner returns, the next road fades in and the marker moves to the new top.
Scroll to the first new lamp. With reduced motion reveal and jump instantly. A missing pack
shows its download message only when reached. At the end of the course it marks the final level's finish.

| State | Appearance and action |
|---|---|
| Done | Lit clay lamp with a steady flame and warm pool of light. Tap for Repeat (D9). |
| Current | App lamp hero with a warm halo and a chunky Start button. Both open Continue’s target. |
| Unlocked | Numbered clay lamp with a play cue. Tap for Start (D41). |
| Not yet open | Numbered, unlit clay lamp, disabled. No padlock. |

Centre the highest unlocked lamp on open and on a course switch, with room above and below
even at the ends. Measure the header and banner at the current text size. A manual drag
takes over until a course switch or level reveal. Reduced motion always jumps directly.

The road lights up behind the learner. Only the visible current flame flickers, and only
with motion enabled. Stars and glows are static. Each lamp announces its lesson number,
title, state and any level ending. Allow 200% text, 48 dp targets, 4.5:1 text contrast and
3:1 meaningful graphics. The gallery shows all four states and the sunrise.

## Motion

All motion uses react-native-reanimated, and every reaction (haptics, sounds, hero moods,
confetti) is triggered through one module, `src/lib/moments.ts` (D37), never from screens.

| Moment | What moves | Time |
|---|---|---|
| Press | button or option drops 4 px onto its edge | 100 ms |
| Select | option pops slightly (scale 1 → 1.03 → 1) | 150 ms |
| Right answer | sheet slides up with ease-out, hero hops independently (happy) | 180 ms |
| Wrong answer | sheet slides up with ease-out, the option shakes independently and the hero reacts (oops) | 180 ms |
| Progress | the bar fills with a spring and a light shine | 300 ms |
| Three right in a row | a short "Three in a row!" banner above the bar (nothing saved) | 1 s |
| Lesson complete | confetti burst, "+4" counts up, today's ring fills, hero cheers; if a streak day was added, the hero's flame grows from the old size to the new | 1.5 s |
| Goal met / streak extended | the flame grows and the streak number flips up | 1 s |
| Level complete | S16 in its HeroSheet panel, hero cheers (jumps); back on the road the sun rises at the level's end and the next road fades in (S05) | 1.5 s |
| Pop-up (HeroSheet, D88) | slides up with ease-out, down on close; input never waits for it | 180 ms up, 120 ms down |

With "reduce motion" on: no shaking, bouncing or confetti; short fades only; pop-ups appear at once;
the hero shows a still pose. Celebrations never block the Continue button for more than 1 second.

## Sound (Step 3)

The 17 original MP3 cues (D91) share soft wood, clay, bells and plucked strings. Main actions,
selections, pairs, placements and ordinary sheets each have a cue. Feedback and celebration sheets
use the result sound alone. S09 plays one celebration in this order (D73, D91) — streak, daily goal,
then lesson or Practice completion. S16 uses the level or course cue. The road plays a sparkle
when the next level appears. Confirmed social events use the friend and group cues.

Sound effects can be turned off in Settings. Sounds respect silent mode, mix with other audio and
never carry meaning alone. The phone uses a bundled WAV for background reminders. See
`assets/sounds/LICENSES.md` for the cue list and commercial use.

## Haptics

Light tap on selection, "success" on a right answer, gentle "warning" on a wrong one, a short
"success" pattern on lesson complete. Never long vibrations.

## The hero (D36)

Bible Steps has a hero: the **App lamp**, a small blue oil lamp with a face whose flame is the streak.
It guides, cheers and keeps people company: a companion, never a judge. The full specification and
the drawings are in `docs/hero/` (`HERO-SPEC.md`, one SVG per mood, the flame at four streak
lengths, and `hero-overview.png`).

- **Rules:** an original character; never a person from the Bible, a saint, an angel or Christ; no
  religious symbol as its body; not resembling any other app's mascot.
- **Moods:** `idle`, `wave`, `happy`, `cheer`, `oops`, `thinking`, `reading`, `sleepy`. Motions:
  `docs/hero/HERO-SPEC.md`. Outside the road, all moods blink every 3–6 s, except cheer and sleepy.
- **The flame is the streak:** an ember at 0 days, full from 100 (formula in D36), always at full
  brightness (no grace days, D71). One finished lesson or Practice a day grows it. Moods change it for a moment (cheer flares, oops dips and leans; sleepy
  stays small). Every change springs.
- **Sizes:** `s` 48, `road` 64, `roadCurrent` 84 (the current lesson's lamp on the road, S05),
  `streak` 90 (Me's streak card, S10; it takes only a 64 box in the layout), `m` 96, `l` 160. Below 64 px the extras (thought dots, zzz, sparkles, wave
  lines) are left out.
- **Colours:** its own (`heroColors` in `tokens.ts`), the same in dark mode; only the shadow gets
  lighter.
- **Speech bubble:** short lines (under 60 characters) from the translation files, a few variants per
  moment picked at random. Also read by screen readers; the drawing itself is decorative.
- **Reduce motion:** still poses, and cross-fades between moods. The loops rest while the hero's
  screen is not in view or the app is in the background.
- **Never:** crying or sad faces, guilt ("I'm disappointed"), covering a question or an answer, more
  than one hero on a screen.

| Moment | Where | Mood | Example line |
|---|---|---|---|
| First open | S01 Language | `wave` | "Hi! Let's learn the Bible together, a few minutes a day." |
| Goal choice | S03 Daily goal | `happy` | "Pick what fits your day. You can change it later." |
| Home, lesson waiting | on the current road stop | `idle` | — |
| Home, goal met | on the current road stop | `happy` | "Goal met. See you tomorrow!" |
| Lesson intro | S06, small | `reading` | — |
| Right answer | S08, small | `happy` | "You got it!" |
| Wrong answer | S08, small | `oops` | "Close! Here's the answer." |
| Lesson complete | S09, large | `cheer` | "Great work. 4 minutes well spent." |
| Goal met | S09 | `cheer` | "Goal met. See you tomorrow!" |
| Level complete | S16 | `cheer` | "Level complete. What a journey!" |
| Course complete | S16 | `cheer` | "You finished the whole course. Well done!" |
| Practice start | S15 | `thinking` | "Let's go over a few tricky ones." |
| Loading, sync | anywhere | `thinking` | — |
| Late evening (from 20:00), goal not met | Home | `sleepy` | "There's still time for a short lesson." |
| Challenge goal reached | S23 | `cheer` | "Your group did it!" |
| Empty states and errors | any | `idle` / `oops` | "Nothing to practise today. Nice." |

**Technical contract:**

- Screens only ever use `<Hero mood size say />` from `src/ui/hero/`. They never import an animation
  library directly, and reactions (mood, line, haptics, sounds) come only from `src/lib/moments.ts`.
- The hero is drawn in code (react-native-svg + Reanimated): each `<g id>` of the drawings is a
  component with the same coordinates, in its own layer, so the parts line up and move as native
  view transforms. The streak reaches it through `HeroStreakProvider`, set once at the app's root.

## Icons

Ionicons from `@expo/vector-icons`, filled style for the game feel. Streak: `flame`. Read the
passage: `book`. Lesson states use clay lamps, the App lamp and a `play` cue for other open lessons. Practice: `barbell`.
Friends: `people`. Challenge: `flag`. Settings: `settings`. No religious imagery drawn by AI. The
app icon is designed with the hero (O1; the hero is decided, D36).

## Components (`src/ui/`)

| Component | Notes |
|---|---|
| `Screen` | safe area, background, optional scroll, keyboard-aware |
| `Text` | variants above; colour from tokens; role `header` for titles |
| `Button` | 3D: primary, secondary (white with `edge`), success, danger, ghost; loading and disabled; at least 52 high; full width at the bottom of a screen |
| `Card` | surface, radius 16, border + 3D edge, optional press feedback |
| `OptionCard` | answer option with radio semantics: role `radio`, checked state, label "<text>, option 2 of 4"; 3D; selected and right/wrong states |
| `Tile` | match-pairs and put-in-order item: role `button`, selected state, a label that names its state in words (matched, right place, wrong place); 3D; shakes on a wrong pair (not with reduce motion) |
| `RoadLamp` (`src/features/home/`, drawn with `ClayLamp`) | done, current, unlocked and not yet open on the night or day scene |
| `LevelBanner` | the level card: level number, title, "N of M lamps lit", gold bar |
| `RoadPill` | chunky pill on the road scene (course, streak); a button only with `onPress` |
| `ProgressBar` | thick (16), rounded, in the course colour (or fixed scene colours and a thinner height), spring fill with a shine; announces "3 of 7" |
| `ProgressRing` | today's minutes against the goal (react-native-svg); turns `gold` when met |
| `StreakChip` | flame + number; label "Streak: 5 days" |
| `Badge` | small pill: Draft, Not translated yet, Locked |
| `HeroSheet` | D88 rounded panel with lamp, title, kind line, optional box and safe primary action. Opens in 180 ms, closes in 120 ms, instant with reduced motion. Focus moves inside. Every pop-up uses it (shown through `Sheet` and `SheetHost`). |
| `RoadTabBar` | the tab bar (see "Tab bar") |
| `SceneCard` | a card on the road scene, in the scene's day or night colours |
| `Pressable3D` | the 3D press behaviour that Button, Card and OptionCard share |
| `Checkbox` | S11's consent boxes, with an optional link |
| `Avatar` | a preset avatar (Christian symbols, D83) in a circle |
| `CountUp`, `PopIn` | the counting minutes and the pop of a new number (S09) |
| `Hero` | the hero (see above) |
| `SpeechBubble` | the hero's line; accessible text |
| `Confetti` | Reanimated particles in course and gold colours; nothing with reduce motion |
| `IconButton` | 48 × 48, always has an accessibility label |
| `ListItem` | settings rows; title, subtitle, trailing icon or switch |
| `EmptyState` | hero, one line, optional button |

Screens use these components only. A new visual pattern becomes a component first.

## Words and tone

- Short, warm and upbeat. "Not quite" instead of "Wrong!". "Welcome back" instead of "You missed a
  day". Cheers are short and varied ("Nice!", "You got it!", "Great!").
- Never guilt: no "Your streak is in danger!". A streak that ended is a fresh start, never a loss:
  "Welcome back. One lesson starts a new streak."
- Celebrate effort, not perfection: "4 minutes well spent."
- Faith language stays humble and shared by all churches; no preaching in the interface.
- Every string lives in `src/i18n/locales/en.json` and `hy.json`, keys grouped by screen
  (`home.continue`, `lesson.check`, `hero.correct.1`). Use i18next plurals for counts; Armenian uses
  the forms `one` and `other`.

Armenian specifics:
- Full stop `։`, pause `՝`, question mark `՞` on the stressed vowel (not at the end), exclamation
  `՜`, quotes «».
- Armenian text runs about 30% longer than English: never fixed widths for text; test every screen
  in Armenian at the largest text size.
- Form of address: polite «Դուք» by default (O3).
- Terms from `content/glossary-hy.md`.

## Accessibility checklist (every screen)

- [ ] Every control has a role and a label in both languages; icon-only buttons too.
- [ ] Reading order makes sense with VoiceOver and TalkBack; after Check, focus moves to the result.
- [ ] Text at 200% wraps without cutting or overlapping.
- [ ] Normal text 4.5:1; large bold labels and meaningful icons 3:1.
- [ ] Nothing depends on colour alone; sounds never carry meaning alone.
- [ ] Reduce motion respected: no shaking, bouncing or confetti.
- [ ] The hero's lines are real text, read by screen readers; the hero never hides content.
- [ ] Touch targets at least 48 × 48.
- [ ] Works in dark mode.
- [ ] Unavailable lessons are announced as “not yet open” and can't be activated.

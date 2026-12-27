# The hero: the App lamp

Decided Dec 11 2026 (closes O12). The hero is a small oil lamp, "Your word is a lamp to my feet"
(Psalm 119:105). Its flame is the streak. It is built **in code** with react-native-svg + Reanimated,
not Rive. There is no `.riv` file.

See `hero-overview.png` for all moods at a glance.

## Files in this folder

| File | What it is |
|---|---|
| `hero-idle.svg` … `hero-sleepy.svg` | The eight moods, one file each |
| `hero-streak-0-ember.svg`, `-3`, `-30`, `-100` | The flame at different streak lengths (idle pose) |
| `hero-overview.png` | Everything on one sheet, for people |

Every SVG uses the same `viewBox="-10 0 220 215"` and the same coordinates, so the parts line up
between moods. Each part is a named `<g id="…">`. These are the parts to animate separately:

| Group | Notes |
|---|---|
| `shadow` | Squashes when the lamp jumps |
| `handle` | Static |
| `arms-back` | cheer (both arms up), oops (hand on head), wave (right arm up) |
| `body` | Edge layer (#1864AB), then the face layer (#1C7ED6), then the highlight. Same 3D edge as the app's buttons |
| `collar` | Gold rim the flame stands on. The flame's base is at (100, 90) |
| `flame` | Three teardrops: outer #FF922B, middle #FAB005, core #FFF3BF |
| `sparkles` | cheer only |
| `face` | Eyes, pupils, brows and mouth |
| `arms-front` | thinking (hand at chin), reading (holding the book) |
| `thought-dots`, `book`, `wave-lines`, `zzz` | Extras for one mood each |

## Colours

| Token | Hex |
|---|---|
| body | #1C7ED6 (primary) |
| edge | #1864AB (primary edge) |
| highlight | #4DABF7 |
| gold / gold dark | #FAB005 / #E8A200 |
| face ink | #10233B; brows #0B3C6E |
| flame | #FF922B, #FAB005, #FFF3BF |

Dark mode: keep the lamp's own colours (it is a character, not UI). Only the shadow gets lighter.

## Moods (from docs/design.md, "The hero")

| Mood | When | Pose | Motion idea |
|---|---|---|---|
| idle | Home, waiting | Soft smile | Flame flickers (scaleY 0.95–1.05, slight skew, ~1.2 s loop); body "breathes" (scaleY 1→1.02, ~3 s) |
| wave | Welcome, sign-in, first open | Right arm up, open smile | Arm rotates ±15° around the shoulder, 3 times |
| happy | Correct answer | Open smile | Small hop (−8 px) with squash on landing |
| cheer | Lesson or goal done | Both arms up, eyes closed happily, sparkles | Jump, arms up, sparkles pop and fade, flame flares to ×1.25 then settles |
| oops | Wrong answer | Hand on head, worried brows, "o" mouth | Quick shake (x ±4 px, 3 times); flame dips and leans |
| thinking | Hint, loading | Eyes look up-left, hand at chin | Thought dots appear one by one |
| reading | Lesson intro, a verse | Holding an open book, eyes down | Pupils move slowly left to right; blink now and then |
| sleepy | Home late in the evening (from 20:00) while today's goal isn't met | Eyes closed, tiny flame | Slow breathing; "z z" floats up and fades |

All moods also blink: every 3–6 s, the eyes squash to scaleY 0.1 for ~120 ms. Not in cheer or sleepy.

## The flame is the streak

The flame's base size comes from the streak. The mood then changes it for a moment.

- Height: `h = 14 + 78 × min(1, ln(1 + streak) / ln(101))`. That's 14 at a 0-day streak (an ember),
  about 37 at 3 days and 92 at 100+ days. Width ≈ `h × 0.33`.
- The flame always burns at full brightness. There are no grace days, so no "dimmer" look (D71,
  Dec 15, 2026): one finished lesson or Practice a day keeps the streak, a missed day starts it again
  from an ember.
- Mood changes: cheer ×1.25 for ~1 s, oops ×0.8 and lean −0.18, sleepy ×0.4. Every mood returns
  to the streak size afterwards.
- Change the size with a spring, never a jump.

## Rules

- Reduce motion on: no loops and no jumps. Show the mood's still pose, and cross-fade between moods.
- Sizes used by `<Hero size>`: 48 (streak counter), 84 (current lesson on the road), 90 (Me's streak
  card), 96 (cards), 160 (big moments). Below 64 px, hide
  extras (thought dots, zzz, sparkles, wave lines).
- Accessibility: the hero is decorative (`accessible={false}`). The words in `say` carry the meaning.
- Sounds and haptics still fire only from `src/lib/moments.ts`.

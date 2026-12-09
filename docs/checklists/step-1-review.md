# Step 1 review (Dec 9, 2026)

Read-only review of Step 1: no code was changed. Points 2–4 were checked by the `reviewer` subagent;
the rest by the main agent.

## Results of the commands

- `npm run verify`: 38 suites, 419 tests passed; `src/domain` branches 99.09% (threshold 95%);
  content (development) 11 files, 0 errors, 0 warnings. (The repeated Node "--trace-warnings" line
  is the harmless `localStorage` warning noted in 1.5.)
- `EXPO_PUBLIC_CONTENT_CHANNEL=production npm run validate:content`: 11 files, 0 errors, 0 warnings.
  Drafts don't fail here, and that is by design: D39 only fails an *approved* lesson whose other
  language isn't approved, and Task 5.3 item 4 (reworded with David during 1.6) keeps drafts out of store
  bundles instead of failing on them. With no approved lessons there is nothing to fail.
- `git status`: clean. Tracked env files: only `.env.example`. No key-like strings in the repo or its
  history. `.gitignore` covers `.env*.local`.
- `eas.json` `preview`: `"environment": "preview"` and `EXPO_PUBLIC_CONTENT_CHANNEL=preview`.
- Crash fix `7154e65`: committed; tests `R23, D27: in production with no approved lessons, Home shows
  a calm empty state` (`src/features/home/HomeScreen.test.tsx`) and the `D44:` cases in
  `src/config/env.test.ts`.

## "Done when", task by task

| Task | Item | Status | Proof |
|---|---|---|---|
| 1.1 | `npm run verify` passes on Windows | done | verify output above |
| 1.1 | Expo Go shows the app on both phones | done (David) | the 1.8 checklist, all green |
| 1.1 | Kit files unchanged | not recorded | no check in the log; `git log --stat 791aca9 -- AGENTS.md steps docs` would show it |
| 1.2 | Gallery right on both phones, themes, languages, largest text | done (David) | 1.8 checklist sections 2, 3, 6 |
| 1.2 | Armenian and Latin text share the font | done | `D28:` test, `src/ui/Text.test.tsx:7` |
| 1.2 | Buttons press down; hero shows eight moods | done (David) | gallery, 1.8 checklist |
| 1.2 | Tests pass, including contrast | done | `D29: contrast in the %s theme`, `src/ui/tokens.test.ts:46` |
| 1.3 | Validator passes; bad fixtures fail clearly | done | `src/content/rules.test.ts` (`validateContent` cases) |
| 1.3 | Production hides drafts, development shows `isDraft` | done | `R23: development shows drafts…`, `src/content/loader.test.ts:30`; `D32: … production never does`, `:38` |
| 1.3 | Reader link for sb-1-01 opens the right passage | needs David (not recorded) | checklist 6 covers "Read the passage" in Armenian only |
| 1.4 | Every listed rule and decision has a test with its ID | done | reviewer, list below |
| 1.4 | `src/domain` imports nothing outside itself | done | ESLint rule in `eslint.config.js`; reviewer |
| 1.5 | Storage tests: reload, duplicate, reset, migration, selectors | done | `src/state/progress.test.ts:17,28,36,45`, `settings.test.ts:25,64`, `selectors.test.ts:58,98` |
| 1.5 | On the phone, closing the app and restarting the phone keep everything | done (David) | 1.8 checklist section 1 |
| 1.6 | One wrong answer comes back; exactly one result | done | `src/features/lesson/LessonPlayer.test.tsx:49` |
| 1.6 | Leaving mid-lesson saves nothing | done | `LessonPlayer.test.tsx:110` |
| 1.6 | No chapter:verse text during a lesson | done | `LessonPlayer.test.tsx:132,143` |
| 1.6 | Whole lesson on the phone in English and Armenian | done (David) | 1.8 checklist sections 4, 6 |
| 1.7 | Onboarding end to end; the redirect; Home in four states | done | `src/features/onboarding/onboarding.test.tsx:46,51,58`; `HomeScreen.test.tsx:65,74,82,89` |
| 1.7 | Fresh install → onboarding → lesson → Home with streak 1 | done (David) | 1.8 checklist section 1 |
| 1.8 | Checklist all green on both phones | done (David) | log, Dec 9, 2026 |
| 1.9 | A friend installs from the link and finishes a lesson | not done | first preview build closed on start; fix `7154e65` needs a new build |
| 1.9 | An update reaches that phone after a restart | not done | waits on the item above |
| 1.10 | Validator passes; Armenian UI shows Armenian lessons, no "Not translated yet" | done (test) / needs David (phone) | `D32: in Armenian, the bundled lessons are Armenian…`, `src/content/loader.test.ts:86` |
| 1.10 | David has read and corrected every Armenian lesson | not done | `meta.author` still "AI draft, to be checked by David" in all five |

## Blockers (must fix)

None.

## Should fix

1. **R4: a locked lesson can be opened by its route.** `src/features/lesson/useLessonEntry.ts:9`
   (used by `src/app/lesson/[lessonId].tsx`) plays any visible lesson. A link such as
   `biblesteps://lesson/sb-1-05` opens a locked lesson and saves it, and by D41 the order is then
   skipped. Fix: check the lesson's state with `useLessonStates` and show `LessonUnavailable` when
   it is `locked`; add the test `R4: a locked lesson can't be opened by its route`.
2. **Wording close to a Bible translation** (non-negotiable 1: own words only).
   `content/courses/simple-bible/en/level-1/sb-1-04.json:50` ("passed by on the other side") and
   `sb-1-05.json:77` ("their words seemed like nonsense to them"). Fix: reword both, bump nothing
   (drafts, D17 keeps the IDs), and check the matching Armenian explanations
   (`hy/level-1/sb-1-04.json`, exercise `sb-1-04-e3`; `hy/level-1/sb-1-05.json`, exercise
   `sb-1-05-e6`).
3. **R14 is played on screen only for English.** `src/features/lesson/LessonPlayer.test.tsx:144`
   loads `'en'` only. Fix: run the same test for `['en', 'hy']`, choosing options by position.
4. **A pressable `Card` can have no label.** `src/ui/Card.tsx:12`: `accessibilityLabel` is optional
   even with `onPress`. Fix: make the props a union so `onPress` requires `accessibilityLabel`.
5. **Stale comment.** `src/state/settings.ts:60` says settings are "replaced by the defaults", the
   opposite of D43 and of line 61. Fix: delete line 60.
6. **Unused template packages.** `package.json`: `@expo/ui`, `expo-glass-effect`, `expo-symbols`,
   `expo-image`, `expo-device` aren't imported in `src/`. Fix: remove them with David's OK (they
   are dependencies the template added, not ones this project chose). Low priority.
7. **1.1 kit-files check not recorded.** Fix: compare the kit files with the first commit and note
   the result in the log.

**Fixed (Dec 9, 2026), at David's request:** items 1–5, one commit each (`d23eb59`, `1da17bd`,
`8840557`, `19a577f`, `a21e988`). Items 6 and 7 are left open.

## Left for David

1. **1.9:** set a valid `EXPO_PUBLIC_FEEDBACK_URL` (or none) in the EAS `preview` environment, make a
   new preview build, have a friend install it and finish a lesson, then publish a test update
   (`docs/sharing.md`).
2. **1.10:** read and correct the five Armenian lessons in
   `content/courses/simple-bible/hy/level-1/` (`sb-1-01` … `sb-1-05`, all still
   `"AI draft, to be checked by David"`), change `meta.author`, then `npm run bundle:content`.
   While there, decide on lesson 2's note about 6 January.
3. **1.3:** open the reader link for sb-1-01 in English on the phone and confirm the passage.
4. **Open questions from the log:** the flame colour contrast (1.2), «Անընդմեջ օրեր» for "streak",
   and the remaining Armenian UI strings.
5. **Gates before release (not Step 1):** reviewers approve the lessons (O11); the English lessons
   still say "Draft by Claude, to be edited by David".

## Rules and decisions checked (reviewer)

Implemented and tested with an ID-named test: R1, R4, R8, R10, R14, R15, R16, R22, R23, D2, D9, D16,
D17, D25, D26, D27, D28, D29, D30, D31, D32, D33, D36, D37, D38. Not testable in code in Step 1: D34
(sign-up, Step 2), D35 (a build rule; every dependency runs in Expo Go). No contradictions found.
`src/domain` is pure (only `./name.ts` imports, no clock or randomness), enforced by ESLint.
Non-negotiables: no Scripture quoted (apart from item 2 above), no verse numbers on screen, 143
translation keys in both languages, labels and roles on every control, no secrets, no raw colours,
haptics only in `src/lib/moments.ts`, the hero only through `<Hero />`.

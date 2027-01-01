# AGENTS.md: rules for AI coding agents

You are helping David build **Bible Steps**, a phone app for iPhone and Android that teaches the Bible
in short daily lessons, the way language apps teach languages. People pick courses (Simple Bible,
Deeper Bible, Apologetics…), set a daily goal, keep a streak, review their mistakes in Practice, and
learn with friends in weekly group challenges. First market: Armenia (Eastern Armenian + English + Russian).

David is an experienced developer but new to mobile. He works alone, about 10 hours a week, on
Windows. Explain what you did in plain words.

## Read before any task

1. The task you were given in `steps/NN-*.md`. Do only that task.
2. `docs/overview.md`: the big picture (status, what changed, how we work, the roadmap). Where it
   differs from the decisions, the decisions win.
3. `docs/product.md`: rules R1–R41. They are the source of truth.
4. `docs/decisions.md`: how to read the rules where they leave room (D1…). Binding, whatever the status.
5. Only the docs the task names: `docs/architecture.md`, `docs/screens.md`, `docs/design.md`,
   `docs/content-format.md`, `docs/curriculum.md`, `docs/privacy.md`, `docs/sharing.md`.
   `docs/README.md` says which doc covers what.
6. For a screen, its picture in `docs/sketches/` if there is one. It shows layout and content; the look
   (colours, type, components) comes from `docs/design.md`.

If neither the rules nor the decisions answer a question, stop and ask. When David answers, record
the answer as a new `D` entry in `docs/decisions.md` in the same change.

## Non-negotiables

1. **No Bible text in the app, and no chapter or verse numbers on screen (R14).** Never write
   Scripture from memory in code, tests, fixtures or content. Lessons summarise in their own words and
   link out with "Read the passage".
2. **Business rules live only in `src/domain/`**: pure TypeScript, no React, Expo or Supabase
   imports, no `Date.now()` or `Math.random()` inside (pass time and randomness in), explicit `.ts`
   import extensions. Every rule has a test whose name starts with its ID (`R10: …`, `D26: …`).
3. **The server is the authority (R29), from Step 2 on.** Official daily totals, streaks, unlocks and
   challenge points are computed only in Edge Functions, with the same `src/domain` code. The phone
   shows a preview and corrects itself from the server.
4. **All database writes go through Edge Functions (D24).** Every table has row-level security.
   There are no client insert, update or delete policies.
5. **Privacy.** Faith data is sensitive. Store only what R26 lists. Analytics only after consent, on a
   random install ID (R41). Never log or send emails, usernames, answers or reflections.
6. **Secrets.** Never put a Supabase secret (service-role) key or any other secret in app code, in
   `EXPO_PUBLIC_*` variables, in Git, in logs or in chat. App config is read only through
   `src/config/env.ts`. Never open, print or edit `.env.local`, `.env.server.local` or any other
   secret file; when a secret is needed, tell David which variable to set and where.
7. **No scope creep.** No feed, chat, posts, comments, public leaderboards or ads. Payments are
   limited to optional Support (D92) and Bible Heroes (D108). Never bundle paid lesson bodies
   or put them in public storage. Simple Bible and Deeper Bible stay free forever.
   Build what the task asks, nothing more.
8. **Every user-facing string is translated** (`hy`, `en` and `ru`, D99) and every screen is accessible:
   screen-reader labels and roles, text up to 200%, contrast at least 4.5:1, reduced motion respected.
9. **Playful, never guilt.** A bright, game-like design with the hero and celebrations, but a
   forgiving tone, gentle reminders, cooperative challenges and no guilt. The hero is an original
   character: never a person from the Bible, a saint, an angel or Christ, and never like another
   app's mascot. No AI-generated images of Christ, saints or sacred scenes. Never criticise any
   church.
10. **David runs anything that leaves this PC.** Never push to Git, deploy, run a migration on a
    cloud Supabase project, or publish a build or update (EAS Build, EAS Update, store uploads).
    Give David the exact commands instead.

## How to do a task

1. **Restate** the task in two or three lines and list the rule and decision IDs it touches.
2. **Plan**: files to add or change, tests to write, open questions. Wait for David's "OK" unless he
   told you to go ahead (auto run, see START-HERE.md).
3. **Tests first** for anything in `src/domain/`. Then build in small steps.
4. **Verify**: run `npm run verify:quick` before each commit; it checks what changed. Run the full
   `npm run verify` at the end of a task, before a merge into main, and always when payments, the
   database, sign-in, sync or `src/domain/` changed; it must pass (from Task 1.1 on). If something
   fails, re-run only what failed (the step, or `npm test -- <file>`) until it passes, then run
   the full check once. Never repeat a full run when no file changed. Never weaken, skip or delete
   a test; no `@ts-ignore`, no `eslint-disable`, no `any`. Show only the summary lines (the
   times table).
5. **Review ★ tasks**: for a task marked ★ in a step file, have the change reviewed with fresh eyes
   (a separate review pass that hasn't seen your reasoning) against the task's "Done when" list
   before you report, and fix every blocker it finds.
6. **Report**, briefly:
   - files changed;
   - rule → test mapping;
   - numbered checks David must do on his phone;
   - the commit message;
   - "What to know": two to four sentences teaching the one idea in this change that matters most.
7. Commit only when David asks, or when the auto-run rules say so. Messages use Conventional Commits
   with the task ID: `feat(1.6): lesson player`, `fix(2.7): retry after network loss`.
8. **One task per session.** After a task is committed, David starts a fresh session (clears the
   context) before the next one.
9. **Collect bugs and improvements in one file.** Whenever a review, test or task turns up a bug,
   should-fix item or improvement that is not fixed right away, add it to
   `docs/progress/backlog.md` (with file, line, why it matters and a short fix) so David can review
   everything in one list. Mark items done with their commit hash when fixed.

## Stop and ask before you

- change the meaning of a rule or decision, or the shape of a table that already holds data on a
  cloud project;
- add a dependency that `docs/architecture.md` doesn't list;
- add any new package with native code (one that needs a new development build), even one
  `docs/architecture.md` lists;
- touch a cloud Supabase project in any other way (non-negotiable 10 lists what you never do);
- change `app.json` identifiers (`ios.bundleIdentifier`, `android.package`, `scheme`);
- change native code (a new or upgraded native package, a config plugin, or a native setting in
  `app.json`): the change must also bump `version` in `app.json`, or updates will reach builds
  that lack the new native code (D90);
- delete user data, or any file you didn't create in this task.

## Stack (details and versions: docs/architecture.md)

Expo (latest SDK) + React Native + TypeScript (strict) · Expo Router, routes in `src/app/` · Zustand,
persisted in `expo-sqlite/kv-store` · Zod · i18next + react-i18next + expo-localization · Noto Sans
Armenian · Reanimated, expo-haptics · Jest (jest-expo), React Native Testing Library, fast-check.
From Step 2: Supabase (Auth with Apple and Google, Postgres with RLS, Edge Functions in Deno) and
development builds with EAS, and EAS Update (runtime version = the app version, D90). Built in
Step 3: the animated hero (the App lamp, drawn in code with react-native-svg + Reanimated, D36; no
Rive), sound effects (expo-audio), expo-notifications, and certificate sharing (react-native-view-shot
+ expo-sharing). Built in Step 4: push notifications through Expo (FCM on Android, D79) and invite QR
codes (react-native-qrcode-svg). Step 5 adds PostHog and Sentry.

Install Expo and React Native packages with `npx expo install <package>` so versions match the SDK.
When unsure about an Expo API, read the docs for the SDK in `package.json` (docs.expo.dev) instead of
guessing from memory.

## Commands

| Command | What it does |
|---|---|
| `npx expo start --dev-client` | Run the app in its development build (from Step 2; Step 1 used Expo Go) |
| `npm run start:local` | Run the development build against the local Supabase over Wi-Fi (D81) |
| `npm run verify` | The full check: typecheck + lint + every test with coverage + content, strings and domain checks, each timed; CI runs it on every push |
| `npm run verify:quick` | Daily check of what changed: incremental typecheck, lint and related tests of the changed files, the other checks only if their files changed (`-- --since=<ref>` for committed work) |
| `npm test -- <pattern>` | Run matching tests |
| `npm run validate:content` | Check lessons against docs/content-format.md |
| `npm run check:strings` | Check the hy, en and ru UI strings (missing, TODO-HY/TODO-RU, plurals, number formats, Russian style) |
| `npm run check:release` | Production gate (D99): production content plus every app text in every language; EAS runs it on production builds |
| `npm run check:release-bundle` | Export the preview and production bundles and check the test course isn't in them (D69) |
| `npm run strings:report` | Rewrite docs/progress/hy-review.md and ru-review.md: Armenian and Russian texts to check, by screen |
| `npm run bundle:content` | Regenerate the bundled-lesson index after adding or moving lessons |
| `npm run people:import -- <zip>` | Bring in a People of the Bible zip (replaces `content/courses/bible-people` and `content/people.json`, D98) |

| `npm run db:reset` / `db:test` / `db:types` | Rebuild the local database, run the pgTAP tests, regenerate `src/api/database.types.ts` |
| `npm run sync:domain` | Copy `src/domain` into `supabase/functions/_shared/domain` (`check:domain` checks the copy) |
| `npm run functions:test` | Run the Edge Function tests (Deno) |
| `npm run auth:test` | Real sign-ins against the local Supabase: email codes, the unconfirmed-email attack, names removed (D105) |
| `npm run db:username-words` | Write the username word lists as a migration (D80; `check:username-words` checks it) |
| `npm run catalog:publish -- --target dev` | Publish the lesson catalog to a Supabase project (David runs it on cloud projects) |
| `npm run packs:build -- --target dev` | Build public and private sets with separate manifests under `dist/packs/dev/` |
| `npm run packs:upload -- --target dev` | Require private heroes-premium, publish the catalog and both sets to their respective buckets, manifests last (D65, D108). David runs this on cloud projects |

## Windows

David uses Windows and PowerShell. npm scripts must work on Windows and Linux: use `cross-env`, `tsx`
and Node scripts; no bash-only commands such as `rm -rf`, `cp` or `export VAR=…`. Line endings are LF
(`.gitattributes`). Paths in code use `/`.

## Code standards

- TypeScript `strict` and `noUncheckedIndexedAccess`. No `any`: use `unknown` and narrow with Zod.
- Screens in `src/app/` stay thin. They compose components from `src/features/` and `src/ui/`.
- Colours, spacing, fonts and sizes come only from `src/ui/tokens.ts`. No raw hex values elsewhere.
- Expected failures return a `Result` (`{ ok: true, value } | { ok: false, error }`). Don't throw
  across module boundaries.
- Haptics, sounds, confetti and hero reactions are fired only from `src/lib/moments.ts`; screens show
  the hero only through `<Hero />` (D36, D37).
- No `console.log` in committed code. Use `src/lib/log.ts`, which is silent in production.
- Files under about 300 lines, named exports, components in PascalCase files.
- Tests sit next to the code (`thing.ts` + `thing.test.ts`). UI tests find elements by role, label or
  text, as a user would.

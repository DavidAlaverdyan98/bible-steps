# Bible Steps — Documentation 2.0

> The big picture for people and agents. Source: the Claude Doc "Bible Steps — Documentation 2.0" (Dec 20, 2026). Where this file and `docs/decisions.md` differ, the decisions win.

Dec 20, 2026 · @David

## Overview and status

Bible Steps is a Duolingo-style app for learning the Bible in short daily lessons, in Eastern Armenian and English, built solo by David on a low budget. The code for Steps 1–4 is written; the app is roughly 75–80% done by code and 55–60% done towards a store launch, with launch estimated for March–April 2027.

The biggest remaining work is not code: lessons (content), real-world testing with testers, the iPhone version and the store release.

| Area | Done | What’s left |
| --- | --- | --- |
| App features (Steps 1–4) | \~90% | Three-account test (4.8), fixes from testers |
| Design and game feel | \~80% | Final app icon and splash screen |
| Server and security | \~85% | Separate production server (Step 5), backups |
| Content (lessons) | \~15% | Simple Bible levels 1–2 and Deeper Bible level 1 exist; 190 more lessons planned |
| Real-world testing | \~10% | The tester Gate (two weeks) has not started |
| iPhone | \~20% | Apple Developer account, iPhone build, Sign in with Apple, iPhone push |
| Store release (Step 5) | \~5% | Listings, privacy policy online, domain, store review, legal check (O7) |
| After launch (Step 6) | 0% | Monitoring, moderation routine, updates |

Work happens on branch `step-4`, which now holds Steps 3 and 4 plus the redesign; `main` still ends at Step 2 (tag `step-2-done`). The code is backed up in the private GitHub repository `DavidAlaverdyan98/bible-steps`.

## What changed since Documentation 1.0

Documentation 1.0 (Dec 8, 2026) described the plan; since then Steps 1–4 were built and several core choices changed. The full record is in `docs/decisions.md` (D1–D91).

| Date | Change | Decision |
| --- | --- | --- |
| Jan 1 | Bible Heroes bundles each hero's free introduction and separates paid lessons into private packs. Subscription sales will follow the [approved plan](plans/bible-heroes-subscription.md). | D108 |
| Jan 1 | Facebook sign-in removed (David's decision; it may come back): email, Google and Apple (iPhone) remain | D105 |
| Jan 1 | Start page after the language (Apple, Google, email, "Continue as a guest"); no course, goal or lesson in onboarding and no sign-up screen after lesson 1; Courses open on Home, which remembers the course; preview builds pay with the test source | D106 |
| Dec 31 | Email with password (6-digit codes, no links) next to Apple and Google; no names kept | D105 |
| Dec 20 | Every pop-up uses one shared “hero sheet”: rounded panel, hero on its top edge, fast slide with no bounce | D88 |
| Dec 19 | Me page redesigned (streak week as lamps, all-time totals from the server) and a separate Settings screen | D86, D87 |
| Dec 19 | Course path is now the lamp-lit road; it follows the phone’s light or dark mode (day scene / night scene) | D85 |
| Dec 18 | Hourly clean-up of push tickets older than 24 hours (privacy promise) | D84 |
| Dec 18 | Christian profile symbols replace the abstract avatars | D83 |
| Dec 18 | Reports are checked daily and acted on within 24 hours | D82 |
| Dec 17 | Runtime version follows the app version (1.1.0); bump it on every native change | D90 (replaces D72) |
| Dec 15–17 | Friends, invites, weekly group challenges, push notifications and one-person moderation built | D74–D81 |
| Dec 15 | Streak rule: one finished lesson or Practice a day keeps the streak; a day without one resets it; no grace days | D71 (replaces D5) |
| Dec 11 | Hero chosen: the App lamp, drawn and animated in code, no Rive | D36, O12 |
| Dec 10–11 | Reminders, lesson packs, Practice queue, sounds and the speed readout | D64–D70, D73 |
| Dec 9 | Accounts and sync: sign-up required after the first lesson, Google sign-in, server is the source of truth | D34, D56–D63 |

Tools changed too: Rive was removed, Firebase was added (Android push only), the project moved to GitHub, and work now also runs through T3 Code next to Claude Code.

## Product

The daily loop is: open the app, see the road and the streak, do one short lesson, see the lamp grow. Everything else supports that loop without turning faith into a competition (no leagues, hearts or rankings, D38).

| Area | What it does today |
| --- | --- |
| Lessons | Short lessons of five exercise types (choose, match pairs, order events, fill the gap and more); a wrong answer shows the right one with a short explanation; Bible text is never stored in the app, a lesson links to the passage instead (R14, D25) |
| Courses | Simple Bible and Deeper Bible exist; Apologetics is planned; several courses can run at once and share one daily goal |
| Streak and goal | One finished lesson or Practice a day keeps the streak; a missed day resets it (D71); the daily goal in minutes is a personal target with its own ring |
| Practice | A review queue of earlier items, weakest first; its minutes count toward the goal and the streak |
| Reminders | At most one gentle reminder a day at a chosen time, skipped once a lesson is done |
| Accounts and sync | Sign-up after the first lesson (Google; Apple waits for the Apple account); the server is the source of truth; results are saved on the phone first and synced |
| Friends | Usernames and Christian symbol avatars; friends by invite link or exact username; remove, block and report |
| Challenges | Weekly group goals for 2–5 friends; only server-accepted lessons count; no rankings, only the shared target |
| Push | Android push for challenge joins and a reached target (iPhone later) |
| Moderation | David reviews reports in the Supabase dashboard, can rename a username and mark a report handled; Contact us in Settings |
| Me and Settings | Profile, streak week as seven lamps, all-time totals from the server, course progress; Settings holds account, sync status, sounds, language, goal, reminders |

Languages: Eastern Armenian with the polite «Դուք» form and English (O3); every text exists in both, and Armenian text goes through `docs/progress/hy-review.md`.

## Design 2.0

The design is built around one idea from Psalm 119:105: a lamp that lights the path. The hero is a lamp, the streak is its flame, and the course path is a road lit by the lessons you finish.

- **The App lamp (hero).** A blue clay lamp with the buttons’ chunky 3D edge, a gold collar and a flame; eight moods (idle, wave, happy, cheer, oops, thinking, reading, sleepy); drawn in code with react-native-svg and Reanimated (`docs/hero/HERO-SPEC.md`).
- **The flame is the streak.** Its height grows with the streak and becomes an ember after a missed day; it springs, never jumps.
- **The lamp-lit road (S05).** Each finished lesson is a lit clay lamp that lights the road behind you; lessons ahead are unlit lamps with their number, with no padlocks; the current lesson is the hero with a Start button; each level ends at a sunrise, and the next level stays hidden until this one is done.
- **Night and day.** The road and every screen follow the phone’s dark or light setting: a starry night scene, or a warm morning with hills and olive trees (D85).
- **Header and tab bar.** Course and streak as rounded pills over the scene, a see-through level card with a gold “lamps lit” bar; the active tab has a pill behind its icon.
- **Hero sheets (D88).** Every pop-up is the same rounded panel with the hero on its top edge: answer feedback (happy for correct, oops with the right answer for wrong), warnings, danger confirmations and celebrations. It slides up in about 180 ms with no bounce, and its buttons work from the first frame.
- **Celebration rule (D36).** A correct answer gets the small “happy” reaction; the full “cheer” with sparkles is kept for completions: lesson, goal, level and course.
- **Sound and haptics.** Seventeen original lamp sounds (D91) follow the silent switch and the Sound effects setting. In-app cues go through `src/lib/moments.ts`. The phone plays the bundled reminder when the app is in the background.
- **Accessibility.** Labels on every control, 48 dp touch targets, contrast checked in both modes, reduce motion respected, layouts tested at 200% text and in Armenian.

The design sketches live in `docs/sketches/` (road, Me, Courses and feedback sheets, night and day) and on the design canvas “Bible Steps lesson path concepts”.

## Architecture and tech stack

The app is one Expo (React Native) codebase for Android and iPhone; Supabase is the whole backend, the server decides what counts, and every write goes through an Edge Function (D24).

| Layer | Technology | Notes |
| --- | --- | --- |
| App | Expo SDK 58, React Native 0.88, React 19, TypeScript (strict), Expo Router | Screens in `src/app`, business rules in `src/domain` (copied to the server, D23) |
| State on the phone | Zustand, expo-sqlite key-value store, Zod | Progress is saved on the phone first, then synced |
| Look and feel | react-native-svg, Reanimated 4, expo-haptics, expo-audio, Noto Sans Armenian (+ Noto Sans for Cyrillic, D99) | Hero and road drawn in code |
| Phone features | expo-notifications, expo-sharing + react-native-view-shot, expo-network, Google Sign-In | Apple sign-in prepared |
| Server | Supabase: Postgres with Row Level Security, Auth, Storage, Edge Functions in Deno | Functions: sync, enrollment, update-profile, delete-account, friends, challenges |
| Push | Expo Push Service + Firebase Cloud Messaging (FCM V1) | Android only until the Apple account (APNs) |
| Builds | EAS Build (development, preview, production) and EAS Update | Runtime version = app version, now 1.1.1 (D90, D91) |
| Testing | Jest + React Native Testing Library, fast-check, pgTAP, Deno tests, GitHub Actions CI | `npm run verify` runs everything |

**Environments.** There is one cloud Supabase project today, `bible-steps` (ref `uraqheudeaftdeywbfkv`, the dev server); development and preview builds both use it. A separate production project comes in Step 5. A local copy of Supabase runs in Docker for safe server work.

**Content channels.** Each build type has a channel (development, preview, production). Drafts show only in development; preview and production show approved lessons only; the test course never leaves development.

**Where lessons and progress live.**

- Lesson source files: `content/courses/…` in the project and on GitHub.
- Level 1 of each course: built into the app, works offline from the first open.
- Levels 2 and up: lesson packs in Supabase Storage, downloaded once and kept on the phone.
- The lesson list (catalog, with draft or approved status): a Postgres table on the server.
- Progress, streak and totals: saved on the phone first, the official copy on the server.

New lessons reach phones without an app update: publish the catalog, upload the packs, and phones pick them up on their next sync.

## How we work

Agents write the code, David decides and runs everything that touches the cloud, builds or GitHub. The rules every agent follows are in `AGENTS.md`; `CLAUDE.md` only adds Claude-specific notes.

**Agents and tools.** Claude Code (main builder) and optionally Codex or Google Antigravity, run in Cursor’s terminal or through T3 Code. This chat is for planning, reviews, designs and Armenian checks.

**Rules agents never break.** Never open `.env.local` or `.env.server.local`; never push, deploy, run cloud migrations or publish builds or updates (they give David the commands); no new native packages without asking; one commit per item with tests; `npm run verify:quick` before every commit and the full `npm run verify` at the end of a task (AGENTS.md, step 4).

**Branches.**

- `main` ends at Step 2; `step-4` is the working branch with everything since.
- New work starts on its own branch from `step-4`, then merges back: `git switch step-4`, `git switch -c <name>`, …, `git merge <name>`, `git push`.
- Merge one way only: locally, or through a GitHub pull request, never both.
- Only one agent per branch at a time. T3 Code worktrees must start from `step-4`, not `main`.

**A task, start to finish.**

1. Fresh agent session; the prompt says: read AGENTS.md, plan first, wait for OK.
2. Paste the plan here for a check, then approve it.
3. The agent builds, tests and commits.
4. Run the cloud commands it lists, test on the phone, merge, `git push`.

**Cloud commands (dev server).**

- Database changes: `npx supabase db push --remote --dry-run`, read the list, then `npx supabase db push --remote` (always with `--remote`; without it the command goes to the local Docker database).
- Server functions: `npx supabase functions deploy`.
- Lessons: `npm run catalog:publish -- --target dev` and `npm run packs:upload -- --target dev` (targets are local, dev, prod).

**Builds and updates.**

- Daily testing: the development build plus `npx expo start -c --dev-client`; code changes reach the phone through Metro with no rebuild.
- A standalone app to show people: `npx eas-cli@latest build -p android --profile preview` (it replaces the dev build on the same phone).
- Code fixes to preview users: `npx eas-cli@latest update --channel preview --environment preview --message "…"`.
- A new build is needed only for native changes, and then the app version goes up (D90).

## Content plan

Each course is planned at 20 levels of 5 lessons (`docs/curriculum.md`); 15 lessons exist, 190 are still to write, and launch needs Simple Bible levels 1–6 and Deeper Bible levels 1–4.

| Course | For whom | Path of the 20 levels | Written |
| --- | --- | --- | --- |
| Simple Bible (sb) | Beginners | Life of Jesus, his teaching, creation, the patriarchs, Joseph, Moses, the wilderness, the land, Ruth and Samuel, David, Solomon, the prophets, exile, the promised Saviour, Jesus’ childhood, teaching, encounters, the cross, the resurrection, the early church | Levels 1–2 (level 2 draft) |
| Deeper Bible (db) | People who know the stories | Genesis, Exodus, law and land, judges and Ruth, the kingdom, wisdom books, the divided kingdom, Isaiah, exile, return, the world of Jesus, the four Gospels, the kingdom of God, who Jesus is, the cross, Acts, Paul, his letters, other letters, Revelation | Level 1 (draft) |
| Apologetics (ap) | Questions about faith | Planned, not yet outlined | None |

**How a level is made.**

1. An agent drafts one level of each course per session, in Armenian and English, with all five exercise types, following `docs/content-format.md` and `content/glossary-hy.md`.
2. David and a reviewer check the facts, the theology and the Armenian; ideally two reviewers from different churches (O11).
3. The lessons are marked approved, then published: `catalog:publish` and `packs:upload` to the dev server.

**Rules for lesson text.** No Bible text is stored, only a reference that opens the passage (English NIV, Armenian New Etchmiadzin, O4); no chapter and verse numbers in the text itself; polite «Դուք»; the Armenian full stop «։» and question mark «՞» used correctly.

Reviewing, not writing, is the bottleneck: levels after launch go out as packs without an app update.

## Roadmap and next steps

The next milestone is the tester Gate for Steps 3 and 4 together; after it come the store release (Step 5) and launch in spring 2027, with lesson writing running the whole way.

| Phase | When | Main work | Gate at the end |
| --- | --- | --- | --- |
| Finish Steps 3 and 4 | Dec 2026 to Jan 2027 | Three-account test (4.8), phone checklist and fixes, preview build for testers, legal check (O7), second course reviewed | Tester Gate: 2 testers, 2 weeks, no blocking bug |
| Step 5: release | Feb to Mar 2027 | Production server (5.3), website and legal pages, store listings and privacy, Apple account and iPhone build, beta and pre-release audit | Gate 3, then launch: 99% crash-free sessions, 25% of testers active after a week |
| Step 6: live | From Apr 2027 | Release and hotfix runbooks, daily report check, new levels as packs, online-first decision, 90-day review | None |

Content runs alongside all phases: Simple Bible levels 3 to 6 and Deeper Bible levels 2 to 4 reviewed before launch; the rest as packs after.

The tester Gate combines Steps 3 and 4: two testers who know each other use lessons, Practice, friends and a challenge for two weeks. Before it: the three-account test, the phone checklist, the legal check (O7) and the second course reviewed. Google Play also requires new personal developer accounts to run a closed test with at least 12 testers for 14 days before production access; check the current rule when Step 5 starts.

**Next actions, in order.**

- [ ] Run the three-account test (`docs/checklists/step-4-acceptance.md`)
- [ ] Finish the phone checklist and fix what it finds
- [ ] Review and approve Deeper Bible level 1 and Simple Bible level 2, then publish them
- [ ] Settle the legal check (O7)
- [ ] Build the preview from `step-4` and start the two-week tester Gate
- [ ] Merge into `main` and tag `step-3-done` and `step-4-done` after the Gate

## Open decisions, risks and things postponed

Three items block real users: the legal check (O7), enough reviewed lessons, and the tester Gate. The rest can wait until Step 5.

| Item | Current default | Needed by |
| --- | --- | --- |
| O7 Legal check in Armenia: consent text, minimum age, data-protection notice, privacy policy | To do with a lawyer | Before real testers sign up |
| Online-first or online-only | Keep offline for now; online-first is about 1 task, online-only 4–6 tasks; decide on a separate branch after the Gate | After the Gate |
| O1 Armenian app name and the final icon | “Bible Steps”; Armenian name to choose | Step 5 |
| O8 Crash reports | On by default with a switch in Settings | Step 5 |
| O9 Declare learning progress as sensitive “religious beliefs” data in store privacy forms | Yes, the safe choice | Step 5 |
| O10 Domain for invite links and the website | Buy one (about $11 a year); a placeholder is in the code | Before invites work by https link |
| O11 Who reviews lessons | Two reviewers from different churches | Now |
| O13 Revoke the Apple token on account deletion | Decided; build before the first Apple sign-in | iPhone work |
| Apple Developer account ($99 a year) | Not yet | iPhone build, Apple sign-in, iPhone push |
| Support email | Placeholder in the app | Step 5 |

**Risks.**

- Content falls behind the code: launch slips by months if lesson writing waits.
- Nobody but David has used Steps 2–4: real use will find bugs that tests did not.
- The free EAS build queue can take over an hour; plan builds before breaks.
- The cloud dev server is shared by development and preview builds until the production server exists.

**Postponed on purpose.** iPhone (Apple account), the production server (Step 5), about 20 lower-priority audit findings and backlog items (`docs/progress/audit.md`, `docs/progress/backlog.md`), deleting old branches and worktrees.

## Maintenance guide

To keep the app running after launch, David needs a working grasp of five things; the rest the agents can handle.

**Learn first.**

1. Supabase: SQL basics, the dashboard, migrations, Edge Function logs, and above all Row Level Security, where a mistake leaks data.
2. Expo and EAS: development, preview and production builds, EAS Update, when a new build is needed, yearly SDK upgrades.
3. TypeScript and React basics: enough to read a screen file.
4. Git and GitHub: branches, merges, pull requests, going back to an earlier version.
5. The store consoles (from Step 5): Google Play Console and App Store Connect.

**Good to understand.** Saved-data migrations on the phone (Zustand), the i18next text files, push keys (FCM, later APNs), and how to run and read the Jest tests.

**Recurring chores.**

- Every day after launch: check reports and act within 24 hours (D82, `docs/runbooks/moderation.md`).
- Every release: test on a preview build first, then publish.
- Every new lesson batch: review, approve, publish the catalog and packs.
- Every year: Expo SDK upgrade, Google Play’s new Android target version, Apple Developer renewal.
- Ongoing: watch Supabase usage (a free project pauses after a week without use; a live app needs a paid plan) and crash reports.

Secrets stay out of chats and out of Git: the Supabase secret key lives only in `.env.server.local`, and the Firebase private key was uploaded to EAS and deleted from the PC.

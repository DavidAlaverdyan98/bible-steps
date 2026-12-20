# Step 4 — Friends and challenges

> **Built.** Where this differs, docs/decisions.md wins.

**In short:** usernames and preset avatars, friends through invite links or exact usernames, remove,
block and report, weekly group challenges, and push notifications for them.

**Roadmap:** Phase 7, Friends and challenges (Nov 15 2027 – Jan 9 2028).

## Goal

Learning together without turning faith into a competition: friends see each other's streaks and
courses, and small groups share one weekly target. No feed, no chat, no rankings.

## Done when

- The three-account test (Task 4.8) passes.
- A blocked user can't find, invite or challenge the person who blocked them.
- Store rules for user-generated content are met: filter, report, block, contact email.

## In this step

Rules: R26 (username, avatar), R34–R40. Decisions: D19–D21. Docs: screens (S18–S24), architecture
("Tables", "Notifications"), privacy ("Moderation").

## Not in this step

Messages, comments, photos, public profiles, leaderboards (never in v1).

## Before you start (you)

1. Buy the domain for invite links and the website (O10), and point it at a free GitHub Pages site
   (the agent prepares the files in Task 4.4).
2. Push notifications: in EAS credentials, add an APNs key (Apple) and FCM V1 credentials (Google
   Firebase project). The agent explains each step.
3. Collect offensive-word lists for Armenian, Russian and English, including Latin spellings, with
   help from friends; the agent drafts a starting list for you to correct.

## How to run a task

```text
Do Task 4.N from steps/04-friends-and-challenges.md. Read AGENTS.md first. Plan, then wait for my OK.
```

## Tasks

### Task 4.1 — Usernames and preset avatars

**Docs:** screens (S18) · **Rules:** R26, R37 · **Decisions:** D19

What to build:

1. `src/domain/username.ts`: `checkUsername(name, lists)` → ok or a reason (length, characters, dots,
   offensive, reserved). Word lists in `src/domain/data/` (data files, not code). Tests.
2. Migration: `profiles.username` (citext, unique), `avatar_id`, `challenge_push_muted`.
   `update-profile` checks usernames with the same function and answers "taken" without revealing
   anything else.
3. 16 preset avatars drawn in code (simple shapes and colours from the tokens; no faces of saints, no
   sacred imagery).
4. S18: the username field with live checks and the avatar grid. Asked the first time someone opens
   Friends.

Done when:

- [ ] Offensive and reserved names are refused in all three languages; two people can't take the same
      name in different letter case.

### Task 4.2 — Social tables and security ★

**Docs:** architecture ("Tables") · **Rules:** R35, R36 · **Decisions:** D20, D21, D24

What to build:

1. Migration: `friendships`, `invites`, `blocks_reports`, `challenges`, `challenge_members`,
   `push_tokens`, with cascading deletes and RLS (own rows only, no client writes).
2. `get_friends()` (security definer): for accepted friends only, returns username, avatar, current
   streak and active course IDs (R35), and nothing else.
3. pgTAP tests: a user sees only their own friendships; `get_friends()` exposes only the R35 fields; a
   blocked user is invisible to the blocker's searches and invites.

Done when:

- [ ] `npm run db:test` passes with the new tests.

### Task 4.3 — The friends function ★

**Docs:** architecture ("Edge Functions") · **Rules:** R34, R36 · **Decisions:** D20

What to build: `supabase/functions/friends/` with actions, each tested:

1. Invites: create (7 days, 5 uses), revoke, open (creates a request the inviter must accept).
2. Search by exact username (case ignored); no partial matches, no lists; blocked users get "not
   found".
3. Requests: send, accept, decline, cancel; remove a friend.
4. Block (also removes the friendship and pending requests) and unblock; report with a reason from a
   fixed list and an optional short note (at most 200 characters).
5. Rate limits: at most 20 requests and 20 searches per hour per user.

Done when:

- [ ] Deno tests cover every action, including blocked and rate-limited cases.

### Task 4.4 — Friends screens and invite links

**Docs:** screens (S19–S22) · **Rules:** R34–R36 · **Decisions:** D20

What to build:

1. The Friends tab (S19): requests, friends with streak and courses, active challenges, Add friend.
2. Add friend (S20): share the invite link (system share sheet), show it as a QR code, find by exact
   username.
3. Friend profile (S21): remove, block, report; no messages.
4. Invite links: `https://<domain>/i/<code>` as an iOS universal link and Android app link, falling
   back to `biblesteps://invite/<code>`. The route `invite/[code]` (S22) shows who invited you and
   sends the request (after sign-up if needed).
5. `app.json`: `ios.associatedDomains` and an Android intent filter with `autoVerify` for the domain
   (new development builds needed; tell David).
6. Website files for GitHub Pages in `website/`: `.well-known/apple-app-site-association`,
   `.well-known/assetlinks.json`, and an `/i/` page that sends people without the app to the store.
7. Settings: Blocked users (unblock).

Done when:

- [ ] An invite link opened on a phone with the app goes straight to S22; without the app it opens
      the website page.

### Task 4.5 — Weekly group challenges ★

**Docs:** screens (S23, S24) · **Rules:** R38, R39 · **Decisions:** D21

What to build:

1. `src/domain/challenge.ts`, tests first: `pointsFor(result, challenge, member)` (accepted first
   completions and accepted Practice sessions only, inside the window, after joining, D21) and
   `challengeWindow(createdAt)`.
2. `supabase/functions/challenges/`: create (2–5 members, accepted friends only, at most 3 active per
   user), invite, join, leave. `sync` adds points when it accepts results and returns challenge
   summaries.
3. Screens: New challenge (S24) and Challenge (S23) with the shared progress bar, members sorted by join
   time (never by points), days left, and a calm summary at the end.

Done when:

- [ ] Points match D21 in tests, including repeats (no points) and results finished before joining.

### Task 4.6 — Push notifications ★

**Docs:** architecture ("Notifications") · **Rules:** R40

What to build:

1. Ask for notification permission when the user first joins or creates a challenge; save the Expo
   push token through `update-profile` into `push_tokens`.
2. `_shared/push.ts`: send through the Expo push API; check receipts later and delete dead tokens.
3. Send exactly one notification when a friend joins your challenge, and one when the group reaches its
   target; none when the user muted challenge notifications (Me → Notifications).

Done when:

- [ ] Both notifications arrive on both phones, once each, and never when muted.

### Task 4.7 — Moderation for one person

**Docs:** privacy ("Moderation") · **Rules:** R36, R37

What to build:

1. SQL views for the Supabase dashboard: open reports with the reported username and reason; usernames
   reported more than once.
2. An admin-only SQL function `rename_username(user_id, new_name)` (run by David in the SQL editor,
   never callable from the app) and `mark_report_handled(id)`.
3. Me → Contact us (the support email) and a short moderation guide in
   `docs/runbooks/moderation.md`.

Done when:

- [ ] David can see a test report, rename the user and mark it handled in under five minutes.

### Task 4.8 — Three-account acceptance test ★

What to build: `docs/checklists/step-4-acceptance.md`, run by David with three accounts on two
phones (sign out and in as needed):

1. A invites B by link; B accepts the request; A accepts; both see each other's streak and courses.
2. A finds C by exact username; a partial name finds nothing.
3. A creates a challenge with B and C; each joins; A gets one push per join.
4. Lessons and Practice add points; a repeated lesson adds none; the target reached → one push each.
5. B blocks A: A can no longer find, invite or challenge B; their friendship is gone.
6. C reports A's username; David renames it from the dashboard.
7. A deletes the account: A disappears from B's and C's friends and from the challenge.

Done when:

- [ ] All seven checks pass.

## Gate before Step 5

- The three-account test passes.
- The reviewer found no blockers in a review of the whole step, with special attention to privacy.

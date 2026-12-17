# Step 4 log

Branch: `step-4` (while testers use the Step 3 preview build on `step-3`).

Rules for this step:
- Server work (migrations, Edge Functions) is developed and tested ONLY on the local Supabase stack (Docker).
- Cloud deploy commands were collected below and held until the Step 3 Gate. The Step 3 and Step 4
  Gates are now combined, and David ran them on Dec 18, 2026 (see "Cloud deploy" below).
- No EAS Update from `step-4`.
- No new native packages without asking first.

## Tasks

- [x] 4.1 Usernames and preset avatars
- [x] 4.2 Social tables and security ★
- [x] 4.3 The friends function ★
- [x] 4.4 Friends screens and invite links
- [x] 4.5 Weekly group challenges ★
- [x] 4.6 Push notifications ★
- [x] 4.7 Moderation for one person
- [ ] 4.8 Three-account acceptance test ★

## Cloud deploy (done Dec 18, 2026)

Done: David pushed every Step 4 migration (`npx supabase db push --remote`) and deployed every Step 4
function (`npx supabase functions deploy`) to the cloud dev project `bible-steps-dev` on
Dec 18, 2026, combining the Step 3 and Step 4 Gates. The commands are kept below for the record.
Note: with the Supabase CLI 3.x, `db push` without `--remote` targets the local database.

### After Task 4.1 (done)
1. Push migration `supabase/migrations/20261215130000_step4_profile.sql`:
   ```powershell
   npx supabase db push --remote
   ```
2. Deploy updated `update-profile` function:
   ```powershell
   npx supabase functions deploy update-profile
   ```

### After Tasks 4.2 and 4.3 (done)
1. Push migrations `supabase/migrations/20261215140000_step4_social.sql` and `supabase/migrations/20261215150000_step4_social_rate_limits.sql`:
   ```powershell
   npx supabase db push --remote
   ```
2. Deploy `friends` function (and redeploy any functions sharing `_shared/auth.ts`):
   ```powershell
   npx supabase functions deploy friends sync update-profile delete-account enrollment
   ```

### After Tasks 4.4 and 4.5 (done)
1. Push migrations `supabase/migrations/20261216120000_step4_friend_lists.sql` and
   `supabase/migrations/20261217120000_step4_challenges.sql`:
   ```powershell
   npx supabase db push --remote
   ```
2. Deploy the new `challenges` function and the changed `friends` and `sync` functions:
   ```powershell
   npx supabase functions deploy challenges friends sync
   ```
3. The new development build is combined with Task 4.6's: see "One Step 4 development build" below.

### After Task 4.6 (done)
1. Push migration `supabase/migrations/20261218120000_step4_push.sql`:
   ```powershell
   npx supabase db push --remote
   ```
2. Deploy every function that uses the shared endpoint or push code (`_shared/endpoint.ts`,
   `_shared/push.ts`):
   ```powershell
   npx supabase functions deploy challenges sync update-profile friends enrollment
   ```
3. Optional, only if you turn on "Enhanced push security" for the project on expo.dev: create an
   Expo access token there and store it as a Supabase secret (type it in the terminal, never in chat;
   not part of the Dec 18 deploy):
   ```powershell
   npx supabase secrets set EXPO_ACCESS_TOKEN=<paste-in-the-terminal-only>
   ```

## One Step 4 development build (Tasks 4.4 + 4.6, Android only for now)
Needs first: the Firebase project, `GOOGLE_SERVICES_JSON` as an EAS file variable, and the FCM V1
key uploaded with `eas credentials` (steps in the Task 4.6 report). Then:
```powershell
eas build --profile development --platform android
```
iOS waits for the Apple Developer account (APNs key with `eas credentials -p ios`, then
`eas build --profile development --platform ios`).

## 4.1 Usernames and preset avatars

Plan approved by David (Dec 15, 2026); choices recorded as **D74** in `docs/decisions.md`.

Done. Choices made:

- **Domain (`src/domain/`):**
  - `username.ts`: `checkUsername(name, lists)` checks length (3–20), ASCII characters (`A–Z a–z 0–9 _ .`), dots (no leading, trailing or consecutive `..`), and offensive/reserved lists with separator, edge-digit, repeated-letter and leetspeak normalisation, preserving typed letter case.
  - `data/offensive.json` and `data/reserved.json`: pure JSON starting lists grouped by language (`en`, `hy`, `hy_latin`, `ru`, `ru_latin`) for David and friends to review and refine.
  - `avatars.ts`: 16 stable preset IDs (`sunrise`, `hills`, `waves`, `star`, `leaf`, `compass`, `arch`, `diamond`, `rings`, `stripes`, `mosaic`, `petals`, `horizon`, `prism`, `moon`, `clouds`), shared with Edge Functions via `sync:domain`.
  - `scripts/sync-domain.ts` extended to sync and check `src/domain/data/*.json` into `supabase/functions/_shared/domain/data/`.
- **Local Supabase:**
  - Migration `20261215130000_step4_profile.sql`: enables `citext` in `extensions`, adds `profiles.username` (`extensions.citext unique` + format check), `avatar_id` (preset check), `challenge_push_muted` (`boolean not null default false`).
  - `update-profile` checks usernames with the same `checkUsername` and synced JSON lists, saves inside a savepoint so a case-insensitive collision returns `409 username_taken` without revealing anything else or mutating other fields; updating your own casing succeeds.
  - pgTAP test `supabase/tests/08_profile_username.test.sql` and Deno tests in `supabase/functions/update-profile/update_profile.test.ts`.
- **UI & navigation:**
  - `src/ui/Avatar.tsx`: 16 geometric/nature avatars drawn in `react-native-svg` from `tokens.ts` (no faces of saints, no sacred imagery, light & dark modes). Also shown in the dev component gallery.
  - S18 (`src/app/profile/edit.tsx`, `src/features/profile/ProfileEditScreen.tsx`): username field with live icon + text checks, 4×4 preset avatar grid (radio semantics, `sunrise` pre-selected on first setup), Save directly against `update-profile` (with one 401 refresh).
  - Friends tab (`src/app/(tabs)/friends.tsx`): added between Courses and Me; shows S18 inline on first visit when no username is set yet (after one server check in case set on another phone), and a profile-ready view with "Edit profile" once saved (until Task 4.4 builds S19).
  - Me screen: added Profile row when signed in (`@username` or "Choose a username and avatar" → `/profile/edit`).
  - `useAccount` store bumped to version 2 with a tested v1 → v2 migration (D31).
  - Armenian and English strings added and `docs/progress/hy-review.md` regenerated.

## 4.2 Social tables and security ★

Plan approved by David (Dec 15, 2026); choices recorded as **D75** in `docs/decisions.md` and **R35** tightened in `docs/product.md`. Committed in `f3fba04`.

Done:

- **Migration `20261215140000_step4_social.sql`:** added `friendships`, `invites`, `blocks_reports`, `challenges`, `challenge_members`, and `push_tokens`, with FK/lookup indexes, strict CHECK constraints, RLS enabled on every table (own-row `SELECT` only, zero client write policies, `anon` holds zero privileges, D24), `service_role` read/write grants.
- **Account deletion (R28, `docs/privacy.md`):** user-owned rows cascade on `auth.users` delete; `blocks_reports.reporter_id` uses `ON DELETE SET NULL` paired with a `BEFORE DELETE ON auth.users` trigger (`handle_deleted_user_blocks`, `SECURITY DEFINER`, `search_path = ''`, execute revoked from `public`/`anon`/`authenticated`) so blocks vanish with either account while reports stay anonymised (`reporter_id = null`); `challenges.created_by` uses `ON DELETE SET NULL` so challenges survive creator deletion.
- **`public.get_friends()`:** parameterless `SECURITY DEFINER` PL/pgSQL function (`search_path = ''`, execute granted only to `authenticated`) returning only `(friend_id, username, avatar_id, current_streak, active_course_ids)` for accepted friends, excluding bidirectional blocks, decaying stale `streaks` caches consistently with D71/D50, and guarding `AT TIME ZONE` with a UTC fallback.
- **Tests & types:** updated `01_schema_security.test.sql` and `02_profile_and_delete.test.sql`; added `09_social_tables_and_rls.test.sql` and `10_get_friends.test.sql`; regenerated `src/api/database.types.ts`.

## 4.3 The friends function ★

Plan approved by David (Dec 15, 2026); choices recorded as **D76** in `docs/decisions.md`. Committed in `d3c8543`, plus combined 4.2–4.3 review blocker fix `3d3aca2`.

Done:

- **Domain (`src/domain/`):** added social/rate-limit constants to `config.ts` and pure helpers in `friends.ts` (`canonicalPair`, `inviteExpiry`, `isInviteUsable`, `isRateLimited`, `cooldownActive`, `normalizeReportNote`) with unit tests (`friends.test.ts`), synced to `supabase/functions/_shared/domain/`.
- **Migration `20261215150000_step4_social_rate_limits.sql`:** server-only `public.social_rate_events` table (RLS enabled, zero privileges for `anon`/`authenticated`, cascading FKs on `user_id` and `target_id`, pruned on write) for persistent hourly limits and directional cooldowns.
- **Edge Function `supabase/functions/friends/`:** verified JWT + consent + strict Zod schemas + canonical ascending-UUID advisory locks (`namespace 1`) covering `create_invite` (128-bit token, SHA-256 hash stored, 7d/5 uses), `revoke_invite`, `preview_invite` (username + avatar only, generic `404 invite_invalid`), `open_invite` (pending request for inviter to accept, race-free `FOR UPDATE` + `uses < max_uses`), exact case-insensitive `search`, `send_request`, `accept_request`, `decline_request`, `cancel_request`, `remove_friend`, `block` (clears friendships & pending requests), `unblock`, and `report`.
- **Rate limits & directional cooldowns (D76):** 20 requests/hr (`send_request` + `open_invite`), 20 searches/hr (`search` + `preview_invite`), 10 reports/hr; 7-day directional cooldown after B declines A, 24-hour directional cooldown after A cancels, with B always able to request A.
- **Combined 4.2–4.3 review (`f3fba04` & `d3c8543`):** fixed 1 blocker in `3d3aca2` (lowercasing uppercase UUIDs across `canonicalPair`, `FriendsSchema`, `lockSocialPair`/`lockSocialUser`, and `_shared/auth.ts` so uppercase `targetUserId` cannot break `block` cleanup, lock keys, or self-checks); logged remaining non-blocking should-fix items in `docs/progress/backlog.md`.
- **Tests:** 301/301 pgTAP assertions (`npm run db:test`), 9/9 Deno suites / 78 steps (`npm run functions:test`, including updated `delete_account.test.ts` and live HTTP `e2e.test.ts`), and full `npm run verify` (97 suites, 932 tests).

## 4.4 Friends screens and invite links

Plan approved by David (Dec 15, 2026, recommendations 1–3); choices recorded as **D77** in
`docs/decisions.md`. Local Supabase only. The domain is a placeholder (`biblesteps.example`) until O10.

Done:

- **Local Supabase:** migration `20261216120000_step4_friend_lists.sql` adds `get_friend_requests()`
  and `get_blocked_users()` (read-only, `SECURITY DEFINER`, `search_path = ''`, `authenticated` only),
  with pgTAP tests in `11_friend_requests_and_blocked.test.sql`. Both files were found untracked
  from an earlier attempt, checked and kept. `src/api/database.types.ts` regenerated.
- **Domain:** `src/domain/inviteLink.ts` (`inviteUrl`, `inviteCodeFromLink`, `isInviteCode`), tests
  first, with a round-trip property test.
- **Domain name in one place:** `src/config/inviteDomain.ts` (`INVITE_DOMAIN`, `inviteLinkConfig`);
  `app.config.ts` adds `ios.associatedDomains` and the Android `autoVerify` intent filter from it.
  `src/app/+native-intent.tsx` maps incoming links to `/invite/<code>`.
- **API:** `src/api/friendsApi.ts` (Zod-checked lists and friends-function actions) on the same
  Supabase client; a fake in `src/api/testingFriends.ts`.
- **Screens** (`src/features/friends/`): S19 `FriendsScreen` (requests with Accept / Decline /
  Cancel, friends with streak and courses, empty state), S20 `AddFriendScreen` (share sheet, QR code
  with `react-native-qrcode-svg`, "Make a new link", exact username search), S21
  `FriendProfileScreen` (Remove, Block, Report with confirmations), S22 `InviteLandingScreen`,
  Me → `BlockedUsersScreen`. Logic in `friendsFlow.ts` (errors, 401 refresh, the saved invite, the
  invite remembered through sign-up). Routes `friends/add`, `friends/[userId]`, `invite/[code]`,
  `settings/blocked`.
- **Website** (`website/`): `.nojekyll`, `.well-known/apple-app-site-association`,
  `.well-known/assetlinks.json` (Team ID and key fingerprints are placeholders), `404.html` (the
  `/i/<code>` page for people without the app), `index.html`, and a README with David's steps.
- **Strings:** hy and en for every new screen; `docs/progress/hy-review.md` regenerated.

Needs David: a new development build (associated domain and intent filter are native config); the
https link can only open the app after O10 (domain, website, Team ID, fingerprints, new build).
Committed in `3f0ba95`. The "Done when" check on a phone waits for O10.

## 4.5 Weekly group challenges ★

Plan approved by David (Dec 15, 2026); choices recorded as **D78** in `docs/decisions.md` (also
closes O14 for challenges). Local Supabase only. Committed in `47abab1`.

Done:

- **Domain (`src/domain/challenge.ts`, tests first):** `pointsFor` (1 point only for an `accepted`
  first lesson completion or an accepted Practice of at least 6 items, finished in
  `[max(starts_at, joined_at), ends_at)`), `memberPoints` (recount from stored results, so resends
  and out-of-order batches can't count twice), `challengeWindow` (exactly 7 × 24 h from creation),
  `challengeProgress`, `timeLeft`, `isRecounting` (48 h late window, R31), limits (`canHoldAnother`,
  `hasRoomFor`, `isChallengeTarget`) and `orderMembers` (join order, never points, D38). Constants
  in `config.ts`; synced to `supabase/functions/_shared/domain/`.
- **Migration `20261217120000_step4_challenges.sql`:** `challenge_members.invited_at`, an index on
  `(challenge_id, status)`, the `challenge` rate-limit kind, and the
  `handle_challenge_member_deleted` trigger (account deletion cancels the creator's pending
  invitations and deletes a challenge with no joined member left). pgTAP test `12_challenges.test.sql`.
- **Edge Function `supabase/functions/challenges/`:** `list`, `create`, `invite`, `join`, `leave`.
  Accepted friends only (re-checked at every step), 2–5 people, targets 10/20/30/50, at most 3 active
  challenges, at most 10 creates and invites an hour (refused attempts count), blocks in either
  direction refused with the generic `not_available`. Shared code in `_shared/challenges.ts` and
  `_shared/challenge_store.ts`.
- **`sync`:** locks the user and their challenge rows in ID order, recounts points in each joined
  challenge still counting, moves `active` → `completed` once when the target is reached, and returns
  `state.challenges` (optional, so older phones still parse the reply).
- **`friends`:** block cancels both people's pending invitations to challenges the other is in;
  remove cancels a pending invitation between the two.
- **Screens:** S23 Challenge (shared progress bar, members by join time, days left, calm group
  summary at the end, Decline/Leave with confirmation, Block and Report on a co-member through the
  shared `SafetySheets`), S24 New challenge, and the Challenges section on S19. Summaries are kept in
  memory only (D77); the phone previews its own unsent results and the next sync corrects it (R29).
- **Strings:** hy and en for every new screen; `docs/progress/hy-review.md` regenerated.
- **Review before commit:** follow-ups logged in `docs/progress/backlog.md` (invite list offers
  people who left, "lessons" wording, post-dated results, file length, slow UI tests).

## 4.6 Push notifications ★

Plan approved by David (Dec 16, 2026: generic text without usernames, join push to the creator only,
no retry in v1); choices recorded as **D79** in `docs/decisions.md`. Local Supabase only. Android
only for now; APNs is a TODO until the Apple Developer account. Committed in `6e03eff`.

Done:

- **Domain (`src/domain/push.ts`, tests first):** `joinNoticeRecipients`, `targetNoticeRecipients`,
  `pushMessage` (hy/en, generic), `deadTokens`, `receiptsDue`; synced to the functions.
- **Migration `20261218120000_step4_push.sql`:** server-only `push_tickets` (RLS on, no policies, no
  client privileges, cascades with the account). pgTAP `13_push_tickets.test.sql`; table lists in
  `01` and `02` updated.
- **Functions:** `_shared/push.ts` (collect notices, send through Expo after the commit, tickets,
  receipts, dead tokens; never throws) and `_shared/push_store.ts`. `handleAuthenticated` and the sync
  handler send collected `pushes` after the commit. `challenges` join → creator notice; `sync` →
  target notice through a new `notices` challenge step. `update-profile` accepts `pushToken` and
  `forgetPushToken`. Deno tests in `challenges/push.test.ts` and `update_profile.test.ts`.
- **Phone:** `src/features/push/pushFlow.ts` (ask once after the first create/join, save, resend a
  changed token at start, forget at sign-out, the Me switch), `appPush.ts`,
  `ChallengePushSetting.tsx` on Me; `src/lib/notifications.ts` gets the token, the "Challenges"
  channel and `useNotificationTaps` (reminders → Home, challenge → S23). Account store keeps
  `pushAsked` and `pushToken` (cleared at sign-out).
- **Config:** `app.config.ts` adds `android.googleServicesFile` from `GOOGLE_SERVICES_JSON` or a local
  gitignored `google-services.json`.
- **Strings:** hy and en (`push.*`); the four notification texts live in `src/domain/push.ts`
  (Armenian to check, listed in the backlog).

Needs David: Firebase + FCM V1 credentials, then the one Step 4 development build. The "Done when"
check on two phones waits for that build.

## 4.7 Moderation for one person

Plan approved by David (Dec 16, 2026: an `admin` schema the API never exposes, full parity with
update-profile's username checks, a placeholder support address, and a rename notice that sends the
user to S18); choices recorded as **D80** in `docs/decisions.md`. Local Supabase only. Committed in
`3319f1a`.

Done:

- **Migration `20261219120000_step4_moderation.sql`:** schema `admin` (all privileges revoked from
  `public`, `anon`, `authenticated`, `service_role`); views `open_reports` and `repeat_reported`;
  functions `username_problem` (a plpgsql copy of `checkUsername`), `rename_username`,
  `mark_report_handled`; table `username_words`; `profiles.username_reset_at`.
- **Word lists:** `20261219120001_username_words.sql` generated by `npm run db:username-words` from
  `usernameWords()` in `src/domain/username.ts`; `check:username-words` is part of `npm run verify`.
- **Tests:** pgTAP `14_moderation.test.sql` (46); Deno `username_parity.test.ts` (app and database
  give the same answer on about 6,500 names) and a rename-notice step in `update_profile.test.ts`;
  Jest for Contact us, the notice, the support link and the API schema list.
- **Phone:** Me → Contact us (`SUPPORT_EMAIL` in `src/config/support.ts`, placeholder until David
  gives the address); Friends and Profile re-read the profile and show S18 with a neutral note after
  a rename until a username is saved.
- **Docs:** `docs/runbooks/moderation.md`; privacy, screens and architecture updated.

Needs David: the real support address; deciding the report response time (backlog: weekly in
privacy.md vs about 24 hours for store review); the "Done when" check on the phone (under five
minutes, see the runbook's "Practise locally"); later `npx supabase db push --remote` for the cloud project (done Dec 18, 2026).

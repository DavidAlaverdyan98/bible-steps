# Step 4 log

Branch: `step-4` (while testers use the Step 3 preview build on `step-3`).

Rules for this step:
- Server work (migrations, Edge Functions) is developed and tested ONLY on the local Supabase stack (Docker).
- Cloud deploy commands are collected below and NOT run until David says the Step 3 Gate is done.
- No EAS Update from `step-4`.
- No new native packages without asking first.

## Tasks

- [x] 4.1 Usernames and preset avatars
- [ ] 4.2 Social tables and security ★
- [ ] 4.3 The friends function ★
- [ ] 4.4 Friends screens and invite links
- [ ] 4.5 Weekly group challenges ★
- [ ] 4.6 Push notifications ★
- [ ] 4.7 Moderation for one person
- [ ] 4.8 Three-account acceptance test ★

## Pending cloud deploy commands (hold until Step 3 Gate is done)

### After Task 4.1
1. Push migration `supabase/migrations/20261215130000_step4_profile.sql`:
   ```powershell
   npx supabase db push
   ```
2. Deploy updated `update-profile` function:
   ```powershell
   npx supabase functions deploy update-profile
   ```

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

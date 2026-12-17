# Step 4 acceptance test (three accounts, two phones)

Run these seven checks against the **local Docker Supabase stack** over Wi-Fi, with three test
accounts (**A**, **B**, **C**) across two phones. Tick each box when it passes; when something
doesn't match, write what you saw under "Problems" at the bottom (check number, phone, what you
did, what happened). Step 4 is done when all seven checks pass.

Phones: Phone 1 (Android, Account A): ______________ · Phone 2 (Account B / C): ______________

---

## One-time cloud security check (do this once on Supabase cloud)

Because the app only uses Apple and Google sign-in, nobody should be able to create email/password
accounts against the cloud database through the API (D81):

- [ ] Supabase dashboard → **`bible-steps-dev`** → Authentication → Sign In / Providers → **Email**
      is turned **OFF**.
- [ ] (When Step 5 creates `bible-steps-prod`) **Email** is turned **OFF** there too.

*(Keep Email ON in `supabase/config.jsonc` for the local Docker stack only — that is what the
dev-only Test A/B/C buttons use.)*

---

## One Step 4 development build (Tasks 4.4 links + 4.6 Firebase)

You only need **one** development build for Step 4. Because `EXPO_PUBLIC_SUPABASE_URL` is bundled by
Metro in JavaScript (not baked into the APK), this same build works against both the local Docker
stack (`npm run start:local`) and cloud `bible-steps-dev` (`npx expo start --dev-client`) with no
rebuild.

One-time Firebase setup (Android):
1. Create a Firebase project and register Android app `am.david.biblesteps`.
2. Download `google-services.json` and upload it as an EAS file variable named
   `GOOGLE_SERVICES_JSON` (visibility: `secret`) for the `development` (and later `preview`)
   environment.
3. Generate a Firebase service account private key (Project Settings → Service accounts → Generate
   new private key) and upload it to Expo:
   ```powershell
   npx eas-cli@latest credentials -p android
   ```
   Choose `development` → Push Notifications → FCM V1 service account key.

Then verify and build:
```powershell
npm run verify
npx eas-cli@latest build -p android --profile development
```
Install the resulting APK on your Android phone(s). *(iOS waits for the Apple Developer account +
APNs key via `npx eas-cli@latest credentials -p ios`, then
`npx eas-cli@latest build -p ios --profile development`.)*

---

## Starting the local stack over Wi-Fi

Keep your PC and both phones on the **same Wi-Fi network**.

1. **Terminal 1 — local database & lesson catalog:**
   ```powershell
   npx supabase start
   npm run db:reset                                # optional: clean slate for the test
   npm run catalog:publish -- --target local       # required after every db:reset
   ```
2. **Terminal 2 — local Edge Functions** (leave running the whole time):
   ```powershell
   npx supabase functions serve
   ```
   *(Only if you turned on "Enhanced push security" on expo.dev: pass `--env-file` containing
   `EXPO_ACCESS_TOKEN=...`; by default no token is needed.)*
3. **Windows Firewall (one-time):** allow inbound TCP port **`54321`** on your **Private** Wi-Fi
   network so both phones can reach Kong on your PC.
4. **Terminal 3 — point your dev build at the local stack** (does not edit `.env.local`):
   ```powershell
   npm run start:local
   ```
   It reads the local stack's demo publishable key, detects your PC's Wi-Fi IPv4 address (override
   with `npm run start:local -- --host <PC-IP>` if your PC has multiple adapters), and starts
   `npx expo start --dev-client --clear` with `EXPO_PUBLIC_SUPABASE_URL=http://<PC-IP>:54321`.
5. **Switching back to cloud `bible-steps-dev` later:** stop `start:local` and run
   `npx expo start --dev-client --clear` as usual.

### Push notifications from the local stack

**Yes — real Android push notifications reach your phone from local Supabase.** The phone gets a
real `ExponentPushToken[...]` from FCM + Expo and saves it to your local Postgres `push_tokens`.
When a friend joins a challenge or the group hits its target, your local `supabase functions serve`
container makes an **outbound HTTPS** call to `https://exp.host/--/api/v2/push/send`, which delivers
the push via your uploaded FCM V1 credentials. Expo never needs to connect back to your PC.

- Keep **Account A** signed in on an **Android** phone with the Step 4 dev build so A receives both
  join pushes (Check 3) and the target-reached push (Check 4).
- If Phone 2 is also Android with the Step 4 dev build, whichever of B or C is signed in there also
  receives the target-reached push. (If Phone 2 is an iPhone without APNs yet, verify Phone 2's
  push row in `push_tokens` / `push_tickets` in SQL and confirm Phone 1's pushes.)

---

## Setting up Accounts A, B and C (dev-only local sign-in)

When the dev build connects via `npm run start:local`, S11 shows a **Local test accounts (dev only)**
row with **Test A**, **Test B** and **Test C** (triple-locked + stripped from preview/production by
Metro, D81).

1. **Phone 1 (Account A):** onboarding → lesson 1 *(spend at least 90 s on lesson 1 so it passes
   the R30 speed check and starts a 1-day streak)* → S11 (tick all 3 boxes, tap **Test A**) → open
   **Friends** → S18: pick username `armen_a` and an avatar → Save.
2. **Phone 2 (Account B):** onboarding → lesson 1 *(≥ 90 s)* → S11 (tick all 3 boxes, tap **Test B**) → open
   **Friends** → S18:
   - Quick S18 check: try `ARMEN_A` first → must show **"That username is not available."**
     (case-insensitive uniqueness, D19, D81).
   - Pick `armen_b` and an avatar → Save.
3. **Account C** will be created on Phone 2 right before Check 2 (sign out of B → "I already have an
   account" or onboarding → lesson 1 → S11 → tick boxes → **Test C** → S18: `armen_c`).

---

## Useful local Studio queries

Open **Local Studio** at `http://127.0.0.1:54323` → **SQL Editor**:

```sql
-- Q1: accounts and profiles
select u.id, u.email, p.username, p.avatar_id, p.challenge_push_muted, p.username_reset_at
  from auth.users u
  left join public.profiles p on p.user_id = u.id
 order by u.created_at;

-- Q2: push tokens and recent Expo tickets
select user_id, platform, left(token, 28) as token_prefix, updated_at from public.push_tokens;
select ticket_id, user_id, created_at from public.push_tickets order by created_at desc limit 10;

-- Q3 (for Check 4): make queued review items due today and bump rev so the next sync sends them
update public.review_items ri
   set due_date = current_date - 1,
       rev = m.max_rev + 1
  from (select user_id, max(rev) as max_rev from public.review_items group by user_id) m
 where ri.user_id = m.user_id
   and not ri.deleted;

-- Q4 (for Check 6): moderation views and functions (docs/runbooks/moderation.md)
select * from admin.open_reports;
-- select admin.username_problem('user_482193');
-- select * from admin.rename_username('<A-user-id>', 'user_482193');
-- select admin.mark_report_handled('<report-id>');

-- Q5 (for Check 7): verify A's data cascaded while any report A filed stays anonymised
-- Replace '<A-user-id>' with A's UUID from Q1 before deleting A.
select 'profiles' as tbl, count(*) from public.profiles where user_id = '<A-user-id>'
union all select 'friendships', count(*) from public.friendships where '<A-user-id>' in (user_a, user_b)
union all select 'invites', count(*) from public.invites where user_id = '<A-user-id>'
union all select 'challenge_members', count(*) from public.challenge_members where user_id = '<A-user-id>'
union all select 'push_tokens', count(*) from public.push_tokens where user_id = '<A-user-id>'
union all select 'blocks_by_or_on_A', count(*) from public.blocks_reports
  where kind = 'block' and (reporter_id = '<A-user-id>' or target_id = '<A-user-id>');
```

---

## The seven checks

### 1. A invites B by link; B sends request; A accepts; both see streak and courses

1. **Phone 1 (A):** Friends → **Add friend** (S20) → **Share invite link** (or **Show QR code**).
   Copy the link `https://biblesteps.example/i/<code>` (note the `<code>` part).
2. **Phone 2 (B):** open the link:
   - Before O10 (custom domain not live yet), use the custom scheme fallback
     `biblesteps://invite/<code>` (paste into a note/browser on Phone 2, or via USB:
     `adb shell am start -a android.intent.action.VIEW -d "biblesteps://invite/<code>"`).
   - Once O10 is live, tap the `https://<domain>/i/<code>` link directly.
3. S22 opens showing A's username and avatar (no streak or courses yet) → tap **Send friend
   request**.
4. **Phone 1 (A):** open Friends (S19) → Requests shows `armen_b` → tap **Accept**.
5. Pull to refresh on both phones. Both A and B see each other in **Your friends** with username,
   avatar, current streak (`1 day streak`), and active courses (`Simple Bible`).

| Expected | Pass |
|---|---|
| Link opens S22; B sends request; A accepts; both see each other's streak and active courses | [ ] |

### 2. A finds C by exact username; a partial name finds nothing

1. **Phone 2:** Me → Account → **Sign out**, then set up **Test C** (`armen_c`, same flow as above).
2. **Phone 1 (A):** Friends → **Add friend** (S20) → **Find by username**:
   - Type `armen_` (partial) → **Find** → shows **"No one has that exact username."**
   - Type `ARMEN_C` (exact, different letter case) → **Find** → finds `armen_c` → tap **Send friend
     request**.
3. **Phone 2 (C):** Friends (S19) → Requests shows `armen_a` → tap **Accept**.
4. Both A and C see each other in **Your friends**.

| Expected | Pass |
|---|---|
| Partial search finds nothing; exact case-insensitive match finds C; both become friends | [ ] |

### 3. A creates a challenge with B and C; each joins; A gets one push per join

1. **Phone 1 (A):** Friends → **Start a challenge** (S24) → pick both `armen_b` and `armen_c` → pick
   target **10 lessons** → **Start challenge**.
   - When the system notification permission dialog appears on Phone 1, tap **Allow**.
   - Check Q2 in Local Studio: A has a row in `public.push_tokens`.
2. **Phone 2 (C is signed in):** Friends → Challenges shows A's invitation → open it → tap **Join**
   (allow notification permission when asked).
   - **Phone 1 (A)** receives **one** push notification ("A friend joined your challenge…", generic
     text without usernames). Tapping it opens S23.
3. **Phone 2:** Me → Account → **Sign out** → S01 → **I already have an account** → **Test B** →
   Friends → open A's challenge invitation → tap **Join** (allow notification permission).
   - **Phone 1 (A)** receives **one** more push notification for B joining.
   - Check S23 on both phones: members appear in **join order** (A, C, B), never ranked by points.

| Expected | Pass |
|---|---|
| A creates challenge with B & C; each join sends A exactly one generic push; members in join order | [ ] |

### 4. Lessons and Practice add points; a repeated lesson adds none; target reached → one push each

1. **First-completion lessons:** on Phone 1 (A) and Phone 2 (B), finish new Simple Bible lessons
   (lessons 2–5; you can do real lessons or tap **Me → Development → Add a test lesson (4 min)**,
   which advances to the next unlocked lesson and passes the duration check). Pull down on Home /
   open S23 to confirm each new lesson adds **+1** to that member's points and the shared bar.
2. **Repeated lesson adds 0 points:** on Phone 1 (A), repeat lesson 1 (Home → tap lesson 1 stone →
   **Repeat**, finish at normal pace ≥ 90 s, or tap Add a test lesson once all 5 lessons are done).
   Sync → today's minutes increase, **challenge points stay unchanged**.
3. **Practice adds +1 point (≥ 6 items, D78):** on Phone 2 (B), answer 6 exercises wrong across
   lessons (or answer wrong in lesson 2/3), run **Q3** in Local Studio so those 6+ items are due
   today, pull down on Home, then finish a **Practice** session (6+ items, ≥ 5 s per item). Sync →
   B's challenge points increase by **+1**.
4. **Reach the target (10):** A (lessons 2–5 = 4 pts) + B (lessons 2–5 = 4 pts + Practice = 1 pt)
   reaches **9 of 10**; earn point **10** by running **Q3** again for a second Practice session on
   B, or adding the dev-only `TEST – do not ship` course from Courses and finishing 1 lesson, or
   finishing 1 new lesson as C.
   - Both Phone 1 (A) and Phone 2 (B, if Android with dev build) receive **one** push notification
     ("Your group reached this week's target…").
   - Sync again on both phones → **no duplicate** target notification is sent.
   - *(Optional mute check)* Toggle **Me → Challenge notifications** off and verify
     `profiles.challenge_push_muted = true` in Q1, then turn it back on.

| Expected | Pass |
|---|---|
| New lessons & Practice (6+ items) add 1 point; repeat adds 0; hitting target sends one push each | [ ] |

### 5. B blocks A: A can no longer find, invite or challenge B; their friendship is gone

1. **Phone 2 (B):** Friends → tap `armen_a` (S21) → **Block** → confirm.
2. Check on **Phone 2 (B):** `armen_a` is gone from Friends and appears under **Me → Blocked users**.
3. Check on **Phone 1 (A):**
   - Pull to refresh on Friends → `armen_b` is gone from **Your friends**.
   - **Add friend** → **Find by username** → `armen_b` → **"No one has that exact username."**
   - Opening a fresh invite link created by B returns the generic expired/invalid invite message.
   - **Start a challenge** (S24) → `armen_b` is not in the friend picker (and B can no longer be
     invited to any challenge).

| Expected | Pass |
|---|---|
| Blocking removes friendship; A cannot find, invite or challenge B; B sees A in Blocked users | [ ] |

### 6. C reports A's username; David renames it from the dashboard

1. **Phone 2:** Me → Account → **Sign out** → **I already have an account** → **Test C**.
2. **Phone 2 (C):** Friends → tap `armen_a` (S21) → **Report** → pick **Offensive username**, add a
   short note (e.g. `test report`), tap **Send report**.
3. **On your PC (start a 5-minute timer, see `docs/runbooks/moderation.md`):** open Local Studio
   (`http://127.0.0.1:54323` → SQL Editor) and run **Q4**:
   - `select * from admin.open_reports;` → see the report on `armen_a` (no reporter ID shown).
   - `select admin.username_problem('user_482193');` → `null`.
   - `select * from admin.rename_username('<A-user-id>', 'user_482193');` → returns old & new name.
   - `select admin.mark_report_handled('<report-id>');` → closes the report (`open_reports` is now
     empty).
4. **Phone 1 (A):** switch to the **Friends** tab → S18 opens automatically with the calm rename
   notice ("Your username was changed because it didn't follow our community rules…") and
   `user_482193` pre-filled. Choose a valid new name (e.g. `armen_a2`) and Save → Friends opens
   again, and Phone 2 (C) sees `armen_a2` after refresh.

| Expected | Pass |
|---|---|
| Report appears in `admin.open_reports`; rename + handle takes < 5 min; A sees notice on S18 and picks a new name | [ ] |

### 7. A deletes the account: A disappears from B's and C's friends and from the challenge

1. Note A's user ID from **Q1** before deleting.
2. **Phone 1 (A):** Me → Account → **Delete account** → read what is deleted → **Continue** →
   **Delete forever**. Phone 1 clears and returns to S01.
3. **Phone 2 (C):** pull to refresh on **Friends** → A is gone from **Your friends** and gone from
   the challenge's member list.
4. **Phone 2:** sign out of C → sign in as **Test B** → open the challenge → A is gone from the
   challenge (and was already gone from Friends).
5. Run **Q5** in Local Studio with A's old UUID: every table count is **0** (profile, friendships,
   invites, challenge_members, push_tokens, blocks). If A had filed any report about another user,
   that row stays in `blocks_reports` with `reporter_id is null` (privacy.md).

| Expected | Pass |
|---|---|
| A returns to S01; A vanishes from B's and C's friends and challenge; Q5 counts are all 0 | [ ] |

---

## Problems

| # | Check | Phone | What you did | What happened |
|---|---|---|---|---|
| 1 | | | | |

# Step 2 acceptance test (two phones)

Run these on your Android phone and your iPhone against `bible-steps-dev`, with one Google account
on both. Tick a box when it passes; when it doesn't, write what you saw under "Problems" at the
bottom (check number, phone, what you did, what happened, a screenshot if you can). Each problem
gets its own fix and commit. Step 2 is done when all ten pass.

Phones: iPhone: ______________ (iOS __) · Android: ______________ (Android __)

Some checks run on one phone only (the other column says "—"): signing up, the time zone check and
deleting the account can only happen once per account.

## Before you start

1. Deploy the current functions (all three; `delete-account` changed in Task 2.8):

   ```powershell
   npx supabase functions deploy sync
   npx supabase functions deploy update-profile
   npx supabase functions deploy delete-account
   ```

2. The lesson catalog is on the dev project (`npm run catalog:publish -- --target dev` if lessons
   changed since Task 2.4).
3. Both phones have the current development build. Run `npx expo start --dev-client` and reload the
   app on each phone. (The "Development" section on Me only shows in this mode.)
4. Sign in with Google on both phones. On the iPhone, use Apple only with your own Apple ID:
   revoking Apple tokens isn't built yet (O13).
5. Two days: day one is checks 1, 2, 3, 4, 5, 7, 9 and then 6 (6 makes the server refuse lessons for
   an hour, so it comes last). Day two is check 8 (at least 24 hours after you signed up in check
   1) and then check 10, which deletes the account.
6. Keep each phone's date, time and time zone automatic unless a check says otherwise, and put them
   back when it's done (check 8 explains why the time zone is special).

### The lesson plan

Simple Bible has five lessons (1–2: six exercises, 4 minutes; 3–5: seven exercises, 5 minutes).
Some checks need a lesson that was never done, so follow this plan:

| Check | Android | iPhone |
|---|---|---|
| 1 | lesson 1 | — |
| 2 | — | lesson 2 |
| 3 | lessons 3 and 4 | two repeats |
| 4 | lesson 5 (new) | a repeat |
| 5 | lesson 5 (new again) | a repeat |
| 7, 9 | repeats | repeats |

A repeat: on Home, tap a done lesson's stone → Repeat.

### Phone settings

- **Date and time zone:**
  - iPhone: Settings → General → Date & Time → turn off "Set Automatically" (it covers both the
    date and the zone) → change the date or Time Zone.
  - Android (Pixel): Settings → System → Date & time → turn off "Set time automatically" or "Set
    time zone automatically".
  - Android (Samsung): Settings → General management → Date and time → turn off "Automatic date and
    time".
- **Clear the app (Android):** Pixel: Settings → Apps → See all apps → Bible Steps → Storage &
  cache → Clear storage. Samsung: Settings → Apps → Bible Steps → Storage → Clear data.
- **Close an app fully:** swipe it away from the app switcher.

### Looking at the server

Dashboard → SQL Editor. These only read. First find your user ID:

```sql
select id, email, created_at from auth.users order by created_at desc limit 5;
```

Then paste the ID in place of `USER-ID` below.

```sql
-- Q1: the last results, newest first by arrival
select received_at, finished_at, local_date, lesson_id, is_repeat, minutes, status, flags,
       client_result_id
  from public.lesson_results where user_id = 'USER-ID' order by received_at desc limit 20;

-- Q2: the official streak and the last days
select current, longest, grace_days, last_goal_date from public.streaks where user_id = 'USER-ID';
select local_date, minutes, goal_minutes, goal_met, protected
  from public.daily_activity where user_id = 'USER-ID' order by local_date desc limit 7;

-- Q3: time zone changes and the profile (the first row has an empty from_tz: the first zone)
select changed_at, from_tz, to_tz from public.time_zone_changes
 where user_id = 'USER-ID' order by changed_at;
select time_zone, time_zone_changed_at, consent_learning_data_at
  from public.profiles where user_id = 'USER-ID';

-- Q4: duplicates (must return no rows)
select client_result_id, count(*) from public.lesson_results
 where user_id = 'USER-ID' group by 1 having count(*) > 1;

-- Q5: courses
select course_id, current_lesson_id from public.course_enrollment where user_id = 'USER-ID';
```

On the phone, Me → Sync status shows what waits, the last save, and refused lessons. This build has
no "network is back" trigger (D62): after going online, pull down on Home or tap Me → Sync now.

## The checks

### 1. Fresh install → lesson 1 → sign up → the lesson is on the server, accepted (Android)

1. Clear the app (see Phone settings). Choose a language, Simple Bible and a goal; finish lesson 1;
   Continue.
2. S11 appears: the Google button stays grey until all three boxes are ticked. Tick them and sign
   up.
3. Q1: lesson 1 with `status` `accepted`, `flags` `{}`. Q2: a row for today with the minutes Home
   shows. Q3: one row with an empty `from_tz`. Me → Sync status says "Everything is saved".

| Expected | iPhone | Android |
|---|---|---|
| Lesson 1 is `accepted`; today's minutes on the server match Home | — | [ ] |

### 2. Same account on the second phone → same streak and progress (iPhone)

1. Install the development build fresh on the iPhone: "I already have an account" → Google with the
   same account.
2. Home opens without onboarding: Simple Bible, the same goal, lesson 1 done, the same streak and
   the same minutes today as on Android.
3. Finish lesson 2 on the iPhone. On Android, pull down on Home: lesson 2 is done there too, and both
   phones show the same minutes and streak.

| Expected | iPhone | Android |
|---|---|---|
| Both phones show the same streak, minutes and finished lessons | [ ] | [ ] |

### 3. Airplane mode → two lessons → online → both accepted, today's total updated

1. Airplane mode on. Android: finish lessons 3 and 4. iPhone: do two repeats.
2. Each Complete says "Will save when you're online"; Home already counts the minutes (a preview);
   Me says "2 lessons waiting to be saved".
3. Airplane mode off → pull down on Home. Me says "Everything is saved". Q1: the four results
   `accepted`. Q2: today's minutes include them, and both phones show that total after a pull down.

| Expected | iPhone | Android |
|---|---|---|
| Both accepted; today's total on the server equals Home | [ ] | [ ] |

### 4. Clock one day ahead → a lesson → the official streak doesn't change; the preview corrects itself

1. Note the streak (Q2 and Home).
2. Turn off automatic date and move the date one day ahead. Close the app fully and open it.
   Android: finish lesson 5. iPhone: do a repeat.
3. Pull down on Home. Q1: both results `rejected` with flag `future_clock`. Me → Sync status says
   "1 lesson couldn't be saved"; Home and Complete say nothing about it.
   - Android: lesson 5 is no longer done (it is "current" again on the path).
   - iPhone: the repeated lesson stays done (the server already has it from before).
4. Q2: the official streak is unchanged. Put the date back on automatic, close the app fully and
   open it: Home shows the official streak.

| Expected | iPhone | Android |
|---|---|---|
| `rejected`, `future_clock`; official streak unchanged; phone back to the official numbers | [ ] | [ ] |

### 5. A lesson finished faster than 5 seconds per exercise → progress only, flagged

1. Note today's minutes on Home.
2. Android: lesson 5 again, as fast as you can: under 35 seconds for its seven exercises (the time
   starts at the intro's Start button). iPhone: a repeat of lesson 1 or 2, under 30 seconds.
   Complete says "It was very quick…" and shows no minutes or new streak day (D93).
3. Q1: `progress_only` with flag `too_fast`, `minutes` 0. Today's minutes on Home go back to what
   they were. Android: lesson 5 is done ("You've finished every lesson for now").

| Expected | iPhone | Android |
|---|---|---|
| `progress_only`, `too_fast`; no minutes; Android: lesson 5 done | [ ] | [ ] |

If you can't be that fast, write it under Problems.

### 7. Results kept offline for more than 48 hours → progress counts, no streak days

1. Airplane mode on. Turn off automatic date and set the date 3 days back.
2. Do a repeat (Complete says "Will save when you're online").
3. Put the date back on automatic, then airplane mode off, then pull down on Home.
4. Q1 (the newest row by `received_at`, finished three days ago): `progress_only` with no flags
   (`late` is normal and not stored, D45), `minutes` 0. Q2: no minutes added to that day; the
   streak is unchanged.

| Expected | iPhone | Android |
|---|---|---|
| `progress_only`, no flags, no minutes, streak unchanged | [ ] | [ ] |

### 9. The app killed during a sync → no duplicates after restarting

The kill has to land while the request is on its way, which is short. This way you can tell:

1. Online, do a repeat. The moment Complete shows "Saving…", close the app fully.
2. Turn airplane mode on, then open the app. Me → Sync status: "1 lesson waiting to be saved".
3. Q1: if that lesson is already there (`received_at` just now), the kill landed during the sync:
   the server saved it but the phone never heard back. If it isn't there, the kill came too early or
   too late; airplane mode off, Sync now, and try again.
4. When it landed: airplane mode off → Me → Sync now. Me says "Everything is saved"; Q4 returns no
   rows; Q1 has that lesson once.

| Expected | iPhone | Android |
|---|---|---|
| A kill during a sync (step 3), then no duplicates | [ ] | [ ] |

### 6. An 11th lesson within one hour → progress only, flagged (last on day one)

Real repeats take long; use Me → "Development" → "Add a test lesson (4 minutes)" on Android. Each tap
saves a finished lesson that passes the time check; you can tap quickly, the phone sends them in
order.

1. Tap until Q1 shows a row with `rate_limit`. Before it, Q1 shows ten `accepted` lessons finished
   within the hour before it (only accepted ones count, so the refused and too-fast ones from checks
   4 and 5 don't). The `rate_limit` row is `progress_only` with `minutes` 0.
2. iPhone, within the same hour: tap the same button once: that lesson is `rate_limit` straight
   away (the limit is per account).

| Expected | iPhone | Android |
|---|---|---|
| The lesson after ten accepted in an hour is `progress_only`, `rate_limit` | [ ] | [ ] |

### 8. Time zone changed twice in one day → the second change is ignored (day two, Android)

The server keeps a zone at least 24 hours (D3), counted for the account, from the last row in Q3.
Start at least 24 hours after that row (sign-up in check 1).

1. Q3: note the saved zone (for example `Asia/Yerevan`).
2. Android: turn off automatic time zone → pick Europe/Berlin. Close the app fully, open it and pull
   down on Home.
3. Q3: a new row from your zone to `Europe/Berlin`; the profile's `time_zone` is `Europe/Berlin`.
   Q2: today is `protected`.
4. Pick America/New_York. Close the app fully, open it and pull down on Home.
5. Q3: no new row, and the profile still says `Europe/Berlin`: the second change is ignored.
6. Put the time zone back on automatic. That change too is ignored until 24 hours after step 2; it
   then shows up as a new row (back to your zone) with another protected date. That is expected.

| Expected | iPhone | Android |
|---|---|---|
| First change saved (today protected); second change ignored | — | [ ] |

### 10. Account deleted → signing up again with the same account starts at zero (day two, last)

1. Android: Me → Account → Delete account. The first sheet lists what goes; Continue; "Delete
   forever".
2. Android returns to the first screen. Dashboard → Authentication → Users: the user is gone. Q1, Q2,
   Q3 and Q5 with the old ID return no rows.
3. Android: onboarding → lesson 1 → sign up with the same Google account. With the new user ID
   (first query): Q1 has only this lesson 1; Q2 shows streak 0 (lesson 1 is 4 minutes, less than
   any goal); Q3's `consent_learning_data_at` is from today. Home: only lesson 1 done.
4. iPhone, still signed in to the deleted account: its token stays valid for up to an hour, and its
   syncs fail meanwhile. After an hour, close it fully and open it: it clears itself as at sign-out
   (D63) and opens the first screen; nothing of the deleted account is left on it except its
   unsent lessons, kept under its old user ID and hidden. Nothing reaches the server. Sign in again with the same Google account: the iPhone shows the new account's
   progress (only lesson 1), and its next new lesson is accepted. If the iPhone had lessons waiting
   when the account was deleted, it first asks "There are N unsaved lessons from another account on
   this phone. Delete them?" (they belong to the deleted account, D63).

| Expected | iPhone | Android |
|---|---|---|
| Account gone on the server; signing up again starts from zero; the iPhone clears itself, then joins the new account | [ ] | [ ] |

## Problems

| # | Check | Phone | What you did | What happened |
|---|---|---|---|---|
| 1 | | | | |

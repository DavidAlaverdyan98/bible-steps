# Moderation runbook

How David handles reports, alone, in about five minutes. Rules: R36, R37. Decisions: D19, D74,
D75, D80. Privacy: `docs/privacy.md` ("Moderation").

The only thing users make in Bible Steps that others can see is a **username**. No posts, photos or
chat. So moderation comes down to three tools: rename a username, close a report, and (rarely)
suspend or delete an account.

## How quickly to act

- **Look at open reports every day** while the app is in store review or has active users. It
  takes one query (step 2 below). There is no alert for new reports in v1.
- **Act on an offensive username within 24 hours** of the report. Apple's review asks that apps
  with user content act on reports of objectionable content quickly (its rejection notes say
  "within 24 hours"), and Google Play expects action "where appropriate" in a timely way.
- **Never leave a report open longer than 7 days**, even one that needs no action (privacy.md).
- If you will be away for more than a day or two, ask someone you trust to cover, or accept that a
  rename may wait until you are back. Don't share your Supabase login: add them as a project
  member instead.

## Where

Supabase dashboard → your project → **SQL Editor**. Everything is in the `admin` schema, which only
the SQL editor can use. The app and the API can't reach it (D80).

To practise first, use the local dashboard (`http://127.0.0.1:54323`, SQL Editor) with
`npx supabase start` running. See "Practise locally" at the end.

## Handling a report, step by step

1. **Open the SQL Editor.**
2. **See what is open:**

   ```sql
   select * from admin.open_reports;
   ```

   One row per open report, oldest first:
   - `report_id`: what you close in step 6
   - `days_open`
   - `target_id`: the reported user
   - `reported_username`
   - `reason`: `offensive_username`, `spam` or `other`
   - `note`: optional, at most 200 characters
   - `reports_on_this_user`: all reports on this user, open or handled
   - `renamed_at`: set if you already renamed them and they haven't picked a new name yet

   It never shows who reported. You don't need that to act.
3. **Decide** with the table below. Read the username and the note. Most reports are about the
   username.
4. **If the username must go, check a neutral new name first:**

   ```sql
   select admin.username_problem('user_482193');
   ```

   `null` means the name is allowed. Anything else tells you why not (`length`, `characters`,
   `dots`, `offensive`, `reserved`). Use **`user_` + six random digits**. It says nothing about
   the person or the reason.
5. **Rename:**

   ```sql
   select * from admin.rename_username('<target_id>', 'user_482193');
   ```

   It runs the same checks as the app (format, the offensive and reserved lists, taken in any
   letter case). On any problem it stops with a message such as `username_taken: …` and changes
   nothing. Then pick other digits. On success it returns the old and the new name.

   The next time that person opens Friends or Profile, the app shows: "Your username was changed
   because it didn't follow our community rules. You can choose a new one." It then asks them to
   choose one. The same checks apply, so they can't put the old name back if it was offensive.
   Their friends see the new name straight away.
6. **Close the report:**

   ```sql
   select admin.mark_report_handled('<report_id>');
   ```

   If the same person has several open reports about the same thing, close each one.
7. **Once a week, look at repeat cases:**

   ```sql
   select * from admin.repeat_reported;
   ```

   This lists users reported more than once (`report_count`, `open_count`, `distinct_reporters`).
   Many reports from **different** reporters are a strong signal. Many from one reporter may be one
   person being persistent.

## What to do

| What you see | What you do |
|---|---|
| Offensive, hateful, sexual or mocking username (in any language or spelling) | Rename (steps 4–5), then close |
| Username that pretends to be staff, the app, a church or a real public figure | Rename, then close |
| A username the filter should have caught | Rename, close, and add the word to `src/domain/data/offensive.json` or `reserved.json` (see below) |
| Spam, or a report with no clear problem | Close, no action |
| A mistaken or unfriendly report about an ordinary name | Close, no action. Never tell the reported person who reported them |
| The same person renamed before, again choosing offensive names | Rename again, then suspend for 7 days (below) |
| Threats, harassment through usernames, a third offence, or anything illegal | Delete the account (below). If someone may be in danger, or a police or court request arrives, keep a private record first and get advice |

## When to suspend or delete an account

A user's own **Block** is their tool: it hides people from each other. You never block on someone's
behalf. You have two stronger tools. Use them rarely, and never for a first, ordinary offence.

**Suspend** (they can't sign in or refresh their session; what they have is kept):

```sql
update auth.users set banned_until = now() + interval '7 days' where id = '<target_id>';
-- To lift it early:
update auth.users set banned_until = null where id = '<target_id>';
```

A session already open keeps working until its token expires (within about an hour). Use a
suspension after a second offence.

**Delete** (final): Dashboard → Authentication → Users → the user → Delete user. This is the same
cascade as in-app deletion (R28, D75). Their profile, progress, friendships, invites, challenge
memberships, push tokens, blocks and the reports against them all go. Reports they made stay, without
their ID. Use it for threats, illegal content, or a third offence after a suspension. It can't be
undone.

Before you suspend or delete, write a short private note: the date, the user ID, what happened and
what you did. Keep it in your password manager or a private document, **never in the repo, chat,
issues or email**.

## Privacy while moderating

- Never copy usernames, report notes or user IDs into Git, issues, chat, analytics or email.
- Never contact a user about a report except to answer an email they sent to the support address
  (Me → All settings → Contact us). Answer from that address.
- Never search for a reported person outside the app.

## Adding a word to the filter

1. Add it to `src/domain/data/offensive.json` or `reserved.json` (in the right language group).
2. `npm run sync:domain`, then `npm run db:username-words`. The second writes a new
   `supabase/migrations/…_username_words.sql`.
3. `npm run verify` and `npm run functions:test` (the parity test checks the app and the database
   agree).
4. Apply the migration locally (`npx supabase migration up`), then to the cloud project with
   `npx supabase db push --remote --dry-run`, then `npx supabase db push --remote`. This leaves
   your PC, so you run it. The app's own copy of the list
   reaches phones with the next update.

Existing usernames aren't rechecked. Look for any that now match:

```sql
select user_id, username from public.profiles
 where username is not null and admin.username_problem(username::text) is not null;
```

## Practise locally (the "under five minutes" check)

With the local stack running and two local test accounts (A and B, both with usernames), sign in as
B on the phone and report A from A's friend screen, or add a test report in the local SQL editor:

```sql
-- LOCAL ONLY. Never run this on the cloud project.
insert into public.blocks_reports (reporter_id, target_id, kind, reason, note)
select b.user_id, a.user_id, 'report', 'offensive_username', 'test report'
  from public.profiles a, public.profiles b
 where a.username = '<A username>' and b.username = '<B username>';
```

Then time yourself through steps 2–6. Afterwards, open Friends as A: the note and S18 appear.

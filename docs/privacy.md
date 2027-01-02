# Privacy, security and store rules

Learning progress in a Bible app can reveal a person's interest in faith. Armenian law treats
religious beliefs as special-category personal data, so Bible Steps collects as little as possible,
asks for explicit consent, and lets people delete everything. This page is the agent's reference;
the legal texts themselves are on the website (`website/privacy.html`, `terms.html`,
`delete-account.html`, D107): drafts written from this page and the code, to be checked by a
lawyer (O7). When what the app stores changes, change this page and those texts together.

## What the app stores

| Data | Where | Why | Kept until | Shared with |
|---|---|---|---|---|
| App language, daily goal, settings | phone; server from Step 2 | the app works as chosen | changed or account deleted | — |
| Learning progress (results, review items, streak) | phone; server from Step 2 | the product itself, official streak (R29) | account deleted | — |
| Sign-in ID and email from Apple or Google | server (Supabase Auth) | sign in on any phone | account deleted | Apple or Google (they sign the user in) |
| Email sign-in (D105): the email, a hashed password (bcrypt), when it was confirmed | server (Supabase Auth) | sign in on any phone | account deleted | Resend, the email service that delivers the codes (the dashboard's SMTP provider): the address and the code only |
| Language of the code emails (D105): hy, en or ru | server (Supabase Auth metadata) | saved for the code emails; since D107 the emails hold all three languages and don't read it (backlog) | changed or account deleted | the email service, which sees the email in that language |
| Time zone | server | the right "today" (D2) | changed or account deleted | — |
| Consent and terms acceptance, with dates and version | server | proof of consent (R27) | account deleted | — |
| Username and preset avatar | server, Step 4 | friends can find and recognise you | changed or account deleted | your friends only |
| Friends, blocks, reports, challenges | server, Step 4 | the social features | account deleted (reports: see below) | the people involved |
| Push token | server, Step 4 | challenge notifications | sign-out, dead token, or account deleted | Expo's push service, then Google's Firebase Cloud Messaging (Android) or Apple's APNs (iPhone), for delivery only (D79) |
| Push tickets (ticket ID and token) | server, Step 4 | find dead tokens (D79) | receipt checked, 24 hours at most, or account deleted | — |
| Support purchases (D92): store (Google or Apple), test or real, product and plan ID, monthly or once, status, paid-until date, the store's purchase ID and order ID, and which plan replaced which | server | check payments with the store, show the badge and plan (R29) | account deleted | Google or Apple (we ask them for the purchase's state); the purchase and order IDs are never readable by the app and never logged |
| Collected lamps (D92): lamp ID and the paid period it came from | server | My lamps; one lamp per paid month | account deleted (kept after cancelling or a refund) | — |
| "Show my badge to others" (D92), off by default | server (profile) | show the supporter badge to friends and challenge members | changed or account deleted (kept when support ends) | friends and challenge members see only one yes or no: yes only while you support AND the setting is on; never the amount, plan, dates or purchases, and nothing says a badge is hidden |
| Usage events with a random install ID | PostHog (EU), Step 5 | improve the app | 1 year | PostHog (processor) |
| Crash reports without personal data | Sentry, Step 5 | fix crashes | 90 days | Sentry (processor) |

**Names and pictures (D105):** Google sends the person's name and picture at every
sign-in (Apple sends a name only at the first). Database triggers remove them from `auth.users`, `auth.identities` and the auth audit log
at once, at the first sign-in and every later one. Supabase's own Auth server logs, outside our
database, still record the name with the sign-in for as long as the plan keeps logs (check the
project plan's log retention): the privacy policy must say so.

**Never collected:** real names (removed as above), photos, contacts, location,
prices or payment details (the stores handle payment; we store product and plan IDs only, D92),
answers' content beyond right or wrong, reflections (they are not even typed in v1), church
membership, free text of any kind except an optional report note (Step 4).

## Consent (R27, R41)

- At sign-up, three required checkboxes: storing learning progress (with a plain note that progress
  in a Bible app can show interest in faith, and a link to the privacy policy), accepting the terms
  (link), and being 16 or older (D22, until O7 sets the real age).
- The server stores `consent_learning_data_at`, `terms_version`, `terms_accepted_at` and
  `age_confirmed_at`. A new terms version asks again at the next app start.
- Analytics: a separate yes/no question after onboarding, and a switch in Settings. Nothing is sent
  before "yes"; switching off stops sending at once.
- Crash reports: no personal data, on by default with a switch in Settings (O8).

## Deleting an account (R28)

- **In the app:** Me → All settings → Account → Delete account (D87). The screen lists what is deleted, asks twice, then
  the `delete-account` function deletes the auth user, and every row cascades: profile, results,
  daily activity, streak, review items, enrollments, friendships, invites, challenge memberships,
  push tokens, support purchases and collected lamps (D92). Blocks are deleted. Reports this user made about others are kept with the reporter's ID
  removed (set to null), for moderation history.
- **Support (D92):** deleting the account doesn't cancel a store subscription. Google and Apple
  keep their own payment records, which we don't control; our copy is deleted. Before deleting,
  the app warns a supporter whose plan will renew and links to the store they pay through
  (backlog: support screens and the deletion web page).
- **Apple:** an account made with Sign in with Apple must also have its Apple token revoked when it
  is deleted (Apple's rule). Not built yet: open item O13, due before the first real Apple sign-in
  by any iPhone tester.
- **On the web** (required by Google; built, D107): `https://bible.day-step.com/delete-account`
  explains how to delete in the app, and asks people without the app to write to
  help@day-step.com from the account's address. David deletes within 30 days and replies (by hand:
  Supabase dashboard → Authentication → Users → the user → Delete, which cascades like the app).
- Sign-out (not deletion) clears this phone's data only. A phone whose account was deleted
  elsewhere clears itself the same way at its next start, except its unsent lessons, which stay
  stored with that account's user ID and are sent only if the same user signs in again (D63).

## Security

- Row-level security on every table; clients can only read their own rows; application writes go through
  Edge Functions (D24). The server-only hourly retention job deletes push tickets aged 22 hours
  or more directly in Postgres (D84).
- Edge Functions verify the JWT and take the user ID only from it; inputs validated with Zod; limits on
  batch sizes and request rates; errors never leak SQL or stack traces.
- Secrets: the secret (service-role) key, Sentry token and push credentials never enter the app, Git
  or chat (AGENTS.md #6).
- Push notifications carry generic words and a challenge ID only, never a username or anything
  about faith or progress, because Expo and Google see them (D79). Tokens and texts are never logged.
- The official totals can't be faked from the phone (R29–R33): server time, server catalog minutes,
  unlock and speed checks, idempotent results, flags for review.
- The phone stores the Supabase session in app storage (kv-store); nothing sensitive is written to
  logs.
- Dependencies: only those listed in `docs/architecture.md`; `npm audit` checked before each release.

## Moderation (R36, R37)

- Usernames are filtered at creation (D19); the developer can rename a reported username with the same
  checks (D80). A rename stores only when it happened (`profiles.username_reset_at`, never the old
  name), so the app can ask the user to choose a new one; saving one clears it.
- Users can remove, block and report. A blocked user can't find, invite or challenge the blocker.
- In a challenge, members who aren't friends see only each other's username, avatar and
  contribution, never streak or courses; Block and Report work on a co-member too. Two people with
  a block are never put in the same new challenge; in one they already share, each is hidden from
  the other (D78).
- Reports land in `blocks_reports`; David checks open reports daily, acts on objectionable content
  within 24 hours, and never leaves a report open more than 7 days (D82), in the SQL editor through
  the `admin` schema, which the API never exposes (D80). How: `docs/runbooks/moderation.md`.
- A contact email is published in the app (Me → All settings → Contact us) and on the website.

## Store checklists

**Apple App Store**
- Sign in with Apple offered next to Google sign-in (4.8).
- Account deletion inside the app (5.1.1(v)).
- Username filter, report, block, contact info for user-generated content (1.2).
- Privacy policy link in App Store Connect and inside the app; App Privacy answers match this page
  (O9: declare learning progress as possibly sensitive).
- Review notes explaining sign-in, and that no Bible text is included (it links to bible.com).

**Google Play**
- Data safety form matching this page (O9).
- Account deletion: in the app and a web link in the Play Console.
- User-generated content policy: report, block, moderation.
- New personal developer accounts: a closed test with at least 12 testers opted in for 14 days in a
  row before applying for production.
- Target API level required by Google at release time.

**Both**
- Age rating questionnaire: no violence, no user chat; minimum age per O7.
- No other app's name or trademark in the listing or the app (product.md).
- The app name, icon and screenshots don't use AI-generated sacred imagery.

## Questions before the legal texts are final (D107)

The website's privacy policy and terms are drafts. Fill the yellow `[…]` marks, then give the texts
and these questions to the lawyer.

**For David (facts only you have):**
1. Your legal name and postal address as the data controller (or a company, if you make one).
2. The region of each Supabase project (Dashboard → Project Settings → General).
3. How long Supabase keeps Auth logs and backups on your plan; how long Resend keeps sending logs.
4. Is `help@day-step.com` read every day (moderation within 24 hours, D82)?
5. Does Apple token revocation (O13) ship before the first iPhone sign-in? The deletion page tells
   Apple users how to stop using Sign in with Apple themselves until then.

**For the lawyer (O7):**
1. Which legal basis for each purpose under Armenian law; is the sign-up consent text enough for
   special-category (religious) data, and must we notify the Personal Data Protection Agency?
2. Minimum age for accounts: is 16 right (D22), and does use without an account need anything?
3. Transfers outside Armenia (Supabase, Resend, Expo, Google, Apple): what is needed?
4. The responsibility, ending and governing-law sections of the terms; the place for disputes.
5. Is deletion by email within 30 days, with one ownership question, acceptable?
6. Must the texts be published in Armenian as the binding version, and which wins if translations
   differ?
7. Does the store support (subscriptions through Google and Apple) need anything more in the terms
   under Armenian consumer law (withdrawal, refunds)?

## Legal (to check with a lawyer, O7)

- Armenian law on personal data: religious beliefs are special-category data. Explicit consent,
  minimisation, purpose limitation, and notifying the data-protection agency may be required. The
  lawyer confirms what applies and the wording of the consent text.
- Minimum age for accounts (D22).
- Privacy policy and terms in Armenian and English (Step 5).
- Processors (Supabase, PostHog, Sentry, Expo, Google Firebase Cloud Messaging for Android push)
  and where they store data; Apple and Google also sign people in.

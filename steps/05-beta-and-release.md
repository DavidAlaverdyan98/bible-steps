# Step 5 — Beta and release

**In short:** the production server, analytics with consent, crash reports, release builds, the
website with the privacy policy and the account deletion page, the Google Play listing, a security
and quality audit, and Google Play's 14-day closed test, which opens production. **Android first:**
the iPhone version follows in its own task (5.10) once you have the Apple Developer account. After
the closed test, decide offline-first or online-first (O15).

**Estimate:** launch in March–April 2027 (START-HERE.md). The 14-day closed test and lesson review
set the pace, so start the Play Console account and the testers early.

## Goal

Everything Google Play, the law and real users need, tested by real people for at least 14 days;
then the same for the App Store.

## Done when

- **Gate 3:** at least 99% crash-free sessions in the closed test, at least 25% of testers still
  active after a week, and Google Play production access granted.
- The Google Play listing is complete and approved for release.
- O15 is decided and recorded as a `D` entry.
- iPhone (when the Apple account exists): a TestFlight build approved for external testing, and the
  App Store listing complete (Task 5.10).

## In this step

Rules: R25, R28 (web page), R41. Decisions: D27, D30, D39, D69, D79, D80, D82, D90, O1, O7–O10,
O13, O15. Docs: privacy (all), architecture ("Analytics and monitoring", "Environments"), sharing.

What is already built and only needs real values: Contact us (D80: `SUPPORT_EMAIL` in
`src/config/support.ts`, real since D107), the invite domain and site pages (D77, D107:
`src/config/site.ts`, with `website/` and its `.well-known/` files), push on Android (D79), the test course kept out of store
bundles (D69, `check:release-bundle`).

## Before you start (you)

1. **Google Play Console** ($25 once). Create it first: identity checks take days. New personal
   developer accounts must run a **closed test with at least 12 testers opted in for 14 days in a
   row** before they can apply for production access.
2. **Testers:** at least 12 people with Android phones (aim for 15–20, since some drop out) who will
   opt in with a Google account and keep the app installed for the 14 days.
3. **Supabase Pro** ($25 a month) for the production project `bible-steps-prod` (daily backups).
4. **PostHog** (EU) and **Sentry** free accounts.
5. **The domain (O10)** and a support mailbox on it; **the lawyer's answers (O7)**; your choices for
   O1 (name, icon), O8 and O9.
6. **Apple Developer Program** ($99 a year): only for Task 5.10. You can do Tasks 5.1–5.9 without it.

## How to run a task

```text
Do Task 5.N from steps/05-beta-and-release.md. Read AGENTS.md first. Plan, then wait for my OK.
```

## Tasks

### Task 5.1 — Production server ★

**Docs:** architecture ("Environments"), sharing · **Decisions:** D24, D27, D79, D84

What to build: `docs/runbooks/production-setup.md`, a checklist with the exact commands for David
to set up `bible-steps-prod` (the agent never runs them):

1. Create the project (Pro plan, EU region), link it, `npx supabase db push --remote`: every
   migration, including the hourly push-ticket job (D84) and the `admin` schema (D80).
2. Deploy every Edge Function; set the function secrets (`EXPO_ACCESS_TOKEN` only if enhanced push
   security is on, D79).
3. Auth: Google provider with the production OAuth clients; **Email provider off** (D81); Apple
   provider waits for Task 5.10. Redirect URLs for the `biblesteps` scheme.
4. Storage: the public bucket `content`.
5. `npm run packs:upload -- --target prod` (it publishes the catalog first): approved lessons only.
6. A check list to confirm it: pgTAP against a local copy, one sign-in and one synced lesson from a
   production build (Task 5.4), RLS spot checks in the dashboard.

Done when:

- [ ] `bible-steps-prod` has every migration and function, and `npm run catalog:publish -- --target prod`
      lists only approved lessons.

### Task 5.2 — Analytics with consent ★

**Docs:** architecture ("Analytics and monitoring"), privacy ("Consent") · **Rules:** R41

What to build:

1. `src/lib/analytics.ts` with posthog-react-native (EU host): a random install ID created on the
   phone, never linked to the account; nothing sent before consent; switching off stops at once.
2. A consent question after onboarding (a HeroSheet, D88) and a switch in Settings ("Share usage
   data", D87).
3. The event list from `docs/architecture.md`, with properties that never include usernames, emails,
   answers or reflections. A test fails if an event carries a forbidden property.
4. posthog-react-native has native code: ask David first (AGENTS.md), bump `version` in `app.json`
   (D90), and plan one new development build together with Task 5.3.

Done when:

- [ ] Events appear in PostHog only after consent, and stop when switched off.

### Task 5.3 — Crash reports

**Decisions:** O8, D90

What to build:

1. `@sentry/react-native` with its config plugin; `sendDefaultPii: false`; breadcrumbs scrubbed of
   usernames and emails; source maps uploaded by EAS builds (the auth token is an EAS secret).
2. Settings → "Send crash reports" switch (default per O8).
3. A native change: same version bump and development build as Task 5.2. Also remove the unused
   template packages (backlog, "Unused template packages") in the same build if David agrees.

Done when:

- [ ] A test crash in a preview build shows in Sentry with a readable stack trace and no personal data.

### Task 5.4 — Release builds (Android first) ★

**Docs:** architecture ("Environments"), sharing · **Decisions:** D27, D30, D39, D69, D90

(This was the second half of the old Task 5.3; the Step 1 log still calls it that.)

What to build:

1. EAS: the `production` profile already exists (content channel `production`, update channel
   `production`, build numbers increase automatically). Add the `production` environment
   variables (Supabase URL and publishable key of `bible-steps-prod`, Google client IDs, privacy
   and terms URLs, PostHog and Sentry) and the `GOOGLE_SERVICES_JSON` file variable; the
   FCM V1 key for the production package in EAS credentials (`docs/sharing.md`, "Push
   notifications").
2. `app.json` final: icon, adaptive icon, splash, only the permissions the app uses
   (notifications); the real `INVITE_DOMAIN` and `SUPPORT_EMAIL` (a domain change is a native
   change: bump `version`, D90). The Google Play app signing key's SHA-1 added to the Android OAuth
   client (`docs/sharing.md`, "The Android SHA-1 fingerprint").
3. The production build runs `validate:content` with the production channel and fails on
   placeholders (D30) or on an approved lesson without an approved version in the other language
   (D39). Drafts are not an error there, because item 4 leaves them out of the store bundle
   completely: no draft text ships inside a store build.
4. Store builds leave drafts out of the bundled level-1 lessons: `bundle:content` with the
   production channel writes only approved lessons (today every lesson is bundled and the loader
   hides drafts at runtime, so their text is still inside the app). Extend `check:release-bundle`
   to fail if a draft's text is in the production bundle, as it already does for the test course
   (D69).
5. `docs/sharing.md`: a "Store builds" section with the commands (`eas build -p android --profile
   production`, `eas submit -p android` to the internal track first).

Done when:

- [ ] A production build installs from the Play internal track and talks to `bible-steps-prod`.

### Task 5.5 — Website and legal pages

**Docs:** privacy · **Rules:** R28 · **Decisions:** O7, O10, D77

What to build in `website/` (GitHub Pages on the domain, O10), in English and Armenian:

1. Home: what the app is, store links, contact email.
2. Privacy policy and terms, drafted from `docs/privacy.md` for the lawyer to check (O7). Not legal
   advice until the lawyer approves them. They name every processor, including Google Firebase
   Cloud Messaging for Android push.
3. Account deletion: how to delete in the app (Me → All settings → Account), plus a request form or
   email for people without the app, and the 30-day promise.
4. `website/.well-known/assetlinks.json` with the Play app signing key's SHA-256, so invite links
   open the app (D77); the Apple file waits for Task 5.10.
5. ~~Set `EXPO_PUBLIC_PRIVACY_URL` and `EXPO_PUBLIC_TERMS_URL`~~: since D107 the links are the
   website's pages, set in `src/config/site.ts`; put `website/` online (`website/README.md`).

Done when:

- [ ] All pages load on a phone, in both languages, the app links to them, and an invite link opens
      the installed Android app.

### Task 5.6 — Google Play listing and Data safety

**Decisions:** O1, O9

What to build:

1. `docs/store/privacy-answers.md`: the exact answers for Google's Data safety form, built from
   `docs/privacy.md` ("What the app stores") and the libraries actually in `package.json` (check
   each one's data collection). Flag anything that doesn't match `docs/privacy.md`. Leave a section
   for Apple's App Privacy answers (Task 5.10).
2. `docs/store/listing.md` in English and Armenian: name, short and full descriptions (no other
   app's name), category (Education), content rating answers, the closed-test description, and
   notes for review (how to sign in; no Bible text is included, the app links to bible.com).
3. A screenshot mode (development builds only) that fills the app with sample progress, so David can
   take clean screenshots in both languages, in light and dark mode (D85).

Done when:

- [ ] The Play listing and Data safety form are complete, with screenshots.

### Task 5.7 — Pre-release audit ★

Run in a fresh chat with your strongest model:

```text
Audit the whole app for release against AGENTS.md, docs/privacy.md and docs/product.md.
Check security (RLS, functions, secrets, rate limits), privacy (what is stored and sent), every
rule R1–R41 (which test or manual check covers it), accessibility, offline behaviour and
performance budgets. Start from docs/progress/audit.md and docs/progress/backlog.md: say which
earlier findings are still open. Write docs/checklists/release-audit.md with blockers first.
Don't change code.
```

Then fix every blocker as its own task, and run `npm audit`.

Done when:

- [ ] No blockers left; every rule R1–R41 maps to a test or a manual check.

### Task 5.8 — Android closed test and Gate 3

What to build:

1. `docs/testers.md` updated for the closed test, in both languages: how to join (the Google Group
   or email list, the opt-in link, installing from Google Play), what to try, how to send feedback,
   and why staying installed for 14 days matters.
2. A PostHog dashboard for Gate 3: testers active after 7 days, lessons per active tester; crash-free
   sessions from Sentry. Also a count of lessons started offline (from the sync data, no new
   events) for O15.
3. David runs the test: a closed track with at least 12 testers opted in for 14 days in a row. Fixes
   go out as EAS updates to the `production` channel (JavaScript only) or as new builds on the
   closed track (native changes, D90).
4. When the 14 days are done, David applies for production access in the Play Console (Google asks
   about the test: how testers were found, what feedback changed).

Done when:

- [ ] Gate 3 is met (below).

### Task 5.9 — Decide offline-first or online-first (O15, plan only)

**Decisions:** O15, D31, D62, D65

What to build: a one-page note in `docs/progress/` with the testers' offline use from Task 5.8 (how
often lessons were finished offline, sync delays, pack download failures) and the cost of each
option in O15 (A: offline-first, as now; B: online-first, internet needed to start a lesson, a
started lesson still finishes and saves later, level 1 stays bundled, about 1 task; C: online-only,
4–6 tasks, only after launch). David decides; the answer becomes a `D` entry and O15 is closed. B
or C is built later, on its own branch, as its own task.

Done when:

- [ ] O15 is decided and recorded.

### Task 5.10 — iPhone (after the Apple Developer account) ★

**Rules:** R25, R28 · **Decisions:** D56, D79, O13

What to build, once the Apple account exists:

1. Apple sign-in for real: the Apple provider in `bible-steps-dev` and `bible-steps-prod`, and
   **O13 first**: save Apple's authorization code at sign-in and revoke the token in
   `delete-account` (a new Apple key as a server secret). No real tester signs in with Apple before
   this is deployed.
2. iOS credentials: the APNs key (`eas credentials -p ios`, D79; no code changes),
   `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` for each environment, and the Apple file in
   `website/.well-known/apple-app-site-association` with the team ID.
3. An iOS development build for David's iPhone, then the iPhone column of
   `docs/checklists/step-3-device.md` and `step-4-acceptance.md`.
4. App Store Connect: the app, the App Privacy answers (`docs/store/privacy-answers.md`), the
   listing in both languages, screenshots, review notes (sign-in, no Bible text).
5. TestFlight: a production build for external testers, then App Store review.

Done when:

- [ ] Apple sign-in, deletion with token revocation and push work on an iPhone, and the TestFlight
      build is approved for external testing.

## Gate before Step 6 (Gate 3)

- At least 99% crash-free sessions.
- At least 25% of testers still active after a week.
- Google Play production access granted.
- iPhone: TestFlight build approved for external testing (may come after the Android launch).

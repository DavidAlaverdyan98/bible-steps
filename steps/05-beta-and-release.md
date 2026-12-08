# Step 5 — Beta and release

**In short:** analytics with consent, crash reports, the production server, the website with the
privacy policy, terms and account deletion page, store listings, a security and quality audit, and
the beta that opens Google Play production.

**Roadmap:** Phase 8, Beta and store prep (Jan 10 – Feb 20 2028).

## Goal

Everything the stores, the law and real users need, tested by real people for at least two weeks.

## Done when

- **Gate 3:** at least 99% crash-free sessions in the beta, at least 25% of testers still active after
  a week, and Google Play production access granted.
- Both store listings are complete and approved for release.

## In this step

Rules: R28 (web page), R41. Decisions: D27, D30. Docs: privacy (all), architecture ("Analytics and
monitoring", "Environments").

## Before you start (you)

1. **Google Play Console** ($25 once). Create it early: identity checks take days, and new personal
   accounts need the 14-day closed test.
2. **Supabase Pro** ($25 a month) for the production project `bible-steps-prod` (daily backups).
3. **PostHog** (EU) and **Sentry** free accounts.
4. **The lawyer's answers (O7)** and your choices for O1 (name, icon), O8 and O9.
5. At least 12 beta testers with Android phones who will keep the app for 14 days, plus iPhone testers.

## How to run a task

```text
Do Task 5.N from steps/05-beta-and-release.md. Read AGENTS.md first. Plan, then wait for my OK.
```

## Tasks

### Task 5.1 — Analytics with consent ★

**Docs:** architecture ("Analytics and monitoring"), privacy ("Consent") · **Rules:** R41

What to build:

1. `src/lib/analytics.ts` with posthog-react-native (EU host): a random install ID created on the
   phone, never linked to the account; nothing sent before consent; switching off stops at once.
2. A consent question after onboarding and a switch in Me ("Share usage data").
3. The event list from `docs/architecture.md`, with properties that never include usernames, emails,
   answers or reflections. A test fails if an event carries a forbidden property.

Done when:

- [ ] Events appear in PostHog only after consent, and stop when switched off.

### Task 5.2 — Crash reports

**Decisions:** O8

What to build:

1. `@sentry/react-native` with its config plugin; `sendDefaultPii: false`; breadcrumbs scrubbed of
   usernames and emails; source maps uploaded by EAS builds (the auth token is an EAS secret).
2. Me → "Send crash reports" switch (default per O8).

Done when:

- [ ] A test crash in a preview build shows in Sentry with a readable stack trace and no personal data.

### Task 5.3 — Production environment and release builds ★

**Docs:** architecture ("Environments") · **Decisions:** D27, D30

What to build:

1. A checklist and commands for David to set up `bible-steps-prod`: apply migrations, deploy functions,
   set secrets, Auth providers, Storage bucket, publish the catalog and packs (approved lessons only).
2. EAS: the `production` profile (content channel `production`, update channel `production`, build
   numbers increase automatically), environment variables per profile.
3. `app.json` final: icon, splash, adaptive icon, only the permissions the app uses (notifications),
   iOS privacy manifest entries required by the libraries.
4. The production build runs `validate:content` with the production channel and fails on
   placeholders (D30) or on an approved lesson without an approved version in the other language
   (D39). Drafts are not an error there, because item 5 leaves them out of the store bundle
   completely: no draft text ships inside a store build.
5. Store builds leave drafts out of the bundled level-1 lessons: `bundle:content` with the
   production channel writes only approved lessons (Step 1 bundles every lesson and the loader
   hides drafts at runtime, so their text is still inside the app).

Done when:

- [ ] A production build installs from TestFlight and the Play internal track and talks to the
      production server.

### Task 5.4 — Website and legal pages

**Docs:** privacy · **Rules:** R28

What to build in `website/` (GitHub Pages on the domain from Step 4), in English and Armenian:

1. Home: what the app is, store links, contact email.
2. Privacy policy and terms, drafted from `docs/privacy.md` for the lawyer to check (O7). Not legal
   advice until the lawyer approves them.
3. Account deletion: how to delete in the app, plus a request form or email for people without the
   app, and the 30-day promise.
4. Set `EXPO_PUBLIC_PRIVACY_URL` and `EXPO_PUBLIC_TERMS_URL` to the real pages.

Done when:

- [ ] All pages load on a phone, in both languages, and the app links to them.

### Task 5.5 — Privacy answers for the stores

**Docs:** privacy · **Decisions:** O9

What to build: `docs/store/privacy-answers.md` with the exact answers for Apple's App Privacy section
and Google's Data safety form, built from the "What the app stores" table and the libraries actually
in `package.json` (check each one's data collection). Flag anything that doesn't match `docs/privacy.md`.

Done when:

- [ ] David has entered the answers in both consoles.

### Task 5.6 — Store listings

**Decisions:** O1

What to build:

1. `docs/store/listing.md` in English and Armenian: name, subtitle, short and full descriptions,
   keywords (no other app's name), category (Education), age rating answers, review notes (how to sign
   in; no Bible text is included, the app links to bible.com).
2. A screenshot mode (development builds only) that fills the app with sample progress, so David can
   take clean screenshots on both phones in both languages.

Done when:

- [ ] Both listings are complete in both consoles, with screenshots.

### Task 5.7 — Pre-release audit ★

Run in a fresh chat with your strongest model:

```text
Audit the whole app for release against AGENTS.md, docs/privacy.md and docs/product.md.
Check security (RLS, functions, secrets, rate limits), privacy (what is stored and sent), every
rule R1–R41 (which test or manual check covers it), accessibility, offline behaviour and
performance budgets. Write docs/checklists/release-audit.md with blockers first. Don't change code.
```

Then fix every blocker as its own task, and run `npm audit`.

Done when:

- [ ] No blockers left; every rule R1–R41 maps to a test or a manual check.

### Task 5.8 — Beta and Gate 3

What to build:

1. `docs/testers.md` updated for the beta, in both languages: how to join (TestFlight link, Google
   Play closed-test link), what to try, how to send feedback.
2. A PostHog dashboard for Gate 3: testers active after 7 days, lessons per active tester; crash-free
   sessions from Sentry.
3. David runs the beta: Google Play closed test with at least 12 testers opted in for 14 days in a row,
   TestFlight for iPhones. Fixes go out as EAS updates to the `preview` channel or new builds.
4. When the 14 days are done, David applies for production access in the Play Console.

Done when:

- [ ] Gate 3 is met (below).

## Gate before Step 6 (Gate 3)

- At least 99% crash-free sessions.
- At least 25% of testers still active after a week.
- Google Play production access granted; TestFlight build approved for external testing.

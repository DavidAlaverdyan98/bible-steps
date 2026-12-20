# Step 6 — Launch and after

**In short:** release on Google Play first and on the App Store when the iPhone version is ready,
fix problems quickly and safely, check open reports daily (D82) and keep a short weekly routine,
publish new lessons with one command, and plan what comes next from real data.

**Estimate:** launch in March–April 2027 (Android), then the first 90 days.

## Goal

A calm launch and a sustainable rhythm for one person: users helped, lessons growing, the app
healthy, decisions made from data.

## Done when

- The app is live on Google Play, and on the App Store once Task 5.10 is done.
- Every runbook below exists and has been used at least once.
- After 90 days, a written review of the numbers and a plan for the next features.

## Before you start (you)

- Gate 3 is met. Production access on Google Play is granted. O15 is decided (Task 5.9).
- Pick a launch date with your reviewers and church contacts, and tell your testers.

## How to run a task

```text
Do Task 6.N from steps/06-launch-and-after.md. Read AGENTS.md first. Plan, then wait for my OK.
```

## Tasks

### Task 6.1 — Release runbook

What to build: `docs/runbooks/release.md`: decide whether the release has native changes (then
bump `version` in `app.json`, D90; otherwise the build number alone goes up, `autoIncrement`),
publish the catalog and packs to `bible-steps-prod` first (D46), build with the production profile,
`eas submit -p android` and a Google staged rollout (10% → 50% → 100%); later `eas submit -p ios`
and the App Store phased release. What to watch on launch day (crashes, sign-in errors, sync errors,
push delivery, store reviews), and when to pause a rollout.

Done when:

- [ ] David releases version 1.x on Google Play following it, and notes anything that was missing.

### Task 6.2 — Hotfix runbook

What to build: `docs/runbooks/hotfix.md`: decide between an EAS update (JavaScript-only fix: same
`version`, so the same runtime version, D90) and a new build (native change: bump `version`, new
build, store review); an Edge Function fix deployed to `bible-steps-prod` (the server is the
authority, R29, so many fixes need no app change); publish an update to a small share of users
first; roll back by republishing the previous update; how to tell users if something went wrong
with their streak (the server can repair it by replaying, D4).

Done when:

- [ ] A practice hotfix goes through the `preview` channel end to end.

### Task 6.3 — Daily report check and the weekly routine (30 minutes)

What to build: `docs/runbooks/weekly.md` and saved SQL queries for:

1. Open reports and usernames to handle (R36, R37): checked **daily**, acted on within **24 hours**,
   never left open more than **7 days** (D82, `docs/runbooks/moderation.md`); repeat-reported users
   reviewed weekly.
2. Flagged results (R33): are the thresholds too strict or too loose?
3. Crash and error trends (Sentry), sync failure rate, function errors.
4. Supabase usage against plan limits; the last backup date; the hourly push-ticket job still runs
   (D84).
5. Store reviews to answer; questions from the contact email.
6. The lesson queue: drafts, in review, approved, published.

Done when:

- [ ] David has done the routine twice using only the runbook.

### Task 6.4 — Publish lessons with one command ★

What to build: most of it exists: `npm run packs:upload -- --target prod` already publishes the
catalog, builds the packs (approved only) and uploads them, manifest last (D65). Add
`npm run content:release -- --target prod` around it: validate on the production channel first, and
a dry run that prints every change; it stops on any error and never removes a published pack that
phones may still use. The catalog is always published before a build or pack that ships its
lessons, which is why it comes first; otherwise the server rejects those results as
`unknown_lesson` (D46). Level 1 changes still need a build or an EAS update (bundled, R22).

Done when:

- [ ] A new approved lesson reaches phones without an app update.

### Task 6.5 — Tune the anti-cheating numbers

**Rules:** R30, R31, R33 · **Decisions:** D10–D12

What to build: a short report from 4–8 weeks of data (how many results were flagged, by which check,
by how many users) and a proposal for new values in `src/domain/config.ts`, with the tests updated.
David decides; nothing changes without his OK.

Done when:

- [ ] David has accepted or rejected the proposal; the decision is a new D entry.

### Task 6.6 — The 90-day review and the next plan (plan only)

What to build: `docs/review-90-days.md`: retention after 1, 7 and 30 days, lessons per active user,
courses chosen, Practice use, friends and challenges use, reminders, push opt-in, offline use (if
O15 kept offline-first), top feedback themes; then a proposed list of next features, each with its
reason and cost. Candidates: Russian UI, Western Armenian, the Apologetics course and more levels
(`docs/curriculum.md`), an audio summary of each lesson, online-only (O15 option C), the
backlog's improvements. No code in this task.

Done when:

- [ ] David has chosen the next features and written them as a new step file.

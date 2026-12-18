# Step 6 — Launch and after

**In short:** release to both stores, fix problems quickly and safely, check open reports daily
(D82) and keep a short weekly routine, publish new lessons with one command, and plan what comes
next from real data.

**Roadmap:** Phase 9, Launch (Feb 21 2028) and the first 90 days (to May 21 2028).

## Goal

A calm launch and a sustainable rhythm for one person: users helped, lessons growing, the app
healthy, decisions made from data.

## Done when

- The app is live in both stores.
- Every runbook below exists and has been used at least once.
- After 90 days, a written review of the numbers and a plan for the next features.

## Before you start (you)

- Gate 3 is met. Production access on Google Play is granted.
- Pick a launch date with your reviewers and church contacts, and tell your testers.

## How to run a task

```text
Do Task 6.N from steps/06-launch-and-after.md. Read AGENTS.md first. Plan, then wait for my OK.
```

## Tasks

### Task 6.1 — Release runbook

What to build: `docs/runbooks/release.md`: bump the version, build with the production profile,
`eas submit` to both stores, App Store phased release and a Google staged rollout (10% → 50% → 100%),
what to watch on launch day (crashes, sign-in errors, sync errors, store reviews), and when to pause a
rollout.

Done when:

- [ ] David releases version 1.0 following it, and notes anything that was missing.

### Task 6.2 — Hotfix runbook

What to build: `docs/runbooks/hotfix.md`: decide between an EAS update (JavaScript-only fix, same
runtime version) and a new build (native change); publish an update to a small share of users first;
roll back by republishing the previous update; how to tell users if something went wrong with their
streak (the server can repair it by replaying, D4).

Done when:

- [ ] A practice hotfix goes through the `preview` channel end to end.

### Task 6.3 — Daily report check and the weekly routine (30 minutes)

What to build: `docs/runbooks/weekly.md` and saved SQL queries for:

1. Open reports and usernames to handle (R36, R37): checked **daily**, acted on within **24 hours**,
   never left open more than **7 days** (D82, `docs/runbooks/moderation.md`); repeat-reported users
   reviewed weekly.
2. Flagged results (R33): are the thresholds too strict or too loose?
3. Crash and error trends (Sentry), sync failure rate, function errors.
4. Supabase usage against plan limits; the last backup date.
5. Store reviews to answer; questions from the contact email.
6. The lesson queue: drafts, in review, approved, published.

Done when:

- [ ] David has done the routine twice using only the runbook.

### Task 6.4 — Publish lessons with one command ★

What to build: `npm run content:release -- --target prod`: validate on the production channel →
publish the catalog → build packs → upload. A dry run first that prints every change; it stops on any
error and never removes a published pack that phones may still use. The catalog is always published
before a build or pack that ships its lessons, which is why it comes first here; otherwise the server
rejects those results as `unknown_lesson` (D46).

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
courses chosen, Practice use, friends and challenges use, reminders, top feedback themes; then a
proposed list of next features, each with its reason and cost. Candidates: Russian UI, Western
Armenian, more courses, an audio summary of each lesson. No code in this task.

Done when:

- [ ] David has chosen the next features and written them as a new step file.

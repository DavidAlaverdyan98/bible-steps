# Step 2 review (before merging)

Reviewed on Dec 9, 2026, on branch `task-2.9` (HEAD `1be6bc8`): every "Done when" item of Tasks
2.1–2.9, the rules R10–R13 and R25–R33, the decisions they use, the security points, and the
deferred items: the agent's own checks plus the `reviewer` subagent's final review, each of its
findings checked against the code. No code was changed for this review.

## Test runs

| Command | Result |
|---|---|
| `npm run verify` | 55 suites, 625 tests pass; content 0 errors; domain copies up to date. Two flaky tests failed once each in full runs and passed on rerun (Should fix 4). |
| `npm run db:test` | 5 files, 109 tests, PASS |
| `npm run functions:test` | 5 passed (43 steps), 0 failed |

## Security

| Point | Finding |
|---|---|
| RLS on every table | All seven tables have RLS on (migration lines 154–160). pgTAP test 01 checks the whole schema, so a new table without RLS fails it. |
| No client writes | Only `SELECT` policies; `anon` has no privileges, `authenticated` has `SELECT` only; default privileges give clients nothing on future tables. pgTAP proves no insert, update or delete works for clients. |
| User ID from the token | `_shared/auth.ts` verifies the token with `getClaims` (signature and expiry), refuses anonymous users and non-UUID subjects. The gateway check is off (`verify_jwt: false`) because the code does it. |
| SQL filtered by the user | Every statement in `_shared/store.ts` that reads or writes user data has `user_id = ${userId}` (upserts also in their `where`). The only exception, the catalog read, holds no user data. No SQL outside `store.ts`. |
| Limits and errors | Strict Zod schemas with size limits, 50 results per call, a body limit; errors name only fields, never echo what the phone sent; logs hold only an error code. |
| Secrets | No env file other than `.env.example` is tracked; `.env*.local` and `*.p8` are ignored. No key pattern in tracked files or in Git history (the history only has the `sb_secret_` prefix in the guard code). `parseEnv` refuses a secret key in app config, with tests. |
| Stored data (R26) | Profile: time zone, goal, language, consent and terms dates, age confirmation. Results store counts and times; no answers and no wrong-exercise IDs. Email stays in Supabase Auth only. |

## Rules → tests

Tests named after each rule: R10 20, R11 6, R12 3, R13 1, R25 11, R26 3 (pgTAP), R27 9, R28 12 + 9
(pgTAP), R29 27 + 7 (pgTAP), R30 9, R31 5, R32 5, **R33 0** (Should fix 2).

## "Done when"

| Task | Item | State |
|---|---|---|
| 2.1 | Development build runs on both phones and reloads | David (also the Android SHA-1 in Google) |
| 2.2 | `db:reset` builds from nothing, `db:test` passes | Done |
| 2.3 | Every `judgeResult` path and streak case tested by rule | Done |
| 2.3 | `verify` includes `check:domain` | Done |
| 2.4 | Local database lists the five lessons | Done; David runs it for `dev` |
| 2.5 | Function tests pass, including concurrency | Done |
| 2.5 | Dev function returns a correct state with a real session | David (acceptance checks 1–2) |
| 2.6 | Sign-in on both phones; consent fields; second phone restores | David (checks 1–2) |
| 2.7 | Airplane-mode lesson accepted; both phones same streak | David (checks 2–3) |
| 2.8 | Signing in again after deleting starts from zero | Server side proven by tests; broken on the second phone by Blocker 1; David (check 10) |
| 2.9 | All ten checks pass | David |

## Blockers

1. **A phone whose account is gone keeps that account's lessons, and after signing up again its
   next lessons are refused as `locked`.**
   - Code: when the session is gone, `checkAccountAtStart` (`src/features/account/upkeep.ts:19`)
     clears the account and the server snapshot but keeps progress (my own fix in `da25ba0` chose
     that). Those results are already `accepted` or `progress_only`. `doneLessonIds`
     (`src/domain/preview.ts:91`) still counts them as done, but `markLocalPending`
     (`src/state/progress.ts:107`) only resends `local` results, so they never reach a new account.
   - Failure (check 10 continued): the account is deleted on Android; the iPhone signs itself out,
     still showing lessons 1–2 done; it signs up again (a new user with only Android's lesson 1)
     and opens lesson 3: the server answers `locked` and the lesson is rolled back, every time.
   - It also leaves a deleted account's learning history on the iPhone, while S13 says the deletion
     covers "the server and this phone" (R28).
   - The same gap exists when the consent for new terms is cancelled (`cancelConsent`,
     `src/features/account/accountFlow.ts:88`): signed out, but the old account's snapshot and
     judged lessons stay on Home.
   - **Your decision, then a fix:** either (a) clear the phone fully, as sign-out does
     (`clearPhone`), or (b) keep the lessons but turn every judged result back into `local`, so they
     are sent again to whichever account signs in next. Recommended: (a). It matches sign-out, S13
     and `docs/privacy.md`, and an account that is gone shouldn't leave its history behind. The
     answer becomes a new D entry, and check 10 step 4 of the acceptance checklist changes with it.

## Should fix

1. **The phone can say "deleted" when nothing was deleted.** In `deleteAccount`
   (`src/features/account/accountFlow.ts:189-193`), a 401 followed by a refused session refresh
   counts as deleted. That was meant for a reply lost after a real deletion, but a refresh can also
   be refused while the account still exists (a revoked or timed-out session). The person then sees
   S01 and believes R28 is done, while every row is still on the server. Fix: in that case sign out
   and clear, but say "Sign in again to delete your account"; report deletion only after the server
   confirmed it.
2. **R33 has no test named after it.** AGENTS.md wants every rule to have one. The behaviour is
   tested (D10/D11 flags, numbers in `src/domain/config.ts`), so this means renaming or adding one or
   two tests: "R33: unusual patterns are flagged, not blocked" and "R33: the R30/R31 numbers come
   from config".
3. **Practice results have no size limit on the server.** `judgeResult`
   (`src/domain/serverChecks.ts:153-168`) accepts a `practice` result with up to 200 items (the
   schema's limit) for `ceil(200 / 3)` = 67 minutes, ten times an hour. D8 caps a session at 30
   items. Practice isn't built until Step 3, but `sync` already accepts it, so anyone with a valid
   token can meet any goal with one request (R29, R30). Fix: enforce D8's limit in `judgeResult`
   (or refuse `practice` until Step 3), with a test.
4. **Two flaky tests make `verify` fail now and then.**
   - `src/features/account/signUpRoutes.test.tsx:42` (`R25: the first lesson opens without an
     account`): the first test of its file renders the lesson screens cold and passed Jest's
     5-second limit once under load. Fix: a longer timeout for that file, or warm the routes in a
     `beforeAll`.
   - `src/domain/streak.test.ts:319` (`D4: replaying 2,000 days takes under 5 ms`) measured 5.6 ms
     in the reviewer's full run. Fix without weakening D4: run that timing test on its own, with
     more warm-up. Changing the 5 ms limit needs your OK.
5. **Google sign-out is skipped after an app restart.** `nativeSignOut`
   (`src/api/nativeSignIn.ts:85`) signs out of Google only if Google was set up in this run of the
   app, which happens at sign-in. After a restart, sign-out and delete leave the Google account
   remembered, so the next sign-in may reuse it without asking (a shared phone; check 10). Fix: set
   Google up inside `nativeSignOut` too.

### Nits

- `supabase/functions/sync/run.ts:103-105, 196` return an error after writes, which the
  transaction then commits. Neither path can happen today; throwing (as `update-profile` does)
  would roll back.
- The server doesn't check `terms_version`; D57 is enforced by the app only. Worth adding when the
  terms first change.

## Left for David

1. Before the acceptance checks, deploy all three functions (`sync`, `update-profile`,
   `delete-account`; `delete-account` changed in Task 2.8). The commands are in
   `docs/checklists/step-2-acceptance.md`.
2. Task 2.1: the development builds on both phones, reloading from `npx expo start --dev-client`,
   and the Android SHA-1 added to the Google Android OAuth client.
3. Task 2.4: `npm run catalog:publish -- --target dev`.
4. Task 2.9: the ten acceptance checks on both phones; each failure gets its own fix.
5. Gate: the legal check (O7) has started, and testers sign up only with a consent text the lawyer
   has seen.
6. Before any iPhone tester signs in with Apple: Apple token storage and revocation (O13). It is
   written in `docs/decisions.md` (open items) and as item 1 under "Deferred iPhone items" in
   `docs/progress/step-2-log.md`, with that order.
7. With the next development build: plug the network listener into `src/data/syncSources.ts`
   (D62; `expo-network` is already in `package.json`).
8. Step 1 leftovers, still open: 1.9 (new preview build, a friend installs it, a test update), 1.10
   (the check of the Armenian lessons), and which "Should fix" items of
   `docs/checklists/step-1-review.md` to do.
9. Nit: `START-HERE.md` line 57 still says to scan the QR code in Expo Go; from Step 2 it is the
   development build. Change it if you like (it's your guide).

## Outcome

David chose option (a) for the blocker and asked for all five "should fix" items:

| Item | Commit |
|---|---|
| Blocker 1 (D63) | `fix(2.9): clear the phone when its account is gone (D63)` |
| Should fix 1 | `fix(2.9): never report a deletion the server didn't confirm` |
| Should fix 2 and 3 | `fix(2.9): limit Practice size on the server; tests named after R33` |
| Should fix 4 | `test(2.9): steady the D4 timing and sign-up route tests` |
| Should fix 5 | `fix(2.9): sign out of Google after an app restart too` |

The two nits stay open.

## Second review (the six fix commits)

No blockers. Two "should fix" items (an odd login error could end an account; Cancel on new terms
dropped unsent lessons without asking) and three nits were done, one commit each, with D63 changed
by David: an ended account's unsent lessons are kept for that account only. See the step log.

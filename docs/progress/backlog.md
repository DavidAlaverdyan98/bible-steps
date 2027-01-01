# Backlog — bugs & improvements

One place for every non-blocking bug, should-fix item, and improvement found during tasks, phone
checks, or reviews. Agents append new unfixed items here instead of leaving them only in chat;
mark an item `[x]` with its commit hash once fixed.

## Bugs & should-fix

- [ ] **Store release settings still use placeholders** (`src/config/support.ts:7`,
  `src/config/inviteDomain.ts:7`). D103 blocks production builds until David supplies the real
  support mailbox and invite domain. Set both during Step 5 setup and rerun `npm run check:release`.
  *(H2, Jan 1, 2027)*

- [x] **Two decisions are numbered D95** (`docs/decisions.md`): "Show all levels" (Courses section)
  and "The app also opens in Expo Go" (Game design section). Code and tests cite both as D95.
  *Fix:* renumber the later one, D97 for example, and update its citations in code and docs.
  *(People of the Bible, Part 1, Dec 29, 2026)* — fixed in `32b4faf` (Expo Go is now D97).
- [x] **Practice items from a person lesson in a course the user doesn't take stay hidden**
  (`supabase/functions/sync/run.ts`, `reviewDueToday` counts active courses only). A mistake made
  in a Deeper Bible lesson played from a person's page joins Deeper Bible's review queue (R16), so
  Practice shows it only once that course is added. *Fix, if David wants:* count those items in
  Practice too, or keep them hidden on purpose and say so in D96. *(People of the Bible, Part 1,
  Dec 29, 2026)* — fixed in `97f3e95` (David chose: show them).
- [ ] **Four pgTAP files fail on the local database because of leftover data**
  (`04_no_client_writes` 58, `09_social_tables_and_rls` 116 and 120, `12_challenges` 14,
  `14_moderation` 1). The local project holds rows from earlier runs and the three
  `admin.d94_*` backup tables from `retire-old-lessons.sql`, which those counts don't expect.
  None comes from the People of the Bible change. *Fix:* `npm run db:reset` on the
  local project (it wipes local data), then `npm run db:test`. *(People of the Bible, Part 1,
  Dec 29, 2026)*
  *Checked Dec 29, 2026:* on a clean throwaway stack (every migration, no data) all 19 files pass
  (510 tests), so only the local data is at fault. Your local database was not touched.
  *Dec 29, 2026 (D98):* the `people_lessons` migration and its test `19` are gone; see the D98
  report for removing that table from the local database without losing data.
- [x] **A lesson shared by two people can show locked on one page and open on the other**
  (`src/state/peopleModel.ts`, `peopleViews`). Each page follows its own person's order (D96), so
  a lesson Jonathan's page opens may still be locked on David's, though the lesson screen plays it.
  It is correct by the rule, but may surprise. *Fix if wanted:* show such a row as open with a note
  "open from Jonathan's page", or leave as is. *(People of the Bible, Part 2, Dec 29, 2026)* —
  no longer applies: since D98 every person has their own lessons, so no lesson is shared.

- [ ] **A store-test EAS Update is built with the `preview` EAS environment** (D102, D106;
  `eas.json`, `scripts/metro-dev-content.js`). `EXPO_PUBLIC_BUILD_PROFILE=store-test` is set per
  build profile, not in the environment, so a store-test update's bundle keeps the test payment
  source (the installed build's channel keeps it off: payments stay real) and loses the store-test
  marker (the "Test version" note and the preview tools switch back on after such an update).
  *Fix:* a `store-test` EAS environment with the marker, used by store-test builds and updates.
  *(start-screen, Jan 1, 2027)*
- [ ] **Supabase's Auth server logs keep Google names** (D105, R26). The database is
  cleaned by triggers, but the Auth service logs the name with each sign-in, outside our database,
  for the plan's log retention. *Fix:* none in code; the privacy policy must say it (O7).
  *(email-facebook-login, Dec 31, 2026)*
- [ ] **Supabase's sign-up reply still shows an existing address to someone calling the API
  directly** (D105): the fake user it returns has an empty `identities` list. The app never shows
  it. *Fix if it matters:* send email sign-ups through an Edge Function that answers the same in
  every case (it would need its own rate limit per person). *(email-facebook-login, Dec 31, 2026)*
- [ ] **`delete-account` answers 500 on the local stack when it's served by `supabase start`, not
  `supabase functions serve`** (local only; "challenge cleanup failed unknown",
  `supabase/functions/delete-account/cleanup.ts`). Under `functions serve` (what `functions:test`
  and `auth:test` use) it works. Likely the database connection of the start-served runtime. *Fix:*
  find which call fails (log the error's code) and fix the local env. *(email-facebook-login,
  Dec 31, 2026)*
- [ ] **`supabase/.temp/rest-version` named PostgREST v17.1, an image that doesn't exist**, so
  `supabase start` failed (local only; the file is a CLI cache from `supabase link`). Set back to
  v16.6 on Dec 31, 2026. *Fix:* update the Supabase CLI (3.5.0 → 3.8.0), then re-link.
  *(email-facebook-login, Dec 31, 2026)*
- [ ] **`accountFlow.ts` is 337 lines** (over the ~300 rule; it was 326 before D105). *Fix:* move
  `pushProfile`/`sendProfile` into their own file. *(email-facebook-login, Dec 31, 2026)*
- [ ] **"Change password" shows only for accounts made with email** (D105,
  `src/api/emailAuth.ts` `usesPassword`). An account made with Google that added a
  password through "Forgot password" doesn't see it (Supabase still lists only its first provider),
  but "Forgot password" works for it. *Fix if asked:* show it to everyone and explain a wrong
  current password. *(email-facebook-login, Dec 31, 2026)*

- [x] **The app icon and splash are still Expo's template (audit issue 1, P0)** (fixed in f34eb3f) (`app.json:10,14,20-25,39-40`;
  `assets/expo.icon`). Not fixed on `fix/audit-1`: `bible-steps-app-icons.zip` was not in
  Downloads, Desktop, Documents or OneDrive on Dec 31, 2026. *Fix:* put the zip in Downloads; then
  replace the icon, the Android foreground, background and monochrome, and the splash image, set the
  splash background for day and night (expo-splash-screen `dark`, from the tokens' backgrounds),
  bump `version` (D90) and make new builds. *(Audit fixes, Dec 31, 2026)*
- [ ] **Deploy `sync` before releasing an app with "Not now" (D104)** (`supabase/functions/sync/run.ts`,
  `src/domain/beforeAccount.ts`). An older server judges lessons made before the account by the
  48-hour rule: nothing is lost or counted twice, but their past streak days never count, and the
  first verdict is final (D13). *Fix:* none in code; deploy order only. *(skip-signup, Dec 31, 2026)*
- [ ] **Signed out, the Support card on Me shows without knowing the store's prices** (D104;
  `src/app/(tabs)/me.tsx`, `useSupportStoreOn`). Prices load only for a signed-in user (D92), so a
  phone whose store sells nothing still shows the card, which leads to sign-up and then hides.
  *Fix if it matters:* load offers without an account (the store allows it) and require them here
  too. *(skip-signup, Dec 31, 2026)*
- [ ] **ESLint reports `__dirname` as undefined in `scripts/metro-dev-content.js` when the file is
  linted on its own** (`scripts/metro-dev-content.js:5`). It predates the audit fixes; the full lint
  doesn't check this file, so `verify` passes. *Fix:* give `scripts/**/*.js` the Node globals in
  `eslint.config.js`. *(Audit fixes, Dec 31, 2026)*
- [ ] **Store-test builds still carry draft lesson text** (D102 uses the preview channel, so testers
  can read lessons under review). Production bundles have none since audit issue 12. Nothing to fix
  unless store-test should show approved lessons only. *(Audit fixes, Dec 31, 2026)*
- [x] **One result the server refuses blocks every result behind it** (fixed by D101, branch `fix/sync-refused`) (`src/data/sync.ts:117`, `pass`;
  `supabase/functions/sync/handler.ts:28`). The sync request is checked as a whole, so a field the
  server doesn't accept (a server older than D99 refuses `lang: 'ru'`) makes it answer 400 for the
  whole batch: every waiting result, Armenian and English too, stays on the phone until the server is
  updated. Nothing is lost, and Complete now says "Saved on this phone" (D100). *Fix:* judge an
  unreadable result on its own (as D52 does for times) and reject only that one, or send results the
  server can't read last. *(Lesson-complete and save-message fixes, Dec 31, 2026)*

- [x] **A Status note with a `|` gains a backslash on every Armenian report** (fixed in d16f498) (`scripts/strings.ts:212`,
  `earlierStatuses`). The status cell is read without unescaping, then escaped again, so
  `a \\| b` grows each time `npm run strings:report` runs. The Russian report had the same bug and
  is fixed (`scripts/ruReview.ts`, tested). *Fix:* `status: unescapeCell(status)`, plus a test.
  *(Russian, Dec 30, 2026)*
- [ ] **Production gate passes today only because no lesson is approved** (`npm run check:release`).
  All 1,004 lessons are drafts, so there is nothing to compare; the first lesson approved in hy and
  en without an approved ru version turns it red (D99). Nothing to fix: a reminder that Russian
  lessons must be translated and approved with the others before the store build.
  *(Russian, Dec 30, 2026)*
- [ ] **In Expo Go, sign-up (S11) has no button to press** (`src/features/account/SignUpScreen.tsx`).
  D97 hides Google and Apple there, so after the first lesson (D34) Expo Go shows a sign-up screen
  with only the boxes, unless the local test accounts (D81) show. *Fix:* when neither button is
  shown, a short line such as "Sign-in needs the Bible Steps app, not Expo Go", once David gives
  the en and hy text. *(Expo Go start fix, Dec 27, 2026)*
- [ ] **A lesson synced more than 48 hours late loses its streak day without a word** (Dec 25,
  2026, fair minimum lesson time). `src/domain/serverChecks.ts` (`late`, D12) marks it
  `progress_only`; the phone counted it while offline (it can't know when the next sync comes), so
  the streak drops at that sync and nothing says why. Needs David's choice: a quiet note on Me →
  Sync status like D61's ("1 lesson was saved too late for the streak"), or count late days for
  the streak (changes R31). *(Fair minimum lesson time, Dec 25, 2026)*
- [ ] **No note when a lesson is over the hourly limit** (`src/features/lesson/LessonComplete.tsx`).
  The 11th lesson in an hour now shows no minutes and no new streak day (D93), but no explanation.
  *Fix:* a short note like the too-quick one, once David gives the en and hy text.
  *(Fair minimum lesson time, Dec 25, 2026)*
- [ ] **A catalog change ahead of the phone's lessons can lock a result** (`checkLesson` in
  `src/domain/serverChecks.ts`, unlock rule in `src/domain/unlock.ts`). A lesson is unlocked up to
  one past the furthest one finished. If `catalog:publish` inserts a lesson at a user's current
  place before their phone has that content, the lesson the phone offers is two past on the
  server: `rejected` as `locked`, removed from the phone with its streak day, and only Me → Sync
  status says "1 lesson couldn't be saved" (D61). *Fix:* add lessons only at the end of a course,
  or ship the content to phones before publishing the catalog. *(Fair minimum lesson time, Dec 25, 2026)*

- [ ] **D4 timing test flakes under full-suite load** (Dec 19, 2026, review of night-day-me).
  `src/domain/streak.test.ts:241` ("replaying 2,000 days takes under 5 ms") measured 11.7 ms
  during one full `npm run verify` on David's PC and passes alone. A flaky check can block verify.
  Fix: take the median of several runs, or run the timing check in its own Jest project.
  Seen again Dec 20, 2026 (reminder-sound guard), together with
  `src/features/lesson/LessonPlayer.test.tsx:239` (R14 bundled-lesson scan, en and hy), which
  also timed out under full-suite load and passes alone. Fix: give that scan a longer timeout.

- [ ] **Review the [whole-app audit](audit.md)** (Dec 18, 2026). The report groups the findings,
  file and line references, impact, fixes and regression checks in one place. Finding 31 still
  needs David’s real invite domain and support email. The other 22 findings outside the Top 10
  remain for review.
  - [x] Nine [Top 10](audit.md#top-10) fixes completed locally on Dec 19, 2026.
    01 `f1a752a`, 19 `6a4e408`, 02 `c031c7d`, 03 `6237427`, 04 `2542846`,
    06 `01f2080`, 18 `f3bd1ac`, 07 `fc72271`, 23 `72f9596`.

- [ ] **Confirm the Deeper Bible catalog on bible-steps-dev** (Dec 18, 2026, my-list 1).
  With the five draft rows missing, `src/domain/serverChecks.ts:148` returns `unknown_lesson`
  and `src/state/progress.ts:137` rolls back the unlock (D46). Switching courses and restarting
  keep progress with the complete catalog. David can check `public.lessons_catalog` for
  `db-1-01` through `db-1-05` under `deeper-bible`. If missing, run
  `npm run catalog:publish -- --target dev`, review the diff, then replay the rejected lesson.
  If all five are present, check the latest Deeper Bible verdict and flags before changing code.

- [x] **Cloud `bible-steps-dev` likely still runs the pre-4.1 `update-profile`**
  (`supabase/functions/update-profile/run.ts`) — S18 "Save" answered
  `400 invalid_request "Invalid fields: (body)"` while the phone's bundle came from a plain
  `npx expo start` (reads `.env.local`, so the cloud project) instead of `npm run start:local`. The
  local gateway logged no phone request at all, and the local function accepts `{ username, avatarId }`
  (checked). The Step 2/3 schema is strict with no `username`/`avatarId`, which gives exactly that error.
  Until Step 4's functions and migrations reach the cloud, S18, Friends and challenges fail there.
  *Fix:* when David is ready, `npx supabase db push --remote --dry-run`, `npx supabase db push --remote`, then `npx supabase functions deploy` against
  `bible-steps-dev` (David runs them, non-negotiable 10). The server now names unknown fields and
  `start:local` refuses to start next to another Metro, so this shows up plainly next time.
  *(Dec 18, 2026)* **Done Dec 18, 2026:** David deployed every Step 4 migration and function to
  `bible-steps-dev` (Step 3 and Step 4 Gates combined).

- [ ] **EAS build fails at "Configure expo-updates" with the fingerprint policy** (`app.json`
  `runtimeVersion`, D72 → D90) — preview and development builds failed on EAS although
  `npx expo-updates runtimeversion:resolve` worked locally, so the hash differs between this PC and
  EAS. Back on `appVersion` for now, which relies on remembering to bump `version` on native changes.
  *Fix:* run `npx expo-updates fingerprint:generate --platform android` locally and compare its
  sources with the EAS build log (`EXPO_DEBUG=1`), find the differing source (likely the environment
  read by `app.config.ts`, or line endings), then decide whether to return to fingerprint.
  *(Dec 17, 2026)*

- [x] **Offline course add/remove sync gaps** (`src/features/courses/courseFlow.ts:44-60`) — `sendCourses`
  does not re-check that the same user is still signed in after `await deps.backend.enroll(...)`
  (a sign-out mid-flight could write the old account's courses into cleared settings, D59), does
  not refresh the session and retry once on `401 unauthorized`, and does not retry queued
  `coursesToSend` on app foreground/sync (only on cold start).
  *Fix:* capture `userId` before `enroll` and bail out if changed; refresh once on `unauthorized`;
  call `pushCourses(deps)` (and `pushProfile(deps)`) from foreground/sync triggers. *(Step 3 review, Dec 15, 2026)* — fixed in `542a659`.
- [x] **Modal sheets missing `focusRef`, Close button, and separate Reset refs**
  (`src/features/me/MeScreen.tsx:67,138-151,153,170`; `src/features/reminders/ReminderSettings.tsx:68-93`) —
  Language, Daily goal, and Reminder time sheets have no `focusRef` and no explicit Close button
  inside the modal (important for iOS VoiceOver), and the two Reset confirmation sheets share one
  `cancelRef`.
  *Fix:* use separate refs for the two Reset sheets; add a `focusRef` and ghost Close button to
  Language, Daily goal, and Reminder time sheets. *(Step 3 review, Dec 15, 2026)* — fixed in `a131f11`.
- [x] **Hero moments incomplete on Home and FeedbackSheet**
  (`src/features/home/CoursePath.tsx:65`; `src/features/lesson/FeedbackSheet.tsx:80-84`) —
  `CoursePath` hardcodes `mood="idle"` instead of `happy` when today's goal is met or `sleepy` in
  late evening when unmet; `FeedbackSheet` never renders `checked.moment.line` (`hero.correct.1..4`
  / `hero.wrong.1..2` are unused at runtime).
  *Fix:* pass `heroMood` from `HomeScreen` to `CoursePath`; either render `checked.moment.line` in
  `FeedbackSheet` or remove the unused lines if static headings are intentional. *(Step 3 review, Dec 15, 2026)* — fixed in `2c29747`.
- [x] **Ignored left-tile tap in MatchPairs still plays tap sound/haptic**
  (`src/features/exercises/MatchPairsExercise.tsx:82-85`) — While a wrong pair is flashing,
  `pickLeft` ignores taps and returns the same state, but `onSelect()` still runs unconditionally.
  *Fix:* compute `next = pickLeft(state, i)` and return early without calling `onSelect()` if
  `next === state`. *(Step 3 review, Dec 15, 2026)* — fixed in `4edee0b`.
- [x] **ProgressRing centre can crowd at 200% font scale when goal is met**
  (`src/ui/ProgressRing.tsx:80-90`) — Inside the fixed 120 px ring, the checkmark + `heading` +
  `caption` at 200% font scale (especially in Armenian) can exceed the 96 px inner diameter.
  *Fix:* hide or shrink the decorative checkmark at large font scales, or cap the inner ring text
  scale while keeping `TodayCard` and `accessibilityLabel` at full scale. *(Step 3 review, Dec 15, 2026)* — fixed in `54c9b50`.
- [x] **Case-sensitive Windows path comparison in Metro test-course guard**
  (`scripts/metro-dev-content.js:23`) — `path.resolve(resolution.filePath) === DEV_BUNDLE` is
  case-sensitive; differing drive-letter casing on Windows could miss the swap (caught by
  `check:release-bundle` and `loader.ts`, but fragile in Metro).
  *Fix:* compare `.toLowerCase()` when `process.platform === 'win32'`. *(Step 3 review, Dec 15, 2026)* — fixed in `605495c`, test added in `d1d747d`.
- [x] **Network listener still disabled until next native build**
  (`src/data/syncSources.ts:30`, D62) — `onNetworkBack` is a no-op because the Step 2 dev build
  lacked `expo-network`. Once the Step 3 native build (which includes `expo-network`) is on both
  phones, plug `Network.addNetworkStateListener(whenBack(run))` back in. *(Step 2 / D62)* — fixed in `02346db`.

- [x] **Opposite lock order can deadlock account deletion with `leave`**
  (`supabase/migrations/20261217120000_step4_challenges.sql:37-40`) — The
  `handle_challenge_member_deleted` trigger locks the challenge after the member row is deleted;
  `leave` (`challenges/run.ts:169-171`) and `cancel()` (`_shared/challenges.ts:178-181`) lock the
  challenge first. An invitee deleting their account while the creator leaves can make Postgres
  abort one of them. *Fix (Task 4.8):* in `delete-account`, lock the user's challenges in ID order
  and delete their `challenge_members` rows explicitly before deleting the auth user.
  *(Tasks 4.4–4.5 review, Dec 16, 2026)* — fixed in `923154e`.
- [x] **A stale sync reply can bring back a challenge the user just left**
  (`src/features/account/appAccount.ts:60`, `onChallenges`) — `loaded(list)` replaces the list, so a
  reply built before a `leave` reshows it until the next sync; tapping it gives `not_available`.
  *Fix:* a generation counter, or skip replies whose request started before the last local change.
  *(Tasks 4.4–4.5 review, Dec 16, 2026)* — fixed in `5757033`.
- [x] **Report review time: privacy.md says weekly, store review expects about 24 hours**
  (`docs/privacy.md:79`, `docs/runbooks/moderation.md`) — privacy.md (and the planned Step 6
  routine) says reports are reviewed weekly, within 7 days at most. Apple's rejection notes for
  guideline 1.2 ask that objectionable content reports be acted on within 24 hours. The runbook
  already says "check daily, act within 24 hours", but the rule text wasn't changed without you.
  *Fix:* change privacy.md (and the Step 6 routine) to "daily check, act within 24 hours, never
  more than 7 days", and record it as a decision. *(Task 4.7, Dec 16, 2026)* — fixed in `b4c92e1` (D82).
- [ ] **Add the Play App Signing fingerprint to assetlinks.json** (`website/.well-known/assetlinks.json:7`)
  — the file lists only the EAS upload key. Google Play re-signs installs with its own key, so
  invite links in the Play build won't open the app until that key's SHA-256 is listed too.
  *Fix:* in Step 5, once the app is in Play, copy Play Console → App integrity → App signing key
  certificate → SHA-256 into `sha256_cert_fingerprints` as a second entry, republish the website
  and check with Google's Statement List Tester (`website/README.md`, step 4). *(Dec 18, 2026)*

- [ ] **Warn before deleting an account that still pays for support** (Dec 24, 2026, D92, support
  Part 2). Deleting the account deletes `support_purchases` and `support_lamps`
  (`supabase/migrations/20261224120000_support_purchases.sql`) but never cancels the store
  subscription, so the person would keep paying. Apple asks apps to say so and to ask the person
  to cancel first ([Offering account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/));
  Google asks that extra steps such as cancelling be clearly explained
  ([Account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)).
  *Fix:* on the delete-account screen (`src/app/account.tsx`, Step 4f support
  screens) and on the account deletion web page (Step 5), show the warning only when the plan will
  renew (status active or grace period, not cancelled), with a link to the store the person pays
  through: Google's subscription center
  (`https://play.google.com/store/account/subscriptions?sku=supporter&package=<package>`) or
  Apple's manage-subscriptions sheet (`https://apps.apple.com/account/subscriptions`). Deleting
  must still work without cancelling.

- [ ] **Answer Apple's refund questions (CONSUMPTION_REQUEST)** (Dec 24, 2026, D92, support Part 3).
  `supabase/functions/_shared/support/apple.ts` treats `CONSUMPTION_REQUEST` like any notice (it
  looks the transaction up again) but never sends consumption information, which Apple uses when
  deciding a refund (within 12 hours). Not required. *Fix if wanted:* call Send Consumption
  Information from `support-apple-notify` with no personal data.

- [ ] **Answer 503, not 401, when Google's signing keys can't be fetched** (Dec 24, 2026, D92).
  `supabase/functions/_shared/support/google_auth.ts` (`verifyPushToken`) turns a failed fetch of
  Google's keys into "forged" (401). Pub/Sub retries either way, so nothing is lost, but the log
  reads as an attack. *Fix:* return a separate `unavailable` error and answer 503.

- [ ] **Rate-limit verify-support** (Dec 24, 2026, D92). Each call asks a store's API; a signed-in
  user could call it in a loop. *Fix:* reuse the social rate-limit pattern (`social_rate_events`)
  with a `support` kind, e.g. 30 calls an hour.

## Improvements & nits

- [ ] **No sketch of the start page** (D106; `docs/sketches/`). S02 and S03 are gone and the
  start page reuses S11's parts. *Fix:* add `Start-page.png` next to S01 when the design is
  settled on phones. *(start-screen, Jan 1, 2027)*
- [ ] **`courses.remove` is an unused string** in the three locale files (only
  `courses.removeLabel` is used). *Fix:* delete it. *(start-screen, Jan 1, 2027)*
- [ ] **A text field mixing Armenian and Cyrillic draws one of them in the system font**
  (`src/ui/tokens.ts` `fontFamilyFor`, used by the TextInputs in AddFriendScreen, SafetySheets
  and ProfileEditScreen). A TextInput has one font; Noto Sans Armenian has no Cyrillic and the
  Noto Sans cut has no Armenian. Rare (usernames are Latin; report notes are free text). *Fix:* if
  it matters, one subset font with Armenian, Latin and Cyrillic (about 40 KB more per weight).
  *(Russian, Dec 30, 2026)*
- [ ] **The Synodal map has a bible.com exception only for Daniel 3–4** (`scripts/synodal-map.ts`
  `BIBLE_COM`). Other books where bible.com's Synodal text differs from the standard rsc map may
  exist outside the chapters our lessons use. *Fix:* when a new lesson uses a chapter not in
  `docs/progress/ru-reader-links.md`, open its Russian link once and add it to `reader.test.ts`.
  *(Russian, Dec 30, 2026)*
- [ ] **Jonah 2:1 in Russian is in neither Jonah lesson's link** (sb-34-01 opens JON.1.1-16,
  sb-34-02 opens JON.2.2-11). bible.com can't link across chapters. *Fix, if wanted:* make the
  Russian sb-34-02 link start at 2:1 (JON.2.1-11), a one-line rule in `src/config/reader.ts`. *(Russian, Dec 30, 2026)*

- [ ] **A lamp choice stays after the account is deleted on another phone** (Dec 22, 2026, My lamps
  review). `src/features/account/accountFlow.ts:246` (`endAccountHere`, D63) can't tell a deleted
  account from a revoked session, so like unsent lessons it keeps that account's entry in
  `lampChoice.byUser` in case the same person signs in again. Only an ID and a lamp name stay, and
  only on this phone. Fix, if David prefers: call `stores.lamps.getState().forget(userId)` there too.

- [x] **"Support Bible Steps" on Me does nothing yet** — done: the Support card opens the support screen (D92). (Dec 22, 2026, My lamps). In development
  builds with the support flag on, `src/app/(tabs)/me.tsx:20` shows the row with an empty action
  until Task 4b-2 builds the support screen. Fix: in 4b-2, point it at that screen.

- [ ] **The chosen lamp stays on one phone** (Dec 22, 2026, My lamps; possible later improvement,
  not planned for 4f). `src/state/lampChoice.ts:1` keeps each account's chosen lamp on this phone
  only, so a supporter signing in on a second phone sees the original lamp until they choose again.
  Fix, if testers ask: save the choice on the profile through an Edge Function (D24) and read it at
  sign-in, keeping the "collected, else original" check (`src/domain/support.ts`).

- [ ] **Lamp style names are not in the Armenian review list** (Dec 22, 2026, support lamps).
  `src/ui/hero/lampStyles.ts:39` keeps each lamp's English and Armenian name in the style list
  (D92, so a new lamp is one entry), so `npm run strings:report` and `check:strings` don't see
  them. A reviewer should check the seven `hy` names there. Fix: when the lamp picker is built,
  let `scripts/strings-report.ts` also read `LAMP_STYLES` names.

- [ ] **The web build stops at start-up** (Dec 22, 2026, support lamps). Opening any route with
  `npx expo start --web` throws in `Notifications.useLastNotificationResponse`
  (`src/lib/notifications.ts:208`), which expo-notifications doesn't support on web. Web isn't a
  target, but it would let reviews take screenshots without a phone. Fix: skip the hook when
  `Platform.OS === 'web'`.

- [ ] **Stepping-stone names left in the code** (Dec 20, 2026, docs sync). The road uses lamps now
  (D85), but `src/ui/PathStone.tsx` still exports `MilestoneStone` (used only by the gallery,
  `src/features/dev/GallerySections.tsx:145`), the lamp artwork lives in `src/ui/StoneArtwork.tsx`
  and the lesson sheet is `src/features/home/StoneSheet.tsx`. The old names mislead the next
  reader. Fix: delete `MilestoneStone` if the gallery no longer needs it, rename the files to
  lamp names (`LampArtwork.tsx`, `LessonSheet.tsx`), no behaviour change.

- [ ] **Unused template packages** (Dec 20, 2026, docs sync). `package.json` still lists packages
  from the create-expo template that no file in `src/` imports: `@expo/ui`, expo-glass-effect,
  expo-symbols, expo-image, expo-device, expo-linking, expo-system-ui,
  react-native-gesture-handler. They add native code and download size (budget: 50 MB,
  `docs/architecture.md`). Fix: remove the ones that are truly unused (check `app.json` plugins and
  peer dependencies first), bump `version` in `app.json` (D90) and make new builds; best done
  together with the next native change (Step 5: PostHog, Sentry).

- [ ] **A lesson can link to only one chapter** (`src/content/schema.ts`, `PassageRefSchema`) — the
  curriculum has passages over several chapters (GEN 2–3, GEN 6–9, GEN 12; 15, EXO 19–20, EXO 25; 40),
  but `passageRef` holds one chapter, so "Read the passage" opens only the first and the reader
  has to read on. sb-3-02, sb-3-03, sb-3-05, db-2-03 and db-2-04 note this in `meta.notes`.
  *Fix if it matters:* an optional `endChapter` (or a list of refs) in the schema and `readerUrl`.
  *(Content: Simple Bible level 3, Deeper Bible level 2, Dec 20, 2026)*
- [x] **CourseComplete confetti colour** (`src/features/milestones/CourseComplete.tsx:117`) — Pass
  `courseId={courseColorId(courseId)}` to `<Confetti>` so Deeper Bible and Apologetics completions
  burst in their own course colour instead of Simple Bible's green. *(Step 3 review, Dec 15, 2026)* — fixed in `9413136`.
- [x] **Hero flame reduce-motion cross-fade & hardcoded timings**
  (`src/ui/hero/useHeroMotion.ts:88-89,149,155,215`) — Add `reduceMotion: ReduceMotion.Never` to
  the `still` cross-fade on line 215 (matching `Hero.tsx:31-32`) so reduce-motion flame changes
  cross-fade instead of snapping; move `80`, `140`, `150` ms into `heroMotion` in `src/ui/tokens.ts`.
  *(Step 3 review, Dec 15, 2026)* — fixed in `a374a35`.
- [x] **Practice completion line** (`src/features/lesson/useLessonPlayer.ts:166`) — A Practice
  session that is neither the first session of the day nor goal-met can still pick
  `hero.lessonComplete.2` ("Lesson done. Well done!"). Add a Practice-specific line or pick only
  minute-based variants for Practice. *(Step 3 review, Dec 15, 2026)* — fixed in `fa8ed40`.
- [x] **Clean up unused placeholder hero colour tokens** (`src/ui/tokens.ts:41-45,80-83`) — Remove
  unused Step 1 `heroBody`, `heroBodyEdge`, `heroFace`, `heroCheek` tokens now that the App lamp
  uses `heroColors`. *(Step 3 review, Dec 15, 2026)* — fixed in `0f7140f`.
- [x] **Minor i18n polish** (`src/i18n/locales/hy.json:49`, `src/i18n/locales/en.json:42-44`) —
  Add trailing `։` to `hy.json` `hero.correct.4` (`"Ապրե՛ք։"`) for consistency; remove or wire
  unused `hero.goal.1`. *(Step 3 review, Dec 15, 2026)* — fixed in `a38a8e1`.
- [x] **`cloudConnection` env cleanup** (`scripts/connection.ts:44-50`) — Restore every key
  added/modified by `process.loadEnvFile` (not only the requested target's two keys) so the other
  target's secret key does not stay in `process.env`. *(Step 3 review, Dec 15, 2026)* — fixed in `aef6141`.
- [x] **Preserve server `addedAt` when restoring courses on a new phone**
  (`src/features/account/accountFlow.ts:135-138`) — Pass `c.addedAt ?? at` to `addCourse` (or use
  `applyServerCourses`) to preserve D14 "most recently added" ordering immediately. *(Step 3 review, Dec 15, 2026)* — fixed in `901a6de`.
- [x] **Clean temp dir on `check:release-bundle` failure** (`scripts/check-release-bundle.ts:38-42`)
  — Wrap `expo export` + scan in `try ... finally { rmSync(out, ...) }`. *(Step 3 review, Dec 15, 2026)* — fixed in `605495c`.
- [x] **Normalize SHA-256 hex case in pack check** (`src/content/packs.ts:129`) — Compare
  `(await deps.sha256(text.value)).toLowerCase() !== entry.sha256`. *(Step 3 review, Dec 15, 2026)* — fixed in `3df6dbc`.
- [x] **Allow removing a retired course in `enrollment`** (`supabase/functions/enrollment/run.ts:45-56`)
  — Only require `ordered.length > 0` when `input.action === 'add'`, so removing a course still
  works if it ever leaves `lessons_catalog`. *(Step 3 review, Dec 15, 2026)* — fixed in `bf95e36`.
- [x] **Cap `create_invite` rate or active invites per user (and `block` / unknown-target `report`)** (`supabase/functions/friends/run.ts:163-191, 396-413, 446-451`)
  — `create_invite` and `block` have no per-hour cap, and `report` returns `404` on unknown
  `targetUserId` without counting toward the 10/hr limit.
  *Fix:* add modest per-hour caps (or active-invite cap) and count unknown-target reports in a
  hardening pass. *(Tasks 4.2–4.3 review, Dec 15, 2026)* — fixed in `f108753`.
- [x] **Reject NUL bytes in `friends` string inputs** (`supabase/functions/friends/schema.ts:17,29`)
  — Postgres rejects `\0` with `22021` (`500 internal`) instead of `400 invalid_request`.
  *Fix:* add `.refine((s) => !s.includes('\0'))` on `search.username` and `report.note`. *(Tasks 4.2–4.3 review, Dec 15, 2026)* — fixed in `7314aa9`.
- [x] **Require target consent before sending friend requests** (`supabase/functions/friends/store.ts:35-42`)
  — Under R27, an unconsented account (`consent_learning_data_at IS NULL`) should not accumulate
  social rows.
  *Fix:* require `consent_learning_data_at is not null` in `readPublicIdentity` / `handleSendRequest`. *(Tasks 4.2–4.3 review, Dec 15, 2026)* — fixed in `f3163c2`.
- [x] **Add reverse-direction block & studied-protected-day tests** (`supabase/functions/friends/friends.test.ts:186-214`, `supabase/tests/10_get_friends.test.sql:243-271`)
  — Exercise blocker `B -> A` on `send_request`/`preview_invite`/`open_invite`, blocked
  `accept_request`, and a studied protected day (`protected = true` with `sessions >= 1` in
  `[T-7, T-2]`) in `10_get_friends.test.sql`. *(Tasks 4.2–4.3 review, Dec 15, 2026)* — fixed in `4afd6e7`.
- [x] **Split `supabase/functions/friends/` files over ~300 lines** (`run.ts`, `store.ts`, `friends.test.ts`)
  — Keep each file under the ~300-line guideline by extracting invite, request, and moderation
  handlers into focused helper modules when touching `friends` next. *(Task 4.3 review, Dec 15, 2026)* — fixed in `8a332e9`.

- [x] **S23's invite list offers friends who declined or left** (`src/features/challenges/ChallengeScreen.tsx`, `invitable`)
  — They can never be invited again (D78), so the server answers `not_available` and the creator
  reads "This challenge isn't available any more", which is misleading. *Fix:* send the creator the
  IDs of members who left in the summary and leave them out, or a clearer "can't invite" message.
  *(Task 4.5 review, Dec 16, 2026)* — fixed in `13febfc`.
- [ ] **Challenge title says "lessons" though Practice counts too** (`challenges.target` in
  `src/i18n/locales/{en,hy}.json`) — It follows S23/S24 ("30 lessons together"), and the caption
  says Practice counts. *Fix if David wants:* "30 together" or "30 lessons and Practice".
  *(Task 4.5 review, Dec 16, 2026)*
- [ ] **A modified app could post-date a result to earn a point after joining** (D78,
  `src/domain/challenge.ts` `pointsFor`) — `finished_at` comes from the phone; the future-clock
  check (D10) and the hourly limits bound it. *Fix if beta data shows abuse:* also require
  `received_at >= joined_at` for results finished in the first hour after joining. *(Task 4.5 review, Dec 16, 2026)*
- [x] **`supabase/functions/_shared/challenge_store.ts` is 308 lines** — Just over the ~300 guideline.
  *Fix:* move the invitation-cancel queries into their own module when touching it next.
  *(Task 4.5, Dec 16, 2026)* — fixed in `6dd0da2`.
- [x] **Some Jest UI tests time out when the machine is busy** (e.g. `ComponentGallery`,
  `LessonPlayer`, `ProfileEditScreen`) — In `npm run verify` with coverage, a different few UI
  tests went over 5 s on some runs while other work ran on the PC; each passes alone, and a quiet
  run passes. *Fix:* `maxWorkers: '50%'` or a 15 s `testTimeout` for UI suites in the Jest config.
  *(Task 4.5, Dec 16, 2026)* — fixed in `01f61a4`.

- [x] **Non-creators learn how many invitations are pending** (`supabase/functions/_shared/challenges.ts:164`,
  `seats`) — D78 shows pending invitations only to the creator; only the creator's S23 uses `seats`.
  *Fix:* send `seats` only when `createdByMe`, otherwise null. *(Tasks 4.4–4.5 review, Dec 16, 2026)* — fixed in `e824830`.
- [x] **RLS on `challenges` still lets left or stale-invited members read the row**
  (`supabase/migrations/20261215140000_step4_social.sql:210-220`) — Through PostgREST they can read
  the challenge and its `created_by` UUID; the app never does. *Fix:* limit the policy to
  `status <> 'left'`, or drop client SELECT on `challenges` (summaries come from functions).
  *(Tasks 4.4–4.5 review, Dec 16, 2026)* — fixed in `c6d270a` (restricted to `status = 'joined'`).
- [x] **Invite/block race can leave a hidden invitation** (`supabase/functions/challenges/run.ts:130-135`
  vs `friends/run.ts` `handleBlock`) — A block between the invitee and a non-creator member committed
  while an invite is in flight misses the new row. Its join is refused by `invitationValid`, so
  nothing breaks, but the row stays until the challenge ends. *Fix:* also lock the invitee's social
  lock in `invite`, or clean such rows in `list`. *(Tasks 4.4–4.5 review, Dec 16, 2026)* — fixed in `e898530`.
- [ ] **A repeat can earn a point when results arrive out of order** (`src/domain/challenge.ts:53`) —
  A lesson first finished offline before joining but synced after a later repeat makes the repeat
  the "first completion". At most one point per lesson; follows D9/D13 and D78 as written. *Fix only
  if David wants:* judge "first completion" by `finished_at`. *(Tasks 4.4–4.5 review, Dec 16, 2026)*

- [x] **Armenian push texts are outside hy-review** (`src/domain/push.ts`, `MESSAGES.hy`) — the four
  notification lines are server-side, so `npm run strings:report` doesn't list them for review.
  *Fix:* David checks the two titles and two bodies with a native speaker; if more server texts come,
  teach `strings:report` to read them. *(Task 4.6, Dec 16, 2026)* — fixed in `010a549`.
- [ ] **iOS push: APNs key** — no Apple Developer account yet, so iOS gets no push token.
  *Fix:* once the account exists, `eas credentials -p ios` → Push Notifications → add an APNs key,
  then an iOS development build; no code changes (D79). *(Task 4.6, Dec 16, 2026)*
- [ ] **A push lost when Expo is down is not retried** (`supabase/functions/_shared/push.ts`) — chosen
  for v1 (D79). *Fix if it matters later:* an outbox table drained by a scheduled function.
  *(Task 4.6, Dec 16, 2026)*
- [x] **Two files over ~300 lines** (`supabase/functions/sync/run.ts` 342, already over before Task 4.6;
  `supabase/functions/challenges/push.test.ts` ~320). *Fix:* move step 4b (recount and notices) into
  `sync/challenge_steps.ts`; split the delivery/receipt steps into `_shared/push.test.ts`.
  *(Task 4.6 review, Dec 16, 2026)* — fixed in `fa52f3a`.

## Done

- [x] **One bad challenge summary makes the phone drop the whole sync reply** — fixed in `96d938c` *(Tasks 4.4–4.5 review, Dec 16, 2026)*
- [x] **A challenge error fails the whole sync** — fixed in `34f620e` *(Tasks 4.4–4.5 review, Dec 16, 2026)*
- [x] **Reject empty Practice results on the server (R10/D71, R30/D10)** — fixed in `245a50b`
  (`src/domain/serverChecks.ts`, `supabase/functions/sync/schema.ts`). *(Step 3 review blocker, Dec 15, 2026)*
- [x] **Home course switcher chip contrast (4.5:1 / 3:1 large bold) & 200% text wrapping** — fixed
  in `1022776` (`src/features/home/HomeScreen.tsx`). *(Step 3 review blocker, Dec 15, 2026)*
- [x] **Normalize uppercase UUIDs in `friends` and `auth` (R34, R36, D75)** — fixed in `3d3aca2`
  (`src/domain/friends.ts`, `supabase/functions/friends/{schema,store}.ts`,
  `supabase/functions/_shared/auth.ts`). *(Tasks 4.2–4.3 review blocker, Dec 15, 2026)*
- [x] **Forget the remembered invite when sign-up is left with Back** (`src/app/sign-up.tsx`,
  `src/features/friends/friendsFlow.ts`) — The code from S22 is cleared on Cancel and after sign-up,
  but leaving sign-up with the back gesture keeps it in memory, so a later sign-up in the same app
  session returns to that invite. *Fix:* take it in an unmount cleanup of the sign-up route, or
  give it a 30-minute life. *(Task 4.4, Dec 15, 2026)* — fixed in `4fe9ee1`.
- [ ] **Check the website's link files once the domain is live** (`website/.well-known/`) — GitHub
  Pages serves `apple-app-site-association` without a JSON content type and `/i/<code>` with HTTP
  status 404 (from `404.html`). Both usually work (Apple fetches through its CDN; browsers show the
  page), but check with Apple's and Google's validators after O10. *Fix if needed:* host the
  site on Cloudflare Pages or Netlify, which allow headers and rewrites. *(Task 4.4, Dec 15, 2026)*
- [ ] **The payment sheet could wait forever** (`src/features/support/payments.ts`, `buy`) — the
  button stays busy until the store sends a purchase or an error. expo-iap sends one for every
  outcome we know of, but if a store ever sends neither, the screen waits until it is closed.
  *Fix:* after a few minutes without an answer, stop waiting and show "try again"; a late purchase
  is still checked by the listener. Check on real phones first. *(Support Step 4, Dec 24, 2026)*
- [ ] **A cancelled plan in this store shows "Change" instead of "Resume"** (`src/domain/supportOffers.ts`,
  `monthlyAction`) — buying the same amount again after cancelling isn't offered as "resume".
  Google and Apple both let people resume in their own subscription page. *Fix:* a "resume" label
  that opens Manage, once tested with license and sandbox testers. *(Support Step 4, Dec 24, 2026)*
- [ ] **Screenshots of the support screens** (night, day, small phone, 200% text) — not made: the
  screens open only on a phone with a store, not on web. *Fix:* take them on David's phone with the
  fake store. *(Support Steps 2–4, Dec 24, 2026)*
- [ ] **The D4 streak timing test fails on a busy PC** (`src/domain/streak.test.ts`, "D4: replaying
  2,000 days takes under 5 ms") — in `npm run verify` it measured 10.6 ms three times in a row while
  other apps used the CPU; alone it passes, and the next full run passed. *Fix:* run it in its own
  Jest project with one worker, or measure CPU time instead of wall time; keep the 5 ms limit.
  *(Support phone-test fixes, Dec 24, 2026)*
- [ ] **The Support card stays hidden after starting offline** (`src/features/support/SupportPaymentsBoot.tsx`)
  — prices are asked for once at start; if the phone was offline, Me shows no Support card until
  the app starts again (the support screen itself has "Try again"). *Fix:* ask again when the app
  returns to the foreground (AppState) while the prices are `offline`, at most once a minute.
  *(Support first release, Dec 31, 2026)*
- [x] **Question for David: does the server also need an "offline authorization" limit?** — No: D109 (David, Jan 2, 2027); late results are not rejected.
  (`supabase/functions/sync/run.ts`, D108) — today a paid Heroes lesson or Practice answer counts
  only if the phone's finish time falls inside a verified paid period (a refund ends the period).
  A phone whose access ended could still send an old, backdated finish time inside an earlier paid
  period; D10/D52 already mark late results progress-only, but nothing ties a result to "within
  seven days of a server check". *Fix if wanted:* reject paid results received more than 7 days
  after the period that covers them ended. *(H6 review, Jan 1, 2027)*
- [ ] **Bible Heroes minutes from a locked Practice still count** (`supabase/functions/sync/run.ts`)
  — outside a paid period the server ignores answers on paid exercises (they don't move in the
  queue), but the session's minutes still count toward the goal. The phone hides those exercises
  while locked, so only a modified phone could send them. *Fix if needed:* count only the minutes
  of allowed answers. *(H6 review, Jan 1, 2027)*
- [ ] **Migration dates before merging `feature/people` into main** (`supabase/migrations/`) — a
  migration dated earlier than one already applied on the dev server is skipped or refused by
  `db push`. *Check:* before the merge, compare this branch's migrations
  (`20270101120000_heroes_billing.sql`, `20270102120000_heroes_rate_limits.sql`) with the dev
  server's list (`npx supabase migration list --linked`); every one must be later than the newest
  already there, or rename it to a later timestamp (never rename one already applied).
  *(Bible Heroes H5–H9, Jan 2, 2027)*

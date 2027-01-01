# Builds, updates, the server and sharing with testers

You run these commands yourself, in PowerShell, from the project folder. They log in to your Expo
account, build in Expo's cloud and publish updates; the agent never does that for you.
`npx eas-cli@latest` always uses the newest EAS command-line tool, so nothing needs installing.

The sections follow the order in which they were built (Task 1.9, then Steps 2–4). In short, today:

- **Day to day:** the development build on your Android phone, with `npx expo start --dev-client`
  (cloud `bible-steps-dev`) or `npm run start:local` (the local Supabase in Docker, D81).
- **Testers:** a `preview` APK (`eas build -p android --profile preview`) and fixes as EAS updates
  to the `preview` channel.
- **Native change** (a package with native code, a config plugin, a native `app.json` setting):
  bump `version` in `app.json` in the same commit, then new builds (D90).
- **Lessons (D108)** — Before `npm run packs:upload -- --target dev`, follow the
  [private bucket and old public pack checklist](plans/bible-heroes-subscription.md).
  Only regular level 1 and Heroes introductions ship in the app. Publish the catalog before a build.
- **Push (Android):** FCM credentials in EAS, see "Push notifications" below. iPhone builds, Apple
  sign-in and iPhone push wait for the Apple Developer account.
- **Production** (`bible-steps-prod`, store builds): Step 5.

## One-time setup

1. **Log in** (a free account at expo.dev):

   ```powershell
   npx eas-cli@latest login
   ```

2. **Link the project** to your account. This adds `extra.eas.projectId` and `owner` to `app.json`:

   ```powershell
   npx eas-cli@latest init
   ```

3. **Turn on updates.** This adds `updates.url` to `app.json` (`runtimeVersion` is already set):

   ```powershell
   npx eas-cli@latest update:configure
   ```

   Commit the `app.json` changes from steps 2 and 3: `git commit -am "chore(1.9): link EAS project"`.

4. **Set the tester values** in the EAS `preview` environment. Builds *and* updates read them, so a
   later update can't accidentally switch the content channel:

   ```powershell
   npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_CONTENT_CHANNEL --value preview --visibility plaintext
   ```

   Make a Google Form for feedback (see "The feedback form" below), copy its link, then:

   ```powershell
   npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_FEEDBACK_URL --value "https://forms.gle/…" --visibility plaintext
   ```

   Use the form's real link, starting with `https://`, without quotes or angle brackets inside
   the value. A bad link doesn't stop the app (D44); "Send feedback" is then simply hidden.

5. **Check the values** before a build: `npx eas-cli@latest env:list --environment preview`.

## Trying the build's settings on your PC

To run the release version of the code with exactly the values a preview build gets:

```powershell
npx eas-cli@latest env:exec preview "npx expo start --no-dev --minify"
```

Open it in the development build (in Step 1 this was Expo Go). A problem in the JavaScript shows up
there as an error screen with a message, instead of the installed app just closing.

## Publish the catalog first (from Step 2)

The server only counts lessons it knows. Before a build or an update that adds or changes lessons,
publish the catalog to the database that build uses (`bible-steps-dev` for development and preview
builds; `bible-steps-prod` for store builds, from Step 5):

```powershell
npm run catalog:publish -- --target dev
```

If you forget, phones send results for lessons the server doesn't know, and the server rejects them as
`unknown_lesson` (D46). Publishing again when nothing changed is harmless: it changes nothing.
`npm run packs:upload -- --target dev` checks the private bucket, publishes the catalog,
then uploads separate public and private packs and their manifests. Older objects remain.

## Android: build and share

```powershell
npm run verify
npm run catalog:publish -- --target dev   # only if lessons were added or changed
npx eas-cli@latest build -p android --profile preview
```

The build runs in Expo's cloud (10–20 minutes; the free plan may queue). At the end you get a link
and a QR code. Friends open the link on their Android phone, download the APK and install it.
Android asks to allow installing from the browser the first time: that's expected for a test app.

## iPhone

- **With the Apple Developer membership ($99 a year):** register each friend's iPhone, then build:

  ```powershell
  npx eas-cli@latest device:create
  npx eas-cli@latest build -p ios --profile preview
  ```

  `device:create` gives you a link; each friend opens it on their iPhone to register it. Only
  registered iPhones can install that build; when someone new joins, register them and build
  again. (TestFlight is the other way; it needs the App Store Connect setup from Step 5.)
- **Without the membership:** let iPhone users try the app on your phone, in person.

## Publishing a fix without a new build

For changes to code, texts or lessons (not new native packages or `app.json` changes):

```powershell
npm run verify
npm run catalog:publish -- --target dev   # only if lessons were added or changed
npx eas-cli@latest update --channel preview --environment preview --message "Fix: …"
```

Testers' phones download the update in the background the next time they open the app, and use it
the time after that. So: open the app, close it fully, open it again.

Always pass `--environment preview`. Without it, the update would be made with your local
settings; if `EXPO_PUBLIC_CONTENT_CHANNEL` were unset there, it would mean `production`, which hides
every draft lesson.

The runtime version is the app version, `version` in `app.json` (D90). An update only reaches
builds with the same version. Every native change (a package with native code, a config plugin, a
native setting in `app.json` or `app.config.ts`) bumps the version in the same commit; then make a
new build and share the new link, because older builds stop receiving updates. The update's
runtime version, shown by `eas update`, must match the build's on expo.dev.

## The feedback form

A Google Form with a few questions is enough, for example:

1. Which phone do you use? (iPhone / Android)
2. What did you like?
3. What was confusing or didn't work? (which screen, what you did)
4. Anything else?

Don't ask for names or email addresses, and turn off "Collect email addresses" in the form's
settings: faith is sensitive, so tester feedback stays anonymous and collects only what helps fix
the app.

## Development builds (from Step 2)

From Step 2 the app needs native sign-in, which Expo Go can't run (D35). A **development build** is
your own version of Expo Go with this app's native code inside. You install it once per phone and
build again only when native code changes (a new native package, or an `app.json` change); every
code change still reloads at once from your PC.

### Android

```powershell
npx eas-cli@latest build -p android --profile development
```

Open the link it gives you on the Android phone and install the app ("Bible Steps", with a
development menu).

### iPhone (needs the Apple Developer membership)

1. Register your iPhone (once):

   ```powershell
   npx eas-cli@latest device:create
   ```

   Open the link on the iPhone and install the profile it offers (Settings → Profile Downloaded →
   Install).
2. Build:

   ```powershell
   npx eas-cli@latest build -p ios --profile development
   ```

   EAS asks to log in to your Apple account and creates the certificates; let it.
3. Install from the link. Then turn on **Developer Mode**: Settings → Privacy & Security →
   Developer Mode → on, and restart the phone when asked.

### Running the app

```powershell
npx expo start --dev-client
```

Open the Bible Steps development build on the phone (same Wi-Fi as the PC). It lists the server
running on your PC; tap it, or scan the QR code with the phone's camera. Edits reload as before.

### The Android SHA-1 fingerprint (for Google sign-in)

Google only lets an Android app sign in if it knows the fingerprint of the key that signed it.
After the first Android build:

```powershell
npx eas-cli@latest credentials -p android
```

Choose the `development` profile → "Keystore: Manage everything needed to build your project" (or
just read the summary at the top) and copy the **SHA1 Fingerprint**. The same key signs the
`preview` builds.

Then in Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client
ID → **Android**: package name `am.david.biblesteps`, and paste the SHA-1. (Store builds signed by
Google Play get another fingerprint; that is added in Step 5.)

## The Supabase database (from Task 2.2)

### On your PC (Docker)

Docker Desktop must be running.

```powershell
npx supabase start     # starts the local Supabase (first time: downloads images, a few minutes)
npm run db:reset       # rebuilds the local database from supabase/migrations
npm run db:test        # pgTAP tests: who can read and write what
npm run db:types       # regenerates src/api/database.types.ts after a migration
npx supabase stop      # stops it when you are done (data is kept)
```

Local Studio (a web view of the tables): http://127.0.0.1:54323. The keys `npx supabase start`
prints are the same demo keys on every PC; they are not your cloud keys.

### Linking the cloud project `bible-steps-dev` (you run these)

The agent never runs these. You need the project's **reference ID** (Supabase dashboard →
Project Settings → General) and the database password you chose when you created the project.

```powershell
npx supabase login                                  # opens the browser once
npx supabase link --project-ref <your-project-ref>  # asks for the database password
npx supabase db push --remote --dry-run             # lists the migrations it would apply
npx supabase db push --remote                       # applies them to bible-steps-dev
```

`link` only remembers the project on this PC (in `supabase/.temp`, which Git ignores). Always add
`--remote`: with the Supabase CLI 3.x, `db push` without it targets the local database. `db push --remote`
changes the cloud database: run it when a task says so, after `npm run db:test` passes locally.

### The lesson catalog (from Task 2.4)

```powershell
npm run catalog:publish -- --target local   # the local database (no secret needed)
npm run catalog:publish -- --target dev     # bible-steps-dev: asks you to type "yes"
```

It checks the lessons first, prints every lesson it would add or change, and never deletes a
lesson from the server. `prod` (from Step 5) publishes approved lessons only.

For `dev`, the script needs two lines in `.env.server.local` (in the project folder, never in Git).
Type them in yourself; never paste the secret key into a chat:

```text
SUPABASE_DEV_URL=https://<your-project-ref>.supabase.co
SUPABASE_DEV_SECRET_KEY=<the secret key>
```

Both are in the Supabase dashboard of `bible-steps-dev`: the URL under Project Settings → Data API,
the secret key under Project Settings → API Keys → Secret keys (it starts with `sb_secret_`, not
`sb_publishable_`). The database must have the tables first: `npx supabase db push --remote` (see "Linking the
cloud project" above).

### The sync function (from Task 2.5)

Tests on your PC (Docker and `npx supabase start` running):

```powershell
npm run functions:test   # type check, every sync path, two syncs at once, and one call over HTTP
```

Deploying to `bible-steps-dev` (you run this; the project must be linked and the tables pushed
with `npx supabase db push --remote`, and the catalog published):

```powershell
npx supabase functions deploy sync
```

`supabase/config.jsonc` turns off the gateway's own token check for `sync`
(`"verify_jwt": false`): the function verifies the token itself, in a way that also works with the
new signing keys. Supabase gives the function its URL, keys and database address; there is nothing
to set.

**Checking it with a real session** (before the app can sign in, Task 2.6). In the dashboard of
`bible-steps-dev`: Authentication → Users → Add user → Create new user, with an email and a password
and "Auto Confirm User" ticked. Then in PowerShell, with your project URL and **publishable** key
(it is public; never use the secret key here):

```powershell
$url = "https://<your-project-ref>.supabase.co"
$key = "<publishable key>"
$login = @{ email = "<the email>"; password = "<the password>" } | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri "$url/auth/v1/token?grant_type=password" `
  -Headers @{ apikey = $key } -ContentType "application/json" -Body $login
$headers = @{ Authorization = "Bearer $($session.access_token)"; apikey = $key }

# 1. The state (an empty sync): today, goal 10, streak 0.
$empty = @{ timeZone = "Asia/Yerevan"; appVersion = "dev"; results = @() } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$url/functions/v1/sync" -Headers $headers `
  -ContentType "application/json" -Body $empty | ConvertTo-Json -Depth 6

# 2. One lesson finished just now: accepted, 4 minutes, sb-1-02 unlocked.
$end = (Get-Date).ToUniversalTime()
$lesson = @{
  clientResultId = (New-Guid).Guid; kind = "lesson"; courseId = "simple-bible"; lessonId = "sb-1-01"
  lang = "en"; startedAt = $end.AddMinutes(-4).ToString("o"); finishedAt = $end.ToString("o")
  timeZone = "Asia/Yerevan"; localDate = $end.ToString("yyyy-MM-dd"); estMinutes = 4
  exerciseCount = 6; mistakes = 0; wrongExerciseIds = @(); isRepeat = $false
}
$one = @{ timeZone = "Asia/Yerevan"; appVersion = "dev"; results = @($lesson) } | ConvertTo-Json -Depth 4
Invoke-RestMethod -Method Post -Uri "$url/functions/v1/sync" -Headers $headers `
  -ContentType "application/json" -Body $one | ConvertTo-Json -Depth 6
```

The second answer should show the verdict `accepted` with 4 minutes, `todayMinutes` 4, and the
course with `currentLessonId` `sb-1-02`. Delete the test user in the dashboard afterwards (its rows
go with it). Never paste the token or keys into a chat.

## Sign-in with Apple and Google (from Task 2.6)

Everything below is done once, by you, for `bible-steps-dev`. None of these values is secret except
where it says so; the app only ever gets public ones.

### 1. Google Cloud: three OAuth client IDs

Google Cloud Console → APIs & Services → Credentials (the same project as the Android client):

1. **Web application** client (Create credentials → OAuth client ID → Web application). No
   redirect URIs are needed for the app. Copy its **client ID** and its **client secret**.
2. **iOS** client: bundle ID `am.david.biblesteps`. Copy its client ID.
3. **Android** client: already made with the SHA-1 (above).

### 2. Supabase dashboard (`bible-steps-dev`)

Authentication → Sign In / Providers:

- **Google**: enable. *Client IDs*: the Web client ID **first**, then the iOS and Android client
  IDs, separated by commas. *Client secret*: the Web client's secret (this one is secret: paste it
  only in the dashboard). Turn **Skip nonce check** on (D56: the free Google library can't send a
  nonce).
- **Apple**: enable. *Client IDs*: `am.david.biblesteps`. Nothing else is needed for sign-in from
  the app (no secret key); leave "Skip nonce check" off.

Apple also needs the capability on the App ID: developer.apple.com → Identifiers →
`am.david.biblesteps` → tick **Sign In with Apple** → Save. EAS turns it on in the build because
`app.json` has `ios.usesAppleSignIn`.

### 3. The app's settings

On your PC, in `.env.local` (copy the new lines from `.env.example`):

| Variable | Where to find it |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Dashboard → Project Settings → API: Project URL |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Dashboard → Project Settings → API Keys: the **publishable** key (never the secret one) |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google Cloud: the Web client ID |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google Cloud: the iOS client ID |
| `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL` | any https page for now (real ones in Step 5) |

For the builds, add the same six to the EAS `development` environment, for example:

```powershell
npx eas-cli@latest env:create --environment development --name EXPO_PUBLIC_SUPABASE_URL --value "https://<ref>.supabase.co" --visibility plaintext
```

(one command per variable; `plaintext` is right for all six: they are public values). Add them to
`preview` as well when testers should sign in.

Two new native packages came in this task, so **make new development builds** (Android and iPhone)
before trying sign-in. The iOS client ID also goes into the build itself (`app.config.ts` turns it
into Google's URL scheme), so set it in EAS before building.

### 4. The two new functions

```powershell
npx supabase functions deploy update-profile
npx supabase functions deploy delete-account
```

`supabase/config.jsonc` turns off the gateway's own token check for them, as for `sync`.

### 5. Checks

1. Fresh install → lesson 1 → Continue on Complete → S11. The buttons stay grey until the three
   boxes are ticked. Sign in with Google (Android) or Apple (iPhone).
2. Dashboard → Table Editor → `profiles`: your row has `consent_learning_data_at`,
   `terms_version` `2026-12-09`, `terms_accepted_at` and `age_confirmed_at`.
   `lesson_results` has lesson 1 with status `accepted`.
3. Second phone → "I already have an account" → sign in with the same account → Home, with your
   goal, language, course, finished lessons and official streak.
4. Me → All settings → Account → Sign out: the phone goes back to the first screen.

## The phone's sync engine (from Task 2.7)

No new build was needed in Task 2.7: the development build worked after a reload. Nothing
changes on the server.

1. Signed in, finish a lesson online: Complete says "Saving…", then "Saved". Me → All settings →
   Sync status says
   "Everything is saved" with the time.
2. Airplane mode on → finish a lesson: Complete says "Will save when you're online"; Home already
   counts its minutes (a preview); Sync status says "1 lesson waiting to be saved".
3. Airplane mode off: it saves as soon as the network is back (D62), or pull down on Home (or
   Settings → Sync now, or switch away from the app and back). Settings says "Everything is
   saved", and in the dashboard `lesson_results` has the lesson with status `accepted`.
4. Open the app on the second phone with the same account: after it syncs (or a pull down on Home)
   both phones show the same streak and the same finished lessons.
5. Change the phone's clock a day ahead and open the app: the official numbers don't move; the next
   sync corrects whatever the preview showed.

## Delete account (from Task 2.8)

Deploy the new version first (Task 2.8 changed it: a user who is already gone counts as deleted):
`npx supabase functions deploy delete-account`. Then reload the app.

1. Signed in, with a lesson or two done: Me → All settings → Account → Delete account. The first sheet lists what
   is deleted; Cancel deletes nothing.
2. Delete account → Continue → Delete forever: the app goes back to the first screen (S01).
3. Dashboard → Authentication → Users: the user is gone. Table Editor: no row with that user's ID in
   `profiles`, `lesson_results`, `course_enrollment`, `daily_activity`, `streaks`,
   `time_zone_changes`.
4. Sign up again with the same Google (or Apple) account: the boxes ask again, and Home starts from
   zero: no finished lessons, streak 0.
5. Airplane mode → Delete account → Delete forever: "We could not reach the server. Try again when
   you are online." The phone stays signed in with everything.

Not yet: revoking the Apple token on deletion (O13). Use Apple sign-in only on your own test
accounts until it is built.

## Push notifications (from Task 4.6)

Challenge notices go through Expo's push service; on Android, Expo hands them to Google's Firebase
Cloud Messaging (FCM V1, D79). Once, for Android:

1. Create a Firebase project and register the Android app `am.david.biblesteps`.
2. Download `google-services.json` and upload it as the EAS file variable `GOOGLE_SERVICES_JSON`
   (visibility `secret`) for the `development`, `preview` and (Step 5) `production` environments.
   `app.config.ts` reads it; the file never goes into Git.
3. Firebase → Project Settings → Service accounts → Generate new private key, then
   `npx eas-cli@latest credentials -p android` → the profile → Push Notifications → FCM V1 service
   account key.

iPhone, once there is an Apple Developer account: add an APNs key with
`npx eas-cli@latest credentials -p ios`; no code changes. Full checks:
`docs/checklists/step-4-acceptance.md`.

## Local Supabase over Wi-Fi (from Task 4.8)

`npm run start:local` starts Metro with the local stack's address, so the same development build
works against Docker on your PC (test accounts A, B and C, D81) and against `bible-steps-dev`
(`npx expo start --dev-client`), without a rebuild. Steps: `docs/checklists/step-4-acceptance.md`.

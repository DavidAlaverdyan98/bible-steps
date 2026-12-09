# Sharing the app with testers (Task 1.9)

You run these commands yourself, in PowerShell, from the project folder. They log in to your Expo
account, build in Expo's cloud and publish updates; the agent never does that for you.
`npx eas-cli@latest` always uses the newest EAS command-line tool, so nothing needs installing.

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

Open it in Expo Go. A problem in the JavaScript shows up there as an error screen with a message,
instead of the installed app just closing.

## Android: build and share

```powershell
npm run verify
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
npx eas-cli@latest update --channel preview --environment preview --message "Fix: …"
```

Testers' phones download the update in the background the next time they open the app, and use it
the time after that. So: open the app, close it fully, open it again.

Always pass `--environment preview`. Without it, the update would be made with your local
settings; if `EXPO_PUBLIC_CONTENT_CHANNEL` were unset there, it would mean `production`, which hides
every draft lesson.

When you change `version` in `app.json`, older builds stop receiving updates (the runtime version
follows the app version): make a new build and share the new link.

## The feedback form

A Google Form with a few questions is enough, for example:

1. Which phone do you use? (iPhone / Android)
2. What did you like?
3. What was confusing or didn't work? (which screen, what you did)
4. Anything else?

Don't ask for names or email addresses, and turn off "Collect email addresses" in the form's
settings: faith is sensitive, so tester feedback stays anonymous and collects only what helps fix
the app.

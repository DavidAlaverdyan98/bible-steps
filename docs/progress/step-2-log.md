# Step 2 log

NEXT: Task 2.1 (waiting for David's first development builds)

## Tasks

- [ ] 2.1 Development builds
- [ ] 2.2 Supabase: local setup, tables, security and tests ★
- [ ] 2.3 Server rules in the domain ★
- [ ] 2.4 Lesson catalog on the server
- [ ] 2.5 The sync function ★★
- [ ] 2.6 Sign in with Apple and Google, consent, profile ★
- [ ] 2.7 The phone's sync engine ★★
- [ ] 2.8 Delete account in the app ★
- [ ] 2.9 Two-phone acceptance test ★

Step 1 left open when Step 2 started (Dec 9, 2026): 1.9 (new preview build after the crash fix, a
friend installs it, a test update) and 1.10 (David's check of the Armenian lessons). The Step 1
review is in `docs/checklists/step-1-review.md`; David will say which "Should fix" items to do.

## 2.1 Development builds

Plan: `expo-dev-client` → `eas.json` `development` and `production` profiles → AGENTS.md command →
David's commands in `docs/sharing.md`. Not ★, built without waiting.

Choices:

- `development`: development client, internal distribution, EAS `development` environment,
  content channel `development`. No update channel: a development build loads code from the PC.
- `production` skeleton: `autoIncrement` (build numbers go up by themselves, with
  `appVersionSource: remote`), update channel `production`, content channel `production`.
- `npx expo install --fix` lined up five packages with the SDK's latest patch versions
  (`react-native-screens` 4.31, `expo` 58.1.2, `expo-router`, `expo-status-bar`, `@expo/ui`) before
  the first development build, so native code doesn't change right after it. `expo-status-bar` now
  adds its own config plugin to `app.json`. `expo-doctor`: 20/20.
- AGENTS.md: the run command is now `npx expo start --dev-client`. START-HERE.md line 57 still says
  Expo Go (a general guide; not changed).
- Adding a native package means the next preview build needs a rebuild anyway (the 1.9 fix needs
  one too).

Waiting for David: the Android and iPhone development builds, the app running with
`npx expo start --dev-client` and reloading, and the SHA-1 added to the Google Android OAuth client.

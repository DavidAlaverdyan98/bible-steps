# Step 1 log

NEXT: Task 1.2

## Tasks

- [x] 1.1 Create the project
- [ ] 1.2 Design system, font and two languages
- [ ] 1.3 Lesson format, validator, loader and reader link ★
- [ ] 1.4 Business rules ★
- [ ] 1.5 Saving progress on the phone ★
- [ ] 1.6 Lesson player
- [ ] 1.7 Onboarding, Home and Me
- [ ] 1.8 Polish and device pass
- [ ] 1.9 Share the MVP with friends
- [ ] 1.10 Armenian lesson drafts

## 1.1 Create the project

Plan: scaffold with `create-expo-app` (SDK 58) in `_scaffold`, run its reset script to delete the
examples, move the files here, configure, add tooling, `env.ts`, `log.ts`, placeholder Home, CI,
move the reviewer, commit.

Choices:

- Template files not copied: its `AGENTS.md` (the kit's wins), `README.md` and `LICENSE` (Expo's
  template text, not about this app), and its own `.git`.
- Kept the template's `.claude/settings.json` (turns on the Expo plugin for Claude Code) and
  `.vscode/` settings.
- `tsconfig.json` lists `"types": ["jest"]`: TypeScript 6 no longer loads `@types/*` packages by
  itself. Task 1.3 adds `@types/node` here when the scripts need Node's `fs`.
- `env.ts` treats an empty value (`EXPO_PUBLIC_CONTENT_CHANNEL=`) like an unset one, so it means
  `production` (D27: forgetting can only hide drafts). `EXPO_PUBLIC_FEEDBACK_URL` must be `https://`.
- Added a small `src/lib/result.ts` (`Result`, `ok`, `err`) for the `Result` rule in AGENTS.md.
- The placeholder Home lives in `src/features/home/` so its test is not inside `src/app/`
  (Expo Router would treat a test file there as a route).
- The app is not yet in a git remote; CI runs once David pushes to GitHub.

Questions for David: none.

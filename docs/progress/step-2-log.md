# Step 2 log

NEXT: Task 2.3 (2.1 still waits for David's development builds and the Android SHA-1)

## Tasks

- [ ] 2.1 Development builds
- [x] 2.2 Supabase: local setup, tables, security and tests ★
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

## 2.2 Supabase: local setup, tables, security and tests ★

The first chat for 2.2 was lost before anything was saved; 2.2 was redone from scratch on Dec 9,
2026. Plan approved by David, including the `supabase` CLI as a devDependency (not listed in
architecture).

Choices:

- Supabase CLI 3.5 writes `supabase/config.jsonc` (not `config.toml`); CLI defaults kept. It offers
  an experimental lighter local stack; not used (ask David first, it rewrites the config).
- One migration, `20261209120000_step2_schema.sql`. Columns as in architecture, plus:
  `time_zone_changes.id` (identity; no natural key); no foreign key from `lesson_results.lesson_id`
  or `course_enrollment.current_lesson_id` to the catalog (rejected results may name unknown
  lessons; the catalog is republished); no `lang` on `lesson_results`; a lesson result must name its
  lesson (Practice may not); `streaks.longest >= current`.
- `profiles.time_zone` and `ui_language` stay null until the first sync or `update-profile`.
- Indexes: results by (user, date), (user, lesson), (user, finished_at) for the D10 rate check;
  time zone changes by (user, changed_at); catalog by (course, level, position).
- Privileges: anon has none; authenticated has SELECT only; `service_role` (Edge Functions,
  `catalog:publish`) gets read and write explicitly. Default privileges in `public` give clients
  nothing on future tables, so each new table grants SELECT to authenticated itself.
- pgTAP: 5 files, 109 tests, checked across the whole schema, so a later table without RLS or with a
  client grant fails test 01 (update its table count when a step adds tables). Every check was
  seen to fail after weakening the local database by hand.
- `db:types` runs Prettier on the generated file so diffs stay readable.
- Reviewer: no blockers; both "should fix" items done (service_role grants with tests, the
  finished_at index); sequence and default-privilege revokes added from its suggestions.

For David: link `bible-steps-dev` when ready (docs/sharing.md, "The Supabase database"). Pushing
the migration to the cloud isn't needed until a later task uses it there.

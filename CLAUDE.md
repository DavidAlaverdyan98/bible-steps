# CLAUDE.md

@AGENTS.md

## Claude Code habits for this project

- Plan first for any task that touches more than two files, and wait for David's OK.
- One task per session. After a task is committed, David clears the context before the next one.
- Before you report, run `npm run verify` and show only its summary lines.
- For tasks marked ★ in a step file, ask the `reviewer` subagent to review your change against the
  task's "Done when" list before you report, and fix every blocker it finds.
- Expo questions: use the docs for the SDK version in `package.json` (docs.expo.dev).
- Never open, print or edit `.env.local`, `.env.server.local` or any other secret file. When a secret
  is needed, tell David which variable to set and where.

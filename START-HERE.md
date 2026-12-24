# Start here: build Bible Steps with an AI agent

This folder holds the app and its plan. The AI agent (Claude Code or Cursor) builds it step by step,
one task at a time. Steps 1–4 are built (Dec 2026): the app runs on Android in development and
preview builds, against the cloud project `bible-steps-dev`. Steps 5 and 6 (beta, release, launch)
are next. Your old project, `my-bible-app`, is untouched and nothing here depends on it.

`Bible Steps — Documentation.pdf`, one folder up, is the original specification from before the
build; where it differs from `docs/`, `docs/` wins. `docs/README.md` says which doc covers what.

## What's in this folder

| Path | Who reads it | What it is |
|---|---|---|
| `START-HERE.md` | you | this guide |
| `AGENTS.md` | the agent | rules every AI agent follows (Cursor reads it directly) |
| `CLAUDE.md` | Claude Code | loads AGENTS.md, plus a few Claude Code habits |
| `.claude/agents/reviewer.md` | Claude Code | a reviewer that checks finished work with fresh eyes |
| `docs/` | both | the specification: rules, decisions, screens, design, content, architecture, privacy, sharing; `docs/README.md` is the map; `docs/sketches/` has pictures of the main screens |
| `docs/progress/` | both | logs of each step, the backlog of bugs and improvements, your own list (`my-list.md`) |
| `steps/` | both | the build plan: six steps, each split into tasks you give the agent one at a time |
| `content/` | you | lessons in `content/courses/` (Simple Bible, Deeper Bible, the test course), and the Armenian glossary; the plan of all lessons is `docs/curriculum.md` |
| `src/`, `supabase/`, `scripts/` | the agent | the app, the server (database and Edge Functions) and the npm scripts |

## The six steps

| Step | File | What you get | Status |
|---|---|---|---|
| 1 | `steps/01-mvp.md` | Simple MVP on your phone: onboarding, 5 lessons, 2 exercise types, daily goal, streak. No server. | built |
| 2 | `steps/02-accounts-and-server.md` | Sign in with Apple or Google; the server keeps the official progress and stops cheating; account deletion | built (Apple sign-in waits for the Apple account) |
| 3 | `steps/03-core-learning.md` | All five exercise types, more courses, Practice, reminders, lessons downloaded as packs, the animated hero and sounds | built |
| 4 | `steps/04-friends-and-challenges.md` | Usernames, friends, invite links, block and report, weekly group challenges, push notifications | built (iPhone push waits for the Apple account) |
| 5 | `steps/05-beta-and-release.md` | Production server, analytics, crash reports, website and legal pages, store listings, the Android closed test, then iPhone | next |
| 6 | `steps/06-launch-and-after.md` | Launch, hotfixes, daily and weekly routine, the next features | — |

Steps 1–4 were written as a plan before the code. Where they differ from what was built,
`docs/decisions.md` wins.

**Current estimate:** launch in March–April 2027. Android goes first; the iPhone follows once you
have the Apple Developer account. Lesson writing, the reviewers and Google Play's 14-day closed test
set the pace now, not the code.

**Plan vs actual:** the roadmap planned Steps 1–4 for Jan 2027 – Jan 2028 and launch on Feb 21, 2028;
with the agent writing the code, Steps 1–4 were built Dec 8–20, 2026.

## One-time setup (Windows)

1. Install Node.js LTS (nodejs.org) and Git for Windows (git-scm.com).
2. Install Claude Code (official guide at docs.claude.com) and/or Cursor (cursor.com).
3. Create a free Expo account at expo.dev, and install EAS CLI (`npm install -g eas-cli`).
4. Install the app's development build on your phone (`docs/sharing.md`, "Development builds").
   Expo Go was enough for Step 1 only; since Step 2 the app needs its own build.
5. Docker Desktop, for the local Supabase (`npx supabase start`, `npm run start:local`).

Each later step lists the accounts it needs under "Before you start".

## How to run a task

1. Open a terminal in this folder and start Claude Code with `claude` (or open the folder in Cursor and
   start a new Agent chat).
2. Paste, changing the task number:

   ```text
   Do Task 1.1 from steps/01-mvp.md. Read AGENTS.md first. Plan, then wait for my OK.
   ```

3. Read the plan, answer its questions, then say "OK, go".
4. When it reports, do the phone checks it lists: `npx expo start --dev-client` (or
   `npm run start:local` against the local Supabase), then open the app's development build and
   scan the QR code.
5. If everything works, say "Commit with your message". Then clear the context (`/clear` in Claude
   Code, a new chat in Cursor) before the next task.

One task per chat gives the best results. If you prefer to stay in one chat, use the next section.

## One chat for a whole step

You can also do all the tasks of one step in a single chat (Cursor or Claude Code). The agent keeps
a log file and commits after every task, so nothing depends on the chat's memory. Paste this,
changing the step number and file:

```text
Let's build Step 1 (steps/01-mvp.md) in this chat, one task at a time, from Task 1.1 to 1.10.
Read AGENTS.md and steps/01-mvp.md first.

For each task:
1. Re-read the task in steps/01-mvp.md and the docs it names; don't work from memory. For a
   screen, also open its picture in docs/sketches/.
2. Write a short plan. For tasks marked ★, wait for my OK; for the others, go ahead.
3. Build it (tests first for src/domain), run npm run verify, and fix until it passes.
4. Update docs/progress/step-1-log.md: tick the task, set "NEXT: Task 1.x", and note your
   choices and questions for me.
5. Report what changed and what I should check on my phone, then commit "feat(1.x): …".
6. Stop and wait. I'll test and reply "next", or tell you what to fix.

If the chat gets long or you lose track, re-read docs/progress/step-1-log.md and run git log
before you continue. Never push, never open .env files, never weaken or skip tests.
Start with Task 1.1.
```

- In Cursor, use Agent mode and type `@` before a file name to attach it (`@steps/01-mvp.md`).
- If the agent stops in the middle of a task, reply "continue".
- A very long chat gets shortened by the tool, and answers can get worse. When that happens, open a
  new chat and paste: `Continue Step 1. Read AGENTS.md and docs/progress/step-1-log.md, then do the
  NEXT task the same way.`
- Use one chat per step, not one for the whole app: between steps there are gates with real people
  and accounts to set up.
- At the end of the step, review it in a fresh chat (see "Reviews").

## Reviews

Tasks marked ★ touch the streak, the server, security or stored data. For those, the agent asks the
`reviewer` subagent to check its work before reporting (Claude Code). In Cursor, open a new chat and
paste:

```text
Review the last commit against Task 2.5 in steps/02-accounts-and-server.md and AGENTS.md.
List blockers, should-fix items and nits, each with file and line.
```

At the end of every step, ask for one review of the whole step in a fresh chat with your strongest
model.

## Auto run (when you're away)

Claude Code can work through a whole step on its own and commit after each task, so you can undo any
part. Paste this, changing the step and task numbers:

```text
Auto run Step 1 (steps/01-mvp.md), tasks 1.1 to 1.8, in order. Nobody will answer questions, and
your session may stop at any moment, so work in small checkpoints.

- Setup: if this folder is a git repo, create the tag before-auto-run-step-1. If not, do Task 1.1
  first and create the tag right after its commit.
- Keep a log in docs/progress/step-1-log.md: a checklist of the tasks, a line "NEXT: …", and per
  task the plan, the choices you made and your questions for me. Commit the log after each task.
- For each task: write the plan in the log instead of waiting; tests first for src/domain; build;
  npm run verify; for ★ tasks ask the reviewer subagent; fix; commit "feat(1.x): …".
- Where AGENTS.md says stop and ask: write the question in the log, skip only that part, continue.
- Same failure three times: write down what you tried, leave that part, and continue with the next
  task that doesn't depend on it.
- Never push, never touch cloud services, never open .env files, never weaken or skip tests.
- After any pause or context compaction, re-read the log and run git status and git log first.
- At the end: a summary at the top of the log (done, partial, skipped; questions for me; the exact
  phone checks), then set NEXT: done and stop.
```

To undo the whole run: `git reset --hard before-auto-run-step-1`.

## Habits that keep quality up

- Commit after every task that passes `npm run verify` (use `npm run verify:quick` for the commits in between).
- Don't accept code you can't explain. Ask: "Explain this change for someone new to React Native."
- Say what must not change ("don't touch src/domain").
- Keep decisions in `docs/decisions.md`, not in chat history.
- Test on both real phones often, in Armenian, with large text and dark mode.
- Paste errors whole: the red screen text, the terminal output.
- If the agent fails the same thing twice, undo (`git restore .`) and ask for a smaller piece.
- Never paste keys or passwords into a chat. Put them in `.env.local` yourself.

## Your work outside the code

- **Lessons.** The plan of every lesson is `docs/curriculum.md`; the lessons are in
  `content/courses/`. Check every claim against the passage. The agent can draft the Armenian
  versions; you and the reviewers correct them, using the terms in `content/glossary-hy.md` (D89).
  Two reviewers approve each lesson before it reaches a store build. Rules: `docs/content-format.md`.
- **The hero.** Decided: the App lamp (D36). Its drawings and specification are in `docs/hero/`
  (`HERO-SPEC.md`, one SVG per mood, the flame at four streak lengths, `hero-overview.png`); the app
  draws and animates it in code, so no animation files or tools are needed. To change the hero,
  change those drawings and the spec. Rules for the hero: `docs/design.md`, "The hero".
- **People.** Two lesson reviewers, and at least 12 testers with Android phones who keep the app
  installed for 14 days in a row for Google Play's closed test (new personal accounts need it before
  production). iPhone testers join later, through TestFlight.
- **Money.** About $135 in year 1 at minimum: Google Play $25 once, a domain about $11 a year, Apple
  Developer $99 a year (when the iPhone version starts). Supabase Pro at $25 a month for the
  production project, for daily backups.

## Open decisions

The end of `docs/decisions.md` lists the choices only you can make (the app name, the domain, the
legal check, offline-first or online-first (O15) and others). Each has a default or a "decide by"
point; confirm each one before the step that needs it.

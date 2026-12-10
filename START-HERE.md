# Start here: build Bible Steps with an AI agent

This folder is a fresh start. It holds the plan, and the AI agent (Claude Code or Cursor) will create
the app's code here, step by step, beginning with a simple MVP. Your old project, `my-bible-app`, is
untouched and nothing here depends on it, except the five lesson drafts copied into `content/`.

The same specification, laid out for reading: `Bible Steps — Documentation.pdf`, one folder up.

## What's in this folder

| Path | Who reads it | What it is |
|---|---|---|
| `START-HERE.md` | you | this guide |
| `AGENTS.md` | the agent | rules every AI agent follows (Cursor reads it directly) |
| `CLAUDE.md` | Claude Code | loads AGENTS.md, plus a few Claude Code habits |
| `setup/reviewer-agent.md` | Claude Code | a reviewer that checks finished work with fresh eyes; Task 1.1 moves it to `.claude/agents/reviewer.md` |
| `docs/` | both | the specification: rules, decisions, screens, design, content, architecture, privacy; `docs/sketches/` has pictures of the main screens |
| `steps/` | both | the build plan: six steps, each split into tasks you give the agent one at a time |
| `content/` | you | lessons: five English drafts of Simple Bible level 1, and an Armenian glossary |

## The six steps

| Step | File | What you get | Before the next step |
|---|---|---|---|
| 1 | `steps/01-mvp.md` | Simple MVP on your phone: onboarding, 5 lessons, 2 exercise types, daily goal, streak. No server. | Gate 1 and Gate 2 |
| 2 | `steps/02-accounts-and-server.md` | Sign in with Apple or Google; the server keeps the official progress and stops cheating; account deletion | two-phone test |
| 3 | `steps/03-core-learning.md` | All five exercise types, more courses, Practice, reminders, lessons downloaded as packs, the animated hero and sounds | two weeks of daily use |
| 4 | `steps/04-friends-and-challenges.md` | Usernames, friends, invite links, block and report, weekly group challenges, push notifications | three-account test |
| 5 | `steps/05-beta-and-release.md` | Analytics, crash reports, website and legal pages, store listings, beta test | Gate 3 |
| 6 | `steps/06-launch-and-after.md` | Launch, hotfixes, weekly routine, the next features | — |

Your roadmap's dates at about 10 hours a week: Step 1 from Jan 11 to Mar 14 2027, then testers and
pastors until Apr 4; Step 2 Apr 5 – Jun 27; Step 3 Jun 28 – Nov 14; Step 4 Nov 15 – Jan 9 2028;
Step 5 Jan 10 – Feb 20; launch Feb 21 2028. With the agent writing most of the code, the coding may
go faster; lesson writing and reviewers usually set the real pace.

## One-time setup (Windows)

1. Install Node.js LTS (nodejs.org) and Git for Windows (git-scm.com).
2. Install Claude Code (official guide at docs.claude.com) and/or Cursor (cursor.com).
3. Install Expo Go on your Android phone and your iPhone.
4. Create a free Expo account at expo.dev. You'll need it in Task 1.9 to share the app.

Each later step lists the accounts it needs under "Before you start".

## How to run a task

1. Open a terminal in this folder and start Claude Code with `claude` (or open the folder in Cursor and
   start a new Agent chat).
2. Paste, changing the task number:

   ```text
   Do Task 1.1 from steps/01-mvp.md. Read AGENTS.md first. Plan, then wait for my OK.
   ```

3. Read the plan, answer its questions, then say "OK, go".
4. When it reports, do the phone checks it lists: `npx expo start`, then scan the QR code in Expo Go.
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

- Commit after every task that passes `npm run verify`.
- Don't accept code you can't explain. Ask: "Explain this change for someone new to React Native."
- Say what must not change ("don't touch src/domain").
- Keep decisions in `docs/decisions.md`, not in chat history.
- Test on both real phones often, in Armenian, with large text and dark mode.
- Paste errors whole: the red screen text, the terminal output.
- If the agent fails the same thing twice, undo (`git restore .`) and ask for a smaller piece.
- Never paste keys or passwords into a chat. Put them in `.env.local` yourself.

## Your work outside the code

- **Lessons.** Edit the five English drafts and check every claim against the passage. The agent can
  draft the Armenian versions (Task 1.10); you correct them. Two reviewers approve each lesson before
  it reaches a store build. Rules: `docs/content-format.md`.
- **The hero.** Decided: the App lamp (D36). Its drawings and specification are in `docs/hero/`
  (`HERO-SPEC.md`, one SVG per mood, the flame at four streak lengths, `hero-overview.png`); the app
  draws and animates it in code, so no animation files or tools are needed. To change the hero,
  change those drawings and the spec. Rules for the hero: `docs/design.md`, "The hero".
- **People.** Friends for Gate 1, five new testers and two reviewers for Gate 2, at least 12 testers
  for the Google Play beta.
- **Money.** About $135 in year 1 at minimum: Apple Developer $99 a year, Google Play $25 once, a
  domain about $11 a year. Supabase Pro at $25 a month from the beta, for daily backups.

## Open decisions

The end of `docs/decisions.md` lists the choices only you can make (the Armenian form of address,
which Bible versions the reader opens, the bundle ID and others). Each has a default, so you can start
now; confirm each one before the step that needs it.

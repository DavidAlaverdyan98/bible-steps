# Docs map

Which document covers what, and when to read it. When two documents disagree:
`docs/product.md` (the rules) and `docs/decisions.md` (how to read them) win over everything else,
and the code is the truth for how something is built today.

## The big picture

| Doc | Covers | Read it |
|---|---|---|
| [overview.md](overview.md) | Documentation 2.0: status, what changed since 1.0, product, design, architecture, how we work, content plan, roadmap, open decisions and risks, maintenance | first, for orientation; where it differs, `decisions.md` wins |

## The rules

| Doc | Covers | Read it |
|---|---|---|
| [product.md](product.md) | what Bible Steps is, the courses, v1 non-goals, rules R1–R41, store and legal constraints, glossary | before any task |
| [decisions.md](decisions.md) | D1… : how to read the rules where they leave room; O1… : open questions for David | before any task; add a `D` entry when David answers a question |

## How it looks and behaves

| Doc | Covers | Read it |
|---|---|---|
| [screens.md](screens.md) | every screen (S01–S25), its route, the navigation map, pop-ups (D88) | for a screen task |
| [sketches/](sketches/) | pictures of the main screens: layout and content, day and night | with screens.md |
| [design.md](design.md) | colours, type, the tab bar, the lamp-lit road (D85), motion, sound, haptics, the hero's rules, components, tone, the accessibility checklist | for anything visible |
| [hero/HERO-SPEC.md](hero/HERO-SPEC.md) | the App lamp: drawings, parts, colours, moods, the flame as the streak (D36) | when touching the hero |

## How it is built

| Doc | Covers | Read it |
|---|---|---|
| [architecture.md](architecture.md) | the stack, folders and routes, data on the phone, `src/domain` modules, the content pipeline and packs, server tables, Edge Functions, the sync API, notifications, environments and secrets, testing, performance budgets | for code tasks |
| [privacy.md](privacy.md) | what is stored and shared, consent, account deletion, security, moderation, store checklists, legal questions | for anything that stores or sends data |

## Lessons

| Doc | Covers | Read it |
|---|---|---|
| [content-format.md](content-format.md) | lesson and course JSON, validation rules, writing rules, the review workflow | when writing or checking lessons |
| [curriculum.md](curriculum.md) | the plan of every lesson in Simple Bible and Deeper Bible, what launches first | when planning lessons |
| [../content/glossary-hy.md](../content/glossary-hy.md) | Armenian church and Bible terms, and terms still to confirm (D89) | when writing Armenian |

## Running and shipping

| Doc | Covers | Read it |
|---|---|---|
| [sharing.md](sharing.md) | EAS builds and updates, development builds, the Supabase projects, sign-in setup, push credentials, the local stack, sharing with testers | when you build, deploy or share |
| [../website/README.md](../website/README.md) | the website (bible.day-step.com): its pages, the legal drafts, the app-link files, values still missing, and how to put it online (D107) | when you change or publish the site |
| [testers.md](testers.md) | the message to send testers, in English and Armenian | when inviting testers |
| [runbooks/](runbooks/) | how to do recurring work: [moderation.md](runbooks/moderation.md) and [support-setup.md](runbooks/support-setup.md) (store setup for D92) and [sign-in-setup.md](runbooks/sign-in-setup.md) (email, D105) today; release, hotfix and weekly routines come in Step 6 | when doing that work |
| [checklists/](checklists/) | phone checks, acceptance tests and reviews for each step | at the end of a step or task |

## Progress

| Doc | Covers |
|---|---|
| [progress/step-N-log.md](progress/) | what each step built, choices made, questions asked (history) |
| [progress/backlog.md](progress/backlog.md) | every open bug, should-fix item and improvement, with file, line and fix |
| [progress/my-list.md](progress/my-list.md) | David's own findings from using the app |
| [progress/audit.md](progress/audit.md) | the whole-app audit of Dec 18, 2026 |
| [progress/hy-review.md](progress/hy-review.md) | Armenian UI strings to check, by screen (`npm run strings:report`) |

## Outside `docs/`

- `AGENTS.md` (and `CLAUDE.md`): the rules every AI agent follows.
- `START-HERE.md`: David's guide: setup, how to run a task, status and estimate.
- `steps/`: the build plan, one file per step. Steps 1–4 are built; where they differ from what was
  built, `docs/decisions.md` wins. Steps 5 and 6 are next.

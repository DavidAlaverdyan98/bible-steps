# Product

## Bible Steps in one paragraph

Short daily lessons that teach the Bible, grouped into courses people pick the way they pick a
language in a language-learning app: Simple Bible, Deeper Bible, Apologetics, and more later. A daily
goal, a streak, a review queue (Practice), friends and weekly group challenges keep people coming
back. Passages are named by description ("The parable of the Good Samaritan in the Gospel of
Luke"), never by chapter and verse numbers, and a button opens the passage in a Bible reader. First
market: Armenia, with Eastern Armenian and English. Later: Russian, Western Armenian and the
diaspora.

## Who it is for

- People in Armenia who know the Bible stories only roughly and want to learn them properly, a few
  minutes a day.
- Members of any church (Armenian Apostolic, Evangelical, Catholic and others) who want a simple daily
  habit.
- Friends and small groups who want to learn together.

Accounts are for people aged 16 and over until a legal check sets the real minimum (D22).

## Principles

1. **A few minutes a day is enough.** A lesson takes 3 to 5 minutes.
2. **Learn the story, not the numbers.** Passages are described in words; the reader link does the rest.
3. **Shared ground first.** Teach what churches share; never criticise a church.
4. **Playful and kind.** Bright colours, a friendly hero and celebrations; a streak that one short
   lesson keeps, gentle reminders, cooperative challenges, never guilt.
5. **Private by default.** Faith data is sensitive, so the app collects the minimum.
6. **Works offline, stays fair.** The phone works without internet; the server keeps progress honest.

## Courses

| Course | Code | For | Status |
|---|---|---|---|
| Simple Bible | `sb` | the best-known stories, for anyone starting out | levels 1–3 drafted (five lessons each, hy and en); 20 levels planned |
| Deeper Bible | `db` | books, themes and background, for people who know the stories | levels 1–2 drafted (five lessons each, hy and en); 20 levels planned |
| Bible Heroes | `pp` | independent stories, one per hero | first lesson of every story free, subscription for the rest (D108) |
| Apologetics | `ap` | common questions about faith and how Christians answer them | planned for after launch |

The plan of every lesson, and what launches first (Simple Bible levels 1–6, Deeper Bible levels
1–4), is in `docs/curriculum.md`.

Every course is open: none requires finishing another (R3). A course has levels, a level has lessons,
and a lesson has 5 to 8 exercises.

## How the app works

```mermaid
flowchart LR
  A["Open the app"] --> B["Home: today's minutes and streak"]
  B --> C["Pick a course<br/>(the app suggests one)"]
  C --> D{"Lesson or Practice?"}
  D --> E["Exercises: wrong answers are<br/>explained and come back at the end"]
  E --> F["Session complete:<br/>minutes added, streak preview"]
  F --> G["Result saved on the phone"]
  G --> H["Synced: the server checks it<br/>and returns official totals"]
  H --> B
```

**First time.** Choose the app language, a first course and a daily goal, then do the first lesson.
From Step 2, the app then asks to sign up with Apple or Google, with explicit consent, and uploads
that first lesson.

**Every day.** Home shows today's minutes against the goal and the streak. The user picks a course
(the app suggests the one with the least progress today), then a lesson or Practice. A wrong answer
shows the right one and an explanation, and the exercise comes back at the end of the lesson. When
the session ends, its minutes count toward today's goal. The result is saved on the phone and, from
Step 2, sent to the server, which checks it and sends back the official totals.

**At the end of each day** (on the server, in the user's saved time zone): at least one lesson or
Practice finished, the streak grows; none, the streak starts again. The daily goal is a personal
target and doesn't change the streak.

Key ideas:

- **Daily goal:** 5, 10, 15 or 20 minutes. A lesson adds its estimated minutes (3 to 5). The app never
  times the screen.
- **Streak:** days in a row with at least one finished lesson or Practice session.
- **Practice:** exercises answered wrong come back after 1, 3, 7, 14 and 30 days, weakest first.
- **Challenge:** 2 to 5 friends share one target for 7 days, such as 30 lessons together. No rankings.

## v1 non-goals (do not build, do not "helpfully" add)

- No feed, posts, comments, chat or direct messages.
- No public leaderboards or global rankings. Challenges are cooperative.
- No Bible text stored or shown in the app; "Read the passage" opens a Bible reader.
- No chapter or verse numbers anywhere on screen.
- No photos or free-form avatars; preset avatars only.
- No AI-generated images of Christ, saints or sacred scenes.
- No ads. Simple Bible and Deeper Bible stay free forever. Only optional Support (D92) and
  the separate Bible Heroes subscription (D108) accept payments. Buying one never grants the other.
- No hearts or lives, gems, coins, shop or leagues: nothing that punishes mistakes or ranks people (D38).
- No custom backend or admin panel; Supabase and its dashboard cover v1.

## Rules R1–R41

Every rule becomes at least one automated test or one manual check before launch. Code, tests and
commit messages refer to these IDs. Where a rule leaves room for reading, `docs/decisions.md` holds
the chosen reading. The last column says which step builds it.

### Onboarding

| ID | Rule | Step |
|---|---|---|
| R1 | The user picks the app language (Armenian, English or Russian, D99), one first course, and a daily goal of 5, 10, 15 or 20 minutes (default 10). (D106: onboarding asks only the language; the first course is Simple Bible and the goal 10 minutes, changed later in Courses and Settings.) | 1 |
| R2 | All other courses stay visible in the catalog and can be added at any time. | 3 |

### Courses

| ID | Rule | Step |
|---|---|---|
| R3 | Every course is open; none requires finishing another. | 3 |
| R4 | A course has levels and a level has lessons; lessons unlock in order within a course. | 1 |
| R5 | Progress is saved per course. Adding or removing a course never resets another, and a removed course keeps its progress. | 3 |
| R6 | There is no limit on active courses in v1. | 3 |

### Daily goal

| ID | Rule | Step |
|---|---|---|
| R7 | The goal is shared by all active courses. Minutes split evenly, and any remainder goes to the most recently started course. | 3 |
| R8 | A finished lesson adds its estimated minutes to today's total; the app never times the screen. | 1 |
| R9 | The user chooses which course to study next; the app suggests the one with the least progress today. | 3 |

### Streak

| ID | Rule | Step |
|---|---|---|
| R10 | A streak day counts when the user finishes at least one lesson or Practice session that day (local date, in the time zone saved on the server); each such day adds 1. The daily goal plays no part. Changed Dec 15, 2026 (D71). | 1 (phone's time zone), 2 |
| R11 | A day with no finished lesson or Practice sets the streak back to zero. There are no grace days. Changed Dec 15, 2026 (D71). | 2 |
| R12 | Removed Dec 15, 2026 (D71): there are no grace days. The ID is kept so the others don't move. | — |
| R13 | Travelling to another time zone never breaks a streak by itself. | 2 |

### Lessons

| ID | Rule | Step |
|---|---|---|
| R14 | A lesson names its passage in words, with a "Read the passage" button; verse numbers never appear. | 1 |
| R15 | Exercise types: multiple choice, true or false, match pairs, put events in order, fill the gap. | 1 (first two), 3 |
| R16 | A wrong answer shows the explanation, comes back at the end of the same lesson, and joins that course's review queue. | 1 (in the lesson), 3 (queue) |

### Practice

| ID | Rule | Step |
|---|---|---|
| R17 | Each review item has a strength level from 1 to 5. A correct answer moves it up one level; a wrong one sends it back to level 1. | 3 |
| R18 | Items at levels 1 to 5 come due after 1, 3, 7, 14 and 30 days. | 3 |
| R19 | Practice shows only items due today, weakest first, sized to the time left in today's goal; its minutes count toward the goal, and a finished session counts as a streak day (D71). | 3 |
| R20 | The queue has no size limit; the app shows how many items are due today, not the total. | 3 |

### Reminders

| ID | Rule | Step |
|---|---|---|
| R21 | If no lesson or Practice is finished by 19:00 local time, one local reminder is sent, never more than one a day. The time can be changed or reminders turned off. Changed Dec 15, 2026 (D71). | 3 |

How: schedule one-off reminders for the next seven days, cancel today's once a lesson or Practice
is finished, and reschedule every time the app opens.

### Content

| ID | Rule | Step |
|---|---|---|
| R22 | Regular courses bundle level 1 and download later levels for offline use. Bible Heroes bundles only the free first lesson per person. Later lessons need verified access, private downloads and an offline permission capped at seven days and the paid date (D108). | 1, 3, H2, H6 |
| R23 | Store builds show only lessons with status `approved`; test builds label drafts clearly. | 1 |
| R24 | When online, the app checks for newer packs and keeps the old pack if a download fails. | 3 |

### Accounts

| ID | Rule | Step |
|---|---|---|
| R25 | People can try the first lesson without an account; sign-up with Apple or Google comes right after it, and that lesson's progress carries over. (D104: with "Not now", people may keep learning without an account; all their progress carries over. D105: also email with password.) | 2 |
| R26 | An account stores only a username, a preset avatar, the sign-in ID and email from Apple or Google, or the email (with a password) from email sign-in (D105; no name or picture; the language of its code emails), the time zone and learning progress (the daily goal is part of learning progress, D1), and, for people who choose to support the app, their store purchases, collected lamps and whether to show their supporter badge to others (off by default, D92). For Heroes, store the verified purchase identity, environment, plan, status, renewal and access dates, replacement links and minimal event history. The user link stays empty until claimed (D108). | 2, 4, D92, H3 |
| R27 | Sign-up asks for explicit consent to store learning data and acceptance of the terms, with links to both documents. | 2 |
| R28 | Users can delete their account in the app and on a web page. Deletion removes the profile, progress, friends, challenges and purchase associations. Warn first that store subscriptions keep renewing until cancelled in the store (D92, D108). | 2 (app), 5 (web page), H9 |

### Server checks

| ID | Rule | Step |
|---|---|---|
| R29 | Only the server writes the official daily totals, streaks and challenge points; the phone shows a preview and corrects itself from the server. | 2 |
| R30 | The server accepts a finished lesson only if it is unlocked for that user, took at least 5 seconds per exercise, and the user finished no more than 10 lessons in the past hour. | 2 |
| R31 | Results recorded offline are accepted up to 48 hours later; older ones add progress but not streak days or challenge points. (D104: lessons from before a new account count for streak days within limits.) | 2 |
| R32 | The saved time zone can change at most once a day. | 2 |
| R33 | Unusual patterns are flagged for the developer to review, not blocked automatically. The numbers in R30 and R31 are starting values, kept in one config module so beta data can tune them. | 2 |

### Friends

| ID | Rule | Step |
|---|---|---|
| R34 | Friends are added through an invite link or an exact username search, and both people must accept. | 4 |
| R35 | Friends see only each other's `friend_id`, `username`, `avatar_id`, `current_streak` and `active_course_ids` (and nothing else, D75), plus, since D92, one `supporter` yes or no: yes only for an active supporter who turned their badge on; there are no photos, posts or messages in v1. | 4 |
| R36 | Users can remove, block and report a friend; a blocked user can't find or invite them again. | 4 |
| R37 | Usernames pass a filter of offensive words, and the developer can rename a reported username. | 4 |

### Challenges

| ID | Rule | Step |
|---|---|---|
| R38 | A challenge is a 7-day shared goal for 2–5 friends, such as finishing 30 lessons together. | 4 |
| R39 | Only lessons and Practice the server accepted count toward a challenge; repeating a lesson already finished adds no challenge points. | 4 |
| R40 | One push notification goes out when a friend joins or the group reaches its goal; users can mute challenge notifications. | 4 |

### Analytics

| ID | Rule | Step |
|---|---|---|
| R41 | Usage analytics use a random ID never linked to the account, and are sent only after consent. | 5 |

## Store and legal constraints that shape the code

- Apple: if Google sign-in is offered on iPhone, Sign in with Apple must be offered too.
- Apple and Google: account deletion inside the app; Google also needs a web page to request deletion.
- Apple 1.2 and Google's user-generated content policy: username filter, report, block, and a
  published contact email.
- Google Play, new personal developer accounts: a closed test with at least 12 testers opted in for
  14 days in a row before production access.
- A privacy policy link in the store listing and inside the app.
- Armenian law treats religious beliefs as special-category personal data: explicit consent at
  sign-up, data minimisation, analytics on a random ID. Have a lawyer check the details (O7).
- No other app's name or trademark (for example "Duolingo") in the app name, subtitle, keywords or
  any text in the app.

## Glossary

| Term | Meaning |
|---|---|
| Course | A subject people pick, like a language in a language app (Simple Bible, Deeper Bible…) |
| Level | A group of lessons inside a course. Regular courses bundle level 1. Bible Heroes bundles each introduction. |
| Lesson | 3–5 minutes: a passage named in words, a short summary, 5–8 exercises, an optional reflection |
| Exercise | One question: multiple choice, true or false, match pairs, put events in order, fill the gap |
| Daily goal | Minutes per day the user wants to study: 5, 10, 15 or 20 |
| Streak | Days in a row with at least one finished lesson or Practice session |
| Review item | An exercise answered wrong, scheduled to come back in Practice |
| Practice | A session of review items that are due, weakest first |
| Challenge | 2–5 friends sharing one 7-day target |
| Result | The record of one finished lesson or Practice session, sent to the server |
| Preview | What the phone shows before the server confirms a result |
| Channel | Which lessons a build shows: `development`, `preview` or `production` (D27) |
| Pack | A downloadable file with one level of one course in one language |
| Hero | The app's friendly character, who guides and cheers (D36) |
| Path | The lessons of a course shown on Home and the course screen as a lamp-lit road |

## Full flow (reference)

This is the complete business-logic diagram from the roadmap. The smaller diagrams in
`docs/architecture.md` and `docs/screens.md` show the same logic in parts.

<!-- pdf:skip-start -->
```mermaid
flowchart TD
    A["Open app"] --> B{"First time?"}
    B -- Yes --> C["Choose app language: Armenian or English"]
    C --> D["Pick first course"]
    D --> DG["Set daily goal: 5, 10, 15 or 20 minutes"]
    DG --> FL["First lesson, no account yet"]
    FL --> SU["Sign up with Apple or Google, give consent"]
    SU --> UP["Upload first lesson's progress"]
    UP --> H["Home screen"]
    B -- No --> H
    H --> SOC{"Friends or challenges?"}
    SOC -- Add friend --> FR["Invite link or exact username"]
    FR --> AC{"Both accepted?"}
    AC -- Yes --> FD["Friends see each other's streak and courses"]
    AC -- No --> H
    FD --> H
    SOC -- Challenge --> CHG["Start or join a 7-day group goal"]
    CHG --> H
    H --> AD{"Add course?"}
    AD -- Yes --> CL["Course catalog, all courses open"]
    CL --> CH{"Already added?"}
    CH -- Yes --> RES["Go to saved progress"]
    CH -- No --> NEW["Add course at lesson 1"]
    NEW --> SPLIT["Re-split daily goal across active courses"]
    RES --> H
    SPLIT --> H
    H --> E{"Daily goal met?"}
    E -- Yes --> G["Show goal met, offer more"]
    G --> G2{"Do more?"}
    G2 -- Yes --> SEL
    G2 -- No --> END["Close app"]
    E -- No --> SEL["Pick a course: app suggests least progress today"]
    SEL --> K{"Lesson or Practice?"}
    K -- Practice --> P["Items due today, weakest first"]
    P --> M
    K -- Lesson --> F["Next lesson in course"]
    F --> W{"Lesson downloaded?"}
    W -- No --> Y["Download pack when online"]
    W -- Yes --> L["Passage named in words + Read the passage button"]
    L --> M["Exercises"]
    M --> N{"Correct?"}
    N -- Yes --> Q["Next exercise"]
    N -- No --> O["Explain, repeat at end, add to review queue"]
    O --> Q
    Q --> R{"More exercises?"}
    R -- Yes --> M
    R -- No --> S["Session complete: preview minutes and streak"]
    S --> T{"Last lesson of the level?"}
    T -- No --> U["Unlock next lesson"]
    T -- Yes --> V{"More levels?"}
    V -- Yes --> VU["Unlock next level, celebrate"]
    V -- No --> VC["Course complete, certificate"]
    U --> H
    VU --> H
    VC --> H
    S --> OB["Result saved in the outbox"]
    OB --> ON{"Online?"}
    ON -- No --> LATER["Retry when online, accepted up to 48 hours"]
    LATER --> ON
    ON -- Yes --> SRV{"Server checks pass?"}
    SRV -- Yes --> ST["Official daily total, streak and challenge points updated"]
    SRV -- No --> FLAG["Progress kept, no streak or challenge points, flagged"]
    ST --> H
    FLAG --> H
    subgraph SR["End of each day, on the server"]
        S1{"A lesson or Practice finished today?"} -- Yes --> S2["Streak +1"]
        S1 -- No --> S5["Streak back to 0"]
    end
    subgraph RM["Reminders on the phone"]
        RM1{"Nothing finished by 19:00?"} -- Yes --> RM2["One local reminder"]
        RM1 -- No --> RM3["No reminder"]
    end
    subgraph CN["Challenge notifications"]
        CN1{"Friend joined or group goal reached?"} -- Yes --> CN2["One push notification, can be muted"]
    end
```
<!-- pdf:skip-end -->

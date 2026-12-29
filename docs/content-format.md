# Content format

Lessons are JSON files written by people (with AI help) and checked by a validator. The Zod schema in
`src/content/schema.ts` is the executable version of this document; `npm run validate:content`
enforces every rule marked **(rule)**.

## Files

```text
content/
  glossary-hy.md                          Armenian church and Bible terms to use consistently (D89)
  courses/
    simple-bible/                         also deeper-bible/, and test-course/ (development only, D69)
      course.json                         the course
      en/level-1/sb-1-01.json             one file per lesson per language
      hy/level-1/sb-1-01.json             same ID in every language (D17)
```

The plan of every lesson (titles, passages, what launches first) is `docs/curriculum.md`.

After adding or moving lesson files, run `npm run bundle:content` (level 1 is bundled into the app,
R22), then `npm run validate:content`. Levels 2 and up reach phones as packs:
`npm run packs:upload -- --target dev` (David runs it; it publishes the catalog first, D65).

## Course: `course.json`

```json
{
  "id": "simple-bible",
  "code": "sb",
  "title": { "hy": "Պարզ Աստվածաշունչ", "en": "Simple Bible", "ru": "…" },
  "description": { "hy": "…", "en": "Short lessons on the best-known stories of the Bible, for anyone starting out.", "ru": "…" },
  "order": 1,
  "levels": [{ "level": 1, "title": { "hy": "Հիսուսի կյանքը", "en": "The life of Jesus", "ru": "…" } }]
}
```

Each level may also have `about`: one sentence in `hy`, `en` and `ru` on what the level is about, shown
when the level before it ends (S16, D67), e.g. `"about": { "hy": "…", "en": "How the first churches grew." }`.
It is checked like any other text (no chapter and verse numbers) and travels in the pack manifest.

| Field | Rule |
|---|---|
| `id` | equals the folder name **(rule)** |
| `code` | 2–3 lowercase letters, the lesson ID prefix, unique across courses **(rule)** |
| `title`, `description` | every app language (`hy`, `en`, `ru`, D99), text rules below **(rule)** |
| `order` | position in the catalog |
| `levels` | numbered 1, 2, 3… without gaps, each with a title in every app language **(rule)** |

## Lesson

```json
{
  "id": "sb-1-01",
  "course": "simple-bible",
  "lang": "en",
  "level": 1,
  "position": 1,
  "version": 1,
  "status": "draft",
  "title": "A child is born in Bethlehem",
  "passageLabel": "The birth of Jesus in the Gospel of Luke",
  "passageRef": { "book": "LUK", "chapter": 2, "verses": "1-20" },
  "estMinutes": 4,
  "summary": "Mary and Joseph travel to Bethlehem, where Jesus is born and laid in a manger. …",
  "exercises": [ … ],
  "reflection": "Optional open question, never graded.",
  "meta": { "author": "David", "reviewedBy": [], "notes": "never shown in the app" }
}
```

| Field | Rule |
|---|---|
| `id` | `<courseCode>-<level>-<nn>`, unique across all courses, the same in every language **(rule)** |
| `course` | matches the folder and an existing `course.json` **(rule)** |
| `lang` | `hy`, `en` or `ru` (D99; later perhaps `hyw` for Western Armenian) **(rule)** |
| `level`, `position` | match the folder; positions run 1, 2, 3… without gaps within a level **(rule)** |
| `version` | whole number, goes up on every change to the lesson (checked against the published manifest from Step 3) |
| `status` | `draft` → `in_review` → `approved`; `approved` needs `meta.reviewedBy` (at least one name) and `meta.approvedAt` **(rule)** |
| `passageLabel` | the passage described in words; no digits **(rule)** |
| `passageRef.book` | USFM book code: GEN, EXO … MAT, MRK, LUK, JHN … REV, plus deuterocanonical books such as TOB, SIR, 1MA **(rule)**. Used only to build the reader link; never shown (R14) |
| `passageRef.chapter`, `verses` | chapter: positive whole number; verses: `5`, `1-5` or `1-5,7` **(rule)**. Never shown (R14) |
| `estMinutes` | whole number from 3 to 5 **(rule)** |
| `summary` | 2–3 sentences in the author's own words **(rule: sentence count)** |
| `exercises` | 5–8 items **(rule)** |
| `reflection` | optional; one open question shown after the lesson, never graded |
| `meta` | never shown in the app |

## Exercises

Every exercise has `id` (`<lessonId>-e<n>`, permanent, D17), `type` and `explain` (one or two
sentences saying *why*, pointing back to the passage in words).

| `type` | Fields | Rules |
|---|---|---|
| `multiple_choice` | `prompt`, `options` (2–4 strings), `answer` (index) | options unique; answer in range |
| `true_false` | `statement`, `answer` (true or false) | — |
| `match_pairs` | `prompt`, `pairs` (3–5 of `{ "left", "right" }`) | left items unique, right items unique |
| `order_events` | `prompt`, `items` (3–6, in the correct order) | items unique; the app shuffles them and never shows them in order first |
| `fill_gap` | `text` with exactly one `___`, `options` (2–4), `answer` (index) | a word bank only; no free typing in v1 |

Example of each:

```json
{ "id": "sb-1-04-e2", "type": "multiple_choice", "prompt": "Who stopped to help the injured man?",
  "options": ["A priest", "A Levite", "A Samaritan", "A soldier"], "answer": 2,
  "explain": "The priest and the Levite passed by; the Samaritan, an outsider, stopped and cared for him." }

{ "id": "sb-1-04-e3", "type": "true_false", "statement": "The story begins with a question from a teacher of the law.",
  "answer": true, "explain": "A teacher of the law asked Jesus what to do to inherit eternal life, and then asked who his neighbour was." }

{ "id": "sb-2-01-e4", "type": "match_pairs", "prompt": "Match each person with what they did.",
  "pairs": [{ "left": "Peter", "right": "Was a fisherman" }, { "left": "Matthew", "right": "Collected taxes" },
            { "left": "Mary Magdalene", "right": "Found the tomb empty" }],
  "explain": "Each of them met Jesus in the middle of ordinary life." }

{ "id": "sb-2-02-e5", "type": "order_events", "prompt": "Put these events in order.",
  "items": ["The angel visits Mary", "Jesus is born in Bethlehem", "Shepherds visit the child"],
  "explain": "Luke tells the story in this order." }

{ "id": "sb-2-03-e2", "type": "fill_gap", "text": "Jesus was baptised in the river ___.",
  "options": ["Jordan", "Nile", "Euphrates"], "answer": 0,
  "explain": "John baptised people in the river Jordan, and Jesus came to him there." }
```

(These examples are illustrations of the format, not lessons to ship.)

## Validator rules

1. **No verse numbers on screen (R14).** Any user-visible string matching `\d+\s*[:։.]\s*\d+`
   (chapter:verse with Latin or Armenian punctuation) is an error.
2. **No Scripture quoted from memory.** Any quoted span (`"…"`, `«…»`, `“…”`) longer than 12 words is
   an error; shorter quotations print a warning for the reviewer.
3. **No other app's name** (for example "Duolingo") in any string.
4. Every user-visible string is non-empty, trimmed, and has no double spaces.
5. Every language version of a lesson has the same exercise IDs and types, in the same order, as
   the `en` version.
6. Production builds include only `approved` lessons (R23), and every approved lesson exists, approved,
   in every app language (D32, D39, D99).
7. No `TODO-HY` or `TODO-RU` placeholder on the production channel (D30, D99).
8. `passageLabel` has no digits; `summary` has 2–3 sentences (in Armenian, `։` ends a sentence).
9. The made-up test course (`content/courses/test-course/`) exists on the development channel only
   (D69): a preview or production run fails if it would reach that channel.

## Writing lessons

- One idea per exercise. Wrong options are tempting but clearly wrong once you have read the passage.
- Teach what most churches share first. Disputed questions go to the reviewers. Never criticise a
  church.
- Summaries and explanations are in your own words. Never paste Bible text; the reader link is there
  for that.
- Name passages the way people talk: "The parable of the Good Samaritan in the Gospel of Luke", not a
  reference.
- Keep sentences short; a lesson takes 3–5 minutes.
- Armenian: natural Eastern Armenian, the form of address chosen in O3, the terms in
  `content/glossary-hy.md`, Armenian punctuation (`։` full stop, `՝` pause, `՞` question mark on the
  stressed vowel, «» quotes). Bible names and terms follow the New Etchmiadzin translation that
  "Read the passage" opens; a term not yet confirmed goes under "Bible terms to confirm" in the
  glossary for the reviewer (D89).

## Review workflow

1. **Draft:** you or the AI write the lesson (`status: draft`, `meta.author` says who).
2. **Check:** you read the passage and check every claim; set `status: in_review`.
3. **Review:** two reviewers read it (a shared document or a printout is fine). Their names go into
   `meta.reviewedBy`.
4. **Approve:** set `status: approved` and `meta.approvedAt`; raise `version` for any later change.
5. Drafts show in development and preview builds with a "Draft" badge; store builds show approved
   lessons only (R23).

## Asking an AI to draft a lesson

Paste into a chat, filling in the brackets:

```text
Draft lesson <id> for the course <course> in <language>, following docs/content-format.md exactly.
Passage: <describe it in words, e.g. "the calling of the first disciples in the Gospel of Luke">,
passageRef <BOOK chapter verses>. 6 exercises: 4 multiple choice, 2 true/false.
Summaries and explanations in your own words; never quote the Bible; no chapter or verse numbers
in any visible text. Mark it status "draft" and meta.author "AI draft, to be checked by David".
```

Then check every claim against the passage yourself before it goes to reviewers.

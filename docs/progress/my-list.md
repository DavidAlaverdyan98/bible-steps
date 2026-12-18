# David's list: bugs and improvements

My own findings from using the app. Agents: fix items only when David asks, one commit per item,
and write the commit hash after the item when it's done.

How to write an item (one line is fine, more detail helps):
- **What:** what's wrong, or what should be better
- **Where:** screen or feature (e.g. Home, Lesson, Friends, Me)
- **How to see it:** steps, if it's a bug
- **Priority:** high / normal / low

## Bugs

- [ ] **Deeper Bible progress isn't kept.** Where: course path / Courses. How to see it: open Deeper
  Bible, finish a lesson, go back, open Deeper Bible again: the progress is gone. Priority: high.
  - [x] Reproduced locally with a missing dev catalog entry. Verified course switching and restart
    with the full catalog (`29ad2e8`, R5, D46).
  - [ ] David to check `bible-steps-dev` for `db-1-01` through `db-1-05` under `deeper-bible`.
    If missing, run `npm run catalog:publish -- --target dev`, then replay and reopen the lesson.

## Improvements

- [x] **More Christian avatars.** Where: S18 (profile). Replace the 16 preset avatars with simple
  Christian symbols. Priority: normal. `11c31a1`
- [x] **Suggest a username from the email.** Where: S18, first setup. Pre-fill the username with
  the part of the sign-in email before "@", cleaned to fit the username rules. Priority: normal. `3bd50f3`
- [x] **Nicer lesson circles.** Where: course path (S05). More 3D, like the chunky buttons; a
  better-looking lock. Priority: normal. `59dc2be`

## Done


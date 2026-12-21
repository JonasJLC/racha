# AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) and other coding agents when working with code in this repository. `CLAUDE.md` is a symlink to it: edit `AGENTS.md`.

racha ("streak") is a personal Spanish course for one learner: a complete beginner, taught from English, in the Spanish of Spain (vosotros, zumo, es-ES voice). It is a static web app installed on an iPhone through Safari's Add to Home Screen. There is no backend and no account; progress lives in the phone's localStorage.

## Commands

```bash
pnpm dev
pnpm build        # type-checks (tsc -b), then builds dist/ with the service worker
pnpm preview      # serves dist/; the service worker only exists here, not in dev
pnpm lint         # oxlint
pnpm test         # vitest, once
pnpm vitest run src/engine/grade.test.ts        # one file
pnpm vitest run -t "streak stands"              # one test by name
pnpm icons        # regenerates the PNG icons from public/icon.svg (needs rsvg-convert)
```

Every push to `main` runs lint, tests and build, then publishes to https://jonasjlc.github.io/racha/ (`.github/workflows/deploy.yml`). The repository and the site are public.

## Architecture

Data flows one way: `content` → `engine` → `screens`.

- **`src/content/course.ts`** is the whole course: units → lessons → words and sentences.
- **`src/engine/`** is pure logic with no DOM or React, and holds all the tests. Anything date- or chance-based takes `today` or `rng` as an argument.
  - `session.ts` turns a lesson or a set of due items into a list of `Exercise` values (a union on `kind`) and grades them.
  - `grade.ts` decides what counts as right: missing accents and one-letter typos pass with a note, but never a slip in a word's ending, because endings carry gender and person. Subject pronouns may be left out or added.
  - `progress.ts` holds the streak, the spaced repetition (boxes with growing intervals) and the validation of stored data and backups.
- **`src/lib/store.ts`** is the only place that touches localStorage. `src/lib/speech.ts` wraps the browser's speech synthesis.
- **`src/screens/Session.tsx`** plays any list of exercises. A missed exercise is added to the end of the queue; only the first try counts for review. Nothing is saved until the session is finished.

A new exercise kind touches the `Exercise` union, `gradeExercise` and `solutionOf` in `session.ts`, the view in `components/Exercise.tsx`, and `check()` in `session.test.ts`.

## Rules that are easy to break

- **Content ids are permanent.** A word's or sentence's `es` text and a lesson's `id` are the keys of saved progress. Changing one loses its history; changing `en`, `note` or alternatives is safe.
- **Sentences may only use words taught by then**, and every `es` and `en` must be unique. `course.test.ts` enforces both. Names go in `NAMES`; plurals are allowed from unit 5.
- **Changing the shape of `Progress`** needs a new `version` and a migration in `parseProgress`, which otherwise rejects existing data and old backups.
- **Days are local calendar days** (`Day`, "2026-12-21"), never UTC timestamps. In components use `useToday()`, since the app can stay open past midnight.
- **Service worker updates are prompted** (`registerType: 'prompt'`), so that a reload never interrupts a lesson.
- **`base` is relative** in `vite.config.ts`, so the build works in a subfolder. Keep asset links relative.

## iPhone specifics

- The service worker needs HTTPS, so offline use cannot be tried on the phone over the local network.
- Safari and the installed app have separate storage: progress made in the browser does not follow into the Home Screen app.
- The keyboard covers the page rather than resizing it. `useVisibleHeight` keeps the Check button above it.
- Inputs stay at 16px or larger, or Safari zooms in on focus.

## Design

The streak is a wall of azulejos (`components/Tile.tsx`): the motif sits in the tile's corners, so rosettes only close where practised days touch. Colours are tokens at the top of `src/styles.css`, with dark values beside them; cobalt is the only accent, and yellow appears only in tiles.

## Commit messages

Always use Conventional Commits. A git hook (`.githooks/commit-msg`, rules in `scripts/commit-message.ts`) rejects a message that breaks the format and lists every reason: fix those and commit again, never use `--no-verify`. It cannot judge tone, length or accuracy, so those are up to you. `pnpm install` switches the hook on. When a rule changes, change it both here and in the script.

```
<type>(<scope>): <description>

- body_1
- body_2
- body_3
```

- type: `feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert`
- scope: always include one, naming the part of the app or project that changed
- description: imperative, lowercase, no period, 72 characters or fewer
- body: optional "- " bullets on what and why
- breaking change: "!" after the scope, plus a `BREAKING CHANGE: <details>` footer
- only describe what is in the changes
- wrap code, files and variables in single backticks
- no `Co-Authored-By` or other AI attribution lines
- not too technical and not too long: write for a reader who hasn't seen the code, and explain the purpose before the mechanism

When asked only to write a message, not to commit, return nothing but the message, in a fenced block with four backticks and the language tag `markdown`.

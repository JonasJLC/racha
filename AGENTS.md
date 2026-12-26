# AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) and other coding agents when working with code in this repository. `CLAUDE.md` is a symlink to it: edit `AGENTS.md`.

racha ("streak") is a personal Spanish course for one learner: a complete beginner, taught from Danish, in the Spanish of Spain (vosotros, zumo, a voice from Spain). A session, or round, takes at most three minutes. One a day keeps the streak, and further rounds the same day move on through the course. It is a static web app installed on an iPhone through Safari's Add to Home Screen. Progress lives in the phone's localStorage and, after a login with e-mail and password, is synced to Supabase. It also has a tab for practising two certification exams, Microsoft AI-103 and Claude CCDV-F, in rounds of five minutes. Everything the learner reads is in Danish, except exam questions, explanations and topic names, which are in English like the exams; code, comments and docs are in English.

## Commands

```bash
pnpm dev
pnpm build        # type-checks (tsc -b), then builds dist/ with the service worker
pnpm preview      # serves dist/; the service worker only exists here, not in dev
pnpm lint         # oxlint
pnpm test         # vitest, once
pnpm vitest run src/engine/grade.test.ts        # one file
pnpm vitest run -t "streak stands"              # one test by name
pnpm voice        # records new words and sentences, removes unused clips (setup in README.md)
pnpm icons        # regenerates the PNG icons from public/icon.svg (needs rsvg-convert)
```

Every push to `main` runs lint, tests and build, then publishes to https://jonasjlc.github.io/racha/ (`.github/workflows/deploy.yml`). The repository and the site are public.

## Architecture

Data flows one way: `content` → `engine` → `screens`.

- **`src/content/course.ts`** is the whole course: units → lessons → words and sentences. Lessons set the order in which words are introduced, and are shown in the app as levels (`levelOf`).
- **`src/content/exams/`** has one file per exam: domains with their official weights → skills → questions, each with an explanation and a link to its source.
- **`src/engine/`** is pure logic with no DOM or React, and holds nearly all the tests. Anything date- or chance-based takes `today` or `rng` as an argument.
  - `session.ts` plans a round (`dailySession`: review, new words, listening, speaking; extra rounds the same day also ask for the latest words and more and more sentences in writing), decides what comes next as the clock runs (`nextStep`) and grades answers. An `Exercise` is a union on `kind`.
  - `grade.ts` decides what counts as right: missing accents and one-letter typos pass with a note, but never a slip in a word's ending, because endings carry gender and person. Subject pronouns may be left out or added.
  - `explain.ts` puts one short Danish sentence on what was wrong.
  - `progress.ts` holds the streak and its freezes, the FSRS scheduling (`ts-fsrs`, whole days), merging of two copies, and the validation of stored data and backups.
  - `exam.ts` works out readiness, weak skills, the round, points and milestones. All of it is derived from the answers, so nothing of it is stored.
  - `exam-progress.ts` records, merges and validates exam answers and finished rounds.
- **`src/lib/store.ts`** is the only place that touches localStorage, apart from the login, which the Supabase client stores itself. `src/lib/sync.ts` is the only place that talks to Supabase. `src/lib/speech.ts` is the only place that makes sound: it plays the recorded clips in `public/voice`, one per word and sentence, named by `src/engine/clip.ts`. The phone's own reader is only the fallback.
- **`src/screens/Session.tsx`** plays a session. A missed exercise is not repeated; it returns the next day. Nothing is saved until the session is finished.
- **`src/screens/ExamRound.tsx`** plays an exam round. Here every answer is saved at once, but only a finished round counts as a day.
- **`src/screens/SpeechTest.tsx`** is a hidden trial of speech recognition: tap the version at the bottom of Settings five times.

A new exercise kind touches the `Exercise` union, `gradeExercise`, `isGraded` and `solutionOf` in `session.ts`, the view in `components/Exercise.tsx`, and `check()` in `session.test.ts`.

## Login and sync

- The phone saves first and syncs after, so sync may fail at any point without losing a session. `sync()` can be called at any time.
- Both sides are combined with `mergeProgress`. Its result must not depend on the order, and syncing twice must change nothing.
- Erasing or restoring goes through `asReplacement`. Without its `reset` mark, the next sync would bring the old data back.
- The Supabase project is shared with another app. Racha has its own `racha` schema and changes nothing outside it. Being logged in is not enough: `racha.members` lists who has access.
- `.env` is committed on purpose. The address and the publishable key are public by design; access is decided by row-level security. Never add a secret key.
- `supabase/tests/access.sql` checks who can reach what. Run it on a local database after changing a policy or a grant.
- The `racha` schema must be listed under Exposed schemas in the project's API settings, or every sync fails.
- Login uses a password because a link in an e-mail opens in Safari, not in the Home Screen app. The app has no sign-up: accounts are made in the Supabase dashboard.

## Rules that are easy to break

- **Content ids are permanent.** A word's or sentence's `es` text and a lesson's `id` are the keys of saved progress. Changing one loses its history; changing `da`, `note` or alternatives is safe.
- **Sentences may only use words taught by then**, and every `es` and `da` must be unique, or a typed answer could have two right solutions. `course.test.ts` enforces both. Names go in `NAMES`; plurals are allowed from unit 5.
- **Every word and sentence has a recorded clip.** After adding one, run `pnpm voice`; `scripts/voice.test.ts` fails until the clip is there.
- **Exam question ids are permanent** too, and so is what a question asks: rewrite the wording freely, but give a different question a new id.
- **Exam questions must be original.** The repository is public: never copy from an exam, an official guide or a dump. Check the facts against the linked source. `exams.test.ts` checks the form, and that the right option is not given away by its length.
- **Changing the shape of `Progress`** needs a new `version` and a migration in `parseProgress`, which otherwise rejects existing data and old backups. `fromVersion1` shows how. Version 3 added `exams`.
- **There are two streaks**, `days` for Spanish and `exams.days` for exams, with the same rules.
- **Freezes are not stored.** `streakOf` replays the history of days, so changing its rules changes past streaks too.
- **Days are local calendar days** (`Day`, "2026-12-21"), never UTC timestamps. In components use `useToday()`, since the app can stay open past midnight.
- **Service worker updates are prompted** (`registerType: 'prompt'`), so that a reload never interrupts a lesson.
- **`base` is relative** in `vite.config.ts`, so the build works in a subfolder. Keep asset links relative.

## iPhone specifics

- The service worker needs HTTPS, so offline use cannot be tried on the phone over the local network.
- Safari and the installed app have separate storage: progress made in the browser follows into the Home Screen app only through login and sync.
- The keyboard covers the page rather than resizing it. `useVisibleHeight` keeps the Check button above it.
- The phone's own reader (`speechSynthesis`) is muted by the silent switch and may fail without an error. That is why the app plays recorded clips through an `<audio>` element, which is heard like a video.
- Sound may only start inside a tap, until an element has been played in one. `speech.ts` therefore reuses a single element, unlocks it with a moment of silence (`unlockSound`), and makes a new one after the app has been in the background, where the old one can go silent for good.
- Clips are played from memory, not from their address: Safari asks for sound in ranges, which the service worker's cache does not answer.
- The audio session is handed back when a clip ends, because the microphone cannot open during `playback`. A simulated browser cannot show whether anything is heard: check on a real iPhone.
- Inputs stay at 16px or larger, or Safari zooms in on focus.

## Design

The streak is a wall of azulejos (`components/Tile.tsx`): the motif sits in the tile's corners, so rosettes only close where practised days touch. A frozen day has the same motif in outline. Colours are tokens at the top of `src/styles.css`, with dark values beside them; cobalt is the only accent, and yellow appears only in tiles.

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

# racha

Three minutes of Spanish a day. A personal web app for learning the Spanish of Spain from zero, in Danish, made to be installed on an iPhone.

One button starts the day's session: typed reviews, up to three new words, a sentence to listen to and one to say aloud. Reviews are scheduled with FSRS. Every day of practice adds a tile to the wall, and every seventh earns a freeze that saves the streak on a missed day. It works offline and syncs when you are logged in.

## Exam practice

The Eksamen tab holds practice for two certifications: Microsoft AI-103 and Claude Certified Developer, Foundations (CCDV-F). A round is ten questions or five minutes, whichever comes first, and every answer is saved at once.

- **Readiness** estimates how much of the app's questions will still be remembered in two weeks, weighted like the exam. It is not an official score.
- **Weak topics** are listed as they show, and can be practised on their own.
- **An exam date** gives the number of new questions to meet a day.
- **A streak, levels and milestones** keep it going. The streak is separate from the Spanish one.

The questions are original and written from public documentation, which each of them links to. The project is not affiliated with Microsoft or Anthropic.

## Run it

```bash
pnpm install
pnpm dev
```

## Put it on an iPhone

1. Open https://jonasjlc.github.io/racha/ in Safari.
2. Tap Share, then Add to Home Screen.
3. Start learning from the Home Screen icon. Progress made in Safari itself does not follow by itself.

4. Log in under Indstillinger to keep progress outside the phone. Without a login it is only on the phone, so save a backup now and then.

## Set up login and sync

The app reads the address and the publishable key of a Supabase project from `.env`. Leave them empty to run without login.

1. Run `supabase/migrations` on the project.
2. Add `racha` under Exposed schemas in the project's API settings.
3. Turn on Email under Authentication, Sign In / Providers, and keep Confirm email on.
4. Create a user with e-mail and password under Authentication, Users, and tick Auto Confirm User.
5. Give the user access in the SQL editor: `insert into racha.members select id from auth.users where email = '...';`

## Publish changes

Every push to `main` is linted, tested, built and published to GitHub Pages.

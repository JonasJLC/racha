# Racha: from lesson app to a 3-minute daily session

Build version 1 of the description on top of the current app. Versions 2 and 3 get their own plans.
Today the app is in English, has 24 lessons (130 words, 141 sentences) and stores progress only on the phone.

## Decisions for you
1. **Where should the data live?** Your free Supabase plan allows two active projects, and both are in use. I suggest a separate `racha` schema in an existing project: free, and the app already there helps keep it from being paused. The catch is shared login settings and e-mail template. The alternative is pausing another project to make room.
2. **Should the course stay in the repo instead of the database?** I suggest yes: the tests that catch untaught words and duplicates keep running before every release. The database would hold only progress and error reports.
3. **Is about 300 items in 6 months enough?** 90 seconds fits roughly 9 typed reviews, so by my estimate 300 is realistic and 500 is not.

## Steps for version 1
1. **Speech test on your iPhone.** Add a small hidden page that tries Spanish speech recognition from the Home Screen app. Reports conflict ([WebKit](https://bugs.webkit.org/show_bug.cgi?id=225298), [What PWA Can Do](https://whatpwacando.today/speech-recognition)), and the result decides how version 2 is built.
2. **Danish.** Translate the interface, words, sentences, notes and tips. The Spanish text stays unchanged, because it is the key to your saved progress. You spot-check each theme.
3. **FSRS scheduling.** Replace the fixed intervals with the `ts-fsrs` library. A miss counts as "again", an accent slip or typo as "hard", a clean answer as "good". Existing progress and old backups are converted.
4. **Daily session.** One Start button replaces the lesson list: review 90 s, new 45 s, listen 20 s, speak 25 s.
   - Reviews are typed from Danish. Multiple choice appears only when a word is new.
   - New words follow the current course order, up to 3 a day, each shown in a sentence.
   - If more reviews are due than fit, new words are skipped and reviews get their time.
   - At 3 minutes the current exercise is the last one, and the day counts. Missed items return the next day.
   - Speaking is "listen, then say it aloud", unchecked until version 2.
5. **Feedback.** A wrong answer gets one short Danish explanation, such as wrong ending, missing word or word order.
6. **Streak freezes.** One earned per 7 completed days, at most 2 stored, with their own tile on the wall.
7. **Login and sync.** E-mail code, one user, row-level security on every table. The phone saves first and syncs after, so a network failure never loses a session.
8. **"Report error" button** on every exercise, saved to the database.
9. **More A1 content.** Add shopping, hotel and small talk, about 60 words. At 3 a day the current words last about 6 weeks.
10. **Docs.** Update `AGENTS.md` and `README.md`, which still describe an English course with no backend.

## Checks
- New tests: the time limit, skipping new words, freezes, converting old progress, and merging phone and server data.
- Security: signed out, or signed in as another user, no Racha data can be read or written.
- On your iPhone: log in, finish a session, reinstall the app and see progress return.

## Working method
- I work on a branch, since every push to `main` goes live. I ask before pushing or changing anything in Supabase.
- You need to save a backup from Settings before the first release and add the login code to the e-mail template.

## Later
- **Version 2:** checked speaking, push reminder, progress view, points and badges.
- **Version 3:** AI role-play, longer texts and A2, after a cost estimate against the 50 kr limit.

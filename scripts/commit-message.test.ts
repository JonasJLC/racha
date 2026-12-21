import { expect, test } from 'vitest'
import { problemsIn } from './commit-message.ts'

test.each([
  'feat(streak): add a freeze day',
  'fix(speech): use the iPhone voice from Spain\n\n- the wrong voice was picked when several were installed,\n  so words sounded Mexican\n- `speech.ts` now prefers Spain',
  'feat(progress)!: store lessons per course\n\n- make room for more languages\n\nBREAKING CHANGE: old backups can no longer be restored,\nso save a new one first',
  'docs(agents): update `AGENTS.md`\n\n# Please enter the commit message\n# ------------------------ >8 ------------------------\ndiff --git a/x.ts b/x.ts',
  'chore(deps): embed the font',
  "Merge branch 'main' into review",
  'fixup! feat(streak): add a freeze day',
])('accepts %j', (message) => expect(problemsIn(message)).toEqual([]))

test.each([
  ['', 'empty'],
  ['update stuff', 'must look like'],
  ['feat: add a freeze day', 'scope is missing'],
  ['feat(): add a freeze day', 'scope is missing'],
  ['feat(Streak Wall): add a freeze day', 'must be lowercase'],
  ['feature(streak): add a freeze day', 'not an allowed type'],
  ['feat(streak):add a freeze day', 'one space'],
  ['feat(streak): ', 'description after the colon is missing'],
  ['feat(streak): Add a freeze day', 'lowercase letter'],
  ['feat(streak): add a freeze day.', 'Remove the period'],
  ['feat(streak): added a freeze day', 'as a command'],
  [`feat(streak): ${'a'.repeat(73)}`, '73 characters'],
  ['feat(streak): add a freeze day\n- why', 'blank line'],
  ['feat(streak): add a freeze day\n\nBecause I travel.', '"- " bullet'],
  ['feat(streak): add a freeze day\n\n- why\n\nCo-Authored-By: Someone <a@b.c>', 'attribution'],
  ['feat(streak): add a freeze day\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)', 'attribution'],
  ['feat(streak)!: drop old backups', 'BREAKING CHANGE'],
  ['feat(streak): drop old backups\n\nBREAKING CHANGE: they no longer load', 'add "!"'],
  ['feat(streak): add a day to progress.ts', '`progress.ts`'],
])('rejects %j', (message, reason) => {
  const problems = problemsIn(message)
  expect(problems).toHaveLength(1)
  expect(problems[0]).toContain(reason)
})

test('reports every problem at once', () => {
  expect(problemsIn('Feature: Added things.\nmore').length).toBeGreaterThanOrEqual(5)
})

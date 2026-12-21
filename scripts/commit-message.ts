import { readFileSync } from 'node:fs'

const TYPES = ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert']
const MAX_DESCRIPTION = 72

/** Common first words that are not imperative. A list, because endings alone would also catch "embed" or "bring". */
const NOT_IMPERATIVE =
  /^(add|fix|updat|remov|chang|creat|improv|mov|renam|mak|us|implement|introduc|allow|support|show|clean|replac|test|document)(s|es|ed|d|ing)$/i

const ATTRIBUTION = /^\s*(co-authored-by:|signed-off-by:.*(claude|anthropic)|(🤖\s*)?generated (with|by)\b|🤖)/i
const FILE_NAME = /(?<![\w`])[\w./-]*\w\.(tsx?|mjs|jsx?|json|md|css|html|ya?ml|svg|png)\b/

/** Git writes these itself, and squashes the last three away later. */
const AUTOMATIC = /^(Merge |fixup! |squash! |amend! )/

/** Returns every reason the message breaks the convention in AGENTS.md; empty when it is fine. */
export function problemsIn(raw: string): string[] {
  const message = raw
    .split(/^# -+ >8 -+$/m)[0]
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .join('\n')
    .trim()
  if (!message) return ['The message is empty.']
  if (AUTOMATIC.test(message)) return []

  const problems: string[] = []
  const [header, ...rest] = message.split('\n')
  const parts = /^(?<type>[^\s():!]+)(\((?<scope>[^()]*)\))?(?<breaking>!)?:(?<space>\s*)(?<description>.*)$/.exec(header)?.groups

  if (!parts) {
    problems.push(`The first line must look like "<type>(<scope>): <description>", but it is "${header}".`)
  } else {
    const { type, scope, space, description } = parts
    if (!TYPES.includes(type)) problems.push(`"${type}" is not an allowed type. Use one of: ${TYPES.join(', ')}.`)
    if (!scope) problems.push(`The scope is missing. Name the part that changed: "${type}(<scope>): ...".`)
    else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(scope)) problems.push(`The scope "${scope}" must be lowercase words joined by hyphens.`)
    if (!description) problems.push('The description after the colon is missing.')
    else {
      if (space !== ' ') problems.push('Put exactly one space after the colon.')
      if (description.length > MAX_DESCRIPTION)
        problems.push(`The description is ${description.length} characters. Shorten it to ${MAX_DESCRIPTION} or fewer.`)
      if (/^\p{Lu}/u.test(description)) problems.push('Start the description with a lowercase letter.')
      if (/\.$/.test(description)) problems.push('Remove the period at the end of the description.')
      const first = description.split(' ')[0]
      if (NOT_IMPERATIVE.test(first)) problems.push(`Write the description as a command ("add", not "added" or "adds"): it starts with "${first}".`)
    }
  }

  if (rest.length && rest[0].trim()) problems.push('Leave one blank line between the first line and the body.')

  const footer = rest.findIndex((line) => line.startsWith('BREAKING CHANGE:'))
  const body = footer < 0 ? rest : rest.slice(0, footer)
  let inBullet = false
  for (const line of rest) if (ATTRIBUTION.test(line)) problems.push(`Remove the attribution line "${line.trim()}".`)
  for (const line of body) {
    if (!line.trim()) inBullet = false
    else if (line.startsWith('- ')) inBullet = true
    else if (!(inBullet && /^\s{2,}\S/.test(line)) && !ATTRIBUTION.test(line))
      problems.push(`Every body line must be a "- " bullet (indent wrapped lines by two spaces): "${line.trim()}".`)
  }

  if (footer >= 0 && !rest[footer].slice('BREAKING CHANGE:'.length).trim()) problems.push('Say what breaks after "BREAKING CHANGE:".')
  if (parts?.breaking && footer < 0) problems.push('"!" marks a breaking change, so add a "BREAKING CHANGE: <details>" footer.')
  if (parts && !parts.breaking && footer >= 0) problems.push('There is a "BREAKING CHANGE:" footer, so add "!" after the scope.')

  const file = FILE_NAME.exec(message.replace(/`[^`]*`/g, ''))
  if (file) problems.push(`Wrap file names in backticks: \`${file[0]}\`.`)

  return problems
}

if (import.meta.main) {
  const message = readFileSync(process.argv[2], 'utf8')
  const problems = problemsIn(message)
  if (problems.length) {
    console.error(
      [
        'COMMIT REJECTED: the message breaks the convention in AGENTS.md. Nothing was committed; your changes are still staged.',
        '',
        ...problems.map((p) => `- ${p}`),
        '',
        'Rewrite the message to fix every point above, then run the commit again. Do not skip this check with --no-verify.',
      ].join('\n'),
    )
    process.exit(1)
  }
}

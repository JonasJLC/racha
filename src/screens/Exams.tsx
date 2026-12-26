import { Chevron } from '../components/icons.tsx'
import { Tile } from '../components/Tile.tsx'
import { exams, examsById } from '../content/exams/index.ts'
import type { Exam } from '../content/exams/types.ts'
import { milestonesOf, paceOf, readinessOf, scoreOf, TARGET, weaknessesOf, type Focus, type Level, type Readiness } from '../engine/exam.ts'
import { streakOf, type Day } from '../engine/progress.ts'
import { MILESTONES, percent } from '../lib/exam-text.ts'
import { plural } from '../lib/plural.ts'
import { setSettings, useStore } from '../lib/store.ts'
import { useToday } from '../lib/today.ts'
import { Wall } from './Home.tsx'

const LEVELS: Record<Level, string> = {
  none: 'Ikke begyndt',
  basics: 'Grundlaget lægges',
  underway: 'Godt på vej',
  close: 'Næsten klar',
  ready: 'Klar til eksamen',
}

function advice({ level, domains, score }: Readiness): string {
  if (level === 'none') return 'Tag den første runde, så ser du her, hvor klar du er.'
  if (level === 'ready') return 'Hold det ved lige med en runde i ny og næ.'
  if (score >= TARGET.overall) return `Samlet er du der, men ${domains.filter((d) => d.score < TARGET.each).map((d) => d.domain.name).join(' og ')} halter.`
  return `Du er klar ved ${percent(TARGET.overall)} samlet og mindst ${percent(TARGET.each)} i hvert emne.`
}

function Bar({ share, target }: { share: number; target?: number }) {
  return (
    <span className="bar" aria-hidden="true">
      <span style={{ width: `${share * 100}%` }} />
      {target !== undefined && <i style={{ left: `${target * 100}%` }} />}
    </span>
  )
}

function ExamDate({ exam, day, today, readiness }: { exam: Exam; day?: Day; today: Day; readiness: Readiness }) {
  const { settings } = useStore()
  const pace = paceOf(readiness, day, today)
  const hint = !day
    ? 'Så regner appen ud, hvor meget du skal nå om dagen'
    : !pace
      ? 'Datoen er passeret'
      : [
          pace.days === 0 ? 'Det er i dag' : `Om ${plural(pace.days, 'dag', 'dage')}`,
          pace.perDay > 0 && `${plural(pace.perDay, 'nyt spørgsmål', 'nye spørgsmål')} om dagen, så når du dem alle`,
        ].filter(Boolean).join('. ')
  return (
    <label className="row">
      <span>
        Eksamensdato
        <span className="sub">{hint}</span>
      </span>
      <input
        type="date"
        className="date"
        value={day ?? ''}
        onChange={(e) => setSettings({ examDates: { ...settings.examDates, [exam.id]: e.target.value || undefined } })}
      />
    </label>
  )
}

export function Exams({ onStart, update }: { onStart: (exam: Exam, focus?: Focus) => void; update?: () => void }) {
  const { progress, settings } = useStore()
  const today = useToday()
  const exam = examsById[settings.exam ?? exams[0].id]
  const { days, answers } = progress.exams

  const readiness = readinessOf(exam, answers, today)
  const weak = weaknessesOf(exam, answers).slice(0, 3)
  const streak = streakOf(days, today)
  const score = scoreOf(progress.exams)
  const due = exam.questions.filter((q) => answers[q.id]?.due <= today).length
  const unseen = readiness.total - readiness.seen
  const outlook = [due && `${due} til gentagelse`, unseen && plural(unseen, 'nyt spørgsmål', 'nye spørgsmål')].filter(Boolean).join(' og ')

  return (
    <main className="screen exams">
      {update && (
        <button type="button" className="notice" onClick={update}>
          En ny version er klar. Tryk for at opdatere.
        </button>
      )}
      <div className="switch" role="group" aria-label="Vælg eksamen">
        {exams.map((e) => (
          <button key={e.id} type="button" aria-pressed={e === exam} onClick={() => setSettings({ exam: e.id })}>
            {e.name}
          </button>
        ))}
      </div>

      <h1>{LEVELS[readiness.level]}</h1>
      <p className="lead" lang="en">{exam.title}</p>
      <div className="readiness" role="img" aria-label={`Klar: ${percent(readiness.score)}. Målet er ${percent(TARGET.overall)}.`}>
        <strong>{percent(readiness.score)}</strong>
        <Bar share={readiness.score} target={TARGET.overall} />
      </div>
      <p className="lead">{advice(readiness)}</p>

      <button type="button" className="primary tall" onClick={() => onStart(exam)}>
        Start en runde på 5 minutter
      </button>
      <p className="lead center">{outlook || 'Alt er set. Runden tager det, der sidder løsest.'}</p>

      <ExamDate exam={exam} day={settings.examDates?.[exam.id]} today={today} readiness={readiness} />

      <section>
        <h2>Det driller</h2>
        {weak.length === 0 ? (
          <p className="sub">{readiness.seen < 10 ? 'Når du har svaret på lidt flere spørgsmål, står dine svage emner her.' : 'Ingen emner skiller sig ud lige nu.'}</p>
        ) : (
          <>
            <p className="sub">Tryk på et emne for at øve kun det. Det forsvinder herfra, når svarene sidder.</p>
            {weak.map(({ skill, domain, missed, answered }) => (
              <button key={skill.id} type="button" className="row" onClick={() => onStart(exam, { skill: skill.id })}>
                <span>
                  <span lang="en">{skill.name}</span>
                  <span className="sub">
                    {missed} af {answered} sidder ikke endnu · <span lang="en">{domain.name}</span>
                  </span>
                </span>
                <Chevron />
              </button>
            ))}
          </>
        )}
      </section>

      <section>
        <h2>Emner</h2>
        <p className="sub">Tryk for at øve et enkelt emne. Vægten er emnets omtrentlige andel af eksamen.</p>
        {readiness.domains.map(({ domain, score, seen, total }) => (
          <button key={domain.id} type="button" className="row domain" onClick={() => onStart(exam, { domain: domain.id })}>
            <span>
              <span className="line">
                <span lang="en">{domain.name}</span>
                <span className="count">{percent(score)}</span>
              </span>
              <Bar share={score} target={TARGET.each} />
              <span className="sub">
                Vægt {domain.weight} % · {seen} af {total} set
              </span>
            </span>
          </button>
        ))}
      </section>

      <section>
        <h2>{streak.current ? `${plural(streak.current, 'dag', 'dage')} i træk` : 'Din eksamensstime'}</h2>
        <p className="sub">
          Én runde giver dagens flise, uanset eksamen. {streak.freezes ? `${plural(streak.freezes, 'frysning klar', 'frysninger klar')}, hvis du misser en dag.` : 'Hver 7. dag giver en frysning, som redder stimen, hvis du misser en dag.'}
        </p>
        <Wall days={days} today={today} />
      </section>

      <section>
        <h2>Niveau {score.level}</h2>
        <Bar share={score.into / score.size} />
        <p className="sub">
          {score.xp} point i alt, {score.size - score.into} til niveau {score.level + 1}. Et rigtigt svar giver 10, et forkert 2 og en færdig runde 20.
        </p>
        <ul className="milestones">
          {milestonesOf(progress.exams, exams, today).map((m) => (
            <li key={m.id}>
              <span className="mini"><Tile state={m.done >= m.of ? 'laid' : 'ahead'} /></span>
              <span>
                {MILESTONES[m.id]}
                <span className="sub">{m.done >= m.of ? 'Nået' : m.id === 'covered' ? `${m.done} %` : `${m.done} af ${m.of}`}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="about">
        <h2>Sådan regnes det ud</h2>
        <p className="sub">
          Procenten er et skøn over, hvor meget af appens {readiness.total} spørgsmål du stadig kan om to uger, vægtet som eksamen. Usete og forkerte spørgsmål tæller som nul.
          {readiness.firstTry !== null && ` Du har svaret rigtigt i første forsøg på ${percent(readiness.firstTry)}.`}
        </p>
        <p className="sub">
          Spørgsmålene er skrevet til appen og er ikke officielle, så tag også en officiel prøveeksamen. {exam.pass}.{' '}
          <a href={exam.guide} target="_blank" rel="noreferrer">Officiel eksamensguide</a> fra {new Date(`${exam.guideDate}T12:00`).toLocaleDateString('da-DK', { dateStyle: 'long' })}.
        </p>
      </section>
    </main>
  )
}

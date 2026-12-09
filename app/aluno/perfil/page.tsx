"use client"
import Link from "next/link"
import { UserRound } from "@/components/icons"
import { useActiveStudent } from "@/lib/use-student"
import { sessionsOf } from "@/lib/metrics"
import { longestWeekStreak, medalDates, medalMissing, medalsOf } from "@/lib/medals"
import { FlipMedal } from "@/components/medal"
import { StudentPanel, ThreeMonths } from "@/components/student-panel"

const medalDateFmt = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric" })
const fmtMedalDate = (iso: string) => medalDateFmt.format(new Date(iso)).replace(/\./g, "").replace(/ de /g, " ")
import { Avatar, EmptyState } from "@/components/ui"
import { WaterSettingsPanel } from "@/components/health-cards"
import { PushToggle } from "@/components/push-toggle"
import { LinkPanel } from "@/components/link-ui"
import { MonthList } from "@/components/month-recap"
import { monthsWithWorkouts } from "@/lib/month-recap"

export default function PerfilAlunoPage() {
  const { d, student } = useActiveStudent()
  if (!student) {
    return (
      <EmptyState icon={UserRound} title="Escolha um aluno" action={<Link href="/aluno" className="btn btn-primary btn-sm">Escolher aluno</Link>}>
        Selecione um aluno para ver o perfil e as medalhas.
      </EmptyState>
    )
  }
  const history = sessionsOf(d, student.id)
  const medals = medalsOf(d, student.id)
  const got = medals.filter((m) => m.earned).length
  const dates = medalDates(d, student.id)
  return (
    <div className="fade-in">
      <div className="flex items-center gap-3">
        <Avatar name={student.name} />
        <div className="min-w-0">
          <h1 className="t-h1 truncate">{student.name}</h1>
          {student.goal && <p className="truncate text-muted">{student.goal}</p>}
        </div>
      </div>

      <dl className="stagger mt-5 grid grid-cols-3 gap-2">
        {[
          { l: "Treinos", v: String(history.length) },
          { l: "Sem. seguidas", v: String(longestWeekStreak(history)) },
          { l: "Medalhas", v: `${got}/${medals.length}` },
        ].map((x) => (
          <div key={x.l} className="card px-3 py-3">
            <dt className="text-xs text-muted">{x.l}</dt>
            <dd className="t-metric mt-1 text-2xl">{x.v}</dd>
          </div>
        ))}
      </dl>

      <h2 className="t-section mt-6">Medalhas</h2>
      <p className="mt-1 text-sm text-muted">Toque numa medalha para ver o verso.</p>
      <ul className="medal-grid mt-3">
        {medals.map((m, i) => {
          const date = m.earned ? dates[m.level] : null
          const miss = m.earned ? null : medalMissing(m.level, history)
          const label = `Medalha ${m.title}, ${m.rule}${m.earned ? (date ? `, conquistada em ${fmtMedalDate(date)}` : ", conquistada") : `, bloqueada. ${miss!.falta}`}`
          return (
            <li key={m.level} className={m.earned ? "medal-card" : "medal-card locked"}>
              <FlipMedal level={m.level} locked={!m.earned} size={88} label={label}>
                <b>{m.title}</b>
                <span>{m.rule}</span>
                {m.earned ? (
                  <>
                    {date && <em>{fmtMedalDate(date)}</em>}
                    <i>
                      nº {i + 1} de {medals.length}
                    </i>
                  </>
                ) : (
                  <>
                    <em>{miss!.falta}</em>
                    {miss!.progress && <i>{miss!.progress}</i>}
                  </>
                )}
              </FlipMedal>
              <b>{m.title}</b>
              <small>{m.earned ? m.rule : `${miss!.falta} · bloqueada`}</small>
            </li>
          )
        })}
      </ul>

      <ThreeMonths sessions={history} />
      <StudentPanel />

      <WaterSettingsPanel studentId={student.id} />

      <h2 className="t-section mt-6">Sua evolução por mês</h2>
      <MonthList months={monthsWithWorkouts(d, student.id)} hrefOf={(k) => `/aluno/evolucao/${k}`} />

      <div className="mt-4">
        <PushToggle />
      </div>

      <LinkPanel />
    </div>
  )
}

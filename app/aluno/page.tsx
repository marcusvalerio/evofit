"use client"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, Clock, Dumbbell, Pencil, Play, Plus } from "@/components/icons"
import { update, useDemoState } from "@/lib/store"
import { LinkRequests } from "@/components/link-ui"
import { startSession, uid } from "@/lib/actions"
import { useActiveStudent } from "@/lib/use-student"
import { inProgressSession, sessionProgress, sessionsOf, weekCount, weeklySeries } from "@/lib/metrics"
import { isSameDay, relativeDays } from "@/lib/date"
import { weekDays } from "@/lib/medals"
import { StudentChoices } from "@/components/student-shell"
import { cx, EmptyState, Progress } from "@/components/ui"
import { useToast } from "@/components/providers"
import { getExercise } from "@/lib/catalog"
import { useHealth } from "@/lib/health-client"
import { WaterCard, WaterOnboarding, WeightCard } from "@/components/health-cards"
import { useSyncExternalStore } from "react"
import { MonthRecapBanner } from "@/components/month-recap"
import { RECAP_SEEN_KEY, shouldShowRecapCard } from "@/lib/month-recap"

export default function AlunoHome() {
  const { d, student } = useActiveStudent()
  const toast = useToast()
  const router = useRouter()
  const solo = useDemoState().account?.solo === true
  const health = useHealth(student?.id ?? null)
  // Lido só no navegador para não divergir da renderização no servidor.
  const seen = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return localStorage.getItem(RECAP_SEEN_KEY)
      } catch {
        return null
      }
    },
    () => undefined,
  )

  if (!student) {
    return (
      <div className="fade-in">
        <h1 className="t-h1">Entrar como aluno</h1>
        <p className="mb-5 mt-1 text-muted">Sem login nesta demonstração. Escolha um aluno fictício para ver os treinos atribuídos a ele.</p>
        <StudentChoices
          students={d.students.filter((s) => s.status === "ativo")}
          current={null}
          onPick={(id, name) => {
            update((x) => ({ ...x, activeStudentId: id }))
            toast(`Você está vendo o app como ${name}.`, "info")
          }}
        />
      </div>
    )
  }

  const now = new Date()
  const workouts = d.workouts.filter((w) => w.studentIds.includes(student.id))
  const live = inProgressSession(d, student.id)
  const history = sessionsOf(d, student.id)
  const wk = weekCount(d, student.id, now)
  const dayName = (iso: string) => new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(new Date(iso)).replace(".", "")
  // Semanas completas seguidas batendo a meta (a semana atual entra só se já bateu).
  const weeks = weeklySeries(history, 26, now)
  let streak = 0
  for (let i = weeks.length - 1; i >= 0; i--) {
    const hit = weeks[i].count >= student.weeklyTarget
    if (i === weeks.length - 1 && !hit) continue
    if (!hit) break
    streak++
  }
  // Sugestão: o treino em andamento ou o que está há mais tempo sem ser feito.
  const next = workouts
    .map((workout) => ({
      workout,
      last: [...history].reverse().find((h) => h.workoutId === workout.id),
      est: Math.round(workout.items.reduce((a, i) => a + i.sets * (45 + i.restSec), 0) / 60),
    }))
    .sort((a, b) => (live?.workoutId === a.workout.id ? -1 : live?.workoutId === b.workout.id ? 1 : (a.last ? new Date(a.last.startedAt).getTime() : 0) - (b.last ? new Date(b.last.startedAt).getTime() : 0)))[0]

  // Semana de segunda a domingo: medalha pequena nos dias com treino concluído.
  const days = weekDays(history, now)
  const recapMonth = seen === undefined ? null : shouldShowRecapCard(d, student.id, now, seen)
  const others = workouts.filter((w) => w.id !== next?.workout.id)

  const start = (workoutId: string) => {
    if (!live) update((x) => startSession(x, student.id, workoutId, uid("se")))
    router.push(`/aluno/treino/${workoutId}`)
  }

  // primeira vez: passo do lembrete de água antes da tela inicial
  if (health.loaded && !health.settings) return <WaterOnboarding h={health} />

  return (
    <div className="fade-in">
      <LinkRequests />
      <h1 className="t-h1">Bora treinar, {student.name.split(" ")[0]}</h1>

      <section className="evo-week2" aria-label={`Meta da semana: ${wk} de ${student.weeklyTarget} treinos`}>
        <ol>
          {days.map(({ day, done, today }) => (
            <li key={day.toISOString()} className={cx(done && "is-done", today && "is-today")}>
              <span aria-hidden>{dayName(day.toISOString()).slice(0, 3)}</span>
              <span className="evo-hex">{done && <Check size={14} strokeWidth={2.5} aria-hidden />}</span>
              <span className="sr-only">
                {new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(day)}
                {today ? ", hoje" : ""}: {done ? "treinou" : "sem treino"}
              </span>
            </li>
          ))}
        </ol>
        <p className="evo-week2-foot" aria-hidden>
          <span>
            <b className="tabular">
              {wk}/{student.weeklyTarget}
            </b>{" "}
            {wk >= student.weeklyTarget ? "meta batida" : "na semana"}
          </span>
          {streak > 0 && <span className="is-streak">{streak} sem. seguidas</span>}
        </p>
      </section>

      {recapMonth && <MonthRecapBanner month={recapMonth} href={`/aluno/evolucao/${recapMonth}`} />}

      {/* Água e peso ficam logo abaixo da frequência da semana. */}
      <section className="mt-4 grid gap-3" aria-label="Hoje">
        <WaterCard h={health} />
        <WeightCard h={health} assessments={d.assessments.filter((a) => a.studentId === student.id)} />
      </section>

      {next && (
        <section className="evo-student-today ink mt-4" aria-label={live ? "Treino em andamento" : "Seu próximo treino"}>
          <p className="evo-student-kicker">{live ? "Em andamento" : "Próximo treino"}</p>
          <h2>
            <Link href={`/aluno/treino/${next.workout.id}`} className="hover:underline">
              {next.workout.name}
            </Link>
          </h2>
          <p className="evo-student-meta">
            <span>{next.workout.items.length} exercícios</span>
            <span>
              <Clock size={14} aria-hidden /> ~{next.est} min
            </span>
            {live ? (
              <span>
                {sessionProgress(live).done} de {sessionProgress(live).total} séries
              </span>
            ) : (
              <span>{next.last ? `último: ${relativeDays(next.last.startedAt, now)}` : "ainda não feito"}</span>
            )}
          </p>
          {live && (
            <div className="mt-3">
              <Progress value={sessionProgress(live).pct} label={`${sessionProgress(live).done} de ${sessionProgress(live).total} séries concluídas`} />
            </div>
          )}
          <button type="button" className="evo-student-primary-action" onClick={() => start(next.workout.id)} disabled={next.workout.items.length === 0}>
            <Play size={18} aria-hidden filled />
            {live ? "Continuar treino" : "Começar treino"}
          </button>
        </section>
      )}

      {workouts.length === 0 ? (
        <div className="mt-6">
          {solo ? (
            <EmptyState icon={Dumbbell} title="Monte sua primeira ficha" action={<Link href="/aluno/fichas/nova" className="btn btn-primary btn-sm"><Plus size={18} aria-hidden /> Nova ficha</Link>}>
              Escolha os exercícios na biblioteca, com demonstração de cada um.
            </EmptyState>
          ) : (
            <EmptyState icon={Dumbbell} title="Nenhum treino liberado">
              Seu personal ainda não liberou uma ficha para você. Assim que ele liberar, ela aparece aqui.
            </EmptyState>
          )}
        </div>
      ) : (
        others.length > 0 && (
          <section aria-labelledby="outros-treinos">
            <h2 id="outros-treinos" className="t-section mb-2 mt-6">
              Outros treinos
            </h2>
            <ul className="grid gap-3">
              {others.map((w, i) => {
                const last = [...history].reverse().find((s) => s.workoutId === w.id)
                const doneToday = last && isSameDay(new Date(last.startedAt), now)
                // O primeiro da fila (o que está há mais tempo sem ser feito) é o próximo depois do de hoje.
                const isNext = i === 0 && !live
                const names = w.items.map((it) => getExercise(d, it.exerciseId)?.name ?? "Exercício")
                return (
                  <li key={w.id} className={cx("evo-wcard", isNext && "is-next")}>
                    <div className="flex items-center justify-between gap-3">
                      <h3>
                        <Link href={`/aluno/treino/${w.id}`} className="hover:underline">
                          {w.name}
                        </Link>
                      </h3>
                      {isNext ? (
                        <span className="evo-tag is-accent">
                          <span>
                            <i aria-hidden />
                            Próximo
                          </span>
                        </span>
                      ) : (
                        (doneToday || last) && <span className="text-[13px] text-muted">{doneToday ? "feito hoje" : relativeDays(last!.startedAt, now)}</span>
                      )}
                    </div>
                    <p>
                      {names.slice(0, 5).join(", ")}
                      {names.length > 5 ? "…" : ""}
                    </p>
                    <button type="button" className="evo-wcard-go" onClick={() => start(w.id)} disabled={w.items.length === 0 || !!live}>
                      Começar treino
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      )}
      {solo && workouts.length > 0 && (
        <section aria-labelledby="minhas-fichas" className="mt-7">
          <h2 id="minhas-fichas" className="t-eyebrow mb-2">Minhas fichas</h2>
          <ul className="divide-y divide-line">
            {workouts.map((w) => (
              <li key={w.id}>
                <Link href={`/aluno/fichas/${w.id}`} className="flex min-h-12 items-center gap-3 py-2">
                  <span className="min-w-0 flex-1 truncate font-semibold">{w.name}</span>
                  <Pencil size={18} aria-hidden className="text-muted" />
                  <span className="sr-only">Editar</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/aluno/fichas/nova" className="btn btn-outline mt-3 w-full">
            <Plus size={18} aria-hidden /> Nova ficha
          </Link>
        </section>
      )}
    </div>
  )
}

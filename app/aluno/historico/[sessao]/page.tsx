"use client"
import { useMemo } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft } from "@/components/icons"
import { useActiveStudent } from "@/lib/use-student"
import { sessionsOf, sessionVolume } from "@/lib/metrics"
import { durationMin, fmtTime } from "@/lib/date"
import { getExercise } from "@/lib/catalog"
import { muscleSplit, recordSets, splitSessionNote } from "@/lib/student-stats"
import { ExerciseThumb } from "@/components/exercise"
import { NotFoundState } from "@/components/ui"

const dayFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "short" })
const kg = (n: number | null) => (n == null ? "—" : String(n).replace(".", ","))

export default function DetalheTreinoPage() {
  const { sessao } = useParams<{ sessao: string }>()
  const { d, student } = useActiveStudent()
  const all = useMemo(() => (student ? sessionsOf(d, student.id) : []), [d, student])
  const s = all.find((x) => x.id === sessao)
  const records = useMemo(() => (s ? recordSets(all, s) : new Set<string>()), [all, s])
  if (!student || !s) {
    return (
      <NotFoundState title="Treino não encontrado" href="/aluno/historico" cta="Ver histórico">
        Este treino não está no seu histórico.
      </NotFoundState>
    )
  }
  const done = s.sets.filter((x) => x.done)
  const split = muscleSplit(done.map((x) => getExercise(d, x.exerciseId)?.group ?? "Outros"))
  const groups = new Map<string, typeof s.sets>()
  for (const x of s.sets) groups.set(x.itemId, [...(groups.get(x.itemId) ?? []), x])
  const vol = sessionVolume(s)
  const note = splitSessionNote(s.note)
  return (
    <div className="fade-in">
      <div className="evo-top">
        <Link href="/aluno/historico" className="evo-run-ic" aria-label="Voltar ao histórico">
          <ArrowLeft size={20} aria-hidden />
        </Link>
        <h1>Detalhes do treino</h1>
      </div>
      <article className="card mt-2 p-4 !shadow-none">
        <p className="text-[13px] text-muted">
          {dayFmt.format(new Date(s.startedAt)).replace(".", "")} · {fmtTime(s.startedAt)}
        </p>
        <h2 className="mt-1 font-[family-name:var(--font-display)] text-[22px] font-medium tracking-[-0.02em]">{s.workoutName}</h2>
        <dl className="evo-stats3">
          <div>
            <dt>Tempo</dt>
            <dd className="tabular">{durationMin(s.startedAt, s.finishedAt)}min</dd>
          </div>
          <div>
            <dt>Volume</dt>
            <dd className="tabular">{Math.round(vol).toLocaleString("pt-BR")} kg</dd>
          </div>
          <div>
            <dt>Séries</dt>
            <dd className="tabular">{done.length}</dd>
          </div>
        </dl>

        {split.length > 0 && (
          <section aria-labelledby="divisao" className="mt-5">
            <h3 id="divisao" className="evo-label">
              Divisão muscular
            </h3>
            <ul className="evo-split">
              {split.map((g) => (
                <li key={g.group}>
                  <span className="truncate">{g.group}</span>
                  <i aria-hidden>
                    <b style={{ width: `${g.pct}%` }} />
                  </i>
                  <span className="tabular">{g.pct}%</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <h3 className="evo-label mt-6">Exercícios</h3>
        {[...groups.values()].map((sets) => {
          const ex = getExercise(d, sets[0].exerciseId)
          const own = note.byExercise[sets[0].exerciseName]
          return (
            <section key={sets[0].itemId} aria-label={sets[0].exerciseName}>
              <Link href={`/aluno/exercicio/${encodeURIComponent(sets[0].exerciseId)}`} className="evo-exhead">
                {ex ? <ExerciseThumb ex={ex} className="evo-ex-img" /> : <span className="thumb evo-ex-img" />}
                <b>{sets[0].exerciseName}</b>
              </Link>
              {own && <p className="evo-lift-note">{own}</p>}
              <ul className="evo-setlist">
                <li className="is-head" aria-hidden>
                  <span>Série</span>
                  <span>Peso e repetições</span>
                </li>
                {sets.map((x) => (
                  <li key={x.setIndex}>
                    <span className="tabular">{x.setIndex + 1}</span>
                    <span className={x.done ? "tabular" : "text-muted"}>
                      {x.done ? (x.load != null ? `${kg(x.load)} kg × ${x.reps ?? "—"}` : `${x.reps ?? "—"} reps`) : "não feita"}
                      {records.has(`${x.itemId}:${x.setIndex}`) && (
                        <span className="evo-tag is-gold">
                          <span>
                            <i aria-hidden />
                            Recorde
                          </span>
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        {note.free && <p className="mt-5 border-t border-line pt-3 text-sm">“{note.free}”</p>}
      </article>
    </div>
  )
}

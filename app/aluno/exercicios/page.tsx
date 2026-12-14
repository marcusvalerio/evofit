"use client"
import Link from "next/link"
import { ArrowLeft, ChevronRight, Dumbbell } from "@/components/icons"
import { useActiveStudent } from "@/lib/use-student"
import { sessionsOf } from "@/lib/metrics"
import { getExercise } from "@/lib/catalog"
import { ExerciseThumb } from "@/components/exercise"
import { EmptyState } from "@/components/ui"

/** Exercícios que o aluno já fez (ao menos uma série concluída), do mais recente ao mais antigo. */
export default function ExerciciosPage() {
  const { d, student } = useActiveStudent()
  const done = new Map<string, { name: string; last: string; times: number }>()
  if (student)
    for (const s of sessionsOf(d, student.id)) {
      const ids = new Set(s.sets.filter((x) => x.done).map((x) => x.exerciseId))
      for (const id of ids) {
        const cur = done.get(id)
        const name = s.sets.find((x) => x.exerciseId === id)!.exerciseName
        done.set(id, { name, last: cur && cur.last > s.startedAt ? cur.last : s.startedAt, times: (cur?.times ?? 0) + 1 })
      }
    }
  const list = [...done.entries()].sort((a, b) => b[1].last.localeCompare(a[1].last))
  return (
    <div className="fade-in">
      <div className="evo-top">
        <Link href="/aluno/perfil" className="evo-run-ic" aria-label="Voltar ao perfil">
          <ArrowLeft size={20} aria-hidden />
        </Link>
        <h1>Exercícios</h1>
      </div>
      {list.length === 0 ? (
        <EmptyState icon={Dumbbell} title="Nenhum exercício ainda">
          Conclua um treino para ver aqui os exercícios que você já fez.
        </EmptyState>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {list.map(([id, x]) => {
            const ex = getExercise(d, id)
            return (
              <li key={id}>
                <Link href={`/aluno/exercicio/${encodeURIComponent(id)}`} className="flex min-h-16 items-center gap-3 py-2">
                  {ex ? <ExerciseThumb ex={ex} className="evo-ex-img" /> : <span className="thumb evo-ex-img" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{x.name}</span>
                    <span className="block text-sm text-muted tabular">
                      {ex?.group ? `${ex.group} · ` : ""}
                      {x.times} {x.times === 1 ? "treino" : "treinos"}
                    </span>
                  </span>
                  <ChevronRight size={18} aria-hidden className="text-muted" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

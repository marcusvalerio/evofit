"use client"
import Link from "next/link"
import { ArrowLeft } from "@/components/icons"
import { useActiveStudent } from "@/lib/use-student"
import { useHealth } from "@/lib/health-client"
import { WeightCard } from "@/components/health-cards"
import { assessmentsOf, bodyFat } from "@/lib/assessment"
import { fmtIsoDay } from "@/lib/date"

const n = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })

/** Medidas: peso (com registro do aluno) e as avaliações feitas pelo personal. */
export default function MedidasPage() {
  const { d, student } = useActiveStudent()
  const health = useHealth(student?.id ?? null)
  const list = student ? [...assessmentsOf(d, student.id)].reverse() : []
  return (
    <div className="fade-in">
      <div className="evo-top">
        <Link href="/aluno/perfil" className="evo-run-ic" aria-label="Voltar ao perfil">
          <ArrowLeft size={20} aria-hidden />
        </Link>
        <h1>Medidas</h1>
      </div>
      {student && (
        <div className="mt-2">
          <WeightCard h={health} assessments={list} />
        </div>
      )}
      <h2 className="evo-label mt-6">Avaliações</h2>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Suas avaliações físicas aparecem aqui quando o seu personal registrar.</p>
      ) : (
        <ul className="mt-2 grid gap-3">
          {list.map((a) => {
            const fat = bodyFat(a)
            return (
              <li key={a.id} className="card p-4 !shadow-none">
                <p className="text-[13px] text-muted">{fmtIsoDay(a.date)}</p>
                <dl className="evo-stats3">
                  <div>
                    <dt>Peso</dt>
                    <dd className="tabular">{a.weightKg != null ? `${n(a.weightKg)} kg` : "—"}</dd>
                  </div>
                  <div>
                    <dt>Gordura</dt>
                    <dd className="tabular">{fat ? `${n(fat.pct)}%` : "—"}</dd>
                  </div>
                  {a.circumferences.cintura != null && (
                    <div>
                      <dt>Cintura</dt>
                      <dd className="tabular">{n(a.circumferences.cintura)} cm</dd>
                    </div>
                  )}
                </dl>
                {a.notes && <p className="mt-2 text-sm">{a.notes}</p>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

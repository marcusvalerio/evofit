"use client"
import { useState } from "react"
import Link from "next/link"
import type { Session } from "@/lib/types"
import { Activity, CalendarCheck, Dumbbell, Ruler } from "@/components/icons"
import { weeklyBars, type BarMetric } from "@/lib/student-stats"
import { fmtDate } from "@/lib/date"

const METRICS: { id: BarMetric; label: string; unit: string }[] = [
  { id: "dur", label: "Duração", unit: "min" },
  { id: "vol", label: "Volume", unit: "kg" },
  { id: "rep", label: "Repetições", unit: "reps" },
]

const fmtTotal = (m: BarMetric, v: number) =>
  m === "dur" ? (v >= 60 ? `${Math.floor(v / 60)}h ${v % 60}min` : `${v} min`) : `${Math.round(v).toLocaleString("pt-BR")} ${m === "vol" ? "kg" : "reps"}`

/** Perfil: barras por semana dos últimos 3 meses (13 semanas) com seletor de métrica. */
export function ThreeMonths({ sessions }: { sessions: Session[] }) {
  const [m, setM] = useState<BarMetric>("dur")
  const bars = weeklyBars(sessions, m, 13)
  const max = Math.max(1, ...bars.map((b) => b.value))
  const total = bars.reduce((a, b) => a + b.value, 0)
  const unit = METRICS.find((x) => x.id === m)!.unit
  return (
    <section aria-labelledby="tres-meses" className="mt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="tres-meses" className="evo-label">
          Últimos 3 meses
        </h2>
        <span className="t-metric text-[15px]">{fmtTotal(m, total)}</span>
      </div>
      <figure className="evo-bars" role="img" aria-label={`${METRICS.find((x) => x.id === m)!.label} por semana: ${bars.map((b) => `semana de ${fmtDate(b.start.toISOString())}, ${b.value} ${unit}`).join("; ")}`}>
        {bars.map((b, i) => (
          <span key={i} className={i === bars.length - 1 ? "is-cur" : undefined} style={{ height: `${Math.max(1.5, (b.value / max) * 100)}%` }} />
        ))}
      </figure>
      <div className="evo-seg" role="radiogroup" aria-label="Métrica do gráfico">
        {METRICS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={m === x.id} onClick={() => setM(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
    </section>
  )
}

/** Atalhos do perfil. */
export function StudentPanel() {
  return (
    <nav aria-labelledby="painel" className="mt-6">
      <h2 id="painel" className="evo-label">
        Painel
      </h2>
      <div className="evo-panel">
        <Link href="/aluno/historico">
          <Activity size={20} aria-hidden /> Estatísticas
        </Link>
        <Link href="/aluno/exercicios">
          <Dumbbell size={20} aria-hidden /> Exercícios
        </Link>
        <Link href="/aluno/medidas">
          <Ruler size={20} aria-hidden /> Medidas
        </Link>
        <Link href="/aluno/calendario">
          <CalendarCheck size={20} aria-hidden /> Calendário
        </Link>
      </div>
    </nav>
  )
}

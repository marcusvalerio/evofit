"use client"
import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, ChevronLeft, ChevronRight } from "@/components/icons"
import { useActiveStudent } from "@/lib/use-student"
import { sessionsOf } from "@/lib/metrics"
import { monthCalendar } from "@/lib/student-stats"

const WEEK = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]
const monthFmt = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" })

/** Calendário simples do mês: dias com treino concluído em verde-água. */
export default function CalendarioPage() {
  const { d, student } = useActiveStudent()
  const now = new Date()
  const [cur, setCur] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const sessions = student ? sessionsOf(d, student.id) : []
  const weeks = monthCalendar(cur.y, cur.m, sessions, now)
  const trained = weeks.flat().filter((c) => c?.trained).length
  const label = monthFmt.format(new Date(cur.y, cur.m, 1))
  const move = (delta: number) => setCur(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }))
  const isFuture = cur.y > now.getFullYear() || (cur.y === now.getFullYear() && cur.m >= now.getMonth())
  return (
    <div className="fade-in">
      <div className="evo-top">
        <Link href="/aluno/perfil" className="evo-run-ic" aria-label="Voltar ao perfil">
          <ArrowLeft size={20} aria-hidden />
        </Link>
        <h1>Calendário</h1>
      </div>
      <section className="card mt-2 p-4 !shadow-none" aria-labelledby="mes">
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="evo-run-ic" onClick={() => move(-1)} aria-label="Mês anterior">
            <ChevronLeft size={20} aria-hidden />
          </button>
          <h2 id="mes" className="text-center font-[family-name:var(--font-display)] text-[17px] font-medium first-letter:uppercase" aria-live="polite">
            {label}
          </h2>
          <button type="button" className="evo-run-ic disabled:opacity-40" onClick={() => move(1)} disabled={isFuture} aria-label="Próximo mês">
            <ChevronRight size={20} aria-hidden />
          </button>
        </div>
        <table className="evo-cal mt-3">
          <caption className="sr-only">
            {label}: {trained} {trained === 1 ? "dia treinado" : "dias treinados"}
          </caption>
          <thead>
            <tr>
              {WEEK.map((w) => (
                <th key={w} scope="col">
                  {w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((w, i) => (
              <tr key={i}>
                {w.map((c, j) => (
                  <td key={j} className={[c?.trained && "is-on", c?.today && "is-today"].filter(Boolean).join(" ") || undefined} aria-current={c?.today ? "date" : undefined}>
                    {c && (
                      <>
                        <span className="tabular">{c.day}</span>
                        {c.trained && <span className="sr-only">, treinou</span>}
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-center text-sm text-muted tabular">
          {trained} {trained === 1 ? "dia treinado" : "dias treinados"} no mês
        </p>
      </section>
    </div>
  )
}

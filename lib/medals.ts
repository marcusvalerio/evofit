import type { DemoData, Session } from "./types"
import { personalRecords, sessionsOf, weeklySeries } from "./metrics"
import { DAY_MS, addDays, isSameDay, startOfWeek } from "./date"

export type MedalLevel = "bronze" | "prata" | "ouro" | "absoluto"
export interface Medal {
  level: MedalLevel
  title: string
  rule: string
  earned: boolean
}

export const MEDAL_RULES: { level: MedalLevel; title: string; rule: string }[] = [
  { level: "bronze", title: "Bronze", rule: "10 treinos" },
  { level: "prata", title: "Prata", rule: "4 semanas seguidas" },
  { level: "ouro", title: "Ouro", rule: "Recorde pessoal" },
  { level: "absoluto", title: "Absoluto", rule: "100 treinos" },
]

/** Maior sequência de semanas seguidas com pelo menos um treino concluído. */
export function longestWeekStreak(sessions: Session[], now = new Date()) {
  const weeks = weeklySeries(sessions, 104, now)
  let best = 0
  let cur = 0
  for (const w of weeks) {
    cur = w.count > 0 ? cur + 1 : 0
    best = Math.max(best, cur)
  }
  return best
}

/** Medalhas do aluno, calculadas a partir das sessões concluídas (nada novo é guardado). */
export function medalsOf(d: DemoData, studentId: string, now = new Date()): Medal[] {
  const list = sessionsOf(d, studentId)
  const earned: Record<MedalLevel, boolean> = {
    bronze: list.length >= 10,
    prata: longestWeekStreak(list, now) >= 4,
    ouro: list.some((s) => personalRecords(d, s).length > 0),
    absoluto: list.length >= 100,
  }
  return MEDAL_RULES.map((r) => ({ ...r, earned: earned[r.level] }))
}

/** Medalhas que passaram a valer com esta sessão (para o momento de ganhar no fim do treino). */
export function medalsEarnedBy(d: DemoData, session: Session, now = new Date()): Medal[] {
  const without: DemoData = { ...d, sessions: d.sessions.filter((s) => s.id !== session.id) }
  const before = medalsOf(without, session.studentId, now)
  return medalsOf(d, session.studentId, now).filter((m, i) => m.earned && !before[i].earned)
}

/** Data (ISO) em que cada medalha passou a valer, tirada das sessões; null se não der para saber. */
export function medalDates(d: DemoData, studentId: string): Record<MedalLevel, string | null> {
  const list = [...sessionsOf(d, studentId)].sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  const when = (s: Session | undefined) => (s ? (s.finishedAt ?? s.startedAt) : null)
  let prata: Session | undefined
  let run = 0
  let lastWeek: number | null = null
  for (const s of list) {
    const w = startOfWeek(new Date(s.startedAt)).getTime()
    if (w === lastWeek) continue
    run = lastWeek !== null && Math.round((w - lastWeek) / DAY_MS) === 7 ? run + 1 : 1
    lastWeek = w
    if (run >= 4) {
      prata = s
      break
    }
  }
  return {
    bronze: when(list[9]),
    prata: when(prata),
    ouro: when(list.find((s) => personalRecords(d, s).length > 0)),
    absoluto: when(list[99]),
  }
}

/** O que falta para uma medalha bloqueada, com os números reais do aluno. */
export function medalMissing(level: MedalLevel, sessions: Session[], now = new Date()): { falta: string; progress: string | null } {
  const many = (n: number, one: string, more: string) => `${n === 1 ? "Falta" : "Faltam"} ${n} ${n === 1 ? one : more}`
  const count = sessions.filter((s) => s.status === "concluida").length
  if (level === "bronze" || level === "absoluto") {
    const goal = level === "bronze" ? 10 : 100
    return { falta: many(Math.max(0, goal - count), "treino", "treinos"), progress: `${Math.min(count, goal)} de ${goal}` }
  }
  if (level === "prata") {
    const best = Math.min(4, longestWeekStreak(sessions, now))
    return { falta: many(4 - best, "semana seguida", "semanas seguidas"), progress: `${best} de 4` }
  }
  return { falta: "Bata um recorde de carga", progress: null }
}

/** Seg a Dom da semana de `now`: quais dias têm treino concluído. */
export function weekDays(sessions: Session[], now = new Date()) {
  const start = startOfWeek(now)
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i)
    const done = sessions.some((s) => s.status === "concluida" && isSameDay(new Date(s.startedAt), day))
    return { day, done, today: isSameDay(day, now) }
  })
}

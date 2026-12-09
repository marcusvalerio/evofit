import type { Session, SetLog } from "./types"
import { addDays, isSameDay, startOfWeek } from "./date"

/* Funções puras das telas do aluno: anterior, 1RM, divisão muscular, anilhas, gráficos e calendário. */

const num = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",")

/** Coluna "Anterior": "50kg × 12" a partir do que foi feito na mesma série da última vez. */
export function previousLabel(p: { load: number | null; reps: number | null } | null | undefined) {
  if (!p || (p.load == null && p.reps == null)) return "—"
  if (p.load == null) return `${p.reps} reps`
  return `${num(p.load)}kg × ${p.reps ?? "—"}`
}

/** 1RM estimado pela fórmula de Epley. Uma repetição = a própria carga. */
export function epley1RM(load: number, reps: number) {
  if (!(load > 0) || !(reps > 0)) return 0
  if (reps === 1) return load
  return Math.round(load * (1 + reps / 30) * 10) / 10
}

/** Divisão muscular em % a partir do grupo de cada série feita. Soma 100 (maior resto). */
export function muscleSplit(groups: string[]): { group: string; pct: number }[] {
  if (!groups.length) return []
  const count = new Map<string, number>()
  for (const g of groups) count.set(g, (count.get(g) ?? 0) + 1)
  const raw = [...count.entries()].map(([group, n]) => ({ group, exact: (n / groups.length) * 100 }))
  const out = raw.map((r) => ({ group: r.group, pct: Math.floor(r.exact), rest: r.exact - Math.floor(r.exact) }))
  let left = 100 - out.reduce((a, r) => a + r.pct, 0)
  for (const r of [...out].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break
    r.pct++
    left--
  }
  return out.map(({ group, pct }) => ({ group, pct })).sort((a, b) => b.pct - a.pct || a.group.localeCompare(b.group))
}

export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const

/** Anilhas por lado para chegar ao peso total com a barra (padrão 20 kg). `rest` = o que não fecha. */
export function platesPerSide(target: number, bar = 20, plates: readonly number[] = PLATES) {
  let side = Math.max(0, (target - bar) / 2)
  const out: number[] = []
  for (const p of plates) {
    while (side >= p - 1e-9) {
      out.push(p)
      side -= p
    }
  }
  return { plates: out, rest: Math.round(side * 2 * 100) / 100 }
}

export type BarMetric = "dur" | "vol" | "rep"

const doneSets = (s: Session) => s.sets.filter((x) => x.done)
export const setVolume = (x: Pick<SetLog, "load" | "reps">) => (x.load ?? 0) * (x.reps ?? 0)

/** Valor de uma sessão na métrica: minutos, kg levantados ou repetições. */
export function sessionMetric(s: Session, m: BarMetric) {
  if (m === "dur") return s.finishedAt ? Math.max(0, Math.round((new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime()) / 60000)) : 0
  if (m === "vol") return Math.round(doneSets(s).reduce((a, x) => a + setVolume(x), 0))
  return doneSets(s).reduce((a, x) => a + (x.reps ?? 0), 0)
}

/** Barras semanais (a última é a semana atual) com a soma da métrica nas sessões concluídas. */
export function weeklyBars(sessions: Session[], m: BarMetric, weeks = 13, now = new Date()) {
  const first = addDays(startOfWeek(now), -7 * (weeks - 1))
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(first, 7 * i)
    const end = addDays(start, 7).getTime()
    const value = sessions
      .filter((s) => s.status === "concluida" && new Date(s.startedAt).getTime() >= start.getTime() && new Date(s.startedAt).getTime() < end)
      .reduce((a, s) => a + sessionMetric(s, m), 0)
    return { start, value }
  })
}

/** Calendário do mês (semanas começando na segunda). null = fora do mês. */
export function monthCalendar(year: number, month: number, sessions: Session[], now = new Date()) {
  const first = new Date(year, month, 1)
  const days = new Date(year, month + 1, 0).getDate()
  const lead = (first.getDay() + 6) % 7
  const cells: ({ day: number; trained: boolean; today: boolean } | null)[] = Array.from({ length: lead }, () => null)
  for (let d = 1; d <= days; d++) {
    const date = new Date(year, month, d)
    cells.push({ day: d, trained: sessions.some((s) => s.status === "concluida" && isSameDay(new Date(s.startedAt), date)), today: isSameDay(date, now) })
  }
  while (cells.length % 7) cells.push(null)
  const weeks: (typeof cells)[] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export type ExMetric = "peso" | "1rm" | "vol"
export type ExPeriod = "3m" | "ano" | "tudo"

/** Um ponto por sessão em que o exercício foi feito: maior peso, melhor 1RM estimado ou volume. */
export function exerciseSeries(sessions: Session[], exerciseId: string, m: ExMetric, period: ExPeriod, now = new Date()) {
  const from = period === "tudo" ? -Infinity : new Date(now.getFullYear(), now.getMonth() - (period === "3m" ? 3 : 12), now.getDate()).getTime()
  return sessions
    .filter((s) => s.status === "concluida" && new Date(s.startedAt).getTime() >= from)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .map((s) => {
      const sets = s.sets.filter((x) => x.exerciseId === exerciseId && x.done)
      if (!sets.length) return null
      const value =
        m === "peso"
          ? Math.max(0, ...sets.map((x) => x.load ?? 0))
          : m === "1rm"
            ? Math.max(0, ...sets.map((x) => epley1RM(x.load ?? 0, x.reps ?? 0)))
            : Math.round(sets.reduce((a, x) => a + setVolume(x), 0))
      return { date: s.startedAt, value }
    })
    .filter((p): p is { date: string; value: number } => p !== null)
}

/** Recordes pessoais do exercício em todas as sessões concluídas. */
export function exerciseRecords(sessions: Session[], exerciseId: string) {
  let maxLoad = 0
  let best1RM = 0
  let bestSet: { load: number; reps: number } | null = null
  let bestVolume = 0
  for (const s of sessions) {
    if (s.status !== "concluida") continue
    let vol = 0
    for (const x of s.sets) {
      if (x.exerciseId !== exerciseId || !x.done) continue
      const load = x.load ?? 0
      const reps = x.reps ?? 0
      vol += load * reps
      if (load > maxLoad) maxLoad = load
      const rm = epley1RM(load, reps)
      if (rm > best1RM) best1RM = rm
      if (load * reps > 0 && (!bestSet || load * reps > bestSet.load * bestSet.reps)) bestSet = { load, reps }
    }
    if (vol > bestVolume) bestVolume = Math.round(vol)
  }
  return { maxLoad, best1RM, bestSet, bestVolume }
}

/**
 * Séries que bateram recorde de carga na sessão (maior carga do exercício acima de tudo o que veio antes).
 * Chave: "itemId:setIndex". Primeira vez não conta.
 */
export function recordSets(sessions: Session[], session: Session) {
  const best = new Map<string, number>()
  for (const s of sessions) {
    if (s.id === session.id || s.status !== "concluida" || s.startedAt >= session.startedAt) continue
    for (const x of s.sets) if (x.done && x.load != null && x.load > (best.get(x.exerciseId) ?? 0)) best.set(x.exerciseId, x.load)
  }
  const top = new Map<string, SetLog>()
  for (const x of session.sets) {
    const prev = best.get(x.exerciseId)
    if (!x.done || x.load == null || prev === undefined || x.load <= prev) continue
    const cur = top.get(x.exerciseId)
    if (!cur || x.load > (cur.load ?? 0)) top.set(x.exerciseId, x)
  }
  return new Set([...top.values()].map((x) => `${x.itemId}:${x.setIndex}`))
}

/* ---------- Nota por exercício, guardada no note da sessão (retrocompatível) ---------- */

const NOTE_MARK = "• "

/** Separa o note da sessão em texto livre e notas por exercício ("• Nome: texto"). */
export function splitSessionNote(note: string) {
  const free: string[] = []
  const byExercise: Record<string, string> = {}
  for (const line of note.split("\n")) {
    const m = line.startsWith(NOTE_MARK) ? /^• (.+?): (.*)$/.exec(line) : null
    if (m) byExercise[m[1]] = m[2]
    else free.push(line)
  }
  return { free: free.join("\n").trim(), byExercise }
}

/** Monta o note da sessão: texto livre + uma linha por exercício com nota. Respeita o limite de 300. */
export function joinSessionNote(free: string, byExercise: Record<string, string>, max = 300) {
  const lines = Object.entries(byExercise)
    .map(([k, v]) => [k.replace(/[:\n]/g, " ").trim(), v.replace(/\n/g, " ").trim()] as const)
    .filter(([k, v]) => k && v)
    .map(([k, v]) => `${NOTE_MARK}${k}: ${v}`)
  return [free.trim(), ...lines].filter(Boolean).join("\n").slice(0, max)
}

/* ---------- Teclado numérico ---------- */

export type PadKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "," | "del" | "+" | "-"

/** Aplica uma tecla ao valor (texto com vírgula). kg aceita decimal e passo 2,5; reps é inteiro, passo 1. */
export function applyPadKey(value: string, key: PadKey, field: "kg" | "reps"): string {
  if (key === "del") return value.slice(0, -1)
  if (key === "+" || key === "-") {
    const step = field === "kg" ? 2.5 : 1
    const cur = parseFloat(value.replace(",", ".")) || 0
    const next = Math.max(0, Math.round((cur + (key === "+" ? step : -step)) * 100) / 100)
    return String(next).replace(".", ",")
  }
  if (key === ",") {
    if (field === "reps" || value.includes(",")) return value
    return (value || "0") + ","
  }
  const next = value === "0" ? key : value + key
  const [, dec] = next.split(",")
  if (dec && dec.length > 2) return value
  return next.length > 6 ? value : next
}

/** Texto do teclado → número salvo (null se vazio). */
export function padValue(value: string, field: "kg" | "reps"): number | null {
  if (value === "" || value === ",") return null
  const n = parseFloat(value.replace(",", "."))
  if (!Number.isFinite(n)) return null
  return field === "reps" ? Math.max(0, Math.round(n)) : Math.max(0, n)
}

/** Descanso prescrito por extenso: "1min 20s", "45s", "2min". */
export function restLabel(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  if (!m) return `${s}s`
  return s ? `${m}min ${s}s` : `${m}min`
}

import type { DemoData, Session } from "./types"
import { personalRecords, sessionVolume, sessionsOf } from "./metrics"
import { durationMin } from "./date"
import { medalDates, MEDAL_RULES, type MedalLevel } from "./medals"
import { getExercise } from "./catalog"
import type { MuscleKey } from "./body-shapes"

/** Resumo do mês, calculado só das sessões concluídas. Datas no fuso de São Paulo. */
export const RECAP_TZ = "America/Sao_Paulo"

const partsFmt = new Intl.DateTimeFormat("en-CA", { timeZone: RECAP_TZ, year: "numeric", month: "2-digit", day: "2-digit" })

/** "2026-11-30" no fuso de São Paulo. */
export function spDay(iso: string | Date) {
  return partsFmt.format(typeof iso === "string" ? new Date(iso) : iso)
}
/** "2026-11" no fuso de São Paulo. */
export const spMonth = (iso: string | Date) => spDay(iso).slice(0, 7)

export function isMonthKey(k: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(k)
  return !!m && Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[1]) >= 2000 && Number(m[1]) <= 2100
}

export function shiftMonth(k: string, n: number) {
  const [y, m] = k.split("-").map(Number)
  const t = y * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`
}

/** Mês anterior ao de `now` (em 01/12 → "AAAA-11"). */
export const previousMonth = (now = new Date()) => shiftMonth(spMonth(now), -1)

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"]
export const monthName = (k: string) => MONTHS[Number(k.slice(5, 7)) - 1]
export const monthLabel = (k: string) => `${monthName(k)} de ${k.slice(0, 4)}`

export interface RecapRecord {
  exerciseId: string
  exerciseName: string
  load: number
  previous: number
  gain: number
  date: string
}

export interface MonthRecap {
  month: string
  workouts: number
  days: number
  minutes: number
  sets: number
  volumeKg: number
  /** Treinos por semana do mês (semanas de seg a dom que tocam o mês). */
  weeks: { label: string; count: number }[]
  records: RecapRecord[]
  medals: { level: MedalLevel; title: string; rule: string; date: string }[]
  /** Séries por músculo (principal 1, secundário 0,5), maior primeiro. */
  muscles: { muscle: MuscleKey; sets: number }[]
  favorite: { exerciseId: string; name: string; sessions: number; sets: number } | null
  /** Comparação com o mês anterior; null quando o mês anterior não tem treino. */
  vsPrevious: { workouts: number; volumeKg: number } | null
}

const inMonth = (list: Session[], k: string) => list.filter((s) => spMonth(s.startedAt) === k)

function weeksOf(k: string, list: Session[]) {
  const [y, m] = k.split("-").map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7 // seg = 0
  const n = Math.ceil((last + offset) / 7)
  const weeks = Array.from({ length: n }, (_, i) => {
    const from = Math.max(1, i * 7 - offset + 1)
    const to = Math.min(last, (i + 1) * 7 - offset)
    return { label: from === to ? `${from}` : `${from}–${to}`, count: 0 }
  })
  for (const s of list) {
    const day = Number(spDay(s.startedAt).slice(8, 10))
    weeks[Math.floor((day - 1 + offset) / 7)].count++
  }
  return weeks
}

const doneSets = (s: Session) => s.sets.filter((x) => x.done)

export function monthRecap(d: DemoData, studentId: string, k: string): MonthRecap {
  const all = sessionsOf(d, studentId)
  const list = inMonth(all, k)
  const prev = inMonth(all, shiftMonth(k, -1))
  const vol = (l: Session[]) => Math.round(l.reduce((a, s) => a + sessionVolume(s), 0))

  // recordes: o maior de cada exercício no mês
  const recs = new Map<string, RecapRecord>()
  for (const s of list)
    for (const r of personalRecords(d, s)) {
      const cur = recs.get(r.exerciseId)
      const base = cur ? Math.min(cur.previous, r.previous) : r.previous
      if (!cur || r.load > cur.load) recs.set(r.exerciseId, { ...r, previous: base, gain: Math.round((r.load - base) * 10) / 10, date: s.startedAt })
      else if (cur) recs.set(r.exerciseId, { ...cur, previous: base, gain: Math.round((cur.load - base) * 10) / 10 })
    }

  const dates = medalDates(d, studentId)
  const medals = MEDAL_RULES.filter((r) => dates[r.level] && spMonth(dates[r.level] as string) === k).map((r) => ({ ...r, date: dates[r.level] as string }))

  const mv = new Map<MuscleKey, number>()
  const ex = new Map<string, { name: string; sessions: Set<string>; sets: number }>()
  for (const s of list)
    for (const x of doneSets(s)) {
      const e = getExercise(d, x.exerciseId)
      if (e) {
        for (const m of e.primary) mv.set(m as MuscleKey, (mv.get(m as MuscleKey) ?? 0) + 1)
        for (const m of e.secondary) mv.set(m as MuscleKey, (mv.get(m as MuscleKey) ?? 0) + 0.5)
      }
      const c = ex.get(x.exerciseId) ?? { name: x.exerciseName, sessions: new Set(), sets: 0 }
      c.sessions.add(s.id)
      c.sets++
      ex.set(x.exerciseId, c)
    }
  const fav = [...ex.entries()].sort((a, b) => b[1].sessions.size - a[1].sessions.size || b[1].sets - a[1].sets || a[1].name.localeCompare(b[1].name))[0]

  return {
    month: k,
    workouts: list.length,
    days: new Set(list.map((s) => spDay(s.startedAt))).size,
    minutes: list.reduce((a, s) => a + durationMin(s.startedAt, s.finishedAt), 0),
    sets: list.reduce((a, s) => a + doneSets(s).length, 0),
    volumeKg: vol(list),
    weeks: weeksOf(k, list),
    records: [...recs.values()].sort((a, b) => b.gain - a.gain),
    medals,
    muscles: [...mv.entries()].map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets),
    favorite: fav ? { exerciseId: fav[0], name: fav[1].name, sessions: fav[1].sessions.size, sets: fav[1].sets } : null,
    vsPrevious: prev.length ? { workouts: list.length - prev.length, volumeKg: vol(list) - vol(prev) } : null,
  }
}

/** Meses (mais recente primeiro) com pelo menos um treino concluído, sem contar o mês corrente. */
export function monthsWithWorkouts(d: DemoData, studentId: string, now = new Date()) {
  const cur = spMonth(now)
  return [...new Set(sessionsOf(d, studentId).map((s) => spMonth(s.startedAt)))].filter((k) => k < cur).sort().reverse()
}

export const RECAP_SEEN_KEY = "evofit:resumo-visto"

/** Cartão da home: mês anterior com treino, até o dia 15, e ainda não aberto. */
export function shouldShowRecapCard(d: DemoData, studentId: string, now = new Date(), seen: string | null = null) {
  const k = previousMonth(now)
  if (Number(spDay(now).slice(8, 10)) > 15 || seen === k) return null
  return inMonth(sessionsOf(d, studentId), k).length ? k : null
}

/** "1h20" ou "45 min". */
export function fmtMinutes(n: number) {
  const h = Math.floor(n / 60)
  return h ? `${h}h${String(n % 60).padStart(2, "0")}` : `${n} min`
}

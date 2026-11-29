/** Água e peso do aluno: regras puras, usadas no app, no servidor e no cron do lembrete. */

export const CUP_ML = 250
export const DEFAULT_TZ = "America/Sao_Paulo"

export interface WaterSettings {
  goalMl: number
  remind: boolean
  /** Minutos desde 00:00 (hora local do aluno). */
  fromMin: number
  toMin: number
  everyH: number
}

export interface WaterLog {
  id: string
  day: string
  ml: number
  createdAt: string
}

export interface WeightLog {
  id: string
  kg: number
  measuredAt: string
}

export interface HealthState {
  logs: WaterLog[]
  settings: WaterSettings | null
  weights: WeightLog[]
  target: number | null
}

export const DEFAULT_WATER: WaterSettings = { goalMl: 3000, remind: true, fromMin: 8 * 60, toMin: 22 * 60, everyH: 2 }

export function validSettings(s: unknown): s is WaterSettings {
  const x = s as WaterSettings
  const int = (n: unknown, a: number, b: number) => Number.isInteger(n) && (n as number) >= a && (n as number) <= b
  return !!x && typeof x.remind === "boolean" && int(x.goalMl, 500, 8000) && int(x.fromMin, 0, 1439) && int(x.toMin, 0, 1439) && x.toMin > x.fromMin && int(x.everyH, 1, 6)
}

export const validKg = (kg: unknown): kg is number => typeof kg === "number" && Number.isFinite(kg) && kg >= 20 && kg <= 400
export const validDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d))

/** Lembretes por dia: um na hora de início e um a cada intervalo até o fim. */
export function remindersPerDay(s: Pick<WaterSettings, "fromMin" | "toMin" | "everyH">) {
  if (s.toMin <= s.fromMin || s.everyH < 1) return 0
  return Math.floor((s.toMin - s.fromMin) / (s.everyH * 60)) + 1
}

/** Quanto beber por lembrete, arredondado para 10 ml. */
export function mlPerReminder(s: WaterSettings) {
  const n = remindersPerDay(s)
  return n ? Math.round(s.goalMl / n / 10) * 10 : 0
}

export const fmtNum = (n: number, digits = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: digits })
export const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`

export function reminderSentence(s: WaterSettings) {
  if (!s.remind) return "Sem lembretes. A meta continua no cartão de Água."
  const n = remindersPerDay(s)
  return `${n} ${n === 1 ? "lembrete" : "lembretes"} por dia, cerca de ${mlPerReminder(s)} ml cada.`
}

/** Data (AAAA-MM-DD) e minutos do dia no fuso do aluno. */
export function localClock(now: Date, tz = DEFAULT_TZ) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) }
}

/** Dia de hoje no aparelho (AAAA-MM-DD). */
export function today(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}

/**
 * O cron roda de hora em hora. Envia quando: lembrete ligado, dentro da janela, numa hora do
 * ciclo (início + k × intervalo), o último envio foi há pelo menos o intervalo (com folga para
 * o atraso do cron) e a meta do dia ainda não foi batida.
 */
export function shouldRemind(s: WaterSettings, o: { minutes: number; drankMl: number; lastPushAt: Date | null; now: Date }) {
  if (!s.remind || o.drankMl >= s.goalMl) return false
  if (o.minutes < s.fromMin || o.minutes > s.toMin) return false
  const sinceStart = o.minutes - s.fromMin
  if (Math.floor(sinceStart / 60) % s.everyH !== 0) return false
  if (o.lastPushAt && o.now.getTime() - o.lastPushAt.getTime() < s.everyH * 3600_000 - 15 * 60_000) return false
  return true
}

export function reminderText(s: WaterSettings, drankMl: number) {
  const left = Math.max(0, s.goalMl - drankMl)
  return left >= 1000 ? `Faltam ${fmtNum(left / 1000)} L para a meta de hoje.` : `Faltam ${left} ml para a meta de hoje.`
}

export interface WeightPoint {
  kg: number
  at: string
  mine: boolean
}

/** Pesagens: avaliações do personal + registros do aluno, em ordem de data. */
export function weightSeries(assessments: { date: string; weightKg: number | null }[], logs: WeightLog[]): WeightPoint[] {
  return [
    ...assessments.filter((a) => a.weightKg !== null).map((a) => ({ kg: a.weightKg as number, at: a.date, mine: false })),
    ...logs.map((l) => ({ kg: l.kg, at: l.measuredAt, mine: true })),
  ].sort((a, b) => a.at.localeCompare(b.at))
}

/** Progresso rumo ao alvo: variação desde a primeira pesagem e quanto falta. */
export function weightProgress(points: WeightPoint[], target: number | null) {
  if (!points.length) return null
  const first = points[0]
  const last = points[points.length - 1]
  const change = Math.round((last.kg - first.kg) * 10) / 10
  const left = target === null ? null : Math.round(Math.abs(last.kg - target) * 10) / 10
  const pct = target === null || first.kg === target ? null : Math.max(0, Math.min(1, (first.kg - last.kg) / (first.kg - target)))
  return { first, last, change, left, reached: left !== null && left < 0.1, pct }
}

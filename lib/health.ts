/** Água e peso do aluno: regras puras, usadas no app, no servidor e no cron do lembrete. */

export const CUP_ML = 250
export const DEFAULT_TZ = "America/Sao_Paulo"
/** Horários fixos do lembrete (hora cheia local). Cada um tem um cron diário no vercel.json. */
export const WATER_HOURS = [9, 11, 14, 16, 19] as const

export interface WaterSettings {
  goalMl: number
  remind: boolean
  /** Horas cheias locais escolhidas, entre WATER_HOURS. */
  hours: number[]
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

export const validKg = (kg: unknown): kg is number => typeof kg === "number" && Number.isFinite(kg) && kg >= 20 && kg <= 400
export const validDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d))

export const fmtNum = (n: number, digits = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: digits })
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

/** Altura (px) de cada barrinha: normalizada entre o menor e o maior peso registrado (mín. 30% de max); o alvo é a barra mais alta. */
export function weightBarHeights(points: { kg: number }[], max = 40, minRatio = 0.3) {
  if (!points.length) return { bars: [] as number[], goal: max + 6 }
  const kgs = points.map((p) => p.kg)
  const lo = Math.min(...kgs)
  const span = Math.max(...kgs) - lo
  const min = max * minRatio
  return { bars: kgs.map((k) => Math.round(span === 0 ? (min + max) / 2 : min + ((k - lo) / span) * (max - min))), goal: max + 6 }
}

/** Diferença em relação ao registro anterior (null no primeiro). */
export function weightDelta(points: { kg: number }[], i: number): number | null {
  if (i <= 0 || i >= points.length) return null
  return Math.round((points[i].kg - points[i - 1].kg) * 10) / 10
}

/** "+1,2 kg" / "−0,8 kg" / "0 kg". */
export const fmtDelta = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : ""}${fmtNum(Math.abs(d))} kg`

/** Linha do registro escolhido: data, diferença e quanto falta para o alvo. */
export function weightPointText(points: WeightPoint[], i: number, target: number | null) {
  const p = points[i]
  if (!p) return ""
  const at = new Date(p.at.length === 10 ? `${p.at}T12:00:00Z` : p.at)
  const date = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }).format(at).replace(".", "")
  const d = weightDelta(points, i)
  const parts = [date, d === null ? "primeiro registro" : fmtDelta(d)]
  if (target !== null) {
    const left = Math.round(Math.abs(p.kg - target) * 10) / 10
    parts.push(left < 0.1 ? "no alvo" : `faltam ${fmtNum(left)} kg`)
  }
  return parts.join(" · ")
}

export const DEFAULT_WATER: WaterSettings = { goalMl: 3000, remind: true, hours: [9, 11, 14, 16] }

const ALLOWED = new Set<number>(WATER_HOURS)

/** Horas válidas, sem repetir, em ordem. */
export const normHours = (h: number[]) => [...new Set(h)].filter((x) => ALLOWED.has(x)).sort((a, b) => a - b)

export function validSettings(s: unknown): s is WaterSettings {
  const x = s as WaterSettings
  if (!x || typeof x.remind !== "boolean" || !Number.isInteger(x.goalMl) || x.goalMl < 500 || x.goalMl > 8000) return false
  if (!Array.isArray(x.hours) || x.hours.some((h) => !Number.isInteger(h) || !ALLOWED.has(h)) || new Set(x.hours).size !== x.hours.length) return false
  return !x.remind || x.hours.length > 0
}

/** Quanto beber por lembrete, arredondado para 10 ml. */
export function mlPerReminder(s: WaterSettings) {
  const n = s.hours.length
  return n ? Math.round(s.goalMl / n / 10) * 10 : 0
}

export const fmtHour = (h: number) => `${h}h`

function list(items: string[]) {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`
}

export function reminderSentence(s: WaterSettings) {
  if (!s.remind || !s.hours.length) return "Sem lembretes. A meta continua no cartão de Água."
  const n = s.hours.length
  return `${n} ${n === 1 ? "lembrete" : "lembretes"} por dia (${list(normHours(s.hours).map(fmtHour))}), cerca de ${mlPerReminder(s)} ml cada.`
}

/** Data (AAAA-MM-DD) e hora cheia no fuso do aluno. */
export function localClock(now: Date, tz = DEFAULT_TZ) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) }
}

/** Dia de hoje no aparelho (AAAA-MM-DD). */
export function today(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}

/**
 * Cada cron dispara 1x por dia em algum minuto da hora (plano Hobby). Envia quando: lembrete
 * ligado, a hora cheia local é uma das escolhidas, a meta do dia não foi batida e ainda não
 * houve envio neste mesmo dia e hora local.
 */
export function shouldRemind(s: WaterSettings, o: { now: Date; tz?: string; drankMl: number; lastPushAt: Date | null }) {
  if (!s.remind || o.drankMl >= s.goalMl) return false
  const c = localClock(o.now, o.tz)
  if (!s.hours.includes(c.hour)) return false
  if (o.lastPushAt) {
    const l = localClock(o.lastPushAt, o.tz)
    if (l.day === c.day && l.hour === c.hour) return false
  }
  return true
}

export function reminderText(s: WaterSettings, drankMl: number) {
  const left = Math.max(0, s.goalMl - drankMl)
  return left >= 1000 ? `Faltam ${fmtNum(left / 1000)} L para a meta de hoje.` : `Faltam ${left} ml para a meta de hoje.`
}

/** Peso do aluno: regras puras, usadas no app e no servidor. */

export interface WeightLog {
  id: string
  kg: number
  measuredAt: string
}

export interface HealthState {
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

/** Altura (px) de cada barrinha da faixa, proporcional ao peso; o alvo entra na escala. */
export function weightBarHeights(points: { kg: number }[], target: number | null, min = 8, max = 36) {
  const all = [...points.map((p) => p.kg), ...(target === null ? [] : [target])]
  if (!all.length) return { bars: [] as number[], goal: null as number | null }
  const lo = Math.min(...all)
  const span = Math.max(...all) - lo
  const h = (kg: number) => Math.round(span === 0 ? (min + max) / 2 : min + ((kg - lo) / span) * (max - min))
  return { bars: points.map((p) => h(p.kg)), goal: target === null ? null : max + 8 }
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

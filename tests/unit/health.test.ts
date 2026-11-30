import { describe, expect, it } from "vitest"
import { weightProgress, weightSeries } from "@/lib/health"

describe("progresso do peso", () => {
  const series = weightSeries(
    [
      { date: "2026-01-10", weightKg: 86 },
      { date: "2026-03-10", weightKg: null },
      { date: "2026-06-10", weightKg: 78 },
    ],
    [{ id: "w1", kg: 76.5, measuredAt: "2026-08-02T10:00:00.000Z" }],
  )
  it("junta avaliações e pesagens do aluno em ordem", () => {
    expect(series.map((p) => [p.kg, p.mine])).toEqual([
      [86, false],
      [78, false],
      [76.5, true],
    ])
  })
  it("calcula variação, quanto falta e percentual", () => {
    const p = weightProgress(series, 74)!
    expect(p.change).toBe(-9.5)
    expect(p.left).toBe(2.5)
    expect(p.reached).toBe(false)
    expect(p.pct).toBeCloseTo(9.5 / 12)
    expect(weightProgress(series, 76.5)!.reached).toBe(true)
    expect(weightProgress(series, null)!.left).toBeNull()
    expect(weightProgress([], 70)).toBeNull()
  })
})

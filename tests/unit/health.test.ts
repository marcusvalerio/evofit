import { describe, expect, it } from "vitest"
import { fmtDelta, weightBarHeights, weightDelta, weightPointText, weightProgress, weightSeries } from "@/lib/health"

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

describe("faixa de peso", () => {
  const pts = [
    { kg: 80, at: "2026-01-10", mine: false },
    { kg: 81.2, at: "2026-02-10", mine: true },
    { kg: 80.4, at: "2026-03-10", mine: true },
  ]
  it("alturas proporcionais com o alvo na escala", () => {
    const r = weightBarHeights(pts, 90, 8, 36)
    expect(r.bars[0]).toBe(8)
    expect(r.bars[1]).toBeGreaterThan(r.bars[2])
    expect(r.goal).toBe(44)
    expect(weightBarHeights([{ kg: 70 }], null).bars).toEqual([22])
    expect(weightBarHeights([], null).bars).toEqual([])
  })
  it("diferença em relação ao anterior", () => {
    expect(weightDelta(pts, 0)).toBeNull()
    expect(weightDelta(pts, 1)).toBe(1.2)
    expect(weightDelta(pts, 2)).toBe(-0.8)
  })
  it("texto", () => {
    expect(fmtDelta(1.2)).toBe("+1,2 kg")
    expect(fmtDelta(-0.8)).toBe("−0,8 kg")
    expect(fmtDelta(0)).toBe("0 kg")
    expect(weightPointText(pts, 2, 78)).toBe("10 de mar · −0,8 kg · faltam 2,4 kg")
    expect(weightPointText(pts, 0, null)).toBe("10 de jan · primeiro registro")
  })
})

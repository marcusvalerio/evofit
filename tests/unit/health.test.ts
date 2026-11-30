import { describe, expect, it } from "vitest"
import { localClock, mlPerReminder, reminderSentence, reminderText, shouldRemind, validSettings, fmtDelta, weightBarHeights, weightDelta, weightPointText, weightProgress, weightSeries, type WaterSettings } from "@/lib/health"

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
  it("alturas normalizadas entre o menor e o maior peso", () => {
    const r = weightBarHeights(pts, 40)
    expect(r.bars).toEqual([12, 40, 21])
    expect(r.goal).toBe(46)
    expect(weightBarHeights([{ kg: 70 }]).bars).toEqual([26])
    expect(weightBarHeights([]).bars).toEqual([])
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

const base: WaterSettings = { goalMl: 3000, remind: true, hours: [9, 11, 14, 16] }

describe("lembrete de água em horários fixos", () => {
  it("valida horários permitidos", () => {
    expect(validSettings(base)).toBe(true)
    expect(validSettings({ ...base, hours: [9, 10] })).toBe(false)
    expect(validSettings({ ...base, hours: [9, 9] })).toBe(false)
    expect(validSettings({ ...base, hours: [] })).toBe(false)
    expect(validSettings({ ...base, remind: false, hours: [] })).toBe(true)
  })
  it("ml por lembrete e frase", () => {
    expect(mlPerReminder(base)).toBe(750)
    expect(reminderSentence(base)).toBe("4 lembretes por dia (9h, 11h, 14h e 16h), cerca de 750 ml cada.")
    expect(reminderSentence({ ...base, hours: [19] })).toBe("1 lembrete por dia (19h), cerca de 3000 ml cada.")
    expect(reminderSentence({ ...base, remind: false })).toMatch(/Sem lembretes/)
  })
  it("hora cheia local, em qualquer minuto da hora", () => {
    expect(localClock(new Date("2026-11-29T12:00:00Z"))).toEqual({ day: "2026-11-29", hour: 9 })
    expect(localClock(new Date("2026-11-29T12:59:00Z"))).toEqual({ day: "2026-11-29", hour: 9 })
    expect(localClock(new Date("2026-11-30T01:30:00Z"))).toEqual({ day: "2026-11-29", hour: 22 })
  })
})

describe("quem recebe o push", () => {
  const at = (iso: string, extra: Partial<{ drankMl: number; lastPushAt: Date | null; tz: string }> = {}, s = base) =>
    shouldRemind(s, { now: new Date(iso), drankMl: 0, lastPushAt: null, ...extra })
  it("só na hora escolhida", () => {
    expect(at("2026-11-29T12:07:00Z")).toBe(true) // 9h
    expect(at("2026-11-29T14:45:00Z")).toBe(true) // 11h
    expect(at("2026-11-29T22:00:00Z")).toBe(false) // 19h, não escolhida
    expect(at("2026-11-29T22:00:00Z", {}, { ...base, hours: [19] })).toBe(true)
    expect(at("2026-11-29T13:00:00Z")).toBe(false) // 10h
  })
  it("usa o fuso salvo", () => {
    expect(at("2026-11-29T09:10:00Z", { tz: "Europe/Lisbon" })).toBe(true) // 9h em Lisboa
    expect(at("2026-11-29T12:10:00Z", { tz: "Europe/Lisbon" })).toBe(false)
  })
  it("meta batida ou desligado não recebe", () => {
    expect(at("2026-11-29T12:07:00Z", { drankMl: 3000 })).toBe(false)
    expect(at("2026-11-29T12:07:00Z", {}, { ...base, remind: false })).toBe(false)
  })
  it("não duplica no mesmo dia e hora", () => {
    expect(at("2026-11-29T12:40:00Z", { lastPushAt: new Date("2026-11-29T12:02:00Z") })).toBe(false)
    expect(at("2026-11-29T14:02:00Z", { lastPushAt: new Date("2026-11-29T12:02:00Z") })).toBe(true)
    expect(at("2026-11-30T12:02:00Z", { lastPushAt: new Date("2026-11-29T12:02:00Z") })).toBe(true)
  })
  it("texto com quanto falta", () => {
    expect(reminderText(base, 2250)).toBe("Faltam 750 ml para a meta de hoje.")
    expect(reminderText(base, 500)).toBe("Faltam 2,5 L para a meta de hoje.")
  })
})

import { describe, expect, it } from "vitest"
import { localClock, mlPerReminder, reminderSentence, remindersPerDay, reminderText, shouldRemind, weightProgress, weightSeries, type WaterSettings } from "@/lib/health"

const base: WaterSettings = { goalMl: 3000, remind: true, fromMin: 8 * 60, toMin: 22 * 60, everyH: 2 }

describe("lembretes por dia", () => {
  it("conta o primeiro e um a cada intervalo até o fim", () => {
    expect(remindersPerDay(base)).toBe(8) // 8,10,...,22
    expect(remindersPerDay({ ...base, everyH: 3 })).toBe(5) // 8,11,14,17,20
    expect(remindersPerDay({ ...base, fromMin: 600, toMin: 600 })).toBe(0)
  })
  it("ml por lembrete arredondado para 10", () => {
    expect(mlPerReminder(base)).toBe(380)
    expect(mlPerReminder({ ...base, goalMl: 2000, everyH: 1, fromMin: 480, toMin: 1200 })).toBe(150)
    expect(reminderSentence(base)).toBe("8 lembretes por dia, cerca de 380 ml cada.")
    expect(reminderSentence({ ...base, remind: false })).toMatch(/Sem lembretes/)
  })
})

describe("decisão de enviar o push", () => {
  const now = new Date("2026-11-29T13:00:00Z")
  const at = (minutes: number, extra: Partial<{ drankMl: number; lastPushAt: Date | null }> = {}) => shouldRemind(base, { minutes, drankMl: 0, lastPushAt: null, now, ...extra })
  it("só dentro da janela", () => {
    expect(at(6 * 60)).toBe(false)
    expect(at(8 * 60)).toBe(true)
    expect(at(22 * 60)).toBe(true)
    expect(at(23 * 60)).toBe(false)
  })
  it("respeita o intervalo", () => {
    expect(at(9 * 60)).toBe(false) // fora do ciclo de 2 h
    expect(at(10 * 60 + 3)).toBe(true) // cron atrasado alguns minutos
    expect(at(10 * 60, { lastPushAt: new Date(now.getTime() - 60 * 60_000) })).toBe(false)
    expect(at(10 * 60, { lastPushAt: new Date(now.getTime() - 110 * 60_000) })).toBe(true)
  })
  it("para ao bater a meta e quando desligado", () => {
    expect(at(10 * 60, { drankMl: 3000 })).toBe(false)
    expect(shouldRemind({ ...base, remind: false }, { minutes: 600, drankMl: 0, lastPushAt: null, now })).toBe(false)
  })
  it("texto com quanto falta e relógio no fuso do aluno", () => {
    expect(reminderText(base, 2250)).toBe("Faltam 750 ml para a meta de hoje.")
    expect(reminderText(base, 500)).toBe("Faltam 2,5 L para a meta de hoje.")
    expect(localClock(now, "America/Sao_Paulo")).toEqual({ day: "2026-11-29", minutes: 10 * 60 })
  })
})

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

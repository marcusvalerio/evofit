import { describe, expect, it } from "vitest"
import { createSeed } from "@/lib/seed"
import { monthRecap, monthsWithWorkouts, previousMonth, shouldShowRecapCard, spMonth } from "@/lib/month-recap"
import type { Session } from "@/lib/types"

const EX = "3_4_Sit-Up"
let n = 0
const s = (sid: string, iso: string, load: number, min = 50): Session => ({
  id: `r${n++}`, studentId: sid, workoutId: "w", workoutName: "Treino", startedAt: iso,
  finishedAt: new Date(new Date(iso).getTime() + min * 60000).toISOString(), status: "concluida",
  sets: [0, 1].map((i) => ({ itemId: "i", exerciseId: EX, exerciseName: "Abdominal 3/4", setIndex: i, reps: 10, load, done: true })),
  note: "", checkin: null,
})
const base = () => {
  const d = createSeed(new Date("2026-11-30T12:00:00Z"))
  return { d: { ...d, sessions: [] as Session[] }, sid: d.students[0].id }
}

describe("resumo do mês", () => {
  it("vira o mês no fuso de São Paulo", () => {
    // 01/12 01:00 UTC ainda é 30/11 em São Paulo
    expect(spMonth("2026-12-01T01:00:00Z")).toBe("2026-11")
    expect(previousMonth(new Date("2026-12-01T12:00:00Z"))).toBe("2026-11")
    expect(previousMonth(new Date("2026-01-01T12:00:00Z"))).toBe("2025-12")
  })

  it("soma números, recordes, favorito e compara com o mês anterior", () => {
    const { d, sid } = base()
    d.sessions = [
      s(sid, "2026-10-10T12:00:00Z", 10),
      s(sid, "2026-11-03T12:00:00Z", 12),
      s(sid, "2026-11-03T20:00:00Z", 12),
      s(sid, "2026-11-20T12:00:00Z", 15),
      s(sid, "2026-12-01T01:00:00Z", 20), // ainda 30/11 em SP
    ]
    const r = monthRecap(d, sid, "2026-11")
    expect(r.workouts).toBe(4)
    expect(r.days).toBe(3)
    expect(r.sets).toBe(8)
    expect(r.minutes).toBe(200)
    expect(r.volumeKg).toBe(20 * (12 + 12 + 15 + 20))
    expect(r.weeks.reduce((a, w) => a + w.count, 0)).toBe(4)
    expect(r.weeks[0].label).toBe("1") // 01/11/2026 é domingo
    expect(r.weeks[1].label).toBe("2–8")
    expect(r.records).toEqual([expect.objectContaining({ exerciseId: EX, load: 20, previous: 10, gain: 10 })])
    expect(r.favorite?.sessions).toBe(4)
    expect(r.muscles[0].muscle).toBe("Abdômen")
    expect(r.vsPrevious).toEqual({ workouts: 3, volumeKg: r.volumeKg - 200 })
    expect(monthRecap(d, sid, "2026-10").vsPrevious).toBeNull()
    expect(monthsWithWorkouts(d, sid, new Date("2026-12-02T12:00:00Z"))).toEqual(["2026-11", "2026-10"])
  })

  it("mês sem treino fica zerado e o cartão não aparece", () => {
    const { d, sid } = base()
    const r = monthRecap(d, sid, "2026-11")
    expect(r.workouts).toBe(0)
    expect(r.favorite).toBeNull()
    expect(r.records).toEqual([])
    expect(shouldShowRecapCard(d, sid, new Date("2026-12-01T12:00:00Z"))).toBeNull()
  })

  it("cartão some depois do dia 15 ou quando já foi aberto", () => {
    const { d, sid } = base()
    d.sessions = [s(sid, "2026-11-03T12:00:00Z", 12)]
    expect(shouldShowRecapCard(d, sid, new Date("2026-12-01T12:00:00Z"))).toBe("2026-11")
    expect(shouldShowRecapCard(d, sid, new Date("2026-12-16T12:00:00Z"))).toBeNull()
    expect(shouldShowRecapCard(d, sid, new Date("2026-12-05T12:00:00Z"), "2026-11")).toBeNull()
    expect(shouldShowRecapCard(d, sid, new Date("2026-11-30T12:00:00Z"))).toBeNull()
  })
})

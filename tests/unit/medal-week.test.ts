import { describe, expect, it } from "vitest"
import { medalMissing, weekDays } from "@/lib/medals"
import type { Session } from "@/lib/types"

const s = (iso: string, i: number, status: Session["status"] = "concluida"): Session => ({
  id: `s${i}`, studentId: "a", workoutId: "w", workoutName: "Treino", startedAt: iso, finishedAt: iso, status, sets: [], note: "", checkin: null,
})
// Quarta-feira, 25/11/2026
const NOW = new Date("2026-11-25T12:00:00")

describe("semana de frequência", () => {
  it("acende só os dias desta semana (seg a dom) com treino concluído", () => {
    const list = [
      s("2026-11-23T07:00:00", 1), // seg
      s("2026-11-23T19:00:00", 2), // seg de novo
      s("2026-11-25T08:00:00", 3), // qua
      s("2026-11-26T08:00:00", 4, "em_andamento"), // qui, não concluído
      s("2026-11-22T10:00:00", 5), // domingo da semana passada
      s("2026-11-29T21:00:00", 6), // dom desta semana
    ]
    const days = weekDays(list, NOW)
    expect(days).toHaveLength(7)
    expect(days[0].day.getDay()).toBe(1)
    expect(days.map((x) => x.done)).toEqual([true, false, true, false, false, false, true])
    expect(days.findIndex((x) => x.today)).toBe(2)
  })
  it("semana vazia não acende nada", () => {
    expect(weekDays([], NOW).some((x) => x.done)).toBe(false)
  })
})

describe("o que falta nas medalhas bloqueadas", () => {
  const n = (k: number) => Array.from({ length: k }, (_, i) => s(new Date(2026, 0, 1 + i * 30).toISOString(), i))
  it("conta os treinos que faltam, no singular e no plural", () => {
    expect(medalMissing("bronze", n(3), NOW)).toEqual({ falta: "Faltam 7 treinos", progress: "3 de 10" })
    expect(medalMissing("bronze", n(9), NOW)).toEqual({ falta: "Falta 1 treino", progress: "9 de 10" })
    expect(medalMissing("absoluto", n(10), NOW)).toEqual({ falta: "Faltam 90 treinos", progress: "10 de 100" })
  })
  it("conta as semanas seguidas que faltam", () => {
    const weeks = [s("2026-11-10T08:00:00", 1), s("2026-11-17T08:00:00", 2), s("2026-11-24T08:00:00", 3)]
    expect(medalMissing("prata", weeks, NOW)).toEqual({ falta: "Falta 1 semana seguida", progress: "3 de 4" })
    expect(medalMissing("prata", [], NOW)).toEqual({ falta: "Faltam 4 semanas seguidas", progress: "0 de 4" })
  })
  it("ouro pede um recorde, sem número inventado", () => {
    expect(medalMissing("ouro", n(5), NOW)).toEqual({ falta: "Bata um recorde de carga", progress: null })
  })
})

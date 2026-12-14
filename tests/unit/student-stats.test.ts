import { describe, expect, it } from "vitest"
import type { Session } from "@/lib/types"
import {
  applyPadKey, epley1RM, exerciseRecords, exerciseSeries, joinSessionNote, monthCalendar, muscleSplit, padValue,
  platesPerSide, previousLabel, recordSets, restLabel, splitSessionNote, weeklyBars,
} from "@/lib/student-stats"

const sess = (id: string, startedAt: string, sets: [string, number | null, number | null, boolean][], min = 50): Session => ({
  id, studentId: "a", workoutId: "w", workoutName: "Treino A", startedAt,
  finishedAt: new Date(new Date(startedAt).getTime() + min * 60000).toISOString(), status: "concluida",
  sets: sets.map(([ex, load, reps, done], i) => ({ itemId: `i-${ex}`, exerciseId: ex, exerciseName: ex, setIndex: i, load, reps, done })),
  note: "", checkin: null,
})

describe("anterior por série", () => {
  it("formata carga × reps", () => {
    expect(previousLabel({ load: 50, reps: 12 })).toBe("50kg × 12")
    expect(previousLabel({ load: 27.5, reps: 10 })).toBe("27,5kg × 10")
    expect(previousLabel({ load: null, reps: 15 })).toBe("15 reps")
    expect(previousLabel(null)).toBe("—")
  })
})

describe("1RM (Epley)", () => {
  it("calcula", () => {
    expect(epley1RM(100, 1)).toBe(100)
    expect(epley1RM(50, 12)).toBe(70)
    expect(epley1RM(0, 10)).toBe(0)
  })
})

describe("divisão muscular", () => {
  it("soma 100 e ordena", () => {
    const r = muscleSplit(["Pernas", "Pernas", "Peito"])
    expect(r).toEqual([{ group: "Pernas", pct: 67 }, { group: "Peito", pct: 33 }])
    expect(muscleSplit(["A", "B", "C"]).reduce((a, x) => a + x.pct, 0)).toBe(100)
    expect(muscleSplit([])).toEqual([])
  })
})

describe("anilhas", () => {
  it("por lado com barra de 20", () => {
    expect(platesPerSide(100)).toEqual({ plates: [25, 15], rest: 0 })
    expect(platesPerSide(62.5)).toEqual({ plates: [20, 1.25], rest: 0 })
    expect(platesPerSide(20).plates).toEqual([])
    expect(platesPerSide(21).rest).toBe(1)
  })
})

describe("barras do gráfico", () => {
  it("soma por semana na métrica", () => {
    const now = new Date(2026, 11, 9, 12)
    const s = [sess("1", new Date(2026, 11, 8, 10).toISOString(), [["x", 50, 10, true], ["x", 50, 10, false]], 40), sess("2", new Date(2026, 11, 1, 10).toISOString(), [["x", 20, 5, true]], 30)]
    const vol = weeklyBars(s, "vol", 13, now)
    expect(vol).toHaveLength(13)
    expect(vol.at(-1)!.value).toBe(500)
    expect(vol.at(-2)!.value).toBe(100)
    expect(weeklyBars(s, "dur", 13, now).at(-1)!.value).toBe(40)
    expect(weeklyBars(s, "rep", 13, now).at(-1)!.value).toBe(10)
  })
})

describe("calendário", () => {
  it("começa na segunda e marca dias treinados", () => {
    const s = [sess("1", new Date(2026, 11, 8, 10).toISOString(), [["x", 1, 1, true]])]
    const weeks = monthCalendar(2026, 11, s, new Date(2026, 11, 9))
    // 1/12/2026 é terça → 1 célula vazia antes
    expect(weeks[0][0]).toBeNull()
    expect(weeks[0][1]?.day).toBe(1)
    const all = weeks.flat()
    expect(all.find((c) => c?.day === 8)?.trained).toBe(true)
    expect(all.find((c) => c?.day === 9)?.today).toBe(true)
    expect(all.length % 7).toBe(0)
  })
})

describe("exercício", () => {
  const a = sess("1", "2026-08-01T10:00:00Z", [["x", 40, 10, true], ["x", 45, 8, true]])
  const b = sess("2", "2026-12-01T10:00:00Z", [["x", 50, 12, true], ["x", 60, 1, false]])
  it("série por sessão e recordes", () => {
    expect(exerciseSeries([b, a], "x", "peso", "tudo").map((p) => p.value)).toEqual([45, 50])
    expect(exerciseSeries([a, b], "x", "vol", "tudo").map((p) => p.value)).toEqual([760, 600])
    expect(exerciseSeries([a, b], "x", "peso", "3m", new Date("2026-12-09")).length).toBe(1)
    const r = exerciseRecords([a, b], "x")
    expect(r).toEqual({ maxLoad: 50, best1RM: 70, bestSet: { load: 50, reps: 12 }, bestVolume: 760 })
    expect([...recordSets([a, b], b)]).toEqual(["i-x:0"])
    expect(recordSets([a, b], a).size).toBe(0)
  })
})

describe("nota por exercício no note da sessão", () => {
  it("ida e volta", () => {
    const note = joinSessionNote("Senti o joelho", { "Agachamento hack": "banco na marca 4", Vazio: "" })
    expect(note).toBe("Senti o joelho\n• Agachamento hack: banco na marca 4")
    expect(splitSessionNote(note)).toEqual({ free: "Senti o joelho", byExercise: { "Agachamento hack": "banco na marca 4" } })
    expect(splitSessionNote("texto antigo")).toEqual({ free: "texto antigo", byExercise: {} })
    expect(joinSessionNote("x".repeat(400), {}).length).toBe(300)
  })
})

describe("teclado numérico", () => {
  it("digita, apaga e soma passos", () => {
    expect(applyPadKey("2", "5", "kg")).toBe("25")
    expect(applyPadKey("25", ",", "kg")).toBe("25,")
    expect(applyPadKey("25,", "5", "kg")).toBe("25,5")
    expect(applyPadKey("12", ",", "reps")).toBe("12")
    expect(applyPadKey("25", "+", "kg")).toBe("27,5")
    expect(applyPadKey("1", "-", "kg")).toBe("0")
    expect(applyPadKey("12", "+", "reps")).toBe("13")
    expect(applyPadKey("12", "del", "reps")).toBe("1")
    expect(applyPadKey("0", "7", "reps")).toBe("7")
    expect(padValue("27,5", "kg")).toBe(27.5)
    expect(padValue("", "kg")).toBeNull()
    expect(padValue("12", "reps")).toBe(12)
  })
  it("descanso por extenso", () => {
    expect(restLabel(80)).toBe("1min 20s")
    expect(restLabel(45)).toBe("45s")
    expect(restLabel(120)).toBe("2min")
  })
})

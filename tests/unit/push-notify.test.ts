import { describe, expect, it } from "vitest"
import type { DemoData, Session, SetLog } from "@/lib/types"
import { assignmentPayload, completionPayload, isCompletionTransition, newAssignees, shouldNotifyTrainer } from "@/lib/push-notify"

const set = (exerciseId: string, exerciseName: string, load: number | null, done = true, i = 0): SetLog => ({ itemId: `i-${exerciseId}`, exerciseId, exerciseName, setIndex: i, reps: 10, load, done })

function session(id: string, day: number, sets: SetLog[], minutes = 52, status: Session["status"] = "concluida"): Session {
  const start = new Date(Date.UTC(2026, 10, day, 12, 0))
  return {
    id,
    studentId: "s1",
    workoutId: "w1",
    workoutName: "Treino A",
    startedAt: start.toISOString(),
    finishedAt: status === "concluida" ? new Date(start.getTime() + minutes * 60000).toISOString() : null,
    status,
    sets,
    note: "",
    checkin: null,
  }
}

const data = (sessions: Session[]) => ({ sessions }) as unknown as DemoData

describe("push: conclusão de treino", () => {
  it("detecta só a transição para concluída", () => {
    const done = session("x", 1, [])
    expect(isCompletionTransition(undefined, done)).toBe(true)
    expect(isCompletionTransition("em_andamento", done)).toBe(true)
    expect(isCompletionTransition("concluida", done)).toBe(false)
    expect(isCompletionTransition(undefined, session("y", 1, [], 0, "em_andamento"))).toBe(false)
  })

  it("monta título e corpo com duração e séries feitas", () => {
    const s = session("a", 2, [...Array.from({ length: 18 }, (_, i) => set("sq", "Agachamento", 60, true, i)), set("sq", "Agachamento", 60, false, 19)])
    const p = completionPayload(data([s]), s, "Diego Souza", new Date("2026-11-30T12:00:00Z"))
    expect(p.title).toBe("Diego concluiu Treino A")
    expect(p.body).toBe("52 min · 18 séries")
    expect(p.url).toBe("/studio/alunos/s1")
    expect(p.tag).toBe("sessao-a")
  })

  it("inclui recorde e medalha nova", () => {
    const old = Array.from({ length: 9 }, (_, i) => session(`o${i}`, i + 1, [set("sq", "Agachamento", 70)]))
    const s = session("n", 20, [set("sq", "Agachamento", 80), set("sq", "Agachamento", 75, true, 1)])
    const d = data([...old, s])
    const p = completionPayload(d, s, "Diego", new Date("2026-11-30T12:00:00Z"))
    expect(p.body).toContain("recorde no Agachamento (80 kg)")
    expect(p.body).toMatch(/ganhou a medalha (Bronze|Ouro)/)
  })
})

describe("push: horário e ficha nova", () => {
  it("respeita o horário do personal", () => {
    expect(shouldNotifyTrainer({ always: true, from: 0, to: 0, days: 0 })).toBe(true)
    // segunda 12:00 em Brasília = 15:00 UTC
    const mon = new Date("2026-11-30T15:00:00Z")
    expect(shouldNotifyTrainer({ always: false, from: 480, to: 1080, days: 0b0111110 }, mon)).toBe(true)
    expect(shouldNotifyTrainer({ always: false, from: 780, to: 1080, days: 0b0111110 }, mon)).toBe(false)
    expect(shouldNotifyTrainer({ always: false, from: 480, to: 1080, days: 0b1000001 }, mon)).toBe(false)
  })

  it("só avisa alunos recém-atribuídos", () => {
    expect(newAssignees(["a", "b"], ["b", "c"])).toEqual(["c"])
    expect(newAssignees([], ["a"])).toEqual(["a"])
    expect(newAssignees(["a"], ["a"])).toEqual([])
  })

  it("texto da ficha nova", () => {
    expect(assignmentPayload("w9", "Hipertrofia")).toEqual({ title: "Ficha nova: Hipertrofia", body: "Seu personal montou um treino para você.", url: "/aluno", tag: "ficha-w9" })
  })
})

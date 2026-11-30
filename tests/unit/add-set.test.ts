import { describe, expect, it } from "vitest"
import { createSeed } from "@/lib/seed"
import { addSet, startSession } from "@/lib/actions"

describe("Adicionar série no treino em andamento", () => {
  it("acrescenta uma série pendente logo após a última do exercício, com a mesma carga", () => {
    let d = createSeed()
    const w = d.workouts.find((x) => x.items.length > 1 && x.studentIds.length)!
    d = startSession(d, w.studentIds[0], w.id, "se-teste")
    const s0 = d.sessions.find((x) => x.id === "se-teste")!
    const itemId = s0.sets[0].itemId
    const before = s0.sets.filter((x) => x.itemId === itemId)
    d = addSet(d, "se-teste", itemId)
    const s1 = d.sessions.find((x) => x.id === "se-teste")!
    const after = s1.sets.filter((x) => x.itemId === itemId)
    expect(after).toHaveLength(before.length + 1)
    const extra = after.at(-1)!
    expect(extra).toMatchObject({ setIndex: before.length, done: false, load: before.at(-1)!.load })
    expect(s1.sets.indexOf(extra)).toBe(before.length)
    expect(s1.sets).toHaveLength(s0.sets.length + 1)
  })
})

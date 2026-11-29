import { withTenant } from "@/lib/server/db"
import { assertSameOrigin, handle, json, readJson, requireAccount } from "@/lib/server/http"
import { addCup, addWeight, loadHealth, saveWaterSettings, setTargetWeight, undoCup } from "@/lib/server/health"
import { HttpError } from "@/lib/server/workspace"
import type { Account } from "@/lib/server/auth"

const ID = /^[A-Za-z0-9_-]{1,64}$/

function who(a: Account, studentId: unknown) {
  if (a.role === "student") return { tenant: { role: "student" as const, trainerId: a.trainerId, studentId: a.studentId! }, studentId: a.studentId! }
  if (typeof studentId !== "string" || !ID.test(studentId)) throw new HttpError(400, "Aluno inválido.")
  return { tenant: { role: "trainer" as const, trainerId: a.trainerId }, studentId }
}

/** Água do dia (?day=AAAA-MM-DD), ajustes, pesagens e peso alvo. O personal passa ?studentId=. */
export const GET = handle(async (req) => {
  const a = await requireAccount()
  const url = new URL(req.url)
  const w = who(a, url.searchParams.get("studentId"))
  return json(await withTenant(w.tenant, (q) => loadHealth(q, a.trainerId, w.studentId, url.searchParams.get("day") ?? "")))
})

/** Ações: cup, undo, settings, weight (aluno) e target (personal). Devolve o estado atualizado. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const a = await requireAccount()
  const body = await readJson(req, 4096)
  const w = who(a, body.studentId)
  const day = String(body.day ?? "")
  return json(
    await withTenant(w.tenant, async (q) => {
      const t = w.tenant
      if (body.action === "target") {
        if (t.role !== "trainer") throw new HttpError(403, "Só o personal define o peso alvo.")
        await setTargetWeight(q, t.trainerId, w.studentId, body.kg ?? null)
      } else {
        if (t.role !== "student") throw new HttpError(403, "Só o aluno registra água e peso.")
        if (body.action === "cup") await addCup(q, t, day)
        else if (body.action === "undo") await undoCup(q, t, day)
        else if (body.action === "settings") await saveWaterSettings(q, t, body.settings, body.tz)
        else if (body.action === "weight") await addWeight(q, t, body.kg)
        else throw new HttpError(400, "Ação inválida.")
      }
      return loadHealth(q, a.trainerId, w.studentId, day)
    }),
  )
})

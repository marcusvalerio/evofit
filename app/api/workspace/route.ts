import { getDb, withTenant } from "@/lib/server/db"
import { getHours, recipientsOf } from "@/lib/server/chat"
import { pushTo } from "@/lib/server/push"
import { assignmentPayload, completionPayload, shouldNotifyTrainer } from "@/lib/push-notify"
import { isAdmin } from "@/lib/server/admin"
import { trainerHasAccess, trainerIsPaid } from "@/lib/server/billing"
import { assertSameOrigin, handle, json, readJson, requireAccount } from "@/lib/server/http"
import { applyChanges, loadWorkspace, type ChangeEvents } from "@/lib/server/workspace"
import type { Account } from "@/lib/server/auth"
import { HttpError } from "@/lib/server/workspace"
import type { Changes } from "@/lib/sync"
import { applySoloWorkouts } from "@/lib/server/link"

const tenant = (a: Account) => (a.role === "trainer" ? { role: "trainer" as const, trainerId: a.trainerId } : { role: "student" as const, trainerId: a.trainerId, studentId: a.studentId! })

/** Dados do personal (ou do aluno logado) no mesmo formato usado pelas telas. */
export const GET = handle(async () => {
  const a = await requireAccount()
  const data = await withTenant(tenant(a), (q) => loadWorkspace(q, tenant(a)))
  const admin = isAdmin(a)
  // acesso do personal (teste, assinatura ou liberação manual); o aluno não é bloqueado
  const hasAccess = a.role !== "trainer" || admin || (await trainerHasAccess(a.trainerId))
  return json({ account: { email: a.email, role: a.role, mustChangePassword: a.mustChangePassword, isAdmin: admin, onboarded: a.onboarded !== false, hasAccess, createdAt: a.createdAt, solo: !!a.solo }, data })
})

/** Recebe só o que mudou; o servidor revalida e grava numa transação. */
export const PATCH = handle(async (req) => {
  assertSameOrigin(req)
  const a = await requireAccount()
  if (a.mustChangePassword) throw new HttpError(403, "Crie sua senha antes de continuar.")
  if (a.role === "trainer" && !isAdmin(a) && !(await trainerHasAccess(a.trainerId)))
    throw new HttpError(402, "Seu teste grátis terminou. Escolha um plano em Studio → Plano para continuar.")
  const body = await readJson(req, 1024 * 1024)
  const changes = (body.changes ?? {}) as Changes
  // conta solo: as fichas da própria pessoa vão pelo workspace dela; o resto segue como aluno
  if (a.solo && changes.workouts) {
    await applySoloWorkouts(a, changes.workouts)
    delete changes.workouts
  }
  const paid = a.role === "trainer" && changes.students?.upsert.length ? await trainerIsPaid(a.trainerId as string) : undefined
  const events = await withTenant(tenant(a), (q) => applyChanges(q, tenant(a), changes, { paid, strictSets: a.role === "student" && !a.solo }))
  await notify(a, events)
  return json({ ok: true })
})

/** Avisos no celular depois do commit; falhar aqui nunca desfaz o salvamento. */
async function notify(a: Account, ev: ChangeEvents) {
  const t = tenant(a)
  // conclusão de treino → personal (dentro do horário de atendimento)
  for (const s of ev.completed) {
    try {
      if (t.role !== "student") break
      const db = getDb()
      const { userIds, senderName, hours } = await db.tx(async (q) => ({ ...(await recipientsOf(q, t, s.studentId)), hours: await getHours(q, t.trainerId) }))
      if (!userIds.length || !shouldNotifyTrainer(hours)) continue
      const data = await withTenant(t, (q) => loadWorkspace(q, t))
      const saved = data.sessions.find((x) => x.id === s.id) ?? s
      await pushTo(userIds, completionPayload(data, saved, senderName))
    } catch {
      // o treino já foi gravado; o aviso é só um extra
    }
  }
  // ficha nova → aluno
  if (t.role !== "trainer") return
  for (const w of ev.assigned) {
    try {
      const db = getDb()
      const userIds = await db.tx(async (q) => {
        const ids: string[] = []
        for (const sid of w.studentIds) ids.push(...(await recipientsOf(q, t, sid)).userIds)
        return ids
      })
      await pushTo(userIds, assignmentPayload(w.workoutId, w.workoutName))
    } catch {
      // idem
    }
  }
}

import { randomBytes, randomInt, randomUUID } from "node:crypto"
import { getDb, withTenant, type Db, type Queryable, type Tenant } from "./db"
import { HttpError, applyChanges } from "./workspace"
import { isCatalogId } from "../catalog"
import type { Changes } from "../sync"
import { hashToken, soloStudentId, throttle, type Account } from "./auth"

/**
 * Conta solo (pessoa que treina sem personal) e vínculo com personal.
 * Tabelas de vínculo só com o dono do banco; os dados de treino sempre com o papel restrito (RLS),
 * trocando o contexto de tenant dentro da mesma transação para mover tudo de uma vez.
 */

export const REQUEST_DAYS = 7
export const REQUESTS_PER_DAY = 10
export const CODE_MINUTES = 15
export const CODE_ATTEMPTS = 3
/** O que o personal passa a ver (registrado no consentimento). */
export const LINK_SCOPES = ["treinos_e_series", "recordes", "peso_e_agua", "avaliacoes", "fichas"] as const

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Row = Record<string, unknown>

/** Contexto RLS dentro de uma transação já aberta (papel restrito). */
async function as(q: Queryable, t: Tenant) {
  await q.query("set local role evofit_app")
  await q.query("select set_config('app.role', $1, true), set_config('app.trainer_id', $2, true), set_config('app.student_id', $3, true)", [
    t.role,
    t.trainerId ?? "",
    t.role === "student" ? t.studentId : "",
  ])
}
const owner = (q: Queryable) => q.query("reset role")

function requireTrainer(a: Account) {
  if (a.role !== "trainer") throw new HttpError(403, "Somente o personal envia pedidos de vínculo.")
}
function requireStudent(a: Account) {
  if (a.role !== "student" || !a.studentId) throw new HttpError(403, "Somente quem treina pode fazer isso.")
}

/* ---------- Pedido pelo e-mail (personal) ---------- */

/**
 * O personal digita o e-mail. A resposta é sempre a mesma: não revela se a conta existe.
 * Conta solo → pedido de vínculo; sem conta → convite por e-mail (vira pedido no cadastro);
 * outra situação → registro cancelado (gasta a cota igual, para não vazar pela contagem).
 */
export async function requestLink(a: Account, email: unknown, db: Db = getDb()) {
  requireTrainer(a)
  const e = typeof email === "string" ? email.trim().toLowerCase() : ""
  if (!EMAIL.test(e) || e.length > 254) throw Object.assign(new HttpError(400, "Verifique os campos."), { fields: { email: "Informe um e-mail válido." } })
  const sent = await db.tx(async (q) => {
    const n = (await q.query<{ n: number }>("select count(*)::int as n from link_requests where trainer_id = $1 and created_at > now() - interval '1 day'", [a.trainerId])).rows[0].n
    if (n >= REQUESTS_PER_DAY) throw new HttpError(429, `Limite de ${REQUESTS_PER_DAY} pedidos por dia. Tente amanhã.`)
    const u = (await q.query<{ id: string; solo: boolean; disabled_at: unknown }>("select id, solo, disabled_at from users where lower(email) = $1", [e])).rows[0]
    const exp = `now() + make_interval(days => ${REQUEST_DAYS})`
    if (u?.solo && !u.disabled_at) {
      const dup = await q.query("select 1 from link_requests where trainer_id = $1 and user_id = $2 and status = 'pending' and expires_at > now()", [a.trainerId, u.id])
      await q.query("update link_requests set status = 'canceled', decided_at = now() where trainer_id = $1 and user_id = $2 and status = 'pending'", [a.trainerId, u.id])
      await q.query(`insert into link_requests (trainer_id, user_id, via, expires_at) values ($1, $2, 'email', ${exp})`, [a.trainerId, u.id])
      return dup.rows.length ? null : "request"
    }
    if (!u) {
      await q.query(`insert into link_requests (trainer_id, email, via, expires_at) values ($1, $2, 'email', ${exp})`, [a.trainerId, e])
      return "invite"
    }
    await q.query(`insert into link_requests (trainer_id, email, via, status, decided_at, expires_at) values ($1, $2, 'email', 'canceled', now(), now())`, [a.trainerId, e])
    return null
  })
  if (sent) {
    const name = await trainerName(a.trainerId, db)
    const { EMAILS, sendLifecycleEmail } = await import("./email")
    const mail = sent === "invite" ? EMAILS.linkInvite(name, e) : EMAILS.linkRequest(name)
    await sendLifecycleEmail(e, sent === "invite" ? "convite_vinculo" : "pedido_vinculo", mail, "", db)
  }
  return { ok: true as const }
}

async function trainerName(trainerId: string, db: Db) {
  const r = await withTenant({ role: "trainer", trainerId }, (q) => q.query<{ name: string }>("select name from trainers where id = $1", [trainerId]), db)
  return r.rows[0]?.name ?? "Seu personal"
}

/* ---------- Código de 6 dígitos (aluno gera, personal digita) ---------- */

export async function createLinkCode(a: Account, db: Db = getDb()) {
  requireStudent(a)
  if (!a.solo) throw new HttpError(409, "Você já tem um personal. Desvincule-se antes de gerar um código.")
  return db.tx(async (q) => {
    await q.query("delete from link_codes where expires_at < now()")
    let code = ""
    for (let i = 0; i < 20 && !code; i++) {
      const c = String(randomInt(0, 1_000_000)).padStart(6, "0")
      const used = await q.query("select 1 from link_codes where code_hash = $1 and user_id <> $2", [hashToken(c), a.userId])
      if (!used.rows.length) code = c
    }
    if (!code) throw new HttpError(503, "Tente de novo em instantes.")
    const r = await q.query<{ expires_at: Date | string }>(
      `insert into link_codes (user_id, code_hash, expires_at) values ($1, $2, now() + make_interval(mins => ${CODE_MINUTES}))
       on conflict (user_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, created_at = now() returning expires_at`,
      [a.userId, hashToken(code)],
    )
    return { code, expiresAt: new Date(r.rows[0].expires_at).toISOString() }
  })
}

/** O personal digita o código: até 3 tentativas a cada 15 minutos. Cria o pedido; o aluno ainda confirma no app. */
export async function redeemLinkCode(a: Account, code: unknown, db: Db = getDb()) {
  requireTrainer(a)
  if (!(await throttle(`linkcode:${a.trainerId}`, CODE_ATTEMPTS, CODE_MINUTES, db))) throw new HttpError(429, "Muitas tentativas. Aguarde 15 minutos e peça um código novo.")
  const c = typeof code === "string" ? code.replace(/\D/g, "") : ""
  if (c.length !== 6) throw new HttpError(400, "Código inválido ou vencido.")
  await db.tx(async (q) => {
    const row = (
      await q.query<{ user_id: string }>(
        "select k.user_id from link_codes k join users u on u.id = k.user_id where k.code_hash = $1 and k.expires_at > now() and u.solo and u.disabled_at is null",
        [hashToken(c)],
      )
    ).rows[0]
    if (!row) throw new HttpError(400, "Código inválido ou vencido.")
    await q.query("delete from link_codes where user_id = $1", [row.user_id])
    await q.query("update link_requests set status = 'canceled', decided_at = now() where trainer_id = $1 and user_id = $2 and status = 'pending'", [a.trainerId, row.user_id])
    await q.query(`insert into link_requests (trainer_id, user_id, via, expires_at) values ($1, $2, 'code', now() + make_interval(days => ${REQUEST_DAYS}))`, [a.trainerId, row.user_id])
  })
  return { ok: true as const }
}

/* ---------- O que o aluno vê ---------- */

export interface LinkRequestView {
  id: string
  trainerName: string
  photo: string | null
  via: "email" | "code"
  expiresAt: string
}
export interface LinkStatus {
  solo: boolean
  pending: LinkRequestView[]
  trainer: { name: string; photo: string | null } | null
}

async function trainerCard(q: Queryable, trainerId: string) {
  await as(q, { role: "trainer", trainerId })
  const t = (await q.query<{ name: string; photo: string | null }>("select name, photo from trainers where id = $1", [trainerId])).rows[0]
  await owner(q)
  return t ? { name: String(t.name), photo: typeof t.photo === "string" ? t.photo : null } : null
}

export async function linkStatus(a: Account, db: Db = getDb()): Promise<LinkStatus> {
  requireStudent(a)
  return db.tx(async (q) => {
    if (!a.solo) return { solo: false, pending: [], trainer: await trainerCard(q, a.trainerId) }
    const rows = (
      await q.query<{ id: string; trainer_id: string; via: "email" | "code"; expires_at: Date | string }>(
        "select id, trainer_id, via, expires_at from link_requests where user_id = $1 and status = 'pending' and expires_at > now() order by created_at desc limit 5",
        [a.userId],
      )
    ).rows
    const pending: LinkRequestView[] = []
    for (const r of rows) {
      const t = await trainerCard(q, r.trainer_id)
      if (t) pending.push({ id: r.id, trainerName: t.name, photo: t.photo, via: r.via, expiresAt: new Date(r.expires_at).toISOString() })
    }
    return { solo: true, pending, trainer: null }
  })
}

/* ---------- Mover/copiar o histórico entre tenants ---------- */

type Side = { trainerId: string; studentId: string }

/** Id livre no destino: mantém o original quando possível. */
const freeId = (id: string, taken: Set<string>) => {
  let out = id
  while (taken.has(out)) out = `${id.slice(0, 55)}-${randomBytes(3).toString("hex")}`
  taken.add(out)
  return out
}

/**
 * Copia o aluno e o histórico dele de `from` para `to` (novo aluno `to.studentId`), sempre sob RLS.
 * Fichas: as atribuídas ao aluno viram fichas dele no destino (atribuídas só a ele).
 */
async function copyStudent(q: Queryable, from: Side, to: Side, opts: { name?: string } = {}) {
  await as(q, { role: "trainer", trainerId: from.trainerId })
  const rows = async (sql: string) => (await q.query<Row>(sql, [from.studentId])).rows
  const st = (await rows("select * from students where id = $1"))[0]
  if (!st) throw new HttpError(404, "Aluno não encontrado.")
  const sessions = await rows("select * from sessions where student_id = $1 order by started_at")
  const assessments = await rows("select * from assessments where student_id = $1")
  const workouts = await rows("select w.* from workouts w join workout_assignments a on a.trainer_id = w.trainer_id and a.workout_id = w.id where a.student_id = $1")
  const water = await rows("select day, ml, created_at from water_logs where student_id = $1")
  const waterCfg = (await rows("select * from water_settings where student_id = $1"))[0]
  const weight = await rows("select kg, measured_at, created_at from weight_logs where student_id = $1")

  // destino como personal: aluno, fichas e avaliações
  await as(q, { role: "trainer", trainerId: to.trainerId })
  await q.query(
    "insert into students (trainer_id, id, name, goal, level, weekly_target, notes, status, created_at, phone, target_weight_kg) values ($1, $2, $3, $4, $5, $6, '', 'ativo', $7, $8, $9)",
    [to.trainerId, to.studentId, opts.name ?? st.name, st.goal, st.level, st.weekly_target, st.created_at, st.phone ?? "", st.target_weight_kg ?? null],
  )
  const wTaken = new Set((await q.query<{ id: string }>("select id from workouts")).rows.map((r) => String(r.id)))
  const wMap = new Map<string, string>()
  for (const w of workouts) {
    const id = freeId(String(w.id), wTaken)
    wMap.set(String(w.id), id)
    await q.query(
      "insert into workouts (trainer_id, id, name, description, items, created_at, updated_at, start_date, change_date) values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9)",
      [to.trainerId, id, w.name, w.description, JSON.stringify(w.items), w.created_at, w.updated_at, w.start_date ?? null, w.change_date ?? null],
    )
    await q.query("insert into workout_assignments (trainer_id, workout_id, student_id) values ($1, $2, $3)", [to.trainerId, id, to.studentId])
  }
  const aTaken = new Set((await q.query<{ id: string }>("select id from assessments")).rows.map((r) => String(r.id)))
  for (const x of assessments) {
    await q.query(
      `insert into assessments (trainer_id, id, student_id, date, sex, age, weight_kg, height_cm, body_fat_pct, skinfolds, circumferences, notes, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13)`,
      [to.trainerId, freeId(String(x.id), aTaken), to.studentId, x.date, x.sex, x.age, x.weight_kg, x.height_cm, x.body_fat_pct, JSON.stringify(x.skinfolds), JSON.stringify(x.circumferences), x.notes, x.created_at],
    )
  }
  const sTaken = new Set((await q.query<{ id: string }>("select id from sessions")).rows.map((r) => String(r.id)))

  // destino como o próprio aluno: sessões (com séries e recordes), água e peso
  await as(q, { role: "student", trainerId: to.trainerId, studentId: to.studentId })
  for (const s of sessions) {
    await q.query(
      `insert into sessions (trainer_id, id, student_id, workout_id, workout_name, started_at, finished_at, status, sets, note, checkin)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11::jsonb)`,
      [to.trainerId, freeId(String(s.id), sTaken), to.studentId, wMap.get(String(s.workout_id)) ?? String(s.workout_id), s.workout_name, s.started_at, s.finished_at, s.status, JSON.stringify(s.sets), s.note, s.checkin == null ? null : JSON.stringify(s.checkin)],
    )
  }
  for (const w of water) await q.query("insert into water_logs (trainer_id, student_id, day, ml, created_at) values ($1, $2, $3, $4, $5)", [to.trainerId, to.studentId, w.day, w.ml, w.created_at])
  for (const w of weight) await q.query("insert into weight_logs (trainer_id, student_id, kg, measured_at, created_at) values ($1, $2, $3, $4, $5)", [to.trainerId, to.studentId, w.kg, w.measured_at, w.created_at])
  if (waterCfg)
    await q.query("insert into water_settings (trainer_id, student_id, goal_ml, remind, tz, hours) values ($1, $2, $3, $4, $5, $6)", [to.trainerId, to.studentId, waterCfg.goal_ml, waterCfg.remind, waterCfg.tz, waterCfg.hours])
  await owner(q)
}

/* ---------- Aceitar / recusar ---------- */

export async function decideLink(a: Account, requestId: unknown, accept: boolean, db: Db = getDb()) {
  requireStudent(a)
  if (typeof requestId !== "string" || !UUID.test(requestId)) throw new HttpError(400, "Pedido inválido.")
  return db.tx(async (q) => {
    const r = (
      await q.query<{ id: string; trainer_id: string }>(
        "select id, trainer_id from link_requests where id = $1 and user_id = $2 and status = 'pending' and expires_at > now() for update",
        [requestId, a.userId],
      )
    ).rows[0]
    if (!r) throw new HttpError(410, "Pedido vencido ou já respondido.")
    if (!accept) {
      await q.query("update link_requests set status = 'declined', decided_at = now() where id = $1", [r.id])
      await q.query("insert into link_consents (user_id, trainer_id, request_id, action) values ($1, $2, $3, 'declined')", [a.userId, r.trainer_id, r.id])
      return { ok: true as const }
    }
    const u = (await q.query<{ solo: boolean; trainer_id: string; student_id: string }>("select solo, trainer_id, student_id from users where id = $1 for update", [a.userId])).rows[0]
    if (!u?.solo) throw new HttpError(409, "Você já tem um personal. Só um personal por vez.")
    const kind = await trainerKind(q, r.trainer_id)
    if (kind !== "personal") throw new HttpError(410, "Pedido vencido ou já respondido.")
    const from = { trainerId: u.trainer_id, studentId: u.student_id }
    const to = { trainerId: r.trainer_id, studentId: soloStudentId() }
    await copyStudent(q, from, to)
    await q.query("update users set trainer_id = $2, student_id = $3, solo = false where id = $1", [a.userId, to.trainerId, to.studentId])
    // o workspace solo deixa de existir: o histórico agora está no tenant do personal
    await as(q, { role: "trainer", trainerId: from.trainerId })
    await q.query("delete from trainers where id = $1 and kind = 'solo'", [from.trainerId])
    await owner(q)
    await q.query("update link_requests set status = 'accepted', decided_at = now() where id = $1", [r.id])
    await q.query("update link_requests set status = 'canceled', decided_at = now() where user_id = $1 and status = 'pending'", [a.userId])
    await q.query("delete from link_codes where user_id = $1", [a.userId])
    await q.query("insert into link_consents (user_id, trainer_id, request_id, action, scopes) values ($1, $2, $3, 'accepted', $4)", [a.userId, r.trainer_id, r.id, [...LINK_SCOPES]])
    return { ok: true as const }
  })
}

async function trainerKind(q: Queryable, trainerId: string) {
  await as(q, { role: "trainer", trainerId })
  const k = (await q.query<{ kind: string }>("select kind from trainers where id = $1", [trainerId])).rows[0]?.kind
  await owner(q)
  return k
}

/* ---------- Desvincular ---------- */

/**
 * Volta a ser conta solo com todo o histórico (cópia), as fichas do personal como fichas dela e as
 * avaliações feitas por ele. O chat e o cadastro (arquivado) ficam com o personal; o aluno perde o acesso.
 */
export async function unlink(a: Account, db: Db = getDb()) {
  requireStudent(a)
  if (a.solo) throw new HttpError(409, "Você não tem personal vinculado.")
  return db.tx(async (q) => {
    const u = (await q.query<{ trainer_id: string; student_id: string; solo: boolean }>("select trainer_id, student_id, solo from users where id = $1 for update", [a.userId])).rows[0]
    if (!u || u.solo) throw new HttpError(409, "Você não tem personal vinculado.")
    const from = { trainerId: u.trainer_id, studentId: u.student_id }
    await as(q, { role: "trainer", trainerId: from.trainerId })
    const name = (await q.query<{ name: string }>("select name from students where id = $1", [from.studentId])).rows[0]?.name
    if (!name) throw new HttpError(404, "Aluno não encontrado.")
    const soloId = randomUUID()
    await q.query("select set_config('app.trainer_id', $1, true)", [soloId])
    await q.query("insert into trainers (id, slug, name, kind) values ($1, $2, $3, 'solo')", [soloId, `solo-${randomBytes(6).toString("hex")}`, name])
    const to = { trainerId: soloId, studentId: soloStudentId() }
    await copyStudent(q, from, to, { name })
    // o personal mantém o cadastro arquivado (e o chat); o aluno deixa de aparecer como ativo
    await as(q, { role: "trainer", trainerId: from.trainerId })
    await q.query("update students set status = 'arquivado' where id = $1", [from.studentId])
    await owner(q)
    await q.query("update users set trainer_id = $2, student_id = $3, solo = true where id = $1", [a.userId, to.trainerId, to.studentId])
    await q.query("delete from invites where trainer_id = $1 and student_id = $2", [from.trainerId, from.studentId])
    await q.query("insert into link_consents (user_id, trainer_id, action) values ($1, $2, 'unlinked')", [a.userId, from.trainerId])
    return { ok: true as const }
  })
}

/* ---------- Fichas da conta solo ---------- */

/** A pessoa da conta solo monta as próprias fichas: grava como "personal" do próprio workspace, só para ela. */
export function soloTenant(a: Account): Tenant {
  if (a.role !== "student" || !a.solo) throw new HttpError(403, "Sem permissão: fichas são do personal.")
  return { role: "trainer", trainerId: a.trainerId }
}

/** Aplica só as fichas enviadas pela conta solo: exercícios da biblioteca, atribuídas só a ela. */
export async function applySoloWorkouts(a: Account, workouts: NonNullable<Changes["workouts"]>, db: Db = getDb()) {
  const t = soloTenant(a)
  for (const w of workouts.upsert ?? []) {
    const ws = w as { studentIds?: unknown; items?: { exerciseId?: unknown }[] }
    if (!Array.isArray(ws.studentIds) || ws.studentIds.length !== 1 || ws.studentIds[0] !== a.studentId) throw new HttpError(403, "Sem permissão: a ficha é só sua.")
    if (!Array.isArray(ws.items) || ws.items.some((i) => typeof i?.exerciseId !== "string" || !isCatalogId(i.exerciseId))) throw new HttpError(400, "Dados inválidos: use exercícios da biblioteca.")
  }
  await withTenant(t, (q) => applyChanges(q, t as Extract<Tenant, { role: "trainer" }>, { workouts }), db)
}

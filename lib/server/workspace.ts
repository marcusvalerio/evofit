import type { Assessment, Payment, ContactRequest, DemoData, Exercise, Session, Student, TrainerProfile, Workout, WorkoutItem } from "../types"
import { SPECIALTIES } from "../types"
import { DATA_VERSION } from "../seed"
import { isoDayOf } from "../date"
import { isAssessment, isPayment, isExercise, isPhotoOrEmpty, isProfile, isSession, isStudent, isWorkout } from "../validate"
export { isPhotoOrEmpty }
import { normalizeInstagram, normalizePhone, validateAssessment, validateMedia, validateProfile, validateStudent, validateWorkout } from "../actions"
import { isCatalogId } from "../catalog"
import type { Changes, MediaRow } from "../sync"
import { isCompletionTransition, newAssignees } from "../push-notify"
import { affected, type Queryable, type Tenant } from "./db"

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
const forbid = (what: string) => new HttpError(403, `Sem permissão: ${what}.`)
const invalid = (what: string) => new HttpError(400, `Dados inválidos: ${what}.`)

type Ctx = Exclude<Tenant, { role: "public" }>

const ID = /^[A-Za-z0-9_-]{1,64}$/
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v))
const isoOrNull = (v: unknown) => (v === null || v === undefined ? null : iso(v))
const validDate = (s: string) => !Number.isNaN(Date.parse(s))
/** Coluna date → AAAA-MM-DD. O driver entrega meia-noite local, então os campos locais são os do dia. */
const dayOrNull = (v: unknown) => (v === null || v === undefined ? null : v instanceof Date ? isoDayOf(v) : String(v).slice(0, 10))
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v))

/* ---------- Leitura ---------- */

type Row = Record<string, unknown>

export async function loadWorkspace(q: Queryable, ctx: Ctx): Promise<DemoData> {
  const t = (await q.query<Row>("select * from trainers where id = $1", [ctx.trainerId])).rows[0]
  if (!t) throw new HttpError(404, "Conta não encontrada.")
  // sequencial: a transação usa uma única conexão
  const rows = async (sql: string) => (await q.query<Row>(sql)).rows
  const students = await rows("select * from students order by created_at, id")
  const exercises = await rows("select * from exercises order by name")
  const media = await rows("select * from exercise_media")
  const workouts = await rows("select * from workouts order by created_at, id")
  const assignments = await rows("select * from workout_assignments")
  const sessions = await rows("select * from sessions order by started_at, id")
  const contacts = await rows("select * from contact_requests order by created_at")
  const assessments = await rows("select * from assessments order by date, id")
  // pagamentos e chave Pix são só do personal (RLS também bloqueia o aluno)
  const payments = ctx.role === "trainer" ? await rows("select * from payments order by month, id") : []

  const assigned = new Map<string, string[]>()
  for (const a of assignments) assigned.set(String(a.workout_id), [...(assigned.get(String(a.workout_id)) ?? []), String(a.student_id)])

  return {
    version: DATA_VERSION,
    seededAt: iso(t.created_at),
    profile: {
      slug: String(t.slug),
      name: String(t.name),
      headline: String(t.headline),
      bio: String(t.bio),
      city: String(t.city),
      state: String(t.state),
      region: String(t.region),
      modality: t.modality as TrainerProfile["modality"],
      specialties: (t.specialties as string[]) ?? [],
      registry: String(t.registry),
      accent: t.accent as TrainerProfile["accent"],
      pixKey: ctx.role === "trainer" ? String(t.pix_key ?? "") : "",
      whatsapp: String(t.whatsapp ?? ""),
      instagram: String(t.instagram ?? ""),
      directoryVisible: Boolean(t.directory_visible),
      photo: typeof t.photo === "string" ? t.photo : null,
    },
    students: students.map(
      (s): Student => ({
        id: String(s.id),
        name: String(s.name),
        goal: String(s.goal),
        level: s.level as Student["level"],
        weeklyTarget: Number(s.weekly_target),
        notes: String(s.notes),
        phone: String(s.phone ?? ""),
        monthlyFee: ctx.role === "trainer" ? numOrNull(s.monthly_fee) : null,
        dueDay: ctx.role === "trainer" ? numOrNull(s.due_day) : null,
        status: s.status as Student["status"],
        createdAt: iso(s.created_at),
      }),
    ),
    exercises: exercises.map(
      (e): Exercise => ({ id: String(e.id), name: String(e.name), muscleGroup: String(e.muscle_group), equipment: String(e.equipment), instructions: String(e.instructions), custom: true }),
    ),
    exerciseMedia: Object.fromEntries(media.map((m) => [String(m.exercise_id), { videoUrl: String(m.video_url), tip: String(m.tip) }])),
    workouts: workouts.map(
      (w): Workout => ({
        id: String(w.id),
        name: String(w.name),
        description: String(w.description),
        items: w.items as WorkoutItem[],
        studentIds: assigned.get(String(w.id)) ?? [],
        startDate: dayOrNull(w.start_date),
        changeDate: dayOrNull(w.change_date),
        createdAt: iso(w.created_at),
        updatedAt: iso(w.updated_at),
      }),
    ),
    sessions: sessions.map(
      (s): Session => ({
        id: String(s.id),
        studentId: String(s.student_id),
        workoutId: String(s.workout_id),
        workoutName: String(s.workout_name),
        startedAt: iso(s.started_at),
        finishedAt: isoOrNull(s.finished_at),
        status: s.status as Session["status"],
        sets: s.sets as Session["sets"],
        note: String(s.note),
        checkin: (s.checkin as Session["checkin"]) ?? null,
      }),
    ),
    contactRequests: contacts.map(
      (c): ContactRequest => ({ id: String(c.id), trainerSlug: String(t.slug), name: String(c.name), contact: String(c.contact), message: String(c.message), createdAt: iso(c.created_at) }),
    ),
    assessments: assessments.map(
      (a): Assessment => ({
        id: String(a.id),
        studentId: String(a.student_id),
        date: a.date instanceof Date ? a.date.toISOString().slice(0, 10) : String(a.date).slice(0, 10),
        sex: a.sex as Assessment["sex"],
        age: numOrNull(a.age),
        weightKg: numOrNull(a.weight_kg),
        heightCm: numOrNull(a.height_cm),
        bodyFatPct: numOrNull(a.body_fat_pct),
        skinfolds: (a.skinfolds as Assessment["skinfolds"]) ?? {},
        circumferences: (a.circumferences as Assessment["circumferences"]) ?? {},
        notes: String(a.notes),
        createdAt: iso(a.created_at),
      }),
    ),
    payments: payments.map(
      (p): Payment => ({ id: String(p.id), studentId: String(p.student_id), month: String(p.month), amount: Number(p.amount), paidAt: iso(p.paid_at) }),
    ),
    activeStudentId: ctx.role === "student" ? ctx.studentId : null,
  }
}

/* ---------- Escrita ---------- */

const LIMIT = { payments: 2000, assessments: 300, students: 300, exercises: 300, workouts: 200, sessions: 100, items: 60, sets: 400 }

function checkSize<T>(list: T[] | undefined, max: number, what: string) {
  if (list && list.length > max) throw invalid(`muitos registros em ${what}`)
}

function checkStudent(s: unknown): asserts s is Student {
  if (!isStudent(s) || !ID.test(s.id) || !validDate(s.createdAt)) throw invalid("aluno")
  if (Object.keys(validateStudent(s)).length) throw invalid(`aluno “${s.name}”`)
}

function checkAssessment(a: unknown): asserts a is Assessment {
  if (!isAssessment(a) || !ID.test(a.id) || !ID.test(a.studentId) || !validDate(a.createdAt)) throw invalid("avaliação")
  if (Object.keys(validateAssessment(a)).length) throw invalid("medidas da avaliação")
}

function checkExercise(e: unknown): asserts e is Exercise {
  if (!isExercise(e) || !ID.test(e.id) || e.custom !== true) throw invalid("exercício")
  const n = e.name.trim()
  if (n.length < 2 || n.length > 80 || !e.muscleGroup || e.muscleGroup.length > 40 || e.equipment.length > 60 || e.instructions.length > 600) throw invalid(`exercício “${e.name}”`)
}

function checkWorkout(w: unknown): asserts w is Workout {
  if (!isWorkout(w) || !ID.test(w.id) || !validDate(w.createdAt) || !validDate(w.updatedAt)) throw invalid("ficha")
  const n = w.name.trim()
  if (n.length < 2 || n.length > 80 || w.description.length > 300 || w.items.length > LIMIT.items) throw invalid(`ficha “${w.name}”`)
  if (w.items.some((i) => !ID.test(i.id) || i.exerciseId.length > 120 || i.reps.length > 20 || i.notes.length > 300)) throw invalid(`itens da ficha “${w.name}”`)
  if (Object.keys(validateWorkout(w).itemErrors).length) throw invalid(`itens da ficha “${w.name}”`)
  if (new Set(w.studentIds).size !== w.studentIds.length || w.studentIds.some((s) => !ID.test(s))) throw invalid("alunos da ficha")
}

function checkSession(s: unknown): asserts s is Session {
  if (!isSession(s) || !ID.test(s.id) || !ID.test(s.studentId) || !ID.test(s.workoutId)) throw invalid("sessão")
  if (!validDate(s.startedAt) || (s.finishedAt !== null && !validDate(s.finishedAt))) throw invalid("datas da sessão")
  if ((s.status === "concluida") !== (s.finishedAt !== null)) throw invalid("situação da sessão")
  if (s.workoutName.length > 80 || s.note.length > 300 || s.sets.length > LIMIT.sets) throw invalid("sessão")
  if (s.sets.some((x) => x.exerciseName.length > 120 || x.exerciseId.length > 120 || (x.reps !== null && (x.reps < 0 || x.reps > 1000)) || (x.load !== null && (x.load < 0 || x.load > 2000))))
    throw invalid("séries da sessão")
}

async function upsertSession(q: Queryable, ctx: Ctx, s: Session) {
  await q.query(
    `insert into sessions (trainer_id, id, student_id, workout_id, workout_name, started_at, finished_at, status, sets, note, checkin)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11::jsonb)
     on conflict (trainer_id, id) do update set finished_at = excluded.finished_at, status = excluded.status, sets = excluded.sets, note = excluded.note, checkin = excluded.checkin`,
    [ctx.trainerId, s.id, s.studentId, s.workoutId, s.workoutName, s.startedAt, s.finishedAt, s.status, JSON.stringify(s.sets), s.note, s.checkin === null ? null : JSON.stringify(s.checkin)],
  )
}

/** Aplica as mudanças enviadas pelo app, revalidando formato, regras e permissões. RLS é a segunda barreira. */
/** O que mudou de estado neste salvamento (para os avisos push, enviados depois do commit). */
export interface ChangeEvents {
  /** sessões que passaram a "concluida" agora */
  completed: Session[]
  /** alunos que receberam uma ficha agora */
  assigned: { workoutId: string; workoutName: string; studentIds: string[] }[]
}

export async function applyChanges(q: Queryable, ctx: Ctx, c: Changes, opts: { paid?: boolean; strictSets?: boolean } = {}): Promise<ChangeEvents> {
  const events: ChangeEvents = { completed: [], assigned: [] }
  checkSize(c.students?.upsert, LIMIT.students, "alunos")
  checkSize(c.exercises?.upsert, LIMIT.exercises, "exercícios")
  checkSize(c.workouts?.upsert, LIMIT.workouts, "fichas")
  checkSize(c.sessions?.upsert, LIMIT.sessions, "sessões")
  checkSize(c.media?.upsert, LIMIT.exercises, "vídeos e dicas")
  checkSize(c.assessments?.upsert, LIMIT.assessments, "avaliações")
  checkSize(c.payments?.upsert, LIMIT.payments, "pagamentos")

  if (ctx.role === "student") {
    if (c.profile || c.students || c.exercises || c.media || c.workouts || c.contactRequests || c.assessments || c.payments) throw forbid("alunos só registram os próprios treinos")
    for (const s of c.sessions?.upsert ?? []) {
      checkSession(s)
      if (s.studentId !== ctx.studentId) throw forbid("sessão de outro aluno")
      const w = await q.query<{ items: { id: string; sets: number }[] }>("select items from workouts where id = $1", [s.workoutId])
      if (!w.rows.length) throw forbid("ficha não liberada para você")
      const prevRow = (await q.query<{ status: string; sets: { itemId: string; setIndex: number }[] }>("select status, sets from sessions where id = $1", [s.id])).rows[0]
      const prev = prevRow?.status
      // Aluno com personal segue a prescrição: só exercícios da ficha e no máximo as séries prescritas
      // (séries já gravadas antes continuam válidas, caso o personal mude a ficha no meio do treino).
      if (opts.strictSets) {
        const prescribed = new Map((w.rows[0].items ?? []).map((i) => [i.id, i.sets]))
        const had = new Set((prevRow?.sets ?? []).map((x) => `${x.itemId}:${x.setIndex}`))
        for (const set of s.sets) {
          const max = prescribed.get(set.itemId)
          const known = had.has(`${set.itemId}:${set.setIndex}`)
          if (!known && (max === undefined || set.setIndex >= max)) throw forbid("a ficha é definida pelo seu personal")
        }
      }
      await upsertSession(q, ctx, s).catch((e) => {
        throw toHttp(e, "sessão já concluída não pode ser alterada")
      })
      if (isCompletionTransition(prev, s)) events.completed.push(s)
    }
    for (const id of c.sessions?.delete ?? []) {
      const r = await q.query("delete from sessions where id = $1", [id])
      if (!affected(r)) throw forbid("só é possível descartar um treino em andamento")
    }
    return events
  }

  // ----- personal -----
  if (c.sessions?.upsert.length) throw forbid("sessões são registradas pelo aluno")
  if (c.contactRequests?.upsert.length) throw forbid("solicitações chegam pelo diretório")
  if (c.students?.delete.length) throw forbid("alunos são arquivados, não excluídos")

  if (c.profile) {
    const p = c.profile
    if (!isProfile(p) || Object.keys(validateProfile(p)).length) throw invalid("perfil")
    if (p.specialties.length > SPECIALTIES.length || p.specialties.some((s) => !(SPECIALTIES as readonly string[]).includes(s))) throw invalid("especialidades")
    if (p.name.length > 80 || p.city.length > 80 || p.region.length > 80 || p.registry.length > 40) throw invalid("perfil")
    if (!isPhotoOrEmpty(p.photo)) throw invalid("foto (use JPEG, WebP ou PNG de até 300 KB)")
    await q.query(
      `update trainers set name = $2, headline = $3, bio = $4, city = $5, state = $6, region = $7, modality = $8, specialties = $9, registry = $10, accent = $11, directory_visible = $12, pix_key = $13, whatsapp = $14, instagram = $15, photo = $16 where id = $1`,
      [ctx.trainerId, p.name, p.headline, p.bio, p.city, p.state, p.region, p.modality, p.specialties, p.registry, p.accent, p.directoryVisible, p.pixKey.trim(), normalizePhone(p.whatsapp), normalizeInstagram(p.instagram), p.photo ?? null],
    )
  }

  for (const s of c.students?.upsert ?? []) {
    checkStudent(s)
    await q.query(
      `insert into students (trainer_id, id, name, goal, level, weekly_target, notes, status, created_at, phone, monthly_fee, due_day) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       on conflict (trainer_id, id) do update set name = excluded.name, goal = excluded.goal, level = excluded.level, weekly_target = excluded.weekly_target, notes = excluded.notes, status = excluded.status, phone = excluded.phone, monthly_fee = excluded.monthly_fee, due_day = excluded.due_day`,
      [ctx.trainerId, s.id, s.name, s.goal, s.level, s.weeklyTarget, s.notes, s.status, s.createdAt, s.phone, s.monthlyFee, s.dueDay],
    )
  }

  // Beta: sem limite de alunos por personal.

  for (const e of c.exercises?.upsert ?? []) {
    checkExercise(e)
    await q.query(
      `insert into exercises (trainer_id, id, name, muscle_group, equipment, instructions) values ($1, $2, $3, $4, $5, $6)
       on conflict (trainer_id, id) do update set name = excluded.name, muscle_group = excluded.muscle_group, equipment = excluded.equipment, instructions = excluded.instructions`,
      [ctx.trainerId, e.id, e.name.trim(), e.muscleGroup, e.equipment, e.instructions],
    )
  }

  for (const w of c.workouts?.upsert ?? []) {
    checkWorkout(w)
    await q.query(
      `insert into workouts (trainer_id, id, name, description, items, created_at, updated_at, start_date, change_date) values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9)
       on conflict (trainer_id, id) do update set name = excluded.name, description = excluded.description, items = excluded.items, updated_at = excluded.updated_at,
         start_date = excluded.start_date, change_date = excluded.change_date`,
      [ctx.trainerId, w.id, w.name.trim(), w.description, JSON.stringify(w.items), w.createdAt, w.updatedAt, w.startDate ?? null, w.changeDate ?? null],
    )
    const before = (await q.query<{ student_id: string }>("select student_id from workout_assignments where workout_id = $1", [w.id])).rows.map((x) => String(x.student_id))
    const fresh = newAssignees(before, w.studentIds)
    if (fresh.length) events.assigned.push({ workoutId: w.id, workoutName: w.name.trim(), studentIds: fresh })
    await q.query("delete from workout_assignments where workout_id = $1", [w.id])
    for (const sid of w.studentIds) {
      await q.query("insert into workout_assignments (trainer_id, workout_id, student_id) values ($1, $2, $3)", [ctx.trainerId, w.id, sid]).catch((e) => {
        throw toHttp(e, "aluno da ficha não existe")
      })
    }
  }

  for (const m of c.media?.upsert ?? []) {
    const row = m as MediaRow
    if (!row || typeof row.exerciseId !== "string" || typeof row.videoUrl !== "string" || typeof row.tip !== "string") throw invalid("vídeo/dica")
    if (Object.keys(validateMedia(row)).length) throw invalid("vídeo/dica")
    const known = isCatalogId(row.exerciseId) || (await q.query("select 1 from exercises where id = $1", [row.exerciseId])).rows.length > 0
    if (!known) throw invalid("exercício do vídeo/dica")
    await q.query(
      `insert into exercise_media (trainer_id, exercise_id, video_url, tip) values ($1, $2, $3, $4)
       on conflict (trainer_id, exercise_id) do update set video_url = excluded.video_url, tip = excluded.tip`,
      [ctx.trainerId, row.exerciseId, row.videoUrl.trim(), row.tip.trim()],
    )
  }

  for (const a of c.assessments?.upsert ?? []) {
    checkAssessment(a)
    await q
      .query(
        `insert into assessments (trainer_id, id, student_id, date, sex, age, weight_kg, height_cm, body_fat_pct, skinfolds, circumferences, notes, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13)
         on conflict (trainer_id, id) do update set date = excluded.date, sex = excluded.sex, age = excluded.age, weight_kg = excluded.weight_kg, height_cm = excluded.height_cm,
           body_fat_pct = excluded.body_fat_pct, skinfolds = excluded.skinfolds, circumferences = excluded.circumferences, notes = excluded.notes`,
        [ctx.trainerId, a.id, a.studentId, a.date, a.sex, a.age, a.weightKg, a.heightCm, a.bodyFatPct, JSON.stringify(a.skinfolds), JSON.stringify(a.circumferences), a.notes, a.createdAt],
      )
      .catch((e) => {
        throw toHttp(e, "aluno da avaliação não existe")
      })
  }
  for (const id of c.assessments?.delete ?? []) await q.query("delete from assessments where id = $1", [id])

  for (const p of c.payments?.upsert ?? []) {
    if (!isPayment(p) || !ID.test(p.id) || !ID.test(p.studentId) || !validDate(p.paidAt)) throw invalid("pagamento")
    await q
      .query(
        `insert into payments (trainer_id, id, student_id, month, amount, paid_at) values ($1, $2, $3, $4, $5, $6)
         on conflict (trainer_id, id) do update set amount = excluded.amount, paid_at = excluded.paid_at`,
        [ctx.trainerId, p.id, p.studentId, p.month, p.amount, p.paidAt],
      )
      .catch((e) => {
        throw toHttp(e, "pagamento repetido ou aluno inexistente")
      })
  }
  for (const id of c.payments?.delete ?? []) await q.query("delete from payments where id = $1", [id])

  for (const id of c.sessions?.delete ?? []) {
    const r = await q.query("delete from sessions where id = $1", [id])
    if (!affected(r)) throw forbid("só treinos em andamento podem ser descartados")
  }
  for (const id of c.workouts?.delete ?? []) await q.query("delete from workouts where id = $1", [id])
  for (const id of c.media?.delete ?? []) await q.query("delete from exercise_media where exercise_id = $1", [id])
  for (const id of c.exercises?.delete ?? []) {
    const used = await q.query("select 1 from workouts where items @> $1::jsonb limit 1", [JSON.stringify([{ exerciseId: id }])])
    if (used.rows.length) throw invalid("exercício em uso em uma ficha")
    await q.query("delete from exercise_media where exercise_id = $1", [id])
    await q.query("delete from exercises where id = $1", [id])
  }
  for (const id of c.contactRequests?.delete ?? []) await q.query("delete from contact_requests where id = $1", [id])
  return events
}

/** Converte erros do Postgres (RLS, restrições) em respostas compreensíveis. */
export function toHttp(e: unknown, message: string) {
  if (e instanceof HttpError) return e
  const code = (e as { code?: string })?.code
  if (code === "42501") return new HttpError(403, `Sem permissão: ${message}.`)
  if (code === "23505") {
    const constraint = (e as { constraint?: string })?.constraint ?? ""
    return new HttpError(409, constraint === "sessions_one_live" ? "Já existe um treino em andamento." : `Registro repetido: ${message}.`)
  }
  if (code === "23503" || code === "23514" || code === "22P02" || code === "22007" || code === "22008") return new HttpError(400, `Dados inválidos: ${message}.`)
  return e
}

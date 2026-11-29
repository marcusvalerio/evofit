import { getDb, type Db, type Queryable, type Tenant } from "./db"
import { pushTo } from "./push"
import { HttpError } from "./workspace"
import { CUP_ML, DEFAULT_TZ, localClock, reminderText, shouldRemind, validDay, validKg, validSettings, type HealthState, type WaterSettings } from "@/lib/health"

const iso = (v: unknown) => new Date(v as string).toISOString()
const dayStr = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10))

/** Água do dia, ajustes, pesagens do aluno e peso alvo (RLS decide o que cada papel vê). */
export async function loadHealth(q: Queryable, trainerId: string, studentId: string, day: string): Promise<HealthState> {
  if (!validDay(day)) throw new HttpError(400, "Dia inválido.")
  const logs = await q.query<Record<string, unknown>>("select id, day, ml, created_at from water_logs where trainer_id = $1 and student_id = $2 and day = $3 order by created_at", [trainerId, studentId, day])
  const set = await q.query<Record<string, unknown>>("select goal_ml, remind, from_min, to_min, every_h from water_settings where trainer_id = $1 and student_id = $2", [trainerId, studentId])
  const w = await q.query<Record<string, unknown>>("select id, kg, measured_at from weight_logs where trainer_id = $1 and student_id = $2 order by measured_at desc limit 200", [trainerId, studentId])
  const st = await q.query<Record<string, unknown>>("select target_weight_kg from students where trainer_id = $1 and id = $2", [trainerId, studentId])
  if (!st.rows.length) throw new HttpError(404, "Aluno não encontrado.")
  const s = set.rows[0]
  return {
    logs: logs.rows.map((r) => ({ id: String(r.id), day: dayStr(r.day), ml: Number(r.ml), createdAt: iso(r.created_at) })),
    settings: s ? { goalMl: Number(s.goal_ml), remind: !!s.remind, fromMin: Number(s.from_min), toMin: Number(s.to_min), everyH: Number(s.every_h) } : null,
    weights: w.rows.map((r) => ({ id: String(r.id), kg: Number(r.kg), measuredAt: iso(r.measured_at) })).reverse(),
    target: st.rows[0].target_weight_kg === null ? null : Number(st.rows[0].target_weight_kg),
  }
}

type Student = Extract<Tenant, { role: "student" }>

export async function addCup(q: Queryable, t: Student, day: string, ml = CUP_ML) {
  if (!validDay(day)) throw new HttpError(400, "Dia inválido.")
  await q.query("insert into water_logs (trainer_id, student_id, day, ml) values ($1, $2, $3, $4)", [t.trainerId, t.studentId, day, ml])
}

/** Desfaz o último copo do dia. */
export async function undoCup(q: Queryable, t: Student, day: string) {
  if (!validDay(day)) throw new HttpError(400, "Dia inválido.")
  await q.query(
    "delete from water_logs where id = (select id from water_logs where trainer_id = $1 and student_id = $2 and day = $3 order by created_at desc limit 1)",
    [t.trainerId, t.studentId, day],
  )
}

export async function saveWaterSettings(q: Queryable, t: Student, s: unknown, tz: unknown) {
  if (!validSettings(s)) throw new HttpError(400, "Ajustes de água inválidos.")
  const zone = typeof tz === "string" && tz.length <= 64 && isZone(tz) ? tz : DEFAULT_TZ
  await q.query(
    `insert into water_settings (trainer_id, student_id, goal_ml, remind, from_min, to_min, every_h, tz) values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (trainer_id, student_id) do update set goal_ml = excluded.goal_ml, remind = excluded.remind, from_min = excluded.from_min, to_min = excluded.to_min, every_h = excluded.every_h, tz = excluded.tz`,
    [t.trainerId, t.studentId, s.goalMl, s.remind, s.fromMin, s.toMin, s.everyH, zone],
  )
}

export async function addWeight(q: Queryable, t: Student, kg: unknown) {
  if (!validKg(kg)) throw new HttpError(400, "Informe um peso entre 20 e 400 kg.")
  await q.query("insert into weight_logs (trainer_id, student_id, kg) values ($1, $2, $3)", [t.trainerId, t.studentId, Math.round(kg * 10) / 10])
}

/** Só o personal define o peso alvo (a RLS de students já impede o aluno). */
export async function setTargetWeight(q: Queryable, trainerId: string, studentId: string, kg: unknown) {
  if (kg !== null && !validKg(kg)) throw new HttpError(400, "Informe um peso alvo entre 20 e 400 kg.")
  const r = await q.query("update students set target_weight_kg = $3 where trainer_id = $1 and id = $2", [trainerId, studentId, kg === null ? null : Math.round(kg * 10) / 10])
  if (!(r.rowCount ?? 0)) throw new HttpError(404, "Aluno não encontrado.")
}

function isZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** Cron de hora em hora: "Hora da água" para quem está na janela, no intervalo e abaixo da meta. */
export async function waterReminders(db: Db = getDb(), now = new Date()) {
  const rows = (
    await db.tx((q) =>
      q.query<Record<string, unknown>>(
        `select s.trainer_id, s.student_id, s.goal_ml, s.remind, s.from_min, s.to_min, s.every_h, s.tz, s.last_push_at, u.id as user_id
         from water_settings s join users u on u.trainer_id = s.trainer_id and u.student_id = s.student_id
         join students st on st.trainer_id = s.trainer_id and st.id = s.student_id and st.status = 'ativo'
         where s.remind`,
      ),
    )
  ).rows
  let sent = 0
  for (const r of rows) {
    const s: WaterSettings = { goalMl: Number(r.goal_ml), remind: !!r.remind, fromMin: Number(r.from_min), toMin: Number(r.to_min), everyH: Number(r.every_h) }
    const clock = localClock(now, isZone(String(r.tz)) ? String(r.tz) : DEFAULT_TZ)
    const drank = Number(
      (await db.tx((q) => q.query<{ ml: string | null }>("select sum(ml) as ml from water_logs where trainer_id = $1 and student_id = $2 and day = $3", [r.trainer_id, r.student_id, clock.day]))).rows[0]?.ml ?? 0,
    )
    const last = r.last_push_at ? new Date(r.last_push_at as string) : null
    if (!shouldRemind(s, { minutes: clock.minutes, drankMl: drank, lastPushAt: last, now })) continue
    const n = await pushTo([String(r.user_id)], { title: "Hora da água", body: reminderText(s, drank), url: "/aluno", tag: "agua" }, db)
    await db.tx((q) => q.query("update water_settings set last_push_at = $3 where trainer_id = $1 and student_id = $2", [r.trainer_id, r.student_id, now.toISOString()]))
    if (n) sent++
  }
  return { candidates: rows.length, sent }
}


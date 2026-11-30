import type { Queryable, Tenant } from "./db"
import { HttpError } from "./workspace"
import { validKg, type HealthState } from "@/lib/health"

const iso = (v: unknown) => new Date(v as string).toISOString()

/** Pesagens do aluno e peso alvo (RLS decide o que cada papel vê). */
export async function loadHealth(q: Queryable, trainerId: string, studentId: string): Promise<HealthState> {
  const w = await q.query<Record<string, unknown>>("select id, kg, measured_at from weight_logs where trainer_id = $1 and student_id = $2 order by measured_at desc limit 200", [trainerId, studentId])
  const st = await q.query<Record<string, unknown>>("select target_weight_kg from students where trainer_id = $1 and id = $2", [trainerId, studentId])
  if (!st.rows.length) throw new HttpError(404, "Aluno não encontrado.")
  return {
    weights: w.rows.map((r) => ({ id: String(r.id), kg: Number(r.kg), measuredAt: iso(r.measured_at) })).reverse(),
    target: st.rows[0].target_weight_kg === null ? null : Number(st.rows[0].target_weight_kg),
  }
}

type Student = Extract<Tenant, { role: "student" }>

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

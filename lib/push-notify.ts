import type { DemoData, Session } from "./types"
import { personalRecords } from "./metrics"
import { medalsEarnedBy } from "./medals"
import { isOpen, type ChatHours } from "./chat-hours"

export interface PushPayload {
  title: string
  body: string
  url: string
  tag?: string
}

/** A sessão acabou de ser concluída neste salvamento (antes não existia ou não estava concluída). */
export const isCompletionTransition = (prevStatus: string | null | undefined, next: Session) => next.status === "concluida" && prevStatus !== "concluida"

/** Alunos que entraram na ficha agora (não estavam atribuídos antes). */
export const newAssignees = (prev: string[], next: string[]) => next.filter((id) => !prev.includes(id))

/** Fora do horário de atendimento, o personal não é incomodado. */
export const shouldNotifyTrainer = (hours: ChatHours, now = new Date()) => isOpen(hours, now)

const kg = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`

/** Aviso para o personal: "Diego concluiu Treino A" / "52 min · 18 séries · recorde no Agachamento (80 kg) · ganhou a medalha Bronze". */
export function completionPayload(d: DemoData, session: Session, studentName: string, now = new Date()): PushPayload {
  const parts: string[] = []
  if (session.finishedAt) {
    const min = Math.max(1, Math.round((Date.parse(session.finishedAt) - Date.parse(session.startedAt)) / 60000))
    parts.push(`${min} min`)
  }
  const sets = session.sets.filter((x) => x.done).length
  parts.push(`${sets} ${sets === 1 ? "série" : "séries"}`)
  const rec = [...personalRecords(d, session)].sort((a, b) => b.load - a.load)[0]
  if (rec) parts.push(`recorde no ${rec.exerciseName} (${kg(rec.load)})`)
  const medal = medalsEarnedBy(d, session, now).at(-1)
  if (medal) parts.push(`ganhou a medalha ${medal.title}`)
  return {
    title: `${studentName.trim().split(/\s+/)[0] || "Aluno"} concluiu ${session.workoutName}`,
    body: parts.join(" · "),
    url: `/studio/alunos/${encodeURIComponent(session.studentId)}`,
    tag: `sessao-${session.id}`,
  }
}

/** Aviso para o aluno quando recebe uma ficha nova. */
export const assignmentPayload = (workoutId: string, workoutName: string): PushPayload => ({
  title: `Ficha nova: ${workoutName}`,
  body: "Seu personal montou um treino para você.",
  url: "/aluno",
  tag: `ficha-${workoutId}`,
})

"use client"
import { useParams } from "next/navigation"
import { useData } from "@/lib/store"
import { MonthRecapView } from "@/components/month-recap"
import { NotFoundState } from "@/components/ui"
import { isMonthKey } from "@/lib/month-recap"

export default function StudioAlunoMes() {
  const { id, mes } = useParams<{ id: string; mes: string }>()
  const d = useData()
  const student = d.students.find((s) => s.id === id)
  if (!student || !isMonthKey(mes)) {
    return (
      <NotFoundState title="Resumo não encontrado" href={`/studio/alunos/${id}`} cta="Voltar para o aluno">
        Este aluno ou mês não existe.
      </NotFoundState>
    )
  }
  return (
    <div className="mx-auto max-w-xl">
      <MonthRecapView d={d} studentId={student.id} month={mes} backHref={`/studio/alunos/${student.id}`} backLabel={student.name} share={false} />
    </div>
  )
}

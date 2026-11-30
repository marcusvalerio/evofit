"use client"
import { useEffect } from "react"
import { useParams } from "next/navigation"
import { useActiveStudent } from "@/lib/use-student"
import { MonthRecapView } from "@/components/month-recap"
import { NotFoundState } from "@/components/ui"
import { isMonthKey, RECAP_SEEN_KEY } from "@/lib/month-recap"

export default function AlunoMes() {
  const { mes } = useParams<{ mes: string }>()
  const { d, student } = useActiveStudent()
  useEffect(() => {
    try {
      if (isMonthKey(mes)) localStorage.setItem(RECAP_SEEN_KEY, mes)
    } catch {}
  }, [mes])
  if (!student || !isMonthKey(mes)) {
    return (
      <NotFoundState title="Resumo não encontrado" href="/aluno/perfil" cta="Voltar para o perfil">
        Escolha um mês na lista do seu perfil.
      </NotFoundState>
    )
  }
  return <MonthRecapView d={d} studentId={student.id} month={mes} backHref="/aluno/perfil" backLabel="Perfil" />
}

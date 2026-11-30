import type { Metadata } from "next"
import { Splash } from "@/components/splash"
import { StudentShell } from "@/components/student-shell"

export const metadata: Metadata = { title: { default: "App do aluno", template: "%s · EVOFIT Aluno" } }

export default function AlunoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Splash />
      <StudentShell>{children}</StudentShell>
    </>
  )
}

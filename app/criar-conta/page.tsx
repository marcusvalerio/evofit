"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { UserPlus } from "@/components/icons"
import { postJson, hardNavigate } from "@/lib/account-client"
import { Field } from "@/components/ui"
import { AuthCard, FormError, PasswordField } from "@/components/auth-form"

export default function CriarContaPage() {
  const [v, setV] = useState({ name: "", email: "", password: "" })
  // padrão: conta de quem treina; /criar-conta?perfil=personal abre a conta de personal
  const [personal, setPersonal] = useState(false)
  // vindo da landing ou do convite: /criar-conta?email=...&perfil=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lido só no navegador, depois da hidratação
    setPersonal(params.get("perfil") === "personal")
    const email = params.get("email")
    if (email) setV((cur) => (cur.email ? cur : { ...cur, email: email.slice(0, 254) }))
  }, [])
  const [accept, setAccept] = useState(false)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const f: Record<string, string> = {}
    if (v.name.trim().length < 2) f.name = "Informe seu nome."
    if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) f.email = "Informe um e-mail válido."
    const pw = v.password
    if (pw.length < 10 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw))
      f.password = "Use 10 caracteres ou mais, com letra maiúscula, minúscula, número e símbolo."
    if (!accept) f.accept = "Confirme para continuar."
    setFields(f)
    if (Object.keys(f).length) return
    setBusy(true)
    setError(null)
    const r = await postJson<{ role?: string }>("/api/auth/signup", { ...v, acceptTerms: accept, perfil: personal ? "personal" : "aluno" }).catch(() => null)
    if (r?.ok) return hardNavigate(r.data.role === "student" ? "/aluno" : "/studio")
    setBusy(false)
    setFields(r?.data.fields ?? {})
    setError(r?.data.fields ? null : (r?.data.error ?? "Sem conexão. Tente de novo."))
  }

  return (
    <AuthCard
      eyebrow={personal ? "Para personal trainers" : "Grátis na beta"}
      title={personal ? "Criar conta de personal" : "Criar conta"}
      footer={
        <p>
          {personal ? (
            <a href="/criar-conta" className="font-semibold text-accent hover:underline" onClick={(e) => (e.preventDefault(), setPersonal(false), history.replaceState(null, "", "/criar-conta"))}>
              Criar conta para treinar
            </a>
          ) : (
            <a href="/criar-conta?perfil=personal" className="font-semibold text-accent hover:underline" onClick={(e) => (e.preventDefault(), setPersonal(true), history.replaceState(null, "", "/criar-conta?perfil=personal"))}>
              Criar conta de personal
            </a>
          )}
          {" · "}Já tem conta?{" "}
          <Link href="/entrar" className="font-semibold text-accent hover:underline">
            Entrar
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label={personal ? "Seu nome profissional" : "Seu nome"} error={fields.name}>
          {(p) => <input {...p} className="input" autoComplete="name" value={v.name} maxLength={80} onChange={(e) => setV({ ...v, name: e.target.value })} autoFocus />}
        </Field>
        <Field label="E-mail" error={fields.email}>
          {(p) => <input {...p} className="input" type="email" autoComplete="email" inputMode="email" value={v.email} maxLength={254} onChange={(e) => setV({ ...v, email: e.target.value })} />}
        </Field>
        <PasswordField value={v.password} onChange={(password) => setV({ ...v, password })} error={fields.password} autoComplete="new-password" hint="10+ caracteres, com maiúscula, minúscula, número e símbolo." />
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" checked={accept} onChange={(e) => setAccept(e.target.checked)} aria-invalid={fields.accept ? true : undefined} />
          <span>
            Li e aceito os{" "}
            <Link href="/termos" target="_blank" className="font-semibold text-accent underline">
              Termos de Uso
            </Link>{" "}
            e a{" "}
            <Link href="/privacidade" target="_blank" className="font-semibold text-accent underline">
              Política de Privacidade
            </Link>
            .{personal && " Sou responsável pelos dados dos meus alunos e só os incluirei com o consentimento deles."}
          </span>
        </label>
        {fields.accept && <p className="field-error -mt-2">{fields.accept}</p>}
        <FormError message={error} />
        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
          {busy ? <span className="spinner" aria-hidden /> : <UserPlus size={18} aria-hidden />} Criar conta
        </button>
        <p className="text-xs text-muted">
          {personal ? "Sua conta começa vazia: cadastre seus alunos e monte a primeira ficha em minutos." : "Monte suas fichas com a biblioteca de exercícios e registre seus treinos. Se tiver personal, ele pode se vincular depois."}
        </p>
      </form>
    </AuthCard>
  )
}

"use client"
import { useCallback, useEffect, useState } from "react"
import { Check, KeyRound, Link2, ShieldCheck, Unlink, X } from "@/components/icons"
import { retryLoad, useDemoState } from "@/lib/store"
import { postJson } from "@/lib/account-client"
import { Avatar, ConfirmDialog, Field, Modal, cx } from "./ui"
import { useToast } from "./providers"

/** O que o personal passa a ver ao aceitar (mesma lista registrada no consentimento). */
export const LINK_SEES = ["Seus treinos, séries e recordes", "Peso e água", "Suas avaliações físicas", "As fichas que você montou"]

interface Pending {
  id: string
  trainerName: string
  photo: string | null
  via: "email" | "code"
  expiresAt: string
}
interface Status {
  solo: boolean
  pending: Pending[]
  trainer: { name: string; photo: string | null } | null
}

function useLinkStatus() {
  const { mode, account } = useDemoState()
  const on = mode === "account" && account?.role === "student"
  const [st, setSt] = useState<Status | null>(null)
  const load = useCallback(async () => {
    const r = await fetch("/api/link", { credentials: "same-origin" }).catch(() => null)
    if (r?.ok) setSt((await r.json()) as Status)
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- busca do servidor ao montar
    if (on) void load()
  }, [on, load])
  return { st, reload: load, on }
}

/** Card na tela inicial: "<Nome> quer ser seu personal". */
export function LinkRequests() {
  const { st, reload } = useLinkStatus()
  const toast = useToast()
  const [confirm, setConfirm] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)
  if (!st?.pending.length) return null
  const decide = async (p: Pending, accept: boolean) => {
    setBusy(true)
    const r = await postJson(`/api/link/${p.id}`, { accept }).catch(() => null)
    setBusy(false)
    if (!r?.ok) return toast(r?.data.error ?? "Sem conexão. Tente de novo.", "error")
    if (accept) {
      toast(`Pronto: ${p.trainerName} agora é seu personal.`)
      retryLoad()
    } else {
      toast("Pedido recusado. Nada mudou na sua conta.", "info")
      void reload()
    }
  }
  return (
    <>
      {st.pending.map((p) => (
        <section key={p.id} className="card mb-5 p-4" aria-labelledby={`link-${p.id}`}>
          <div className="flex items-center gap-3">
            <Avatar name={p.trainerName} src={p.photo} size="lg" />
            <div className="min-w-0">
              <h2 id={`link-${p.id}`} className="text-lg font-bold leading-tight">
                {p.trainerName} quer ser seu personal
              </h2>
              <p className="text-sm text-muted">{p.via === "code" ? "Pelo código que você gerou" : "Pedido feito pelo seu e-mail"} · vale até {new Date(p.expiresAt).toLocaleDateString("pt-BR")}</p>
            </div>
          </div>
          <p className="mt-4 text-sm font-semibold">Se aceitar, o personal passa a ver:</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {LINK_SEES.map((x) => (
              <li key={x} className="flex items-center gap-2">
                <Check size={16} aria-hidden className="text-accent" /> {x}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Seu histórico vai junto. Você pode desvincular quando quiser no Perfil e leva tudo de volta.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => decide(p, false)}>
              <X size={18} aria-hidden /> Recusar
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setConfirm(p)}>
              <Check size={18} aria-hidden /> Aceitar
            </button>
          </div>
        </section>
      ))}
      <ConfirmDialog
        open={!!confirm}
        title={confirm ? `Vincular a ${confirm.trainerName}?` : ""}
        message="Seu histórico e suas fichas passam para a conta do personal. Só um personal por vez."
        confirmLabel="Vincular"
        onConfirm={() => confirm && decide(confirm, true)}
        onClose={() => setConfirm(null)}
      />
    </>
  )
}

/** Perfil: gerar código (conta própria) ou ver/desvincular o personal atual. */
export function LinkPanel() {
  const { st, on } = useLinkStatus()
  const toast = useToast()
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!on || !st) return null
  const gen = async () => {
    setBusy(true)
    const r = await postJson<{ code: string; expiresAt: string }>("/api/link", { action: "code" }).catch(() => null)
    setBusy(false)
    if (r?.ok) setCode(r.data)
    else toast(r?.data.error ?? "Sem conexão. Tente de novo.", "error")
  }
  const unlink = async () => {
    setBusy(true)
    const r = await postJson("/api/link", { action: "unlink" }).catch(() => null)
    setBusy(false)
    if (!r?.ok) return toast(r?.data.error ?? "Sem conexão. Tente de novo.", "error")
    toast("Desvinculado. Seu histórico e as fichas ficaram com você.")
    retryLoad()
  }
  return (
    <section className="card mt-8 p-4" aria-labelledby="link-panel">
      <h2 id="link-panel" className="t-eyebrow">
        Personal
      </h2>
      {st.solo ? (
        <>
          <p className="mt-2 text-sm">Vai treinar com um personal? Gere um código e passe para ele digitar no Studio. Você ainda confirma aqui no app.</p>
          {code ? (
            <div className="mt-3 rounded-2xl bg-surface-2 p-4 text-center">
              <p className="t-metric text-4xl tracking-[0.15em]" aria-label={`Código ${code.code.split("").join(" ")}`}>
                {code.code}
              </p>
              <p className="mt-1 text-xs text-muted">Vale por 15 minutos (até {new Date(code.expiresAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}).</p>
            </div>
          ) : null}
          <button type="button" className="btn btn-outline mt-3 w-full" onClick={gen} disabled={busy}>
            <KeyRound size={18} aria-hidden /> {code ? "Gerar outro código" : "Gerar código para o personal"}
          </button>
        </>
      ) : (
        <>
          {st.trainer && (
            <div className="mt-3 flex items-center gap-3">
              <Avatar name={st.trainer.name} src={st.trainer.photo} />
              <p className="min-w-0 flex-1 truncate font-semibold">{st.trainer.name}</p>
            </div>
          )}
          <button type="button" className="btn btn-outline mt-4 w-full" onClick={() => setAsking(true)} disabled={busy}>
            <Unlink size={18} aria-hidden /> Desvincular
          </button>
          <ConfirmDialog
            open={asking}
            danger
            title="Desvincular do personal?"
            message="Sua conta volta a ser só sua, com todo o histórico e uma cópia das fichas e avaliações. Você perde o acesso ao chat com o personal."
            confirmLabel="Desvincular"
            onConfirm={unlink}
            onClose={() => setAsking(false)}
          />
        </>
      )}
    </section>
  )
}

/** Studio → Alunos: convidar quem já usa o app (e-mail) ou digitar o código do aluno. */
export function LinkStudentModal({ open, onClose, onBack }: { open: boolean; onClose: () => void; onBack?: () => void }) {
  const toast = useToast()
  const demo = useDemoState().mode !== "account"
  const [tab, setTab] = useState<"email" | "code">("email")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const close = () => {
    setEmail("")
    setCode("")
    setError(null)
    setDone(null)
    onClose()
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (tab === "email" && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Informe um e-mail válido.")
    if (tab === "code" && !/^\d{6}$/.test(code)) return setError("O código tem 6 números.")
    if (demo) return setDone("Na demonstração nada é enviado. Com sua conta, o pedido chega ao aluno.")
    setBusy(true)
    const r = tab === "email" ? await postJson("/api/link/request", { email: email.trim() }).catch(() => null) : await postJson("/api/link/redeem", { code }).catch(() => null)
    setBusy(false)
    if (!r?.ok) return setError(r?.data.fields?.email ?? r?.data.error ?? "Sem conexão. Tente de novo.")
    setDone(tab === "email" ? "Enviamos o convite ou o pedido para esse e-mail." : "Pedido enviado. Peça para o aluno confirmar no app.")
    toast("Pedido enviado.")
  }
  return (
    <Modal
      open={open}
      onClose={close}
      title="Novo aluno: vincular quem já usa o EVOFIT"
      description="O aluno vê o pedido no app e decide. Ao aceitar, o histórico dele vem junto."
      footer={
        done ? (
          <button type="button" className="btn btn-primary" onClick={close}>
            Fechar
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-outline" onClick={onBack ?? close}>
              {onBack ? "Voltar" : "Cancelar"}
            </button>
            <button type="submit" form="link-form" className="btn btn-primary" disabled={busy}>
              {busy ? <span className="spinner" aria-hidden /> : <Link2 size={18} aria-hidden />} Enviar pedido
            </button>
          </>
        )
      }
    >
      {done ? (
        <p role="status" className="flex items-start gap-2 rounded-2xl bg-surface-2 p-4 text-sm">
          <ShieldCheck size={18} aria-hidden className="mt-0.5 shrink-0 text-accent" /> {done}
        </p>
      ) : (
        <form id="link-form" onSubmit={submit} noValidate className="space-y-4">
          <div role="group" aria-label="Como vincular" className="flex gap-2">
            {(["email", "code"] as const).map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={tab === t} onClick={() => (setTab(t), setError(null))}>
                {t === "email" ? "Por e-mail" : "Por código"}
              </button>
            ))}
          </div>
          {tab === "email" ? (
            <Field label="E-mail do aluno" error={error ?? undefined} hint="Se a pessoa ainda não tem conta, ela recebe um convite.">
              {(p) => <input {...p} className="input" type="email" inputMode="email" autoComplete="off" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} />}
            </Field>
          ) : (
            <Field label="Código de 6 números" error={error ?? undefined} hint="O aluno gera em Perfil → Personal. Vale 15 minutos.">
              {(p) => (
                <input
                  {...p}
                  className={cx("input t-metric text-center text-2xl tracking-[0.3em]")}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
              )}
            </Field>
          )}
        </form>
      )}
    </Modal>
  )
}

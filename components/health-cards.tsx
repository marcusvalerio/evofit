"use client"
import { useEffect, useRef, useState } from "react"
import { Plus } from "@/components/icons"
import { usePush } from "@/lib/chat-client"
import { useHealth } from "@/lib/health-client"
import { CUP_ML, DEFAULT_WATER, fmtMin, fmtNum, reminderSentence, validKg, weightProgress, weightSeries, type WaterSettings } from "@/lib/health"
import type { Assessment } from "@/lib/types"
import { Field, Modal, cx } from "./ui"
import { useToast } from "./providers"

type Health = ReturnType<typeof useHealth>

const R = 27
const C = 2 * Math.PI * R

/** Cartão de Água: anel de progresso, + um copo e desfazer. Dourado ao bater a meta. */
export function WaterCard({ h }: { h: Health }) {
  const goal = (h.settings ?? DEFAULT_WATER).goalMl
  const p = Math.min(h.drank / goal, 1)
  const done = h.drank >= goal
  const cups = h.logs.length
  return (
    <article className="card evo-hc" aria-labelledby="hc-agua">
      <div className="evo-hc-head">
        <h3 id="hc-agua">Água</h3>
        <button type="button" className="evo-hc-plus" onClick={() => void h.run({ action: "cup" })} aria-label={`Registrar 1 copo de ${CUP_ML} ml`}>
          <Plus size={20} strokeWidth={2.25} aria-hidden />
        </button>
      </div>
      <div className="evo-water">
        <div className="min-w-0">
          <p className="evo-hc-big tabular">
            {fmtNum(h.drank / 1000, 2)}
            <small> L</small>
          </p>
          <p className="evo-hc-sub">{done ? "Meta batida" : `de ${fmtNum(goal / 1000)} L · ${cups} ${cups === 1 ? "copo" : "copos"}`}</p>
        </div>
        <svg className={cx("evo-ring", done && "is-done")} viewBox="0 0 64 64" role="img" aria-label={`${Math.round(p * 100)}% da meta de água`}>
          <circle className="bg" cx="32" cy="32" r={R} fill="none" strokeWidth="6" />
          <circle className="fg" cx="32" cy="32" r={R} fill="none" strokeWidth="6" strokeLinecap="round" transform="rotate(-90 32 32)" strokeDasharray={C} strokeDashoffset={C * (1 - p)} />
          <text x="32" y="37" textAnchor="middle">
            {Math.round(p * 100)}%
          </text>
        </svg>
      </div>
      <button type="button" className="evo-hc-link" style={{ visibility: cups ? "visible" : "hidden" }} onClick={() => void h.run({ action: "undo" })}>
        Desfazer
      </button>
    </article>
  )
}

const STEP = 0.5
const PX = 10
const PAD = 16
const monthOf = (iso: string) => new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)).replace(".", "")

/** Cartão de Peso: régua com balão no peso atual, alvo do personal e quanto falta. */
export function WeightCard({ h, assessments }: { h: Health; assessments: Assessment[] }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [kg, setKg] = useState("")
  const [err, setErr] = useState<string | undefined>()
  const ruler = useRef<HTMLDivElement>(null)
  const points = weightSeries(assessments, h.weights)
  const prog = weightProgress(points, h.target)

  const values = prog ? [...points.map((x) => x.kg), ...(h.target !== null ? [h.target] : [])] : []
  const desc = !prog || h.target === null || h.target <= prog.first.kg
  const lo = Math.floor(Math.min(...values, Infinity) - 2)
  const hi = Math.ceil(Math.max(...values, -Infinity) + 1)
  const n = prog ? Math.round((hi - lo) / STEP) : 0
  const x = (k: number) => Math.round((desc ? hi - k : k - lo) / STEP) * PX + PAD
  const cur = prog?.last.kg ?? 0

  useEffect(() => {
    const r = ruler.current
    if (r && prog) r.scrollLeft = x(cur) - r.clientWidth / 2
    // eslint-disable-next-line react-hooks/exhaustive-deps -- centraliza quando o peso muda
  }, [cur, !!prog])

  const save = async () => {
    const v = Number(kg.replace(",", "."))
    if (!validKg(v)) return setErr("Informe um peso entre 20 e 400 kg.")
    const ok = await h.run({ action: "weight", kg: v })
    if (!ok) return setErr("Não deu para salvar. Tente de novo.")
    setOpen(false)
    setKg("")
    toast("Peso registrado.", "success")
  }

  const regBtn = (
    <button type="button" className="btn btn-outline btn-sm" onClick={() => (setErr(undefined), setOpen(true))}>
      Registrar
    </button>
  )

  return (
    <article className="card evo-hc mt-3" aria-labelledby="hc-peso">
      <div className="evo-hc-head">
        <h3 id="hc-peso">Peso</h3>
        {regBtn}
      </div>
      {!prog ? (
        <>
          <p className="evo-hc-big mt-2 text-muted">—</p>
          <p className="evo-hc-sub mt-1">Seu peso aparece aqui depois da primeira avaliação com seu personal, ou quando você registrar.</p>
          {h.target !== null && <p className="evo-hc-foot">Peso alvo: {fmtNum(h.target)} kg</p>}
        </>
      ) : (
        <>
          <div className="evo-weight-head">
            <div>
              <p className="evo-hc-big tabular">
                {fmtNum(h.target ?? cur)}
                <small> kg</small>
              </p>
              <p className="evo-hc-sub">{h.target !== null ? "Peso alvo" : "Peso atual"}</p>
            </div>
            {points.length > 1 && (
              <div>
                <p className="evo-hc-big tabular">
                  {prog.change > 0 ? "+" : prog.change < 0 ? "−" : ""}
                  {fmtNum(Math.abs(prog.change))}
                  <small> kg</small>
                </p>
                <p className="evo-hc-sub">desde {monthOf(prog.first.at)}</p>
              </div>
            )}
          </div>
          <div className="evo-ruler-wrap">
            <div className="evo-ruler" ref={ruler} tabIndex={0} aria-label={`Régua de peso: atual ${fmtNum(cur)} kg${h.target !== null ? `, alvo ${fmtNum(h.target)} kg` : ""}`}>
              <div className="evo-ruler-track" style={{ width: n * PX + PAD * 2 }}>
                {Array.from({ length: n + 1 }, (_, i) => {
                  const k = desc ? hi - i * STEP : lo + i * STEP
                  const whole = Math.abs(k % 2) < 0.01
                  const past = desc ? k >= cur : k <= cur
                  return (
                    <span key={i}>
                      <i className={cx("evo-tick", past && "is-past")} style={{ left: i * PX + PAD, height: whole ? 24 : 12 }} />
                      {whole && (
                        <span className="evo-tick-label" style={{ left: i * PX + PAD + 1 }}>
                          {k}
                        </span>
                      )}
                    </span>
                  )
                })}
                {h.target !== null && <i className="evo-tick is-goal" style={{ left: x(h.target) }} />}
                <span className="evo-ruler-dot" style={{ left: x(cur) }} />
                <span className="evo-ruler-bubble tabular" style={{ left: x(cur) + 1 }}>
                  {fmtNum(cur)} kg
                </span>
              </div>
            </div>
          </div>
          <div className="evo-hc-foot">
            <span className="min-w-0">
              {prog.last.mine ? "Registrado por você" : "Avaliação do personal"} · {monthOf(prog.last.at)}
            </span>
            {prog.left !== null && <span className={cx("evo-pill", prog.reached && "is-gold")}>{prog.reached ? "Alvo atingido" : `Faltam ${fmtNum(prog.left)} kg`}</span>}
          </div>
        </>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        compact
        title="Registrar peso"
        description="Fica marcado como registrado por você. As avaliações do personal continuam valendo."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void save()}>
              Salvar
            </button>
          </>
        }
      >
        <Field label="Peso (kg)" error={err}>
          {(f) => <input {...f} className="input" inputMode="decimal" placeholder="Ex.: 76,5" value={kg} onChange={(e) => setKg(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void save()} />}
        </Field>
      </Modal>
    </article>
  )
}

const HOURS = Array.from({ length: 24 }, (_, i) => i * 60)

/** Formulário do lembrete de água (onboarding e Perfil). */
export function WaterForm({ value, onChange }: { value: WaterSettings; onChange: (s: WaterSettings) => void }) {
  const s = value
  const set = (p: Partial<WaterSettings>) => onChange({ ...s, ...p })
  return (
    <>
      <div className="card evo-wf">
        <div className="evo-wf-row">
          <span>Meta diária</span>
          <Stepper label="meta" value={`${fmtNum(s.goalMl / 1000)} L`} dec={() => set({ goalMl: Math.max(1000, s.goalMl - 500) })} inc={() => set({ goalMl: Math.min(5000, s.goalMl + 500) })} />
        </div>
        <div className="evo-wf-row">
          <span id="wf-rem">Lembrar</span>
          <button type="button" role="switch" aria-checked={s.remind} aria-labelledby="wf-rem" className="evo-switch" onClick={() => set({ remind: !s.remind })} />
        </div>
        <div className={cx(!s.remind && "evo-wf-off")} aria-disabled={!s.remind}>
          <label className="evo-wf-row">
            <span>Das</span>
            <select className="input evo-wf-select" disabled={!s.remind} value={s.fromMin} onChange={(e) => set({ fromMin: Number(e.target.value), toMin: Math.max(s.toMin, Number(e.target.value) + 60) })}>
              {HOURS.filter((m) => m <= 22 * 60).map((m) => (
                <option key={m} value={m}>
                  {fmtMin(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="evo-wf-row">
            <span>Até</span>
            <select className="input evo-wf-select" disabled={!s.remind} value={s.toMin} onChange={(e) => set({ toMin: Number(e.target.value) })}>
              {HOURS.filter((m) => m > s.fromMin).map((m) => (
                <option key={m} value={m}>
                  {fmtMin(m)}
                </option>
              ))}
            </select>
          </label>
          <div className="evo-wf-row">
            <span>A cada</span>
            <Stepper label="intervalo" disabled={!s.remind} value={`${s.everyH} h`} dec={() => set({ everyH: Math.max(1, s.everyH - 1) })} inc={() => set({ everyH: Math.min(4, s.everyH + 1) })} />
          </div>
        </div>
      </div>
      <p className="mt-3 text-sm text-muted" aria-live="polite">
        {reminderSentence(s)}
      </p>
    </>
  )
}

function Stepper({ label, value, dec, inc, disabled }: { label: string; value: string; dec: () => void; inc: () => void; disabled?: boolean }) {
  return (
    <span className="evo-stepper">
      <button type="button" onClick={dec} disabled={disabled} aria-label={`Diminuir ${label}`}>
        −
      </button>
      <output className="tabular">{value}</output>
      <button type="button" onClick={inc} disabled={disabled} aria-label={`Aumentar ${label}`}>
        +
      </button>
    </span>
  )
}

/** Passo de onboarding do aluno: aparece uma vez, até ele ativar ou pular. */
export function WaterOnboarding({ h }: { h: Health }) {
  const [s, setS] = useState<WaterSettings>(DEFAULT_WATER)
  const [busy, setBusy] = useState(false)
  const push = usePush()
  const toast = useToast()
  const go = async (activate: boolean) => {
    setBusy(true)
    const next = activate ? s : { ...s, remind: false }
    if (activate && next.remind && push.available && !push.on) {
      const ok = await push.enable()
      if (!ok) toast("Lembretes salvos, mas o celular não liberou as notificações. Dá para ligar no Perfil.", "info")
    }
    await h.run({ action: "settings", settings: next })
    if (!activate) toast("Tudo bem. Dá para ativar no Perfil.", "info")
    setBusy(false)
  }
  return (
    <section className="fade-in" aria-labelledby="wob">
      <p className="text-xs font-semibold text-muted">Antes de começar</p>
      <h1 id="wob" className="t-h1 mt-2">
        Quer um lembrete para beber água?
      </h1>
      <p className="mt-1 text-muted">A gente avisa no celular. Dá para mudar depois no Perfil.</p>
      <div className="mt-4">
        <WaterForm value={s} onChange={setS} />
      </div>
      <button type="button" className="btn btn-primary btn-lg mt-5 w-full" disabled={busy} onClick={() => void go(true)}>
        {s.remind ? "Ativar lembretes" : "Continuar"}
      </button>
      <button type="button" className="btn btn-ghost mt-2 w-full" disabled={busy} onClick={() => void go(false)}>
        Agora não
      </button>
    </section>
  )
}

/** Perfil do aluno: muda meta e lembrete depois. */
export function WaterSettingsPanel({ studentId }: { studentId: string }) {
  const h = useHealth(studentId)
  const push = usePush()
  const toast = useToast()
  const [draft, setDraft] = useState<WaterSettings | null>(null)
  const s = draft ?? h.settings ?? DEFAULT_WATER
  return (
    <section className="mt-8" aria-labelledby="pf-agua">
      <h2 id="pf-agua" className="t-eyebrow">
        Água
      </h2>
      <div className="mt-3">
        <WaterForm value={s} onChange={setDraft} />
      </div>
      <button
        type="button"
        className="btn btn-primary mt-4"
        disabled={!draft}
        onClick={async () => {
          if (s.remind && push.available && !push.on) await push.enable()
          const ok = await h.run({ action: "settings", settings: s })
          toast(ok ? "Ajustes de água salvos." : "Não deu para salvar.", ok ? "success" : "error")
          if (ok) setDraft(null)
        }}
      >
        Salvar
      </button>
    </section>
  )
}

/** Studio: o personal define o peso alvo do aluno. */
export function TargetWeight({ studentId }: { studentId: string }) {
  const h = useHealth(studentId)
  const toast = useToast()
  const [v, setV] = useState<string | null>(null)
  const [err, setErr] = useState<string | undefined>()
  const value = v ?? (h.target === null ? "" : String(h.target).replace(".", ","))
  const save = async () => {
    const t = value.trim() === "" ? null : Number(value.replace(",", "."))
    if (t !== null && !validKg(t)) return setErr("Informe um peso entre 20 e 400 kg.")
    setErr(undefined)
    const ok = await h.run({ action: "target", kg: t })
    toast(ok ? (t === null ? "Peso alvo removido." : "Peso alvo salvo. O aluno vê no app.") : "Não deu para salvar.", ok ? "success" : "error")
    if (ok) setV(null)
  }
  return (
    <section className="card mt-6 p-5" aria-labelledby="alvo-title">
      <h2 id="alvo-title" className="t-h2">
        Peso alvo
      </h2>
      <p className="mt-1 text-sm text-muted">Aparece no cartão de Peso do aluno, com quanto falta.</p>
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <Field label="Peso alvo (kg)" error={err} className="w-40">
          {(f) => <input {...f} className="input" inputMode="decimal" placeholder="Ex.: 74" value={value} onChange={(e) => setV(e.target.value)} />}
        </Field>
        <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={v === null}>
          Salvar
        </button>
      </div>
    </section>
  )
}

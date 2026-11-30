"use client"
import { useRef, useState } from "react"
import { useHealth } from "@/lib/health-client"
import { usePush } from "@/lib/chat-client"
import { CUP_ML, DEFAULT_WATER, WATER_HOURS, fmtHour, fmtNum, normHours, reminderSentence, validKg, weightBarHeights, weightPointText, weightSeries, type WaterSettings } from "@/lib/health"
import type { Assessment } from "@/lib/types"
import { Droplet, Plus, Scale } from "./icons"
import { Field, Modal, cx } from "./ui"
import { useToast } from "./providers"

type Health = ReturnType<typeof useHealth>

/** Faixa com no mínimo este número de colunas: registros, pontinhos e o alvo no fim. */
const SLOTS = 28

const R = 22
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
        <h3 id="hc-agua" className="evo-wt-title">
          <span className="evo-wt-ico" aria-hidden>
            <Droplet size={16} />
          </span>
          Água
        </h3>
        <button type="button" className="evo-wt-btn evo-wa-add" onClick={() => void h.run({ action: "cup" })} aria-label={`Registrar 1 copo de ${CUP_ML} ml`}>
          <Plus size={16} aria-hidden />
          Copo
        </button>
      </div>
      <div className="evo-water">
        <div className="min-w-0">
          <p className="evo-wt-big tabular">
            {fmtNum(h.drank / 1000, 2)}
            <small> L</small>
          </p>
          <p className="evo-wt-label">
            <span>{done ? "Meta batida" : `de ${fmtNum(goal / 1000)} L · ${cups} ${cups === 1 ? "copo" : "copos"}`}</span>
            <button type="button" className="evo-wa-undo" style={{ visibility: cups ? "visible" : "hidden" }} onClick={() => void h.run({ action: "undo" })}>
              Desfazer
            </button>
          </p>
        </div>
        <svg className={cx("evo-ring", done && "is-done")} viewBox="0 0 52 52" role="img" aria-label={`${Math.round(p * 100)}% da meta de água`}>
          <circle className="bg" cx="26" cy="26" r={R} fill="none" strokeWidth="4" />
          <circle className="fg" cx="26" cy="26" r={R} fill="none" strokeWidth="4" strokeLinecap="round" transform="rotate(-90 26 26)" strokeDasharray={C} strokeDashoffset={C * (1 - p)} />
          <text x="26" y="30" textAnchor="middle">
            {Math.round(p * 100)}%
          </text>
        </svg>
      </div>
    </article>
  )
}

/** Cartão de Peso: peso alvo em destaque e faixa de barrinhas, uma por registro, com marcador arrastável. */
export function WeightCard({ h, assessments }: { h: Health; assessments: Assessment[] }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [kg, setKg] = useState("")
  const [err, setErr] = useState<string | undefined>()
  const [pick, setPick] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const points = weightSeries(assessments, h.weights)
  const n = points.length
  const last = n - 1
  const sel = pick === null || pick > last ? last : pick
  const cur = points[sel]
  const goal = h.target !== null
  const { bars, goal: goalH } = weightBarHeights(points)
  const total = Math.max(n + (goal ? 1 : 0), SLOTS)
  const dots = total - n - (goal ? 1 : 0)
  const pos = (i: number) => `${((i + 0.5) / total) * 100}%`

  const fromX = (clientX: number) => {
    const r = strip.current?.getBoundingClientRect()
    if (!r || !n) return
    const i = Math.floor(((clientX - r.left) / r.width) * total)
    setPick(Math.max(0, Math.min(last, i)))
  }
  const end = () => setDragging(false)

  const save = async () => {
    const v = Number(kg.replace(",", "."))
    if (!validKg(v)) return setErr("Informe um peso entre 20 e 400 kg.")
    const ok = await h.run({ action: "weight", kg: v })
    if (!ok) return setErr("Não deu para salvar. Tente de novo.")
    setOpen(false)
    setKg("")
    setPick(null)
    toast("Peso registrado.", "success")
  }

  return (
    <article className="card evo-hc" aria-labelledby="hc-peso">
      <div className="evo-hc-head">
        <h3 id="hc-peso" className="evo-wt-title">
          <span className="evo-wt-ico" aria-hidden>
            <Scale size={16} />
          </span>
          Peso
        </h3>
        <button type="button" className="evo-wt-btn" onClick={() => (setErr(undefined), setOpen(true))}>
          Atualizar
        </button>
      </div>
      {!cur ? (
        <>
          <p className="evo-hc-big mt-2 text-muted">—</p>
          <p className="evo-hc-sub mt-1">Seu peso aparece aqui depois da primeira avaliação com seu personal, ou quando você registrar.</p>
          {goal && <p className="evo-hc-foot">Peso alvo: {fmtNum(h.target as number)} kg</p>}
        </>
      ) : (
        <>
          <p className="evo-wt-big tabular">{fmtNum(h.target ?? points[last].kg)}</p>
          <p className="evo-wt-label">
            <span>{goal ? "Peso alvo" : "Peso atual"}</span>
            <span className={cx("evo-wt-info tabular", dragging && "is-on")} aria-hidden={!dragging}>
              {weightPointText(points, sel, h.target)}
            </span>
          </p>
          <div
            ref={strip}
            className={cx("evo-wt-strip", dragging && "is-drag")}
            role="slider"
            tabIndex={0}
            aria-label="Registros de peso"
            aria-valuemin={1}
            aria-valuemax={n}
            aria-valuenow={sel + 1}
            aria-valuetext={`${fmtNum(cur.kg)} kg, ${weightPointText(points, sel, h.target)}`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              setDragging(true)
              fromX(e.clientX)
            }}
            onPointerMove={(e) => dragging && fromX(e.clientX)}
            onPointerUp={(e) => {
              if (dragging) fromX(e.clientX)
              end()
            }}
            onPointerCancel={end}
            onBlur={end}
            onKeyDown={(e) => {
              const k = e.key
              const next = k === "ArrowLeft" || k === "ArrowDown" ? sel - 1 : k === "ArrowRight" || k === "ArrowUp" ? sel + 1 : k === "Home" ? 0 : k === "End" ? last : null
              if (next === null) return
              e.preventDefault()
              setDragging(true)
              setPick(Math.max(0, Math.min(last, next)))
            }}
            onKeyUp={() => setDragging(false)}
          >
            {bars.map((bh, i) => (
              <i key={i} className={cx("evo-wt-bar", i > sel && "is-after", i === sel && "is-sel")} style={{ left: pos(i), height: bh }} />
            ))}
            {Array.from({ length: dots }, (_, j) => (
              <i key={`d${j}`} className="evo-wt-dot" style={{ left: pos(n + j) }} />
            ))}
            {goal && goalH !== null && <i className="evo-wt-bar is-goal" style={{ left: pos(total - 1), height: goalH }} />}
            <span className="evo-wt-pin" style={{ left: pos(sel) }} aria-hidden>
              <span className="evo-wt-bubble tabular">{fmtNum(cur.kg)}</span>
            </span>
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

/** Formulário do lembrete de água (onboarding e Perfil): meta e horários fixos. */
export function WaterForm({ value, onChange }: { value: WaterSettings; onChange: (s: WaterSettings) => void }) {
  const s = value
  const set = (p: Partial<WaterSettings>) => onChange({ ...s, ...p })
  const toggle = (hr: number) => set({ hours: normHours(s.hours.includes(hr) ? s.hours.filter((x) => x !== hr) : [...s.hours, hr]) })
  return (
    <>
      <div className="card evo-wf">
        <div className="evo-wf-row">
          <span>Meta diária</span>
          <Stepper label="meta" value={`${fmtNum(s.goalMl / 1000)} L`} dec={() => set({ goalMl: Math.max(1000, s.goalMl - 500) })} inc={() => set({ goalMl: Math.min(5000, s.goalMl + 500) })} />
        </div>
        <div className="evo-wf-row">
          <span id="wf-rem">Lembrar de beber água</span>
          <button type="button" role="switch" aria-checked={s.remind} aria-labelledby="wf-rem" className="evo-switch" onClick={() => set({ remind: !s.remind, hours: !s.remind && !s.hours.length ? DEFAULT_WATER.hours : s.hours })} />
        </div>
        <div className={cx("evo-wf-hours", !s.remind && "evo-wf-off")} role="group" aria-label="Horários do lembrete" aria-disabled={!s.remind}>
          {WATER_HOURS.map((hr) => (
            <button key={hr} type="button" className="chip tabular" aria-pressed={s.hours.includes(hr)} disabled={!s.remind} onClick={() => toggle(hr)}>
              {fmtHour(hr)}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-3 text-sm text-muted" aria-live="polite">
        {s.remind && !s.hours.length ? "Escolha pelo menos um horário." : reminderSentence(s)}
      </p>
    </>
  )
}

function Stepper({ label, value, dec, inc }: { label: string; value: string; dec: () => void; inc: () => void }) {
  return (
    <span className="evo-stepper">
      <button type="button" onClick={dec} aria-label={`Diminuir ${label}`}>
        −
      </button>
      <output className="tabular">{value}</output>
      <button type="button" onClick={inc} aria-label={`Aumentar ${label}`}>
        +
      </button>
    </span>
  )
}

const ready = (s: WaterSettings) => !s.remind || s.hours.length > 0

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
      <p className="mt-1 text-muted">A gente avisa no celular nos horários que você escolher. Dá para mudar depois no Perfil.</p>
      <div className="mt-4">
        <WaterForm value={s} onChange={setS} />
      </div>
      <button type="button" className="btn btn-primary btn-lg mt-5 w-full" disabled={busy || !ready(s)} onClick={() => void go(true)}>
        {s.remind ? "Ativar lembretes" : "Continuar"}
      </button>
      <button type="button" className="btn btn-ghost mt-2 w-full" disabled={busy} onClick={() => void go(false)}>
        Agora não
      </button>
    </section>
  )
}

/** Perfil do aluno: muda meta e horários do lembrete depois. */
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
        disabled={!draft || !ready(s)}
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

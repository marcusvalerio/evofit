"use client"
import { useRef, useState } from "react"
import { useHealth } from "@/lib/health-client"
import { fmtNum, validKg, weightBarHeights, weightPointText, weightSeries } from "@/lib/health"
import type { Assessment } from "@/lib/types"
import { Scale } from "./icons"
import { Field, Modal, cx } from "./ui"
import { useToast } from "./providers"

type Health = ReturnType<typeof useHealth>

/** Faixa com no mínimo este número de colunas: registros, pontinhos e o alvo no fim. */
const SLOTS = 28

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

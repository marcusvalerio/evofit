"use client"
import { useEffect, useRef, useState } from "react"
import { useHealth } from "@/lib/health-client"
import { fmtNum, validKg, weightProgress, weightSeries } from "@/lib/health"
import type { Assessment } from "@/lib/types"
import { Field, Modal, cx } from "./ui"
import { useToast } from "./providers"

type Health = ReturnType<typeof useHealth>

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
    <article className="card evo-hc" aria-labelledby="hc-peso">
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

"use client"
import { useMemo, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft } from "@/components/icons"
import { useActiveStudent } from "@/lib/use-student"
import { sessionsOf } from "@/lib/metrics"
import { getExercise } from "@/lib/catalog"
import { parseVideoUrl } from "@/lib/video"
import { exerciseRecords, exerciseSeries, type ExMetric, type ExPeriod } from "@/lib/student-stats"
import { AnimatedExercise, VideoPlayer } from "@/components/exercise"
import { LineChart } from "@/components/charts"
import { NotFoundState } from "@/components/ui"
import { useToast } from "@/components/providers"

const dayFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "short" })
const shortFmt = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" })
const n = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })

const METRICS: { id: ExMetric; label: string }[] = [
  { id: "peso", label: "Maior peso" },
  { id: "1rm", label: "1RM estimado" },
  { id: "vol", label: "Volume" },
]
const PERIODS: { id: ExPeriod; label: string }[] = [
  { id: "3m", label: "3 meses" },
  { id: "ano", label: "Ano" },
  { id: "tudo", label: "Todo o período" },
]
type Tab = "resumo" | "historico" | "notas"

/** Nota fixa do aluno por exercício: fica no aparelho (funciona offline). */
const noteKey = (studentId: string, exId: string) => `evofit:nota-fixa:${studentId}:${exId}`
const listeners = new Set<() => void>()
function usePinnedNote(key: string) {
  const value = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => {
      try {
        return localStorage.getItem(key) ?? ""
      } catch {
        return ""
      }
    },
    () => "",
  )
  const save = (v: string) => {
    try {
      if (v.trim()) localStorage.setItem(key, v.trim().slice(0, 300))
      else localStorage.removeItem(key)
    } catch {}
    listeners.forEach((l) => l())
  }
  return [value, save] as const
}

export default function ExercicioPage() {
  const { id: raw } = useParams<{ id: string }>()
  const id = decodeURIComponent(raw)
  const router = useRouter()
  const toast = useToast()
  const { d, student } = useActiveStudent()
  const [tab, setTab] = useState<Tab>("resumo")
  const [metric, setMetric] = useState<ExMetric>("peso")
  const [period, setPeriod] = useState<ExPeriod>("3m")
  const sessions = useMemo(() => (student ? sessionsOf(d, student.id) : []), [d, student])
  const [pinned, savePinned] = usePinnedNote(noteKey(student?.id ?? "-", id))
  const [draft, setDraft] = useState<string | null>(null)
  const ex = getExercise(d, id)
  if (!student || !ex) {
    return (
      <NotFoundState title="Exercício não encontrado" href="/aluno" cta="Voltar">
        Não encontramos este exercício.
      </NotFoundState>
    )
  }
  const media = d.exerciseMedia[id]
  const video = media?.videoUrl && parseVideoUrl(media.videoUrl) ? media.videoUrl : null
  const points = exerciseSeries(sessions, id, metric, period)
  const rec = exerciseRecords(sessions, id)
  const last = points.at(-1)
  const unit = "kg"
  const history = [...sessions].filter((s) => s.sets.some((x) => x.exerciseId === id && x.done)).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  const trainerNotes = d.workouts
    .filter((w) => w.studentIds.includes(student.id))
    .flatMap((w) => w.items.filter((i) => i.exerciseId === id && i.notes.trim()).map((i) => ({ w: w.name, note: i.notes })))
  const tabs: { id: Tab; label: string }[] = [
    { id: "resumo", label: "Resumo" },
    { id: "historico", label: "Histórico" },
    { id: "notas", label: "Notas" },
  ]

  return (
    <div className="fade-in">
      <div className="evo-top">
        <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push("/aluno/exercicios"))} className="evo-run-ic" aria-label="Voltar">
          <ArrowLeft size={20} aria-hidden />
        </button>
        <h1>{ex.name}</h1>
      </div>
      <div className="evo-tabs mt-2" role="tablist" aria-label="Seções do exercício">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`painel-${t.id}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "resumo" && (
        <div id="painel-resumo" role="tabpanel" aria-labelledby="tab-resumo" className="mt-4">
          {video ? <VideoPlayer url={video} title={`Vídeo do personal: ${ex.name}`} /> : <AnimatedExercise ex={ex} />}
          <div className="mt-4 flex flex-wrap gap-2" aria-label="Músculos trabalhados">
            {ex.primary.map((m) => (
              <span key={m} className="evo-tag is-accent">
                <span>
                  <i aria-hidden />
                  {m}
                </span>
              </span>
            ))}
            {ex.secondary.map((m) => (
              <span key={m} className="evo-tag">
                <span>{m}</span>
              </span>
            ))}
          </div>

          <section aria-labelledby="graf" className="card mt-4 p-4 !shadow-none">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="graf" className="t-metric text-[20px]">
                {last ? `${n(last.value)} kg` : "—"}{" "}
                {last && <span className="text-[13px] font-normal text-muted">{shortFmt.format(new Date(last.date)).replace(".", "")}</span>}
              </h2>
              <label className="sr-only" htmlFor="periodo">
                Período
              </label>
              <select id="periodo" className="input !h-10 !w-auto !py-0 text-sm" value={period} onChange={(e) => setPeriod(e.target.value as ExPeriod)}>
                {PERIODS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-3">
              {points.length ? (
                <LineChart title={`${METRICS.find((m) => m.id === metric)!.label} por sessão`} unit={unit} points={points} />
              ) : (
                <p className="py-8 text-center text-sm text-muted">Sem registros neste período.</p>
              )}
            </div>
            <div className="evo-seg" role="group" aria-label="Métrica do gráfico">
              {METRICS.map((m) => (
                <button key={m.id} type="button" aria-pressed={metric === m.id} onClick={() => setMetric(m.id)}>
                  {m.label}
                </button>
              ))}
            </div>
          </section>

          <section className="evo-recs" aria-labelledby="recs">
            <h2 id="recs" className="mb-1 flex items-center gap-2 font-[family-name:var(--font-display)] text-[17px] font-medium">
              <span className="evo-hex !h-[22px] !w-5 !bg-[var(--dourado)]" aria-hidden /> Recordes pessoais
            </h2>
            <dl>
              <div>
                <dt>Maior peso</dt>
                <dd className="tabular">{rec.maxLoad ? `${n(rec.maxLoad)} kg` : "—"}</dd>
              </div>
              <div>
                <dt>1RM estimado</dt>
                <dd className="tabular">{rec.best1RM ? `${n(rec.best1RM)} kg` : "—"}</dd>
              </div>
              <div>
                <dt>Melhor série</dt>
                <dd className="tabular">{rec.bestSet ? `${n(rec.bestSet.load)} kg × ${rec.bestSet.reps}` : "—"}</dd>
              </div>
              <div>
                <dt>Melhor volume num treino</dt>
                <dd className="tabular">{rec.bestVolume ? `${rec.bestVolume.toLocaleString("pt-BR")} kg` : "—"}</dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {tab === "historico" && (
        <div id="painel-historico" role="tabpanel" aria-labelledby="tab-historico" className="mt-4">
          {history.length === 0 ? (
            <p className="py-8 text-center text-muted">Você ainda não fez este exercício.</p>
          ) : (
            history.map((s) => (
              <section key={s.id} className="mb-5" aria-label={dayFmt.format(new Date(s.startedAt))}>
                <Link href={`/aluno/historico/${s.id}`} className="text-[13px] text-muted hover:underline">
                  {dayFmt.format(new Date(s.startedAt)).replace(".", "")} · {s.workoutName}
                </Link>
                <ul className="evo-setlist">
                  {s.sets
                    .filter((x) => x.exerciseId === id)
                    .map((x) => (
                      <li key={`${x.itemId}-${x.setIndex}`}>
                        <span className="tabular">{x.setIndex + 1}</span>
                        <span className={x.done ? "tabular" : "text-muted"}>{x.done ? (x.load != null ? `${n(x.load)} kg × ${x.reps ?? "—"}` : `${x.reps ?? "—"} reps`) : "não feita"}</span>
                      </li>
                    ))}
                </ul>
              </section>
            ))
          )}
        </div>
      )}

      {tab === "notas" && (
        <div id="painel-notas" role="tabpanel" aria-labelledby="tab-notas" className="mt-4 grid gap-3">
          <section className="card p-4 !shadow-none" aria-labelledby="nota-personal">
            <h2 id="nota-personal" className="evo-label">
              Do seu personal
            </h2>
            {trainerNotes.length || media?.tip ? (
              <ul className="mt-2 grid gap-2">
                {trainerNotes.map((t, i) => (
                  <li key={i} className="text-[15px] leading-relaxed">
                    {t.note} {trainerNotes.length > 1 && <span className="text-sm text-muted">· {t.w}</span>}
                  </li>
                ))}
                {media?.tip && <li className="text-[15px] leading-relaxed">{media.tip}</li>}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">Nenhuma nota do personal para este exercício.</p>
            )}
          </section>
          <section className="card p-4 !shadow-none" aria-labelledby="nota-fixa">
            <h2 id="nota-fixa" className="evo-label">
              Sua nota fixa
            </h2>
            <p className="mt-1 text-sm text-muted">Aparece sempre que você abrir este exercício. Fica salva neste aparelho.</p>
            <textarea
              aria-labelledby="nota-fixa"
              className="input mt-3"
              rows={3}
              maxLength={300}
              value={draft ?? pinned}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ex.: banco na marca 4, pegada aberta"
            />
            {draft !== null && draft !== pinned && (
              <button
                type="button"
                className="btn btn-primary btn-sm mt-3"
                onClick={() => {
                  savePinned(draft)
                  setDraft(null)
                  toast("Nota salva.", "success")
                }}
              >
                Salvar nota
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

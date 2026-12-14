"use client"
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, Check, ChevronDown, ChevronRight, Flag, History, Link2, Medal, MoreVertical, Play, PlayCircle, Plus, Share2, MessageCircle, Trophy, Timer, Pencil, WeightPlate, ArrowRight, Delete } from "@/components/icons"
import { update, useDemoState } from "@/lib/store"
import { useActiveStudent } from "@/lib/use-student"
import type { Checkin, DemoData, Pain, Session, Sleep, Workout } from "@/lib/types"
import { muscleVolume, volumeLevels } from "@/lib/volume"
import { BodyMap } from "@/components/body-map"
import { supersets } from "@/lib/superset"
import { addSet, discardSession, finishSession, setSessionNote, startSession, uid, updateSet } from "@/lib/actions"
import { applyPadKey, joinSessionNote, padValue, platesPerSide, previousLabel, restLabel, splitSessionNote, type PadKey } from "@/lib/student-stats"
import { createPortal } from "react-dom"
import { medalsEarnedBy, medalsOf, type Medal as EvoMedal } from "@/lib/medals"
import { HexMedal } from "@/components/medal"
import { buildStoryData } from "@/lib/story-card"
import { StoryShareSheet } from "@/components/story-share"
import { inProgressSession, personalRecords, previousSets, sessionProgress, sessionVolume, type PersonalRecord } from "@/lib/metrics"
import { durationMin } from "@/lib/date"
import { ConfirmDialog, Field, Modal, NotFoundState, cx } from "@/components/ui"
import { useToast } from "@/components/providers"
import { getExercise } from "@/lib/catalog"
import { parseVideoUrl } from "@/lib/video"
import { ExerciseGuide, ExerciseThumb } from "@/components/exercise"
import { Confetti, CountUp, haptic } from "@/components/motion"

/** Folha "Como fazer": demonstração, vídeo do personal, dica e passo a passo. */
function HowTo({ d, exerciseId, onClose }: { d: DemoData; exerciseId: string | null; onClose: () => void }) {
  const ex = exerciseId ? getExercise(d, exerciseId) : undefined
  return (
    <Modal open={!!ex} onClose={onClose} title={ex ? ex.name : ""} description={ex ? `${ex.group} · ${ex.equipment}` : undefined} wide>
      {ex && <ExerciseGuide d={d} id={ex.id} />}
    </Modal>
  )
}

function hasOwnVideo(d: DemoData, id: string) {
  const m = d.exerciseMedia[id]
  return !!(m?.videoUrl && parseVideoUrl(m.videoUrl))
}

export default function TreinoPage() {
  const { id } = useParams<{ id: string }>()
  const { d, student } = useActiveStudent()
  const [finishedId, setFinishedId] = useState<string | null>(null)

  if (finishedId) {
    const s = d.sessions.find((x) => x.id === finishedId)
    if (s) return <Summary d={d} session={s} records={personalRecords(d, s)} medals={medalsEarnedBy(d, s)} />
  }

  if (!student) {
    return (
      <NotFoundState title="Escolha um aluno" href="/aluno" cta="Escolher aluno">
        Selecione um aluno de demonstração para acessar os treinos.
      </NotFoundState>
    )
  }
  const workout = d.workouts.find((w) => w.id === id)
  if (!workout || !workout.studentIds.includes(student.id)) {
    return (
      <NotFoundState title="Treino indisponível" href="/aluno" cta="Ver meus treinos">
        Esta ficha não existe ou não está atribuída a {student.name.split(" ")[0]}. Peça ao seu personal para liberá-la.
      </NotFoundState>
    )
  }

  const live = inProgressSession(d, student.id)
  if (live && live.workoutId === workout.id) return <Running d={d} workout={workout} session={live} onFinished={setFinishedId} />
  return <Overview d={d} workout={workout} studentId={student.id} other={live} />
}

/* ---------- Não iniciado ---------- */

function Overview({ d, workout, studentId, other }: { d: DemoData; workout: Workout; studentId: string; other?: Session }) {
  const [howTo, setHowTo] = useState<string | null>(null)
  // grupos mais trabalhados primeiro (o mapa completo fica no Studio)
  const muscles = muscleVolume(d, workout.items).map((v) => v.muscle)
  const planSlots = supersets(workout.items)
  return (
    <div className="fade-in">
      <Link href="/aluno" className="btn btn-ghost btn-sm -ml-3 mb-3">
        <ArrowLeft size={16} aria-hidden /> Treinos
      </Link>
      <h1 className="t-h1">{workout.name}</h1>
      {workout.description && <p className="mt-1 text-muted">{workout.description}</p>}
      <p className="mt-3 text-sm text-muted">
        {workout.items.length} exercícios · {workout.items.reduce((a, i) => a + i.sets, 0)} séries
        {muscles.length > 0 && ` · ${muscles.slice(0, 3).join(", ")}${muscles.length > 3 ? ` +${muscles.length - 3}` : ""}`}
      </p>

      {workout.items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line-strong p-6 text-center text-muted">Esta ficha ainda não tem exercícios.</p>
      ) : (
        <ol className="evo-plan mt-5">
          {workout.items.map((it, i) => {
            const ex = getExercise(d, it.exerciseId)
            const slot = planSlots.get(it.id)
            return (
              <li key={it.id} className={cx(slot && "evo-superset evo-plan-superset", slot && slot.position > 1 && "is-cont", slot && !slot.isLast && "is-linked")}>
                <button type="button" className="evo-plan-row" onClick={() => setHowTo(it.exerciseId)} aria-label={`Como fazer: ${ex?.name ?? "exercício"}`}>
                  {ex ? <ExerciseThumb ex={ex} className="w-12" /> : <span className="thumb w-12" />}
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">
                      <span className="tabular text-muted">{i + 1}.</span> {ex?.name ?? "Exercício"}
                    </span>
                    <span className="block text-sm text-muted tabular">
                      {slot && <span className="font-semibold text-accent">Conjugado {slot.letter} · </span>}
                      {it.sets} séries · {it.reps} reps
                      {hasOwnVideo(d, it.exerciseId) && " · vídeo do personal"}
                    </span>
                  </span>
                  <PlayCircle size={20} aria-hidden className="shrink-0 text-muted" />
                </button>
              </li>
            )
          })}
        </ol>
      )}
      <div className="h-24" aria-hidden />
      <HowTo d={d} exerciseId={howTo} onClose={() => setHowTo(null)} />

      <div className="glass pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line">
        <div className="mx-auto max-w-xl px-4 py-3">
          {other ? (
            <div className="text-center text-sm">
              <p className="mb-2 text-muted">Você já tem “{other.workoutName}” em andamento. Conclua ou descarte antes de iniciar outro.</p>
              <Link href={`/aluno/treino/${other.workoutId}`} className="btn btn-inverse btn-lg w-full">
                Ir para o treino em andamento
              </Link>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-lg shine w-full"
              disabled={workout.items.length === 0}
              onClick={() => {
                update((x) => startSession(x, studentId, workout.id, uid("se")))
              }}
            >
              <Play size={20} aria-hidden filled /> Iniciar treino
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------- Em andamento ---------- */

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [active])
  return now
}

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, sec) % 60).padStart(2, "0")}`

function Running({ d, workout, session, onFinished }: { d: DemoData; workout: Workout; session: Session; onFinished: (id: string) => void }) {
  const { mode, account } = useDemoState()
  // Aluno com personal segue a prescrição; conta própria (ou demo) pode adicionar séries.
  const canAddSets = mode !== "account" || !!account?.solo
  const router = useRouter()
  const toast = useToast()
  const [restUntil, setRestUntil] = useState<number | null>(null)
  const [restPaused, setRestPaused] = useState<number | null>(null)
  const [restTotal, setRestTotal] = useState(0)
  const [finishing, setFinishing] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [note, setNote] = useState("")
  const [checkin, setCheckin] = useState<Checkin>({ effort: null, pain: null, sleep: null })
  const [howTo, setHowTo] = useState<string | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  // Teclado próprio: campo em edição (kg ou reps de uma série) e o texto digitado.
  const [field, setField] = useState<PadField | null>(null)
  const [buf, setBuf] = useState("")
  const [noteFor, setNoteFor] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState("")
  const [platesFor, setPlatesFor] = useState<number | null>(null)
  const now = useNow(true)
  const alerted = useRef(false)
  const progress = sessionProgress(session)
  const volume = sessionVolume(session)
  const elapsed = Math.floor((now - new Date(session.startedAt).getTime()) / 1000)
  const restLeft = restPaused !== null ? Math.ceil(restPaused / 1000) : restUntil ? Math.ceil((restUntil - now) / 1000) : null
  const levels = useMemo(() => volumeLevels(muscleVolume(d, workout.items)), [d, workout.items])

  useEffect(() => {
    if (restLeft !== null && restLeft <= 0 && !alerted.current) {
      alerted.current = true
      haptic(200)
    }
  }, [restLeft])

  // Itens na ordem prescrita; itens removidos da ficha após o início continuam na sessão.
  const order = useMemo(() => [...new Set(session.sets.map((s) => s.itemId))], [session.sets])
  const itemById = new Map(workout.items.map((i) => [i.id, i]))
  // Só um exercício aberto por vez: começa no primeiro com séries pendentes.
  const [open, setOpen] = useState<string | null>(() => session.sets.find((s) => !s.done)?.itemId ?? session.sets[0]?.itemId ?? null)

  const slots = useMemo(() => {
    const groupOf = new Map(workout.items.map((i) => [i.id, i.group]))
    return supersets(order.map((id) => ({ id, group: groupOf.get(id) })))
  }, [order, workout.items])

  // Mantém o campo em edição visível acima do teclado.
  useEffect(() => {
    if (!field) return
    const el = document.querySelector<HTMLElement>(".evo-sets-val.is-edit")
    const r = el?.getBoundingClientRect()
    if (el && r && (r.bottom > innerHeight - 340 || r.top < 200)) el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
  }, [field])
  const exNotes = splitSessionNote(session.note)
  const openField = (f: PadField | null) => {
    setField(f)
    if (!f) return
    const s = session.sets.find((x) => x.itemId === f.itemId && x.setIndex === f.setIndex)
    const v = f.k === "kg" ? s?.load : s?.reps
    setBuf(v == null ? "" : String(v).replace(".", ","))
  }
  const press = (key: PadKey | "next" | "close") => {
    if (!field) return
    if (key === "close") return setField(null)
    if (key === "next") {
      if (field.k === "kg") return openField({ ...field, k: "reps" })
      const nextSet = session.sets.find((x) => x.itemId === field.itemId && x.setIndex > field.setIndex)
      return openField(nextSet ? { itemId: field.itemId, setIndex: nextSet.setIndex, k: "kg" } : null)
    }
    const k = field.k
    const next = applyPadKey(buf, key, k)
    setBuf(next)
    const value = padValue(next, k)
    update((x) => updateSet(x, session.id, field.itemId, field.setIndex, k === "kg" ? { load: value } : { reps: value }))
  }
  const saveNote = () => {
    const name = session.sets.find((x) => x.itemId === noteFor)?.exerciseName
    if (name) update((x) => setSessionNote(x, session.id, joinSessionNote(exNotes.free, { ...exNotes.byExercise, [name]: noteDraft.slice(0, 80) })))
    setNoteFor(null)
  }

  const stopRest = () => {
    setRestUntil(null)
    setRestPaused(null)
  }

  const toggleSet = useCallback(
    (itemId: string, setIndex: number, done: boolean, restSec: number) => {
      update((x) => updateSet(x, session.id, itemId, setIndex, { done }))
      if (!done) return
      haptic()
      const slot = slots.get(itemId)
      const pending = (id: string) => session.sets.some((s) => s.itemId === id && !s.done && !(s.itemId === itemId && s.setIndex === setIndex))
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      const goTo = (id: string) =>
        setTimeout(() => {
          setOpen(id)
          requestAnimationFrame(() => document.getElementById(`item-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }))
        }, 450)
      // Conjugado: sem descanso entre os exercícios do grupo; segue direto para o próximo.
      if (slot && !slot.isLast) {
        setRestUntil(null)
        setRestPaused(null)
        if (slot.nextId) goTo(slot.nextId)
        return
      }
      if (restSec > 0) {
        alerted.current = false
        setRestTotal(restSec)
        setRestPaused(null)
        setRestUntil(Date.now() + restSec * 1000)
      }
      // Fim da rodada do conjugado: volta ao primeiro exercício do grupo que ainda tem séries.
      if (slot) {
        const first = order.find((id) => slots.get(id)?.letter === slot.letter && pending(id))
        if (first) return void goTo(first)
      }
      // Fechou o exercício: abre e rola até o próximo pendente.
      if (!pending(itemId)) {
        const next = session.sets.find((s) => s.itemId !== itemId && !s.done)
        if (next) goTo(next.itemId)
      }
    },
    [session.id, session.sets, slots, order],
  )

  const allDone = progress.done === progress.total
  const menuSets = menu ? session.sets.filter((s) => s.itemId === menu) : []
  const menuPrev = menuSets[0] ? previousSets(d, session.studentId, menuSets[0].exerciseId, session.startedAt) : []
  const menuItem = menu ? itemById.get(menu) : undefined
  const resting = restLeft !== null && restLeft > -5

  return (
    <div className={cx("evo-run", resting && "is-resting")}>
      <header className="evo-run-top sticky top-[calc(var(--safe-top)+3.5rem)] z-20 -mx-4 mb-3 px-4">
        <div className="evo-run-bar">
          <Link href="/aluno" className="evo-run-ic" aria-label="Minimizar: o treino continua em andamento">
            <ChevronDown size={22} aria-hidden />
          </Link>
          <h1 className="evo-run-title">{workout.name}</h1>
          <button type="button" className={cx("evo-run-finish", allDone && "shine")} onClick={() => setFinishing(true)}>
            Finalizar
          </button>
        </div>
        <div className="evo-run-stats">
          <dl className="evo-run-dl">
            <div>
              <dt>Duração</dt>
              <dd className="is-live tabular">{mmss(elapsed)}</dd>
            </div>
            <div>
              <dt>Volume</dt>
              <dd className="tabular">
                {volume >= 1000 ? `${(volume / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k` : Math.round(volume)}
                <small> kg</small>
              </dd>
            </div>
            <div>
              <dt>Séries</dt>
              <dd className="tabular" aria-label={`${progress.done} de ${progress.total}`}>
                {progress.done}
                <small>/{progress.total}</small>
              </dd>
            </div>
          </dl>
          <BodyMap levels={levels} compact className="evo-run-body" />
        </div>
        <div className="evo-run-prog" aria-hidden>
          <i style={{ transform: `scaleX(${progress.pct / 100})` }} />
        </div>
      </header>

      <ol className="evo-exs">
        {order.map((itemId, idx) => {
          const sets = session.sets.filter((s) => s.itemId === itemId)
          const item = itemById.get(itemId)
          const ex = getExercise(d, sets[0].exerciseId)
          const done = sets.filter((s) => s.done).length
          const exDone = done === sets.length
          const restSec = item?.restSec ?? 60
          const slot = slots.get(itemId)
          const isOpen = open === itemId
          const name = sets[0].exerciseName
          const panel = `ex-panel-${itemId}`
          const thumb = ex ? <ExerciseThumb ex={ex} className="evo-ex-img" /> : <span className="thumb evo-ex-img" />
          const more = (
            <button type="button" className="evo-ex-ic" onClick={() => setMenu(itemId)} aria-haspopup="dialog" aria-label={`Mais opções de ${name}`}>
              <MoreVertical size={20} aria-hidden />
            </button>
          )
          return (
            <li key={itemId} id={`item-${itemId}`} className={cx("evo-ex scroll-mt-52", isOpen && "is-open", exDone && "is-done", slot && "evo-superset", slot && slot.position > 1 && "is-cont", slot && !slot.isLast && "is-linked")}>
              {slot?.position === 1 && (
                <p className="evo-superset-tag">
                  <Link2 size={14} aria-hidden /> Conjugado {slot.letter} · faça os {slot.size} em sequência
                </p>
              )}
              {!isOpen ? (
                <div className="evo-ex-row">
                  <button type="button" className="evo-ex-main" onClick={() => setOpen(itemId)} aria-expanded={false} aria-controls={panel}>
                    <span className="evo-ex-thumb">
                      {thumb}
                      {exDone && (
                        <span className="evo-ex-ok">
                          <Check size={11} strokeWidth={2.5} aria-label="concluído" />
                        </span>
                      )}
                    </span>
                    <span className="evo-ex-name">
                      <span className="sr-only">{idx + 1}. </span>
                      {name}
                    </span>
                    <span className="evo-ex-count tabular">
                      {done}/{sets.length}
                      <span className="sr-only"> séries</span>
                    </span>
                  </button>
                  {more}
                  <button type="button" className="evo-ex-ic" onClick={() => setOpen(itemId)} aria-label={`Abrir ${name}`} aria-expanded={false} aria-controls={panel}>
                    <ChevronRight size={20} aria-hidden />
                  </button>
                </div>
              ) : (
                <>
                  <div className="evo-ex-row">
                    <button type="button" className="evo-ex-thumb is-btn" onClick={() => setHowTo(sets[0].exerciseId)} aria-label={`Como fazer: ${name}`}>
                      {thumb}
                    </button>
                    <h2 className="evo-ex-name is-cur">
                      <span className="sr-only">{idx + 1}. </span>
                      {name}
                    </h2>
                    {more}
                    <button type="button" className="evo-ex-ic" onClick={() => setOpen(null)} aria-label={`Recolher ${name}`} aria-expanded aria-controls={panel}>
                      <ChevronDown size={20} aria-hidden />
                    </button>
                  </div>
                  <div id={panel} className="evo-ex-panel">
                    <p className="evo-ex-target tabular">
                      <span className="evo-tag is-accent">
                        <span>
                          <i aria-hidden />
                          {item ? `Faixa alvo ${item.reps.replace(/\s*-\s*/, "–")}` : `${sets.length} séries`}
                        </span>
                      </span>
                      {slot && !slot.isLast ? <span className="text-muted"> sem descanso, siga para o próximo</span> : null}
                    </p>
                    <div className="evo-ex-chips">
                      {!(slot && !slot.isLast) && restSec > 0 && (
                        <span className="evo-chip">
                          <Timer size={16} aria-hidden /> Descanso: {restLabel(restSec)}
                        </span>
                      )}
                      <button
                        type="button"
                        className={cx("evo-chip", exNotes.byExercise[name] && "is-on")}
                        aria-haspopup="dialog"
                        aria-label={exNotes.byExercise[name] ? `Editar nota: ${exNotes.byExercise[name]}` : "Adicionar nota a este exercício"}
                        onClick={() => {
                          setNoteDraft(exNotes.byExercise[name] ?? "")
                          setNoteFor(itemId)
                        }}
                      >
                        {exNotes.byExercise[name] ? (
                          <>
                            <Pencil size={14} aria-hidden /> <span className="evo-chip-txt">{exNotes.byExercise[name]}</span>
                          </>
                        ) : (
                          <>
                            <Plus size={16} aria-hidden /> Nota
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        className="evo-chip"
                        aria-haspopup="dialog"
                        onClick={() => {
                          setField(null)
                          setPlatesFor((sets.find((x) => !x.done) ?? sets[0]).load ?? 20)
                        }}
                      >
                        <WeightPlate size={16} aria-hidden /> Anilhas
                      </button>
                    </div>
                    {item?.notes && <p className="evo-lift-note">{item.notes}</p>}
                    <SetTable d={d} session={session} itemId={itemId} sets={sets} restSec={slot && !slot.isLast ? 0 : restSec} onToggle={toggleSet} field={field} onEdit={openField} />
                    {/* Só quem treina sem personal ajusta a quantidade de séries; com personal, vale a prescrição. */}
                    {canAddSets && (
                      <button type="button" className="evo-ex-add" onClick={() => update((x) => addSet(x, session.id, itemId))}>
                        <Plus size={18} aria-hidden /> Adicionar série
                      </button>
                    )}
                  </div>
                </>
              )}
            </li>
          )
        })}
      </ol>

      <button type="button" className="evo-run-discard" onClick={() => setDiscarding(true)}>
        Descartar treino
      </button>

      {/* Descanso: contagem grande, −15/+15 e Pular. Sobe junto com o teclado. */}
      {resting && (
        <div className={cx("evo-rest-dock pb-safe", field && "is-above-pad")}>
          <div className="evo-rest fade-in" role="timer" aria-live="off" aria-label="Descanso">
            <i className="evo-rest-track" aria-hidden>
              <i className="evo-rest-bar" style={{ transform: `scaleX(${restTotal ? Math.min(1, Math.max(0, restLeft) / restTotal) : 0})` }} />
            </i>
            <button
              type="button"
              className="evo-rest-b"
              disabled={restLeft <= 0}
              onClick={() => {
                if (restPaused !== null) setRestPaused((p) => Math.max(0, (p ?? 0) - 15_000))
                else setRestUntil((r) => Math.max(Date.now(), (r ?? Date.now()) - 15_000))
              }}
              aria-label="Tirar 15 segundos"
            >
              −15
            </button>
            <p className="evo-rest-t tabular">
              {restLeft > 0 ? mmss(restLeft) : "Bora!"}
              <span className="sr-only">{restLeft > 0 ? " de descanso" : " próxima série"}</span>
            </p>
            <button
              type="button"
              className="evo-rest-b"
              onClick={() => {
                if (restPaused !== null) setRestPaused((p) => (p ?? 0) + 15_000)
                else setRestUntil((r) => Math.max(r ?? Date.now(), Date.now()) + 15_000)
                setRestTotal((t) => Math.max(t, Math.max(0, restLeft) + 15))
                alerted.current = false
              }}
              aria-label="Adicionar 15 segundos"
            >
              +15
            </button>
            <button type="button" className="evo-rest-b on" onClick={stopRest}>
              {restLeft > 0 ? "Pular" : "Ok"}
            </button>
          </div>
        </div>
      )}

      {field && <NumPad field={field} value={buf} onKey={press} />}

      <Modal
        open={platesFor !== null}
        onClose={() => setPlatesFor(null)}
        title="Calculadora de anilhas"
        description={platesFor !== null ? `Peso alvo: ${String(platesFor).replace(".", ",")} kg · barra 20 kg` : undefined}
        compact
      >
        {platesFor !== null && <Plates target={platesFor} />}
      </Modal>

      <Modal
        open={noteFor !== null}
        onClose={() => setNoteFor(null)}
        title="Nota do exercício"
        description={session.sets.find((x) => x.itemId === noteFor)?.exerciseName}
        compact
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setNoteFor(null)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={saveNote}>
              Salvar nota
            </button>
          </>
        }
      >
        <Field label="Vai junto com o treino para o seu personal">
          {(p) => <textarea {...p} className="input" rows={3} maxLength={80} value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Ex.: banco na marca 4" />}
        </Field>
      </Modal>

      <Modal
        open={!!menu}
        onClose={() => setMenu(null)}
        title={menuSets[0]?.exerciseName ?? ""}
        description={menuItem ? `${menuItem.sets} × ${menuItem.reps}${menuItem.restSec ? ` · descanso ${mmss(menuItem.restSec)}` : ""}` : undefined}
        compact
      >
        {menu && menuSets[0] && (
          <div className="evo-ex-menu">
            <p className="text-sm text-muted tabular">
              {menuPrev.length ? `Última vez: ${menuPrev.map((p) => `${p?.load ?? "—"} × ${p?.reps ?? "—"}`).join(" · ")}` : "Primeira vez neste exercício."}
            </p>
            {menuPrev.length > 0 && (
              <button
                type="button"
                className="evo-ex-menu-it"
                onClick={() => {
                  const id = menu
                  update((x) => menuSets.filter((s) => !s.done && menuPrev[s.setIndex]).reduce((acc, s) => updateSet(acc, session.id, id, s.setIndex, { load: menuPrev[s.setIndex]?.load ?? null, reps: menuPrev[s.setIndex]?.reps ?? null }), x))
                  setMenu(null)
                  toast("Cargas da última vez aplicadas.", "info")
                }}
              >
                <History size={20} aria-hidden /> Usar cargas da última vez
              </button>
            )}
            <button
              type="button"
              className="evo-ex-menu-it"
              onClick={() => {
                const id = menuSets[0].exerciseId
                setMenu(null)
                setHowTo(id)
              }}
            >
              <PlayCircle size={20} aria-hidden /> Como fazer{hasOwnVideo(d, menuSets[0].exerciseId) ? " · vídeo do personal" : ""}
            </button>
            <Link href={`/aluno/chat?sobre=${encodeURIComponent(commentAbout(session.workoutName, menuSets))}`} className="evo-ex-menu-it">
              <MessageCircle size={20} aria-hidden /> Comentar com o personal
            </Link>
          </div>
        )}
      </Modal>

      <Modal
        open={finishing}
        onClose={() => setFinishing(false)}
        title="Concluir treino?"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setFinishing(false)}>
              Continuar treinando
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={progress.done === 0}
              onClick={() => {
                update((x) => finishSession(x, session.id, joinSessionNote(note, exNotes.byExercise), checkin.effort !== null || checkin.pain !== null || checkin.sleep !== null ? checkin : null))
                setFinishing(false)
                onFinished(session.id)
                toast("Treino concluído e registrado no histórico.")
              }}
            >
              <Flag size={18} aria-hidden /> Concluir
            </button>
          </>
        }
      >
        {progress.done === 0 ? (
          <p className="text-muted">Marque pelo menos uma série como feita para registrar o treino, ou use “Descartar treino” no fim da lista.</p>
        ) : (
          <>
            <p className="text-muted">
              Você fez <strong className="text-fg">{progress.done}</strong> de {progress.total} séries.
              {progress.done < progress.total && " As séries não marcadas ficam registradas como não feitas."}
            </p>
            <CheckinForm value={checkin} onChange={setCheckin} />
            <Field label="Quer contar algo ao seu personal? (opcional)" className="mt-4">
              {(p) => <textarea {...p} className="input" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: senti o joelho no agachamento" />}
            </Field>
          </>
        )}
      </Modal>

      <HowTo d={d} exerciseId={howTo} onClose={() => setHowTo(null)} />

      <ConfirmDialog
        open={discarding}
        onClose={() => setDiscarding(false)}
        title="Descartar o treino?"
        message="As séries marcadas nesta sessão serão perdidas. Para salvar o progresso, use “Finalizar”."
        confirmLabel="Descartar treino"
        danger
        onConfirm={() => {
          update((x) => discardSession(x, session.id))
          toast("Treino descartado.", "info")
          router.push("/aluno")
        }}
      />
    </div>
  )
}

type PadField = { itemId: string; setIndex: number; k: "kg" | "reps" }

/** Tabela de séries: Série (etiqueta inclinada) | Anterior | kg | Reps | check. kg e reps abrem o teclado próprio. */
function SetTable({ d, session, itemId, sets, restSec, onToggle, field, onEdit }: { d: DemoData; session: Session; itemId: string; sets: Session["sets"]; restSec: number; onToggle: (itemId: string, setIndex: number, done: boolean, restSec: number) => void; field: PadField | null; onEdit: (f: PadField) => void }) {
  const prev = previousSets(d, session.studentId, sets[0].exerciseId, session.startedAt)
  const curIdx = sets.find((x) => !x.done)?.setIndex
  return (
    <div className="evo-sets" role="group" aria-label={`Séries de ${sets[0].exerciseName}`}>
      <div className="evo-sets-row evo-sets-head" aria-hidden>
        <span>Série</span>
        <span>Anterior</span>
        <span>kg</span>
        <span>Reps</span>
        <span />
      </div>
      {sets.map((s) => {
        const p = prev[s.setIndex]
        const pr = s.done && p?.load != null && s.load != null && s.load > p.load
        const n = s.setIndex + 1
        const cur = !s.done && s.setIndex === curIdx
        const editing = (k: "kg" | "reps") => field?.itemId === itemId && field.setIndex === s.setIndex && field.k === k
        const cell = (k: "kg" | "reps") => {
          const v = k === "kg" ? s.load : s.reps
          const ph = k === "kg" ? p?.load : p?.reps
          return (
            <button
              type="button"
              className={cx("evo-sets-val tabular", editing(k) && "is-edit", v == null && "is-ph")}
              aria-label={`${k === "kg" ? "Carga em kg" : "Repetições"} da série ${n}: ${v == null ? "vazio" : String(v).replace(".", ",")}. Editar`}
              aria-expanded={editing(k)}
              aria-controls={editing(k) ? "evo-pad" : undefined}
              onClick={() => onEdit({ itemId, setIndex: s.setIndex, k })}
            >
              {v != null ? String(v).replace(".", ",") : ph != null ? String(ph).replace(".", ",") : "—"}
            </button>
          )
        }
        return (
          <Fragment key={s.setIndex}>
            <div className={cx("evo-sets-row", s.done && "is-done", pr && "is-pr", cur && "is-cur")} aria-current={cur ? "step" : undefined}>
              <span className="evo-tag evo-sets-n">
                <span className="tabular">{n}</span>
              </span>
              <span className="evo-sets-prev tabular">
                <span className="sr-only">Última vez: </span>
                {previousLabel(p)}
              </span>
              {cell("kg")}
              {cell("reps")}
              <button
                type="button"
                aria-pressed={s.done}
                aria-label={`${s.done ? "Desmarcar" : "Concluir"} série ${n} de ${s.exerciseName}${restSec > 0 ? `, descanso de ${restSec} segundos depois` : ""}`}
                onClick={() => onToggle(itemId, s.setIndex, !s.done, restSec)}
                className="evo-sets-check"
              >
                <Check size={20} strokeWidth={2.2} aria-hidden className={s.done ? "pop" : undefined} />
              </button>
            </div>
          </Fragment>
        )
      })}
    </div>
  )
}

type PadAction = PadKey | "next" | "close"
const PAD: { k: PadAction; t: string; label: string }[] = [
  { k: "1", t: "1", label: "1" }, { k: "2", t: "2", label: "2" }, { k: "3", t: "3", label: "3" }, { k: "del", t: "", label: "Apagar" },
  { k: "4", t: "4", label: "4" }, { k: "5", t: "5", label: "5" }, { k: "6", t: "6", label: "6" }, { k: "+", t: "+", label: "Aumentar" },
  { k: "7", t: "7", label: "7" }, { k: "8", t: "8", label: "8" }, { k: "9", t: "9", label: "9" }, { k: "-", t: "−", label: "Diminuir" },
  { k: ",", t: ",", label: "Vírgula" }, { k: "0", t: "0", label: "0" }, { k: "close", t: "", label: "Fechar teclado" }, { k: "next", t: "", label: "Próximo campo" },
]

/** Teclado numérico próprio (o do sistema não abre). Também aceita o teclado físico. */
function NumPad({ field, value, onKey }: { field: PadField; value: string; onKey: (k: PadAction) => void }) {
  const isKg = field.k === "kg"
  const keyRef = useRef(onKey)
  useEffect(() => {
    keyRef.current = onKey
  })
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || document.querySelector("dialog[open]")) return
      const map: Record<string, PadAction> = { Backspace: "del", Escape: "close", Enter: "next", ",": ",", ".": ",", "+": "+", "-": "-" }
      const k = /^[0-9]$/.test(e.key) ? (e.key as PadKey) : map[e.key]
      if (!k) return
      e.preventDefault()
      keyRef.current(k)
    }
    addEventListener("keydown", h)
    return () => removeEventListener("keydown", h)
  }, [])
  return (
    <div id="evo-pad" className="evo-pad pb-safe" role="group" aria-label={`Teclado numérico: ${isKg ? "carga em kg" : "repetições"} da série ${field.setIndex + 1}`}>
      <p className="sr-only" aria-live="polite">
        {isKg ? "Carga" : "Repetições"}: {value || "vazio"}
      </p>
      <div className="evo-pad-grid">
        {PAD.map((b) => (
          <button
            key={b.k}
            type="button"
            className={cx("evo-pad-k", b.k === "next" && "is-next", (b.k === "+" || b.k === "-" || b.k === "del" || b.k === "close") && "is-fn")}
            aria-label={b.k === "+" || b.k === "-" ? `${b.label} ${isKg ? "2,5 kg" : "1 repetição"}` : b.label}
            disabled={b.k === "," && !isKg}
            onClick={() => onKey(b.k)}
          >
            {b.k === "del" ? <Delete size={22} aria-hidden /> : b.k === "close" ? <ChevronDown size={22} aria-hidden /> : b.k === "next" ? <ArrowRight size={22} aria-hidden /> : b.t}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Barra de 20 kg com as anilhas de um lado, em escala. */
function Plates({ target }: { target: number }) {
  const { plates, rest } = platesPerSide(target)
  const fmt = (n: number) => String(n).replace(".", ",")
  const text = plates.length ? `Por lado: ${plates.map(fmt).join(" + ")} kg` : "Só a barra"
  return (
    <div className="evo-plates">
      <div className="evo-plates-bar" role="img" aria-label={text}>
        <i className="evo-plates-rod" />
        {plates.map((p, i) => (
          <b key={i} style={{ height: 60 + p * 2.4 }} className="tabular">
            {fmt(p)}
          </b>
        ))}
      </div>
      <p className="text-center text-sm text-accent">
        {text}
        {rest > 0 && <span className="block text-muted">Sobram {fmt(rest)} kg que as anilhas não fecham.</span>}
      </p>
    </div>
  )
}

/** Texto do "sobre o quê" do comentário: exercício e a última série feita (kg × reps). */
function commentAbout(workout: string, sets: { load: number | null; reps: number | null; done: boolean; setIndex: number; exerciseName: string }[]) {
  const last = [...sets].reverse().find((x) => x.done)
  const set = last ? ` · série ${last.setIndex + 1}: ${last.load ?? "—"} kg × ${last.reps ?? "—"}` : ""
  return `${sets[0].exerciseName}${set} (${workout})`.slice(0, 160)
}

/* ---------- Concluído ---------- */

function Summary({ d, session, records, medals }: { d: DemoData; session: Session; records: PersonalRecord[]; medals: EvoMedal[] }) {
  const p = sessionProgress(session)
  const vol = sessionVolume(session)
  const [sharing, setSharing] = useState(false)
  const story = useMemo(() => buildStoryData(d, session, records), [d, session, records])
  const top = medals[medals.length - 1]
  const [celebrating, setCelebrating] = useState(!!top)
  const endWin = useCallback(() => setCelebrating(false), [])
  const owned = useMemo(() => medalsOf(d, session.studentId).filter((m) => m.earned).length, [d, session.studentId])
  return (
    <div className="fade-in done-aura text-center">
      {top && celebrating && <MedalWin medal={top} reason={medalReason(top, records)} owned={owned} onClose={endWin} />}
      <i className="c1" aria-hidden />
      <i className="c2" aria-hidden />
      <i className="c3" aria-hidden />
      <i className="c4" aria-hidden />
      <div className="relative mx-auto grid place-items-center">
        {!celebrating && <Confetti delay={top ? 0 : 360} />}
        {top ? (
          <HexMedal level={top.level} size={132} label={`Medalha ${top.title}`} />
        ) : (
          <div className="pop grid size-20 place-items-center rounded-[20px] bg-primary text-on-primary">
            <Trophy size={36} aria-hidden />
          </div>
        )}
      </div>
      {top ? (
        <>
          <span className="badge badge-accent mt-4">Medalha {top.title.toLowerCase()}</span>
          <h1 className="t-display mt-2 text-[2.5rem]">{top.rule}.</h1>
          <p className="mt-1 text-muted">{session.workoutName} concluído.</p>
        </>
      ) : (
        <>
          <p className="t-section mt-4">Treino concluído</p>
          <h1 className="t-h1 mt-1">{session.workoutName}</h1>
        </>
      )}
      <dl className="stagger mx-auto mt-5 grid max-w-sm grid-cols-3 gap-3">
        {[
          { l: "Duração", v: `${durationMin(session.startedAt, session.finishedAt)} min` },
          { l: "Séries", v: `${p.done}/${p.total}` },
          { l: "Volume", v: vol ? `${Math.round(vol).toLocaleString("pt-BR")} kg` : "—" },
        ].map((x) => (
          <div key={x.l} className="card px-2 py-3 !shadow-none">
            <dt className="text-xs text-muted">{x.l}</dt>
            <dd className="mt-1 font-[family-name:var(--font-num)] text-lg font-medium tracking-[-0.02em] tabular">
              <CountUp text={x.v} />
            </dd>
          </div>
        ))}
      </dl>
      {records.length > 0 && (
        <section className="evo-pr pop mx-auto mt-6 max-w-sm text-left" aria-labelledby="pr-title">
          <h2 id="pr-title" className="evo-pr-title">
            <Medal size={18} aria-hidden /> {records.length === 1 ? "Novo recorde pessoal" : `${records.length} recordes pessoais`}
          </h2>
          <ul className="mt-2 space-y-1.5">
            {records.map((r) => (
              <li key={r.exerciseId} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">{r.exerciseName}</span>
                <span className="shrink-0 tabular">
                  <b>{String(r.load).replace(".", ",")} kg</b> <span className="text-muted">antes {String(r.previous).replace(".", ",")}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mx-auto mt-6 flex max-w-sm flex-col gap-3">
        <button
          type="button"
          className="btn btn-outline btn-lg"
          onClick={() => setSharing(true)}
          aria-haspopup="dialog"
        >
          <Share2 size={18} aria-hidden /> Compartilhar nos stories
        </button>
        <Link href="/aluno/historico" className="btn btn-primary btn-lg">
          Ver evolução
        </Link>
        <Link href="/aluno" className="btn btn-outline btn-lg">
          Voltar aos treinos
        </Link>
      </div>
      <StoryShareSheet open={sharing} onClose={() => setSharing(false)} data={story} />
    </div>
  )
}

/** Motivo da medalha em uma frase, com o que o aluno fez de verdade. */
function medalReason(m: EvoMedal, records: PersonalRecord[]) {
  const what =
    m.level === "bronze"
      ? "Você completou 10 treinos"
      : m.level === "prata"
        ? "Você treinou 4 semanas seguidas"
        : m.level === "absoluto"
          ? "Você completou 100 treinos"
          : records[0]
            ? `Você bateu um recorde pessoal no ${records[0].exerciseName.toLowerCase()}`
            : "Você bateu um recorde pessoal"
  return `${what} e conquistou a medalha ${m.title}.`
}

const BURST = Array.from({ length: 12 }, (_, i) => ({ i, a: i * 30 + (i % 2 ? 8 : -8) }))

/** Momento de conquista em tela cheia: fundo desfocado, aura, medalha entra girando. */
function MedalWin({ medal, reason, owned, onClose }: { medal: EvoMedal; reason: string; owned: number; onClose: () => void }) {
  const go = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
    const t = setTimeout(() => go.current?.focus({ preventScroll: true }), reduce ? 50 : 1200)
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "Tab") {
        e.preventDefault()
        go.current?.focus()
      }
    }
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    addEventListener("keydown", key)
    haptic(30)
    return () => {
      clearTimeout(t)
      removeEventListener("keydown", key)
      document.body.style.overflow = overflow
    }
  }, [onClose])
  return createPortal(
    <div className="win" role="dialog" aria-modal="true" aria-labelledby="win-t" aria-describedby="win-d">
      <div className="win-aura" aria-hidden>
        <i className="c1" />
        <i className="c2" />
        <i className="c3" />
      </div>
      <div className="win-box">
        <div className="win-stage">
          <div className="win-burst" aria-hidden>
            {BURST.map((b) => (
              <b key={b.i} style={{ "--i": b.i, "--a": `${b.a}deg` } as CSSProperties} />
            ))}
          </div>
          <div className="win-med">
            <HexMedal level={medal.level} size={200} />
          </div>
        </div>
        <h2 id="win-t" className="win-up" style={{ "--i": 0 } as CSSProperties}>
          Parabéns!
        </h2>
        <p id="win-d" className="win-up" style={{ "--i": 1 } as CSSProperties}>
          {reason}
        </p>
        <p className="win-up mt-1.5 text-[13px] opacity-80" style={{ "--i": 2 } as CSSProperties}>
          Sua {owned}ª medalha de 4
        </p>
        <button ref={go} type="button" className="win-go win-up" style={{ "--i": 3 } as CSSProperties} onClick={onClose}>
          Continuar
        </button>
      </div>
    </div>,
    document.body,
  )
}

/** Músculos de hoje: o mesmo mapa da ficha, para o aluno saber o que vai trabalhar. */
const EFFORT_HINT: Record<number, string> = { 1: "muito leve", 3: "leve", 5: "moderado", 7: "pesado", 9: "muito pesado", 10: "máximo" }

/** Check-in de 5 segundos: esforço, dor e sono. Tudo opcional; vai para o personal acompanhar. */
function CheckinForm({ value, onChange }: { value: Checkin; onChange: (c: Checkin) => void }) {
  const hint = value.effort === null ? "toque de 1 a 10" : (EFFORT_HINT[value.effort] ?? EFFORT_HINT[value.effort - 1] ?? "")
  return (
    <div className="evo-checkin mt-4">
      <fieldset>
        <legend className="field-label">
          Quão pesado foi? <span className="font-normal text-muted">· {hint}</span>
        </legend>
        <div className="evo-effort" role="radiogroup" aria-label="Esforço de 1 a 10">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value.effort === n}
              aria-label={`Esforço ${n}${EFFORT_HINT[n] ? `, ${EFFORT_HINT[n]}` : ""}`}
              className="evo-effort-dot"
              data-on={value.effort !== null && n <= value.effort ? "" : undefined}
              onClick={() => onChange({ ...value, effort: value.effort === n ? null : n })}
            >
              {n}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Choice<Pain> legend="Sentiu dor?" options={[["nenhuma", "Não"], ["leve", "Leve"], ["forte", "Forte"]]} value={value.pain} onChange={(pain) => onChange({ ...value, pain })} />
        <Choice<Sleep> legend="Como dormiu?" options={[["ruim", "Mal"], ["ok", "Ok"], ["bom", "Bem"]]} value={value.sleep} onChange={(sleep) => onChange({ ...value, sleep })} />
      </div>
      {value.pain === "forte" && <p className="mt-2 text-sm text-warning">Seu personal vai ver isso. Se a dor continuar, pare e fale com ele antes do próximo treino.</p>}
    </div>
  )
}

function Choice<T extends string>({ legend, options, value, onChange }: { legend: string; options: [T, string][]; value: T | null; onChange: (v: T | null) => void }) {
  return (
    <fieldset>
      <legend className="field-label">{legend}</legend>
      <div className="flex gap-1.5" role="radiogroup" aria-label={legend}>
        {options.map(([v, label]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} className="chip flex-1 justify-center" onClick={() => onChange(value === v ? null : v)}>
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

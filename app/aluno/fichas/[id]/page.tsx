"use client"
import { useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from "@/components/icons"
import { update, useDemoState } from "@/lib/store"
import { useActiveStudent } from "@/lib/use-student"
import type { Workout } from "@/lib/types"
import { deleteWorkout, isWorkoutValid, newWorkoutItem, uid, validateWorkout } from "@/lib/actions"
import { getExercise } from "@/lib/catalog"
import { ExerciseThumb } from "@/components/exercise"
import { ExercisePicker } from "@/components/exercise-picker"
import { ConfirmDialog, Field, NotFoundState } from "@/components/ui"
import { useToast } from "@/components/providers"

/** Ficha da conta própria: a pessoa monta com a biblioteca (sem o Studio). */
export default function FichaPropriaPage() {
  const { id } = useParams<{ id: string }>()
  const { d, student } = useActiveStudent()
  const { mode, account } = useDemoState()
  const isNew = id === "nova"
  const existing = d.workouts.find((w) => w.id === id && student && w.studentIds.includes(student.id))
  if (mode === "account" && !account?.solo) return <NotFoundState title="Fichas do seu personal" href="/aluno" cta="Voltar">Quem monta suas fichas é o seu personal.</NotFoundState>
  if (!student || (!isNew && !existing)) return <NotFoundState title="Ficha não encontrada" href="/aluno" cta="Voltar">Ela pode ter sido apagada.</NotFoundState>
  const now = new Date().toISOString()
  const base: Workout = existing ?? { id: uid("tr"), name: "", description: "", items: [], studentIds: [student.id], createdAt: now, updatedAt: now }
  return <Editor key={base.id} initial={base} isNew={isNew} studentId={student.id} />
}

function Editor({ initial, isNew, studentId }: { initial: Workout; isNew: boolean; studentId: string }) {
  const router = useRouter()
  const toast = useToast()
  const { d } = useActiveStudent()
  const [w, setW] = useState(initial)
  const [picking, setPicking] = useState(false)
  const [touched, setTouched] = useState(false)
  const [asking, setAsking] = useState(false)
  const errors = validateWorkout(w)
  const show = touched ? errors : { itemErrors: {} as Record<string, string> }
  const setItem = (i: number, patch: Partial<Workout["items"][number]>) => setW((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }))
  const move = (i: number, by: number) =>
    setW((x) => {
      const items = [...x.items]
      const [it] = items.splice(i, 1)
      items.splice(i + by, 0, it)
      return { ...x, items }
    })

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!isWorkoutValid(errors)) return
    const next: Workout = { ...w, name: w.name.trim(), studentIds: [studentId], updatedAt: new Date().toISOString() }
    update((x) => ({ ...x, workouts: isNew ? [...x.workouts, next] : x.workouts.map((o) => (o.id === next.id ? next : o)) }))
    toast(isNew ? "Ficha criada." : "Ficha salva.")
    router.push("/aluno")
  }

  return (
    <form onSubmit={save} noValidate className="fade-in space-y-5">
      <Link href="/aluno" className="btn btn-ghost btn-sm -ml-2">
        <ArrowLeft size={18} aria-hidden /> Treinos
      </Link>
      <h1 className="t-h1">{isNew ? "Nova ficha" : "Editar ficha"}</h1>
      <Field label="Nome da ficha" error={show.name} hint="Ex.: Treino A, Pernas, Superiores.">
        {(p) => <input {...p} className="input" value={w.name} maxLength={80} onChange={(e) => setW({ ...w, name: e.target.value })} />}
      </Field>

      <section aria-labelledby="ex-title">
        <h2 id="ex-title" className="t-eyebrow">
          Exercícios <span className="tabular opacity-70">{w.items.length}</span>
        </h2>
        {show.items && <p className="field-error mt-1">{show.items}</p>}
        <ul className="mt-2 space-y-2">
          {w.items.map((it, i) => {
            const ex = getExercise(d, it.exerciseId)
            const err = show.itemErrors[it.id]
            return (
              <li key={it.id} className="card p-3">
                <div className="flex items-center gap-3">
                  {ex ? <ExerciseThumb ex={ex} className="w-14" /> : <span className="thumb w-14" />}
                  <p className="min-w-0 flex-1 font-semibold leading-tight">{ex?.name ?? "Exercício"}</p>
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={`Subir ${ex?.name ?? "exercício"}`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp size={18} aria-hidden />
                  </button>
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={`Descer ${ex?.name ?? "exercício"}`} disabled={i === w.items.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown size={18} aria-hidden />
                  </button>
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={`Remover ${ex?.name ?? "exercício"}`} onClick={() => setW({ ...w, items: w.items.filter((_, j) => j !== i) })}>
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Field label="Séries">
                    {(p) => <input {...p} className="input" type="number" inputMode="numeric" min={1} max={20} value={Number.isFinite(it.sets) ? it.sets : ""} onChange={(e) => setItem(i, { sets: parseInt(e.target.value, 10) })} />}
                  </Field>
                  <Field label="Repetições">
                    {(p) => <input {...p} className="input" value={it.reps} maxLength={20} onChange={(e) => setItem(i, { reps: e.target.value })} />}
                  </Field>
                  <Field label="Descanso (s)">
                    {(p) => <input {...p} className="input" type="number" inputMode="numeric" min={0} max={600} value={Number.isFinite(it.restSec) ? it.restSec : ""} onChange={(e) => setItem(i, { restSec: parseInt(e.target.value, 10) })} />}
                  </Field>
                </div>
                {err && <p className="field-error mt-2">{err}</p>}
              </li>
            )
          })}
        </ul>
        <button type="button" className="btn btn-outline mt-3 w-full" onClick={() => setPicking(true)}>
          <Plus size={18} aria-hidden /> Adicionar exercícios
        </button>
      </section>

      <button type="submit" className="btn btn-primary btn-lg w-full">
        {isNew ? "Criar ficha" : "Salvar ficha"}
      </button>
      {!isNew && (
        <button type="button" className="btn btn-ghost w-full" onClick={() => setAsking(true)}>
          <Trash2 size={18} aria-hidden /> Apagar ficha
        </button>
      )}

      {picking && <ExercisePicker catalogOnly onClose={() => setPicking(false)} onPick={(exerciseId) => setW((x) => ({ ...x, items: [...x.items, newWorkoutItem(exerciseId)] }))} selected={w.items.map((i) => i.exerciseId)} />}
      <ConfirmDialog
        open={asking}
        danger
        title="Apagar esta ficha?"
        message="Os treinos já feitos com ela continuam no seu histórico."
        confirmLabel="Apagar"
        onConfirm={() => {
          update((x) => deleteWorkout(x, w.id))
          toast("Ficha apagada.")
          router.push("/aluno")
        }}
        onClose={() => setAsking(false)}
      />
    </form>
  )
}

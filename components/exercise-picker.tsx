"use client"
import { useMemo, useState } from "react"
import { Check, Plus, Search } from "@/components/icons"
import { useData } from "@/lib/store"
import { CATALOG_EQUIPMENT, CATALOG_GROUPS, allExercises, filterExercises } from "@/lib/catalog"
import { Modal, autoFocusOk } from "@/components/ui"
import { ExerciseThumb } from "@/components/exercise"

const PAGE = 40

export function ExercisePicker({ onClose, onPick, selected, catalogOnly }: { onClose: () => void; onPick: (id: string) => void; selected: string[]; catalogOnly?: boolean }) {
  const d = useData()
  const total = useMemo(() => allExercises(d).length, [d])
  const [added, setAdded] = useState(0)
  return (
    <Modal
      open
      onClose={onClose}
      title="Adicionar exercícios"
      description={`${total} exercícios com demonstração. Toque para adicionar — dá para escolher vários antes de fechar.`}
      wide
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Concluir{added > 0 && ` (${added} adicionado${added > 1 ? "s" : ""})`}
        </button>
      }
    >
      <ExerciseLibrary onPick={(id) => (onPick(id), setAdded((n) => n + 1))} selected={selected} catalogOnly={catalogOnly} />
    </Modal>
  )
}

/** Biblioteca de exercícios: no celular dentro do modal; no desktop largo, fixa ao lado da ficha. */
export function ExerciseLibrary({ onPick, selected, inline = false, catalogOnly = false }: { onPick: (id: string) => void; selected: string[]; inline?: boolean; catalogOnly?: boolean }) {
  const d = useData()
  const [q, setQ] = useState("")
  const [group, setGroup] = useState("")
  const [equipment, setEquipment] = useState("")
  const [limit, setLimit] = useState(PAGE)
  const [added, setAdded] = useState<string[]>([])
  const all = useMemo(() => allExercises(d).filter((e) => !catalogOnly || !e.custom), [d, catalogOnly])
  const list = useMemo(() => filterExercises(all, { q, group, equipment }), [all, q, group, equipment])
  const reset = () => setLimit(PAGE)
  return (
    <>
      <div className={inline ? "sticky top-0 z-10 mb-3 space-y-2 bg-surface pb-3" : "sticky -top-4 z-10 -mx-5 -mt-4 mb-3 space-y-2 bg-surface px-5 pb-3 pt-4"}>
        <div className={inline ? "flex flex-col gap-2" : "flex gap-2"}>
          <div className="relative flex-1">
            <Search size={18} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <label htmlFor={inline ? "lib-q" : "pick-q"} className="sr-only">
              Buscar exercício
            </label>
            <input id={inline ? "lib-q" : "pick-q"} type="search" className="input pl-10" placeholder="Ex.: supino, agachamento, squat" value={q} onChange={(e) => (setQ(e.target.value), reset())} autoFocus={!inline && autoFocusOk()} />
          </div>
          <label htmlFor={inline ? "lib-eq" : "pick-eq"} className="sr-only">
            Equipamento
          </label>
          <select id={inline ? "lib-eq" : "pick-eq"} className={inline ? "input" : "input !w-36 sm:!w-48"} value={equipment} onChange={(e) => (setEquipment(e.target.value), reset())}>
            <option value="">Equipamento</option>
            {CATALOG_EQUIPMENT.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </div>
        <div className="scroll-x -mx-5 px-5 pb-1" role="group" aria-label="Grupo muscular">
          <button type="button" className="chip shrink-0" aria-pressed={!group} onClick={() => (setGroup(""), reset())}>
            Todos
          </button>
          {CATALOG_GROUPS.map((g) => (
            <button key={g} type="button" className="chip shrink-0" aria-pressed={group === g} onClick={() => (setGroup(group === g ? "" : g), reset())}>
              {g}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted" aria-live="polite">
          {list.length} resultado{list.length === 1 ? "" : "s"}
        </p>
      </div>
      {list.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Nenhum exercício encontrado. Tente outro termo{catalogOnly ? "." : " ou crie um exercício próprio em Exercícios."}</p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {list.slice(0, limit).map((e) => {
              const count = selected.filter((s) => s === e.id).length
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    className="group flex w-full items-center gap-3 rounded-lg py-2.5 text-left transition-colors hover:bg-line/40"
                    onClick={() => {
                      onPick(e.id)
                      setAdded((a) => [...a, e.id])
                    }}
                  >
                    <ExerciseThumb ex={e} className="w-16" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{e.name}</p>
                      <p className="truncate text-sm text-muted">
                        {e.group} · {e.equipment}
                        {e.custom && " · próprio"}
                      </p>
                    </div>
                    {count > 0 ? (
                      <span key={count} className="badge badge-success pop">
                        <Check size={12} aria-hidden /> {count > 1 ? `${count}×` : "na ficha"}
                      </span>
                    ) : (
                      <Plus size={18} aria-hidden className="text-muted transition-transform group-hover:scale-125" />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
          {list.length > limit && (
            <button type="button" className="btn btn-outline mt-3 w-full" onClick={() => setLimit((l) => l + PAGE)}>
              Mostrar mais ({list.length - limit})
            </button>
          )}
        </>
      )}
      <span className="sr-only" aria-live="polite">
        {added.length ? `${added.length} exercício(s) adicionado(s)` : ""}
      </span>
    </>
  )
}


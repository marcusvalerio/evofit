"use client"
import { useCallback, useEffect, useState } from "react"
import { useDemoState } from "./store"
import { postJson } from "./account-client"
import { CUP_ML, today, type HealthState, type WaterSettings } from "./health"

/*
 * Água e peso. Na demonstração fica no localStorage (por aluno); com conta, em /api/saude.
 * O aluno registra; o personal só define o peso alvo.
 */

const KEY = (studentId: string) => `evofit:demo-saude:${studentId}`
const EMPTY: HealthState = { logs: [], settings: null, weights: [], target: null }
const EVENT = "evofit:saude"

function readDemo(studentId: string): HealthState {
  try {
    return { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY(studentId)) ?? "{}") as Partial<HealthState>) }
  } catch {
    return EMPTY
  }
}
function writeDemo(studentId: string, s: HealthState) {
  try {
    localStorage.setItem(KEY(studentId), JSON.stringify(s))
  } catch {}
  window.dispatchEvent(new Event(EVENT))
}
const rid = () => Math.random().toString(36).slice(2, 10)

type Action = { action: "cup" } | { action: "undo" } | { action: "settings"; settings: WaterSettings } | { action: "weight"; kg: number } | { action: "target"; kg: number | null }

function applyDemo(s: HealthState, a: Action, day: string): HealthState {
  switch (a.action) {
    case "cup":
      return { ...s, logs: [...s.logs, { id: rid(), day, ml: CUP_ML, createdAt: new Date().toISOString() }] }
    case "undo": {
      const i = s.logs.map((l) => l.day).lastIndexOf(day)
      return i < 0 ? s : { ...s, logs: s.logs.filter((_, j) => j !== i) }
    }
    case "settings":
      return { ...s, settings: a.settings }
    case "weight":
      return { ...s, weights: [...s.weights, { id: rid(), kg: Math.round(a.kg * 10) / 10, measuredAt: new Date().toISOString() }] }
    case "target":
      return { ...s, target: a.kg === null ? null : Math.round(a.kg * 10) / 10 }
  }
}

export function useHealth(studentId: string | null) {
  const { mode } = useDemoState()
  const demo = mode !== "account"
  const [state, setState] = useState<HealthState>(EMPTY)
  const [loaded, setLoaded] = useState(false)
  const day = today()

  useEffect(() => {
    if (!studentId) return
    let alive = true
    if (demo) {
      const sync = () => {
        const s = readDemo(studentId)
        setState({ ...s, logs: s.logs.filter((l) => l.day === today()) })
        setLoaded(true)
      }
      sync()
      window.addEventListener(EVENT, sync)
      return () => window.removeEventListener(EVENT, sync)
    }
    void fetch(`/api/saude?studentId=${encodeURIComponent(studentId)}&day=${day}`, { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<HealthState>) : null))
      .then((s) => {
        if (!alive) return
        if (s) setState(s)
        setLoaded(true)
      })
      .catch(() => alive && setLoaded(true))
    return () => {
      alive = false
    }
  }, [demo, studentId, day])

  const run = useCallback(
    async (a: Action) => {
      if (!studentId) return false
      if (demo) {
        writeDemo(studentId, applyDemo(readDemo(studentId), a, day))
        return true
      }
      // resposta otimista para o copo; o servidor devolve o estado gravado
      if (a.action === "cup" || a.action === "undo") setState((s) => ({ ...applyDemo(s, a, day) }))
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      const r = await postJson<HealthState>("/api/saude", { ...a, studentId, day, tz }).catch(() => null)
      if (r?.ok) setState(r.data)
      return !!r?.ok
    },
    [demo, studentId, day],
  )

  const drank = state.logs.reduce((n, l) => n + l.ml, 0)
  return { ...state, loaded, drank, run }
}

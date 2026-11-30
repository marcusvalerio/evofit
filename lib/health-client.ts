"use client"
import { useCallback, useEffect, useState } from "react"
import { useDemoState } from "./store"
import { postJson } from "./account-client"
import type { HealthState } from "./health"

/*
 * Peso. Na demonstração fica no localStorage (por aluno); com conta, em /api/saude.
 * O aluno registra; o personal só define o peso alvo.
 */

const KEY = (studentId: string) => `evofit:demo-saude:${studentId}`
const EMPTY: HealthState = { weights: [], target: null }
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

type Action = { action: "weight"; kg: number } | { action: "target"; kg: number | null }

function applyDemo(s: HealthState, a: Action): HealthState {
  switch (a.action) {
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

  useEffect(() => {
    if (!studentId) return
    let alive = true
    if (demo) {
      const sync = () => {
        setState(readDemo(studentId))
        setLoaded(true)
      }
      sync()
      window.addEventListener(EVENT, sync)
      return () => window.removeEventListener(EVENT, sync)
    }
    void fetch(`/api/saude?studentId=${encodeURIComponent(studentId)}`, { credentials: "same-origin", cache: "no-store" })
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
  }, [demo, studentId])

  const run = useCallback(
    async (a: Action) => {
      if (!studentId) return false
      if (demo) {
        writeDemo(studentId, applyDemo(readDemo(studentId), a))
        return true
      }
      const r = await postJson<HealthState>("/api/saude", { ...a, studentId }).catch(() => null)
      if (r?.ok) setState(r.data)
      return !!r?.ok
    },
    [demo, studentId],
  )

  return { ...state, loaded, run }
}

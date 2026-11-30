"use client"
import { useEffect, useState } from "react"
import { MARK_SHAPES, WORDMARK } from "@/lib/brand-mark"

/*
 * Abertura do app: uma vez por abertura (sessionStorage), só em /aluno, /studio e /admin.
 * O script em app/layout.tsx decide antes da pintura e marca <html data-splash="on">; sem a
 * marca, isto não aparece (landing, navegação interna, recarga na mesma aba).
 * Fica por cima enquanto o app carrega por baixo e sai sozinha; toque pula.
 */

const MARK_D = MARK_SHAPES.match(/d="([^"]+)"/)![1]

export function Splash() {
  const [gone, setGone] = useState(false)
  useEffect(() => {
    const html = document.documentElement
    if (html.dataset.splash !== "on") return // o CSS já a esconde
    const t = window.setTimeout(() => {
      html.dataset.splash = "off"
      setGone(true)
    }, 1600)
    return () => window.clearTimeout(t)
  }, [])
  if (gone) return null
  const skip = () => {
    document.documentElement.dataset.splash = "skip"
    window.setTimeout(() => {
      document.documentElement.dataset.splash = "off"
      setGone(true)
    }, 180)
  }
  return (
    <div className="evo-splash" aria-hidden onPointerDown={skip}>
      <div className="evo-splash-row">
        <svg className="evo-splash-mark" viewBox="0 0 100 100">
          <defs>
            <clipPath id="spl-clip">
              <path d={MARK_D} />
            </clipPath>
            <filter id="spl-blur" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="9" />
            </filter>
          </defs>
          <g clipPath="url(#spl-clip)">
            <rect width="100" height="100" fill="#46B8BA" />
            <g filter="url(#spl-blur)">
              <circle className="a1" cx="18" cy="30" r="30" fill="#B6F7FD" />
              <circle className="a2" cx="86" cy="28" r="26" fill="#2F7F81" />
              <circle className="a3" cx="30" cy="92" r="26" fill="#F1FF93" />
            </g>
          </g>
        </svg>
        <svg className="evo-splash-word" viewBox={WORDMARK.viewBox}>
          <path d={WORDMARK.d} fill="currentColor" />
        </svg>
      </div>
    </div>
  )
}

"use client"
import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react"
import type { MedalLevel } from "@/lib/medals"
import { MEDAL_GLYPH, MEDAL_MARK, MEDAL_METAL, MEDAL_RINGS } from "@/lib/medal-look"

const [H0, H1, H2, H3] = MEDAL_RINGS
const SPARKS: [number, number, number][] = [
  [24, 22, 0],
  [70, 30, 0.9],
  [62, 72, 1.7],
]
const star = (x: number, y: number) => `M${x} ${y - 4}L${x + 0.9} ${y - 0.9}L${x + 4} ${y}L${x + 0.9} ${y + 0.9}L${x} ${y + 4}L${x - 0.9} ${y + 0.9}L${x - 4} ${y}L${x - 0.9} ${y - 0.9}Z`

/** Desenho da medalha: aro chanfrado, face côncava, glifo em baixo-relevo, reflexo e brilhos. */
export function MedalArt({ level, locked = false, side = "front", small = false }: { level: MedalLevel; locked?: boolean; side?: "front" | "back"; small?: boolean }) {
  const m = MEDAL_METAL[locked ? "locked" : level]
  const id = useId().replace(/:/g, "")
  const back = side === "back"
  return (
    <svg viewBox="0 0 96 96" aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}o`} x1=".2" y1="0" x2=".8" y2="1">
          <stop offset="0" stopColor={m.hi} />
          <stop offset=".3" stopColor={m.a} />
          <stop offset=".62" stopColor={m.b} />
          <stop offset="1" stopColor={m.dk} />
        </linearGradient>
        <linearGradient id={`${id}i`} x1=".2" y1="0" x2=".8" y2="1">
          <stop offset="0" stopColor={m.dk} />
          <stop offset=".45" stopColor={m.c} />
          <stop offset="1" stopColor={m.hi} />
        </linearGradient>
        <linearGradient id={`${id}f`} x1=".1" y1="0" x2=".9" y2="1">
          <stop offset="0" stopColor={m.a} />
          <stop offset=".5" stopColor={m.b} />
          <stop offset="1" stopColor={m.c} />
        </linearGradient>
        <radialGradient id={`${id}cv`} cx=".5" cy=".38" r=".62">
          <stop offset="0" stopColor={m.dk} stopOpacity={back ? 0.32 : 0.22} />
          <stop offset=".55" stopColor={m.dk} stopOpacity="0" />
          <stop offset=".85" stopColor={m.hi} stopOpacity={locked ? 0 : 0.12} />
          <stop offset="1" stopColor={m.dk} stopOpacity=".25" />
        </radialGradient>
        <radialGradient id={`${id}h`} cx=".32" cy=".2" r=".45">
          <stop offset="0" stopColor={m.hi} stopOpacity={locked ? 0 : 0.55} />
          <stop offset="1" stopColor={m.hi} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={m.sh} stopOpacity="0" />
          <stop offset=".45" stopColor={m.sh} stopOpacity="0" />
          <stop offset=".5" stopColor={m.sh} stopOpacity=".75" />
          <stop offset=".56" stopColor={m.sh} stopOpacity="0" />
          <stop offset=".7" stopColor={m.sh} stopOpacity=".25" />
          <stop offset="1" stopColor={m.sh} stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <path d={H0} />
        </clipPath>
      </defs>
      <path d={H0} fill={`url(#${id}o)`} />
      <path d={H0} fill="none" stroke={m.hi} strokeOpacity={locked ? 0.15 : 0.7} strokeWidth=".8" transform="translate(0 .3)" />
      <path d={H1} fill={`url(#${id}i)`} />
      <path d={H2} fill={`url(#${id}f)`} />
      <path d={H2} fill={`url(#${id}cv)`} />
      <path d={H3} fill="none" stroke={m.dk} strokeOpacity=".28" strokeWidth=".7" />
      <path d={H2} fill={`url(#${id}h)`} />
      {back ? (
        <g transform="translate(41.5 17) scale(.13)">
          <path d={MEDAL_MARK} fill={m.dk} opacity=".55" transform="translate(-4 -5)" />
          <path d={MEDAL_MARK} fill={m.hi} opacity=".7" transform="translate(4 6)" />
          <path d={MEDAL_MARK} fill={`url(#${id}f)`} />
        </g>
      ) : (
        <g transform="translate(30 30) scale(1.5)" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={small ? 2.2 : 1.5}>
          <path d={MEDAL_GLYPH[level]} stroke={m.dk} strokeOpacity=".55" transform="translate(-.45 -.55)" />
          <path d={MEDAL_GLYPH[level]} stroke={m.hi} strokeOpacity={locked ? 0.25 : 0.85} transform="translate(.45 .6)" />
          <path d={MEDAL_GLYPH[level]} stroke={m.ink} />
        </g>
      )}
      {!locked && (
        <g clipPath={`url(#${id}c)`} style={{ mixBlendMode: "screen" }}>
          <g className="medal-spec">
            <rect className="medal-sweep" x="-40" y="-20" width="70" height="136" fill={`url(#${id}s)`} />
          </g>
        </g>
      )}
      {!locked && !small && SPARKS.map(([x, y, dl]) => <path key={x} className="medal-tw" style={{ "--d": `${dl}s` } as CSSProperties} d={star(x, y)} fill={m.spark} />)}
    </svg>
  )
}

/** Medalha estática (frente) com sombra no chão. Até 40 px: sem brilhos e glifo mais grosso. */
export function HexMedal({ level, size = 96, locked = false, className, label }: { level: MedalLevel; size?: number; locked?: boolean; className?: string; label?: string }) {
  return (
    <span
      className={["medal", locked && "locked", className].filter(Boolean).join(" ")}
      style={{ "--s": `${size}px` } as CSSProperties}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span className="medal-shadow" />
      <span className="medal-face">
        <MedalArt level={level} locked={locked} small={size <= 40} />
      </span>
    </span>
  )
}

/** Medalha que vira (aria-pressed) e mostra o verso; inclina seguindo o dedo (até 8°). */
export function FlipMedal({ level, locked = false, size = 132, label, children }: { level: MedalLevel; locked?: boolean; size?: number; label: string; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const raf = useRef(0)
  const [on, setOn] = useState(false)
  const set = (rx: number, ry: number, live: boolean) => {
    const b = ref.current
    if (!b) return
    b.classList.toggle("live", live)
    b.style.setProperty("--rx", `${rx.toFixed(2)}deg`)
    b.style.setProperty("--ry", `${ry.toFixed(2)}deg`)
    b.style.setProperty("--shx", `${(ry * -3).toFixed(1)}px`)
  }
  const reset = () => {
    ref.current?.classList.remove("press")
    set(0, 0, false)
  }
  const ink = MEDAL_METAL[locked ? "locked" : level].text
  return (
    <button
      ref={ref}
      type="button"
      className={locked ? "medal medal-btn locked" : "medal medal-btn"}
      style={{ "--s": `${size}px`, "--ink": ink } as CSSProperties}
      aria-pressed={on}
      aria-label={`${label}. ${on ? "Mostrar frente" : "Mostrar verso"}`}
      onClick={() => setOn((v) => !v)}
      onPointerDown={() => ref.current?.classList.add("press")}
      onPointerUp={() => ref.current?.classList.remove("press")}
      onPointerCancel={reset}
      onPointerLeave={reset}
      onPointerMove={(e) => {
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
        const r = e.currentTarget.getBoundingClientRect()
        const px = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5))
        const py = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5))
        cancelAnimationFrame(raf.current)
        raf.current = requestAnimationFrame(() => set(-py * 16, px * 16, true))
      }}
    >
      <span className="medal-shadow" />
      <span className="medal-tilt">
        <span className="medal-flip">
          <span className="medal-side medal-front">
            <MedalArt level={level} locked={locked} small={size <= 40} />
          </span>
          <span className="medal-side medal-back">
            <MedalArt level={level} locked={locked} side="back" />
            <span className="medal-bt">{children}</span>
          </span>
        </span>
      </span>
    </button>
  )
}

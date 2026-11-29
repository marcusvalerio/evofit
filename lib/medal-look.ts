import type { MedalLevel } from "./medals"

/** Cores e desenhos da medalha em hexágono (Design System · Medalhas). */
export const MEDAL_LOOK: Record<MedalLevel, { a: string; b: string; c: string; edge: string; ink: string }> = {
  bronze: { a: "#F6D3BC", b: "#D08A5E", c: "#9A5534", edge: "#8C4A2A", ink: "#5E2E16" },
  prata: { a: "#FFFFFF", b: "#C9D2D4", c: "#8E9A9D", edge: "#6F7B7E", ink: "#3F4A4D" },
  ouro: { a: "#FFF4C4", b: "#E6B422", c: "#B8860B", edge: "#8A6400", ink: "#5C4300" },
  absoluto: { a: "#2F3A3D", b: "#0F1C1F", c: "#46B8BA", edge: "#0F1C1F", ink: "#F1FF93" },
}
export const MEDAL_GLYPH: Record<MedalLevel, string> = {
  bronze: "m5 12.5 4.5 4.5L19 7.5",
  prata: "M12 3.5c.9 3.6 5.5 5.6 5.5 10.2a5.5 5.5 0 0 1-11 0c0-2.8 1.8-3.9 1.8-5.6 1.9.9 2.7 2.8 2.7 2.8s1-3.3 1-7.4Z",
  ouro: "M7.5 4h9v5a4.5 4.5 0 0 1-9 0ZM7.5 6H5v.8A3.2 3.2 0 0 0 7.9 10M16.5 6H19v.8a3.2 3.2 0 0 1-2.9 3.2M12 13.5V17M8.5 20h7M9.5 20l.5-3h4l.5 3",
  absoluto: "M8.5 3 11 8.6M15.5 3 13 8.6M12 9a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z",
}
export const MEDAL_HEX = "M48 6 84 27v42L48 90 12 69V27Z"
export const MEDAL_INNER = "M48 14 77 31v34L48 82 19 65V31Z"
/** Marca evofit (para o verso da medalha), viewBox 0 0 100 100. */
export const MEDAL_MARK =
  "M21.97 14.55A7.30 7.30 0 0 1 27.66 11.82L72.34 11.82A7.30 7.30 0 0 1 78.03 14.55L98.39 39.90A7.30 7.30 0 0 1 100.00 44.47L100.00 80.88A7.30 7.30 0 0 1 92.70 88.18L67.24 88.18A7.30 7.30 0 0 1 60.02 81.95L54.71 46.43A4.76 4.76 0 0 0 50.00 42.36L50.00 42.36A4.76 4.76 0 0 0 45.29 46.43L39.98 81.95A7.30 7.30 0 0 1 32.76 88.18L7.30 88.18A7.30 7.30 0 0 1 0.00 80.88L0.00 44.47A7.30 7.30 0 0 1 1.61 39.90Z"

/** Hexágono do DS com cantos arredondados (mesma geometria de MEDAL_HEX, raio nos vértices). */
export function roundedHex(cx: number, cy: number, R: number, r: number) {
  const p: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    const a = ((-90 + 60 * i) * Math.PI) / 180
    p.push([cx + R * Math.cos(a), cy + R * Math.sin(a)])
  }
  let d = ""
  for (let i = 0; i < 6; i++) {
    const P = p[i]
    const toward = (Q: [number, number]) => {
      const dx = Q[0] - P[0]
      const dy = Q[1] - P[1]
      const l = Math.hypot(dx, dy)
      return [P[0] + (dx / l) * r, P[1] + (dy / l) * r]
    }
    const s = toward(p[(i + 5) % 6])
    const e = toward(p[(i + 1) % 6])
    d += `${i ? "L" : "M"}${s[0].toFixed(2)} ${s[1].toFixed(2)}Q${P[0].toFixed(2)} ${P[1].toFixed(2)} ${e[0].toFixed(2)} ${e[1].toFixed(2)}`
  }
  return d + "Z"
}
/** Aro, chanfro, face e filete da face. */
export const MEDAL_RINGS = [roundedHex(48, 48, 44, 7), roundedHex(48, 48, 39.5, 5.5), roundedHex(48, 48, 35, 4.5), roundedHex(48, 48, 32.5, 4)] as const

/** Metal com volume: hi (luz), a/b (corpo), c (sombra), dk (fundo do chanfro), ink (gravação), sh (especular), text (texto do verso). */
export interface MedalMetal { hi: string; a: string; b: string; c: string; dk: string; ink: string; sh: string; spark: string; text: string }
export const MEDAL_METAL: Record<MedalLevel | "locked", MedalMetal> = {
  bronze: { hi: "#FFE6D2", a: "#F2C3A1", b: "#D08A5E", c: "#9A5534", dk: "#5E2E16", ink: "#6B3519", sh: "#fff3e8", spark: "#fff1e0", text: "#4a220f" },
  prata: { hi: "#FFFFFF", a: "#EEF2F3", b: "#C9D2D4", c: "#8E9A9D", dk: "#4F5B5E", ink: "#46525A", sh: "#ffffff", spark: "#ffffff", text: "#2a3437" },
  ouro: { hi: "#FFF9DC", a: "#FFE58A", b: "#E6B422", c: "#B8860B", dk: "#6E4F00", ink: "#6A4C00", sh: "#fffbe6", spark: "#fff7cc", text: "#4a3600" },
  absoluto: { hi: "#9AD8D6", a: "#2C4A4F", b: "#16292D", c: "#0F1C1F", dk: "#060d0f", ink: "#46B8BA", sh: "#bff3f0", spark: "#d9fffb", text: "#d9fffb" },
  locked: { hi: "#8A9395", a: "#6B7477", b: "#555E61", c: "#41494B", dk: "#2a3032", ink: "#2f3638", sh: "#000000", spark: "#000000", text: "#eef1f1" },
}

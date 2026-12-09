import path from "node:path"
import sharp from "sharp"
import { MARK_SHAPES, WORDMARK } from "./brand-mark"
import { catalogExercise } from "./catalog"

/**
 * Animação com a marca evofit gerada a partir dos dois quadros do catálogo (posição inicial → final, com
 * transição suave). Gerada sob demanda e guardada em cache pela CDN — nada é armazenado no repositório.
 */
export type AnimFormat = "gif" | "webp"

const W = 480
const H = 320
const BAR = 60
const ROOT = process.cwd()
/** Fontes do DS (OFL): DM Sans para o nome do exercício, Onest para rótulos. */
const FONTS = path.join(ROOT, "lib/fonts")
const IMG = path.join(ROOT, "public/exercises/img")

const C = { navy: "#0F1C1F", petroleo: "#2F7F81", agua: "#46B8BA", aguaClara: "#9AD8D6", menta: "#DCEDEC" }

/** Cinza → navy (sombras) … menta (luzes). */
const DUO_SHADOW = [15, 28, 31]
const DUO_LIGHT = [220, 237, 236]
function duotone(gray: Buffer) {
  const out = Buffer.alloc(gray.length * 3)
  for (let i = 0; i < gray.length; i++)
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(DUO_SHADOW[c] + ((DUO_LIGHT[c] - DUO_SHADOW[c]) * gray[i]) / 255)
  return out
}

/** Marca atual: símbolo V (MARK_SHAPES) + nome (WORDMARK, Unbounded 800 em path), nunca texto em fonte. */
const MARK_PX = 22
const WORD_H = 15
const WORD_W = Math.round((WORD_H * 3826) / 854)
const MARK = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${MARK_PX}" height="${MARK_PX}" viewBox="0 0 100 100"><g fill="${C.agua}">${MARK_SHAPES}</g></svg>`)
const WORD = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WORD_W}" height="${WORD_H}" viewBox="${WORDMARK.viewBox}"><path fill="${C.menta}" d="${WORDMARK.d}"/></svg>`)

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

type Font = { file: string; family: string }
const NAME_FONT: Font = { file: "DMSans-Bold.ttf", family: "DM Sans Bold" }
const LABEL_FONT: Font = { file: "Onest-SemiBold.ttf", family: "Onest SemiBold" }

function text(markup: string, font: Font, size: number, color: string) {
  return sharp({
    text: { text: `<span foreground="${color}" size="${Math.round(size * 1024)}">${markup}</span>`, fontfile: path.join(FONTS, font.file), font: font.family, rgba: true, dpi: 72 },
  })
    .png()
    .toBuffer({ resolveWithObject: true })
}

/** Nome do exercício reduzido até caber na barra (fonte menor e, se preciso, reticências). */
async function fittedName(name: string, maxWidth: number) {
  for (const size of [17, 16, 15, 14]) {
    const r = await text(escape(name), NAME_FONT, size, C.menta)
    if (r.info.width <= maxWidth) return r
  }
  let cut = name
  while (cut.length > 8) {
    cut = cut.slice(0, -1).trimEnd()
    const r = await text(`${escape(cut)}…`, NAME_FONT, 14, C.menta)
    if (r.info.width <= maxWidth) return r
  }
  return text(escape(cut), NAME_FONT, 14, C.menta)
}

async function pill(label: string, bg: string, fg: string) {
  const t = await text(`<b>${label}</b>`, LABEL_FONT, 11, fg)
  const w = t.info.width + 16
  const h = 20
  const shape = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="10" fill="${bg}"/></svg>`)
  return sharp(shape)
    .composite([{ input: t.data, left: 8, top: Math.max(0, Math.round((h - t.info.height) / 2)) }])
    .png()
    .toBuffer()
}

export function canAnimate(id: string) {
  return (catalogExercise(id)?.frames ?? 0) >= 2
}

export async function renderExerciseAnimation(id: string, format: AnimFormat): Promise<Buffer | null> {
  const ex = catalogExercise(id)
  if (!ex || ex.frames < 2) return null

  // Duotone da marca: sombras em navy, luzes em menta — o acervo fica coeso com a interface.
  const [a, b] = await Promise.all(
    [0, 1].map((i) =>
      sharp(path.join(IMG, `${id}-${i}.webp`))
        .resize(W, H, { fit: "cover" })
        .removeAlpha()
        .grayscale()
        .linear(1.12, -12)
        .raw()
        .toBuffer()
        .then(duotone),
    ),
  )
  const blend = (t: number) => {
    const o = Buffer.alloc(a.length)
    for (let i = 0; i < a.length; i++) o[i] = Math.round(a[i] * (1 - t) + b[i] * t)
    return o
  }

  const [sub, start, end] = await Promise.all([
    text("BIBLIOTECA", LABEL_FONT, 10, C.aguaClara),
    pill("INÍCIO", C.petroleo, C.menta),
    pill("FIM", C.agua, C.navy),
  ])
  const brandW = MARK_PX + 6 + WORD_W
  const name = await fittedName(ex.name, W - 28 - brandW - 16)

  const chrome = [
    { input: sub.data, left: 14, top: H + 12 },
    { input: name.data, left: 14, top: H + 27 },
    { input: MARK, left: W - 14 - brandW, top: H + Math.round((BAR - MARK_PX) / 2) },
    { input: WORD, left: W - 14 - WORD_W, top: H + Math.round((BAR - WORD_H) / 2) + 2 },
  ]
  const frame = (raw: Buffer, label: Buffer | null) =>
    sharp({ create: { width: W, height: H + BAR, channels: 3, background: C.navy } })
      .composite([{ input: raw, raw: { width: W, height: H, channels: 3 }, left: 0, top: 0 }, ...(label ? [{ input: label, left: 10, top: 10 }] : []), ...chrome])
      .removeAlpha()
      .raw()
      .toBuffer()

  // início (pausa) → transição → fim (pausa) → transição de volta
  const plan: [Buffer, Buffer | null, number][] = [
    [a, start, 900],
    [blend(0.33), null, 90],
    [blend(0.66), null, 90],
    [b, end, 900],
    [blend(0.66), null, 90],
    [blend(0.33), null, 90],
  ]
  const frames = await Promise.all(plan.map(([raw, label]) => frame(raw, label)))
  const delay = plan.map((p) => p[2])
  const img = sharp(Buffer.concat(frames), { raw: { width: W, height: (H + BAR) * frames.length, channels: 3, pageHeight: H + BAR } })
  return format === "gif" ? img.gif({ delay, loop: 0, effort: 7, colours: 96, dither: 0.5 }).toBuffer() : img.webp({ delay, loop: 0, quality: 72, effort: 4 }).toBuffer()
}

export const ANIM_SIZE = { width: W, height: H + BAR }

/** Nome de arquivo amigável: evofit-agachamento-com-barra.gif */
export function animFileName(id: string, format: AnimFormat) {
  const ex = catalogExercise(id)
  const slug = (ex?.name ?? id)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
  return `evofit-${slug || "exercicio"}.${format}`
}

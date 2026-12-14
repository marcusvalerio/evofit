/**
 * Gera public/brand/evofit-email.png: símbolo (MARK_SHAPES) + nome (WORDMARK em path) para o topo dos e-mails.
 * E-mail não renderiza SVG nem fontes da marca de forma confiável, então a marca vai como imagem.
 * Uso: npx tsx scripts/brand-email-logo.ts
 */
import { mkdirSync } from "node:fs"
import sharp from "sharp"
import { MARK_SHAPES, WORDMARK } from "../lib/brand-mark"

const SCALE = 2
const H = 28
const WORD_H = 20
const WORD_W = (WORD_H * 3826) / 854
const W = Math.ceil(H + 8 + WORD_W)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}">
  <svg x="0" y="0" width="${H}" height="${H}" viewBox="0 0 100 100"><g fill="#46B8BA">${MARK_SHAPES}</g></svg>
  <svg x="${H + 8}" y="${(H - WORD_H) / 2 + 1}" width="${WORD_W}" height="${WORD_H}" viewBox="${WORDMARK.viewBox}"><path fill="#0F1C1F" d="${WORDMARK.d}"/></svg>
</svg>`

mkdirSync("public/brand", { recursive: true })
sharp(Buffer.from(svg)).png().toFile("public/brand/evofit-email.png").then((i) => console.log(`public/brand/evofit-email.png ${i.width}x${i.height} (exibir em ${W}x${H})`))

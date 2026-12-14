/**
 * Gera uma vez as animações dos exercícios (marca atual, ANIM_VERSION do catálogo) em public/anim/v<N>/.
 * Na Cloudflare elas são servidas como arquivos estáticos; nada é gerado na hora.
 * Uso: npx tsx scripts/build-animations.ts
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import INDEX from "../lib/exercise-index.json"
import { ANIM_VERSION } from "../lib/catalog"
import { animFileName, canAnimate, renderExerciseAnimation } from "../lib/gif"

const OUT = path.join(process.cwd(), "public/anim", `v${ANIM_VERSION}`)
fs.mkdirSync(OUT, { recursive: true })
const ids = (INDEX as { id: string }[]).map((e) => e.id).filter(canAnimate)
let done = 0
async function one(id: string) {
  for (const f of ["gif", "webp"] as const) {
    const file = path.join(OUT, `${id}.${f}`)
    if (fs.existsSync(file)) continue
    const buf = await renderExerciseAnimation(id, f)
    if (!buf) continue
    fs.writeFileSync(file, buf)
    // GIF sai grande do sharp (~550 KB); o gifsicle reduz para ~140 KB sem perda visível.
    if (f === "gif") try { execFileSync("gifsicle", ["-O3", "--lossy=100", "--colors", "96", "-b", file]) } catch { console.warn("gifsicle ausente: GIF sem compressão") }
  }
  if (++done % 100 === 0) console.log(done, "/", ids.length)
}
async function main() {
  const q = [...ids]
  await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) await one(q.shift()!) }))
  // Nome amigável para o download (o Worker usa no Content-Disposition).
  const names = Object.fromEntries(ids.map((id) => [id, animFileName(id, "gif").replace(/\.gif$/, "")]))
  fs.writeFileSync(path.join(process.cwd(), "cloudflare/anim-names.json"), JSON.stringify(names))
  console.log("pronto:", ids.length, "exercícios")
}
main()

import { ANIM_VERSION } from "@/lib/catalog"

/**
 * As animações são geradas antes, uma vez (scripts/build-animations.ts), em public/anim/v<N>/.
 * Na Cloudflare o Worker (cloudflare/entry.mjs) atende este endereço direto do KV, com o nome
 * amigável no download; aqui fica só o caminho de reserva, que aponta para o arquivo estático.
 */
export function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return ctx.params.then(({ id }) => {
    const url = new URL(req.url)
    const format = url.searchParams.get("f") === "webp" ? "webp" : "gif"
    return Response.redirect(new URL(`/anim/v${ANIM_VERSION}/${encodeURIComponent(id)}.${format}`, url), 302)
  })
}

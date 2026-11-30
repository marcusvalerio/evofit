import { throttle } from "@/lib/server/auth"
import { assertSameOrigin, clientIp, handle, json, readJson, requireAccount } from "@/lib/server/http"
import { decideLink } from "@/lib/server/link"
import { HttpError } from "@/lib/server/workspace"

/** O aluno aceita ou recusa o pedido de vínculo. */
export const POST = handle(async (req, ctx) => {
  assertSameOrigin(req)
  const a = await requireAccount()
  const { id } = await ctx.params
  const body = await readJson(req, 1024)
  if (!(await throttle(`link:${a.userId}`, 10, 15)) || !(await throttle(`link-ip:${clientIp(req)}`, 30, 15))) throw new HttpError(429, "Muitas tentativas. Aguarde alguns minutos.")
  if (typeof body.accept !== "boolean") throw new HttpError(400, "Ação inválida.")
  return json(await decideLink(a, id, body.accept))
})

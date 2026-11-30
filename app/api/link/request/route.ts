import { throttle } from "@/lib/server/auth"
import { assertSameOrigin, clientIp, handle, json, readJson, requireAccount } from "@/lib/server/http"
import { requestLink } from "@/lib/server/link"
import { HttpError } from "@/lib/server/workspace"

/** Personal convida pelo e-mail. A resposta é sempre a mesma: não revela se a conta existe. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const a = await requireAccount()
  const body = await readJson(req, 1024)
  if (!(await throttle(`linkreq-ip:${clientIp(req)}`, 20, 60))) throw new HttpError(429, "Muitas tentativas. Aguarde alguns minutos.")
  return json(await requestLink(a, body.email))
})

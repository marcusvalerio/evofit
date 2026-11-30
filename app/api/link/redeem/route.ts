import { throttle } from "@/lib/server/auth"
import { assertSameOrigin, clientIp, handle, json, readJson, requireAccount } from "@/lib/server/http"
import { redeemLinkCode } from "@/lib/server/link"
import { HttpError } from "@/lib/server/workspace"

/** Personal digita o código de 6 dígitos que o aluno gerou no Perfil. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const a = await requireAccount()
  const body = await readJson(req, 1024)
  if (!(await throttle(`linkcode-ip:${clientIp(req)}`, 10, 15))) throw new HttpError(429, "Muitas tentativas. Aguarde alguns minutos.")
  return json(await redeemLinkCode(a, body.code))
})

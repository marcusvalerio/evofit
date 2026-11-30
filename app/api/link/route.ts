import { throttle } from "@/lib/server/auth"
import { assertSameOrigin, clientIp, handle, json, readJson, requireAccount } from "@/lib/server/http"
import { createLinkCode, linkStatus, unlink } from "@/lib/server/link"
import { HttpError } from "@/lib/server/workspace"

/** Vínculo com personal visto pelo aluno: pedidos pendentes ou o personal atual. */
export const GET = handle(async () => json(await linkStatus(await requireAccount())))

/** Gera o código de 6 dígitos ou desvincula do personal. */
export const POST = handle(async (req) => {
  assertSameOrigin(req)
  const a = await requireAccount()
  const body = await readJson(req, 1024)
  if (!(await throttle(`link:${a.userId}`, 10, 15)) || !(await throttle(`link-ip:${clientIp(req)}`, 30, 15))) throw new HttpError(429, "Muitas tentativas. Aguarde alguns minutos.")
  if (body.action === "code") return json(await createLinkCode(a))
  if (body.action === "unlink") return json(await unlink(a))
  throw new HttpError(400, "Ação inválida.")
})

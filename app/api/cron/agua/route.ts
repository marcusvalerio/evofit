import { waterReminders } from "@/lib/server/health"
import { handle, json } from "@/lib/server/http"
import { HttpError } from "@/lib/server/workspace"

/** Rodado de hora em hora pelo GitHub Actions (.github/workflows/lembrete-agua.yml): lembrete de água por push. Protegido por CRON_SECRET. */
export const GET = handle(async (req) => {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "Não autorizado.")
  return json(await waterReminders())
})

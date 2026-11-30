import { waterReminders } from "@/lib/server/health"
import { handle, json } from "@/lib/server/http"
import { HttpError } from "@/lib/server/workspace"

/** Rodado 1x por dia em cada horário fixo (9h, 11h, 14h, 16h, 19h de São Paulo) pelo Vercel Cron (vercel.json): lembrete de água por push. Protegido por CRON_SECRET. */
export const GET = handle(async (req) => {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "Não autorizado.")
  return json(await waterReminders())
})

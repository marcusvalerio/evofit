// Entrada do Worker do EVOFIT na Cloudflare. Os estáticos (.open-next/assets) ficam no KV
// ASSETS_KV em pacotes (ver upload-assets.py); aqui são servidos antes do Next, como o binding
// de assets faria, e o mesmo leitor substitui env.ASSETS para o OpenNext.
import next from "../.open-next/worker.js";
import manifest from "./assets-manifest.json";
import animNames from "./anim-names.json";

const ANIM_VERSION = "4"; // igual a ANIM_VERSION em lib/catalog.ts
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "../.open-next/worker.js";

function resolve(path) {
  if (manifest[path]) return path;
  const idx = path.endsWith("/") ? path + "index.html" : path + "/index.html";
  if (manifest[idx]) return idx;
  if (manifest[path + ".html"]) return path + ".html";
  return null;
}

async function serve(req, kv) {
  if (req.method !== "GET" && req.method !== "HEAD") return null;
  const url = new URL(req.url);
  let path;
  try { path = resolve(decodeURIComponent(url.pathname)); } catch { return null; }
  if (!path) return null;
  const [key, off, len, type] = manifest[path];
  // cacheTtl: a borda da Cloudflare guarda a leitura, poupando o limite diário do KV.
  const pack = await kv.get(key, { type: "arrayBuffer", cacheTtl: 86400 });
  if (!pack) return null;
  const immutable = path.startsWith("/_next/static/");
  return new Response(req.method === "HEAD" ? null : pack.slice(off, off + len), {
    headers: {
      "content-type": type,
      "cache-control": immutable ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate",
    },
  });
}

// /api/gif/<id>?v=N[&f=webp][&download]: animações geradas antes (scripts/build-animations.ts)
// em /anim/vN/, servidas do KV sem gerar nada na hora. Mesmo endereço de antes.
async function animation(req, kv) {
  const url = new URL(req.url);
  const m = url.pathname.match(/^\/api\/gif\/([^/]+)$/);
  if (!m || (req.method !== "GET" && req.method !== "HEAD")) return null;
  let id;
  try { id = decodeURIComponent(m[1]); } catch { return null; }
  const fmt = url.searchParams.get("f") === "webp" ? "webp" : "gif";
  const v = /^\d+$/.test(url.searchParams.get("v") ?? "") ? url.searchParams.get("v") : ANIM_VERSION;
  const res = await serve(new Request(new URL(`/anim/v${v}/${encodeURIComponent(id)}.${fmt}`, req.url), req), kv)
    ?? await serve(new Request(new URL(`/anim/v${ANIM_VERSION}/${encodeURIComponent(id)}.${fmt}`, req.url), req), kv);
  if (!res) return new Response("Exercício sem animação disponível.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const h = new Headers(res.headers);
  h.set("cache-control", "public, max-age=31536000, immutable");
  if (url.searchParams.has("download")) h.set("content-disposition", `attachment; filename="${animNames[id] ?? "evofit-exercicio"}.${fmt}"`);
  return new Response(res.body, { headers: h });
}

const worker = {
  async scheduled(event, env, ctx) {
    // Agendamentos que rodavam na Vercel (vercel.json), num gatilho só: 13h UTC = resumo diário,
    // os demais horários = lembrete de água.
    const route = new Date(event.scheduledTime).getUTCHours() === 13 ? "/api/cron/diario" : "/api/cron/agua";
    const req = new Request(new URL(route, env.SITE_URL ?? "https://evofit.contatomarcusjr.workers.dev"), {
      headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    });
    const res = await worker.fetch(req, env, ctx);
    console.log("cron", event.cron, route, res.status);
  },

  async fetch(req, env, ctx) {
    // Banco (Neon) via Hyperdrive: o código lê DATABASE_URL de process.env.
    if (env.HYPERDRIVE) process.env.DATABASE_URL = env.HYPERDRIVE.connectionString;
    const anim = await animation(req, env.ASSETS_KV);
    if (anim) return anim;
    const hit = await serve(req, env.ASSETS_KV);
    if (hit) return hit;
    const assets = { fetch: async (r) => (await serve(new Request(r), env.ASSETS_KV)) ?? new Response("Not found", { status: 404 }) };
    const res = await next.fetch(req, { ...env, ASSETS: assets }, ctx);
    // Os rewrites "/" e "/personal" do next.config apontam para estáticos, que o OpenNext não
    // alcança: quando o Next responde 404 neles, serve a landing correspondente.
    const p = new URL(req.url).pathname;
    if (res.status === 404 && (p === "/" || p === "/personal")) {
      const target = p === "/" ? "/landing/index.html" : "/landing/personal/index.html";
      const landing = await serve(new Request(new URL(target, req.url), req), env.ASSETS_KV);
      if (landing) return landing;
    }
    return res;
  },
};

export default worker;

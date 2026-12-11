// Entrada do Worker do EVOFIT na Cloudflare. Os estáticos (.open-next/assets) ficam no KV
// ASSETS_KV em pacotes (ver upload-assets.py); aqui são servidos antes do Next, como o binding
// de assets faria, e o mesmo leitor substitui env.ASSETS para o OpenNext.
import next from "../.open-next/worker.js";
import manifest from "./assets-manifest.json";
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

export default {
  async fetch(req, env, ctx) {
    // Banco (Neon) via Hyperdrive: o código lê DATABASE_URL de process.env.
    if (env.HYPERDRIVE) process.env.DATABASE_URL = env.HYPERDRIVE.connectionString;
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

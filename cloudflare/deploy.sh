#!/usr/bin/env bash
# Publica o EVOFIT na Cloudflare (Worker evofit). Precisa de CLOUDFLARE_API_TOKEN.
set -euo pipefail
cd "$(dirname "$0")/.."
ACC=9a620a69383a678ee6083d70a3429cb3
KV=$(grep -o '"ASSETS_KV", *"id": *"[0-9a-f]*"' wrangler.jsonc | grep -o '[0-9a-f]\{32\}')
export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_VAPID_PUBLIC_KEY=BI-mE7ie-URknbO7A_PSAWADWcm-yhIg8yf5rttmRIoZAzC5UkNnUvP7MtUwgEzWQkywEWq2vY2917Tdmw6Ftmk
npx tsx scripts/build-animations.ts   # gera só o que falta em public/anim
npx opennextjs-cloudflare build
python3 cloudflare/upload-assets.py "$ACC" "$KV"
CLOUDFLARE_ACCOUNT_ID=$ACC npx wrangler deploy

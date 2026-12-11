#!/usr/bin/env bash
# Publica o EVOFIT na Cloudflare (Worker evofit). Precisa de CLOUDFLARE_API_TOKEN.
set -euo pipefail
cd "$(dirname "$0")/.."
ACC=9a620a69383a678ee6083d70a3429cb3
KV=$(python3 -c "import json,re;print(json.loads(re.sub(r'//.*','',open('wrangler.jsonc').read()))['kv_namespaces'][0]['id'])")
export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_VAPID_PUBLIC_KEY=BNYORc8UkrT7lvKsbDYy5jxu_FI-2M2bkcPbgSzXx-F9tFf5udhNZ66lkgfkZM8Sc-7puEX9OdDXxnLNVkKSZ3Y
npx opennextjs-cloudflare build
python3 cloudflare/upload-assets.py "$ACC" "$KV"
CLOUDFLARE_ACCOUNT_ID=$ACC npx wrangler deploy

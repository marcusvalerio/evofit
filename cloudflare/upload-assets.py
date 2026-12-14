# Sobe .open-next/assets para o KV agrupado em pacotes de ~1 MB (o plano grátis do KV permite
# 1.000 gravações por dia e o app tem milhares de arquivos). Gera cloudflare/assets-manifest.json:
# caminho -> [pacote, início, tamanho, tipo]. Pacotes iguais aos já enviados não são regravados.
import os, sys, json, base64, hashlib, mimetypes, urllib.request, urllib.error
ACC, NS = sys.argv[1], sys.argv[2]
root = '.open-next/assets'
API = f'https://api.cloudflare.com/client/v4/accounts/{ACC}/storage/kv/namespaces/{NS}'
HDR = {'authorization': 'Bearer proxy-injected'}
for ext, ct in (('.webp','image/webp'),('.js','text/javascript'),('.mjs','text/javascript'),('.json','application/json'),('.woff2','font/woff2'),('.svg','image/svg+xml'),('.txt','text/plain'),('.map','application/json'),('.webmanifest','application/manifest+json'),('.gif','image/gif')):
    mimetypes.add_type(ct, ext)
files = []
for d, _, fs in os.walk(root):
    for f in fs:
        p = os.path.join(d, f)
        files.append(('/' + os.path.relpath(p, root).replace(os.sep, '/'), p))
files.sort()
# Pacotes separados por pasta de topo: arquivo novo numa pasta não regrava os pacotes das outras.
# As animações (/anim) vão em pacotes maiores, de ~4 MB, para gastar menos gravações.
packs, manifest, groups = [], {}, {}
for rel, p in files:
    groups.setdefault(rel.split('/')[1] if rel.count('/') > 1 else '', []).append((rel, p))
for top, items in sorted(groups.items()):
    limit = 4_000_000 if top == 'anim' else 1_000_000
    cur, size = [], 0
    for rel, p in items:
        n = os.path.getsize(p)
        if cur and size + n > limit:
            packs.append(cur); cur, size = [], 0
        cur.append((rel, p)); size += n
    if cur: packs.append(cur)
blobs = {}
for files_in in packs:
    data, off, entries = bytearray(), 0, []
    for rel, p in files_in:
        b = open(p, 'rb').read()
        ct = mimetypes.guess_type(rel)[0] or 'application/octet-stream'
        if ct.startswith('text/') or ct in ('application/json', 'image/svg+xml'): ct += '; charset=utf-8'
        entries.append((rel, len(data), len(b), ct)); data += b
    key = 'pack:' + hashlib.sha256(data).hexdigest()[:20]
    blobs[key] = bytes(data)
    for rel, o, n, ct in entries: manifest[rel] = [key, o, n, ct]
try:
    old = set(json.load(urllib.request.urlopen(urllib.request.Request(API + '/values/__packs__', headers=HDR))))
except urllib.error.HTTPError:
    old = set()
todo = [k for k in blobs if k not in old]
batch, bsize = [], 0
def flush():
    global batch, bsize
    if not batch: return
    req = urllib.request.Request(API + '/bulk', data=json.dumps(batch).encode(), method='PUT', headers={**HDR, 'content-type': 'application/json'})
    r = json.load(urllib.request.urlopen(req)); assert r['success'], r
    batch, bsize = [], 0
for k in todo:
    batch.append({'key': k, 'value': base64.b64encode(blobs[k]).decode(), 'base64': True}); bsize += len(blobs[k]) * 1.4
    if bsize > 40e6: flush()
batch.append({'key': '__packs__', 'value': json.dumps(sorted(blobs))}); flush()
json.dump(manifest, open('cloudflare/assets-manifest.json', 'w'), separators=(',', ':'))
print(len(manifest), 'arquivos em', len(blobs), 'pacotes,', len(todo), 'enviados')

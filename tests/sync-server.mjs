// The Cluckwise sync server (worker/cluckwise-sync.js) run locally for tests: in-memory KV stores and a
// stand-in GitHub repo. Nothing leaves this computer.
import http from 'node:http';
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import fs from 'node:fs';
// the worker file has no package.json "type", so load a .mjs copy of it
fs.copyFileSync(new URL('../worker/cluckwise-sync.js', import.meta.url), new URL('./.worker-copy.mjs', import.meta.url));
const worker = (await import('./.worker-copy.mjs?' + Date.now())).default;
function kv() {
  const m = new Map();
  return { m,
    async get(k, o) { const v = m.get(k); if (v == null) return null; if (o && o.type === 'arrayBuffer') return v; if (o && o.type === 'stream') return v; return typeof v === 'string' ? v : null; },
    async put(k, v) { m.set(k, v instanceof ArrayBuffer ? v : String(v)); }, async delete(k) { m.delete(k); },
    async list({ prefix, cursor }) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }; } };
}
const repo = new Map(); let n = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, init) => {
  const url = new URL(typeof u === 'string' ? u : u.url);
  if (url.hostname !== 'api.github.com') return realFetch(u, init);
  const m = /^\/repos\/[^/]+\/[^/]+(\/.*)?$/.exec(url.pathname); const rest = m[1] || '';
  const j = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
  if (!rest) return j({ default_branch: 'main' });
  const gm = (init && init.method) || 'GET';
  // deleting a farm: one commit that drops its files (git data API)
  if (rest === '/git/ref/heads/main') return j({ object: { sha: 'c' + n } });
  if (rest.startsWith('/git/commits/') && gm === 'GET') return j({ tree: { sha: 't' + n } });
  if (rest === '/git/trees' && gm === 'POST') { JSON.parse(init.body).tree.forEach(t => { if (t.sha === null) repo.delete(t.path); }); return j({ sha: 't' + (++n) }); }
  if (rest === '/git/commits' && gm === 'POST') return j({ sha: 'c' + (++n) });
  if (rest === '/git/refs/heads/main' && gm === 'PATCH') return j({ ref: 'refs/heads/main' });
  if (rest.startsWith('/git/trees/')) return j({ tree: [...repo.entries()].map(([path, f]) => ({ type: 'blob', path, sha: f.sha, size: f.content.length })) });
  const path = decodeURIComponent(rest.replace(/^\/contents\//, ''));
  const method = (init && init.method) || 'GET';
  if (method === 'GET') { const f = repo.get(path); return f ? j({ sha: f.sha, content: f.content, encoding: 'base64' }) : j({ message: 'Not Found' }, 404); }
  if (method === 'PUT') { const b = JSON.parse(init.body); const f = repo.get(path);
    if (f && b.sha !== f.sha) return j({ message: 'conflict' }, 409); if (f && !b.sha) return j({ message: 'sha missing' }, 422);
    const sha = 'sha' + (++n); repo.set(path, { sha, content: b.content }); return j({ content: { sha } }); }
  return j({}, 405);
};
const env = { GITHUB_TOKEN: 'test', REPO: 'test/cluckwise-data', KEYS: kv(), PHOTOS: kv() };
http.createServer(async (req, res) => {
  if (req.url === '/__reset') { repo.clear(); env.KEYS.m.clear(); env.PHOTOS.m.clear(); res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); res.end('ok'); return; }
  if (req.url === '/__repo') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify([...repo.entries()].map(([p, f]) => ({ path: p, data: JSON.parse(Buffer.from(f.content, 'base64').toString()) })))); return; }
  if (req.url === '/__kv') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ keys: [...env.KEYS.m.keys()], photos: [...env.PHOTOS.m.keys()] })); return; }
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = new Request('http://127.0.0.1:18769' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
  const out = await worker.fetch(r, env, { waitUntil: p => p.catch(() => {}) });
  const h = {}; out.headers.forEach((v, k) => h[k] = v); res.writeHead(out.status, h); res.end(Buffer.from(await out.arrayBuffer()));
}).listen(18769, '127.0.0.1', () => console.log('fake sync server on 18769'));

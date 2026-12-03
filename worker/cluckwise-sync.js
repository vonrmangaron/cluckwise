// Cluckwise sync server — a Cloudflare Worker.
// Keeps each farm's Cluckwise data in step across the manager's devices and the crew's phones,
// and holds problem-report photos. Separate from every other app: its own data repo, its own key store.
//
// Settings in the Cloudflare dashboard (Worker › Settings › Variables and Secrets / Bindings):
//   GITHUB_TOKEN  (Secret)       a GitHub token that can read and write the data repo (Contents: read & write)
//   REPO          (Text)         the private data repo, e.g. vonrmangaron/cluckwise-data
//   KEYS          (KV binding)   farm passwords and signed-in devices
//   PHOTOS        (KV binding)   problem-report photos (one shrunk JPEG per report, kept KEEP_DAYS)
//
// Every farm is protected from the start: a farm is made with a manager password (the crew password can come later),
// and every request needs the key a device gets when it signs in. No key ever reaches another farm.
//
// Farm files (the apps name a file "<farm>" or "<farm>-<part>"; the server works out the farm from the name):
//   GET  ?farm=<file>            → { sha, data }   (404 { notFound:true })
//   PUT  ?farm=<file>            body { sha, data } → { ok, sha }   (409 { conflict:true })
//   GET  ?prefix=<farm>-…        → { files:[{ name, sha, size }] }   (managers, own farm only)
//   In the data repo:  <farm>/tasks.json · reports.json · access.json · restore-points/<n>.json · archive/<n>.json
//
// Photos:
//   PUT    /photo/<farm>/<rpt-id>.jpg    (a signed-in device of that farm; JPEG, max 800 KB, no overwrite)
//   GET    /photo/<farm>/<rpt-id>.jpg    (anyone with the link — report ids are random, so links can't be guessed)
//   DELETE /photo/<farm>/<rpt-id>.jpg    (the farm's manager)
//
// Farm passwords (POST ?action=…, JSON body):
//   info    { farm } → { setup }                                          (public: is this farm name taken?)
//   setup   { farm, managerPassword, farmPassword, deviceId, name, device } → { key, deviceId }   (makes a new farm)
//   join    { farm, role:'manager'|'worker', password, deviceId, name, device } → { key, role, deviceId }
//   leave   (with key) this device signs itself out
//   manage  (manager key) { op:'status' | 'passwords' | 'revoke' | 'signoutAll' }
//           { op:'deleteFarm', confirm:<farm name>, password:<manager password> }  deletes the caller's own farm:
//           its files, photos, passwords and every signed-in device. Only ever the farm the calling key belongs to.
//
// A device sends X-Farm-Device and X-Farm-Key with every request.
//   - A wrong or removed key is refused (401 { signedOut:true }); no key → 401 { needKey:true }.
//   - Crew phones can only read and write the farm's task file and its reports.
//   - Managers can use every file of their own farm.

const DEFAULT_REPO = 'vonrmangaron/cluckwise-data';
const PBKDF2_ITERATIONS = 20000;
const MAX_TRIES = 5;               // wrong passwords in a row on one device…
const MAX_NET_TRIES = 20;          // …or from one network…
const LOCK_MS = 10 * 60e3;         // …then sign-in is locked there for 10 minutes
const SEEN_EVERY_MS = 12 * 3600e3; // refresh a device's "last seen" at most twice a day (KV writes are limited)
const MAX_SETUPS_PER_HOUR = 10;    // new farms from one network in an hour
const PHOTO_MAX_BYTES = 800 * 1024;
const KEEP_DAYS = 180;
const PHOTO_RE = /^\/photo\/([a-z0-9-]{1,60})\/(rpt-[A-Za-z0-9-]{8,80})\.jpg$/;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Farm-Device, X-Farm-Key',
  'Access-Control-Max-Age': '86400',
};
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// Same sanitising the apps use, so file names and farm names always line up.
const slugify = s => String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
async function pbkdf2(pw, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(pw)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, key, 256);
  return hex(bits);
}
// Compare without giving away how much matched
function same(a, b) {
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
async function makePassword(pw) { const salt = randomHex(16); return { salt, it: PBKDF2_ITERATIONS, hash: await pbkdf2(pw, salt, PBKDF2_ITERATIONS) }; }
async function checkPassword(rec, pw) { return !!rec && same(rec.hash, await pbkdf2(pw, rec.salt, rec.it || PBKDF2_ITERATIONS)); }

// ── Where a file lives in the data repo ─────────────────────
function pathFor(farm, slug) {
  if (slug === farm) return `${farm}/tasks.json`;
  const rest = slug.slice(farm.length + 1);
  let m;
  if (rest === 'reports') return `${farm}/reports.json`;
  if (rest === 'access') return `${farm}/access.json`;
  if (rest === 'snapshots') return `${farm}/restore-points/all-in-one.json`;
  if ((m = /^snap-(.+)$/.exec(rest))) return `${farm}/restore-points/${m[1]}.json`;
  if ((m = /^archive-(.+)$/.exec(rest))) return `${farm}/archive/${m[1]}.json`;
  return null;   // not a Cluckwise file
}
function slugForPath(farm, path) {
  if (!path.startsWith(farm + '/') || !path.endsWith('.json')) return null;
  const rest = path.slice(farm.length + 1, -5);
  if (rest === 'tasks') return farm;
  if (rest === 'reports' || rest === 'access') return `${farm}-${rest}`;
  if (rest === 'restore-points/all-in-one') return `${farm}-snapshots`;
  let m;
  if ((m = /^restore-points\/(.+)$/.exec(rest))) return `${farm}-snap-${m[1]}`;
  if ((m = /^archive\/(.+)$/.exec(rest))) return `${farm}-archive-${m[1]}`;
  return null;
}

function github(env) {
  const repo = env.REPO || DEFAULT_REPO;
  const headers = { Authorization: `token ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'CluckwiseSync' };
  const api = `https://api.github.com/repos/${repo}`;
  const pathUrl = path => `${api}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  return {
    async read(path) {
      const res = await fetch(pathUrl(path), { headers });
      if (res.status === 404) return { notFound: true };
      if (!res.ok) return { error: res.status };
      const meta = await res.json();
      let text;
      if (meta.content && meta.encoding === 'base64') {
        text = decodeURIComponent(escape(atob(meta.content.replace(/\n/g, ''))));
      } else {
        // Over 1 MB GitHub leaves the content out: fetch the raw file instead.
        const raw = await fetch(pathUrl(path), { headers: { ...headers, Accept: 'application/vnd.github.raw' } });
        if (!raw.ok) return { error: raw.status };
        text = await raw.text();
      }
      return { sha: meta.sha, data: JSON.parse(text) };
    },
    async write(path, sha, data) {
      const body = { message: `Cluckwise update ${new Date().toISOString()}`, content: btoa(unescape(encodeURIComponent(JSON.stringify(data, null, 2)))) };
      if (sha) body.sha = sha;
      const res = await fetch(pathUrl(path), { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (res.status === 409 || res.status === 422) return { conflict: true };
      const out = await res.json().catch(() => ({}));
      if (!res.ok) return { error: res.status, detail: out };
      return { ok: true, sha: out.content && out.content.sha };
    },
    // Every file under <farm>/ (the restore-point list)
    async list(farm) {
      const info = await fetch(api, { headers }).then(r => r.json());
      const branch = info.default_branch || 'main';
      const tree = await fetch(`${api}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { headers }).then(r => r.json());
      const files = [];
      (tree.tree || []).forEach(t => { if (t.type !== 'blob') return; const slug = slugForPath(farm, t.path); if (slug) files.push({ name: `${slug}.json`, sha: t.sha, size: t.size || 0 }); });
      return { files };
    },
    // Delete every file under <farm>/ in one commit (deleting a farm). Paths are matched on "<farm>/" exactly,
    // so "riverside" never touches "riverside-north/". → { removed } or { error }
    async removeFarm(farm) {
      const info = await fetch(api, { headers }).then(r => r.json()).catch(() => ({}));
      const branch = encodeURIComponent(info.default_branch || 'main');
      for (let attempt = 0; attempt < 3; attempt++) {
        const ref = await fetch(`${api}/git/ref/heads/${branch}`, { headers });
        if (!ref.ok) return { error: ref.status };
        const head = (await ref.json()).object.sha;
        const commit = await fetch(`${api}/git/commits/${head}`, { headers }).then(r => r.json());
        const baseTree = commit.tree && commit.tree.sha;
        const tree = await fetch(`${api}/git/trees/${baseTree}?recursive=1`, { headers }).then(r => r.json());
        if (!tree.tree || tree.truncated) return { error: 'tree' };
        const paths = tree.tree.filter(t => t.type === 'blob' && t.path.startsWith(farm + '/')).map(t => t.path);
        if (!paths.length) return { removed: 0 };
        const post = (u, body, method) => fetch(u, { method: method || 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const nt = await post(`${api}/git/trees`, { base_tree: baseTree, tree: paths.map(path => ({ path, mode: '100644', type: 'blob', sha: null })) });
        if (!nt.ok) return { error: nt.status };
        const nc = await post(`${api}/git/commits`, { message: `Cluckwise: farm ${farm} deleted by its manager`, tree: (await nt.json()).sha, parents: [head] });
        if (!nc.ok) return { error: nc.status };
        const up = await post(`${api}/git/refs/heads/${branch}`, { sha: (await nc.json()).sha }, 'PATCH');
        if (up.ok) return { removed: paths.length };
        if (up.status !== 422 && up.status !== 409) return { error: up.status };   // someone saved meanwhile: try again
      }
      return { error: 'busy' };
    },
  };
}

// ── Farm records (KV: KEYS) ──────────────────────────────────
//   farm:<farm>              { farmPw (null until the manager sets a crew password), mgrPw, mgrGen, setAt }
//   dev:<farm>:<deviceId>    { keyHash, role, name, device, gen, at, seen }
//   fail:<farm>:dev:<id> / fail:<farm>:ip:<ip>   wrong passwords
//   setup:ip:<ip>            new farms from one network this hour
const farmKey = farm => `farm:${farm}`;
const devKey = (farm, id) => `dev:${farm}:${id}`;
const getJson = async (env, k) => { const v = await env.KEYS.get(k); return v ? JSON.parse(v) : null; };
const putJson = (env, k, v, opts) => env.KEYS.put(k, JSON.stringify(v), opts);

const failKeys = (farm, request, b) => ({
  dev: `fail:${farm}:dev:${String(b.deviceId || 'none').slice(0, 80)}`,
  net: `fail:${farm}:ip:${request.headers.get('CF-Connecting-IP') || 'unknown'}`,
});
const minutes = ms => Math.max(1, Math.ceil(ms / 60e3));
const lockedReply = ms => json({ error: `Too many incorrect attempts. Please try again in ${minutes(ms)} minute${minutes(ms) === 1 ? '' : 's'}.`, wait: true, retryAfter: Math.ceil(ms / 1000) }, 429);
async function lockLeft(env, fk) {
  const [d, n] = await Promise.all([getJson(env, fk.dev), getJson(env, fk.net)]);
  const now = Date.now();
  return Math.max(0, ...[d, n].map(f => f && f.until && f.until > now ? f.until - now : 0));
}
async function bump(env, k, max) {
  const f = await getJson(env, k), now = Date.now();
  const fresh = !f || (f.until && f.until <= now) || now - (f.last || 0) > LOCK_MS;
  const n = (fresh ? 0 : f.n) + 1;
  const until = n >= max ? now + LOCK_MS : 0;
  await putJson(env, k, { n, last: now, until }, { expirationTtl: 1800 });
  return { left: Math.max(0, max - n), locked: !!until };
}
async function noteFail(env, fk) {
  const [d, n] = await Promise.all([bump(env, fk.dev, MAX_TRIES), bump(env, fk.net, MAX_NET_TRIES)]);
  return { left: Math.min(d.left, n.left), lockMs: d.locked || n.locked ? LOCK_MS : 0 };
}
function wrongReply(fail, extra) {
  if (fail.lockMs) return lockedReply(fail.lockMs);
  return json({ error: `Incorrect password. ${fail.left} attempt${fail.left === 1 ? '' : 's'} remaining.`, left: fail.left, ...extra }, 403);
}
async function issueKey(env, farm, rec, role, b) {
  const deviceId = String(b.deviceId || '').slice(0, 80) || randomHex(8);
  const key = randomHex(32);
  await putJson(env, devKey(farm, deviceId), {
    keyHash: await sha256(key), role, gen: role === 'manager' ? rec.mgrGen : 0,
    name: String(b.name || '').trim().slice(0, 60), device: String(b.device || '').slice(0, 80), at: Date.now(), seen: Date.now(),
  });
  return { key, role, deviceId };
}

// Which farm a file belongs to: the longest leading part of its name that is a farm ("riverside" in
// "riverside-reports"). Longest first, so a farm called "demo" never takes "demo-test-farm"'s files.
async function resolveFarm(env, fileSlug) {
  if (!fileSlug) return { farm: null, rec: null };
  const parts = fileSlug.split('-');
  for (let i = Math.min(parts.length, 8); i >= 1; i--) {
    const farm = parts.slice(0, i).join('-');
    const rec = await getJson(env, farmKey(farm));
    if (rec) return { farm, rec };
  }
  return { farm: null, rec: null };
}

// Who is calling: { role:'manager'|'worker', deviceId, dev } or { refuse: Response }
async function whoIsCalling(request, env, farm, rec, ctx) {
  if (!farm || !rec) return { refuse: json({ error: 'There is no farm with that name on the server', needKey: true, noFarm: true }, 401) };
  // being deleted by its manager (a few seconds; a deletion that never finished stops counting after 5 minutes)
  if (rec.deleting && Date.now() - rec.deleting < 5 * 60e3) return { refuse: json({ error: 'This farm is being deleted', deleting: true }, 423) };
  const deviceId = request.headers.get('X-Farm-Device');
  const key = request.headers.get('X-Farm-Key');
  if (!deviceId || !key) return { refuse: json({ error: 'Sign in to the farm first', needKey: true }, 401) };
  const dev = await getJson(env, devKey(farm, deviceId));
  const ok = dev && same(dev.keyHash, await sha256(key)) && (dev.role !== 'manager' || dev.gen === rec.mgrGen);
  if (!ok) return { refuse: json({ error: 'This device was signed out of the farm', signedOut: true }, 401) };
  if (Date.now() - (dev.seen || 0) > SEEN_EVERY_MS) ctx.waitUntil(putJson(env, devKey(farm, deviceId), { ...dev, seen: Date.now() }));
  return { role: dev.role, deviceId, dev, rec };
}

// Crew phones: the task file and the reports file. Managers: every file of their farm.
function allowed(role, farm, fileSlug, method) {
  if (role === 'manager') return true;
  return (fileSlug === farm || fileSlug === farm + '-reports') && (method === 'GET' || method === 'PUT');
}

// ── Access list file (<farm>-access): the manager's Crew list ──
async function updateAccessFile(gh, farm, mutate) {
  const path = `${farm}/access.json`;
  for (let i = 0; i < 4; i++) {
    const cur = await gh.read(path);
    if (cur.error) return;
    const d = cur.data && typeof cur.data === 'object' ? cur.data : {};
    if (!Array.isArray(d.members)) d.members = [];
    mutate(d);
    const res = await gh.write(path, cur.sha || null, d);
    if (!res.conflict) return;
  }
}
const memberKey = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();

async function handleAction(action, request, env, ctx, gh) {
  let b;
  try { b = await request.json(); } catch (e) { return json({ error: 'Invalid JSON body' }, 400); }
  const farm = slugify(b.farm);
  if (!farm) return json({ error: 'Missing farm' }, 400);
  if (farm.length > 40) return json({ error: 'Farm name: 40 characters at most' }, 400);

  if (action === 'info') {
    const rec = await getJson(env, farmKey(farm));
    return json({ ok: true, setup: !!rec, locked: !!rec, crew: !!(rec && rec.farmPw) });
  }

  if (action === 'setup') {
    if (await getJson(env, farmKey(farm))) return json({ error: 'That farm name is already taken', exists: true }, 409);
    // a farm name that starts like an existing farm's file ("riverside-reports") would mix their files up
    if ((await resolveFarm(env, farm)).farm) return json({ error: 'That farm name is already taken', exists: true }, 409);
    // …and the other way round: "demo" when "demo-test-farm" exists
    if ((await env.KEYS.list({ prefix: `farm:${farm}-`, limit: 1 })).keys.length) return json({ error: 'That farm name is already taken', exists: true }, 409);
    const ipKey = `setup:ip:${request.headers.get('CF-Connecting-IP') || 'unknown'}`;
    const made = (await getJson(env, ipKey)) || { n: 0 };
    if (made.n >= MAX_SETUPS_PER_HOUR) return json({ error: 'Too many new farms from this network. Try again in an hour.', wait: true }, 429);
    const mp = String(b.managerPassword || ''), fp = String(b.farmPassword || '');
    // the crew password is optional at set-up (2026-12-03): the crew can't join until the manager sets one
    if (mp.length < 6) return json({ error: 'Manager password: at least 6 characters.' }, 400);
    if (fp && fp.length < 4) return json({ error: 'Crew password: at least 4 characters.' }, 400);
    if (fp && mp === fp) return json({ error: 'Use a different manager password from the crew password' }, 400);
    const rec = { farmPw: fp ? await makePassword(fp) : null, mgrPw: await makePassword(mp), mgrGen: 1, setAt: Date.now(), name: String(b.farmName || '').trim().slice(0, 60) };
    await putJson(env, farmKey(farm), rec);
    ctx.waitUntil(putJson(env, ipKey, { n: made.n + 1 }, { expirationTtl: 3600 }));
    return json({ ok: true, ...(await issueKey(env, farm, rec, 'manager', b)) });
  }

  if (action === 'join') {
    const rec = await getJson(env, farmKey(farm));
    if (!rec) return json({ error: 'There is no farm with that name', noSetup: true }, 404);
    const fk = failKeys(farm, request, b), wait = await lockLeft(env, fk);
    if (wait) return lockedReply(wait);
    const role = b.role === 'manager' ? 'manager' : 'worker';
    if (role === 'worker' && !rec.farmPw) return json({ error: "The manager hasn't set a crew password yet.", noCrewPw: true }, 403);
    if (!(await checkPassword(role === 'manager' ? rec.mgrPw : rec.farmPw, b.password))) {
      return wrongReply(await noteFail(env, fk), { wrongPassword: true });
    }
    ctx.waitUntil(env.KEYS.delete(fk.dev));
    const out = await issueKey(env, farm, rec, role, b);
    if (role === 'worker' && String(b.name || '').trim()) {
      // Add the phone to the Crew list the manager sees in Cluckwise.
      ctx.waitUntil(updateAccessFile(gh, farm, d => {
        const name = String(b.name).trim().replace(/\s+/g, ' ').slice(0, 60);
        let m = d.members.find(x => memberKey(x.name) === memberKey(name));
        if (!m) { m = { id: randomHex(8), name, joinedAt: Date.now(), devices: [] }; d.members.push(m); }
        if (!Array.isArray(m.devices)) m.devices = [];
        if (!m.devices.some(x => x.id === out.deviceId)) m.devices.push({ id: out.deviceId, device: String(b.device || '').slice(0, 80), joinedAt: Date.now() });
      }));
    }
    return json({ ok: true, ...out });
  }

  // Everything below needs this device's key.
  const who = await whoIsCalling(request, env, farm, await getJson(env, farmKey(farm)), ctx);
  if (who.refuse) return who.refuse;

  if (action === 'leave') {
    await env.KEYS.delete(devKey(farm, who.deviceId));
    if (who.role === 'worker') ctx.waitUntil(updateAccessFile(gh, farm, d => {
      d.members.forEach(m => { m.devices = (m.devices || []).filter(x => x.id !== who.deviceId); });
      d.members = d.members.filter(m => m.devices.length);
    }));
    return json({ ok: true });
  }

  if (action !== 'manage') return json({ error: 'Unknown action' }, 400);
  if (who.role !== 'manager') return json({ error: 'Managers only' }, 403);
  const rec = who.rec;

  if (b.op === 'status') {
    const devices = [];
    let cursor;
    do {
      const page = await env.KEYS.list({ prefix: `dev:${farm}:`, cursor });
      for (const k of page.keys) {
        const d = await getJson(env, k.name);
        if (d) devices.push({ deviceId: k.name.slice(`dev:${farm}:`.length), role: d.role, name: d.name, device: d.device, at: d.at, seen: d.seen, current: d.role !== 'manager' || d.gen === rec.mgrGen });
      }
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
    return json({ ok: true, locked: true, crewPw: !!rec.farmPw, setAt: rec.setAt, farmPwAt: rec.farmPwAt || rec.setAt, mgrPwAt: rec.mgrPwAt || rec.setAt, devices });
  }

  if (b.op === 'passwords') {
    const next = { ...rec };
    if (b.managerPassword != null && await checkPassword(rec.farmPw, b.managerPassword)) return json({ error: 'Use a different manager password from the crew password' }, 400);
    if (b.farmPassword != null && b.managerPassword == null && await checkPassword(rec.mgrPw, b.farmPassword)) return json({ error: 'Use a different crew password from the manager password' }, 400);
    if (b.farmPassword != null) {
      if (String(b.farmPassword).length < 4) return json({ error: 'Crew password: at least 4 characters' }, 400);
      next.farmPw = await makePassword(b.farmPassword); next.farmPwAt = Date.now();   // crew phones already in stay in
    }
    if (b.managerPassword != null) {
      if (String(b.managerPassword).length < 6) return json({ error: 'Manager password: at least 6 characters' }, 400);
      next.mgrPw = await makePassword(b.managerPassword); next.mgrPwAt = Date.now();
      next.mgrGen = (rec.mgrGen || 1) + 1;                                            // other manager devices sign in again
    }
    await putJson(env, farmKey(farm), next);
    if (next.mgrGen !== rec.mgrGen) await putJson(env, devKey(farm, who.deviceId), { ...who.dev, gen: next.mgrGen });
    return json({ ok: true });
  }

  if (b.op === 'revoke') {
    const ids = (Array.isArray(b.deviceIds) ? b.deviceIds : []).map(String).filter(id => id && id !== who.deviceId);
    await Promise.all(ids.map(id => env.KEYS.delete(devKey(farm, id))));
    return json({ ok: true, removed: ids.length });
  }

  if (b.op === 'signoutAll') {
    let cursor, n = 0;
    do {
      const page = await env.KEYS.list({ prefix: `dev:${farm}:`, cursor });
      for (const k of page.keys) if (k.name !== devKey(farm, who.deviceId)) { await env.KEYS.delete(k.name); n++; }
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
    return json({ ok: true, removed: n });
  }

  if (b.op === 'deleteFarm') {
    // Only the caller's own farm: `farm` is the farm this device's key was found under (dev:<farm>:<device>),
    // and the password has to be that farm's manager password. A key from another farm never gets this far.
    if (slugify(b.confirm) !== farm) return json({ error: 'Type the farm name exactly to confirm.', confirm: true }, 400);
    const fk = failKeys(farm, request, { deviceId: who.deviceId }), wait = await lockLeft(env, fk);
    if (wait) return lockedReply(wait);
    if (!(await checkPassword(rec.mgrPw, b.password))) return wrongReply(await noteFail(env, fk), { wrongPassword: true });
    // 1. Stop every device saving while the files go. 2. The files, in one commit — if that fails nothing else
    //    is deleted (a new farm with this name must never find old files). 3. Photos, devices, the farm record.
    await putJson(env, farmKey(farm), { ...rec, deleting: Date.now() });
    const files = await gh.removeFarm(farm);
    if (files.error) { await putJson(env, farmKey(farm), rec); return json({ error: "The farm's files couldn't be deleted, so nothing was deleted. Try again in a minute." }, 502); }
    const dropAll = async (store, prefix) => {
      let cursor, n = 0;
      do { const page = await store.list({ prefix, cursor }); for (const k of page.keys) { await store.delete(k.name); n++; } cursor = page.list_complete ? null : page.cursor; } while (cursor);
      return n;
    };
    const photos = env.PHOTOS ? await dropAll(env.PHOTOS, `${farm}/`) : 0;
    const devices = await dropAll(env.KEYS, `dev:${farm}:`);
    await dropAll(env.KEYS, `fail:${farm}:`);
    await env.KEYS.delete(farmKey(farm));
    return json({ ok: true, deleted: farm, files: files.removed, photos, devices });
  }

  if (b.op === 'lock') return json({ ok: true, locked: true });   // every Cluckwise farm is always protected

  return json({ error: 'Unknown op' }, 400);
}

// ── Photos (KV: PHOTOS) ─────────────────────────────────────
async function handlePhoto(request, env, ctx, m) {
  if (!env.PHOTOS) return json({ error: 'Photo storage (PHOTOS) is not set up on the server' }, 501);
  const [, farm, id] = m;
  const key = `${farm}/${id}`;
  if (request.method === 'GET') {
    const v = await env.PHOTOS.get(key, { type: 'arrayBuffer' });
    if (!v) return new Response('Not found', { status: 404, headers: CORS });
    return new Response(v, { headers: { ...CORS, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' } });
  }
  const rec = await getJson(env, farmKey(farm));
  const who = await whoIsCalling(request, env, farm, rec, ctx);
  if (who.refuse) return who.refuse;
  if (request.method === 'PUT') {
    if (!/^image\/jpeg\b/.test(request.headers.get('Content-Type') || '')) return json({ error: 'JPEG only' }, 415);
    const buf = await request.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > PHOTO_MAX_BYTES) return json({ error: 'Photo too big (800 KB at most)' }, 413);
    if (await env.PHOTOS.get(key, { type: 'stream' })) return json({ error: 'Photo already saved' }, 409);
    await env.PHOTOS.put(key, buf, { expirationTtl: KEEP_DAYS * 86400 });
    return json({ ok: true });
  }
  if (request.method === 'DELETE') {
    if (who.role !== 'manager') return json({ error: 'Managers only' }, 403);
    await env.PHOTOS.delete(key);
    return json({ ok: true });
  }
  return json({ error: 'Method not allowed' }, 405);
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    try {
      const pm = PHOTO_RE.exec(url.pathname);
      if (pm) { if (!env.KEYS) return json({ error: 'KEYS storage missing' }, 500); return await handlePhoto(request, env, ctx, pm); }
      if (!env.GITHUB_TOKEN) return json({ error: 'The server is missing its GITHUB_TOKEN setting' }, 500);
      if (!env.KEYS) return json({ error: 'The server is missing its KEYS storage' }, 500);
      const gh = github(env);

      const action = url.searchParams.get('action');
      if (action) {
        if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
        return await handleAction(action, request, env, ctx, gh);
      }

      // Listing (restore points): managers, their own farm only
      const prefix = url.searchParams.get('prefix');
      if (prefix !== null) {
        if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
        const { farm, rec } = await resolveFarm(env, slugify(prefix));
        const who = await whoIsCalling(request, env, farm, rec, ctx);
        if (who.refuse) return who.refuse;
        if (who.role !== 'manager') return json({ error: 'Managers only' }, 403);
        const out = await gh.list(farm);
        out.files = out.files.filter(f => f.name.startsWith(slugify(prefix)));
        return json(out);
      }

      const fileSlug = slugify(url.searchParams.get('farm')) || '';
      if (!fileSlug) return json({ error: 'Missing farm parameter' }, 400);
      const { farm, rec } = await resolveFarm(env, fileSlug);
      const who = await whoIsCalling(request, env, farm, rec, ctx);
      if (who.refuse) return who.refuse;
      if (!allowed(who.role, farm, fileSlug, request.method)) return json({ error: 'Not allowed for this device' }, 403);
      const path = pathFor(farm, fileSlug);
      if (!path) return json({ error: 'Unknown file' }, 400);

      if (request.method === 'GET') {
        const out = await gh.read(path);
        if (out.notFound) return json({ notFound: true }, 404);
        if (out.error) return json({ error: `GitHub error ${out.error}` }, 502);
        return json(out);
      }
      if (request.method === 'PUT') {
        let body;
        try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON body' }, 400); }
        const out = await gh.write(path, body.sha, body.data);
        if (out.conflict) return json({ conflict: true }, 409);
        if (out.error) return json({ error: `GitHub error ${out.error}`, detail: out.detail }, 502);
        return json(out);
      }
      return json({ error: 'Method not allowed' }, 405);
    } catch (e) {
      return json({ error: 'Sync server error', detail: String(e && e.message || e) }, 500);
    }
  },
};

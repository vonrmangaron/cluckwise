// Test helpers: a browser that only reaches the local test server. Libraries from cdnjs are served from
// tests/lib (run `npm run libs` once to download them); fonts are skipped.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path');
const BASE = 'http://127.0.0.1:18768/';
// Every test talks to the local copy of the sync server (npm run sync), never the real one
const SRV = 'http://127.0.0.1:18769';
const configRewrite = u => u.endsWith('/cluckwise/js/config.js') ? { status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, '..', 'js', 'config.js'), 'utf8').replace(/SYNC_URL: '[^']*'/, `SYNC_URL: '${SRV}'`) } : null;
const LIB = { 'Sortable.min.js': 'lib/Sortable.min.js', 'jspdf.umd.min.js': 'lib/jspdf.umd.min.js', 'bootstrap.min.css': 'lib/bootstrap.min.css' };
exports.sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; exports.ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
exports.done = () => { console.log(pass, 'passed', fail, 'failed'); return fail; };
exports.browser = () => puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
exports.page = async (b, vp, opts) => {
  opts = Object.assign({ server: SRV, rewrite: configRewrite }, opts || {});
  const p = await b.newPage(); await p.setViewport(vp || { width: 1424, height: 900 }); await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
  p.errs = []; p.blocked = [];
  p.on('pageerror', e => p.errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) p.errs.push('console: ' + m.text()); });
  p.on('request', req => {
    const u = req.url();
    if (u.startsWith('data:')) return req.continue();
    if (u.startsWith(BASE)) { if (opts && opts.rewrite) { const r = opts.rewrite(u); if (r) return req.respond(r); } return req.continue(); }
    if (opts && opts.server && u.startsWith(opts.server)) return req.continue();
    const k = Object.keys(LIB).find(x => u.includes('cdnjs.cloudflare.com') && u.endsWith(x));
    if (k) return req.respond({ status: 200, contentType: k.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(path.join(__dirname, LIB[k])) });
    p.blocked.push(u.split('?')[0]); req.abort();
  });
  return p;
};
exports.BASE = BASE; exports.SRV = SRV;
exports.resetServer = () => fetch(SRV + '/__reset').then(r => r.ok);
// The welcome screen's Set up a new farm: the manager password is needed, the crew password is optional
exports.newFarm = async (p, name, me, mgrPw, crewPw) => {
  await p.click('[data-wgo="new"]'); await new Promise(r => setTimeout(r, 250)); await p.type('#wFarmName', name); await p.type('#wMgrName', me);
  await p.type('#wMgrPw', mgrPw || 'boss1234'); if (crewPw) await p.type('#wCrewPw', crewPw);
  try{ await Promise.all([p.waitForNavigation({ timeout: 20000 }), p.click('#wNewForm [type=submit]')]); }
  catch(e){ const msg = await p.evaluate(() => document.getElementById('wNewErr').textContent).catch(() => '?'); throw new Error('Create farm did not finish: ' + (msg || '(no message)') + ' · page errors: ' + p.errs.join(' | ')); }
};

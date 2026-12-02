process.exitCode = 0;
// Shared farm + Crew app against a local copy of the sync server (fakeserver.mjs). No internet.
const { browser, page, ok, done, sleep, BASE, resetServer, newFarm } = require('./helpers');
const fs = require('fs');
const SRV = 'http://127.0.0.1:18769';
const rewrite = u => u.endsWith('/cluckwise/js/config.js') ? { status: 200, contentType: 'application/javascript', body: fs.readFileSync(__dirname + '/../js/config.js', 'utf8').replace(/SYNC_URL: '[^']*'/, `SYNC_URL: '${SRV}'`) } : null;
const D = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const repo = () => fetch(SRV + '/__repo').then(r => r.json());
(async () => {
  await resetServer();
  const b = await browser();
  const ctxA = await b.createBrowserContext(), ctxB = await b.createBrowserContext(), ctxC = await b.createBrowserContext();
  const A = await page(ctxA, null, { server: SRV, rewrite });
  // ── Manager A: new farm with the manager password only (crew password later) ──
  await A.goto(BASE + 'cluckwise/index.html'); await sleep(1000);
  await newFarm(A, 'Demo Test Farm', 'Sam', 'boss1234'); await sleep(3000);
  await A.evaluate(() => document.getElementById('sbfAddTask').click()); await sleep(300);
  await A.evaluate(d => { const n = document.getElementById('editTaskNameInput'); n.value = 'Top up footbaths'; n.dispatchEvent(new Event('input', { bubbles: true })); const dt = document.getElementById('editTaskDateInput'); dt.value = d; dt.dispatchEvent(new Event('change', { bubbles: true })); }, D(0));
  await A.evaluate(() => document.getElementById('saveEditTaskBtn').click()); await sleep(3000);
  const r1 = await repo();
  const tf = r1.find(f => f.path === 'demo-test-farm/tasks.json');
  ok(tf && tf.data.tasks.some(t => t.name === 'Top up footbaths') && tf.data.settings.manager === 'Sam', 'new farm is on the server from the start: its task is in demo-test-farm/tasks.json');
  const st = await A.evaluate(() => ({ shared: CWFarms.current().shared, local: CWFarms.localFiles(CWFarms.current().slug), label: document.querySelector('#saveIndicator .sync-label').textContent }));
  ok(st.shared && !st.local.length && /Synced/.test(st.label), 'manager syncs (' + st.label + '), nothing kept as device-only');
  // the crew can't join before there's a crew password
  const C0 = await page(await b.createBrowserContext(), { width: 390, height: 844 });
  await C0.goto(BASE + 'cluckwise/crew.html'); await sleep(1500);
  await C0.type('#joinFarmInput', 'Demo Test Farm'); await C0.type('#joinPwInput', 'anything'); await C0.evaluate(() => document.getElementById('joinContinueBtn').click()); await sleep(1500);
  ok(/hasn't set a crew password/.test(await C0.evaluate(() => document.querySelector('#joinOverlay').innerText)), 'Crew app before a crew password: "Your manager hasn\'t set a crew password yet"');
  // set it in Settings › Sharing & passwords: the bell reminder goes
  await A.evaluate(() => { document.getElementById('cwSettingsBtn').click(); }); await sleep(400);
  await A.evaluate(() => document.querySelector('#settingsTabs [data-page="share"]').click()); await sleep(1500);
  ok(/Crew password · not set yet/.test(await A.evaluate(() => document.getElementById('shBody').innerText)), 'Sharing page: "Crew password · not set yet"');
  await A.type('#shNewCrew', 'crew99'); await A.evaluate(() => document.getElementById('shPwSave').click()); await sleep(1500);
  await A.screenshot({ path: __dirname + '/shots/30-shared.png' });
  const after = await A.evaluate(() => ({ text: document.getElementById('shBody').innerText }));
  await A.evaluate(() => { document.getElementById('closeSettings').click(); document.getElementById('overdueBtn').click(); }); await sleep(400);
  const bellTxt = await A.evaluate(() => document.getElementById('notifIssues').innerText);
  await A.evaluate(() => document.querySelectorAll('[id^="close"]').forEach(x => { if (x.offsetParent) x.click(); })); await sleep(200);
  ok(/Signed in as the manager/.test(after.text) && !/not set yet/.test(after.text) && !/Crew password/.test(bellTxt), 'crew password saved: the reminder is gone from the Sharing page and the bell');
  // ── Manager B: another device joins with the manager password ──
  const B = await page(ctxB, null, { server: SRV, rewrite });
  await B.goto(BASE + 'cluckwise/index.html'); await sleep(1000);
  await B.click('[data-wgo="join"]'); await B.type('#wJoinName', 'demo test farm'); await B.type('#wJoinPw', 'wrongpass'); await B.type('#wJoinMe', 'Sam');
  await B.click('#wJoinForm [type=submit]'); await sleep(1500);
  const wrong = await B.evaluate(() => document.getElementById('wJoinErr').textContent);
  ok(/Incorrect password/.test(wrong), 'wrong manager password refused: ' + wrong);
  await B.click('#wJoinPw', { clickCount: 3 }); await B.type('#wJoinPw', 'boss1234');
  await Promise.all([B.waitForNavigation(), B.click('#wJoinForm [type=submit]')]); await sleep(3500);
  const bt = await B.evaluate(() => { const st = TaskStore.get(CWStore.getItem('farm')); return (st.data.tasks || []).map(t => t.name); });
  ok(bt.includes('Top up footbaths'), 'second manager device sees the farm: ' + bt.join(', '));
  // ── Crew phone ──
  const C = await page(ctxC, { width: 390, height: 844 }, { server: SRV, rewrite });
  await C.goto(BASE + 'cluckwise/crew.html'); await sleep(1500);
  await C.screenshot({ path: __dirname + '/shots/31-crew-join.png' });
  await C.type('#joinFarmInput', 'Nope Farm'); await C.type('#joinPwInput', 'crew99'); await C.evaluate(() => document.getElementById('joinContinueBtn').click()); await sleep(1500);
  const nf = await C.evaluate(() => document.querySelector('#joinOverlay').innerText);
  ok(/find|not found|no farm|check/i.test(nf), 'unknown farm name refused in the Crew app');
  await C.evaluate(() => { document.getElementById('joinFarmInput').value = ''; document.getElementById('joinPwInput').value = ''; });
  await C.type('#joinFarmInput', 'Demo Test Farm'); await C.type('#joinPwInput', 'crew99'); await C.evaluate(() => document.getElementById('joinContinueBtn').click()); await sleep(1500);
  await C.type('#joinNameInput', 'Alex'); await C.evaluate(() => document.getElementById('joinBtn').click()); await sleep(4000);
  await C.screenshot({ path: __dirname + '/shots/32-crew-today.png' });
  const ct = await C.evaluate(() => [...document.querySelectorAll('.task-card')].map(c => c.innerText.replace(/\s+/g, ' ').slice(0, 40)));
  ok(ct.some(x => /Top up footbaths/.test(x)), 'crew phone shows today\'s task: ' + ct.join(' | '));
  // crew ticks it
  await C.evaluate(() => { const c = [...document.querySelectorAll('.task-card')].find(x => /Top up footbaths/.test(x.innerText)); const b = c && c.querySelector('.task-status-btn'); if (b) b.click(); }); await sleep(5000);
  const r2 = await repo(); const t2 = r2.find(f => f.path === 'demo-test-farm/tasks.json').data.tasks.find(t => t.name === 'Top up footbaths');
  ok(t2 && t2.status === 'done' && /Alex/.test(t2.doneBy || ''), 'crew tick reached the server: done by ' + (t2 && t2.doneBy));
  const acc = r2.find(f => f.path === 'demo-test-farm/access.json');
  ok(acc && acc.data.members.some(m => m.name === 'Alex'), 'Alex is on the manager\'s crew list');
  // manager A sees the tick and the crew member after a sync
  await A.reload(); await sleep(3500);
  const at = await A.evaluate(() => { const st = TaskStore.get(CWStore.getItem('farm')); const t = st.data.tasks.find(x => x.name === 'Top up footbaths'); return t && t.status; });
  ok(at === 'done', 'manager sees the crew tick');
  // crew report with photo → photo stored by the server
  await C.evaluate(() => { const b = document.querySelector('#reportBtn,#fabReportBtn,[data-open-report],#openReportBtn'); if (b) b.click(); }); await sleep(800);
  await C.screenshot({ path: __dirname + '/shots/33-crew-report.png' });
  const kv = await fetch(SRV + '/__kv').then(r => r.json());
  ok(kv.keys.some(k => k.startsWith('farm:demo-test-farm')) && kv.keys.filter(k => k.startsWith('dev:demo-test-farm:')).length === 3, 'server: one farm record, three devices signed in');
  // manager reports a problem with a photo on the shared farm → photo saved by the server
  await A.evaluate(() => document.getElementById('topReportBtn').click()); await sleep(500);
  await A.evaluate(() => { document.querySelector('#nrTypes .nr-type').click(); const s = document.getElementById('nrShedInput'); s.value = '2'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  await (await A.$('#nrPhotoInput')).uploadFile(__dirname + '/photo.png'); await sleep(500);
  await A.evaluate(() => document.getElementById('nrSaveBtn').click()); await sleep(5000);
  const kv2 = await fetch(SRV + '/__kv').then(r => r.json());
  const rp = (await repo()).find(f => f.path === 'demo-test-farm/reports.json');
  ok(kv2.photos.length === 1 && kv2.photos[0].startsWith('demo-test-farm/rpt-') && rp && rp.data.reports.some(r => (r.photoUrls[0] || '').startsWith(SRV + '/photo/demo-test-farm/')), 'shared farm: report saved, its photo stored by the sync server');
  // changeover: a running batch and the next one → the batch window shows each shed's changeover
  for (const [no, place, out] of [['201', D(-30), D(8)], ['202', D(20), D(62)]]) {
    await A.evaluate(() => document.getElementById('openBatchModalBtn').click()); await sleep(300);
    await A.evaluate((no, place, out) => { const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
      set(document.getElementById('batchNumberInput'), no); set(document.getElementById('shedCountInput'), '2');
      document.querySelectorAll('#shedInputsContainer .shed-date-input').forEach(x => set(x, place)); document.querySelectorAll('#shedInputsContainer .shed-cleanout-input').forEach(x => set(x, out)); }, no, place, out);
    await A.evaluate(() => document.getElementById('addBatchBtn').click()); await sleep(400);
  }
  await A.evaluate(() => { document.querySelectorAll('[id^="close"]').forEach(x => { if (x.offsetParent) x.click(); }); });
  await A.evaluate(() => document.querySelector('[data-ar="batch"]').click()); await sleep(600);
  await A.evaluate(() => { const c = document.querySelector('[data-cb]'); if (c) c.click(); }); await sleep(700);
  const cw = await A.evaluate(() => { const m = document.getElementById('cwBatchInfoModal'); return m.classList.contains('open') ? m.innerText.replace(/\s+/g, ' ') : ''; });
  await A.screenshot({ path: __dirname + '/shots/34-changeover.png' });
  ok(/#201/.test(cw) && /#202/.test(cw), 'changeover: the batch window shows the running batch and the next one: ' + cw.slice(0, 140));
  for (const [n, p] of [['A', A], ['B', B], ['C', C]]) ok(!p.errs.length, n + ': no console errors ' + p.errs.join(' | '));
  process.exitCode = done(); await b.close();
})();

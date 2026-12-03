process.exitCode = 0;
// Delete this farm: a manager can delete their own farm, and never another one.
// Two made-up farms with overlapping names — "demo" and "demo2" — so a name-prefix slip would show.
const { browser, page, ok, done, sleep, BASE, SRV, resetServer, newFarm } = require('./helpers');
const repo = () => fetch(SRV + '/__repo').then(r => r.json());
const kv = () => fetch(SRV + '/__kv').then(r => r.json());
const act = (body, key) => fetch(SRV + '/?action=manage', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, key ? { 'X-Farm-Device': key.deviceId, 'X-Farm-Key': key.key } : {}), body: JSON.stringify(body) }).then(async r => ({ status: r.status, j: await r.json().catch(() => null) }));
const keyOf = (p, farm, role) => p.evaluate((f, r) => (JSON.parse(CWStore.getItem('farm-keys-v1') || '{}')[f] || {})[r] || null, farm, role);
const addTask = async (p, name) => {
  await p.evaluate(() => document.getElementById('sbfAddTask').click()); await sleep(300);
  await p.evaluate(n => { const i = document.getElementById('editTaskNameInput'); i.value = n; i.dispatchEvent(new Event('input', { bubbles: true })); }, name);
  await p.evaluate(() => document.getElementById('saveEditTaskBtn').click()); await sleep(2500);
};
const openFarmSettings = async p => { await p.evaluate(() => document.getElementById('cwSettingsBtn').click()); await sleep(400); await p.evaluate(() => document.querySelector('#settingsTabs [data-page="farm"]').click()); await sleep(500); };
(async () => {
  await resetServer();
  const b = await browser();
  // ── Farm 1: "Demo2" (manager A), with a task and a report photo ──
  const A = await page(await b.createBrowserContext());
  await A.goto(BASE + 'cluckwise/index.html'); await sleep(1000);
  await newFarm(A, 'Demo2', 'Sam', 'boss1234', 'crew99'); await sleep(2500);
  await addTask(A, 'Keep me');
  await A.evaluate(() => document.getElementById('topReportBtn').click()); await sleep(500);
  await A.evaluate(() => { document.querySelector('#nrTypes .nr-type').click(); const s = document.getElementById('nrShedInput'); s.value = '1'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  await (await A.$('#nrPhotoInput')).uploadFile(__dirname + '/photo.png'); await sleep(500);
  await A.evaluate(() => document.getElementById('nrSaveBtn').click()); await sleep(4000);
  // ── Farm 2: "Demo" (manager O on two devices, crew phone C) ──
  const O = await page(await b.createBrowserContext());
  await O.goto(BASE + 'cluckwise/index.html'); await sleep(1000);
  await newFarm(O, 'Demo', 'Jo', 'other5678', 'crew77'); await sleep(2500);
  await addTask(O, 'Delete me');
  const O2 = await page(await b.createBrowserContext());
  await O2.goto(BASE + 'cluckwise/index.html'); await sleep(1000);
  await O2.click('[data-wgo="join"]'); await O2.type('#wJoinName', 'Demo'); await O2.type('#wJoinPw', 'other5678'); await O2.type('#wJoinMe', 'Jo');
  try{ await Promise.all([O2.waitForNavigation({ timeout: 15000 }), O2.click('#wJoinForm [type=submit]')]); }catch(e){ throw new Error('join failed: ' + await O2.evaluate(() => document.getElementById('wJoinErr').textContent) + ' ' + O2.errs.join('|')); }
  await sleep(3000);
  const C = await page(await b.createBrowserContext(), { width: 390, height: 844 });
  await C.goto(BASE + 'cluckwise/crew.html'); await sleep(1500);
  await C.type('#joinFarmInput', 'Demo'); await C.type('#joinPwInput', 'crew77'); await C.evaluate(() => document.getElementById('joinContinueBtn').click()); await sleep(1500);
  await C.type('#joinNameInput', 'Alex'); await C.evaluate(() => document.getElementById('joinBtn').click()); await sleep(3500);
  const r0 = await repo(), k0 = await kv();
  ok(r0.some(f => f.path === 'demo/tasks.json') && r0.some(f => f.path === 'demo2/tasks.json') && k0.photos.some(x => x.startsWith('demo2/')), 'two farms on the server: demo/ and demo2/ (with a photo)');
  ok(k0.keys.filter(k => k.startsWith('dev:demo:')).length === 3 && k0.keys.filter(k => k.startsWith('dev:demo2:')).length === 1, 'devices: 3 on demo (2 managers + crew), 1 on demo2');

  // ── A farm name can't take over another farm's files: "demo-x" (starts with an existing farm) and "zz" (the start of one) ──
  const setup = farm => fetch(SRV + '/?action=setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ farm, farmName: farm, managerPassword: 'zzzz9999', deviceId: 'm-x' + farm, name: 'X' }) }).then(r => r.status);
  ok(await setup('demo-test') === 409, 'setup "demo-test" refused while "demo" exists');
  ok(await setup('zz-long-farm') === 200 && await setup('zz') === 409, 'setup "zz" refused while "zz-long-farm" exists');
  // ── Trying to delete someone else's farm: always refused, nothing changes ──
  const kA = await keyOf(A, 'demo2', 'manager'), kC = await keyOf(C, 'demo', 'worker'), kO = await keyOf(O, 'demo', 'manager');
  const tries = [
    ['A\'s key, deleting "demo" with demo\'s manager password', { farm: 'demo', op: 'deleteFarm', confirm: 'demo', password: 'other5678' }, kA],
    ['A\'s key, deleting "demo" with A\'s own password', { farm: 'demo', op: 'deleteFarm', confirm: 'demo', password: 'boss1234' }, kA],
    ['O\'s key, deleting "demo2" with its password', { farm: 'demo2', op: 'deleteFarm', confirm: 'demo2', password: 'boss1234' }, kO],
    ['O\'s key on its own farm, but confirming "demo2"', { farm: 'demo', op: 'deleteFarm', confirm: 'demo2', password: 'other5678' }, kO],
    ['crew phone of "demo" with the manager password', { farm: 'demo', op: 'deleteFarm', confirm: 'demo', password: 'other5678' }, kC],
    ['no key at all', { farm: 'demo', op: 'deleteFarm', confirm: 'demo', password: 'other5678' }, null],
    ['O\'s key, own farm, wrong password', { farm: 'demo', op: 'deleteFarm', confirm: 'demo', password: 'guess1234' }, kO],
    ['O\'s device id with A\'s key', { farm: 'demo', op: 'deleteFarm', confirm: 'demo', password: 'other5678' }, { deviceId: kO.deviceId, key: kA.key }],
  ];
  for (const [what, body, key] of tries) { const r = await act(body, key); ok(r.status >= 400 && !(r.j && r.j.ok), `refused (${r.status}): ${what}`); }
  const r1 = await repo(), k1 = await kv();
  ok(JSON.stringify(r1.map(f => f.path).sort()) === JSON.stringify(r0.map(f => f.path).sort()) && JSON.stringify(k1.photos) === JSON.stringify(k0.photos) && k1.keys.includes('farm:demo') && k1.keys.includes('farm:demo2'), 'after all the refused tries: every file, photo and farm still there');

  // ── Manager O deletes "Demo" in Settings ──
  await openFarmSettings(A);
  const dzA = await A.evaluate(() => ({ shown: !document.getElementById('cfDanger').hidden, drawer: document.getElementById('cwSettingsDrawer').classList.contains('open'), open: [...document.querySelectorAll('.form-modal.open,.open')].map(x => x.id).join(',') }));
  ok(dzA.shown, 'Danger zone shows for the signed-in manager ' + JSON.stringify(dzA));
  await A.evaluate(() => document.getElementById('closeSettings').click());
  await openFarmSettings(O);
  await O.evaluate(() => document.getElementById('cfDanger').scrollIntoView()); await sleep(200);
  await O.screenshot({ path: __dirname + '/shots/40-danger-zone.png' });
  await O.evaluate(() => document.getElementById('cfDeleteFarm').click()); await sleep(300);
  await O.type('#dzName', 'demo2'); await O.type('#dzPw', 'other5678');
  ok(await O.evaluate(() => document.getElementById('dzGo').disabled), 'Delete stays off when the name typed is another farm\'s');
  await O.click('#dzName', { clickCount: 3 }); await O.type('#dzName', 'demo'); await O.click('#dzPw', { clickCount: 3 }); await O.type('#dzPw', 'nope9999');
  await O.screenshot({ path: __dirname + '/shots/41-delete-popup.png' });
  await O.evaluate(() => document.getElementById('dzGo').click()); await sleep(1500);
  const e1 = await O.evaluate(() => document.getElementById('dzErr').textContent);
  ok(/Incorrect password/.test(e1) && (await repo()).some(f => f.path === 'demo/tasks.json'), 'wrong password: "' + e1 + '", nothing deleted');
  await O.type('#dzPw', 'other5678');
  await Promise.all([O.waitForNavigation({ timeout: 15000 }), O.evaluate(() => document.getElementById('dzGo').click())]); await sleep(1500);
  const oAfter = await O.evaluate(() => ({ welcome: document.body.classList.contains('welcome-open'), farms: CWFarms.list().map(f => f.slug), toast: (document.querySelector('.toast,#toast') || {}).textContent || '' }));
  ok(oAfter.welcome && !oAfter.farms.length, 'after deleting: this device shows Set up a farm, the farm is gone from it');
  const r2 = await repo(), k2 = await kv();
  ok(!r2.some(f => f.path.startsWith('demo/')), 'server: every demo/ file deleted');
  ok(!k2.keys.some(k => k === 'farm:demo' || k.startsWith('dev:demo:')), 'server: demo\'s passwords and all 3 devices deleted');
  ok(r2.some(f => f.path === 'demo2/tasks.json') && r2.filter(f => f.path.startsWith('demo2/')).length === r0.filter(f => f.path.startsWith('demo2/')).length, 'other farm untouched: all demo2/ files still there');
  ok(k2.keys.includes('farm:demo2') && k2.keys.filter(k => k.startsWith('dev:demo2:')).length === 1 && JSON.stringify(k2.photos) === JSON.stringify(k0.photos), 'other farm untouched: its password, device and photo still there');
  const info = await fetch(SRV + '/?action=info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ farm: 'Demo' }) }).then(r => r.json());
  ok(info.setup === false, 'the name "Demo" is free again');
  // ── Other devices of the deleted farm ──
  await O2.reload(); await sleep(4000);
  const gone = await O2.evaluate(() => !document.getElementById('dzOverlay').hidden && document.getElementById('dzGone').innerText);
  await O2.screenshot({ path: __dirname + '/shots/42-farm-gone.png' });
  ok(gone && /was deleted by its manager/.test(gone), 'second manager device: "Demo was deleted by its manager"');
  await Promise.all([O2.waitForNavigation({ timeout: 10000 }), O2.click('#dzForget')]); await sleep(800);
  ok(await O2.evaluate(() => !CWFarms.list().length), 'Remove from this device clears it');
  await C.reload(); await sleep(4000);
  const cj = await C.evaluate(() => document.querySelector('#joinOverlay').classList.contains('show') && document.getElementById('joinAlert').textContent);
  await C.screenshot({ path: __dirname + '/shots/43-crew-gone.png' });
  ok(cj && /deleted by your manager/.test(cj), 'crew phone: back to Join with "This farm was deleted by your manager"');
  // ── The other farm keeps working ──
  await A.reload(); await sleep(3500);
  const aT = await A.evaluate(() => ({ tasks: (TaskStore.get(CWStore.getItem('farm')).data.tasks || []).map(t => t.name), label: document.querySelector('#saveIndicator .sync-label').textContent }));
  ok(aT.tasks.includes('Keep me') && /Synced/.test(aT.label), 'Demo2 still syncs (' + aT.label + ') with its task');
  // phone layout of the pop-up
  await A.setViewport({ width: 390, height: 844 }); await openFarmSettings(A);
  await A.evaluate(() => document.getElementById('cfDeleteFarm').click()); await sleep(400);
  await A.screenshot({ path: __dirname + '/shots/44-delete-phone.png' });
  const fits = await A.evaluate(() => { const r = document.querySelector('.dz-box').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
  ok(fits, 'phone: the pop-up fits the screen');
  await A.evaluate(() => document.getElementById('dzCancel').click());
  for (const [n, p] of [['A', A], ['O', O]]) ok(!p.errs.length, n + ': no console errors ' + p.errs.join(' | '));
  // the deleted farm's other devices log the server's refusals; no script errors though
  for (const [n, p] of [['O2', O2], ['C', C]]) ok(!p.errs.some(e => e.startsWith('pageerror')), n + ': no script errors ' + p.errs.filter(e => e.startsWith('pageerror')).join(' | '));
  process.exitCode = done(); await b.close();
})();

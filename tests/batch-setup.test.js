// Batch setup (1.1.0): farm sheds ticked in the batch, birds placed, clean-out at 52 days, same/stagger fill,
// Batch jobs (ask first), weigh-ins with the Ross target, and the guide working from birds placed. Made-up farm.
const { browser, page, ok, done, sleep, BASE } = require('./helpers');
const D = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const addD = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const set = (p, sel, v) => p.evaluate((sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, sel, v);
const click = (p, sel) => p.evaluate(sel => document.querySelector(sel).click(), sel);
const settings = async (p, pg) => { await click(p, '#cwSettingsBtn'); await sleep(300); await p.evaluate(pg => document.querySelector(`#settingsTabs [data-page="${pg}"]`).click(), pg); await sleep(300); };
(async () => {
  const b = await browser();
  const A = await page(await b.createBrowserContext());
  await A.goto(BASE + 'cluckwise/index.html'); await sleep(900);
  await A.click('[data-wgo="new"]'); await A.type('#wFarmName', 'Demo Test Farm'); await A.type('#wMgrName', 'Sam');
  await Promise.all([A.waitForNavigation(), A.click('#wNewForm [type=submit]')]); await sleep(1500);
  // farm sheds 1-4 and a staff member
  await settings(A, 'farm');
  ok(await A.evaluate(() => document.getElementById('cfCleanDays').value) === '52', 'Clean-out after shows 52 days by default');
  await A.type('#cfShedInput', '1-4'); await click(A, '#cfShedAdd'); await sleep(200);
  await A.type('#cfStaffInput', 'Alex'); await click(A, '#cfStaffAdd'); await sleep(200);
  // ── New batch ──
  await click(A, '#cfAddBatch'); await sleep(400);
  const pick = await A.evaluate(() => [...document.querySelectorAll('#bmShedPick .bm-pick-chip')].map(c => c.textContent + (c.classList.contains('on') ? '*' : '')));
  ok(pick.join() === 'Shed 1*,Shed 2*,Shed 3*,Shed 4*', 'new batch: the farm sheds are offered, all ticked: ' + pick.join(' '));
  ok(await A.evaluate(() => document.getElementById('batchBreedInput').value) === 'Ross 308', 'breed starts as Ross 308');
  ok(await A.evaluate(() => { const l = document.getElementById('batchJobsNext'); return !l.hidden && l.offsetParent !== null && document.getElementById('batchJobsNextBox').checked; }), 'new batch form shows "Choose batch jobs next", ticked');
  await set(A, '#batchNumberInput', '301');
  await set(A, '#shedInputsContainer .bm-shed-row:nth-of-type(2) .shed-date-input', D(-10));
  const co1 = await A.evaluate(() => document.querySelector('#shedInputsContainer .bm-shed-row .shed-cleanout-input').value);
  ok(co1 === addD(D(-10), 52), 'clean-out fills in at chicks-in + 52 days: ' + co1);
  await click(A, '#bmStagger'); await sleep(200);
  let rows = await A.evaluate(() => [...document.querySelectorAll('#shedInputsContainer .bm-shed-row')].map(r => ({ s: r.dataset.shed, p: r.querySelector('.shed-date-input').value, c: r.querySelector('.shed-cleanout-input').value, d: r.querySelector('.bm-shed-days').textContent })));
  ok(rows.every((r, i) => r.p === addD(D(-10), i) && r.c === addD(r.p, 52) && r.d === '52 days'), 'Stagger: each shed one day later, each clean-out 52 days on: ' + rows.map(r => r.s + ' ' + r.p.slice(5) + '→' + r.c.slice(5)).join(', '));
  await set(A, '#shedInputsContainer .bm-shed-row:nth-of-type(2) .shed-birds-input', '30000');
  await click(A, '#bmSameBirds'); await sleep(100);
  // a typed clean-out stays when chicks-in changes
  await set(A, '#shedInputsContainer .bm-shed-row:nth-of-type(3) .shed-cleanout-input', addD(D(-9), 55));
  await set(A, '#shedInputsContainer .bm-shed-row:nth-of-type(3) .shed-date-input', D(-8));
  const own = await A.evaluate(() => document.querySelector('#shedInputsContainer .bm-shed-row:nth-of-type(3) .shed-cleanout-input').value);
  ok(own === addD(D(-9), 55), 'a clean-out the manager typed stays when chicks-in changes: ' + own);
  await set(A, '#shedInputsContainer .bm-shed-row:nth-of-type(3) .shed-date-input', D(-9));
  // take Shed 4 out
  await A.evaluate(() => [...document.querySelectorAll('#bmShedPick .bm-pick-chip')].find(c => c.textContent === 'Shed 4').click()); await sleep(200);
  const st = await A.evaluate(() => ({ n: document.querySelectorAll('#shedInputsContainer .bm-shed-row').length, start: document.getElementById('batchStartInput').value, hint: document.getElementById('batchEndHint').textContent, err: document.getElementById('batchFormError').hidden }));
  ok(st.n === 3 && st.start === D(-10) && /90,000 birds placed/.test(st.hint) && st.err, 'Shed 4 out: 3 sheds, start from the first chicks-in, ' + st.hint);
  await A.screenshot({ path: __dirname + '/shots/40-batch-form.png' });
  await click(A, '#addBatchBtn'); await sleep(800);
  // ── Batch jobs opens; nothing added yet ──
  const bj = await A.evaluate(() => ({ open: document.getElementById('batchJobsModal').classList.contains('open'), rows: [...document.querySelectorAll('.bj-row')].map(r => r.querySelector('.bj-name').value + (r.querySelector('input[type=checkbox]').checked ? '*' : '')), quick: document.querySelectorAll('.bj-chip.on').length, had: document.querySelectorAll('.bj-chip:disabled').length, count: document.getElementById('bjCount').textContent }));
  const before = await A.evaluate(() => TaskStore.get(CWStore.getItem('farm')).data.tasks.filter(t => t.rep).length);
  ok(bj.open && before === 0, 'Batch jobs opens after saving, nothing added yet (' + bj.count + ')');
  ok(bj.rows.filter(x => x.endsWith('*')).length === 4 && bj.quick + bj.had === 10, `four repeat jobs ticked; one-off jobs: ${bj.quick} ticked, ${bj.had} already in Frequent tasks: ` + bj.rows.join(', '));
  await A.screenshot({ path: __dirname + '/shots/41-batch-jobs.png' });
  // untick Order feed; give Dead birds to Alex
  await A.evaluate(() => { const r = [...document.querySelectorAll('.bj-row')].find(r => r.querySelector('.bj-name').value === 'Order feed'); const c = r.querySelector('input[type=checkbox]'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true }));
    const m = [...document.querySelectorAll('.bj-row')].find(r => /Dead birds/.test(r.querySelector('.bj-name').value)); const s = m.querySelector('[data-bj-who]'); s.value = 'Alex'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await click(A, '#bjAdd'); await sleep(900);
  const data = await A.evaluate(() => TaskStore.get(CWStore.getItem('farm')).data);
  const b301 = data.batches.find(x => x.number === '301');
  ok(b301 && b301.breed === 'Ross 308' && b301.sheds.length === 3 && b301.sheds.every(s => s.birds === 30000) && b301.sheds[0].cleanout === addD(D(-10), 52), 'batch saved with breed, 3 sheds, 30,000 birds placed each and 52-day clean-outs');
  const series = {}; data.tasks.filter(t => t.rep && String(t.rep.batch) === '301').forEach(t => { (series[t.name] = series[t.name] || []).push(t); });
  const end = b301.sheds.map(s => s.cleanout).sort().pop();
  const morts = series['Dead birds / mortality'] || [];
  ok(Object.keys(series).sort().join() === 'Dead birds / mortality,Record shed readings,Water meter reading', 'repeat jobs added (Order feed left out): ' + Object.keys(series).join(', '));
  ok(morts.length && morts.map(t => t.date).sort()[0] === D(0) && morts.map(t => t.date).sort().pop() === end && morts.every(t => (t.assignees || [])[0] === 'Alex'), `Dead birds: daily from today to the last clean-out (${morts.length} days), given to Alex`);
  ok(data.frequentTemplates.length === 10 && data.frequentTemplates.some(f => f.name === 'Refresh footbaths'), 'ten one-off jobs in Frequent tasks');
  const w = data.tasks.filter(t => t.source === 'auto-weight' && t.batchNumber === '301').sort((x, y) => x.date.localeCompare(y.date));
  ok(w.length && w.every(t => /Ross 308 target at day \d+: about \d\.\d\d kg/.test(t.notes || '')), `weigh-ins carry the Ross target: ${w.length} from today, e.g. "${w[0] && w[0].notes}"`);
  // ── Batch jobs again: added ones say so ──
  await settings(A, 'farm');
  await A.evaluate(() => { [...document.querySelectorAll('#cfBatchList [data-cf-batch]')].find(x => x.dataset.cfBatch === '301').click(); }); await sleep(400);
  await click(A, '#batchJobsOpenBtn'); await sleep(400);
  const again = await A.evaluate(() => ({ have: document.querySelectorAll('.bj-row.have').length, quick: document.querySelectorAll('.bj-chip:disabled').length, count: document.getElementById('bjCount').textContent }));
  ok(again.have === 3 && again.quick === 10, `opened again: ${again.have} jobs already added, ${again.quick} one-offs already there (${again.count})`);
  await click(A, '#bjSkip'); await sleep(300);
  // ── Guide: whole-shed from birds placed, with the note ──
  await click(A, '[data-ar="guide"]'); await sleep(800);
  const g = await A.evaluate(() => document.getElementById('guideModal').innerText);
  ok(/whole shed/i.test(g) && /From birds placed/.test(g) && /30,000 birds placed/.test(g) && /BIRDS PLACED|Birds placed/.test(g), 'guide: whole-shed feed and water from birds placed, with the note');
  await A.screenshot({ path: __dirname + '/shots/42-guide.png' });
  // ── Settings: clean-out after 56 days waits for Save ──
  await settings(A, 'farm');
  await set(A, '#cfCleanDays', '56');
  ok(!(await A.evaluate(() => document.getElementById('cfSaveRow').hidden)), 'changing Clean-out after shows Save / Discard');
  await click(A, '#cfSave'); await sleep(300);
  await A.setViewport({ width: 390, height: 844 }); await sleep(400);
  await settings(A, 'farm');
  await click(A, '#cfAddBatch'); await sleep(500);
  await set(A, '#shedInputsContainer .bm-shed-row:nth-of-type(2) .shed-date-input', D(60));
  const co56 = await A.evaluate(() => document.querySelector('#shedInputsContainer .bm-shed-row .shed-cleanout-input').value);
  ok(co56 === addD(D(60), 56), 'after saving 56, a new shed clean-out fills in at 56 days: ' + co56);
  // ── Phone: the form fits ──
  await A.evaluate(() => document.querySelector('#batchModal .bm-right').scrollIntoView()); await sleep(200);
  const fit = await A.evaluate(() => { const m = document.getElementById('batchModal'); return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= 391; });
  await A.screenshot({ path: __dirname + '/shots/43-batch-form-phone.png' });
  ok(fit, 'phone: the batch form fits with no sideways scroll');
  await click(A, '#batchCancelBtn'); await sleep(200);
  await settings(A, 'farm');
  await A.evaluate(() => { [...document.querySelectorAll('#cfBatchList [data-cf-batch]')].find(x => x.dataset.cfBatch === '301').click(); }); await sleep(400);
  await click(A, '#batchJobsOpenBtn'); await sleep(500);
  const fit2 = await A.evaluate(() => { const m = document.getElementById('batchJobsModal'); return m.scrollWidth <= m.clientWidth + 1; });
  await A.screenshot({ path: __dirname + '/shots/44-batch-jobs-phone.png' });
  ok(fit2, 'phone: Batch jobs fits');
  ok(!A.errs.length, 'no console errors ' + A.errs.join(' | '));
  process.exitCode = done(); await b.close();
})();

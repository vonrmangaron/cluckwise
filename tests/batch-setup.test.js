// Batch set-up (1.2.0): New batch on the Batch page, five steps (Batch · Sheds · Dates & birds · Jobs · Check),
// farm sheds, birds placed, clean-out at 52 days, stagger/same fill, jobs chosen before anything is saved,
// weigh-ins with the Ross target, editing a batch, and the guide working from birds placed. Made-up farm.
const { browser, page, ok, done, sleep, BASE, resetServer, newFarm } = require('./helpers');
const D = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const addD = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const set = (p, sel, v) => p.evaluate((sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, sel, v);
const click = (p, sel) => p.evaluate(sel => document.querySelector(sel).click(), sel);
const row = n => `#shedInputsContainer .bm-shed-row:nth-of-type(${n + 1})`;
const settings = async (p, pg) => { await click(p, '#cwSettingsBtn'); await sleep(300); await p.evaluate(pg => document.querySelector(`#settingsTabs [data-page="${pg}"]`).click(), pg); await sleep(300); };
const state = p => p.evaluate(() => ({ step: +document.querySelector('#bwSteps li.on [data-bw-go]').dataset.bwGo, next: !document.getElementById('bwNext').hidden && !document.getElementById('bwNext').disabled,
  save: !document.getElementById('addBatchBtn').hidden, err: document.getElementById('batchFormError').hidden ? '' : document.getElementById('batchFormError').textContent }));
const data = p => p.evaluate(() => TaskStore.get(CWStore.getItem('farm')).data);
(async () => {
  await resetServer();
  const b = await browser();
  const A = await page(await b.createBrowserContext());
  await A.goto(BASE + 'cluckwise/index.html'); await sleep(900);
  await newFarm(A, 'Demo Test Farm', 'Sam', 'boss1234', 'crew99'); await sleep(2500);
  await settings(A, 'farm');
  ok(await A.evaluate(() => document.getElementById('cfCleanDays').value === '52' && !document.getElementById('cfAddBatch') && !document.getElementById('cfBatchList')), 'Settings: Clean-out after 52 days; no batches in Settings any more');
  await A.type('#cfShedInput', '1-4'); await click(A, '#cfShedAdd'); await sleep(200);
  await A.type('#cfStaffInput', 'Alex'); await click(A, '#cfStaffAdd'); await sleep(200);
  await click(A, '#closeSettings'); await sleep(300);
  // ── Batch page → New batch ──
  await click(A, '[data-ar="batch"]'); await sleep(500);
  const nb = await A.evaluate(() => { const b = document.getElementById('sbfNewBatch'); return b && b.offsetParent !== null && b.getBoundingClientRect().width > 0; });
  ok(nb, 'Batch page shows New batch');
  await A.click('#sbfNewBatch'); await sleep(500);
  let s = await state(A);
  ok(s.step === 1 && !s.next && !s.save && /batch number/.test(s.err), 'step 1 of 5: Next waits for the batch number (' + s.err + ')');
  await A.screenshot({ path: __dirname + '/shots/40-step1.png' });
  await A.type('#batchNumberInput', '301'); await sleep(150);
  s = await state(A);
  ok(s.next && await A.evaluate(() => document.getElementById('batchBreedInput').value) === 'Ross 308', 'number typed: Next on; breed Ross 308');
  await A.keyboard.press('Enter'); await sleep(300);
  // ── Step 2: sheds ──
  s = await state(A);
  const pick = await A.evaluate(() => [...document.querySelectorAll('#bmShedPick .bm-pick-chip')].map(c => c.textContent + (c.classList.contains('on') ? '*' : '')));
  ok(s.step === 2 && pick.join() === 'Shed 1*,Shed 2*,Shed 3*,Shed 4*', 'Enter → step 2: the farm sheds, all ticked: ' + pick.join(' '));
  await A.evaluate(() => document.querySelector('#bmShedPick [data-bm-shed="4"]').click()); await sleep(150);
  await A.screenshot({ path: __dirname + '/shots/41-step2.png' });
  await click(A, '#bwNext'); await sleep(300);
  // ── Step 3: dates & birds ──
  s = await state(A);
  ok(s.step === 3 && !s.next && /chicks-in/.test(s.err), 'step 3: three shed rows, Next waits for the dates (' + s.err + ')');
  await set(A, row(1) + ' .shed-date-input', D(-10));
  ok(await A.evaluate(sel => document.querySelector(sel).value, row(1) + ' .shed-cleanout-input') === addD(D(-10), 52), 'clean-out fills in at chicks-in + 52 days');
  await click(A, '#bmStagger'); await sleep(200);
  const rows = await A.evaluate(() => [...document.querySelectorAll('#shedInputsContainer .bm-shed-row')].map(r => ({ s: r.dataset.shed, p: r.querySelector('.shed-date-input').value, c: r.querySelector('.shed-cleanout-input').value })));
  ok(rows.length === 3 && rows.every((r, i) => r.p === addD(D(-10), i) && r.c === addD(r.p, 52)), 'Stagger: one day apart, each clean-out 52 days on: ' + rows.map(r => r.s + ' ' + r.p.slice(5) + '→' + r.c.slice(5)).join(', '));
  await set(A, row(1) + ' .shed-birds-input', '30000'); await click(A, '#bmSameBirds');
  await set(A, row(3) + ' .shed-cleanout-input', addD(D(-8), 55));
  await set(A, row(3) + ' .shed-date-input', D(-7)); await set(A, row(3) + ' .shed-date-input', D(-8));
  ok(await A.evaluate(sel => document.querySelector(sel).value, row(3) + ' .shed-cleanout-input') === addD(D(-8), 55), 'a clean-out the manager typed stays when chicks-in changes');
  s = await state(A);
  ok(s.next && /90,000 birds placed/.test(await A.evaluate(() => document.getElementById('batchEndHint').textContent)), 'dates filled: Next on, 90,000 birds placed');
  await A.screenshot({ path: __dirname + '/shots/42-step3.png' });
  await click(A, '#bwNext'); await sleep(300);
  // ── Step 4: jobs ──
  const j = await A.evaluate(() => ({ rows: [...document.querySelectorAll('#bwJobs .bj-row')].map(r => r.querySelector('.bj-name').value + (r.querySelector('input[type=checkbox]').checked ? '*' : '')), quick: document.querySelectorAll('#bwJobs .bj-chip.on').length, had: document.querySelectorAll('#bwJobs .bj-chip:disabled').length }));
  ok((await state(A)).step === 4 && j.rows.filter(x => x.endsWith('*')).length === 4 && j.quick + j.had === 10, `step 4: four repeat jobs ticked, one-offs ${j.quick} ticked + ${j.had} already there`);
  ok((await data(A)).batches.length === 0 && (await data(A)).tasks.length === 0, 'nothing saved yet at step 4');
  await A.evaluate(() => { const r = [...document.querySelectorAll('#bwJobs .bj-row')].find(r => r.querySelector('.bj-name').value === 'Order feed'); const c = r.querySelector('input[type=checkbox]'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true }));
    const m = [...document.querySelectorAll('#bwJobs .bj-row')].find(r => /Dead birds/.test(r.querySelector('.bj-name').value)); const sel = m.querySelector('[data-bj-who]'); sel.value = 'Alex'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await A.screenshot({ path: __dirname + '/shots/43-step4.png' });
  await click(A, '#bwNext'); await sleep(300);
  // ── Step 5: check ──
  s = await state(A);
  const rv = await A.evaluate(() => document.getElementById('bwReview').innerText);
  ok(s.step === 5 && s.save && /#301/.test(rv) && /Dead birds \/ mortality/.test(rv) && /Alex/.test(rv) && !/Order feed/.test(rv) && /90,000/.test(rv), 'step 5: the check shows the batch, sheds, birds and chosen jobs; Create batch shows');
  await A.screenshot({ path: __dirname + '/shots/44-step5.png' });
  await click(A, '#addBatchBtn'); await sleep(900);
  const d1 = await data(A), b301 = d1.batches.find(x => x.number === '301');
  ok(b301 && b301.breed === 'Ross 308' && b301.sheds.length === 3 && b301.sheds.every(x => x.birds === 30000) && b301.sheds[0].cleanout === addD(D(-10), 52), 'Create batch: saved with breed, 3 sheds, birds placed and clean-outs');
  const series = {}; d1.tasks.filter(t => t.rep && String(t.rep.batch) === '301').forEach(t => { (series[t.name] = series[t.name] || []).push(t); });
  const end = b301.sheds.map(x => x.cleanout).sort().pop(), morts = series['Dead birds / mortality'] || [];
  ok(Object.keys(series).sort().join() === 'Dead birds / mortality,Record shed readings,Water meter reading', 'repeat jobs added (Order feed left out)');
  ok(morts.length && morts.map(t => t.date).sort()[0] === D(0) && morts.map(t => t.date).sort().pop() === end && morts.every(t => (t.assignees || [])[0] === 'Alex'), `Dead birds: daily from today to the last clean-out (${morts.length} days), given to Alex`);
  ok(d1.frequentTemplates.length === 10, 'one-off jobs in Frequent tasks');
  const w = d1.tasks.filter(t => t.source === 'auto-weight' && t.batchNumber === '301');
  ok(w.length && w.every(t => /Ross 308 target at day \d+: about \d\.\d\d kg/.test(t.notes || '')), `weigh-ins with the Ross target: ${w.length}`);
  // ── Edit from the batch list: any step, Save from any step ──
  if (!(await A.evaluate(() => { const e = document.querySelector('#batchesList .edit-batch'); return e && e.offsetParent; }))) { await click(A, '[data-ar="batch"]'); await sleep(400); }
  await A.evaluate(() => document.querySelector('#batchesList .edit-batch').click()); await sleep(400);
  s = await state(A);
  const st5 = await A.evaluate(() => !document.querySelector('#bwSteps [data-bw-go="5"]').disabled);
  ok(s.save && st5, 'editing: Save changes on step 1, every step can be opened');
  await A.evaluate(() => document.querySelector('#bwSteps [data-bw-go="4"]').click()); await sleep(300);
  const ed = await A.evaluate(() => ({ have: document.querySelectorAll('#bwJobs .bj-row.have').length, ticked: document.querySelectorAll('#bwJobs .bj-row input[type=checkbox]:checked').length, re: !document.getElementById('batchWeighReset').hidden }));
  ok(ed.have === 3 && ed.ticked === 0 && ed.re, 'editing step 4: 3 jobs already added, nothing new ticked, Re-create weigh-ins there');
  await click(A, '#batchCancelBtn'); await sleep(300);
  // ── One shed placed is enough; the others get a reminder ──
  await A.evaluate(() => document.getElementById('sbfNewBatch').click()); await sleep(400);
  await set(A, '#batchNumberInput', '303'); await click(A, '#bwNext'); await sleep(200);
  await A.evaluate(() => ['3', '4'].forEach(n => document.querySelector(`#bmShedPick [data-bm-shed="${n}"]`).click())); await click(A, '#bwNext'); await sleep(300);
  s = await state(A);
  ok(!s.next && /at least one shed/.test(s.err), 'no chicks-in at all: Next waits (' + s.err + ')');
  await set(A, row(1) + ' .shed-date-input', D(70)); await sleep(150);
  s = await state(A);
  const warn = await A.evaluate(() => { const w = document.getElementById('bwUnplaced'); return w.hidden ? '' : w.innerText; });
  ok(s.next && /Shed 2 has no chicks-in date yet/.test(warn), 'one shed placed: Next on, note says Shed 2 has no chicks-in yet');
  await A.screenshot({ path: __dirname + '/shots/48-one-shed.png' });
  await click(A, '#bwNext'); await sleep(200); await click(A, '#bwNext'); await sleep(300);
  ok(/Shed 2 has no chicks-in date yet/.test(await A.evaluate(() => document.getElementById('bwReview').innerText)), 'Check step repeats the reminder');
  await click(A, '#addBatchBtn'); await sleep(800);
  let d3 = await data(A), b303 = d3.batches.find(x => x.number === '303');
  const w303 = d3.tasks.filter(t => t.source === 'auto-weight' && t.batchNumber === '303');
  ok(b303 && b303.start === D(70) && b303.sheds.find(x => x.shed === '2').placement === '' && w303.length && w303.every(t => t.shedNum === '1'), `batch 303 created from Shed 1 (${w303.length} weigh-ins, all Shed 1); Shed 2 waiting`);
  const bell = await A.evaluate(() => { document.getElementById('overdueBtn') && 0; const el = document.getElementById('notifIssues'); return { badge: (document.getElementById('overdueBadge') || {}).textContent, chip: [...document.querySelectorAll('#batchesList .batch-needs-cleanout')].map(x => x.textContent).join() }; });
  ok(/Shed 2: no chicks-in yet/.test(bell.chip) && Number(bell.badge) >= 1, 'reminder on the batch list (' + bell.chip + ') and on the bell (' + bell.badge + ')');
  const ra = await A.evaluate(() => { const el = document.getElementById('cwBatchAlert'); if (!el || el.hidden) return null; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return { t: el.innerText.replace(/\s+/g, ' '), bg: cs.backgroundColor, mid: Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 2, low: innerHeight - r.bottom < 60 }; });
  await A.screenshot({ path: __dirname + '/shots/49-red-alert.png' });
  ok(ra && /Batch #303: Shed 2 has no chicks-in date/.test(ra.t) && ra.bg === 'rgb(198, 40, 40)' && ra.mid && ra.low, 'red alert floats bottom middle: ' + (ra && ra.t));
  await A.setViewport({ width: 390, height: 844 }); await sleep(300);
  await A.screenshot({ path: __dirname + '/shots/49b-red-alert-phone.png' });
  const rp = await A.evaluate(() => { const el = document.getElementById('cwBatchAlert'), nav = document.querySelector('.bottom-nav'); const r = el.getBoundingClientRect(), n = nav && nav.getBoundingClientRect(); return { fits: r.left >= 15 && r.right <= innerWidth - 15, above: !n || r.bottom <= n.top }; });
  ok(rp.fits && rp.above, 'phone: the red alert fits and sits above the bottom bar');
  await A.setViewport({ width: 1424, height: 900 }); await sleep(300);
  // the reminder opens the batch at step 3; adding the date clears it and adds Shed 2's weigh-ins
  await A.evaluate(() => [...document.querySelectorAll('#batchesList .batch-needs-cleanout')].find(x => /Shed 2/.test(x.textContent)).click()); await sleep(400);
  ok((await state(A)).step === 3, 'tapping the reminder opens the batch at Dates & birds');
  await set(A, row(2) + ' .shed-date-input', D(72)); await click(A, '#addBatchBtn'); await sleep(800);
  d3 = await data(A);
  const w2 = d3.tasks.filter(t => t.source === 'auto-weight' && t.batchNumber === '303' && t.shedNum === '2');
  const chip2 = await A.evaluate(() => [...document.querySelectorAll('#batchesList .batch-needs-cleanout')].map(x => x.textContent).join());
  const raGone = await A.evaluate(() => { const el = document.getElementById('cwBatchAlert'); return !el || el.hidden; });
  ok(w2.length && !/no chicks-in/.test(chip2) && raGone, `date added: Shed 2 gets ${w2.length} weigh-ins; the list chip and the red alert are gone`);
  // ── Guide ──
  await click(A, '[data-ar="guide"]'); await sleep(800);
  const g = await A.evaluate(() => document.getElementById('guideModal').innerText);
  ok(/From birds placed/.test(g) && /30,000 birds placed/.test(g), 'guide: whole-shed feed and water from birds placed, with the note');
  // ── Clean-out after 56 ──
  await settings(A, 'farm'); await set(A, '#cfCleanDays', '56'); await click(A, '#cfSave'); await sleep(300);
  // ── Phone ──
  await A.setViewport({ width: 390, height: 844 }); await sleep(400);
  await A.evaluate(() => document.getElementById('openBatchModalBtn').click()); await sleep(500);
  await set(A, '#batchNumberInput', '302'); await click(A, '#bwNext'); await sleep(200);
  await A.screenshot({ path: __dirname + '/shots/45-step2-phone.png' });
  await click(A, '#bwNext'); await sleep(300);
  await set(A, row(1) + ' .shed-date-input', D(60));
  ok(await A.evaluate(sel => document.querySelector(sel).value, row(1) + ' .shed-cleanout-input') === addD(D(60), 56), 'after saving 56, a new clean-out fills in at 56 days');
  const fit = await A.evaluate(() => { const m = document.getElementById('batchModal'); return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= 391; });
  await A.screenshot({ path: __dirname + '/shots/46-step3-phone.png' });
  await click(A, '#bmSameDate'); await click(A, '#bwNext'); await sleep(300);
  const fit2 = await A.evaluate(() => { const m = document.getElementById('batchModal'); return m.scrollWidth <= m.clientWidth + 1; });
  await A.screenshot({ path: __dirname + '/shots/47-step4-phone.png' });
  ok(fit && fit2, 'phone: steps 3 and 4 fit with no sideways scroll');
  ok(!A.errs.length, 'no console errors ' + A.errs.join(' | '));
  process.exitCode = done(); await b.close();
})();

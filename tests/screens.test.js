process.exitCode = 0;
// Every Manager screen with made-up data, on a device-only farm. No network.
const { browser, page, ok, done, sleep, BASE } = require('./helpers');
const D = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
(async () => {
  const b = await browser(); const p = await page(b);
  await p.goto(BASE + 'cluckwise/index.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await sleep(1200);
  await p.click('[data-wgo="new"]'); await p.type('#wFarmName', 'Demo Test Farm'); await p.type('#wMgrName', 'Sam');
  await Promise.all([p.waitForNavigation(), p.click('#wNewForm [type=submit]')]); await sleep(2000);
  // ── Settings › Farm & staff ──
  await p.evaluate(() => document.getElementById('cwSettingsBtn').click()); await sleep(500);
  await p.evaluate(() => document.querySelector('#settingsTabs [data-page="farm"]').click()); await sleep(300);
  await p.type('#cfShedInput', '1-4'); await p.click('#cfShedAdd'); await sleep(200);
  await p.type('#cfStaffInput', 'Alex'); await p.click('#cfStaffAdd'); await sleep(200);
  await p.type('#cfStaffInput', 'Jo'); await p.keyboard.press('Enter'); await sleep(200);
  await p.click('#cfManager', { clickCount: 3 }); await p.type('#cfManager', 'Sam Lee'); await sleep(100);
  const bar = await p.evaluate(() => !document.getElementById('cfSaveRow').hidden);
  await p.click('#cfSave'); await sleep(300);
  const f = await p.evaluate(() => ({ sheds: [...document.querySelectorAll('#cfShedList .cf-chip')].map(x => x.textContent.replace('✕', '').trim()), staff: [...document.querySelectorAll('#cfStaffList .cf-chip')].map(x => x.textContent.replace('✕', '').trim()), who: document.getElementById('csWhoName').textContent }));
  ok(f.sheds.join() === 'Shed 1,Shed 2,Shed 3,Shed 4' && f.staff.join() === 'Alex,Jo' && bar, 'Farm & staff: sheds 1-4, staff Alex and Jo, Save appears for name changes');
  await p.screenshot({ path: __dirname + '/shots/10-settings-farm.png' });
  // ── Batches: one that just ended (sheds 1-2), one coming (sheds 1-2) ──
  for (const [no, place, out] of [['101', D(-40), D(-2)], ['102', D(10), D(52)]]) {
    await p.evaluate(() => document.getElementById('cfAddBatch').click()); await sleep(400);
    await p.evaluate((no, place, out) => {
      const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
      set(document.getElementById('batchNumberInput'), no); set(document.getElementById('batchStartInput'), place);
      set(document.getElementById('shedCountInput'), '2');
      document.querySelectorAll('#shedInputsContainer .shed-date-input').forEach(x => set(x, place));
      document.querySelectorAll('#shedInputsContainer .shed-cleanout-input').forEach(x => set(x, out));
    }, no, place, out);
    await sleep(200); if (no === '101') await p.screenshot({ path: __dirname + '/shots/11-batch.png' });
    await p.evaluate(() => document.getElementById('addBatchBtn').click()); await sleep(500);
    const err = await p.evaluate(() => (document.getElementById('batchFormError') || {}).textContent || '');
    if (err) console.log('batch form says:', err);
  }
  await p.evaluate(() => document.getElementById('cwSettingsBtn').click()); await sleep(300);
  await p.evaluate(() => { document.querySelector('#settingsTabs [data-page="farm"]').click(); }); await sleep(300);
  const bl = await p.evaluate(() => [...document.querySelectorAll('#cfBatchList .cf-batch b')].map(x => x.textContent));
  ok(bl.join() === 'Batch #102,Batch #101', 'two batches listed in Settings: ' + bl.join());
  await p.evaluate(() => document.getElementById('closeSettings').click()); await sleep(300);
  // ── Add a task for today, edit it, complete it ──
  await p.evaluate(() => document.getElementById('sbfAddTask').click()); await sleep(400);
  const modal = await p.evaluate(() => ['editTaskModal', 'addTasksSheet'].filter(id => document.getElementById(id).classList.contains('open')));
  if (modal.includes('editTaskModal')) {
    await p.evaluate(d => { const n = document.getElementById('editTaskNameInput'); n.value = 'Check water lines'; n.dispatchEvent(new Event('input', { bubbles: true })); const dt = document.getElementById('editTaskDateInput'); dt.value = d; dt.dispatchEvent(new Event('change', { bubbles: true })); }, D(0));
    await p.screenshot({ path: __dirname + '/shots/12-add-task.png' });
    await p.evaluate(() => document.getElementById('saveEditTaskBtn').click()); await sleep(500);
  } else console.log('opened instead:', modal);
  const t1 = await p.evaluate(() => { const st = TaskStore.get(CWStore.getItem('farm')); return (st.data.tasks || []).filter(t => t.name === 'Check water lines').map(t => ({ id: t.id, date: t.date, status: t.status })); });
  ok(t1.length === 1 && t1[0].date === D(0), 'task added for today: ' + JSON.stringify(t1));
  // edit: open its window and rename
  const id = t1[0] && t1[0].id;
  await p.evaluate(() => { document.querySelector('[data-view="list"],#viewListBtn,[data-mode="list"]') && document.querySelector('[data-view="list"],#viewListBtn,[data-mode="list"]').click(); });
  await sleep(400);
  const cardSel = `.task-card[data-id="${id}"]`;
  const hasCard = await p.evaluate(s => !!document.querySelector(s), cardSel);
  ok(hasCard, 'task card on screen');
  await p.evaluate(s => document.querySelector(s + ' .task-card-top').click(), cardSel); await sleep(500);
  const det = await p.evaluate(() => document.getElementById('taskDetailModal').classList.contains('open'));
  ok(det, 'tapping a task opens its details');
  await p.evaluate(() => document.getElementById('closeTaskDetailModal').click()); await sleep(300);
  // the card's ⋯ menu › Edit (the menu's Edit button carries the task id)
  await p.evaluate(i => { const w = document.createElement('div'); w.className = 'task-menu-popup'; w.dataset.taskId = i; const e = document.createElement('button'); e.className = 'btn-edit'; w.appendChild(e); document.body.appendChild(w); e.click(); w.remove(); }, id); await sleep(400);
  ok(await p.evaluate(() => document.getElementById('editTaskModal').classList.contains('open') && document.getElementById('editTaskNameInput').value === 'Check water lines'), 'Edit opens the task with its name');
  await p.evaluate(() => { const n = document.getElementById('editTaskNameInput'); n.value = 'Check water lines in Shed 1'; n.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.evaluate(() => document.getElementById('saveEditTaskBtn').click()); await sleep(500);
  await p.evaluate(() => { document.querySelectorAll('.form-modal.open .close, .form-modal.open [id^="close"]').forEach(x => x.click()); });
  await sleep(300);
  const t2 = await p.evaluate(i => { const st = TaskStore.get(CWStore.getItem('farm')); return (st.data.tasks || []).find(t => t.id === i) || null; }, id);
  ok(t2 && t2.name === 'Check water lines in Shed 1', 'task renamed: ' + (t2 && t2.name));
  await p.evaluate(s => { const c = document.querySelector(s); const btn = c && c.querySelector('.task-complete-btn'); if (btn) btn.click(); }, cardSel); await sleep(600);
  const t3 = await p.evaluate(i => { const st = TaskStore.get(CWStore.getItem('farm')); const t = (st.data.tasks || []).find(t => t.id === i); return t && t.status; }, id);
  ok(t3 === 'done', 'task completed');
  await p.screenshot({ path: __dirname + '/shots/13-task-done.png' });
  // ── Shed prep: batch 101 cleaned out 2 days ago, chicks again in 10 days → checklists started ──
  await p.evaluate(() => document.querySelector('[data-ar="prep"]').click()); await sleep(700);
  const prep = await p.evaluate(() => { const st = TaskStore.get(CWStore.getItem('farm')); return { lists: (st.data.shedPrep || []).filter(c => !c.isTpl).map(c => c.shed + ':' + c.nextPlacement), page: document.body.innerText.includes('Shed 1') }; });
  ok(prep.lists.length === 2 && prep.lists.every(x => x.endsWith(D(10))), 'shed prep started for both sheds after clean-out, chicks ' + D(10) + ': ' + prep.lists.join(' '));
  await p.screenshot({ path: __dirname + '/shots/14-prep.png' });
  // ── Maintenance: report a problem with a photo (kept in the report on this device) ──
  await p.evaluate(() => { const c = [...document.querySelectorAll('.form-modal.open, .history-drawer.open')]; c.forEach(x => { const b = x.querySelector('[id^="close"]'); if (b) b.click(); }); });
  await p.evaluate(() => document.getElementById('topReportBtn').click()); await sleep(500);
  await p.evaluate(() => { const t = document.querySelector('#nrTypes .nr-type'); t.click(); const s = document.getElementById('nrShedInput'); s.value = '1'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
  const fileInput = await p.$('#nrPhotoInput'); await fileInput.uploadFile(__dirname + '/photo.png'); await sleep(600);
  await p.screenshot({ path: __dirname + '/shots/15-report.png' });
  await p.evaluate(() => document.getElementById('nrSaveBtn').click()); await sleep(3500);
  const rep = await p.evaluate(async () => { const f = CWFarms.readLocal(CWFarms.current().slug + '-reports'); const r = f && f.data && f.data.reports && f.data.reports[0]; return r ? { shed: r.shed, type: r.problemType, photo: (r.photoUrls[0] || '').slice(0, 23) } : null; });
  ok(rep && rep.shed === '1' && rep.photo.startsWith('data:image/jpeg'), 'problem report saved on this device with its photo: ' + JSON.stringify(rep));
  await p.evaluate(() => document.querySelector('[data-ar="maint"]').click()); await sleep(800);
  await p.screenshot({ path: __dirname + '/shots/16-maint.png' });
  // ── Changeover: batch window shows both batches, shed by shed ──
  await p.evaluate(() => { document.querySelectorAll('[id^="close"]').forEach(x => { if (x.offsetParent) x.click(); }); });
  await p.evaluate(() => document.querySelector('[data-ar="batch"]').click()); await sleep(800);
  await p.evaluate(() => { const c = document.querySelector('[data-cb]'); if (c) c.click(); }); await sleep(600);
  const co = await p.evaluate(() => { const m = document.getElementById('cwBatchInfoModal'); return { open: m && m.classList.contains('open'), txt: m ? m.innerText.replace(/\s+/g, ' ').slice(0, 300) : '' }; });
  ok(co.open && /Batch #102/.test(co.txt) && /SHED AGE/i.test(co.txt), 'batch window opens with each shed: ' + co.txt.slice(0, 160));
  await p.screenshot({ path: __dirname + '/shots/17-batch-window.png' });
  await p.evaluate(() => { document.querySelectorAll('[id^="close"]').forEach(x => { if (x.offsetParent) x.click(); }); });
  // ── Routine, Guide, History, Settings pages ──
  for (const ar of ['routine', 'guide', 'history']) { await p.evaluate(a => document.querySelector(`[data-ar="${a}"]`).click(), ar); await sleep(700); await p.screenshot({ path: `shots/18-${ar}.png` }); await p.evaluate(() => { document.querySelectorAll('[id^="close"]').forEach(x => { if (x.offsetParent) x.click(); }); }); await sleep(200); }
  await p.evaluate(() => document.getElementById('cwSettingsBtn').click()); await sleep(400);
  for (const pg of ['farm', 'share', 'calendar', 'weather', 'workers', 'alerts', 'backup', 'appearance']) { await p.evaluate(x => document.querySelector(`#settingsTabs [data-page="${x}"]`).click(), pg); await sleep(250); await p.screenshot({ path: `shots/19-settings-${pg}.png` }); }
  const sh = await p.evaluate(() => document.getElementById('shBody').innerText);
  ok(/on this device only/i.test(sh) && /Share this farm/.test(sh), 'Sharing page offers to share the device-only farm');
  // phone width
  await p.setViewport({ width: 390, height: 844 }); await p.reload(); await sleep(1800); await p.screenshot({ path: __dirname + '/shots/20-phone.png' });
  ok(!p.errs.length, 'no console errors: ' + p.errs.join(' | '));
  console.log('blocked:', [...new Set(p.blocked)]);
  process.exitCode = done(); await b.close();
})();

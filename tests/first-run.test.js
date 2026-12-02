process.exitCode = 0;
const { browser, page, ok, done, sleep, BASE } = require('./helpers');
(async () => {
  const b = await browser(); const p = await page(b);
  await p.goto(BASE + 'cluckwise/index.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await sleep(1500);
  const w = await p.evaluate(() => ({ shown: !document.getElementById('cwWelcome').hidden, farms: CWFarms.list().length, keys: Object.keys(localStorage) }));
  ok(w.shown && w.farms === 0, 'first open: empty app, welcome screen, no farm');
  await p.screenshot({ path: __dirname + '/shots/01-welcome.png' });
  await p.click('[data-wgo="new"]'); await sleep(200);
  await p.type('#wFarmName', 'Demo Test Farm'); await p.type('#wMgrName', 'Sam');
  await p.screenshot({ path: __dirname + '/shots/02-new.png' });
  await Promise.all([p.waitForNavigation(), p.click('#wNewForm [type=submit]')]); await sleep(2200);
  const a = await p.evaluate(() => ({ welcome: !document.getElementById('cwWelcome').hidden, name: document.getElementById('sbFarmName').textContent, title: document.title, cur: CWFarms.current(), keys: Object.keys(localStorage).sort() }));
  ok(!a.welcome && a.name === 'Demo Test Farm' && a.cur && a.cur.shared === false, 'farm created, on this device only: ' + JSON.stringify(a.cur));
  ok(a.keys.every(k => k.startsWith('cluckwise_app_')), 'every saved name starts with cluckwise_app_: ' + a.keys.join(', '));
  await p.screenshot({ path: __dirname + '/shots/03-empty-farm.png' });
  console.log('errors:', p.errs, 'blocked:', [...new Set(p.blocked)]);
  process.exitCode = done(); await b.close();
})();

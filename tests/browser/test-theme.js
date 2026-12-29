// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Farbschema: von Haus aus hell, auch auf einem dunkel gestellten Gerät; Schalter hell → dunkel → wie das Gerät (lädt neu, damit
// Diagramme mitziehen); Wahl bleibt nach dem Neuladen; am Handy steht der Schalter unter „Seite anpassen“ statt in der Kopfzeile;
// eine alte Wahl aus dem früheren dunklen Design gilt einmalig nicht mehr. node test-theme.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { tap } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');
const LIGHT = 'rgb(244, 245, 247)', DARK = 'rgb(16, 22, 29)';

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  async function page(colorScheme, { width = 1280, seed = null } = {}) {
    const p = await (await b.newContext({ viewport: { width, height: 844 }, colorScheme })).newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(s => { if (localStorage.getItem('seeded')) return; localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s || {})) localStorage.setItem(k, JSON.stringify(v)); }, seed);
    await p.route('**/stock-data/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
    await p.route(/tradingview|finnhub\.io|news-data|fund-data|note-|swing\.json|live-data/, r => r.abort());
    await p.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' });
    await p.waitForTimeout(500);
    return p;
  }
  const state = p => p.evaluate(() => ({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, meta: document.querySelector('meta[name="theme-color"]').content, pref: window.RojkoTheme.get(), series: PAL.series1, label: (document.querySelector('[data-theme-set][aria-pressed="true"]') || {}).textContent || '', old: !!document.querySelector('.appbar .theme-btn'), hash: location.hash }));
  const isLight = s => s.theme === 'light' && s.bg === LIGHT && s.meta === '#ffffff';
  const isDark = s => s.theme === 'dark' && s.bg === DARK && s.meta === '#171f28';
  const reload = (p, what) => Promise.all([p.waitForNavigation({ waitUntil: 'load' }), what()]).then(() => p.waitForTimeout(300));

  // ohne Wahl: hell – auch wenn das Gerät dunkel gestellt ist
  const d = await page('dark');
  let s = await state(d);
  const lightSeries = s.series;
  check(isLight(s) && s.pref === 'light', `Gerät dunkel, keine Wahl: hell (${s.bg})`);
  try { await d.screenshot({ path: `${out}/theme-light.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }
  const l = await page('light');
  s = await state(l);
  check(isLight(s) && s.pref === 'light', `Gerät hell: hell (${s.bg})`);

  // Wahl in den Einstellungen: hell → dunkel → wie das Gerät → hell
  const choose = async (p, k) => { if (!/einstellungen/.test(await p.evaluate(() => location.hash))) { await p.click('#setBtn'); await p.waitForSelector('[data-theme-set]'); await p.waitForTimeout(400); } await tap(p, `[data-theme-set="${k}"]`); };
  await d.click('#setBtn'); await d.waitForSelector('[data-theme-set]'); await d.waitForTimeout(400);
  s = await state(d);
  check(!s.old && s.label === 'Hell', `kein Schalter mehr in der Kopfzeile, in den Einstellungen ist „${s.label}“ gewählt`);
  await reload(d, () => choose(d, 'dark'));
  s = await state(d);
  check(s.pref === 'dark' && isDark(s) && s.series !== lightSeries && s.label === 'Dunkel' && s.hash === '#einstellungen', `Dunkel: Seite neu geladen und noch offen, Diagrammfarben ziehen mit (${s.bg}, ${s.series})`);
  await choose(d, 'auto'); await d.waitForTimeout(400);   // wie das Gerät: auch dunkel, also kein Neuladen nötig
  s = await state(d);
  check(s.pref === 'auto' && isDark(s) && s.label === 'Wie das Gerät', `Wie das Gerät (${s.theme})`);
  await d.reload({ waitUntil: 'load' }); await d.waitForTimeout(300);
  s = await state(d);
  check(s.pref === 'auto' && isDark(s), 'Wahl bleibt nach dem Neuladen');
  await reload(d, () => choose(d, 'light'));
  s = await state(d);
  check(s.pref === 'light' && isLight(s), 'wieder hell');

  // Handy: gleicher Weg über das Zahnrad
  const m = await page('light', { width: 390 });
  await reload(m, () => choose(m, 'dark'));
  s = await state(m);
  check(s.pref === 'dark' && isDark(s), 'Handy: über das Zahnrad auf dunkel gestellt');

  // alte Wahl aus dem früheren Design (ohne Vermerk „papier“): einmalig hell, danach zählt die eigene Wahl wieder
  const o = await page('light', { seed: { 'dtd-theme': 'dark' } });
  s = await state(o);
  check(s.pref === 'light' && isLight(s) && await o.evaluate(() => localStorage.getItem('dtd-look') === '"papier"' && localStorage.getItem('dtd-theme') === null), 'alte Wahl „dunkel“ gilt im neuen Design einmalig nicht');
  await reload(o, () => choose(o, 'dark'));
  await o.reload({ waitUntil: 'load' });
  s = await state(o);
  check(s.pref === 'dark' && isDark(s), 'danach bleibt die eigene Wahl bestehen');

  check(!errs.length, `Keine Skriptfehler${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

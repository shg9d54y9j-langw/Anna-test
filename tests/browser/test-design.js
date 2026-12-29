// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Aufbau: Computer mit Menü links (vier Bereiche mit ihren Seiten, offene Seite hervorgehoben), eigener Knopf für die Bots nur, wenn
// eingeblendet; Tablet mit Bereichen oben und Umschalter für die Seiten; Handy mit den vier Bereichen in der Leiste unten, jeder
// merkt sich seine Seite, kurze Einleitungen; nirgends zu breit. node test-design.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { showBots, tap } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');
const ORDER = 'home,portfolio,watchlist,journal,ideen,suchen,markt,wissen,budget,vermoegen,rechner';

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  async function page(vp, { bots = false } = {}) {
    const p = await (await b.newContext({ viewport: vp })).newPage();
    p.on('pageerror', e => errs.push(e.message));
    if (bots) await showBots(p);
    await p.route('**/stock-data/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
    await p.route(/tradingview|finnhub\.io|news-data|fund-data|note-|swing\.json|live-data/, r => r.abort());
    return p;
  }
  const wide = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  // Computer: Menü links mit Bereichen und Seiten
  const d0 = await page({ width: 1440, height: 900 });
  await d0.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' }); await d0.waitForTimeout(500);
  check(await d0.evaluate(() => { const b = document.getElementById('botsBtn'); return b.hidden && getComputedStyle(b).display === 'none'; }), 'Bots von Haus aus verborgen: kein Knopf in der Kopfzeile');
  await d0.context().close();
  const d = await page({ width: 1440, height: 900 }, { bots: true });   // Bots in den Einstellungen eingeblendet
  await d.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' });
  await d.waitForTimeout(800);
  const side = await d.evaluate(() => {
    const nav = document.querySelector('.tabs'), cs = getComputedStyle(nav), r = nav.getBoundingClientRect(), seen = s => [...nav.querySelectorAll(s)].filter(e => e.offsetParent);
    return { dir: cs.flexDirection, w: Math.round(r.width), left: Math.round(r.left), heads: seen('.tab-h').map(e => e.textContent.trim()).join(), order: seen('.tab').map(t => t.dataset.view).join(),
      main: Math.round(document.querySelector('main').getBoundingClientRect().left) };
  });
  check(side.dir === 'column' && side.left === 0 && side.w > 200 && side.main >= side.w, `Menü links (${side.w} px), Inhalt daneben ab ${side.main} px`);
  check(side.order === ORDER && /Depot,Ideen,Geld$/.test(side.heads), `Bereiche mit ihren Seiten, ohne Bots: ${side.heads} · ${side.order}`);
  // eigener Knopf für die Bots in der Kopfzeile
  const bb = await d.evaluate(() => { const b = document.getElementById('botsBtn'); return { inBar: !!b.closest('.appbar'), text: b.innerText.trim(), label: b.getAttribute('aria-label') }; });
  check(bb.inBar && /^Bots/.test(bb.text) && /Tagesempfehlung/.test(bb.label), `Knopf oben in der Kopfzeile (${JSON.stringify(bb)})`);
  await d.click('#botsBtn'); await d.waitForTimeout(500);
  const bv = await d.evaluate(() => ({ view: document.querySelector('#views > .view:not([hidden])').id, cur: document.getElementById('botsBtn').getAttribute('aria-current'), tabSel: document.querySelectorAll('.tabs [aria-current]').length, parts: [...document.querySelectorAll('#bot > .viewswitch [data-view]')].filter(x => x.offsetParent).map(x => x.dataset.view).join() }));
  check(bv.view === 'bot' && bv.cur === 'page' && bv.tabSel === 0 && bv.parts === 'bot,daily', `Knopf öffnet Trend-Bot | Copy-Trading, als aktiv markiert (${JSON.stringify(bv)})`);
  await d.goto(`http://localhost:${port}/#home`); await d.waitForTimeout(400);
  check(await d.evaluate(() => !document.getElementById('botsBtn').hasAttribute('aria-current')), 'auf der Startseite ist der Knopf nicht markiert');
  const sel = await d.evaluate(() => { const t = document.querySelector('.tabs .tab[aria-current="page"]'); return { id: t.dataset.view, bg: getComputedStyle(t).backgroundColor, n: document.querySelectorAll('.tabs .tab[aria-current]').length }; });
  check(sel.id === 'home' && sel.n === 1 && sel.bg !== 'rgba(0, 0, 0, 0)', `offene Seite hervorgehoben (${sel.bg})`);
  await d.focus('#tab-vermoegen'); await d.keyboard.press('Enter'); await d.waitForTimeout(500);
  check(await d.evaluate(() => location.hash === '#vermoegen' && document.getElementById('tab-vermoegen').getAttribute('aria-current') === 'page'), 'mit der Tastatur zu bedienen');
  const bar = await d.evaluate(() => { const a = document.querySelector('.appbar'); return [getComputedStyle(a).position, Math.round(a.getBoundingClientRect().height)]; });
  check(bar[0] === 'sticky' && bar[1] <= 64, `Kopfzeile bleibt oben (${bar.join(', ')} px)`);
  for (const v of ['home', 'portfolio', 'aktie/KO', 'suchen', 'ideen', 'einstellungen']) { await d.goto(`http://localhost:${port}/#${v}`); await d.waitForTimeout(600); check(await wide(d), `Computer ${v}: nichts zu breit`); }
  try { await d.goto(`http://localhost:${port}/#home`); await d.waitForTimeout(500); await d.screenshot({ path: `${out}/design-desk.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }

  // Tablet: Bereiche oben, Seiten im Umschalter
  const t = await page({ width: 900, height: 1000 });
  await t.goto(`http://localhost:${port}/#markt`, { waitUntil: 'load' });
  await t.waitForTimeout(600);
  const tab = await t.evaluate(() => { const seen = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent); return { dir: getComputedStyle(document.querySelector('.tabs')).flexDirection, heads: seen('.tabs .tab-h').map(e => e.textContent.trim()).join(), pages: seen('.tabs .tab').length, on: seen('.tabs .tab-h.on').map(e => e.dataset.group).join(), sw: seen('#markt > .viewswitch a').map(e => e.dataset.view).join(), cur: seen('#markt > .viewswitch [aria-current]').map(e => e.dataset.view).join() }; });
  check(tab.dir === 'row' && tab.heads === 'Start,Depot,Ideen,Geld' && tab.pages === 0 && tab.on === 'ideas' && tab.sw === 'ideen,suchen,markt,wissen' && tab.cur === 'markt', `Tablet: vier Bereiche oben, darunter die Seiten (${JSON.stringify(tab)})`);
  check(await wide(t), 'Tablet: nichts zu breit');

  // Handy: Leiste unten, kurze Einleitungen
  const m = await page({ width: 390, height: 844 });
  await m.goto(`http://localhost:${port}/#portfolio`, { waitUntil: 'load' });
  await m.waitForTimeout(800);
  const mob = await m.evaluate(() => ({ tabs: getComputedStyle(document.querySelector('.tabs')).display, nav: getComputedStyle(document.querySelector('.bottomnav')).display, on: (document.querySelector('.bottomnav button.on') || {}).dataset?.go }));
  check(mob.tabs === 'none' && mob.nav === 'grid' && mob.on === 'depot', `Handy: Leiste unten, Depot hervorgehoben (${JSON.stringify(mob)})`);
  const leads = [];
  for (const v of [...ORDER.split(','), 'setup', 'einstellungen']) {
    await m.evaluate(h => { location.hash = h; }, v); await m.waitForTimeout(350);
    leads.push(...await m.$$eval('#views > .view:not([hidden]) > .view-head .lead', (l, name) => l.filter(e => e.offsetParent).map(e => ({ v: name, cut: e.scrollHeight > e.clientHeight + 1, lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) })), v));
  }
  check(leads.length > 0 && leads.every(l => !l.cut && l.lines <= 2), `Einleitungen am Handy: ganz zu lesen, höchstens zwei Zeilen (${leads.map(l => `${l.v} ${l.lines}${l.cut ? ' abgeschnitten' : ''}`).join(', ')})`);
  const btns = await m.$$eval('.bottomnav button', l => l.map(b => b.dataset.go).join());
  check(btns === 'home,depot,ideas,geld', `Leiste unten: vier Bereiche (${btns})`);
  const fit = await m.$$eval('.bottomnav button span', l => l.filter(s => s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().right > innerWidth).map(s => s.textContent));
  check(!fit.length, `Leiste unten: jede Beschriftung passt (${fit.join(', ') || 'alle'})`);
  // eingeblendete Bots am Handy
  const mB = await page({ width: 390, height: 844 }, { bots: true });
  await mB.goto(`http://localhost:${port}/#portfolio`, { waitUntil: 'load' }); await mB.waitForTimeout(800);
  const direct = await mB.evaluate(async () => { location.hash = 'daily'; await new Promise(r => setTimeout(r, 400)); return [document.getElementById('botsBtn').getAttribute('aria-current'), !document.getElementById('daily').hidden, document.querySelectorAll('.bottomnav button.on').length]; });
  check(direct[0] === 'page' && direct[1] && direct[2] === 0, `#daily öffnet Copy-Trading, Knopf oben markiert (${direct})`);
  const mb = await mB.evaluate(() => { const b = document.getElementById('botsBtn'), r = b.getBoundingClientRect(), g = document.getElementById('sessions').getBoundingClientRect(); return { text: b.innerText.trim(), sameRow: Math.abs((r.top + r.bottom) / 2 - (g.top + g.bottom) / 2) < 12, right: Math.round(r.right) }; });
  check(/^Bots/.test(mb.text) && mb.sameRow && mb.right <= 390, `Handy: Knopf „Bots“ in einer Zeile mit den Börsenzeiten (${JSON.stringify(mb)})`);
  check(await wide(m) && await wide(mB), 'Handy: nichts zu breit');

  check(!errs.length, `Keine Skriptfehler${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

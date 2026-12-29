// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// „Startseite und Bereiche“: Karten der Startseite aus- und umsortieren, Seiten und Bots ein- und ausblenden, bleibt nach dem
// Neuladen; ausgeblendete Seiten fehlen in Menü und Umschalter, sind über Links aber erreichbar; Einstellungen aus der alten Ordnung
// werden übernommen; „Alles offen“ und „Übersichtlich“; Zurücksetzen. node test-layout.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, tap } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8'), fund = fs.readFileSync(path.join(__dirname, 'fixtures', 'fund.json'), 'utf8');
const PAGES = 'portfolio,watchlist,journal,ideen,suchen,markt,wissen,budget,vermoegen,rechner';

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const SEED = { 'dtd-portfolio': [{ id: 'a', sym: 'NVDA', buy: 150, qty: 10 }], 'dtd-watch': ['AAPL'], 'dtd-swipe-hint': true, 'dtd-wn-seen': 'x' };
  async function open(viewport, seed = {}) {
    const ctx = await b.newContext({ viewport, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
    ctx.setDefaultTimeout(10000);
    await offline(ctx, { 'stock-data/stocks.json': stocks, 'fund-data/fund.json': fund });
    await ctx.addInitScript(s => { if (localStorage.getItem('seeded')) return; localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, { ...SEED, ...seed });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' });
    await p.waitForSelector('#ovSmart [data-home="depot"]'); await p.waitForTimeout(700);
    return p;
  }
  const p = await open({ width: 390, height: 844 });
  const cards = () => p.$$eval('#ovSmart > [data-home]', l => l.map(x => x.dataset.home));
  const hash = async h => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(500); };
  const first = await cards();
  console.log('  Start:', JSON.stringify(first));
  await tap(p, '#home .home-custom [data-layout-open]'); await p.waitForSelector('#layBody'); await p.waitForTimeout(400);
  const views = await p.$$eval('#layBody input[data-lay="view"]', l => l.map(e => e.dataset.id).join());
  check(views === `${PAGES},bots`, `alle Seiten außer der Startseite und „Bots und Copy-Trading“ wählbar (${views})`);
  try { await p.screenshot({ path: `${out}/layout-drawer.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }
  // „Bots und Copy-Trading“ sind von Haus aus ausgeblendet; ein Haken blendet den Knopf ein
  const bots = () => p.evaluate(() => ({ hidden: document.getElementById('botsBtn').hidden, shown: getComputedStyle(document.getElementById('botsBtn')).display !== 'none' }));
  const b0 = await bots(), c0 = await p.$eval('#layBody input[data-lay="view"][data-id="bots"]', e => e.checked);
  check(b0.hidden && !b0.shown && !c0, `Bots von Haus aus ausgeblendet (${JSON.stringify(b0)}, Haken ${c0})`);
  await tap(p, '#layBody input[data-lay="view"][data-id="bots"]');
  const b1 = await bots();
  check(!b1.hidden && b1.shown, `Haken gesetzt: Knopf für die Bots erscheint (${JSON.stringify(b1)})`);
  // Karten: Marktlage aus, Depot vor „Heute wichtig“; Seiten: Rechner und der ganze Bereich „Ideen“ aus
  await tap(p, '#layBody input[data-lay="top"][data-id="market"]');
  await tap(p, '#layBody [data-lay-move][data-id="depot"][data-dir="-1"]');
  for (const id of ['rechner', 'ideen', 'suchen', 'markt', 'wissen']) await tap(p, `#layBody input[data-lay="view"][data-id="${id}"]`);
  await p.waitForTimeout(300);
  const t1 = await cards(), bar = () => p.$$eval('.bottomnav [data-go]', l => l.map(e => e.dataset.go).join());
  console.log('  Danach:', JSON.stringify(t1));
  check(!t1.includes('market') && t1.indexOf('depot') === 0 && t1.indexOf('brief') === 1, 'Marktlage ausgeblendet, Depot ganz oben');
  check(await bar() === 'home,depot,geld', `Bereich „Ideen“ fehlt in der Leiste (${await bar()})`);
  // bleibt nach dem Neuladen
  await p.reload(); await p.waitForSelector('#ovSmart [data-home="depot"]'); await p.waitForTimeout(700);
  check(!(await bots()).hidden && await bar() === 'home,depot,geld' && JSON.stringify(await cards()) === JSON.stringify(t1), 'Einstellungen bleiben nach dem Neuladen');
  // ausgeblendete Seite: fehlt im Umschalter, über einen Link trotzdem erreichbar
  const pages = v => p.$$eval(`#${v} > .viewswitch [data-view]`, l => l.filter(e => e.offsetParent).map(e => e.dataset.view).join());
  await hash('budget');
  check(await pages('budget') === 'budget,vermoegen', `Umschalter ohne „Rechner“ (${await pages('budget')})`);
  await hash('sparplan');
  check(await p.evaluate(() => !document.getElementById('rechner').hidden) && await pages('rechner') === 'budget,vermoegen,rechner', 'über einen Link öffnet sich der Rechner trotzdem und steht dann im Umschalter');
  // Bots wieder weg, über die Adresse erreichbar
  await hash('home'); await tap(p, '#home .home-custom [data-layout-open]'); await p.waitForSelector('#layBody'); await p.waitForTimeout(400);
  await tap(p, '#layBody input[data-lay="view"][data-id="bots"]');
  check((await bots()).hidden, 'Haken entfernt: Knopf wieder weg');
  await p.click('#drawerClose'); await p.waitForTimeout(500);
  await hash('bot');
  check(await p.evaluate(() => !document.getElementById('bot').hidden && document.getElementById('botsBtn').hidden), 'Trend-Bot über Link trotzdem erreichbar');
  // Karten: „Alles offen“ klappt jede Karte auf, „Übersichtlich“ wieder zu
  const folds = async on => { await hash('einstellungen'); await tap(p, `[data-folds-set="${on}"]`); await p.waitForTimeout(300); await hash('portfolio'); return p.$$eval('#portfolio .is-folded', l => l.filter(e => e.offsetParent).length); };
  await hash('portfolio');
  const f0 = await p.$$eval('#portfolio .is-folded', l => l.filter(e => e.offsetParent).length), f1 = await folds(true), f2 = await folds(false);
  check(f0 > 0 && f1 === 0 && f2 === f0, `„Alles offen“ und „Übersichtlich“ (${f0} → ${f1} → ${f2} zugeklappte Karten)`);
  // zurücksetzen, diesmal über die Einstellungen
  await hash('einstellungen'); await tap(p, '[data-set="layout"]'); await p.waitForSelector('#layBody'); await p.waitForTimeout(400);
  await tap(p, '#layBody [data-lay-reset]'); await p.waitForTimeout(400);
  await p.click('#drawerClose'); await p.waitForTimeout(500); await hash('home');
  check((await bots()).hidden && await bar() === 'home,depot,ideas,geld' && JSON.stringify(await cards()) === JSON.stringify(first), 'Zurücksetzen zeigt alles wieder, Bots bleiben ausgeblendet');
  const ov = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check(ov[0] <= ov[1], 'kein seitliches Scrollen');
  // „hidden“ gilt überall: Kein ausgeblendetes Element ist zu sehen, weil eine Klasse ein display setzt
  const peek = [];
  for (const v of [...PAGES.split(','), 'daily', 'bot', 'einstellungen', 'aktie/NVDA', 'setup']) { await hash(v); peek.push(...await p.evaluate(v => [...document.querySelectorAll('[hidden]')].filter(e => { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && e.getClientRects().length; }).map(e => `${v}: ${e.tagName}${e.id ? `#${e.id}` : ''}`), v)); }
  check(!peek.length, `nichts Ausgeblendetes ist zu sehen${peek.length ? ` – ${[...new Set(peek)].slice(0, 6).join(', ')}` : ''}`);
  // Einstellungen aus der alten Ordnung (sieben Bereiche, zwei Kartenlisten) gelten sinngemäß weiter
  const o = await open({ width: 1280, height: 900 }, { 'dtd-layout': { hide: ['markt', 'tools'], homeHide: ['today', 'alerts'], top: ['alerts', 'depot'], dash: ['rules'] } });
  const l = await o.evaluate(() => window.DTD.layout.get()), rail = await o.$$eval('.tabs .tab', x => x.filter(e => e.offsetParent).map(e => e.dataset.view).join());
  check(l.v === 2 && l.homeHide.join() === 'dates' && rail === 'home,portfolio,watchlist,journal,ideen,wissen,budget,vermoegen,rechner', `alte Einstellungen übernommen: Markt und Suche bleiben ausgeblendet (${rail})`);

  check(!errs.length, `Keine Skriptfehler${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

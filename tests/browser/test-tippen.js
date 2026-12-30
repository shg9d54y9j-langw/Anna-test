// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Ein Tipp geht nie ins Leere: Solange ein Finger aufliegt, tauscht keine Seite etwas aus – auch nicht beim Laden, wenn die Daten nach und
// nach eintreffen. Danach erscheint das Neue trotzdem. node test-tippen.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { allOpen } = require('./helpers');
const FIX = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8'), TMP = n => fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', n), 'utf8');
const PAGES = ['home', 'portfolio', 'watchlist', 'journal', 'ideen', 'suchen', 'markt', 'wissen', 'budget', 'vermoegen', 'rechner', 'einstellungen', 'aktie/NVDA'];
const market = { updated: '2026-11-09T20:00:00Z', rules: { volCalm: 15, volHigh: 25 }, overall: { light: 'yellow', score: 1, parts: 3, sizeFactor: 0.8 }, macro: { nfci: { value: -0.5, light: 'green', asOf: '2026-11-06' } },
  assets: [{ key: 'spx', name: 'S&P 500', last: 6800, chg1d: 0.4, distSma200: 5.1, ret12m: 14, vol20: 17, light: 'green' }] };
const FILES = { 'stock-data/stocks.json': FIX('stocks.json'), 'fund-data/fund.json': FIX('fund.json'), 'stock-data/swing.json': FIX('swing.json'), 'fx-data/fx.json': TMP('fx.json'), 'model-data/model.json': TMP('model.json'),
  'stock-data/note-track.json': TMP('nt-track.json'), 'live-data/market.json': JSON.stringify(market) };
const seed = () => {
  const d = new Date().toISOString().slice(0, 10), set = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  if (localStorage.getItem('dtd-welcome')) return;
  set('dtd-welcome', '1'); set('dtd-watch', ['KO', 'AAPL']);
  set('dtd-portfolio', [{ id: 'b', sym: 'SAP.DE', buy: 200, qty: 4, date: '2026-03-02' }, { id: 'a', sym: 'NVDA', buy: 150, qty: 10, date: '2026-01-02' }]);
  set('daytrade-journal-v1', [{ id: 'j1', ts: '2026-11-02T10:00:00Z', date: '02.11.26, 11:00', sym: 'AMD', dir: 'Long', in: 100, out: 120, qty: 3, note: 'x' }]);
  set('dtd-budget', { v: 1, items: [{ id: 'x1', d, a: 45, t: 'out', c: 'food', n: 'Billa' }, { id: 'x2', d, a: 2500, t: 'in', c: 'lohn', n: 'Gehalt' }], goals: [], limits: { food: 300 } });
  set('dtd-net', { v: 1, items: [{ id: 'nabcde1', k: 'konto', n: 'Bank', a: 1200, t: d }], hist: {} });
};

(async () => {
  const [port] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [], lines = [];
  async function look(page) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Vienna', locale: 'de-AT', reducedMotion: 'reduce', serviceWorkers: 'block' });
    // Antworten kommen gestaffelt, wie über ein Mobilfunknetz: jede Datei 0,15 bis 2,5 Sekunden nach der Anfrage
    let k = 0; const wait = ms => new Promise(ok => setTimeout(ok, ms));
    await ctx.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), async r => {
      const url = r.request().url().split('?')[0], hit = Object.keys(FILES).find(f => url.endsWith(`/${f}`));
      await wait(150 + (k++ * 370) % 2350);
      return (hit ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: FILES[hit] }) : /raw\.githubusercontent\.com$/.test(new URL(url).hostname) ? r.fulfill({ status: 404, body: '' }) : r.abort()).catch(() => {});
    });
    await allOpen(ctx); await ctx.addInitScript(seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(`${page}: ${e.message}`));
    await p.goto(`http://localhost:${port}/#${page}`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => document.querySelector('.view:not([hidden]) :is(button, a, summary)'), null, { timeout: 15000 });
    const id = page.split('/')[0], lost = new Set(); let drawn = 0;
    await p.evaluate(v => { window.__n = 0; new MutationObserver(m => { window.__n += m.filter(x => x.removedNodes.length).length; }).observe(document.getElementById(v), { childList: true, subtree: true }); }, id);
    // Finger auf eine freie Stelle legen, 0,6 Sekunden halten, loslassen: Kein Knopf, der beim Auflegen da war, darf inzwischen fehlen
    await p.mouse.move(3, 400);
    for (let t = 0; t < 7; t++) {
      if (t === 5) await p.evaluate(() => { for (const n of ['stocks', 'fund', 'swing', 'firms', 'fx', 'recent']) { const d = window.DTD.shared.get(n); if (d) d.updated = `neu ${n}`; window.dispatchEvent(new CustomEvent('dtd:shared', { detail: n })); } window.dispatchEvent(new Event('dtd:market')); });   // Zeitgeber laufen schon, dann erst der Finger
      await p.mouse.down();
      await p.evaluate(() => { window.__els = [...document.querySelectorAll('button, a[href], summary, input, select')].filter(e => e.getClientRects().length && !e.closest('.toast')); });
      await p.waitForTimeout(600);
      for (const x of await p.evaluate(() => window.__els.filter(e => !e.isConnected).map(e => (e.innerText || e.getAttribute('aria-label') || e.id || e.tagName).replace(/\s+/g, ' ').slice(0, 30)))) lost.add(x);
      const was = await p.evaluate(() => window.__n); await p.mouse.up(); await p.waitForTimeout(170);
      if (await p.evaluate(() => window.__n) > was) drawn++;
    }
    lines.push(`${page}: nach dem Loslassen ${drawn}× neu gezeichnet`);
    if (lost.size) fails.push(`${page}: ${lost.size} Knöpfe unter dem Finger ausgetauscht (${[...lost].slice(0, 5).join(' | ')})`);
    await ctx.close();
  }
  // Die Schranke selbst (data.js, quiet): Reihenfolge, Feld verlassen, langes Drücken, Schieberegler – mit Maus und mit Finger
  async function gate() {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await ctx.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort()); await allOpen(ctx); await ctx.addInitScript(seed);
    const p = await ctx.newPage(), check = (ok, msg) => { lines.push(`Schranke: ${msg}`); if (!ok) fails.push(`Schranke: ${msg}`); };
    p.on('pageerror', e => errs.push(`Schranke: ${e.message}`));
    await p.goto(`http://localhost:${port}/#vermoegen`, { waitUntil: 'load' }); await p.waitForFunction(() => window.DTD && window.DTD.shared && window.DTD.shared.quiet, null, { timeout: 15000 });
    await p.evaluate(() => { const f = document.createElement('div'); f.id = 'probe'; f.style.cssText = 'position:fixed;left:0;top:300px;z-index:9999;background:#fff;width:390px;height:160px'; f.innerHTML = '<input id="pF"><button id="pB" type="button" style="display:block;width:200px;height:50px">Tipp</button><input id="pR" type="range" style="width:200px">'; document.body.append(f); window.__o = []; document.getElementById('pB').addEventListener('click', () => window.__o.push('Klick')); });
    const at = async sel => { const r = await p.$eval(sel, e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); return r; };
    const put = n => p.evaluate(n => { window.DTD.shared.quiet(() => window.__o.push(n)); }, n), seen = async () => (await p.evaluate(() => window.__o.splice(0))).join();
    await put('neu'); check(await seen() === 'neu', 'ohne Finger wird sofort gezeichnet');
    const [bx, by] = await at('#pB');
    await p.focus('#pF'); await p.mouse.move(bx, by); await p.mouse.down(); await put('neu'); await p.waitForTimeout(350);
    const a = await seen(); await p.mouse.up(); await p.waitForTimeout(120);
    const c = await seen(); check(a === '' && c === 'Klick,neu', `Feld verlassen und Knopf drücken: erst der Klick, dann das Neue (${a || '–'} / ${c})`);
    const cdp = await ctx.newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', bx, by); await put('neu'); await p.waitForTimeout(220); const d = await seen(); await touch('touchEnd'); await p.waitForTimeout(450);
    const e = await seen(); check(d === '' && e === 'Klick,neu', `mit dem Finger: erst der Tipp, dann das Neue (${d || '–'} / ${e})`);
    await p.mouse.move(bx, by); await p.mouse.down(); await put('neu'); await p.waitForTimeout(1050); const f = await seen(); await p.mouse.up(); await p.waitForTimeout(60); await seen();
    check(f === 'neu', 'langes Drücken: nach 0,9 Sekunden geht es weiter');
    const [rx, ry] = await at('#pR'); await p.mouse.move(rx, ry); await p.mouse.down(); await put('neu'); await p.waitForTimeout(1050); const g = await seen(); await p.mouse.move(rx + 30, ry); await p.mouse.up(); await p.waitForTimeout(450);
    const h = await seen(); check(g === '' && h === 'neu', 'Schieberegler: erst beim Loslassen');
    // Rahmen um den angewählten Knopf: nach einem Tipp keiner, auch wenn der Browser ihn zeigen würde (Safari), mit der Tastatur schon
    await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
    const ring = async sel => { const { root } = await cdp.send('DOM.getDocument'), { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['focus', 'focus-visible'] }); const s = await p.$eval(sel, e => getComputedStyle(e).outlineStyle); await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }); return s !== 'none'; };
    await touch('touchStart', bx, by); await touch('touchEnd'); await p.waitForTimeout(60); const i = await ring('#pB'); await p.keyboard.press('Tab'); const j = await ring('#pB');
    check(!i && j, `Rahmen nur mit der Tastatur (getippt ${i}, Tastatur ${j})`);
    await ctx.close();
  }
  await gate().catch(e => fails.push(`Schranke: ${e.message.slice(0, 300)}`));
  const queue = [...PAGES];
  await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) { const pg = queue.shift(); await look(pg).catch(e => fails.push(`${pg}: ${e.message.slice(0, 300)}`)); } }));
  lines.sort().forEach(l => console.log(`  ${l}`));
  for (const pg of PAGES) { const f = fails.find(x => x.startsWith(`${pg}: `)); console.log(f ? `✗ ${f}` : `✓ ${pg}: kein Tipp geht verloren`); }
  for (const f of fails.filter(x => x.startsWith('Schranke: '))) console.log(`✗ ${f}`);
  if (errs.length) { console.log(`✗ Skriptfehler: ${errs.join(' | ')}`); fails.push('Skriptfehler'); } else console.log('✓ Keine Skriptfehler');
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

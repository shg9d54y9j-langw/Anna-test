// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Neue Daten treffen ein, während jemand die App bedient (jede Seite, Handy): Beim Tippen bleibt der Cursor und jeder Buchstabe kommt an,
// halb Ausgefülltes und getroffene Auswahl bleiben stehen, aufgeklappte Zeilen bleiben offen – auch wenn die Daten im selben Moment
// kommen wie das Antippen, also bevor der Browser das Aufklappen meldet („toggle“). node test-eingaben.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { allOpen, offline } = require('./helpers');
const FIX = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8'), TMP = n => fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', n), 'utf8');
// Klappen, die es auf der Seite geben muss – sonst prüft der Test sie unbemerkt nicht mehr
const MUST = { watchlist: ['saSet', 'saMore'], home: ['briefMore', 'neuMore'], portfolio: ['log-a'], markt: ['mkSize'], suchen: ['ntHow'], wissen: ['thHow'], rechner: ['spMore'], vermoegen: ['wfHow', 'wf-0'] };
const PAGES = ['wissen', 'rechner', 'markt', 'vermoegen', 'suchen', 'portfolio', 'budget', 'journal', 'watchlist', 'ideen', 'home', 'einstellungen', 'aktie/AAPL'];

// Im Browser: Felder und Klappen finden und wiederfinden (Platz im nächsten Bereich mit eigener Kennung), neue Daten vortäuschen
function kit() {
  const seen = e => e.getClientRects().length > 0, home = e => e.parentElement.closest('[id]') || document.body;
  const T = window.__t = {
    key: e => e.id || `${home(e).id}|${e.tagName}|${[...home(e).querySelectorAll(e.tagName)].indexOf(e)}`,
    find: k => { const [id, tag, n] = k.split('|'), h = document.getElementById(id); return tag ? (h || document.body).querySelectorAll(tag)[+n] || null : h; },
    open: () => { for (let k = 0; k < 4; k++) document.querySelectorAll('details').forEach(d => { if (seen(d.parentElement)) d.open = true; }); },
    fields: (sel, copy) => [...document.querySelectorAll(sel)].filter(e => seen(e) && !e.disabled && (copy || !e.readOnly) && !/^(checkbox|radio|range|file|date|time|month|color|button|submit|hidden)$/.test(e.type)).map(T.key),
    shut: () => [...document.querySelectorAll('details:not([open])')].filter(d => d.parentElement.getClientRects().length).map(d => (d.querySelector('summary') || d).innerText.replace(/\s+/g, ' ').slice(0, 40)),
    // Marktlage und Note-Bilanz holen ihre Daten selbst
    more: () => { if (window.DTD.market) { window.DTD.market.updated = 'alt'; document.dispatchEvent(new Event('visibilitychange')); } if (window.DTD.noteTrack && window.DTD.noteTrack()) window.DTD.noteTrackLoad(true); },
    news: () => { for (const n of ['stocks', 'fund', 'swing', 'firms', 'fx', 'macro', 'model', 'wealth', 'recent']) { const d = window.DTD.shared.get(n); if (d) d.updated = `neu ${Math.random()}`; window.dispatchEvent(new CustomEvent('dtd:shared', { detail: n })); } },
  };
  window.addEventListener('toggle', e => { if (T.mute) e.stopImmediatePropagation(); }, true);
}
const seed = () => {
  if (localStorage.getItem('seeded')) return;
  const d = new Date().toISOString().slice(0, 10), set = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  set('seeded', '1'); set('dtd-welcome', '1'); set('dtd-ntfy-topic', '"probe-kanal"');
  set('dtd-portfolio', [{ id: 'b', sym: 'SAP.DE', buy: 200, qty: 4, date: '2026-03-02' }, { id: 'a', sym: 'NVDA', buy: 150, qty: 10, date: '2026-01-02', lots: [{ q: 6, p: 140, d: '2026-01-02', t: 1 }, { q: 4, p: 165, d: '2026-03-02', t: 2 }] }]);
  set('dtd-watch', ['KO', 'AAPL']);
  set('daytrade-journal-v1', [{ id: 'j1', ts: '2026-11-02T10:00:00Z', date: '02.11.26, 11:00', sym: 'AMD', dir: 'Long', in: 100, out: 120, qty: 3, note: 'x' }]);
  set('dtd-budget', { v: 1, items: [{ id: 'x1', d, a: 45, t: 'out', c: 'food', n: 'Billa' }, { id: 'x2', d, a: 2500, t: 'in', c: 'lohn', n: 'Gehalt' }], fixed: [{ id: 'f1', n: 'Miete', a: 750, t: 'out', c: 'home', every: 'month', from: d }], goals: [{ id: 'g1', n: 'Urlaub', goal: 900, got: 100 }], limits: {} });
  set('dtd-net', { v: 1, items: [{ id: 'nabcde1', k: 'konto', n: 'Bank', a: 1200, t: d }], hist: {} });
};

(async () => {
  const [port] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [], lines = [];
  // Vier Werte mit einem schlechten Tag (unter beide Durchschnitte, neues Tief): genug Hinweise für „weitere“ auf Start und Watchlist
  const S = JSON.parse(FIX('stocks.json')); for (const x of S.items) if (['NVDA', 'SAP.DE', 'KO', 'AAPL'].includes(x.sym)) Object.assign(x, { chg1d: -6, d200: -2, d50: -3, lo1d: x.lo52, hi1d: x.last });
  const market = { updated: '2026-11-09T20:00:00Z', rules: { volCalm: 15, volHigh: 25 }, overall: { light: 'yellow', score: 1, parts: 3, sizeFactor: 0.8 }, macro: { nfci: { value: -0.5, light: 'green', asOf: '2026-11-06' } },
    assets: [{ key: 'spx', name: 'S&P 500', last: 6800, chg1d: 0.4, distSma200: 5.1, ret12m: 14, vol20: 17, light: 'green' }] };
  const files = { 'live-data/market.json': JSON.stringify(market), 'stock-data/note-track.json': TMP('nt-track.json'), 'stock-data/stocks.json': JSON.stringify(S), 'fund-data/fund.json': FIX('fund.json'), 'stock-data/swing.json': FIX('swing.json'), 'fx-data/fx.json': TMP('fx.json') };
  async function look(page) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Europe/Vienna', locale: 'de-AT', reducedMotion: 'reduce', serviceWorkers: 'block' });
    await offline(ctx, files); await allOpen(ctx); await ctx.addInitScript(seed); await ctx.addInitScript(kit);
    const p = await ctx.newPage(), lost = [];
    p.on('pageerror', e => errs.push(`${page}: ${e.message}`));
    await p.goto(`http://localhost:${port}/#${page}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.DTD.shared.get('stocks') && window.DTD.shared.get('fund'), null, { timeout: 20000 });
    await p.waitForTimeout(1200);

    // 1. Aufgeklapptes bleibt offen: neue Daten etwas später, dann genau beim Aufklappen („toggle“ ist noch nicht angekommen)
    let n = 0;
    for (const mute of [false, true]) {
      n = await p.evaluate(m => { document.querySelectorAll('details[open]').forEach(d => { d.open = false; }); return new Promise(ok => setTimeout(() => { window.__t.mute = m; window.__t.open(); ok(document.querySelectorAll('details[open]').length); }, 60)); }, mute);
      await p.waitForTimeout(200); await p.evaluate(() => { window.__t.news(); window.__t.more(); }); await p.waitForTimeout(500);
      const shut = await p.evaluate(() => window.__t.shut());
      if (shut.length) lost.push(`${shut.length} Zeilen klappen zu${mute ? ', wenn die Daten beim Aufklappen kommen' : ''} (${shut.slice(0, 4).join(' | ')})`);
      await p.evaluate(() => { window.__t.mute = false; });
    }
    const gone = await p.evaluate(l => l.filter(k => !document.querySelector(`details[data-keep="${k}"]`)), MUST[page] || []);
    if (gone.length) lost.push(`Klappe fehlt: ${gone.join(', ')}`);
    await p.evaluate(() => document.querySelectorAll('details[open]').forEach(d => { d.open = false; })); await p.waitForTimeout(60);
    // 2. Mitten im Tippen
    await p.evaluate(() => window.__t.open());
    const text = await p.evaluate(() => window.__t.fields('input, textarea'));
    for (const k of text) {
      await p.evaluate(() => window.__t.open()); await p.waitForTimeout(40);   // manche Felder entstehen erst beim Aufklappen
      const was = await p.evaluate(k => { const e = window.__t.find(k); e.focus({ preventScroll: true }); if (/^(text|search|tel|url|password|textarea)$/.test(e.type)) e.setSelectionRange(e.value.length, e.value.length); return { v: e.value, num: /decimal|numeric/.test(e.inputMode) || e.type === 'number' }; }, k);
      const [x, y] = was.num ? '12' : 'qw';
      await p.keyboard.type(x); await p.evaluate(() => window.__t.news()); await p.waitForTimeout(170); await p.keyboard.type(y);
      const now = await p.evaluate(k => { const e = window.__t.find(k); return e ? [e.value, document.activeElement === e] : ['fehlt', false]; }, k);
      if (!(now[1] && now[0].length === was.v.length + 2 && now[0].includes(x + y))) lost.push(`${k} beim Tippen: „${was.v}“ → „${now[0]}“`);
      await p.evaluate(([k, v]) => { const e = window.__t.find(k); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } if (document.activeElement) document.activeElement.blur(); }, [k, was.v]);
    }
    // 2b. Die Daten kommen, während der Finger auf dem Feld liegt: Danach steht der Cursor darin (sonst geht die Tastatur gleich wieder zu)
    const cdp = await ctx.newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const taps = await p.evaluate(() => window.__t.fields('input, textarea', true));   // auch Felder zum Kopieren
    for (const k of taps) {
      await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); window.__t.open(); }); await p.waitForTimeout(40);
      const at = await p.evaluate(k => { const e = window.__t.find(k); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), x = r.x + Math.min(r.width / 2, 30), y = r.y + r.height / 2; return document.elementFromPoint(x, y) === e ? [x, y] : null; }, k);
      if (!at) { lost.push(`${k} lässt sich nicht antippen`); continue; }
      await touch('touchStart', ...at); await p.evaluate(() => window.__t.news()); await p.waitForTimeout(90); await touch('touchEnd'); await p.waitForTimeout(170);
      if (!(await p.evaluate(k => document.activeElement === window.__t.find(k), k))) lost.push(`${k} angetippt: Cursor weg`);
    }
    await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    // 3. Halb Ausgefülltes und getroffene Auswahl, der Cursor ist schon wieder draußen
    await p.evaluate(() => window.__t.open());
    const all = await p.evaluate(() => window.__t.fields('input, textarea, select'));
    for (const k of all) {
      await p.evaluate(() => window.__t.open()); await p.waitForTimeout(40);
      const want = await p.evaluate(k => { const e = window.__t.find(k); if (!e || e.disabled) return null; if (e.tagName === 'SELECT') { if (e.options.length < 2) return null; e.selectedIndex = (e.selectedIndex + 1) % e.options.length; } else e.value += /decimal|numeric/.test(e.inputMode) || e.type === 'number' ? '1' : 'q'; const v = e.value; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); return v; }, k);
      if (want === null) continue;
      await p.waitForTimeout(40); const mid = await p.evaluate(k => (window.__t.find(k) || {}).value, k);   // was die App selbst daraus macht (Regler, Grenzen)
      await p.evaluate(() => window.__t.news()); await p.waitForTimeout(170);
      await p.evaluate(() => window.__t.open()); await p.waitForTimeout(40);
      const got = await p.evaluate(k => (window.__t.find(k) || { value: 'fehlt' }).value, k);
      const same = got === mid || await p.evaluate(([a, b]) => parseNum(a) !== null && parseNum(a) === parseNum(b), [got, mid]);   // „2001“ wird „2.001“: nur schöner geschrieben
      if (!same) lost.push(`${k} ausgefüllt: „${mid}“ → „${got}“`);
    }
    lines.push(`${page}: ${n} Klappen, ${text.length} Textfelder${taps.length > text.length ? ` (und ${taps.length - text.length} zum Kopieren)` : ''}, ${all.length - text.length} Auswahlfelder`);
    if (lost.length) fails.push(`${page}: ${lost.join('; ')}`);
    await ctx.close();
  }
  const queue = [...PAGES];
  await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) { const pg = queue.shift(); await look(pg).catch(e => fails.push(`${pg}: ${e.message.slice(0, 300)}`)); } }));
  lines.sort().forEach(l => console.log(`  ${l}`));
  for (const pg of PAGES) { const f = fails.find(x => x.startsWith(`${pg}: `)); console.log(f ? `✗ ${f}` : `✓ ${pg}: nichts geht verloren, wenn neue Daten kommen`); }
  if (errs.length) { console.log(`✗ Skriptfehler: ${errs.join(' | ')}`); fails.push('Skriptfehler'); } else console.log('✓ Keine Skriptfehler');
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Depot als Kacheln: umschalten zwischen Liste und Kacheln, Fläche entspricht dem Wert in Euro, Farbe zeigt den letzten Tag oder das
// Ergebnis seit dem Kauf, Antippen zeigt die Position, Positionen ohne Stückzahl bleiben als Zeile, die Wahl gilt beim nächsten Öffnen.
// Bestand und Beträge sind erfunden, die Uhr ist gestellt.
// node test-kacheln.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, text } = require('./helpers');
const fix = f => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const D = JSON.parse(fix('stocks.json')), day = D.updated.slice(0, 10), fx = fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', 'fx.json'), 'utf8'), files = { 'stock-data/stocks.json': fix('stocks.json'), 'fx-data/fx.json': fx };
  const HOLD = [['a', 'MSFT', 400, 4], ['b', 'AAPL', 300, 9], ['c', 'KO', 110, 30], ['d', 'NVDA', 100, 6], ['e', 'BAYN.DE', 31, 9], ['f', 'NKE', 90]].map(([id, sym, buy, qty]) => ({ id, sym, buy, date: '2026-03-02', ...(qty ? { qty } : {}) }));
  const open = async (width, pf = HOLD, dark = false, rates = true) => {
    const ctx = await b.newContext({ viewport: { width, height: width < 700 ? 844 : 1000 }, isMobile: width < 700, hasTouch: width < 700, reducedMotion: 'reduce', locale: 'de-AT', timezoneId: 'Europe/Vienna' });
    ctx.setDefaultTimeout(8000); await offline(ctx, rates ? files : { 'stock-data/stocks.json': files['stock-data/stocks.json'] }); await ctx.clock.setFixedTime(new Date(`${day}T20:00:00+01:00`));
    await ctx.addInitScript(([l, d]) => { localStorage.setItem('dtd-welcome', '1'); localStorage.setItem('dtd-swipe-hint', 'true'); if (!localStorage.getItem('dtd-portfolio')) localStorage.setItem('dtd-portfolio', JSON.stringify(l)); if (d) { localStorage.setItem('dtd-look', '"papier"'); localStorage.setItem('dtd-theme', '"dark"'); } }, [pf, dark]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(`http://localhost:${port}/#portfolio`, { waitUntil: 'load' }); await p.waitForFunction(() => window.DTD.shared.get('stocks')); await p.waitForSelector('#portfolioBody .pf-card'); if (rates) await p.waitForFunction(() => window.DTD.shared.get('fx')); await p.waitForTimeout(500);
    return p;
  };
  // Lesen und Tippen in einem Schritt: Treffen Kurse ein, zeichnet die Seite neu, und zwischen Suchen und Lesen wäre das Element ersetzt
  const press = async (p, sel) => { await p.waitForSelector(sel); await p.evaluate(s => { const e = document.querySelector(s); e.scrollIntoView({ block: 'center' }); e.click(); }, sel); await p.waitForTimeout(250); };
  const tiles = p => p.evaluate(() => [...document.querySelectorAll('#ptMap .pt')].map(e => ({ id: e.dataset.pt.slice(4), w: e.offsetWidth, h: e.offsetHeight, x: e.offsetLeft, y: e.offsetTop, label: e.getAttribute('aria-label').replace(/\s/g, ' '), bg: getComputedStyle(e.firstElementChild, '::before').backgroundColor, cls: e.className })));
  const rows = p => p.evaluate(() => [...document.querySelectorAll('#portfolioBody .pf-card')].filter(e => e.offsetHeight > 0).map(e => e.dataset.id).sort().join(''));

  const p = await open(390);
  check(await p.$('#ptMap') === null && await rows(p) === 'abcdef', 'von Haus aus die Liste');
  await press(p, '[data-pt="tiles"]');
  let T = await tiles(p);
  check(T.length === 5 && await rows(p) === 'f' && /Eine Position ohne Stückzahl oder Kurs steht darunter/.test(await text(p, '#portfolioBody')), `fünf Kacheln, die Position ohne Stückzahl bleibt als Zeile (${T.map(t => t.id).join('')}, Zeilen ${await rows(p)})`);
  // Fläche: Anteil am Wert in Euro, wie das Depot ihn selbst rechnet
  const share = await p.evaluate(ids => { const W = Object.fromEntries(window.DTD.pfSnapshot().rows.map(r => [r.sym, r.weight])), H = Object.fromEntries(JSON.parse(localStorage.getItem('dtd-portfolio')).map(h => [h.id, h.sym])); return ids.map(i => W[H[i]]); }, T.map(t => t.id));
  const area = T.reduce((a, t) => a + t.w * t.h, 0), said = T.map(t => +/(\d+) % vom Depot/.exec(t.label)[1]), off = T.map((t, i) => Math.max(Math.abs(t.w * t.h / area * 100 - share[i]), Math.abs(said[i] - share[i])));
  check(share.every((x, i) => x > 0 && (!i || x <= share[i - 1])) && Math.max(...off) < 1.5, `Fläche und Text entsprechen dem Anteil am Depot, die größte zuerst (${said.join(', ')} %, größte Abweichung ${Math.max(...off).toFixed(1)})`);
  const { box, at } = await p.evaluate(() => { const e = document.getElementById('ptMap'); return { box: [e.clientWidth, e.clientHeight], at: [...e.children].map(t => ({ x: t.offsetLeft, y: t.offsetTop, w: t.offsetWidth, h: t.offsetHeight })) }; }), cut = (a, c) => Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x) > 2 && Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y) > 2;
  check(at.length === 5 && at.every(t => t.x >= -1 && t.y >= -1 && t.x + t.w <= box[0] + 2 && t.y + t.h <= box[1] + 2) && !at.some((a, i) => at.some((c, k) => k > i && cut(a, c))), `nichts überlappt oder ragt hinaus (Fläche ${box.join(' × ')}: ${at.map(t => [t.x, t.y, t.w, t.h].join('/')).join(' ')})`);
  // Farbe: letzter Tag, dann seit Kauf; Vorzeichen stehen auch als Zahl da
  const sign = t => (/−/.test(t.label.split(',').pop()) || / −/.test(t.label) ? 'dn' : 'up');
  check(T.every(t => /letzter Tag/.test(t.label)) && T.filter(t => !/0,0 %|–/.test(t.label)).every(t => t.cls.split(' ').includes(sign(t))), `Farbe nach dem letzten Tag (${T.map(t => t.label.split('letzter Tag ')[1]).join(', ')})`);
  await press(p, '[data-pt="all"]'); T = await tiles(p);
  const by = Object.fromEntries(T.map(t => [t.id, t]));
  check(T.every(t => /seit Kauf/.test(t.label)) && by.c.cls.includes('dn') && by.b.cls.includes('up') && by.c.bg !== by.b.bg, `Farbe seit dem Kauf: KO im Minus, Apple im Plus (${by.c.label.split('seit Kauf ')[1]}, ${by.b.label.split('seit Kauf ')[1]})`);
  // Antippen zeigt die Position darunter, noch einmal schließt sie
  await press(p, '#ptMap [data-pt="sel:c"]');
  check(await rows(p) === 'cf' && await p.evaluate(() => document.querySelector('.pf-card[data-id="c"]').open && document.querySelector('#ptMap [data-pt="sel:c"]').getAttribute('aria-pressed') === 'true'), 'Antippen zeigt die Position');
  await press(p, '#ptMap [data-pt="sel:c"]'); check(await rows(p) === 'f', 'noch einmal antippen schließt sie');
  await p.screenshot({ path: path.join(out, 'kacheln-mobil.png') });
  await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#ptMap .pt'); await p.waitForTimeout(400);
  check((await tiles(p)).length === 5 && /seit Kauf/.test((await tiles(p))[0].label), 'die Wahl gilt auch beim nächsten Öffnen');
  await press(p, '[data-pt="list"]'); check(await p.$('#ptMap') === null && await rows(p) === 'abcdef', 'zurück zur Liste');
  // Schmal: Kacheln passen sich an, nichts läuft über
  await press(p, '[data-pt="tiles"]'); await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(500);
  const w = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.querySelector('#ptMap').scrollWidth - document.querySelector('#ptMap').clientWidth]);
  check(w[0] <= 0 && w[1] <= 1, `320 px: nichts läuft über (${w.join(', ')})`);
  await p.context().close();

  const q = await open(1280, HOLD, true); await press(q, '[data-pt="tiles"]');
  check((await tiles(q)).length === 5, 'am großen Bildschirm, dunkel'); await q.screenshot({ path: path.join(out, 'kacheln-dunkel.png') }); const n0 = q;
  // Ohne Wechselkurse bleiben Dollar-Aktien als Zeile stehen, nichts verschwindet
  const n = await open(390, HOLD, false, false); await press(n, '[data-pt="tiles"]');
  const seen = `${(await tiles(n)).map(t => t.id).join('')}+${await rows(n)}`; check(seen === 'e+abcdf', `ohne Wechselkurse: was sich nicht in Euro rechnen lässt, bleibt als Zeile (${seen})`); await n.context().close();
  // Lange Namen in flachen Kacheln: lieber eine ganze Zeile mit „…“ als halbe Buchstaben
  const halves = q => q.evaluate(() => [...document.querySelectorAll('#ptMap .pt.big')].filter(t => { const b = t.querySelector('b'), n = b.offsetHeight / parseFloat(getComputedStyle(b).lineHeight), box = t.firstElementChild.getBoundingClientRect(); return Math.abs(n - Math.round(n)) > .1 || [...t.firstElementChild.children].some(x => x.getBoundingClientRect().bottom > box.bottom + .5 || (x.nextElementSibling && x.getBoundingClientRect().bottom > x.nextElementSibling.getBoundingClientRect().top + .5)); }).map(t => t.innerText.replace(/\s+/g, ' ')));
  const bad = [];
  for (const q of [40, 55, 70, 90]) { const f = await open(320, [['a', 'MSFT', 9], ['b', 'AAPL', 14], ['c', 'KO', q], ['d', 'NVDA', q / 3], ['e', 'BRK.B', q / 9], ['h', 'JNJ', q / 5]].map(([id, sym, qty]) => ({ id, sym, buy: 50, qty, date: '2026-03-02' }))); await press(f, '[data-pt="tiles"]'); bad.push(...await halves(f)); await f.context().close(); }
  check(!bad.length, `lange Namen sind nirgends halb abgeschnitten (${bad.join(' | ') || 'keiner'})`);
  // Winzige Positionen: Der Name passt nicht in die Kachel, darum steht er darunter und lässt sich antippen
  const s = await open(390, [...HOLD.slice(0, 5), { id: 'g', sym: 'PFE', buy: 30, qty: .5, date: '2026-03-02' }]); await press(s, '[data-pt="tiles"]');
  const line = await text(s, '#ptRest'), blank = await s.evaluate(() => [...document.querySelectorAll('#ptMap .pt')].filter(t => !t.innerText.trim()).map(t => t.dataset.pt.slice(4)).join(''));
  await press(s, '#ptRest [data-pt="sel:g"]');
  check(/^Zu klein für Text: Pfizer [+−]\d+,\d %$/.test(line) && blank === 'g' && await rows(s) === 'g', `winzige Position steht darunter, ein Tipp zeigt sie (${line})`); await s.context().close();
  check(await n0.evaluate(() => document.getElementById('ptRest').hidden), 'sonst gibt es diese Zeile nicht'); await n0.context().close();
  const one = await open(390, HOLD.slice(0, 1)); check(await one.$('[data-pt="tiles"]') === null, 'bei einer Position gibt es nichts umzuschalten'); await one.context().close();

  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Depot-Risiko (Schwankung, schlechter Monat, Geld gegen Risiko, Regler „Welt-ETF beimischen“), Kursspanne und Regel-Test im Aktien-Check –
// alles mit einem erfundenen Rechenmodell und hier noch einmal mit der ganzen Matrix nachgerechnet. Ohne Modell bleibt die grobe
// Schätzung aus dem Beta. Aufruf: node test-modell.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, openRows, text, tellMia } = require('./helpers');
const fix = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8'), tmp = n => fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', n), 'utf8');
const FILES = { 'stock-data/stocks.json': fix('stocks.json'), 'fund-data/fund.json': fix('fund.json'), 'fx-data/fx.json': tmp('fx.json') };
const ST = JSON.parse(FILES['stock-data/stocks.json']).items, FX = JSON.parse(FILES['fx-data/fx.json']), MODEL = JSON.parse(tmp('model.json')), usd = FX.rates.USD[FX.dates.length - 1];
const it = s => MODEL.items[s], last = s => ST.find(x => x.sym === s).last;
const de = (v, d = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }), neg = (v, d = 0) => `${v < 0 ? '−' : ''}${de(Math.abs(v), d)}`;
// Schwankung und Risiko-Anteile mit der ganzen Kovarianz-Matrix
const cov = (a, b) => (a === b ? 1 : it(a).l.reduce((s, v, k) => s + v * it(b).l[k], 0) / 1e4) * it(a).e * it(b).e / 1e4;
function depot(P) {
  const sum = P.reduce((a, [, e]) => a + e, 0), W = P.map(([s, e]) => [s, e / sum]), v = W.reduce((a, [s, w]) => a + W.reduce((c, [t, u]) => c + w * u * cov(s, t), 0), 0);
  return { vol: Math.sqrt(v) * 100, sum, risk: Object.fromEntries(W.map(([s, w]) => [s, w * W.reduce((c, [t, u]) => c + u * cov(s, t), 0) / v * 100])), bets: (W.reduce((a, [s, w]) => a + w * it(s).e / 100, 0) ** 2) / v, beta: W.reduce((a, [s, w]) => a + w * cov(s, 'IUSQ.DE'), 0) / cov('IUSQ.DE', 'IUSQ.DE') };
}
const fan = (vol, w, q) => { const v = (vol / 100) ** 2 * w / 52; return Math.exp(Math.log(1.06) * w / 52 - v / 2 + q * Math.sqrt(v)); };

(async () => {
  const [port, out] = process.argv.slice(2), b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const hold = [{ id: 'a', sym: 'NVDA', buy: 150, qty: 30 }, { id: 'b', sym: 'AMD', buy: 120, qty: 5 }, { id: 'c', sym: 'KO', buy: 60, qty: 10 }];
  const P = hold.map(h => [h.sym, h.qty * last(h.sym) / usd]), D = depot(P);
  async function page(vp, files, seed = hold) {
    const ctx = await b.newContext({ viewport: vp, locale: 'de-AT', timezoneId: 'Europe/Vienna', serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await ctx.newPage();
    ctx.setDefaultTimeout(10000); p.on('pageerror', e => errs.push(e.message));
    p.sent = await offline(ctx, files);
    await p.addInitScript(h => { if (!localStorage.getItem('dtd-portfolio')) { localStorage.setItem('dtd-portfolio', JSON.stringify(h)); localStorage.setItem('dtd-mia', '{"speak":false}'); } }, seed);
    return p;
  }
  const wide = async (p, what) => { const o = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); check(o[0] <= o[1], `${what}: kein seitliches Scrollen`); };
  const WITH = { ...FILES, 'model-data/model.json': JSON.stringify(MODEL) };

  await Promise.all([['Computer', { width: 1280, height: 900 }], ['Handy', { width: 360, height: 740 }]].map(async ([name, vp]) => {
    // ---------- Depot-Risiko mit Modell ----------
    const p = await page(vp, WITH);
    await p.goto(`http://localhost:${port}/#pfVol`, { waitUntil: 'load' });
    await p.waitForSelector('#pfVolMix'); await p.waitForTimeout(400);
    const bad = (fan(D.vol, 4, MODEL.horizons[0].q[0]) - 1) / 100 * 100, t = await text(p, '#pfVol');
    check(t.includes(`Schwankung im Jahr ${de(D.vol)} %`) && t.includes(`Ein Welt-ETF schwankt um ${de(it('IUSQ.DE').e)} %`), `${name}: Schwankung ${de(D.vol, 1)} % wie mit der ganzen Matrix`);
    check(t.includes(`Schlechter Monat ${neg(bad * D.sum)} €`) && t.includes(`Weltmarkt −20 % ${neg(D.beta * -20)} %`) && t.includes(`Streut wie ${de(D.bets, 1)} Werte`), `${name}: schlechter Monat ${neg(bad * D.sum)} €, Weltmarkt ${neg(D.beta * -20)} %, streut wie ${de(D.bets, 1)}`);
    const rows = await p.$$eval('#pfVol .rk-row', l => l.map(r => ({ sym: r.querySelector('[data-open]').dataset.open, v: [...r.querySelectorAll('.num')].map(x => x.textContent.replace(/\s+/g, ' ')) })));
    const want = P.map(([s, e]) => ({ sym: s, v: [`${de(e / D.sum * 100)} %`, `${de(D.risk[s])} %`] })).sort((x, y) => D.risk[y.sym] - D.risk[x.sym]);
    check(JSON.stringify(rows) === JSON.stringify(want), `${name}: Geld und Risiko je Position (${JSON.stringify(rows)})`);
    // Regler: 40 % Welt-ETF
    await p.$eval('#pfVolMix', e => { e.value = '40'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    const N = depot([...P.map(([s, e]) => [s, e * 0.6]), ['IUSQ.DE', D.sum * 0.4]]), o = await text(p, '#pfVolOut');
    check(o.includes(`Schwankung ${de(D.vol)} → ${de(N.vol)} %`) && o.includes(`${neg(D.beta * -20)} → ${neg(N.beta * -20)} %`) && (await text(p, '#pfVolPart')) === '40 %', `${name}: 40 % Welt-ETF: ${o}`);
    await openRows(p, '#pfVol [data-keep="pfVolHow"]');
    check(/4\.?500 zufällige Depots/.test(await text(p, '#pfVol [data-keep="pfVolHow"]')), `${name}: Erklärung mit Prüfung an alten Daten`);
    await wide(p, `${name}, Depot-Risiko`);
    try { await (await p.$('#pfVol')).screenshot({ path: `${out}/modell-depot-${name}.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }

    // ---------- Kursspanne und Regel-Test ----------
    await p.evaluate(() => window.DTD.openStock('NVDA')); await p.waitForSelector('#skSpan [data-span]', { state: 'attached' });
    const hint = await p.$eval('#skRisikoH', e => e.textContent.replace(/\s+/g, ' '));
    const span = (w, h) => { const v = it('NVDA').v[h], q = MODEL.horizons[h].q; return [fan(v, w, q[1]) * last('NVDA'), fan(v, w, q[5]) * last('NVDA')]; };
    const [a3, b3] = span(13, 1), [a12, b12] = span(52, 3);
    check(hint === `3 Monate: ${neg((a3 / last('NVDA') - 1) * 100)} bis +${de((b3 / last('NVDA') - 1) * 100)} %`, `${name}: Spanne im Kopf der Karte (${hint})`);
    await p.evaluate(() => window.DTD.folds.open(document.querySelector('[data-fold="skRisiko"]'))); await p.waitForSelector('#skCone svg');
    const s3 = await text(p, '#skSpan .rk-lead');
    check(s3.includes(`zwischen ${de(a3, 2)} $ und ${de(b3, 2)} $`) && s3.includes(`(${de(a3 / usd, 2)} bis ${de(b3 / usd, 2)} €)`), `${name}: 3 Monate, in Dollar und Euro: ${s3}`);
    await p.click('#skSpan [data-span="52"]'); const s12 = await text(p, '#skSpan .rk-lead');
    check(s12.includes(`zwischen ${de(a12, 2)} $ und ${de(b12, 2)} $`) && (await p.$eval('#skSpan [data-span="52"]', e => e.getAttribute('aria-pressed') === 'true' && document.activeElement === e)), `${name}: 1 Jahr: ${s12}`);
    await p.focus('#skCone .hit'); await p.keyboard.press('ArrowLeft');
    check(/8 von 10:/.test(await text(p, '#skCone .viz-tip')), `${name}: Diagramm auch mit der Tastatur ablesbar`);
    await openRows(p, '#skPlan'); const r = await text(p, '#skPlan [data-keep="skTest"]');
    check(/6 Käufe/.test(r) && /\+121 %/.test(r) && /\+198 %/.test(r) && /3\.800 Käufe bei 640 Aktien/.test(r), `${name}: Regel-Test für NVIDIA und alle Aktien: ${r.slice(0, 160)}`);
    await wide(p, `${name}, Aktien-Check`);

    // ---------- Mia: „Mein Risiko“ mit denselben Zahlen ----------
    await p.evaluate(() => window.DTD.openMia('')); await p.waitForSelector('#miaText'); await p.waitForTimeout(400);
    const m = await tellMia(p, 'Wie riskant ist mein Depot?');
    check(m.includes(`schwankt um rund ${de(D.vol)} Prozent im Jahr`) && m.includes(`${de(Math.abs(bad * D.sum))} €`) && m.includes(`${de(D.risk[want[0].sym])} Prozent vom Risiko`), `${name}: Mia nennt dieselben Zahlen: ${m.slice(0, 220)}`);
    const ex = await p.evaluate(() => window.DTD.pfSnapshot().exit), st = await tellMia(p, 'Wie viel verliere ich, wenn alle Stops greifen?');
    check(ex && ex.loss < 0 && st.includes(`etwa ${de(ex.pct, ex.pct < 2 ? 1 : 0)} Prozent des Depots`) && /auch wirklich verkauft wird/.test(st) && !/2007/.test(st), `${name}: Mia nennt den Verlust bis zu den Stops: ${st.slice(0, 160)}`);
    check(!p.sent.some(q => q.method !== 'GET' || /NVDA.*AMD|NVIDIA/.test(q.url)), `${name}: nichts vom Depot verlässt den Browser`);

    // ---------- Ohne Modell: grobe Schätzung aus dem Beta (begrenzt auf 0 bis 3) ----------
    const q = await page(vp, FILES), beta = hold.reduce((s, h, i) => s + P[i][1] / D.sum * Math.max(0, Math.min(3, ST.find(x => x.sym === h.sym).beta)), 0);
    await q.goto(`http://localhost:${port}/#pfVol`, { waitUntil: 'load' });
    await q.waitForFunction(() => /Wenn der Markt/.test((document.getElementById('pfVol') || {}).innerText || ''));
    const f = await text(q, '#pfVol');
    check(f.includes(`Wenn der Markt um 20 % fällt ${neg(beta * -20)} %`) && /Am stärksten trifft es NVIDIA/.test(f), `${name}, ohne Modell: ${neg(beta * -20, 1)} % (Beta ${beta.toFixed(2)})`);
    await q.evaluate(() => window.DTD.openStock('NVDA')); await q.waitForSelector('#skPlan .sk-plan');
    check(!(await q.$('#skPlan [data-keep="skTest"]')) && !(await q.$('#skSpan [data-span]')), `${name}, ohne Modell: keine leeren Kästen im Aktien-Check`);
    await p.context().close(); await q.context().close();
  }));
  // Nur Aktien ohne Modell-Daten: grobe Schätzung statt falscher Zahl; nur Welt-ETF: kein Regler
  const [x, w] = await Promise.all([page({ width: 390, height: 844 }, WITH, [{ id: 'a', sym: 'IUSQ.DE', buy: 90, qty: 10 }]), page({ width: 390, height: 844 }, { ...WITH, 'model-data/model.json': JSON.stringify({ ...MODEL, items: { 'IUSQ.DE': it('IUSQ.DE') } }) })]);
  await Promise.all([x, w].map(async p => { await p.goto(`http://localhost:${port}/#pfVol`, { waitUntil: 'load' }); await p.waitForFunction(() => /%/.test((document.getElementById('pfVol') || {}).innerText || '')); await p.waitForTimeout(500); }));
  check(!(await x.$('#pfVolMix')) && /Ihr Depot schwankt etwa gleich stark/.test(await text(x, '#pfVol')), 'nur Welt-ETF: kein Regler, „etwa gleich stark“');
  check(/Wenn der Markt um 20 % fällt/.test(await text(w, '#pfVol')), 'keine Aktie im Modell: grobe Schätzung');
  check(!errs.length, `Keine Skriptfehler${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

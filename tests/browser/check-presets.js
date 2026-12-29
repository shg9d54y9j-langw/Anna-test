// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
const { chromium } = require('playwright'); const fs = require('fs');
const path = require('path');
// Testdaten: feste Dateien in tests/browser/fixtures, abgeleitete aus make-fixtures.mjs (FIXTURES_TMP)
const FX = { 'stocks-2053.json': 'stocks.json', 'fund-cty.json': 'fund.json', 'swing-2053.json': 'swing.json', 'fund-earn.json': 'fund-earn.json' };
const fx = n => (FX[n] ? path.join(__dirname, 'fixtures', FX[n]) : path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', n));

(async () => {
  const stocks = fs.readFileSync(fx('stocks-2053.json'), 'utf8'), fund = fs.readFileSync(fx('fund-cty.json'), 'utf8'), swing = fs.readFileSync(fx('swing-2053.json'), 'utf8');
  const b = await chromium.launch(), errs = [];
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
  await p.route('**/fund-data/fund.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: fund }));
  await p.route('**/swing.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: swing }));
  await p.route(/tradingview|finnhub\.io|news-data/, r => r.abort());
  await p.goto('http://localhost:8811/#suchen', { waitUntil: 'load' });
  await p.waitForSelector('#screener tbody tr', { timeout: 15000 });
  const out = {};
  for (const k of ['quality', 'growthTrend', 'calm', 'experts', 'best']) { await p.click(`#screener [data-preset="${k}"]`); await p.waitForTimeout(150); out[k] = await p.$eval('#screener .card-head .muted', e => e.textContent) + ' · ' + (await p.$$eval('#screener tbody tr .chip-btn', x => x.slice(0, 5).map(y => y.textContent).join(','))); }
  console.log(JSON.stringify(out, null, 1));
  const empty = Object.entries(out).filter(([, t]) => /^0 /.test(t)).map(([k]) => k);
  // Kaufideen: Gesamtnote in jeder Zeile
  await p.goto('http://localhost:8811/#ideen', { waitUntil: 'load' }); await p.waitForSelector('#ideenListe .idea .pf-worth b', { state: 'attached', timeout: 15000 }).catch(() => null);
  const notes = await p.$$eval('#ideenListe .idea .pf-worth b', x => x.map(e => e.textContent.trim()));
  console.log('Noten der Kaufideen:', notes.join(', '), 'JS-Fehler:', JSON.stringify(errs), notes.length > 0 && notes.every(n => /^\d{1,3}$/.test(n)) && !errs.length ? '' : 'FEHLER: Noten fehlen', empty.length ? `FEHLER: leere Vorlagen ${empty.join(', ')}` : '');
  await b.close();
})();

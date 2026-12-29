// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// „Verlust bis zum Ausstieg“ im Portfolio: Verlust bis zur Marke je Aktie in Euro (gegengerechnet), Summe und Anteil am Depot. Marke = der
// eigene Stop, sonst die Verkaufslinie (200-Tage-Schnitt) oder der Stop vom Kauf, was höher liegt; schon darunter → „Verkauf prüfen“,
// ETF ohne Stop → halten. Dazu Stop über dem Kurs, Stückzahl nach dem Risikobudget und das gespeicherte Budget; Einschätzung und
// Hinweise der Karten passen dazu. node test-risk.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { openRows } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');
const fxBody = fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', 'fx.json'), 'utf8');
const FX = JSON.parse(fxBody), ST = JSON.parse(stocks);
const rN = FX.rates.USD[FX.rates.USD.length - 1];
const it = sym => ST.items.find(x => x.sym === sym), last = sym => it(sym).last;
const px = v => Number(v.toFixed(Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 1 ? 2 : 4));
const line = x => px(x.last / (1 + x.d200 / 100)), first = (x, buy) => px(buy - 3 * x.atr);
const de = (v, d) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const eur = (v, sign) => `${sign ? (v < 0 ? '−' : v > 0 ? '+' : '±') : v < 0 ? '−' : ''}${de(Math.abs(v), Math.abs(v) >= 1000 ? 0 : 2)} €`;

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'Europe/Vienna', locale: 'de-AT' })).newPage();
  p.on('pageerror', e => errs.push(e.message));
  // aus den Daten gesucht: eine Aktie klar unter der Verkaufslinie, eine im Aufwärtstrend mit jungem Kauf (Stop vom Kauf zählt), ein ETF darunter
  const ok = x => Number.isFinite(x.last) && x.atr > 0 && Number.isFinite(x.d200) && Number.isFinite(x.d50) && !x.sym.includes('.') && !['NVDA', 'KO', 'AAPL'].includes(x.sym);
  const below = ST.items.find(x => x.type === 'Aktie' && ok(x) && x.d200 < -5 && x.last > 5), young = ST.items.find(x => x.type === 'Aktie' && ok(x) && x.last > 5 && x.last - 3 * x.atr > line(x) * 1.02), etf = ST.items.find(x => x.type === 'ETF' && ok(x) && x.d200 < -2);
  const extra = [{ id: 'e', sym: below.sym, buy: px(below.last * 1.1), qty: 2 }, { id: 'f', sym: young.sym, buy: px(young.last), qty: 3 }, ...(etf ? [{ id: 'g', sym: etf.sym, buy: px(etf.last), qty: 1 }] : [])];
  await p.addInitScript(extra => {
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1');
    localStorage.setItem('dtd-portfolio', JSON.stringify([
      { id: 'a', sym: 'NVDA', buy: 150, qty: 10, date: '2026-01-02', stop: 160 },
      { id: 'b', sym: 'SAP.DE', buy: 200, qty: 4, date: '2026-03-02', stop: 190 },
      { id: 'c', sym: 'KO', buy: 60, qty: 20, date: '2026-02-02' },
      { id: 'd', sym: 'AAPL', buy: 180, qty: 5, date: '2026-01-05', stop: 360 },
      ...extra,
    ]));
  }, extra);
  await p.route('**/stock-data/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
  await p.route('**/fx-data/fx.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: fxBody }));
  await p.route(/tradingview|finnhub\.io|news-data|fund-data|note-|swing\.json|live-data/, r => r.abort());
  await p.goto(`http://localhost:${port}/#pfRisk`, { waitUntil: 'load' });
  await p.waitForSelector('#pfRisk', { timeout: 15000 });
  // warten, bis die Tabelle wirklich offen dasteht: Solange die Karte noch zu ist, liefert innerText den Text ohne Abstände
  await p.waitForFunction(() => { const t = document.querySelector('#pfRisk table'); return t && t.getClientRects().length && /€/.test(t.innerText); }, null, { timeout: 15000 }).catch(() => null);
  const text = () => p.$eval('#pfRisk', e => e.innerText.replace(/\s+/g, ' '));

  // Erwartung: Wert aller Positionen in Euro, Verluste bis zur Marke (AAPL: Stop über dem Kurs zählt nicht; unter der Verkaufslinie und ETF auch nicht)
  const total = 10 * last('NVDA') / rN + 4 * last('SAP.DE') + 20 * last('KO') / rN + 5 * last('AAPL') / rN + extra.reduce((a, h) => a + h.qty * last(h.sym) / rN, 0);
  const lossNv = 10 * (160 - last('NVDA')) / rN, lossSap = 4 * (190 - last('SAP.DE'));
  const KO = it('KO'), koUp = KO.d200 >= 0, koOut = Math.max(line(KO), first(KO, 60) < KO.last ? first(KO, 60) : 0), lossKo = koUp ? 20 * (koOut - KO.last) / rN : 0;
  const yOut = first(young, px(young.last)), lossY = 3 * (yOut - young.last) / rN;
  const sum = lossNv + lossSap + lossKo + lossY, most = Object.entries({ NVDA: lossNv, 'SAP.DE': lossSap, KO: lossKo, [young.sym]: lossY }).sort((a, c) => a[1] - c[1])[0];
  let t = await text();
  console.log('  ', t.slice(0, 300));
  check(t.includes(`Verlust, wenn alle greifen ${eur(sum, true)}`), `Summe der Verluste bis zum Ausstieg ${eur(sum, true)}`);
  check(t.includes(`Anteil am Depot ${de(-sum / total * 100, 1)} %`), `Anteil am Depot ${de(-sum / total * 100, 1)} %`);
  check(new RegExp(`Am meisten: .{2,40} ${de(-most[1] / total * 100, 1)} %`).test(t), `größtes Einzelrisiko benannt: ${most[0]} ${de(-most[1] / total * 100, 1)} %`);
  const rowOf = async sym => p.$eval(`#pfRisk tbody tr:has([data-open="${sym}"])`, e => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
  const nvRow = await rowOf('NVDA');
  check(nvRow.includes(eur(lossNv, true)), `NVDA: Verlust bis zum eigenen Stop ${eur(lossNv, true)} (${nvRow})`);
  check(/Ihr Stop/.test(nvRow), 'NVDA: die Marke heißt „Ihr Stop“');
  // Budget 1 %: NVDA zu groß? Grenze = 1 % des Depots
  const limit1 = total * 0.01, maxNv = Math.floor(limit1 / ((last('NVDA') - 160) / rN) * 100) / 100;
  if (-lossNv > limit1) check(/zu groß – höchstens/.test(nvRow) && nvRow.includes(de(maxNv, maxNv % 1 ? 2 : 0)), `NVDA zu groß: höchstens ${de(maxNv, 2)} Stück`);
  else check(/passt/.test(nvRow), 'NVDA passt zum Budget');
  const koRow = await rowOf('KO'), yRow = await rowOf(young.sym), bRow = await rowOf(below.sym);
  if (koUp) check(koRow.includes(eur(lossKo, true)) && koRow.includes(koOut === line(KO) ? 'Verkaufslinie' : 'Stop vom Kauf'), `KO ohne Stop: bis zur höheren Marke ${koOut} (${koRow})`);
  check(yRow.includes(eur(lossY, true)) && /Stop vom Kauf/.test(yRow), `${young.sym}, gerade gekauft: Stop vom Kauf ${yOut} liegt über der Verkaufslinie ${line(young)} (${yRow})`);
  check(/Unter der Verkaufslinie – Verkauf prüfen/.test(bRow) && !/€/.test(bRow), `${below.sym} unter der Verkaufslinie: Verkauf prüfen (${bRow})`);
  if (etf) check(/Zum Halten – kein Ausstieg nötig/.test(await rowOf(etf.sym)), `${etf.sym}: breiter ETF im Abwärtstrend bleibt`);
  check(/Stop über dem Kurs/.test(await rowOf('AAPL')), 'AAPL: Stop über dem Kurs erkannt');
  try { await (await p.$('#pfRisk')).screenshot({ path: `${out}/risk.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }
  // Budget 3 %: NVDA passt
  await p.click('#pfRisk [data-risk-budget="3"]'); await p.waitForTimeout(300);
  t = await text();
  check(t.includes(`Höchstens je Aktie verlieren: ${eur(total * 0.03)}`) && (-lossNv <= total * 0.03 ? /passt/.test(await rowOf('NVDA')) : true), 'Budget 3 %: Vorschlag neu berechnet');
  await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#pfRisk', { timeout: 15000 }); await p.waitForTimeout(800);
  check(await p.$eval('#pfRisk [data-risk-budget="3"]', e => e.getAttribute('aria-pressed') === 'true'), 'Budget bleibt nach dem Neuladen');

  // Karten: Einschätzung, Marke und Hinweise sagen dasselbe
  await p.evaluate(() => { location.hash = '#portfolio'; }); await openRows(p); await p.waitForTimeout(300);
  const cardOf = id => p.$eval(`#portfolioBody details.pf-card[data-id="${id}"]`, e => e.textContent.replace(/\s+/g, ' '));
  const cE = await cardOf('e'), cF = await cardOf('f'), cC = await cardOf('c');
  check(/Verkauf prüfen/.test(cE) && cE.includes('unter der Verkaufslinie (200-Tage-Schnitt,') && /Stop, falls Sie halten/.test(cE) && !/Unter der Verkaufslinie \(200-Tage-Schnitt\) – Verkauf prüfen/.test(cE), 'unter der Verkaufslinie: ein Satz, kein doppelter Hinweis');
  check(/Stop vom Kauf/.test(cF) && /bis der Stop vom Kauf greift/.test(cF) && /(Halten|Laufen lassen)/.test(cF), 'junger Kauf: halten bis zum Stop vom Kauf');
  if (koUp) check(/bis der (Kurs unter der Verkaufslinie schließt|Stop vom Kauf greift)/.test(cC), 'KO: halten bis zur Marke');
  if (etf) { const cG = await cardOf('g'); check(/Halten/.test(cG) && /kein Grund zu verkaufen/.test(cG) && !/Verkauf prüfen/.test(cG), 'ETF im Abwärtstrend: kein Verkaufs-Signal'); }
  check(!errs.length, `Keine Skriptfehler${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Depot in Euro: EZB-Kurse nur laden, wenn eine Aktie in Fremdwährung im Depot liegt; Depotwert und Ergebnis in Euro mit Kurs- und
// Währungseffekt (gegengerechnet), Zeile je Aktie, Positionen ohne Stückzahl außen vor, Steuer-Schätzer in Euro zum Kurs am
// Verkaufstag. Preise von Hand in Euro (Trade Republic, Scalable) oder Dollar: Umrechnung zum Kurs am Kauftag, der Euro-Preis bleibt
// genau; beim Umschalten ändern sich nur vorausgefüllte Werte. node test-euro.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { allOpen, openRows, text, tap } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');
const fxBody = fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', 'fx.json'), 'utf8');
const FX = JSON.parse(fxBody), ST = JSON.parse(stocks);
const rate = (cur, iso) => { if (cur === 'EUR') return 1; let i = FX.dates.length - 1; while (i > 0 && FX.dates[i] > iso) i--; return FX.rates[cur][i]; };
const last = sym => ST.items.find(x => x.sym === sym).last;
const de = (v, d) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const eur = (v, sign) => `${sign ? (v < 0 ? '−' : v > 0 ? '+' : '±') : v < 0 ? '−' : ''}${de(Math.abs(v), Math.abs(v) >= 1000 ? 0 : 2)} €`;

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  async function page(seed) {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'Europe/Vienna', locale: 'de-AT' })).newPage();
    const fxReq = [];
    p.on('pageerror', e => errs.push(e.message));
    await allOpen(p);
    await p.addInitScript(s => { if (localStorage.getItem('seeded')) return; localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, seed);
    await p.route('**/stock-data/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
    await p.route('**/fx-data/fx.json*', r => { fxReq.push(r.request().url()); r.fulfill({ status: 200, contentType: 'application/json', body: fxBody }); });
    await p.route(/tradingview|finnhub\.io|news-data|fund-data|note-|swing\.json|live-data/, r => r.abort());
    await p.goto(`http://localhost:${port}/#portfolio`, { waitUntil: 'load' });
    await p.waitForSelector('#portfolioBody [data-section="Überblick"]', { timeout: 15000 });
    await p.waitForTimeout(1200);
    await openRows(p, '#portfolioBody [data-section="Überblick"], #portfolioBody .pf-card');
    return { p, fxReq };
  }

  // Erwartung nachrechnen: NVDA 10 Stück zu 150 USD am 2.1.2026, SAP.DE 4 Stück zu 200 EUR, AAPL ohne Stückzahl
  const rB = rate('USD', '2026-01-02'), rN = rate('USD', '2026-11-09');
  const nv = { value: 10 * last('NVDA') / rN, cost: 10 * 150 / rB };
  nv.gain = nv.value - nv.cost; nv.fx = 10 * last('NVDA') * (1 / rN - 1 / rB); nv.stock = nv.gain - nv.fx;
  const sap = { value: 4 * last('SAP.DE'), cost: 800 }; sap.gain = sap.value - sap.cost;
  const { p, fxReq } = await page({
    'dtd-portfolio': [{ id: 'a', sym: 'NVDA', buy: 150, qty: 10, date: '2026-01-02' }, { id: 'b', sym: 'SAP.DE', buy: 200, qty: 4, date: '2026-03-02' }, { id: 'c', sym: 'AAPL', buy: 180 }],
    'daytrade-journal-v1': [{ id: 'j1', ts: '2026-11-02T10:00:00Z', date: '02.11.', sym: 'AMD', dir: 'Long', in: 100, out: 120, qty: 3, note: '' }, { id: 'j2', ts: '2026-10-01T10:00:00Z', date: '01.10.', sym: 'SAP.DE', dir: 'Long', in: 200, out: 190, qty: 1, note: '' }],
  });
  check(fxReq.length === 1, `EZB-Kurse einmal geladen (${fxReq.length})`);
  const sum = await text(p, '#portfolioBody [data-section="Überblick"]');
  console.log('  Übersicht:', sum.slice(0, 400));
  check(sum.includes(`Depotwert in Euro ${eur(nv.value + sap.value)}`), `Depotwert in Euro ${eur(nv.value + sap.value)}`);
  check(sum.includes(`Ergebnis in Euro ${eur(nv.gain + sap.gain, true)}`), `Ergebnis in Euro ${eur(nv.gain + sap.gain, true)}`);
  check(sum.includes(`= Kurs ${eur(nv.stock + sap.gain, true)} + Währung ${eur(nv.fx, true)}`) && /1 Position ohne Stückzahl oder Währung nicht enthalten/.test(sum), 'Aufteilung in Kurs und Währung, AAPL ohne Stückzahl außen vor');
  const pct = (g, c) => { const v = g / c * 100; return `${v > 0 ? '+' : v < 0 ? '−' : ''}${de(Math.abs(v), 1)} %`; };
  const cardOf = async id => ({ worth: await text(p, `#portfolioBody .pf-card[data-id="${id}"] .pf-worth`), body: await text(p, `#portfolioBody .pf-card[data-id="${id}"] .pf-nums`), eur: await p.$(`#portfolioBody .pf-card[data-id="${id}"] .pf-eur`) });
  const N = await cardOf('a'), P = await cardOf('b'), A = await cardOf('c');
  check(N.worth === `${eur(nv.value)} ${pct(nv.gain, nv.cost)}` && N.body.includes(`Kauf 150,00 $ · 10 Stück`) && N.body.includes(`In Euro bezahlt ${de(150 / rB, 2)} € je Stück`) && N.body.includes(`Ergebnis ${eur(nv.gain, true)} (${pct(nv.gain, nv.cost)})`) && N.body.includes(`Davon Kurs ${eur(nv.stock, true)}, Währung ${eur(nv.fx, true)}`), `NVDA in Euro: ${N.worth} | ${N.body}`);
  check(P.worth === `${eur(sap.value)} ${pct(sap.gain, sap.cost)}` && P.body.includes('Kauf 200,00 € · 4 Stück') && !P.eur && !/bezahlt|≈/.test(P.body), `SAP.DE ohne Währungsteil: ${P.worth} | ${P.body}`);
  check(!A.eur && /Kauf 180,00 \$/.test(A.body), 'AAPL ohne Stückzahl: keine Euro-Aufteilung');
  try { await (await p.$('#portfolioBody [data-section="Überblick"]')).screenshot({ path: `${out}/euro-summary.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }

  // Journal und Steuer: Dollar- und Euro-Trades zusammen in Euro (AMD +60 $ am 2.11., SAP −10 € am 1.10.)
  await p.evaluate(() => { location.hash = 'journal'; }); await p.waitForTimeout(700);
  const amd = 60 / rate('USD', '2026-11-02'), stats = await text(p, '#jStats'), tax = await text(p, '#pfTax');
  check(stats.includes(`Gesamt ${de(amd - 10, 2)} €`) && stats.includes(`Ø Gewinn ${de(amd, 2)} €`) && /Ø Verlust [−-]10,00 €/.test(stats), `Journal zählt in Euro zusammen (${de(amd, 2)} − 10 = ${de(amd - 10, 2)} €)`);
  check(/in Euro umgerechnet zum EZB-Referenzkurs/i.test(tax) && tax.includes(`${de(amd, 2)} €`) && tax.includes(`${de(amd - 10, 2)} €`), `Steuer-Schätzer in Euro (${de(amd, 2)} €)`);

  // nur Euro-Aktien: keine Kurse laden
  const e = await page({ 'dtd-portfolio': [{ id: 'b', sym: 'SAP.DE', buy: 200, qty: 4 }] });
  check(e.fxReq.length === 0 && /Depotwert in Euro/.test(await text(e.p, '#portfolioBody [data-section="Überblick"]')), 'nur Euro-Aktien: keine EZB-Kurse nötig, Euro-Werte trotzdem da');

  // Von Hand in Euro eintragen, wie es bei Trade Republic und Scalable steht
  const h = await page({ 'dtd-portfolio': [{ id: 'b', sym: 'SAP.DE', buy: 200, qty: 4 }] }), q = h.p;
  const pos = sym => q.evaluate(s => (JSON.parse(localStorage.getItem('dtd-portfolio')) || []).find(x => x.sym === s), sym);
  const sel = () => q.$eval('#pfCur', s => ({ v: s.value, off: s.disabled, own: s.options[1].textContent }));
  const add = async o => { await q.fill('#pfSym', o.sym); await q.keyboard.press('Escape'); await q.fill('#pfBuy', o.buy); if (o.cur) await q.selectOption('#pfCur', o.cur); await q.fill('#pfQty', o.qty); await q.fill('#pfDate', o.date || ''); await q.fill('#pfStop', o.stop || ''); await tap(q, '#pfForm button[type=submit]'); await q.waitForTimeout(500); };
  await q.fill('#pfSym', 'SAP.DE'); const s1 = await sel(); await q.fill('#pfSym', 'NVDA'); const s2 = await sel();
  check(s1.off && s1.v === 'EUR' && !s2.off && s2.own === '$' && s2.v === 'own', `Währung am Preisfeld: Euro-Aktie fest in €, US-Aktie wählbar (${JSON.stringify([s1, s2])})`);
  // Neue Kurse zeichnen das Formular neu, während eine Euro-Aktie im Feld steht: Das feste „€“ darf nicht zur eigenen Wahl werden
  await q.fill('#pfSym', 'SAP.DE'); await q.evaluate(() => window.DTD.startPortfolio()); await q.waitForTimeout(300); const s3 = await sel();
  await q.fill('#pfSym', 'NVDA'); const s4 = await sel();
  check(s3.off && s3.v === 'EUR' && !s4.off && s4.v === 'own', `Währungswahl übersteht neue Kurse beim Tippen (${JSON.stringify([s3, s4])})`);
  // … und mitten im Tippen: Der Cursor bleibt an seiner Stelle, kein Buchstabe geht verloren
  const again = () => q.evaluate(() => { document.activeElement.__alt = 1; window.DTD.startPortfolio(); }).then(() => q.waitForTimeout(300));
  await q.fill('#pfSym', ''); await q.keyboard.type('SA'); await again(); const neu = await q.$eval('#pfSym', e => !e.__alt); await q.keyboard.type('P.DE'); const s5 = await sel();
  const typed = await q.$eval('#pfSym', e => [e.value, document.activeElement === e]);
  await q.keyboard.press('Escape'); await q.fill('#pfBuy', '1234'); await q.$eval('#pfBuy', e => e.setSelectionRange(2, 2)); await again(); await q.keyboard.type('9');
  const num = await q.$eval('#pfBuy', e => e.value); await q.fill('#pfBuy', '');
  check(neu && typed[0] === 'SAP.DE' && typed[1] && s5.off && num === '12934', `Tippen, während neue Kurse kommen: Cursor bleibt (${typed.join(', ')}; Preis ${num})`);
  await add({ sym: 'NVDA', buy: '131,40', cur: 'EUR', qty: '5,5', date: '2026-01-02', stop: '120' });
  const n1 = await pos('NVDA'), rate2 = rate('USD', '2026-01-02');
  check(n1 && Math.abs(n1.buy - 131.4 * rate2) < 0.001 && n1.eb === 131.4 && Math.abs(n1.stop - 120 * rN) < 0.001 && n1.date === '2026-01-02', `in Euro eingetragen: ${n1 && n1.buy} $ zum Kurs vom Kauftag, Stop ${n1 && n1.stop} $`);
  await openRows(q, '#portfolioBody .pf-card');
  const nt = await text(q, `#portfolioBody .pf-card[data-id="${n1.id}"] .pf-nums`), val = 5.5 * last('NVDA') / rN, cost = 5.5 * 131.4;
  check(nt.includes('In Euro bezahlt 131,40 € je Stück') && nt.includes(`Ergebnis ${eur(val - cost, true)}`), `Ergebnis gegen den bezahlten Euro-Preis: ${nt}`);
  check((await sel()).v === 'EUR', 'die Wahl „€“ bleibt für die nächste Aktie');
  await add({ sym: 'KO', buy: '55', qty: '2' });
  const k1 = await pos('KO');
  check(k1.eb === 55 && !k1.date && Math.abs(k1.buy - 55 * rN) < 0.001, `ohne Kaufdatum: letzter EZB-Kurs, Euro-Preis bleibt 55 (${k1.buy} $)`);
  // Bearbeiten: vorausgefüllte Werte wechseln mit der Währung, unverändert gespeichert bleibt alles gleich
  await openRows(q, '#portfolioBody .pf-card');
  const act = async (id, a) => { const c = `#portfolioBody .pf-card[data-id="${id}"]`; if (!(await q.$(`${c} [data-act="${a}"]`))) await q.click(`${c} [data-act="more"]`); await q.click(`${c} [data-act="${a}"]`); await q.waitForTimeout(400); };
  await act(n1.id, 'edit');
  const f1 = await q.$eval('#pfBuy', x => x.value), g1 = await q.$eval('#pfStop', x => x.value);
  await q.selectOption('#pfCur', 'own'); const f2 = await q.$eval('#pfBuy', x => x.value);
  await q.selectOption('#pfCur', 'EUR'); const f3 = await q.$eval('#pfBuy', x => x.value);
  await q.click('#pfForm button[type=submit]'); await q.waitForTimeout(500);
  const n2 = await pos('NVDA');
  check(f1 === '131,4' && g1 === '120' && f2 === String(Math.round(n1.buy * 100) / 100).replace('.', ',') && f3 === '131,4' && JSON.stringify(n2) === JSON.stringify(n1), `Bearbeiten: € ${f1} ↔ $ ${f2}, gespeichert ohne Änderung bleibt gleich`);
  // Nachkauf in Euro: beide Euro-Preise zählen
  await openRows(q, '#portfolioBody .pf-card'); await act(n1.id, 'lotbuy');
  const pre = await q.$eval('form.pf-trade input[name=p]', x => x.value);
  await q.fill('form.pf-trade input[name=q]', '1'); await q.fill('form.pf-trade input[name=p]', '160'); await q.fill('form.pf-trade input[name=d]', '2026-11-02'); await q.click('form.pf-trade button[type=submit]'); await q.waitForTimeout(500);
  const n3 = await pos('NVDA');
  check(pre === String(Math.round(last('NVDA') / rN * 100) / 100).replace('.', ',') && n3.lots.length === 2 && n3.lots[0].e === 131.4 && n3.lots[1].e === 160 && Math.abs(n3.lots[1].p - 160 * rate('USD', '2026-11-02')) < 0.001 && n3.eb === undefined, `Nachkauf in Euro (vorgeschlagen ${pre} €): ${JSON.stringify(n3.lots)}`);
  await openRows(q, '#portfolioBody .pf-card');
  const c3 = await text(q, `#portfolioBody .pf-card[data-id="${n1.id}"] .pf-nums`), avg = (5.5 * 131.4 + 160) / 6.5;
  check(c3.includes(`In Euro bezahlt ${de(avg, 2)} € je Stück`), `Durchschnitt in Euro ${de(avg, 2)} €`);
  // Verkauf in Euro: das Ergebnis steht genau so im Journal, Kauf und Verkauf zum Kurs ihres Tages
  await act(n1.id, 'lotsell');
  await q.fill('form.pf-trade input[name=q]', '2'); await q.fill('form.pf-trade input[name=p]', '170'); await q.fill('form.pf-trade input[name=d]', '2026-11-03'); await q.click('form.pf-trade button[type=submit]'); await q.waitForTimeout(500);
  const jv = await q.evaluate(() => JSON.parse(localStorage.getItem('daytrade-journal-v1') || '[]')), ge = (170 - avg) * 2;
  check(jv.length === 1 && Math.abs(jv[0].ge - ge) < 0.006 && Math.abs(jv[0].out - 170 * rate('USD', '2026-11-03')) < 0.001 && /Gewinn \+?\d+,\d\d €/.test(await text(q, '#toasts, .toast')), `Teilverkauf in Euro: ${de(ge, 2)} € (${JSON.stringify(jv[0])})`);
  // „ohne Euro“ eingetragen: Kurswährung wie bisher
  await add({ sym: 'AMD', buy: '100', cur: 'own', qty: '1' });
  const am = await pos('AMD');
  check(am.buy === 100 && am.eb === undefined, `in Dollar eingetragen bleibt Dollar (${am.buy})`);
  check(h.fxReq.length === 1, `EZB-Kurse erst beim ersten Umrechnen geladen (${h.fxReq.length})`);

  check(!errs.length, `Keine Skriptfehler${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

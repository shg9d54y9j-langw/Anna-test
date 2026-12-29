// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Depot-Link (depotlink.js): …/#depot=tr,eur,SYM:Stück:Einstand[:Datum] öffnet das Portfolio und zeigt die Positionen zur
// Bestätigung; bis dahin bleibt die Adresse stehen, gespeichert wird nichts. Übernehmen: Einstand in Euro wird zum EZB-Kurs in die
// Währung der Kursdaten umgerechnet (ohne Datum zum letzten EZB-Kurs, der Kauf bleibt dann ohne Datum), der Einstand in Euro bleibt wie im Link;
// Positionen verschwinden aus der Adresse; „Rückgängig“ steht bereit. Mehrere Käufe je Wert, unlesbare Einträge (auch HTML) bleiben
// draußen; Abbrechen speichert nichts; erneuter Link aus demselben Depot ersetzt, anderes Depot wird zusammengeführt; Link in Dollar;
// Einfügen von Hand unter „Vom Broker übernehmen“; Hinweis fürs iPhone mit „Link kopieren“. Erfundene Positionen, keine echten.
// node test-depotlink.js <port> <ausgabe>
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const { openRows, text } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');
const fxBody = fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', 'fx.json'), 'utf8');
const fx = JSON.parse(fxBody);
const usdOn = d => { let k = fx.dates.findIndex(x => x > d); k = k < 0 ? fx.dates.length - 1 : k - 1; return fx.rates.USD[k]; };

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  async function page(ctxOpts = {}) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, ...ctxOpts });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/raw\.githubusercontent\.com/, r => r.fulfill({ status: 404, body: '' }));
    await p.route(/tradingview|finnhub\.io|supabase|anthropic/, r => r.abort());
    await p.route('**/stock-data/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
    await p.route('**/fx-data/fx.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: fxBody }));
    await p.addInitScript(() => localStorage.setItem('dtd-welcome', '1'));
    return { ctx, p };
  }
  const pf = p => p.evaluate(() => JSON.parse(localStorage.getItem('dtd-portfolio') || '[]'));
  const drawer = p => p.evaluate(() => ({ open: !document.getElementById('drawer').hidden, title: document.getElementById('drawerTitle').textContent, text: document.getElementById('drawerBody').innerText, html: document.getElementById('drawerBody').innerHTML }));
  const waitTable = async p => { for (let i = 0; i < 50; i++) { if (await p.$('#drawer:not([hidden]) .dl-table, #drawer:not([hidden]) [data-dl-act="cancel"]')) return; await p.waitForTimeout(100); } };

  // 1) Link öffnen: Portfolio, Bestätigung, Adresse bleibt, nichts gespeichert
  const A = await page();
  const LINK = '#depot=tr,eur,NVDA:2.5:100,RHM.DE:1:500,NVDA:1.5:120:2026-01-15,XYZQ.DE:3:10,bad::x,%3Cimg%20src=x%20class=dl-xss%20onerror=alert(1)%3E:1:1';
  await A.p.goto(`http://localhost:${port}/${LINK}`, { waitUntil: 'load' });
  await A.p.waitForTimeout(600);
  await waitTable(A.p);
  let d = await drawer(A.p);
  const view = await A.p.evaluate(() => [...document.querySelectorAll('#views > .view')].filter(v => !v.hidden).map(v => v.id).join());
  check(view === 'portfolio' && d.open && d.title === 'Depot aus Link übernehmen', `Link öffnet das Portfolio und die Bestätigung (${view}, „${d.title}“)`);
  check(/3 Positionen/.test(d.text) && /Trade Republic/.test(d.text) && /2 Käufe/.test(d.text) && /Kurs fehlt/.test(d.text) && /2 Einträge sind unlesbar/.test(d.text), 'Tabelle: 3 Positionen, NVIDIA mit 2 Käufen, unbekannter Wert ohne Kurs, 2 unlesbare Einträge');
  check(/Summe/.test(d.text) && d.text.replace(/\u00a0/g, ' ').includes('960,00 €'), 'Summe des Einstands in Euro: 960,00 € (430 + 500 + 30)');
  check(!(await A.p.$('.dl-xss')), 'kein eingeschleustes HTML im Fenster');
  const hash1 = await A.p.evaluate(() => location.hash);
  check(/^#depot=/.test(hash1) && (await pf(A.p)).length === 0, 'vor dem Bestätigen: Adresse unverändert, nichts gespeichert');
  check(/umgerechnet/.test(d.text) && /NVDA/.test(d.text) && /Rückgängig/.test(d.text) && !(await A.p.$('.dl-ios')), 'Hinweise: EZB-Umrechnung, Ersetzen, Rückgängig; kein iPhone-Hinweis am Computer');
  await A.p.screenshot({ path: path.join(out, 'depotlink-confirm.png') });

  // 2) Übernehmen
  await A.p.click('[data-dl-act="apply"]');
  await A.p.waitForTimeout(800);
  const after = await A.p.evaluate(() => ({ hash: location.hash, drawer: document.getElementById('drawer').hidden, toast: [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' | '), undo: !!localStorage.getItem('dtd-restore-undo') }));
  const list = await pf(A.p);
  const nv = list.find(h => h.sym === 'NVDA'), rh = list.find(h => h.sym === 'RHM.DE'), xy = list.find(h => h.sym === 'XYZQ.DE');
  check(after.hash === '#portfolio' && after.drawer && /Depot übernommen/.test(after.toast) && after.undo, `übernommen: Adresse ohne Positionen (${after.hash}), Meldung, Rückgängig bereit`);
  check(list.length === 3 && nv && nv.lots && nv.lots.length === 2 && Math.abs(nv.qty - 4) < 1e-9 && rh && rh.qty === 1 && Math.abs(rh.buy - 500) < 1e-9 && xy && xy.qty === 3, `Positionen: ${list.map(h => `${h.sym} ${h.qty}`).join(', ')}`);
  const l1 = nv && nv.lots.find(l => l.q === 2.5), l2 = nv && nv.lots.find(l => l.q === 1.5);
  check(l1 && l1.d === null && l1.e === 100 && l2.e === 120 && Math.abs(l1.p - 100 * usdOn(fx.last)) < 1e-3 && l2 && l2.d === '2026-01-15' && Math.abs(l2.p - 120 * usdOn('2026-01-15')) < 1e-3 && l1.s === 'tr',
    `Dollar-Kurse zum EZB-Kurs, Euro-Preis bleibt erhalten: ${l1 && l1.p} $ ohne Datum, ${l2 && l2.p} $ am ${l2 && l2.d}`);
  await openRows(A.p, '#portfolioBody'); await A.p.waitForTimeout(200);
  const row = await text(A.p, '#portfolioBody details.pf-card:has([data-sym="NVDA"], [data-open="NVDA"])');
  check(/Ø Kauf 107,50 € ≈ [\d,.]+ \$/.test(row) && !/In Euro bezahlt|Davon/.test(row), `ohne Kaufdatum: Euro-Preis zuerst, kein erfundener Währungsanteil (${(/Ø Kauf .{0,60}/.exec(row) || [''])[0]})`);
  const undo = await text(A.p, '#pfImport .bd-undo').catch(() => '');
  check(/^Zuletzt übernommen: Depot-Link \(Trade Republic\), .+ Rückgängig$/.test(undo), `Rückgängig direkt bei „Vom Broker übernehmen“ (${undo})`);
  await A.p.waitForTimeout(500);
  const snap = await A.p.evaluate(() => { const s = window.DTD.pfSnapshot(); const r = s.rows.find(x => x.sym === 'NVDA'); return { cost: r && r.eur ? r.eur.cost : null, rh: (s.rows.find(x => x.sym === 'RHM.DE') || {}).eur }; });
  check(snap.cost !== null && Math.abs(snap.cost - 430) < 0.02 && snap.rh && Math.abs(snap.rh.cost - 500) < 1e-6, `Einstand in Euro wie im Link: NVIDIA ${snap.cost && snap.cost.toFixed(2)} € (2,5 × 100 + 1,5 × 120 = 430), Rheinmetall 500 €`);

  // 3) Abbrechen speichert nichts und räumt die Adresse – hier bei schon offener Seite (nur der Teil hinter # ändert sich)
  await A.p.goto(`http://localhost:${port}/#depot=tr,eur,KO:7:50`, { waitUntil: 'load' });
  await A.p.waitForTimeout(600);
  await waitTable(A.p);
  await A.p.click('[data-dl-act="cancel"]');
  await A.p.waitForTimeout(300);
  const c = await A.p.evaluate(() => ({ hash: location.hash, n: JSON.parse(localStorage.getItem('dtd-portfolio')).length, ko: JSON.parse(localStorage.getItem('dtd-portfolio')).some(h => h.sym === 'KO') }));
  check(c.hash === '#portfolio' && c.n === 3 && !c.ko, 'Abbrechen: nichts gespeichert, Adresse ohne Positionen');
  // Schließen über ✕ wirkt wie Abbrechen
  await A.p.goto(`http://localhost:${port}/#depot=tr,eur,KO:7:50`, { waitUntil: 'load' });
  await A.p.waitForTimeout(600);
  await waitTable(A.p);
  await A.p.keyboard.press('Escape');
  await A.p.waitForTimeout(300);
  check((await A.p.evaluate(() => location.hash)) === '#portfolio' && !(await pf(A.p)).some(h => h.sym === 'KO'), 'Schließen mit Escape: ebenfalls nichts gespeichert, Adresse geräumt');

  // 4) Neuer Link aus demselben Depot ersetzt dessen Einträge; anderes Depot (Scalable, in Dollar) wird zusammengeführt
  await A.p.goto(`http://localhost:${port}/#depot=tr,eur,NVDA:1:200`, { waitUntil: 'load' });
  await A.p.waitForTimeout(600);
  await waitTable(A.p);
  await A.p.click('[data-dl-act="apply"]');
  await A.p.waitForTimeout(600);
  let nv2 = (await pf(A.p)).find(h => h.sym === 'NVDA');
  check(nv2 && nv2.qty === 1 && nv2.lots.length === 1, `gleiches Depot: NVIDIA ersetzt (${nv2 && nv2.qty} Stück)`);
  await A.p.goto(`http://localhost:${port}/#depot=sc,usd,NVDA:2:150:2026-03-02`, { waitUntil: 'load' });
  await A.p.waitForTimeout(600);
  await waitTable(A.p);
  d = await drawer(A.p);
  check(/Scalable Capital/.test(d.text), 'Depot „sc“ erkannt (Scalable Capital)');
  await A.p.click('[data-dl-act="apply"]');
  await A.p.waitForTimeout(600);
  nv2 = (await pf(A.p)).find(h => h.sym === 'NVDA');
  const scLot = nv2 && nv2.lots.find(l => l.s === 'sc');
  check(nv2 && nv2.qty === 3 && nv2.lots.length === 2 && scLot && scLot.p === 150 && scLot.d === '2026-03-02', `anderes Depot zusammengeführt, Dollar-Link ohne Umrechnung (${nv2 && nv2.qty} Stück, Scalable-Kauf ${scLot && scLot.p} $)`);
  await A.ctx.close();

  // 5) Einfügen von Hand unter „Vom Broker übernehmen“
  const B = await page();
  await B.p.goto(`http://localhost:${port}/#portfolio`, { waitUntil: 'load' });
  await B.p.waitForTimeout(800);
  await B.p.evaluate(() => { window.DTD.folds.open(document.getElementById('pfImport')); });
  await B.p.click('#pfImport [data-act="depot-link"]');
  await B.p.waitForTimeout(300);
  await B.p.fill('#dlText', 'nur Text ohne Link');
  await B.p.click('[data-dl-act="read"]');
  check(/Kein Depot-Link erkannt/.test(await B.p.textContent('#dlHint')), 'Einfügen: Text ohne Link wird erkannt');
  await B.p.fill('#dlText', `Schau: http://localhost:${port}/#depot=tr,eur,KO:4:55.5 – fertig`);
  await B.p.click('[data-dl-act="read"]');
  await waitTable(B.p);
  d = await drawer(B.p);
  check(d.title === 'Depot aus Link übernehmen' && /1 Position/.test(d.text) && !/Link kopieren/.test(d.text), 'eingefügter Link (auch mitten im Text) zeigt die Bestätigung, ohne „Link kopieren“');
  await B.p.click('[data-dl-act="apply"]');
  await B.p.waitForTimeout(600);
  const ko = (await pf(B.p)).find(h => h.sym === 'KO');
  check(ko && ko.qty === 4 && ko.lots[0].d === null && ko.lots[0].e === 55.5 && Math.abs(ko.lots[0].p - Math.round(55.5 * usdOn(fx.last) * 1e4) / 1e4) < 1e-9, `von Hand eingefügt und übernommen (KO ${ko && ko.qty} Stück zu ${ko && ko.lots[0].p} $)`);
  await B.ctx.close();

  // 6) iPhone-Browser: Hinweis auf getrennten Speicher und „Link kopieren“
  const C = await page({ ...devices['iPhone 13'] });
  await C.p.goto(`http://localhost:${port}/#depot=tr,eur,RHM.DE:2:400`, { waitUntil: 'load' });
  await C.p.waitForTimeout(800);
  await waitTable(C.p);
  d = await drawer(C.p);
  check(/App vom Home-Bildschirm/.test(d.text) && !!(await C.p.$('[data-dl-act="copy"]')), 'iPhone: Hinweis auf getrennten Speicher und Knopf „Link kopieren“');
  const wrapH = await C.p.evaluate(() => document.querySelector('#drawerBody .table-wrap').getBoundingClientRect().height);
  check(wrapH > 60, `iPhone: Tabelle bei langem Inhalt sichtbar, nicht zusammengefallen (${Math.round(wrapH)} px)`);
  await C.p.screenshot({ path: path.join(out, 'depotlink-iphone.png') });
  await C.ctx.close();

  // 7) Rechnen ohne Fenster: parse und Grenzen
  const D = await page();
  await D.p.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' });
  await D.p.waitForTimeout(500);
  const P = await D.p.evaluate(() => {
    const L = window.DTD.depotLink;
    const many = 'depot=' + Array.from({ length: 70 }, (_, i) => `S${i}:1:1`).join(',');
    return { none: L.parse('https://x/#portfolio'), chf: L.parse('#depot=ot;chf;nesn:1,5:90'), many: L.parse(many).recs.length, neg: L.parse('#depot=tr,eur,NVDA:-1:100,NVDA:1:0,NVDA:1:100:2026-13').bad.length, low: L.parse('#depot=tr,eur,nvda:1:100').recs[0].sym };
  });
  check(P.none === null && P.chf.src === 'ot' && P.chf.cur === 'CHF' && P.many === 60 && P.neg === 3 && P.low === 'NVDA', `Lesen: ohne #depot= nichts, Depot/Währung erkannt, höchstens 60 Werte, ungültige Zahlen und Daten abgelehnt (${JSON.stringify({ chf: P.chf.bad, many: P.many, neg: P.neg })})`);
  await D.ctx.close();

  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

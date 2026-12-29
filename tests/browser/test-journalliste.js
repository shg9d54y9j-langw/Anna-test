// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Journal „Alle Trades“ am Handy: Monate mit Summe, Firmennamen, Haltedauer, Ergebnis in Euro und Prozent; öffnen, Grund antippen, Notiz
// schreiben, Zahlen berichtigen (Fokus bleibt, das genaue Euro-Ergebnis wandert mit), löschen und zurückholen, Excel-Datei; von Hand mit
// Firmenname und Datum eintragen; Verkauf aus dem Depot mit Grund und Haltedauer, ohne Tageslimit; Auswertung nach Grund und Haltedauer;
// eine Aktie nur mit ihrem Namen ins Depot; 320 px. Erfundene Daten, gestellte Uhr. node test-journalliste.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, text } = require('./helpers');
const fix = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  ctx.setDefaultTimeout(8000);
  const st = JSON.parse(fix('stocks.json')), last = s => st.items.find(x => x.sym === s).last;
  const sent = await offline(ctx, { 'stock-data/stocks.json': JSON.stringify(st), 'fx.json': JSON.stringify({ base: 'EUR', dates: ['2026-01-02', '2026-11-09'], rates: { USD: [1.25, 1.25] }, last: { date: '2026-11-09', USD: 1.25 } }) });
  await ctx.clock.setFixedTime(new Date('2026-11-16T10:00:00+01:00'));
  const T = (id, ts, sym, a, z, q, o = {}) => ({ id, ts: ts.length > 10 ? ts : `${ts}T12:00:00.000Z`, date: '', sym, dir: 'Long', in: a, out: z, qty: q, note: '', ...o });
  const nv = last('NVDA') / 1.25;   // Kurs in Euro
  const JOURNAL = [
    T('a', '2026-11-04', 'NVDA', 100, 80, 5, { ge: -90, from: '2026-01-10', note: 'Verkauf aus dem Depot (Durchschnittspreis 100,00)' }),
    T('b', '2026-11-04', 'SAP.DE', 200, 220, 2, { from: '2026-10-05', note: '#bauch' }), T('c', '2026-10-01', 'NVDA', nv, nv / 1.5, 1, { cur: 'EUR', from: '2025-10-01', note: 'zu nervös #bauch' }),
    T('d', '2026-09-01', 'NVDA', 50, nv / 1.3, 1, { cur: 'EUR', from: '2026-08-15', note: '#bauch' }), T('e', '2026-08-03', 'AAPL', 100, 90, 1, { cur: 'EUR', from: '2025-08-01' }), T('f', '2026-07-01', 'AAPL', 100, 110, 1, { cur: 'EUR', from: '2026-06-01' }),
    T('g', '2026-06-01', 'MSFT', 100, 120, 1, { cur: 'EUR', from: '2026-05-20' }), T('h', '2026-05-04T14:05:00.000Z', 'TSLA', 100, 105, 1, { cur: 'EUR', dir: 'Short' }), T('i', '2026-04-01', 'MSFT', 100, 95, 1, { cur: 'EUR', from: '2025-04-01' }), T('k', '2026-03-02', 'KO', 50, 49, 1, { cur: 'EUR' }),
    T('l', '2026-02-02', 'KO', 50, 52, 1, { cur: 'EUR', note: '#fomo' })];
  await ctx.addInitScript(J => { localStorage.setItem('dtd-welcome', '1'); localStorage.setItem('dtd-swipe-hint', 'true'); if (localStorage.getItem('seeded')) return; localStorage.setItem('seeded', '1'); localStorage.setItem('daytrade-journal-v1', JSON.stringify(J)); localStorage.setItem('dtd-portfolio', JSON.stringify([{ id: 'p1', sym: 'SAP.DE', buy: 150, qty: 10, date: '2026-05-04' }])); }, JOURNAL);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${port}/#journal`, { waitUntil: 'load' }); await p.waitForSelector('#jlBody [data-jl-id]'); await p.waitForTimeout(700);
  const store = id => p.evaluate(id => JSON.parse(localStorage.getItem('daytrade-journal-v1')).find(t => t.id === id), id), body = () => text(p, '#jlBody'), row = id => text(p, `[data-jl-id="${id}"]`), stats = () => text(p, '#jStats');
  const act = (id, a) => p.click(`[data-jl-id="${id}"] [data-jl="${a}"]`);

  // 1) Liste
  const l0 = await body();
  check(/^November 2026 −50,00 € Mi 4\. NVIDIA 10 Monate −90,00 € −22,0 % .*SAP 4 Wochen · Bauchgefühl \+40,00 € \+10,0 % Oktober 2026 Do 1\. NVIDIA/.test(l0), `Monat mit Summe, Firmenname, Haltedauer, Euro und Prozent (${l0.slice(0, 150)}…)`);
  check((await p.$$('#jlBody [data-jl-id]')).length === 10 && /Alle 11 zeigen/.test(l0), 'zehn Trades, der Rest auf Wunsch');
  await p.click('[data-jl="all"]'); check((await p.$$('#jlBody [data-jl-id]')).length === 11, 'alle gezeigt');
  // 2) öffnen: Preise, Kurs seit dem Verkauf, Grund
  await p.click('[data-jl-id="c"] > summary'); await p.waitForTimeout(200);
  const c1 = await row('c');
  check(/1 Stück, gekauft am 1\. Oktober 2025 zu .* € und verkauft am 1\. Oktober 2026/.test(c1) && /Seit dem Verkauf ist der Kurs um 50 % gestiegen/.test(c1), `Einzelheiten und Kurs seit dem Verkauf (${c1.slice(0, 220)}…)`);
  check(await p.getAttribute('[data-jl-id="c"] [data-jl="why:bauch"]', 'aria-pressed') === 'true' && await p.inputValue('[data-jl-id="c"] [data-jl-ed="note"]') === 'zu nervös', 'Grund markiert, Notiz ohne Schlagwort');
  await act('c', 'why:regel'); await p.waitForTimeout(200);
  check((await store('c')).note === 'zu nervös #regel' && await p.evaluate(() => document.activeElement.dataset.jl === 'why:regel'), 'anderer Grund: gespeichert, Knopf behält den Fokus');
  await act('c', 'why:regel'); await p.waitForTimeout(150); check((await store('c')).note === 'zu nervös', 'noch einmal getippt: Grund weg'); await act('c', 'why:bauch');
  await p.fill('[data-jl-id="c"] [data-jl-ed="note"]', 'vor den Zahlen <b>x</b>'); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
  check((await store('c')).note === 'vor den Zahlen <b>x</b> #bauch' && !(await p.$('#jlBody b b')), 'Notiz geändert, HTML bleibt Text');
  // 3) Zahlen berichtigen: Fokus bleibt, das genaue Euro-Ergebnis verschiebt sich
  await p.click('[data-jl-id="a"] > summary'); await act('a', 'fix'); await p.waitForTimeout(200);
  await p.fill('[data-jl-id="a"] [data-jl-ed="out"]', '90'); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
  check((await store('a')).ge === -50 && await p.evaluate(() => document.activeElement.dataset.jlEd === 'qty'), `Verkaufspreis 80 → 90 $: ${(await store('a')).ge} € statt −90 €, das nächste Feld bleibt aktiv`);
  check(/−50,00 €/.test(await text(p, '[data-jl-id="a"] > summary')), 'die Zeile darüber stimmt sofort');
  await p.fill('[data-jl-id="a"] [data-jl-ed="qty"]', '10'); await p.keyboard.press('Tab'); await p.waitForTimeout(600); check((await store('a')).ge === -100 && /Verkauf aus dem Depot/.test((await store('a')).note), 'doppelte Stückzahl: doppeltes Ergebnis, der Vermerk bleibt');
  await p.fill('[data-jl-id="a"] [data-jl-ed="from"]', '2026-12-01').catch(() => 0); await p.evaluate(() => { const i = document.querySelector('[data-jl-id="a"] [data-jl-ed="from"]'); i.value = '2026-12-01'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(200);
  check((await store('a')).from === '2026-01-10', 'Kauf nach dem Verkauf wird nicht gespeichert');
  // 4) löschen und zurückholen
  await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(500);
  await act('a', 'del'); await p.waitForTimeout(300);
  const seen = await p.evaluate(() => { const r = document.querySelector('#jlBody .bd-undo').getBoundingClientRect(); return r.top > 50 && r.bottom < innerHeight - 60; });
  check(!(await store('a')) && seen && /NVIDIA gelöscht Rückgängig/.test(await body()), 'gelöscht, „Rückgängig“ steht im Bild');
  await p.click('[data-jl="undo"]'); await p.waitForTimeout(200); check(!!(await store('a')) && !/gelöscht/.test(await body()), 'zurückgeholt');
  // 5) Excel-Datei
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-jl="xls"]')]), csv = fs.readFileSync(await dl.path(), 'utf8').split('\r\n');
  check(/^journal-2026-11-16\.csv$/.test(dl.suggestedFilename()) && csv.length === 12 && /^\ufeff"Verkauft am";"Gekauft am";"Aktie"/.test(csv[0]) && csv.some(r => r.startsWith('04.11.2026;05.10.2026;"SAP";"SAP.DE";Long;2;200;220;"EUR";40;10;"Bauchgefühl"')), `Excel-Datei mit Kaufdatum, Name und Grund (${csv[11]})`);

  // 6) Auswertung: Grund mit Kurs seither, Wochentag nur beim Day-Trading; Haltedauer im Verhaltens-Check
  await p.evaluate(() => window.DTD.folds.setAll(true)); await p.waitForTimeout(400);
  const ins = await text(p, '#jInsights');
  check(/Warum verkauft Grund .*Bauchgefühl 3 Trades/.test(ins) && !/Wochentag|Tageszeit/.test(ins.replace(/Tageszeit nach Wiener.*/, '')), `Auswertung nach Grund, ohne Wochentag bei Verkäufen ohne Uhrzeit (${(/Warum verkauft.{0,120}/.exec(ins) || [''])[0]})`);
  check(/Verkauft mit dem Grund „Bauchgefühl“: Der Kurs ist danach im Schnitt um \d+ % gestiegen/.test(ins), 'Einsicht: nach Bauchgefühl-Verkäufen stieg der Kurs');
  check(/Wie lange Sie halten Gewinner im Schnitt .*, Verlierer .*Odean 1998/.test(await text(p, '#psychJournal')), 'Verhaltens-Check: Verlierer länger gehalten als Gewinner');

  // 7) von Hand: Firmenname statt Kürzel, früheres Datum, Komma-Zahlen
  await p.fill('#jSym', 'Rheinmetall'); await p.fill('#jQty', '2'); await p.fill('#jIn', '1.000,50'); await p.fill('#jOut', '1100'); await p.fill('#jDate', '2026-10-20'); await p.fill('#jFrom', '2026-10-06'); await p.click('#jForm button[type="submit"]'); await p.waitForTimeout(400);
  const neu = await p.evaluate(() => JSON.parse(localStorage.getItem('daytrade-journal-v1')).slice(-1)[0]);
  check(neu.sym === 'RHM.DE' && neu.in === 1000.5 && neu.ts === '2026-10-20T12:00:00.000Z' && neu.from === '2026-10-06' && await p.inputValue('#jDate') === '2026-11-16', `mit Namen und Datum eingetragen (${JSON.stringify(neu)})`);
  check(await p.evaluate(() => document.querySelector('#jToday').hidden), 'nachgetragen: kein Tageslimit für heute');
  await p.fill('#jSym', 'NVDA'); await p.fill('#jQty', '1'); await p.fill('#jIn', '100'); await p.fill('#jOut', '99'); await p.click('#jForm button[type="submit"]'); await p.waitForTimeout(300);
  check(await p.evaluate(() => !document.querySelector('#jToday').hidden), 'heute eingetragen: zählt fürs Tageslimit');

  // 8) Verkauf im Depot mit Grund
  await p.evaluate(() => { location.hash = 'portfolio'; }); await p.waitForSelector('#portfolioBody .pf-card'); await p.click('#portfolioBody .pf-card > summary'); await p.waitForTimeout(300);
  for (const a of ['more', 'lotsell']) { await p.evaluate(a => document.querySelector(`#portfolioBody .pf-card [data-act="${a}"]`).click(), a); await p.waitForTimeout(250); } await p.waitForSelector('form.pf-trade');
  await p.fill('form.pf-trade [name="q"]', '4'); await p.fill('form.pf-trade [name="p"]', '160'); await p.selectOption('form.pf-trade [name="w"]', 'steuer'); await p.click('form.pf-trade button[type="submit"]'); await p.waitForTimeout(500);
  const sale = await p.evaluate(() => JSON.parse(localStorage.getItem('daytrade-journal-v1')).slice(-1)[0]);
  check(sale.sym === 'SAP.DE' && /Teilverkauf aus dem Depot .* #steuer$/.test(sale.note) && sale.from === '2026-05-04' && sale.ge === 40, `Verkauf aus dem Depot: Grund und Kaufdatum im Journal (${JSON.stringify(sale)})`);
  // Aktie nur mit dem Namen anlegen, ohne den Vorschlag anzutippen
  await p.evaluate(() => window.DTD.folds.open(document.getElementById('pfForm').closest('[data-fold]') || document.getElementById('pfForm'))); await p.waitForTimeout(200);
  await p.fill('#pfSym', 'Rheinmetall'); await p.fill('#pfBuy', '900'); await p.fill('#pfQty', '1'); await p.evaluate(() => document.getElementById('pfForm').requestSubmit()); await p.waitForTimeout(500);
  check((await p.evaluate(() => JSON.parse(localStorage.getItem('dtd-portfolio')).map(h => h.sym))).join() === 'SAP.DE,RHM.DE', 'Depot: „Rheinmetall“ wird zu RHM.DE');

  await p.setViewportSize({ width: 320, height: 700 }); await p.evaluate(() => { location.hash = 'journal'; }); await p.waitForTimeout(700); await p.click('#jlBody [data-jl-id] > summary'); await p.waitForTimeout(300);
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '320 px: nichts ragt hinaus');
  try { await p.screenshot({ path: path.join(out, 'journal-liste.png'), fullPage: true }); } catch { /* nur zur Ansicht */ }
  check(!sent.some(r => r.method !== 'GET' || r.body), 'nichts verlässt den Browser');
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

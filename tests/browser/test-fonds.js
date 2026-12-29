// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Fonds richtig einordnen: breiter ETF (jederzeit, Gegenstück zum US-Fonds, Trade-Plan nur auf Wunsch), gehebelt und Terminkontrakte
// (nichts zum Halten), Anleihen, Geldmarkt, Gold, Themen-Fonds (Plan wie eine Aktie) – auf der Seite des Fonds, im Depot, auf der
// Watchlist, im Screener und bei Mia. Dazu eine Aktie, die nicht mehr gehandelt wird. Erfundene Positionen, gestellte Uhr.
// node test-fonds.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, text, tellMia, allOpen } = require('./helpers');
const fix = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const st = JSON.parse(fix('stocks.json')), it = s => st.items.find(x => x.sym === s);
  st.items.push({ ...it('KO'), sym: 'WEG', tv: 'NYSE:WEG', name: 'Weg Energy', last: 12.5, asOf: '2026-10-01' });   // seit Wochen kein Kurs mehr
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  ctx.setDefaultTimeout(8000);
  await offline(ctx, { 'stock-data/stocks.json': JSON.stringify(st) });
  await ctx.clock.setFixedTime(new Date('2026-11-10T10:00:00+01:00'));
  await allOpen(ctx);
  const PF = [['SPY', 600, 9], ['SOXL', 40, 10], ['USO', 90, 3], ['AGG', 100, 5], ['GLD', 380, 1], ['CIBR', 80, 5], ['WEG', 10, 4]].map(([sym, buy, qty], i) => ({ id: `p${i}`, sym, buy, qty }));
  await ctx.addInitScript(PF => { localStorage.setItem('dtd-welcome', '1'); localStorage.setItem('dtd-swipe-hint', 'true'); if (localStorage.getItem('seeded')) return; localStorage.setItem('seeded', '1'); localStorage.setItem('dtd-portfolio', JSON.stringify(PF)); localStorage.setItem('dtd-watch', JSON.stringify(['TQQQ', 'IUSQ.DE', 'AAPL', 'TIP'])); }, PF);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  const page = async sym => { await p.goto(`http://localhost:${port}/#aktie/${sym}`, { waitUntil: 'load' }); await p.reload({ waitUntil: 'load' }); await p.waitForSelector('.stock-name'); await p.waitForFunction(() => window.DTD.shared.get('stocks')); await p.waitForTimeout(900); return { plan: await text(p, '#skPlan').catch(() => ''), top: await text(p, '#skAnswer').catch(() => ''), all: await text(p, '#stockBody') }; };

  // 1) Seiten der Fonds
  let s = await page('SPY');
  check(/Nachkaufen\? Langfristig jederzeit/.test(s.top) && !/Gesamtnote/.test(s.all), `SPY: langfristig jederzeit, ohne Note (${s.top})`);
  check(/zwei von drei Fällen/.test(s.plan) && /US-Fonds: Broker in der EU dürfen ihn Privatkunden nicht verkaufen/.test(s.plan) && !!(await p.$('#skPlan [data-open="SXR8.DE"]')) && !(await p.$('#skPlan details[open]')) && !/Trade Republic oder Scalable/.test(s.plan), 'SPY: kein Einstieg nötig, Gegenstück aus Europa, Trade-Plan zugeklappt');
  await p.click('#skPlan [data-keep="skKurz"] > summary'); await p.waitForTimeout(200);
  check(/Wie der Plan gerechnet ist/.test(await text(p, '#skPlan')), 'SPY: der kurzfristige Plan kommt auf Wunsch');
  await p.click('#skPlan [data-open="SXR8.DE"]'); await p.waitForTimeout(700);
  check(/SXR8\.DE/.test(await text(p, '.stock-head')) && !/US-Fonds/.test(await text(p, '#skPlan')), 'Gegenstück geöffnet: kein Hinweis auf US-Fonds');
  s = await page('SQQQ');
  check(/Nichts zum Halten/.test(s.top) && /−5,5 %/.test(s.plan) && /FINRA 09-31/.test(s.plan) && !/Stop-Loss|Alarm|Tagestrade/.test(s.plan) && !/Kursspanne/.test(s.all) && /Schwankung/.test(s.all), `SQQQ: nichts zum Halten, mit Beispiel und Quelle (${s.top})`);
  s = await page('SOXL'); check(/Ihre Position Nichts zum Halten$/.test(s.top) && /Ihre Position: Dieser Fonds ist gehebelt/.test(s.plan), `SOXL im Depot: ein Urteil, nicht zwei (${s.top})`);
  s = await page('IB01.L'); check(/Zum Parken/.test(s.top) && /Parkplatz/.test(s.plan) && !/Sparplan rechnen/.test(s.plan), 'IB01.L: Geldmarkt zum Parken');
  s = await page('CIBR'); check(!/Langfristig jederzeit/.test(s.all) && /US-Fonds/.test(s.plan) && /Gesamtnote/.test(s.all) && !/So geben Sie den Kauf ein/.test(s.plan), 'CIBR: Themen-Fonds mit Plan und Note, keine Kauf-Anleitung für einen US-Fonds');
  s = await page('WEG'); check(/nicht mehr gehandelt/i.test(s.all) && /Letzter Kurs vom 1\. Oktober: 12,50 \$/.test(s.all) && /noch in Ihrem Depot/.test(s.all) && !s.plan && !s.top, `Handel eingestellt: letzter Kurs, kein Plan (${s.all.slice(0, 260)})`);

  // 2) Depot
  await p.evaluate(() => { location.hash = 'portfolio'; }); await p.waitForSelector('#portfolioBody .pf-card'); await p.waitForTimeout(500);
  const state = id => text(p, `.pf-card[data-id="${id}"] .pf-state`), body = async id => { await p.evaluate(id => { document.querySelector(`.pf-card[data-id="${id}"]`).open = true; }, id); return text(p, `.pf-card[data-id="${id}"] .pf-body`); };
  const got = []; for (let i = 0; i < PF.length; i++) got.push(`${PF[i].sym}: ${await state(`p${i}`)}`);
  check(/^SPY: Halten, SOXL: Nichts zum Halten, USO: Nichts zum Halten, AGG: Halten, GLD: Halten, CIBR: (Halten|Laufen lassen), WEG: Nicht mehr gehandelt$/.test(got.join(', ')), `Einschätzung je Art (${got.join(', ')})`);
  check(/FINRA/.test(await body('p1')) && /Terminkontrakte/.test(await body('p2')) && /ruhige Teil/.test(await body('p3')) && /Beimischung/.test(await body('p4')) && /Verkaufslinie/.test(await body('p5')), 'jede Art mit eigener Begründung');
  const weg = await body('p6'); check(/Letzter Kurs vom 01\.10\.2026: 12,50 \$/.test(weg) && /zählt die Aktie nicht mit/.test(weg), 'eingestellte Aktie: letzter Kurs, zählt nicht mit');
  await p.click('.pf-card[data-id="p6"] [data-act="lotsell"]'); await p.waitForSelector('.pf-card[data-id="p6"] form.pf-trade');
  check(/^12,5/.test(await p.inputValue('form.pf-trade [name="p"]')), 'Verkauf eintragen: der letzte Kurs steht schon da'); await p.click('form.pf-trade [data-act="tradecancel"]'); await p.waitForTimeout(200);
  const mix = await text(p, '#pfMix'); check(!/Klumpenrisiko|in einer Branche/.test(mix) && /Breiter ETF \d+ %/.test(mix) && /Rohstoffe und Gold/.test(mix) && /Hebel und Terminkontrakte/.test(mix), `Aufteilung: der breite ETF ist kein Klumpen (${mix.slice(0, 330)})`);
  const risk = await text(p, '#pfRisk'); check((risk.match(/Zum Halten – kein Ausstieg nötig/g) || []).length === 3 && (risk.match(/Nichts zum Halten/g) || []).length === 2, 'Verlust bis zum Ausstieg: Fonds zum Halten brauchen keinen');

  // 3) Watchlist, Screener
  await p.evaluate(() => { location.hash = 'watchlist'; }); await p.waitForSelector('#watchBody .w-row'); await p.waitForTimeout(400);
  const w = await text(p, '#watchBody'); check(/iShares MSCI ACWI.*Langfristig jederzeit/.test(w) && /TIPS Bond.*Für den ruhigen Teil/.test(w) && /UltraPro QQQ.*Nichts zum Halten/.test(w) && w.indexOf('Langfristig jederzeit') < w.indexOf('Nichts zum Halten'), 'Watchlist: jede Art mit eigenem Wort, Hebel zuletzt');
  await p.evaluate(() => { location.hash = 'suchen'; }); await p.waitForTimeout(900);
  const scr = await p.evaluate(() => { const S = window.DTD.shared; return S.get('stocks').items.filter(x => x.type === 'ETF' && S.noHold(x)).length; }); check(scr >= 15, `${scr} gehebelte Fonds und Terminkontrakte in den Testdaten`);

  // 4) Mia
  await p.evaluate(() => { location.hash = 'home'; }); await p.waitForTimeout(300);
  await p.evaluate(() => window.DTD.openMia('')); await p.waitForSelector('#miaText'); await p.waitForTimeout(300);
  let m = await tellMia(p, 'Wann soll ich VOO kaufen?'); check(/streut breit/.test(m) && /zwei von drei/.test(m) && /US-Fonds/.test(m) && !/Finger weg|Abwärtstrend/.test(m), `Mia zu VOO (${m.slice(-420)})`);
  m = await tellMia(p, 'Soll ich TQQQ kaufen?'); check(/nichts zum Halten/.test(m) && /nur für jeweils einen Tag/.test(m), `Mia zu TQQQ (${m.slice(-260)})`);
  m = await tellMia(p, 'Was ist heute zu tun?'); check(/nichts zum Halten/i.test(m) && !/Klumpen/.test(m), `Mia: was zu tun ist (${m.slice(-420)})`);

  await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.setViewportSize({ width: 320, height: 700 });
  for (const v of ['aktie/SPY', 'aktie/SQQQ', 'portfolio']) { await p.evaluate(v => { location.hash = v; }, v); await p.waitForTimeout(700); check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `320 px: ${v} ragt nicht hinaus`); }
  try { await p.screenshot({ path: path.join(out, 'fonds.png') }); } catch { /* nur zur Ansicht */ }
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

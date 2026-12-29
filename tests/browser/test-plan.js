// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Einstiegsplan (plan.js): Watchlist, Aktien-Check und Mia nennen für dieselbe Aktie denselben Zustand, Betrag und Stop; Risiko und
// Kapital in Mias Einstellungen ändern alle Beträge; Alarm aus dem Plan landet einmal bei den Kursalarmen; wer von einer Aktie schon
// genug hat, bekommt keinen Kauf empfohlen; Schritte für Trade Republic und Scalable mit Euro-Kursen; Alarm von Hand: Richtung
// ergibt sich aus dem Kurs, deutsche Zahlen („1.234,50“) und Wunschkurse in Euro werden verstanden, auch von Mia. Depot und Kapital sind erfunden.
// node test-plan.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, speech, tellMia, text, openRows } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');
const fx = fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', 'fx.json'), 'utf8');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  ctx.setDefaultTimeout(10000);
  await offline(ctx, { 'stock-data/stocks.json': stocks, 'fx-data/fx.json': fx });
  await speech(ctx);
  // je ein Beispiel für „Kaufzone“, „Limit“, „Alarm“ und „Finger weg“ aus den Testdaten holen
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('dtd-welcome', '1'); if (!localStorage.getItem('dtd-plan')) localStorage.setItem('dtd-plan', JSON.stringify({ capital: 20000, risk: 1, max: 10 })); });
  await p.goto(`http://localhost:${port}/#aktie`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.DTD.shared.get('stocks'));
  await p.evaluate(() => window.DTD.shared.load('fx'));
  const pick = await p.evaluate(() => {
    const r = {}; for (const x of window.DTD.shared.get('stocks').items) { const q = window.DTD.plan.get(x.sym), us = window.DTD.pfCurrency(x.sym) === 'USD'; if (us && x.type === 'Aktie' && !q.edge && !q.earnSoon && !r[q.state]) r[q.state] = x.sym; } return r;
  });
  check(['buy', 'wait', 'alert', 'avoid'].every(k => pick[k]), `Testdaten enthalten alle Fälle (${JSON.stringify(pick)})`);
  const syms = [pick.buy, pick.wait, pick.alert, pick.avoid];
  const plans = () => p.evaluate(l => l.map(s => { const q = window.DTD.plan.get(s), P = window.DTD.plan; return { sym: s, state: q.state, label: P.label(q)[0], amount: P.amount(q).replace(/\s/g, ' '), eur: q.size && q.size.eur, loss: q.size && q.size.loss, stop: q.stop, alarm: q.alarm }; }), syms);

  // 1) Watchlist: Stern setzen, Zeile zeigt Zustand und Betrag
  for (const s of syms) { await p.evaluate(x => window.DTD.openStock(x), s); await p.waitForSelector(`.sk-top [data-watch="${s}"], #aktie [data-watch="${s}"][data-watch-text]`); await p.waitForTimeout(250); await p.evaluate(x => document.querySelector(`#aktie [data-watch="${x}"][data-watch-text]`).click(), s); }
  await p.evaluate(() => { location.hash = 'merkliste'; }); await p.waitForTimeout(700);
  const P0 = await plans();
  const rows = await p.$$eval('#watchBody .w-row', l => l.map(r => ({ sym: r.dataset.sym, t: r.querySelector('summary').textContent.replace(/\s+/g, ' ') })));
  check(rows.length === 4 && P0.every(q => { const r = rows.find(x => x.sym === q.sym); return r && (!q.amount || r.t.includes(q.amount)); }), `Watchlist: vier Zeilen mit Betrag (${rows.map(r => r.t.trim().slice(0, 60)).join(' | ')})`);
  check(!P0[3].amount && /Finger weg/.test(rows.find(r => r.sym === pick.avoid).t), 'Abwärtstrend: „Finger weg“ ohne Betrag');
  check(P0[0].eur > 0 && P0[0].eur <= 2000 && P0[0].loss <= 200, `Betrag hält beide Grenzen ein: höchstens 10 % (2.000 €) und 1 % Verlust (200 €) – ${P0[0].eur} € / ${P0[0].loss} €`);
  await openRows(p, '#watchBody .w-row');
  const limitRow = await text(p, `#watchBody .w-row[data-sym="${pick.wait}"]`);
  check(/Limit-Kauf bei/.test(limitRow) && /Stop bei/.test(limitRow) && /verlieren Sie rund/.test(limitRow), `Zeile aufgeklappt: wann, wie viel, Stop (${limitRow.slice(0, 130)}…)`);

  // 2) Alarm aus dem Plan – einmal, mit Richtung
  await p.click(`#watchBody [data-plan-alarm="${pick.alert}"]`); await p.waitForTimeout(300);
  const al = await p.evaluate(() => JSON.parse(localStorage.getItem('dtd-alarms') || '[]'));
  const wantA = P0[2].alarm;
  check(al.length === 1 && al[0].sym === pick.alert && al[0].dir === wantA.dir && al[0].price === wantA.price, `Kursalarm angelegt (${JSON.stringify(al[0])})`);

  // 3) Aktien-Check: dieselben Zahlen, Schritte für Trade Republic und Scalable in Euro
  await p.evaluate(s => window.DTD.openStock(s), pick.buy); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelectorAll('#aktie details').forEach(d => { d.open = true; }));
  const sk = await text(p, '#aktie .sk-plan'), broker = await text(p, '#aktie [data-keep="skBroker"]');
  const eurTxt = await p.evaluate(v => fmt(v, 0), P0[0].eur);
  check(sk.includes(`${eurTxt} €`), `Aktien-Check nennt denselben Betrag wie die Watchlist (${eurTxt} €)`);
  const inEur = await p.evaluate(s => { const q = window.DTD.plan.get(s); return fmt(q.stop / window.DTD.pfRateOn('USD', null), 2); }, pick.buy);
  check(/Trade Republic oder Scalable Capital/.test(broker) && broker.includes(`${inEur} €`) && /eToro/.test(broker), `Kaufschritte mit Stop in Euro (${inEur} €)`);
  check(await p.isVisible('#aktie [data-mia-open^="stock:"]'), 'Knopf „Mia fragen“');

  // 4) Mia sagt dasselbe
  await p.click('#aktie [data-mia-open^="stock:"]'); await p.waitForTimeout(900);
  const mia = await p.evaluate(() => { const l = [...document.querySelectorAll('#mia .mia-msg.mia')].pop(); return l ? l.textContent.replace(/\s+/g, ' ') : ''; });
  check(mia.includes(`${eurTxt} €`) || mia.includes(`${eurTxt} Euro`), `Mia nennt denselben Betrag (${mia.slice(0, 140)}…)`);
  // Risiko halbieren: alle Beträge folgen
  await p.click('#mia [data-mia="settings"]'); await p.waitForTimeout(300);
  await p.selectOption('#miaRisk', '0.5'); await p.fill('#miaCapital', '10000'); await p.press('#miaCapital', 'Tab'); await p.waitForTimeout(200);
  const P1 = await plans();
  check(P1[0].loss <= 50 && P1[0].eur <= 1000 && P1[0].eur < P0[0].eur, `halbes Prozent von 10.000 €: höchstens 50 € Verlust (${P1[0].eur} € / ${P1[0].loss} €)`);
  await p.click('#mia [data-mia="back"]');
  const w = await tellMia(p, 'Meine Watchlist');
  const nm = await p.evaluate(s => nameOf(s), pick.buy);
  check(w.includes(nm) && w.includes(P1[0].amount.replace(/^ca\. /, '')), `„Meine Watchlist“ mit neuem Betrag (${P1[0].amount})`);
  await p.click('[data-mia="close"]'); await p.waitForTimeout(500);

  // 5) schon genug davon im Depot: kein Kauf
  await p.evaluate(s => { const x = window.DTD.shared.item(s); localStorage.setItem('dtd-portfolio', JSON.stringify([{ id: 'a', sym: s, buy: x.last, qty: 20 }, { id: 'b', sym: 'KO', buy: 60, qty: 50 }])); localStorage.setItem('dtd-plan', JSON.stringify({ risk: 1, max: 10, capital: null })); }, pick.buy);
  await p.goto(`http://localhost:${port}/?2#merkliste`, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  const full = await text(p, `#watchBody .w-row[data-sym="${pick.buy}"] summary`);
  await p.evaluate(s => window.DTD.openStock(s), pick.buy); await p.waitForTimeout(900);
  const skFull = await text(p, '#aktie .sk-plan');
  check(/genug davon/.test(full) && /Davon haben Sie genug/.test(skFull) && !/Betrag: rund/.test(await text(p, '#aktie')), `mehr als 10 % im Depot: kein Nachkauf (${full.slice(0, 70)})`);

  // 6) Kursalarm von Hand: Richtung aus dem Kurs, deutsche Schreibweise
  await p.evaluate(() => { location.hash = 'alarme'; }); await p.waitForTimeout(800);
  const last = await p.evaluate(s => window.DTD.shared.item(s).last, pick.wait);
  const de = v => v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  for (const f of [1.1, 0.9]) { await p.fill('#alSym', pick.wait); await p.fill('#alPrice', de(last * f)); await p.press('#alPrice', 'Enter'); await p.waitForTimeout(250); }
  const hand = await p.evaluate(s => JSON.parse(localStorage.getItem('dtd-alarms') || '[]').filter(a => a.sym === s).map(a => [a.dir, a.price]), pick.wait);
  const up = hand.find(h => h[0] === 'up'), dn = hand.find(h => h[0] === 'down');
  check(up && dn && Math.abs(up[1] - last * 1.1) < 0.006 && Math.abs(dn[1] - last * 0.9) < 0.006, `Alarm darüber und darunter ohne Auswahl der Richtung (${JSON.stringify(hand)})`);
  // Wunschkurs in Euro (wie in Trade Republic und Scalable): umgerechnet zum letzten EZB-Kurs, die Wahl bleibt auch nach dem Neuzeichnen
  const rate = await p.evaluate(() => window.DTD.pfRateOn('USD', null)), wishE = Math.round(last * 0.8 / rate * 100) / 100;
  await p.evaluate(() => { localStorage.setItem('dtd-alarms', '[]'); window.dispatchEvent(new Event('dtd:alarms')); });
  await p.fill('#alSym', pick.wait); await p.selectOption('#alCur', 'EUR'); await p.fill('#alPrice', de(wishE));
  const hint = await text(p, '#alNow');
  await p.press('#alPrice', 'Enter'); await p.waitForTimeout(350);
  const inE = await p.evaluate(() => JSON.parse(localStorage.getItem('dtd-alarms') || '[]').map(a => [a.dir, a.price]));
  const alRow = await text(p, '#alarme .al-row'), cur = await p.$eval('#alCur', s => s.value);
  check(inE.length === 1 && inE[0][0] === 'down' && Math.abs(inE[0][1] - wishE * rate) < 0.006 && hint.includes(`≈ ${de(wishE)} €`) && alRow.includes(`≈ ${de(wishE)} €`) && cur === 'EUR', `Alarm in Euro: ${de(wishE)} € → ${JSON.stringify(inE)} (${hint.slice(0, 120)} | ${alRow.slice(0, 80)})`);
  // Mia: „Euro“ wird umgerechnet, „Dollar“ nicht
  await p.evaluate(() => window.DTD.openMia()); await p.waitForTimeout(700);
  const m1 = await tellMia(p, `Alarm für ${pick.wait}, wenn der Kurs unter ${Math.round(wishE)} Euro fällt`), m2 = await tellMia(p, `Alarm für ${pick.wait}, wenn der Kurs unter ${Math.round(last * 0.7)} Dollar fällt`);
  const byMia = await p.evaluate(() => JSON.parse(localStorage.getItem('dtd-alarms') || '[]').map(a => a.price));
  check(byMia.some(v => Math.abs(v - Math.round(wishE) * rate) < 0.006) && byMia.some(v => v === Math.round(last * 0.7)) && /€ fällt – das sind heute/.test(m1) && /\$ fällt/.test(m2), `Mia rechnet Euro um, Dollar nicht (${pick.wait}: ${JSON.stringify(byMia)} | ${m1.slice(0, 110)} | ${m2.slice(0, 80)})`);
  await p.evaluate(() => document.querySelector('[data-mia="close"]').click()); await p.waitForTimeout(500);
  await p.evaluate(() => { location.hash = 'merkliste'; }); await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(out, 'plan-watch.png') });
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

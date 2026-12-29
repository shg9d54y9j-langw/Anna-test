// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Mitteilungen anderer Apps einlesen, am Handy: die gesammelte Datei prüfen, zuordnen und übernehmen, eine Order geht ins Depot, dieselbe
// Datei bringt nichts Doppeltes, der Kontoauszug danach auch nicht, alles lässt sich zurücknehmen; Text einfügen mit und ohne Zugriff
// auf die Zwischenablage; eine kopierte Mitteilung in der Eingabezeile; Mia erklärt den Weg; nichts verlässt den Browser. Alle Texte,
// Namen und Beträge sind erfunden, die Uhr ist gestellt.
// node test-mitteilungen.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, speech, tellMia, text } = require('./helpers');
const fix = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  ctx.setDefaultTimeout(10000);
  const fx = JSON.stringify({ base: 'EUR', dates: ['2026-12-10', '2026-12-11', '2026-12-14'], rates: { USD: [1.1, 1.1, 1.1] }, last: { date: '2026-12-14', USD: 1.1 } });
  const sent = await offline(ctx, { 'stock-data/stocks.json': fix('stocks.json'), 'fx.json': fx });
  await ctx.clock.setFixedTime(new Date('2026-12-14T18:00:00+01:00'));
  await speech(ctx);
  await ctx.addInitScript(() => { localStorage.setItem('dtd-welcome', '1'); localStorage.setItem('dtd-swipe-hint', 'true'); });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${port}/#budget`, { waitUntil: 'load' });
  await p.waitForSelector('#bdLine'); await p.waitForTimeout(600);
  const items = () => p.evaluate(() => (JSON.parse(localStorage.getItem('dtd-budget') || '{"items":[]}')).items.map(e => [e.d.slice(5), e.t, e.a, e.c, e.n]).sort((x, y) => (x[0] + x[2] < y[0] + y[2] ? -1 : 1)));
  const depot = () => p.evaluate(() => JSON.parse(localStorage.getItem('dtd-portfolio') || '[]').map(h => [h.sym, h.qty, h.buy, (h.lots || []).length]));
  const pick = async (name, body, type = 'text/plain') => { await p.setInputFiles('#bdFile', { name, mimeType: type, buffer: Buffer.from(body, 'utf8') }); await p.waitForTimeout(600); };
  const win = () => text(p, '#drawerBody');

  // 1) Das Fenster: zwei Knöpfe, drei Wege
  await p.click('#bdImport'); await p.waitForTimeout(500);
  const w0 = await win();
  check(/Datei wählen/.test(w0) && /Text einfügen/.test(w0) && /nichts wird hochgeladen/.test(w0) && !/zuletzt/.test(w0), 'Fenster „Einlesen“: Datei oder Text, nichts wird hochgeladen');
  await p.click('details[data-keep="biAuto"] > summary'); await p.waitForTimeout(200);
  const how = await win();
  check(/Kurzbefehle/.test(how) && /An Textdatei anhängen/.test(how) && /RojkoMoney\.txt/.test(how) && /iOS 27/.test(how) && /Apple Pay/.test(how) && await p.$$eval('#drawerBody a', l => l.every(a => /^https:\/\/support\.apple\.com\//.test(a.href) && /noopener/.test(a.rel))), 'Anleitung für das iPhone, mit Verweis auf Apple');

  // 2) Datei prüfen
  const file = ['13.12.2026, 08:12; Kartenzahlung; 23,40 € bei BILLA DANKT 1234. Verfügbar: 1.204,55 €', '13.12.2026, 08:12; BILLA; 23,40 €', '13.12.2026, 12:40; Kartenzahlung; 9,80 € bei Zum Goldenen Beispiel', '12.12.2026, 07:55; Sicherheitscode; Ihr Code lautet 482913',
    '12.12.2026, 18:20; Order ausgeführt; 3 Stück Siemens Energy zu 121,50 € gekauft', '11.12.2026, 19:30; PayPal; Sie haben 44,00 $ an Steam gesendet', '11.12.2026, 20:10; Abgelehnt; Ihre Zahlung über 80,00 € bei Amazon wurde abgelehnt', '10.12.2026, 11:11; Umbuchung; 200,00 € auf Ihr Sparkonto übertragen', '10.12.2026, 12:00; Zahlung; 5,00 € an <img src=x onerror="window.__xss=1">'].join('\n');
  await pick('RojkoMoney.txt', file);
  const w1 = await win();
  check(/^10\. Dez\.? bis 13\. Dez\.? 4 Buchungen 78 € Ausgaben, 0 € Einnahmen, dazu 1 Order fürs Depot\./.test(w1), `geprüft: vier Zahlungen, Dollar umgerechnet, eine Order (${w1.slice(0, 110)})`);
  check(/Bitte zuordnen/.test(w1) && /Zum Goldenen Beispiel/.test(w1) && /Siemens Energy/.test(w1) && await p.inputValue('[data-bi-sym]') === 'ENR.DE' && /Umbuchungen: 1, nicht mitgezählt/.test(w1) && /Ausgelassen: 3/.test(w1), 'Unbekanntes fragt nach, Order mit Kürzel, Umbuchung und Ausgelassenes extra');
  await p.click('details[data-keep="biLeft"] > summary'); await p.waitForTimeout(150);
  check(/Code oder Anfrage/.test(await win()) && /nicht ausgeführt/.test(await win()) && /doppelt gemeldet/.test(await win()), 'Ausgelassenes nennt den Grund');
  check(!(await p.evaluate(() => document.querySelector('#drawerBody img') || window.__xss)), 'HTML in einer Mitteilung bleibt Text');
  await p.evaluate(() => { const li = [...document.querySelectorAll('.bi-list li')].find(l => /img|Zahlung/.test(l.textContent) && !/Beispiel/.test(l.textContent)); li.querySelector('input[type="checkbox"]').click(); });
  await p.evaluate(() => { const s = [...document.querySelectorAll('.bi-list li')].find(l => /Goldenen/.test(l.textContent)).querySelector('select'); s.value = 'out'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  check(/Alle 4 übernehmen/.test(await win()), 'ein Eintrag abgewählt: der Knopf zählt mit');
  await p.click('[data-bi="apply"]'); await p.waitForTimeout(700);
  const got = await items();
  check(JSON.stringify(got) === JSON.stringify([['12-11', 'out', 40, 'fun', 'Steam'], ['12-13', 'out', 23.4, 'food', 'Billa'], ['12-13', 'out', 9.8, 'out', 'Zum Goldenen Beispiel']]), `eingetragen (${JSON.stringify(got)})`);
  check(JSON.stringify(await depot()) === '[["ENR.DE",3,121.5,1]]', `Order steht im Depot (${JSON.stringify(await depot())})`);
  check(!/Billa|Siemens|121|23\.4/.test(await p.evaluate(() => localStorage.getItem('dtd-notice'))), 'gemerkt sind nur Prüfwerte');

  // 3) dieselbe Datei wächst weiter: nur das Neue; der Kontoauszug danach bringt nichts Doppeltes
  await pick('RojkoMoney.txt', `${file}\n14.12.2026, 09:00; Kartenzahlung; 4,10 € bei Trafik Beispiel`);
  const w2 = await win();
  check(/1 Buchung 4 € Ausgaben/.test(w2) && !/Billa|Siemens|img src/.test(w2) && /6 Zahlungen schon geprüft/.test(w2), `gewachsene Datei: nur Neues, auch Abgewähltes kommt nicht wieder (${w2.slice(0, 120)})`);
  await p.click('[data-bi="close"]'); await p.waitForTimeout(400);
  await pick('umsaetze.csv', ['Buchungsdatum;Partnername;Betrag;Währung', '14.12.2026;BILLA DANKT 0001234;-23,40;EUR', '14.12.2026;STEAM GAMES;-40,55;EUR', '12.12.2026;HOFER DANKT 0567;-41,10;EUR'].join('\r\n'), 'text/csv');
  const w3 = await win();
  check(/1 Buchung 41 € Ausgaben/.test(w3) && /2 Buchungen stehen schon im Haushaltsbuch/.test(w3), `Kontoauszug danach: Billa und Steam sind schon da (${w3.slice(0, 120)})`);
  await p.click('[data-bi="close"]'); await p.waitForTimeout(400);

  // 4) alles zurück: Buchungen, Order und Merkzettel
  await p.click('#bdLast [data-bi="undo"]'); await p.waitForTimeout(300);
  check(!(await items()).length && !(await depot()).length, 'Rückgängig nimmt Buchungen und Order zurück');
  await pick('RojkoMoney.txt', file);
  check(/4 Buchungen/.test(await win()), 'danach lässt sich die Datei wieder einlesen');
  await p.click('[data-bi="close"]'); await p.waitForTimeout(400);

  // 5) Text einfügen: ohne Zugriff auf die Zwischenablage kommt ein Feld, mit Zugriff geht es direkt
  await p.click('#bdImport'); await p.waitForTimeout(400);
  await p.click('[data-bi="paste"]'); await p.waitForTimeout(500);
  await p.fill('#biText', 'Kartenzahlung\n14:23\nDu hast 12,90 € bei HOFER bezahlt.\nVerfügbar: 900,00 €'); await p.click('[data-bi="text"]'); await p.waitForTimeout(500);
  check(/1 Buchung 13 € Ausgaben/.test(await win()) && /Erkannt: 1 Händler/.test(await win()), 'Text aus einem Bildschirmfoto gelesen');
  await p.click('[data-bi="apply"]'); await p.waitForTimeout(600);
  check(JSON.stringify(await items()) === '[["12-14","out",12.9,"food","Hofer"]]', `eingetragen (${JSON.stringify(await items())})`);
  await p.evaluate(() => { navigator.clipboard.readText = async () => 'Lastschrift: 13,99 € von Netflix abgebucht'; });
  await p.click('#bdImport'); await p.waitForTimeout(400); await p.click('[data-bi="paste"]'); await p.waitForTimeout(500);
  check(/Netflix/.test(await win()) && /13,99 €/.test(await win()), 'aus der Zwischenablage geht es ohne Umweg');
  await p.click('[data-bi="close"]'); await p.waitForTimeout(400);

  // 6) eine kopierte Mitteilung in der Eingabezeile: der Kontostand ist keine Ausgabe
  await p.fill('#bdLine', 'Kartenzahlung: 18,90 € bei SPAR DANKT 4711. Verfügbar: 1.204,55 €'); await p.press('#bdLine', 'Enter'); await p.waitForTimeout(250);
  check(JSON.stringify((await items()).map(e => [e[2], e[4]])) === '[[12.9,"Hofer"],[18.9,"Spar"]]', `Eingabezeile versteht die Mitteilung (${JSON.stringify(await items())})`);

  // 7) Mia sagt ehrlich, was geht, und öffnet das Fenster
  await p.evaluate(() => window.DTD.openMia()); await p.waitForTimeout(700);
  const a = await tellMia(p, 'Kannst du Mitteilungen von anderen Apps lesen und eintragen?');
  check(/Selbst mitlesen darf ich nicht/.test(a), `Mia antwortet (${a.slice(0, 90)}…)`);
  await p.evaluate(() => { while (!document.querySelector('#mia .mia-stage [data-bi="open:auto"], #mia [data-bi="open:auto"]')) { const n = document.querySelector('#mia .mia-nav .next'); if (!n || n.disabled) break; n.click(); } });
  await p.evaluate(() => document.querySelector('#mia [data-bi="open:auto"]').click()); await p.waitForTimeout(500);
  check(await p.evaluate(() => document.querySelector('details[data-keep="biAuto"]').open && !document.getElementById('drawer').hidden), 'ihr Knopf öffnet die Anleitung');

  // 8) nichts geht hinaus
  const leak = sent.filter(r => r.method !== 'GET' || r.body || /billa|hofer|steam|siemens|netflix/i.test(r.url));
  check(!leak.length, `nichts verlässt den Browser (${sent.length} Anfragen nach draußen, verdächtig: ${leak.map(r => r.url).join(', ') || 'keine'})`);
  await p.screenshot({ path: path.join(out, 'mitteilungen-mobile.png') });
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

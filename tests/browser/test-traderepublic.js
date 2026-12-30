// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Trade Republic ohne Nachfrage, am Handy: einrichten mit Anleitung, vor dem Starttag wird nur erkannt, ab 1. Jänner trägt ein Tipp auf
// „Einlesen“ alle neuen Zahlungen ein; offene Kategorie, Unsicheres, leere Mitteilungen und Orders stehen danach im Fenster, Orders kommen
// nie von selbst ins Depot; dieselbe Datei bringt nichts Doppeltes, alles lässt sich zurücknehmen; andere Dateien fragen weiter nach; Mia
// führt hin; ein Kurzbefehl mit Symbol öffnet die App und gibt den Text mit (Schlüssel nötig); abschalten; keine Anmeldung, nichts verlässt
// den Browser. Der Wortlaut der Mitteilungen ist erfunden, die Uhr ist gestellt.
// node test-traderepublic.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, speech, tellMia, text } = require('./helpers');
const fix = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  ctx.setDefaultTimeout(8000);
  const sent = await offline(ctx, { 'stock-data/stocks.json': fix('stocks.json'), 'fx.json': JSON.stringify({ base: 'EUR', dates: ['2026-12-29', '2026-12-30'], rates: { USD: [1.1, 1.1] }, last: { date: '2026-12-30', USD: 1.1 } }) });
  await ctx.clock.setFixedTime(new Date('2026-12-30T18:00:00+01:00'));
  await speech(ctx);
  await ctx.addInitScript(() => { localStorage.setItem('dtd-welcome', '1'); localStorage.setItem('dtd-swipe-hint', 'true'); });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  const go = async h => { await p.goto(`http://localhost:${port}/?${Math.random().toString(36).slice(2, 7)}#${h}`, { waitUntil: 'load' }); await p.waitForTimeout(900); };
  await go('budget'); await p.waitForSelector('#bdLine');
  const items = () => p.evaluate(() => (JSON.parse(localStorage.getItem('dtd-budget') || '{"items":[]}')).items.map(e => [e.d.slice(5), e.t, e.a, e.c, e.n, e.r || 0]).sort((x, y) => (`${x[0]}${x[4]}` < `${y[0]}${y[4]}` ? -1 : 1)));
  const depot = () => p.evaluate(() => JSON.parse(localStorage.getItem('dtd-portfolio') || '[]').map(h => [h.sym, h.qty]));
  const pick = async (name, l) => { await p.setInputFiles('#bdFile', { name, mimeType: 'text/plain', buffer: Buffer.from(l.join('\n'), 'utf8') }); await p.waitForTimeout(600); };
  const win = () => text(p, '#drawerBody'), line = () => text(p, '#budget .ba-line');

  // 1) Einrichten: Anleitung mit Datei, Vorschauen und Starttag 1. Jänner; keine Anmeldung
  check(/Trade Republic Zahlungen von selbst eintragen lassen Einrichten/.test(await line()), `Zeile in der Karte „Eintragen“ (${await line()})`);
  await p.click('#budget .ba-line [data-ba="setup"].btn'); await p.waitForTimeout(500);
  const s0 = await win();
  check(await p.inputValue('#baFrom') === '2027-01-01' && /Kurzbefehle/.test(s0) && /TradeRepublic\.txt/.test(s0) && /Vorschauen zeigen auf „Immer“/.test(s0) && /Trade Republic, sonst keine/.test(s0), 'Anleitung: Start am 1. Jänner, nur Trade Republic, Dateiname, Vorschauen');
  await p.click('details[data-keep="baSee"] > summary'); await p.waitForTimeout(150);
  check(/Keine Anmeldung bei Trade Republic, kein Zugriff auf Konto oder Depot, keine Order/.test(await win()) && /Ganz ohne Tipp geht es nicht/.test(await win()) && !(await p.$('#drawerBody input[type="password"]')), 'sagt ehrlich, was die App sieht und was nicht geht');
  check(await p.$$eval('#drawerBody a', l => l.length > 0 && l.every(a => /^https:\/\/support\.apple\.com\//.test(a.href) && /noopener/.test(a.rel))), 'Verweise führen nur zu Apple');
  await p.click('#drawerBody [data-ba="on"]'); await p.waitForTimeout(500);
  check(/startet am 1\. Jänner Ansehen/.test(await line()), `eingerichtet, wartet auf den Starttag (${await line()})`);

  // 2) vor dem Starttag: erkannt, nichts eingetragen
  const dec = ['30.12.2026, 08:12; Billa; 23,40 € ausgegeben', '30.12.2026, 12:40; Zum Goldenen Beispiel; 9,80 € ausgegeben'];
  await pick('TradeRepublic.txt', dec);
  check(/Das Einlesen klappt 2 Zahlungen erkannt Eingetragen wird ab 1\. Jänner/.test(await win()) && !(await items()).length, `Test vor dem Start: erkannt, nichts eingetragen (${(await win()).slice(0, 90)})`);
  await p.click('#drawerBody [data-ba="close"]'); await p.waitForTimeout(400);

  // 3) im Jänner: Startseite erinnert, ein Tipp trägt alles ein
  await ctx.clock.setFixedTime(new Date('2027-01-05T18:00:00+01:00')); await go('home');
  check(/Trade Republic.*Einlesen/.test(await text(p, '#homeGeld').catch(() => '')), 'Startseite: Knopf „Einlesen“, solange heute noch nichts gelesen ist');
  const jan = [...dec, '02.01.2027, 08:12; Billa; 23,40 € ausgegeben', '02.01.2027, 19:12; Zum Goldenen Beispiel; 31,00 € ausgegeben', '03.01.2027, 10:00; Zalando; Rückerstattung 15,00 €', '03.01.2027, 11:00; Steam; 22,00 $ ausgegeben', '04.01.2027, 09:00; Sparplan ausgeführt; Dein Sparplan über 100,00 € in Welt ETF wurde ausgeführt',
    '04.01.2027, 10:00; Einzahlung; 500,00 € sind auf deinem Konto eingegangen', '04.01.2027, 11:00; Order ausgeführt; Kauf 3 Stück Siemens Energy zu 121,50 €', '04.01.2027, 12:00; Trade Republic; Deine neue Karte kostet einmalig 5 €', '05.01.2027, 07:00; ; ; ', '05.01.2027, 08:00; <img src=x onerror="window.__xss=1">; 4,00 € ausgegeben'];
  await pick('TradeRepublic.txt', jan);
  const w1 = await win(), want = [['01-02', 'out', 23.4, 'food', 'Billa', 0], ['01-02', 'out', 31, 'other', 'Zum Goldenen Beispiel', 0], ['01-03', 'out', 20, 'fun', 'Steam', 0], ['01-03', 'out', 15, 'shop', 'Zalando', 1], ['01-04', 'out', 100, 'save', 'Sparplan Welt ETF', 0]];
  const got = await items();
  check(JSON.stringify(got.filter(e => e[0] !== '01-05')) === JSON.stringify(want), `ohne Nachfrage eingetragen, Dollar umgerechnet, nichts vor dem 1. Jänner (${JSON.stringify(got)})`);
  check(/Eingetragen 6 Zahlungen/.test(w1) && /15,00 € zurückbekommen, 100,00 € gespart/.test(w1) && /1 Mitteilung kam ohne Text an/.test(w1) && /Nicht sicher eine Zahlung/.test(w1) && /Kauf: 3 Stück Siemens Energy/.test(w1), `Fenster zeigt, was eingetragen wurde und was offen ist (${w1.slice(0, 130)}…)`);
  check(!(await depot()).length, 'die Order steht nicht von selbst im Depot');
  check(!(await p.evaluate(() => window.__xss || document.querySelector('#drawerBody img, #budget img'))), 'HTML in einer Mitteilung bleibt Text');
  // Kategorie wählen: der Eintrag ändert sich sofort; Unsicheres einzeln eintragen
  await p.evaluate(() => { const s = [...document.querySelectorAll('#drawerBody .bi-list li')].find(l => /Goldenen/.test(l.textContent)).querySelector('select'); s.value = 'out'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300);
  check((await items()).some(e => e[4] === 'Zum Goldenen Beispiel' && e[3] === 'out'), 'Kategorie im Fenster gewählt, der Eintrag stimmt sofort');
  const n0 = (await items()).length; await p.click('#drawerBody [data-ba^="yes:"]'); await p.waitForTimeout(300);
  check((await items()).length === n0 + 1 && /Eingetragen 7 Zahlungen/.test(await win()), 'Unsicheres mit einem Tipp eingetragen');
  await p.screenshot({ path: path.join(out, 'traderepublic-fenster.png') });
  // Orders: erst prüfen, dann ins Depot
  await p.click('#drawerBody [data-ba="orders"]'); await p.waitForTimeout(500);
  check(await p.inputValue('[data-bi-sym]') === 'ENR.DE' && !(await depot()).length, 'Order wird zuerst zum Prüfen gezeigt');
  await p.click('#drawerBody [data-bi="apply"]'); await p.waitForTimeout(600);
  check(JSON.stringify(await depot()) === '[["ENR.DE",3]]', `nach dem Prüfen im Depot (${JSON.stringify(await depot())})`);

  // 4) nichts Doppeltes, auch nach Neuladen; Rückgängig
  await go('budget');
  check(/heute eingelesen/.test(await line()), `Stand bleibt nach dem Neuladen (${await line()})`);
  const n1 = (await items()).length; await pick('TradeRepublic.txt', jan);
  check((await items()).length === n1 && (await depot())[0][1] === 3 && /Nichts Neues seit dem letzten Einlesen/.test(await win()), 'dieselbe Datei noch einmal: nichts Doppeltes, keine zweite Order');
  await p.evaluate(() => { const c = document.querySelector('#drawer:not([hidden]) [data-ba="close"]'); if (c) c.click(); }); await p.waitForTimeout(400);
  await pick('TradeRepublic.txt', [...jan, '05.01.2027, 17:00; Hofer; 12,00 € ausgegeben']);
  check((await items()).length === n1 + 1 && /1 Zahlung/.test(await win()), 'gewachsene Datei: nur die neue Zahlung');
  await p.click('#drawerBody [data-ba="undo"]'); await p.waitForTimeout(500);
  check((await items()).length === n1 && !(await items()).some(e => e[4] === 'Hofer'), 'Rückgängig nimmt genau diesen Lauf zurück');

  // 5) andere Dateien fragen weiter nach
  await pick('RojkoMoney.txt', ['05.01.2027, 17:30; Kartenzahlung; 6,00 € bei Spar']);
  check((await items()).length === n1 && /Mitteilungen prüfen/.test(await text(p, '#drawerTitle')) , 'eine andere Datei wird nicht von selbst eingetragen');
  await p.click('#drawerBody [data-bi="close"]'); await p.waitForTimeout(400);

  // 6) Fenster „Einlesen“ und Mia führen hin, Abschalten
  await p.click('#bdImport'); await p.waitForTimeout(400); check(/Trade Republic heute eingelesen/.test(await win()), 'Fenster „Einlesen statt tippen“ zeigt Trade Republic zuerst'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.evaluate(() => window.DTD.openMia()); await p.waitForTimeout(700);
  const a = await tellMia(p, 'Kannst du die Mitteilungen von Trade Republic automatisch eintragen?');
  check(/Selbst mitlesen darf ich nicht/.test(a), `Mia antwortet (${a.slice(0, 80)}…)`);
  check(/Trade Republic ist eingerichtet/.test(await p.evaluate(() => document.querySelector('#mia').textContent)) && await p.evaluate(() => !!document.querySelector('#mia [data-ba="file"]')), 'Mia kennt den Stand und hat den Knopf „Jetzt einlesen“');
  await p.evaluate(() => document.querySelector('[data-mia="close"]').click()); await p.waitForTimeout(500);

  // 7) Symbol am Home-Bildschirm: Der Kurzbefehl öffnet die App und gibt den Text gleich mit
  await p.click('#budget .ba-name'); await p.waitForTimeout(500); await p.click('details[data-keep="baIcon"] > summary'); await p.waitForTimeout(150);
  const adr = await p.getAttribute('details[data-keep="baIcon"] [data-bn-copy]', 'data-bn-copy'), s7 = await win();
  check(/^http:\/\/localhost:\d+\/#einlesen=[a-z2-9]{20};$/.test(adr) && /Datei abrufen.*URL codieren.*URLs öffnen.*Zum Home-Bildschirm/.test(s7), `Anleitung mit eigener Adresse (${adr.replace(/=.{16}/, '=…')})`);
  await p.locator('details[data-keep="baIcon"]').screenshot({ path: path.join(out, 'traderepublic-symbol.png') });
  const enc = l => encodeURIComponent(l.join('\n')), told = () => p.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join(' ').replace(/\s+/g, ' ')), hash = () => p.evaluate(() => location.hash);
  const fresh = async u => { await p.goto(u.replace('/#', `/?${Math.random().toString(36).slice(2, 7)}#`), { waitUntil: 'load' }); await p.waitForTimeout(1000); };   // immer ganz neu geladen
  const wait = '05.01.2027, 17:40; Hofer; 13,00 € ausgegeben', late = '05.01.2027, 17:45; Bäckerei Öfferl; 4,80 € ausgegeben';
  await fresh(adr + enc([...jan, wait]));
  const w0 = await win(); await p.click('#drawerBody [data-ba="undo"]'); await p.waitForTimeout(500);
  check(/Eingetragen 1 Zahlung/.test(w0) && (await items()).length === n1, `vom Symbol geöffnet: eingetragen und wieder zurückgenommen (${w0.slice(0, 60)}…)`);
  await fresh(adr + enc([...jan, wait, late]));
  const i7 = await items(), w7 = await win();
  check(i7.length === n1 + 1 && i7.some(e => e[4] === 'Bäckerei Öfferl' && e[2] === 4.8) && /Eingetragen 1 Zahlung/.test(w7) && await hash() === '#budget', `App geöffnet, die neue Zahlung steht im Haushaltsbuch, Adresse wieder leer (${w7.slice(0, 60)}…)`);
  check(!i7.some(e => e[4] === 'Hofer'), 'was zurückgenommen wurde, kommt nicht von selbst wieder');
  await fresh(adr + enc([...jan, wait, late]));
  check((await items()).length === n1 + 1 && /Nichts Neues/.test(`${await told()} ${await win()}`), 'noch einmal geöffnet: nichts doppelt');
  await p.evaluate(() => { const c = document.querySelector('#drawer:not([hidden]) [data-ba="close"]'); if (c) c.click(); }); await p.waitForTimeout(300);
  await p.evaluate(h => { location.hash = h; }, `#${adr.split('#')[1]}${encodeURIComponent(enc(['05.01.2027, 17:50; Spar; 7,10 € ausgegeben']))}`); await p.waitForTimeout(700);
  check((await items()).some(e => e[4] === 'Spar' && e[2] === 7.1) && await hash() === '#budget', 'Seite war schon offen, Text doppelt codiert: ebenso eingetragen');
  const n7 = (await items()).length, bad = [['fremder Schlüssel', adr.replace(/=.*;/, '=aaaaaaaaaaaaaaaaaaaa;') + enc(['05.01.2027, 17:55; Fremd; 99,00 € ausgegeben']), /Nichts eingetragen\. Dieser Kurzbefehl passt nicht/], ['ohne Schlüssel', adr.replace(/=.*;/, '=') + enc(['05.01.2027, 17:55; Fremd; 99,00 € ausgegeben']), /Nichts eingetragen\. Dieser Kurzbefehl passt nicht/], ['nur der Dateiname', `${adr}TradeRepublic.txt`, /Angekommen ist nur der Name der Datei/], ['leere Datei', adr, /Noch keine Mitteilung in der Datei/]];
  for (const [n, u, r] of bad) { await fresh(u); const t = `${await told()} ${await win()}`; check((await items()).length === n7 && r.test(t) && await hash() === '#budget', `${n}: nichts eingetragen, mit Erklärung`); }
  await fresh(adr + enc(Array.from({ length: 900 }, (_, k) => `0${1 + k % 5}.01.2027, ${10 + k % 9}:${10 + k % 50}; Kurs-Info; Die Aktie Beispiel ${k} ist heute gestiegen`)));
  check((await items()).length === n7 && /Die Datei ist schon sehr lang/.test(await win()), 'sehr lange Datei: Hinweis auf einen neuen Dateinamen');
  const app = await ctx.newPage(); await app.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); await app.goto(`http://localhost:${port}/#budget`, { waitUntil: 'load' }); await app.waitForSelector('#budget .ba-name'); await app.waitForTimeout(500);
  await app.click('#budget .ba-name'); await app.waitForTimeout(400); await app.click('details[data-keep="baIcon"] > summary');
  check(/nur, wenn Sie RojkoMoney in Safari benutzen/.test(await text(app, 'details[data-keep="baIcon"]')) && !(await app.$('[data-bn-copy*="einlesen"]')), 'App vom Home-Bildschirm: sagt, dass das Symbol dort nicht hilft');
  await app.close();

  // 8) Abschalten: Einträge bleiben, die Adresse des Kurzbefehls gilt nicht mehr
  await go('budget'); await p.click('#budget .ba-name'); await p.waitForTimeout(500); await p.click('#drawerBody [data-ba="off"]'); await p.waitForTimeout(500);
  check(/Einrichten/.test(await line()) && (await items()).length === n7, 'abgeschaltet: was eingetragen ist, bleibt');
  await fresh(adr + enc(['05.01.2027, 17:58; Billa; 3,00 € ausgegeben'])); check((await items()).length === n7, 'nach dem Abschalten trägt auch der Kurzbefehl nichts mehr ein');

  const leak = sent.filter(r => r.method !== 'GET' || r.body || /billa|zalando|hofer|steam|siemens|traderepublic|einlesen/i.test(r.url));
  check(!leak.length, `keine Anmeldung, nichts verlässt den Browser (${sent.length} Anfragen nach draußen, verdächtig: ${leak.map(r => r.url).join(', ') || 'keine'})`);
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

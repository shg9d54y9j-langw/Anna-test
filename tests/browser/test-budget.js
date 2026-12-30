// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Haushaltsbuch am Handy: eine Zeile zum Eintragen mit erkannter Kategorie, „noch frei“, Limit am Regler, Hinweis bei zu viel,
// gelernte Zuordnung, Löschen und Zurückholen, Sparziel, Fixkosten am Fälligkeitstag, Kontoauszug prüfen, übernehmen, nicht doppelt
// und zurücknehmen; Mia bucht und erinnert auf Zuruf; Eingaben bleiben Text; nichts davon verlässt den Browser; alles steht in der
// Sicherungsdatei. Beträge, Namen und der Kontoauszug sind erfunden, die Uhr ist gestellt.
// node test-budget.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, speech, tellMia, text } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  ctx.setDefaultTimeout(10000);
  const sent = await offline(ctx, { 'stock-data/stocks.json': stocks });
  await ctx.clock.setFixedTime(new Date('2026-12-14T10:00:00+01:00'));
  await speech(ctx);
  await ctx.addInitScript(() => { localStorage.setItem('dtd-welcome', '1'); localStorage.setItem('dtd-swipe-hint', 'true'); });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${port}/#budget`, { waitUntil: 'load' });
  await p.waitForSelector('#bdLine');
  await p.waitForTimeout(600);
  const data = () => p.evaluate(() => JSON.parse(localStorage.getItem('dtd-budget') || '{"items":[]}'));
  const enter = async t => { await p.fill('#bdLine', t); await p.press('#bdLine', 'Enter'); await p.waitForTimeout(150); };
  const top = () => text(p, '#bdTopHost .pf-total');
  const openFold = k => p.evaluate(key => window.DTD.folds.open(document.querySelector(`[data-fold="${key}"]`).lastElementChild), k);

  // 1) leer, dann Gehalt, Miete, Einkauf
  check(/Noch keine Einträge/.test(await top()) && await p.isVisible('[data-bd-fill^="Gehalt"]'), 'leer: ein Satz und ein Knopf „Gehalt eintragen“');
  await enter('Gehalt 2300 am 1. jeden Monat');
  await enter('Miete 750 am 1. jeden Monat');
  await p.fill('#bdLine', '45 Billa');
  const pick = await p.evaluate(() => ({ a: document.querySelector('.bd-pick-a').textContent.replace(/\s/g, ' '), c: document.querySelector('[data-pick="c"]').value }));
  check(pick.a === '45,00 €' && pick.c === 'food', `„45 Billa“: Betrag und Kategorie erkannt (${pick.a}, ${pick.c})`);
  await p.press('#bdLine', 'Enter'); await p.waitForTimeout(200);
  check(/Noch frei bis Monatsende 1\.505 €/.test(await top()) && /am Tag für 18 Tage/.test(await top()), `noch frei: 2.300 − 750 − 45 (${await top()})`);

  // 2) unbekannter Name: Kategorie fragen und merken
  await p.fill('#bdLine', '20 Huberbräu');
  check(await p.$('[data-pick="c"]') === null && await p.isVisible('[data-bd-pick="out"]'), 'unbekannter Name: die App fragt nach der Kategorie');
  await p.click('[data-bd-pick="out"]'); await p.waitForTimeout(150);
  check((await data()).items.some(e => e.a === 20 && e.c === 'out'), 'ein Tipp auf die Kategorie trägt ein');
  await p.fill('#bdLine', '30 Huberbräu');
  check(await p.$eval('[data-pick="c"]', e => e.value) === 'out', 'beim nächsten Mal weiß sie es');
  await p.fill('#bdLine', '');

  // 3) Eingaben bleiben Text
  await enter('5 <img src=x onerror="window.__xss=1">Kiosk');
  const xss = await p.evaluate(() => ({ img: !!document.querySelector('#budget img'), flag: !!window.__xss }));
  check(!xss.img && !xss.flag, 'Name mit HTML bleibt Text');
  // Löschen und zurückholen
  const before = (await data()).items.length;
  await p.click('#bdListe .bd-e > summary'); await p.waitForTimeout(200);
  await p.click('#bdListe [data-bl^="del:"]'); await p.waitForTimeout(200);
  const gone = (await data()).items.length; await p.click('#bdListe [data-bl="undo"]'); await p.waitForTimeout(200);
  check(gone === before - 1 && (await data()).items.length === before, 'Eintrag gelöscht und mit „Rückgängig“ wieder da');

  // 4) Limit am Regler, Hinweis bei zu viel
  await p.evaluate(() => { document.getElementById('bdc-food').open = true; });
  await p.$eval('[data-bd-lim="food"]', e => { e.value = '40'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  check(/40 €/.test(await text(p, '[data-bd-lo="food"]')), 'Regler zeigt den Betrag schon beim Schieben');
  await p.$eval('[data-bd-lim="food"]', e => e.dispatchEvent(new Event('change', { bubbles: true }))); await p.waitForTimeout(200);
  check((await data()).limits.food === 40 && /10 € über dem Limit|5 € über dem Limit/.test(await text(p, '#bdc-food summary')) && /über dem Limit/.test(await text(p, '#bdFlags')), `Limit 40 €: ${await text(p, '#bdc-food summary')}`);

  // 5) Sparziel: monatliche Rate, wird bei „noch frei“ abgezogen, Einzahlung zählt
  const free0 = await p.evaluate(() => window.DTD.budget.analyze().free.v);
  await openFold('bdZiele');
  await p.fill('#bdGoalN', 'Urlaub'); await p.fill('#bdGoalA', '1.200'); await p.fill('#bdGoalBy', '2027-05'); await p.press('#bdGoalBy', 'Enter'); await p.waitForTimeout(200);
  const goal = await p.evaluate(() => ({ g: window.DTD.budget.goals()[0], free: window.DTD.budget.analyze().free.v }));
  check(goal.g.goal === 1200 && goal.g.months === 6 && Math.abs(goal.g.need - 200) < 1e-6 && Math.abs(free0 - goal.free - 200) < 1e-6, `Sparziel: 200 € im Monat, gleich eingeplant (${goal.g.need}, frei ${free0} → ${goal.free})`);
  await p.evaluate(() => { document.querySelector('#bdZiele .bd-goal').open = true; });
  await p.fill('#bdZiele .bd-pay input', '250'); await p.press('#bdZiele .bd-pay input', 'Enter'); await p.waitForTimeout(200);
  check(/250 €/.test(await text(p, '#bdZiele .bd-goal')) && (await p.evaluate(() => window.DTD.budget.goals()[0].got)) === 250, 'Einzahlung zählt zum Ziel');

  // 6) Kontoauszug: prüfen, zuordnen, übernehmen, nicht doppelt, zurücknehmen
  const csv = Buffer.from(['Buchungsdatum;Partnername;Betrag;Währung;Buchungs-Info', '12.12.2026;BILLA DANKT 0001234;-45,00;EUR;BILLA DANKT', '11.12.2026;HOFER DANKT 0567;-41,10;EUR;HOFER', '10.12.2026;Paul Beispiel;-35,00;EUR;Danke',
    '09.12.2026;OMV 2231 WIEN;-61,20;EUR;OMV', '08.12.2026;Umbuchung;-500,00;EUR;Umbuchung Sparkonto'].join('\r\n'), 'utf8');
  const file = { name: 'umsaetze.csv', mimeType: 'text/csv', buffer: csv }, n0 = (await data()).items.length;
  await p.click('#bdImport'); await p.waitForTimeout(400);
  await p.setInputFiles('#bdFile', file); await p.waitForTimeout(500);
  const win = await text(p, '#drawerBody');
  check(/3 Buchungen/.test(win) && /1 Buchung steht schon im Haushaltsbuch/.test(win) && /Bitte zuordnen/.test(win) && /Paul Beispiel/.test(win) && /Umbuchungen: 1, nicht mitgezählt/.test(win), `Kontoauszug geprüft: Doppeltes, Unbekanntes und Umbuchung erkannt (${win.slice(0, 150)}…)`);
  await p.selectOption('#drawerBody [data-bi-cat]', 'out'); await p.click('[data-bi="apply"]'); await p.waitForTimeout(500);
  const n1 = (await data()).items.length;
  await p.setInputFiles('#bdFile', file); await p.waitForTimeout(500);
  const again = await text(p, '#drawerBody');
  check(n1 === n0 + 3 && !/Paul|Hofer|OMV/.test(again) && /Nichts Neues/.test(again) && /nur Umbuchungen/.test(again), `übernommen (${n1 - n0}), dieselbe Datei bringt nichts Doppeltes (${again.slice(0, 90)}…)`);
  await p.click('#drawerBody [data-bi="close"]'); await p.waitForTimeout(400);
  await p.click('#bdLast [data-bi="undo"]'); await p.waitForTimeout(200);
  check((await data()).items.length === n0, 'letzter Import zurückgenommen');

  // 7) Mia bucht, setzt Limits und erinnert
  await p.evaluate(() => window.DTD.openMia()); await p.waitForTimeout(700);
  const a1 = await tellMia(p, 'Ich habe 60 Euro getankt');
  check(/60/.test(a1) && (await data()).items.some(e => e.a === 60 && e.c === 'mobil' && e.d === '2026-12-14'), `Mia trägt die Ausgabe ein (${a1.slice(0, 80)}…)`);
  await tellMia(p, 'Limit für Restaurants 90 Euro');
  check((await data()).limits.out === 90 && !(await data()).items.some(e => e.a === 90), 'Mia setzt ein Limit und bucht es nicht als Ausgabe');
  const a2 = await tellMia(p, 'Was ist noch frei?');
  check(/frei/i.test(a2) && /€/.test(a2), `„Was ist noch frei?“ (${a2.slice(0, 90)}…)`);
  await tellMia(p, 'Erinnere mich morgen an die Steuererklärung');
  const rem = await p.evaluate(() => window.DTD.reminders.list().map(r => [r.t, r.d]));
  check(JSON.stringify(rem) === '[["Steuererklärung","2026-12-15"]]', `Mia merkt sich eine Erinnerung (${JSON.stringify(rem)})`);
  await p.evaluate(() => document.querySelector('[data-mia="close"]').click()); await p.waitForTimeout(500);

  // Startseite: das überschrittene Limit steht unter „Heute wichtig“ und führt ins Haushaltsbuch
  await p.evaluate(() => { location.hash = 'home'; }); await p.waitForTimeout(700);
  const over = await p.$$eval('#briefing .brief-row a[href="#budget"]', l => l.map(a => a.textContent.replace(/\s+/g, ' ')));
  check(over.length === 1 && /^Lebensmittel.*: 45 € von 40 € – Limit in diesem Monat überschritten\.$/.test(over[0]), `Startseite meldet das überschrittene Limit (${over.join(' | ')})`);

  // 8) Sicherungsdatei enthält Haushaltsbuch und Erinnerungen
  await p.evaluate(() => { location.hash = 'pfBackup'; }); await p.waitForTimeout(900);
  const saved = await text(p, '#pfBackup');
  check(/\d+ Buchungen im Haushaltsbuch/.test(saved) && /1 Erinnerung\b/.test(saved), `Sicherung zählt Haushaltsbuch und Erinnerungen mit (${(saved.match(/Gespeichert sind[^.]*\./) || [''])[0]})`);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => document.querySelector('#pfBackup [data-act="backup"]').click())]);
  await dl.saveAs(path.join(out, 'budget-backup.json'));
  const bk = JSON.parse(fs.readFileSync(path.join(out, 'budget-backup.json'), 'utf8')), keys = JSON.stringify(bk);
  check(/dtd-budget/.test(keys) && /dtd-reminders/.test(keys) && /Huberbr/.test(keys), 'Sicherungsdatei: Haushaltsbuch und Erinnerungen dabei');

  // 9) nächster Tag und nächster Monat: Erinnerung auf der Startseite, Fixkosten gebucht
  await ctx.clock.setFixedTime(new Date('2027-01-02T09:00:00+01:00'));
  await p.goto(`http://localhost:${port}/?2#home`, { waitUntil: 'load' }); await p.waitForTimeout(2600);
  const home = await text(p, '#briefing');
  check(/Steuererklärung/.test(home), `Startseite erinnert (${home.slice(0, 120)}…)`);
  await p.click('#briefing [data-rem^="done:"]'); await p.waitForTimeout(400);
  check(!/Steuererklärung/.test(await text(p, '#briefing')) && !(await p.evaluate(() => window.DTD.reminders.list().length)), 'abgehakt: Erinnerung weg');
  const jan = (await data()).items.filter(e => e.d === '2027-01-01').map(e => e.n).sort().join();
  check(jan === 'Gehalt,Miete', `Fixkosten im neuen Monat von selbst gebucht (${jan})`);

  // 10) nichts davon geht hinaus
  const leak = sent.filter(r => r.method !== 'GET' || r.body || /huber|billa|urlaub|miete|2300|budget/i.test(r.url));
  check(!leak.length, `nichts aus dem Haushaltsbuch verlässt den Browser (${sent.length} Anfragen nach draußen, verdächtig: ${leak.map(r => r.url).join(', ') || 'keine'})`);
  await p.evaluate(() => { location.hash = 'budget'; }); await p.waitForTimeout(700);
  await p.screenshot({ path: path.join(out, 'budget-mobile.png') });
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

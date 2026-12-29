// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Karte „Einträge“ im Haushalt, am Handy: Liste mit Tagessummen, ändern ohne dass das Feld den Fokus verliert, aufteilen, Geld zurück,
// Zahlungen ohne Kategorie, Kalender mit Tagen ohne Ausgaben und Eintragen für einen Tag, Suche über alle Monate mit Summe und neuer
// Kategorie für alle Treffer, Excel-Datei, Hinweise auf doppelte Abbuchung und teureres Abo, Mia nennt die Summe und öffnet die Suche;
// schmales Handy ohne Überlauf; nichts verlässt den Browser. Alle Beträge und Namen sind erfunden, die Uhr ist gestellt.
// node test-eintraege.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, speech, tellMia, text } = require('./helpers');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  ctx.setDefaultTimeout(8000);
  const sent = await offline(ctx, { 'stock-data/stocks.json': fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8') });
  await ctx.clock.setFixedTime(new Date('2027-01-14T18:30:00+01:00'));
  await speech(ctx);
  await ctx.addInitScript(() => {
    localStorage.setItem('dtd-welcome', '1'); localStorage.setItem('dtd-swipe-hint', 'true');
    if (localStorage.getItem('dtd-budget')) return;
    let n = 0; const L = [], put = (d, t, a, c, nm, x = {}) => L.push({ id: 'b' + (100000 + n++).toString(36), d, t, a, c, n: nm, ...x });
    for (const m of ['2026-10', '2026-11', '2026-12', '2027-01']) { put(`${m}-01`, 'in', 2400, 'gehalt', 'Gehalt'); put(`${m}-02`, 'out', 880, 'wohnen', 'Miete'); put(`${m}-05`, 'out', m < '2027' ? 12.99 : 15.99, 'abo', 'Netflix'); }
    put('2026-11-18', 'out', 42, 'shop', 'Zalando'); put('2026-12-20', 'out', 89, 'shop', 'Zalando'); put('2027-01-12', 'out', 64.9, 'shop', 'Zalando'); put('2027-01-13', 'out', 29.9, 'shop', 'Zalando', { r: 1 });
    put('2027-01-08', 'out', 38.7, 'food', 'Hofer'); put('2027-01-11', 'out', 18.5, 'other', 'Trafik Beispiel', { q: 1 }); put('2026-12-11', 'out', 7, 'other', 'Trafik Beispiel', { q: 1 });
    put('2027-01-13', 'out', 45, 'food', 'Billa'); put('2027-01-14', 'out', 45, 'food', 'Billa'); put('2027-01-14', 'out', 61.2, 'mobil', 'OMV');
    localStorage.setItem('dtd-budget', JSON.stringify({ v: 2, items: L, limits: {}, goals: [], rules: {}, fix: [] }));
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${port}/#budget`, { waitUntil: 'load' });
  await p.waitForSelector('#bdListe .bd-e'); await p.waitForTimeout(500);
  const items = f => p.evaluate(s => JSON.parse(localStorage.getItem('dtd-budget')).items.filter(e => !s || e.n === s).map(e => [e.d.slice(5), e.a, e.c, e.r || 0]).sort(), f);
  const list = () => text(p, '#bdListe'), rowOf = n => p.locator('#bdListe .bd-e', { hasText: n }).first();
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  // 1) Liste: jeder Tag mit Summe, das Neueste zuerst, eine offene Kategorie steht oben
  const l0 = await list();
  check(/2 Zahlungen ohne Kategorie Trafik Beispiel 2 Buchungen, −25,50 €/.test(l0) && /Heute 106 € (Billa|OMV)/.test(l0) && /Gestern 15 €/.test(l0) && /Geld zurück, Shopping/.test(l0) && /\+29,90 €/.test(l0), `Liste mit Tagessummen, Erstattung mit Plus (${l0.slice(0, 160)}…)`);
  check(await p.evaluate(() => { const L = [...document.querySelectorAll('#bdListe .bd-e')]; return L.length > 5 && L.every(e => !e.open); }), 'alle Einträge zu, je eine Zeile');

  // 2) Ändern: Betrag tippen, das Feld bleibt offen und behält den Fokus
  await rowOf('OMV').locator('summary').click(); await p.waitForTimeout(250);
  const amount = rowOf('OMV').locator('[data-ed="a"]');
  await amount.fill('60,50'); await amount.press('Tab'); await p.waitForTimeout(150);
  check((await items('OMV'))[0][1] === 60.5 && await rowOf('OMV').evaluate(e => e.open && e.contains(document.activeElement)), 'Betrag geändert: gespeichert, der Eintrag bleibt offen und der Fokus im nächsten Feld');
  // Aufteilen: 20 € für jemand anderen, dann zurück
  await rowOf('OMV').locator('[data-bl^="split:"]').click(); await p.waitForTimeout(200);
  await p.fill('#bdListe .bl-split input', '20'); await p.click('#bdListe .bl-split .btn'); await p.waitForTimeout(300);
  check((await items('OMV'))[0][1] === 40.5 && /von 60,50 €/.test(await list()) && /20,00 € für jemand anderen, zählt nicht mit/.test(await list()), `aufgeteilt: nur der eigene Teil zählt (${JSON.stringify(await items('OMV'))})`);
  await p.click('#bdListe [data-bl="undo"]'); await p.waitForTimeout(250);
  check((await items('OMV'))[0][1] === 60.5, 'Aufteilen zurückgenommen');
  // auf zwei Kategorien
  await rowOf('OMV').evaluate(e => { if (!e.open) e.querySelector('summary').click(); }); await p.waitForTimeout(200);
  await rowOf('OMV').locator('[data-bl^="split:"]').click(); await p.waitForTimeout(200);
  await p.fill('#bdListe .bl-split input', '10,50'); await p.selectOption('#bdListe .bl-split select', 'food'); await p.click('#bdListe .bl-split .btn'); await p.waitForTimeout(300);
  check(JSON.stringify(await items('OMV')) === '[["01-14",10.5,"food",0],["01-14",50,"mobil",0]]', `ein Einkauf, zwei Kategorien (${JSON.stringify(await items('OMV'))})`);

  // 3) Ohne Kategorie: einmal wählen, der Name ist gemerkt
  await p.selectOption('#bdListe .bl-open select', 'out'); await p.waitForTimeout(300);
  check((await items('Trafik Beispiel')).some(e => e[2] === 'out') && !/ohne Kategorie/.test(await list()) && await p.evaluate(() => window.DTD.budget.catOf('Trafik Beispiel')) === 'out', 'Kategorie gewählt und für das nächste Mal gemerkt');

  // 4) Kalender: Summe je Tag, Tage ohne Ausgaben, Eintragen für einen Tag
  await p.click('[data-bl="cal"]'); await p.waitForTimeout(400);
  const cal = await list();
  check(await p.$$eval('#bdListe .bl-c', l => l.length) === 31 && /Tage ohne Ausgaben, am teuersten war Samstag, 2\. Jänner mit 880 €/.test(cal) && /Geld kam herein/.test(cal), `Kalender: 31 Tage, teuerster Tag (${(cal.match(/\d+ Tage ohne[^.]*\./) || [''])[0]})`);
  check(await wide() <= 0, 'Kalender passt aufs Handy');
  await p.click('[data-bl="day:2027-01-08"]'); await p.waitForTimeout(250);
  check(/Freitag, 8\. Jänner.*Hofer/.test(await list()), 'Tag angetippt: seine Einträge stehen darunter');
  await p.click('[data-bl="day:2027-01-07"]'); await p.waitForTimeout(200); await p.click('[data-bl="add:2027-01-07"]'); await p.waitForTimeout(300);
  await p.evaluate(() => { const i = document.getElementById('bdLine'); i.value = `${i.value.trim()} 9 Kaffeehaus`.trim(); i.dispatchEvent(new Event('input', { bubbles: true })); }); await p.press('#bdLine', 'Enter'); await p.waitForTimeout(300);
  check(JSON.stringify(await items('Kaffeehaus')) === '[["01-07",9,"out",0]]', `für einen Tag nachgetragen (${JSON.stringify(await items('Kaffeehaus'))})`);

  // 5) Suche über alle Monate: Summe, Schnitt, Monate; Kategorie für alle Treffer; Excel-Datei
  await p.fill('#blFind', 'zalando'); await p.waitForTimeout(300);
  const f1 = await list();
  check(/166,00 €/.test(f1) && /3 Ausgaben, im Schnitt 55,33 €, 29,90 € Erstattung abgezogen/.test(f1) && /Nov 42 Dez 89 Jän 35/.test(f1), `Suche „zalando“: Summe, Schnitt, Monate (${f1.slice(0, 130)}…)`);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-bl="xls"]')]); const csv = path.join(out, 'eintraege-suche.csv'); await dl.saveAs(csv);
  const rows = fs.readFileSync(csv, 'utf8').trim().split(/\r?\n/);
  check(/^haushaltsbuch-suche\.csv$/.test(dl.suggestedFilename()) && rows.length === 5 && /"Zalando"/.test(rows[1]) && /-42,00/.test(rows[1]), `Excel-Datei der Treffer (${dl.suggestedFilename()}, ${rows.length - 1} Zeilen)`);
  await p.fill('#blFind', 'hofer'); await p.waitForTimeout(250); check(/38,70 €/.test(await list()), 'Suche folgt dem Tippen');
  await p.fill('#blFind', 'gibtesnicht'); await p.waitForTimeout(250); check(/nichts gefunden|Nichts gefunden|Keine Treffer|keine Einträge/i.test(await list()), 'nichts gefunden: ein klarer Satz');
  await p.fill('#blFind', '<img src=x onerror="window.__x=1">'); await p.waitForTimeout(250); check(!(await p.evaluate(() => document.querySelector('#bdListe img') || window.__x)), 'Suchtext bleibt Text');
  await p.fill('#blFind', ''); await p.waitForTimeout(250);

  // 6) Das fällt auf: zweimal derselbe Betrag und ein teureres Abo
  await p.click('[data-bl="list"]'); await p.waitForTimeout(200);
  const fl = await text(p, '#bdFlags').catch(() => '') || await text(p, '#bdRest');
  check(/zweimal 45,00 €/.test(fl) && /Netflix.*15,99 € statt 12,99 €/.test(fl), `doppelte Abbuchung und teureres Abo gemeldet (${fl.slice(0, 200)}…)`);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#bdRest [data-bl^="ok:"]')][0]; b.click(); }); await p.waitForTimeout(300);
  check(!/zweimal 45,00 €/.test(await text(p, '#bdRest')) && (await items('Billa')).length === 2, '„Passt so“: Hinweis weg, beide Einträge bleiben');

  // 7) Mia nennt die Summe und öffnet die Suche
  await p.evaluate(() => window.DTD.openMia()); await p.waitForTimeout(700);
  const a = await tellMia(p, 'Wie viel habe ich bei Zalando ausgegeben?');
  check(/166.*bei Zalando, drei Zahlungen/.test(a) && !/\.\./.test(a) && /Erstattungen von 30|Erstattungen von 29,90/.test(a), `Mia kennt die Summe (${a.slice(0, 140)}…)`);
  await p.evaluate(() => document.querySelector('#mia [data-mia-act="entries"]').click()); await p.waitForTimeout(900);
  check(await p.inputValue('#blFind') === 'zalando' && /166,00 €/.test(await list()), 'ihr Knopf zeigt die Einträge dazu');
  await p.evaluate(() => window.DTD.openMia()); await p.waitForTimeout(600);
  const a2 = await tellMia(p, 'Zalando 20 Euro zurück');
  check(/Notiert/.test(a2) && /zurück für Shopping/.test(a2) && (await items('Zalando')).some(e => e[1] === 20 && e[3] === 1), `Mia bucht eine Erstattung (${a2.slice(0, 120)}…)`);
  await p.evaluate(() => document.querySelector('[data-mia="close"]').click()); await p.waitForTimeout(500);

  // 8) sehr schmales Handy
  await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(400);
  const w1 = await wide(); await p.fill('#blFind', ''); await p.click('[data-bl="cal"]'); await p.waitForTimeout(300);
  check(w1 <= 0 && await wide() <= 0, `kein Überlauf auf 320 Pixel (${w1}, ${await wide()})`);

  const leak = sent.filter(r => r.method !== 'GET' || r.body || /zalando|billa|omv|trafik/i.test(r.url));
  check(!leak.length, `nichts verlässt den Browser (verdächtig: ${leak.map(r => r.url).join(', ') || 'keine'})`);
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

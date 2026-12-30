// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Haushalt am Handy: Monat in drei Schritten planen, was bis zum Gehalt noch kommt (mit Kontostand, Verlauf und Kalender-Datei), Abo
// kündigen und merken, trotz Kündigung abgebucht, Limit ausgleichen, eigene Kategorie, umbenennen und merken, Merker für die Steuer,
// Rückblick mit Zeiträumen und zum Durchblättern; Mia beantwortet dieselben Fragen. Dazu 320 px, dunkel, keine JS-Fehler, und nichts
// verlässt den Browser. Beträge und Namen sind erfunden, die Uhr ist gestellt.
// node test-haushalt.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, speech, tellMia, text } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true, reducedMotion: 'reduce', locale: 'de-AT', timezoneId: 'Europe/Vienna' });
  ctx.setDefaultTimeout(8000);
  const sent = await offline(ctx, { 'stock-data/stocks.json': stocks });
  await ctx.clock.setFixedTime(new Date('2026-12-14T10:00:00+01:00'));
  await speech(ctx);
  await ctx.addInitScript(() => { localStorage.setItem('dtd-welcome', '1'); localStorage.setItem('dtd-swipe-hint', 'true'); });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  const go = async (hash, wait = 700) => { await p.evaluate(h => { location.hash = h; }, hash); await p.waitForTimeout(wait); };
  const B = (f, x) => p.evaluate(([src, y]) => (0, eval)(`(${src})`)(window.DTD.budget, y), [String(f), x]);
  const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('dtd-budget') || '{}'));
  const enter = async t => { await p.fill('#bdLine', t); await p.press('#bdLine', 'Enter'); await p.waitForTimeout(150); };
  const open = k => p.evaluate(key => window.DTD.folds.open(document.querySelector(`[data-fold="${key}"]`).lastElementChild), k);
  const press = async sel => { await p.waitForSelector(sel, { state: 'attached' }); await p.evaluate(s => { const e = document.querySelector(s); e.scrollIntoView({ block: 'center' }); e.click(); }, sel); await p.waitForTimeout(250); };
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  await p.goto(`http://localhost:${port}/#budget`, { waitUntil: 'load' });
  await p.waitForSelector('#bdLine'); await p.waitForTimeout(500);

  // 1) Monat planen in drei Schritten; gespeichert wird erst am Ende
  await press('#bdTopHost [data-bs="open"]');
  await p.press('[data-bs-pay="a"]', 'Enter'); await p.waitForTimeout(150);
  check(/Schritt 1 von 3/.test(await text(p, '#drawerBody')), 'ohne Einkommen geht es nicht weiter');
  await p.fill('[data-bs-pay="a"]', '2.100'); await p.selectOption('[data-bs-pay="day"]', '28'); await p.press('[data-bs-pay="a"]', 'Enter'); await p.waitForTimeout(200);
  for (const [chip, v] of [['Miete', '700'], ['Fitness', '30'], ['Handy', '']]) { await press(`[data-bs="add:${chip}"]`); if (v) await p.locator('.bs-row').last().locator('[data-bs-f="a"]').fill(v); }
  await press('[data-bs="own"]'); await p.fill('.bs-row.own [data-bs-f="n"]', 'Hundesteuer'); await p.fill('.bs-row.own [data-bs-f="a"]', '8');
  check(/Fix im Monat 738 €, bleiben 1\.362 €/.test(await text(p, '#bsSum')), `Summe läuft beim Tippen mit (${await text(p, '#bsSum')})`);
  await p.click('.bs-foot [type="submit"]'); await p.waitForTimeout(200);
  const lims = () => p.$$eval('[data-bs-l]', l => Object.fromEntries(l.map(i => [i.dataset.bsL, +i.value]))), left = async () => +(await text(p, '#bsPlan b')).replace(/[^\d−]/g, '').replace('−', '-');
  const l0 = await lims(), r0 = await left();
  await press('[data-bs="inc:food"]'); await press('[data-bs="dec:out"]'); await press('[data-bs="dec:out"]');
  const l1 = await lims(), r1 = await left();
  check(l0.food > 0 && l1.food === l0.food + 10 && l1.out === l0.out - 20 && r1 === r0 + 10, `Vorschläge angepasst, der Rest rechnet mit (Rest ${r0} → ${r1})`);
  await press('[data-bs="back"]'); await p.click('.bs-foot [type="submit"]'); await p.waitForTimeout(200);
  const l2 = await lims(); check(l2.food === l1.food && l2.out === l1.out && l2.shop === l0.shop, `zurück und wieder vor: Angepasstes bleibt (${l2.food}, ${l2.out})`);
  check(!(await db()).fix, 'vor dem letzten Schritt ist nichts gespeichert');
  await p.screenshot({ path: path.join(out, 'haushalt-planen.png') });
  await p.click('.bs-foot [type="submit"]'); await p.waitForTimeout(400);
  const d1 = await db();
  check(d1.fix.map(f => `${f.n} ${f.a} ${f.day}`).sort().join() === 'Fitness 30 1,Gehalt 2100 28,Hundesteuer 8 1,Miete 700 1' && d1.limits.food === l1.food && d1.limits.out === l1.out && await p.isHidden('#drawer'), `geplant: vier Zahlungen (die leere fällt weg) und die Limits (${d1.fix.map(f => f.n).join(', ')})`);
  check(d1.items.map(e => `${e.n} ${e.d}`).sort().join() === 'Fitness 2026-12-01,Hundesteuer 2026-12-01,Miete 2026-12-01', 'Zahlungen vom Monatsersten sind gleich gebucht, das Gehalt erst am 28.');

  // 2) Was kommt: ohne Kontostand nur die Summe, mit ihm „frei“, Verlauf und ein Betrag am Tag
  await enter('Netflix 13,99 jeden Monat am 20.');
  await open('bdFix'); await p.waitForTimeout(200);
  check(/Geht bis zum Gehalt am 28\. Dez noch ab 14 €/.test(await text(p, '#bdFix .pf-total')), `ohne Kontostand: ${await text(p, '#bdFix .pf-total')}`);
  await p.fill('#bdBalV', '500'); await p.press('#bdBalV', 'Enter'); await p.waitForTimeout(250);
  const free = await text(p, '#bdFix .pf-total');
  check(/Frei bis zum Gehalt am 28\. Dez 486 €/.test(free) && /34,72 €|35 €/.test(free) && /für 14 Tage/.test(free), `500 € am Konto, 13,99 € gehen ab (${free})`);
  await ctx.clock.setFixedTime(new Date('2026-12-14T10:05:00+01:00'));   // was danach eingetragen wird, zählt zum Kontostand
  await enter('40 Billa');
  check(/Frei bis zum Gehalt am 28\. Dez 446 €/.test(await text(p, '#bdFix .pf-total')) && /Kontostand 460,00 €/.test(await text(p, '#bdFix .bx-bal')), 'der Kontostand läuft mit neuen Ausgaben mit');
  const curve = await p.$('[data-bk-curve="konto"]');
  if (curve) { await curve.scrollIntoViewIfNeeded(); const q = await curve.boundingBox(); await p.mouse.move(q.x + q.width / 2, q.y + 30); await p.waitForTimeout(150); }
  check(curve && /€/.test(await text(p, '[data-bk-curve="konto"] .viz-tip')), `Verlauf des Kontos zeigt Tag und Betrag (${await text(p, '[data-bk-curve="konto"] .viz-tip')})`);
  await p.mouse.move(2, 2);
  const [dl] = await Promise.all([p.waitForEvent('download'), press('[data-bf="ics"]')]);
  await dl.saveAs(path.join(out, 'fixkosten.ics'));
  const ics = fs.readFileSync(path.join(out, 'fixkosten.ics'), 'utf8');
  check(dl.suggestedFilename() === 'Fixkosten.ics' && (ics.match(/BEGIN:VEVENT/g) || []).length === 5 && /SUMMARY:Netflix −13\\,99 €/.test(ics) && /DTSTART;VALUE=DATE:20261220/.test(ics), 'Kalender-Datei mit allen fünf Terminen');

  // Seltene Zahlung: Der Rat zum Zurücklegen passt zur Zeit, die noch bleibt
  const rare = async (day, from) => { const id = await B((b, [d, m]) => { const f = b.addFix({ t: 'out', a: 312, c: 'health', n: 'Haushaltsversicherung', day: d, every: 12, from: m }); window.dispatchEvent(new Event('dtd:budget-draw')); return f.fix.id; }, [day, from]); await p.waitForTimeout(200); const t = await text(p, '#bdFix .bd-tip'); await B((b, x) => { b.removeFix(x); window.dispatchEvent(new Event('dtd:budget-draw')); }, id); return t; };
  const r = [await rare(20, '2026-12'), await rare(5, '2027-01'), await rare(10, '2027-06')];
  check(/^Ist Haushaltsversicherung bezahlt, im Monat 26 € zurücklegen/.test(r[0]) && /^Kurz danach kommt noch Haushaltsversicherung: 312 € am 5\. Jän/.test(r[1]) && /^Für Haushaltsversicherung ab jetzt 52 € im Monat zurücklegen.* 312 € am 10\. Juni 2027\.$/.test(r[2]), `Rat zu seltenen Zahlungen nach verbleibender Zeit (${r.map(x => x.slice(0, 60)).join(' | ')})`);

  // 3) Kündigen: offizieller Weg, Brief, Vertragsende merken; danach fällt eine Abbuchung auf, auch auf der Startseite
  await press('[data-bf="all"]');
  await p.evaluate(() => { [...document.querySelectorAll('#bdFix .bx-row')].forEach(r => { r.open = /Netflix/.test(r.textContent); }); });
  await press('#bdFix .bx-row[open] [data-kd^="open:"]');
  const kd = await p.evaluate(() => { const a = document.querySelector('#drawerBody .btn-row a.btn'); return { href: a.href, rel: a.rel, target: a.target, letter: document.querySelector('.kd-letter').value, t: document.getElementById('drawerBody').innerText.replace(/\s+/g, ' ') }; });
  check(/^https:\/\/help\.netflix\.com\//.test(kd.href) && /noopener/.test(kd.rel) && kd.target === '_blank' && /Kündigung: Netflix, Kundennummer/.test(kd.letter) && /13,99 € jeden Monat, das sind 168 € im Jahr/.test(kd.t) && /keine Rechtsberatung/.test(await p.$eval('#drawerBody', e => e.textContent)), 'Netflix: offizielle Seite, Brief, Kosten im Jahr');
  await p.fill('[data-kd-to] input', '2026-12-18'); await p.press('[data-kd-to] input', 'Enter'); await p.waitForTimeout(350);
  check((await db()).fix.find(f => f.n === 'Netflix').to === '2026-12-18' && !(await B(b => b.ahead('2027-03-31'))).some(f => f.n === 'Netflix'), 'Vertragsende gemerkt, nichts mehr eingeplant');
  await ctx.clock.setFixedTime(new Date('2026-12-21T10:00:00+01:00'));
  await p.goto(`http://localhost:${port}/?2#budget`, { waitUntil: 'load' }); await p.waitForSelector('#bdLine'); await p.waitForTimeout(500);
  await enter('Netflix 13,99');
  check(/^Netflix trotz Kündigung 13,99 € abgebucht/.test(await text(p, '#bdFlags .w-evs')), `trotz Kündigung abgebucht: steht ganz oben (${(await text(p, '#bdFlags .w-evs')).slice(0, 70)}…)`);
  await go('home', 900);
  const warn = await p.$$eval('#briefing .brief-row', l => l.map(r => r.textContent.replace(/\s+/g, ' ')));
  check(warn.some(x => /Netflix hat 13,99 € abgebucht, obwohl gekündigt ist/.test(x)), `Startseite warnt (${warn.join(' | ').slice(0, 160)})`);
  await press('#briefing a[href="#bdFlags"]'); await p.waitForTimeout(500);
  check(await p.isVisible('#bdFlags') && await p.evaluate(() => { const t = document.getElementById('bdFlags').getBoundingClientRect().top; return t > 0 && t < 400; }), 'ein Tipp führt zur Karte „Das fällt auf“');

  // 4) Kategorie mit einem Tipp, eigene Kategorie, Limit ausgleichen
  await p.fill('#bdLine', '65 Zimmerei Moser'); await p.waitForTimeout(150);
  check(await p.isHidden('[data-pick="c"]') && await p.isVisible('[data-bd-pick="shop"]'), 'unbekannter Name: die Kategorien stehen als Symbole da');
  await press('[data-bd-pick="shop"]');
  check((await db()).items.some(e => e.n === 'Zimmerei Moser' && e.c === 'shop' && e.a === 65) && (await p.inputValue('#bdLine')) === '', 'ein Tipp auf das Symbol trägt ein');
  await B(b => { b.setLimits({ food: 200, shop: 50, out: 40 }); }); await p.waitForTimeout(250);
  await p.evaluate(() => { document.getElementById('bdc-shop').open = true; }); await p.waitForTimeout(100);
  check(/15 € über dem Limit/.test(await text(p, '#bdc-shop summary')) && /noch 160 €/.test(await text(p, '#bdc-shop .bx-move')), `Limit überschritten, Ausgleich angeboten (${await text(p, '#bdc-shop .bx-move')})`);
  await press('[data-bd-move^="food:shop:"]');
  const mv = await B(b => { const c = id => b.analyze().cats.find(k => k.id === id); return [c('shop').limit, c('shop').over, c('food').limit, b.limits().shop]; });
  check(JSON.stringify(mv) === '[65,false,185,50]', `15 € umgeschichtet, das eigentliche Limit bleibt (${JSON.stringify(mv)})`);
  await p.evaluate(() => { document.getElementById('bdc-shop').open = true; }); await press('[data-bd-unmove="shop"]');
  check(await B(b => b.analyze().cats.find(k => k.id === 'food').limit) === 200, 'Umschichten zurückgenommen');
  await p.evaluate(() => { document.querySelector('[data-keep="bdOwn"]').open = true; });
  await p.fill('#bdOwnN', 'Haustier'); await p.press('#bdOwnN', 'Enter'); await p.waitForTimeout(250);
  await enter('25 Haustier');
  const own = await B(b => { const o = b.own()[0], e = b.list().find(x => x.a === 25); return [o && o.n, e && e.c === o.id]; });
  check(own[0] === 'Haustier' && own[1] === true, 'eigene Kategorie angelegt, ihr Name wird beim Eintragen erkannt');

  // 5) Umbenennen und merken, für die Steuer merken
  await B(b => { b.addMany([{ d: '2026-12-15', t: 'out', a: 12, c: 'out', n: 'SUMUP *CAFE X 01' }, { d: '2026-12-16', t: 'out', a: 9, c: 'out', n: 'SUMUP *CAFE X 02' }]); }); await p.waitForTimeout(250);
  const entry = async n => { const id = await B((b, x) => b.list().find(e => e.n === x).id, n), sel = `#blBody [data-bl-id="${id}"]`; await p.$eval(`${sel} > summary`, e => { e.scrollIntoView({ block: 'center' }); if (!e.parentElement.open) e.click(); }); await p.waitForTimeout(200); return sel; };
  let row = await entry('SUMUP *CAFE X 01');
  await p.fill(`${row} [data-ed="n"]`, 'Cafe X'); await p.press(`${row} [data-ed="n"]`, 'Tab'); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(600);   // gezeichnet wird, sobald kein Feld mehr offen ist
  const ask = await text(p, '#blBody .bd-undo');
  await press('#blBody [data-bl="undo"]');
  const names = await B(b => b.list().filter(e => e.n === 'Cafe X').length);
  check(/Ein weiterer Eintrag heißt .*Auch umbenennen/.test(ask) && names === 2 && await B(b => b.nameFor('SUMUP *CAFE X 77')) === 'Cafe X', `umbenannt, auch für später gemerkt (${ask})`);
  row = await entry('Zimmerei Moser');
  await press(`${row} [data-ed="x"]`); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(500);
  check((await db()).items.find(e => e.n === 'Zimmerei Moser').x === 1 && /absetzbar/.test(await text(p, `${row} > summary`)), 'für die Steuer gemerkt, sichtbar in der Zeile');

  // 6) Rückblick: Zeiträume, zurückblättern, Geldfluss, Karten zum Wischen
  await B(b => { b.addMany([['2026-11-03', 82, 'food', 'Billa'], ['2026-11-07', 45, 'food', 'Hofer'], ['2026-11-12', 60, 'mobil', 'OMV'], ['2026-11-18', 38, 'out', 'Pizzeria Roma'], ['2026-11-24', 120, 'shop', 'Zalando'], ['2026-11-28', 51, 'food', 'Billa']].map(([d, a, c, n]) => ({ d, t: 'out', a, c, n }))); b.add({ d: '2026-11-02', t: 'in', a: 2100, c: 'gehalt', n: 'Gehalt' }); b.add({ d: '2026-11-01', t: 'out', a: 700, c: 'wohnen', n: 'Miete' }); }); await p.waitForTimeout(300);
  await open('bdMonate'); await p.waitForTimeout(200);
  const nov = 82 + 45 + 60 + 38 + 120 + 51 + 700;
  await press('#bdMonate [data-bk="step:-1"]');
  const nv = await text(p, '#bdMonate');
  check(/November 2026 1\.096 €/.test(nv) && nov === 1096 && /Wohin das Geld geflossen ist/.test(nv) && /Geschäfte/.test(nv) && await p.isEnabled('#bdMonate [data-bk="step:1"]'), `November: 1.096 € mit Geschäften und Geldfluss (${nv.slice(0, 90)}…)`);
  for (const [k, re] of [['q', /4\. Quartal 2026/], ['y', /2026/], ['w', /21\. Dez bis 27\. Dez/], ['m', /Dezember 2026/]]) { await press(`#bdMonate [data-bk="kind:${k}"]`); check(re.test(await text(p, '#bdMonate .pf-total')), `Zeitraum ${k}: ${(await text(p, '#bdMonate .pf-total')).slice(0, 60)}`); }
  check(await p.$eval('#bdMonate', e => /Für die Steuer gemerkt/.test(e.textContent)), 'Gemerktes für die Steuer steht im Rückblick');
  await press('#bdMonate [data-bk^="story:m"]'); await p.waitForTimeout(250);
  const s0 = await p.evaluate(() => ({ n: document.querySelectorAll('.bk-slide').length, dots: document.querySelectorAll('.bk-steps i').length, prev: document.querySelector('.bk-steps button').disabled }));
  await p.click('.bk-steps [data-bk="turn:1"]'); await p.waitForTimeout(500);
  const s1 = await p.evaluate(() => [...document.querySelectorAll('.bk-steps i')].findIndex(i => i.classList.contains('on')));
  check(s0.n >= 4 && s0.dots === s0.n && s0.prev && s1 === 1, `zum Durchblättern: ${s0.n} Karten, die Pfeile gehen weiter`);
  await p.screenshot({ path: path.join(out, 'haushalt-rueckblick.png') });
  await p.click('#drawerClose'); await p.waitForTimeout(250);

  // 7) Mia: dieselben Zahlen, und ihre Knöpfe öffnen die Fenster vor ihr
  await p.evaluate(() => window.DTD.openMia('')); await p.waitForTimeout(600);
  const a1 = await tellMia(p, 'Was kommt noch bis zum Gehalt?');
  check(/nichts mehr fällig/.test(a1) && /Frei sind damit/.test(a1), `„Was kommt noch bis zum Gehalt?“ (${a1.slice(0, 110)}…)`);
  const a2 = await tellMia(p, 'Wie kündige ich Spotify?');
  await press('#mia .mia-beat [data-kd]');
  const front = await p.evaluate(() => { const r = document.getElementById('drawer').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + 40); return !!e && !!e.closest('#drawer'); });
  check(/spotify\.com\/account/.test(a2) && front && /^Spotify kündigen/.test(await text(p, '#drawerTitle')) && await p.$('.kd-letter') !== null && await p.$('[data-kd-to]') === null, 'Spotify kündigen: Weg und Brief, auch wenn es nicht in den Fixkosten steht');
  await p.click('#drawerClose'); await p.waitForTimeout(250);
  const a3 = await tellMia(p, 'Wie war der November?');
  check(/1\.096 €/.test(a3), `„Wie war der November?“ (${a3.slice(0, 90)}…)`);
  const a4 = await tellMia(p, 'Hilf mir, den Monat zu planen'), a5 = await tellMia(p, 'Was kann ich absetzen?');
  check(/drei Schritten/.test(a4) && /65 €/.test(a5) && /132 Euro/.test(a5), 'Monat planen und Absetzbares');
  await p.evaluate(() => document.querySelector('[data-mia="close"]').click()); await p.waitForTimeout(400);

  // 8) schmal und dunkel: nichts ragt hinaus
  await go('budget', 500);
  await p.evaluate(() => { window.DTD.folds.setAll(true); document.querySelectorAll('#budget details').forEach(d => { d.open = true; }); });
  const w390 = await wide(); await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(400);
  const w320 = await wide(); await press('#bdAnalysis [data-bs="open"]'); const wPlan = await p.$eval('#drawerBody', e => e.scrollWidth - e.clientWidth);
  await p.click('#drawerClose'); await p.waitForTimeout(200);
  check(w390 <= 0 && w320 <= 0 && wPlan <= 0, `nichts ragt hinaus (390: ${w390}, 320: ${w320}, Planer: ${wPlan})`);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => { localStorage.setItem('dtd-look', '"papier"'); localStorage.setItem('dtd-theme', '"dark"'); });
  await p.goto(`http://localhost:${port}/?3#budget`, { waitUntil: 'load' }); await p.waitForSelector('#bdLine'); await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(out, 'haushalt-dunkel.png'), fullPage: true });

  // 9) Erster Tag im neuen Jahr: Die Seite bleibt kurz, auch wenn erst die Miete gebucht ist
  await ctx.clock.setFixedTime(new Date('2027-01-01T09:00:00+01:00'));
  await p.evaluate(() => {
    const F = (i, t, a, c, n, day) => ({ id: `fdemo000${i}`, t, a, c, n, day, every: 1, from: '2026-12', last: '2026-12' }), E = (i, d, a, c, n) => ({ id: `bdemo000${i}`, d, t: 'out', a, c, n });
    localStorage.setItem('dtd-budget', JSON.stringify({ v: 2, items: [E(1, '2026-12-05', 60, 'food', 'Hofer'), E(2, '2026-12-01', 700, 'wohnen', 'Miete'), E(3, '2026-12-18', 25, 'out', 'Pizzeria')], limits: { food: 300, wohnen: 800, abo: 10 }, goals: [], rules: {}, nofix: [],
      fix: [F(1, 'in', 2100, 'gehalt', 'Gehalt', 28), F(2, 'out', 700, 'wohnen', 'Miete', 1), F(3, 'out', 60, 'wohnen', 'Wien Energie', 5), F(4, 'out', 14, 'abo', 'Netflix', 20), F(5, 'out', 30, 'fun', 'Fitness', 3), F(6, 'out', 25, 'health', 'Versicherung', 12)] }));
  });
  await p.goto(`http://localhost:${port}/?4#budget`, { waitUntil: 'load' }); await p.waitForSelector('#bdLine'); await p.waitForTimeout(600);
  await open('bdMonate'); await p.waitForTimeout(200);
  const jan = await text(p, '#bdAnalysis'), late = await text(p, '#bdAnalysis [data-keep="bdLate"] summary'), h1 = await p.$eval('#bdMonate .bk-river', e => e.offsetHeight);
  check(/Jänner 2027/.test(await text(p, '#bdTopHost')) && late === 'Kommt noch in 2 Kategorien: 55 €' && !/ 0 % /.test(jan), `1. Jänner: Kategorien ohne Ausgabe in einer Zeile (${late})`);
  check(/noch 100 €, davon 60 € fix/.test(await text(p, '#bdc-wohnen summary')) && /mit Fixkosten 4 € über dem Limit/.test(await text(p, '#bdc-abo summary')), `Limit rechnet mit, was noch fix abgeht (${await text(p, '#bdc-wohnen summary')} | ${await text(p, '#bdc-abo summary')})`);
  check(h1 < 70 && /Ausgaben 700 €/.test(await text(p, '#bdMonate .bk-src')), `Geldfluss mit einer Kategorie bleibt niedrig (${h1} px)`);

  // 10) nichts davon geht hinaus
  const leak = sent.filter(r => r.method !== 'GET' || r.body || /netflix|spotify|billa|moser|haustier|miete|budget|kuendig/i.test(r.url));
  check(!leak.length, `nichts aus dem Haushaltsbuch verlässt den Browser (${sent.length} Anfragen nach draußen, verdächtig: ${leak.map(r => r.url).join(', ') || 'keine'})`);
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

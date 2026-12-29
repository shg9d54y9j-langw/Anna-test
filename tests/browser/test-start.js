// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Einfacher Einstieg: Erster Besuch am Handy zeigt die Willkommenskarte mit vier Schritten statt Änderungsliste und leerer
// Karten; „Eine Aktie prüfen“ öffnet die Suche mit dem Cursor im Feld, „Haushaltsbuch beginnen“ die Schnelleingabe; „Ausblenden“
// bleibt gemerkt. Schnellstart-Kacheln (am Computer in einer Reihe), Begrüßung nach Uhrzeit (nachts „Guten Abend“). Die kurze
// Anleitung nennt die vier Bereiche; ein ganz ausgeblendeter Bereich macht in der Leiste unten seinen Platz frei. Hinweise lassen
// sich antippen und schließen. node test-start.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { text, offline, tap } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  async function page(viewport, seed = null, at = null) {
    const ctx = await b.newContext({ viewport, locale: 'de-AT', timezoneId: 'Europe/Vienna' });
    ctx.setDefaultTimeout(10000);
    await offline(ctx, { 'stock-data/stocks.json': stocks });
    if (at) await ctx.clock.setFixedTime(new Date(at));
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('dtd-swipe-hint', 'true'); for (const [k, v] of Object.entries(s || {})) localStorage.setItem(k, JSON.stringify(v)); } }, seed);
    await p.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' });
    await p.waitForTimeout(1200);
    return p;
  }
  const focus = p => p.evaluate(() => `${location.hash} ${(document.activeElement && document.activeElement.id) || ''}`);

  // 1) Erster Besuch am Handy (nachts): Willkommen statt Änderungsliste und leerer Karten
  const m = await page({ width: 390, height: 844 }, null, '2026-11-16T00:30:00Z');
  check(await text(m, '#ovGreeting') === 'Guten Abend', `nachts „Guten Abend“ statt „Guten Morgen“ (${await text(m, '#ovGreeting')})`);
  const steps = await m.$$eval('.welcome .welcome-steps li', l => l.map(e => e.querySelector('b').textContent));
  check(steps.join('|') === 'Eine Aktie prüfen|Depot eintragen|Haushaltsbuch beginnen|Als App aufs Handy', `Willkommen mit vier Schritten (${steps.join(', ')})`);
  const cards = await m.$$eval('#ovSmart > [data-home]', l => l.map(e => e.dataset.home));
  check(!cards.some(k => ['depot', 'geld', 'start', 'since', 'neu'].includes(k)), `erster Besuch: keine leeren Karten, keine Änderungsliste (${cards.join(', ')})`);
  check(await m.evaluate(() => localStorage.getItem('dtd-wn-seen') !== null), 'Änderungsliste gilt beim ersten Besuch als gelesen');
  try { await m.screenshot({ path: `${out}/start-willkommen.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }
  await tap(m, '.welcome-steps [data-focus="stockInput"]'); await m.waitForTimeout(800);
  check(await focus(m) === '#suchen stockInput', `„Eine Aktie prüfen“: Seite „Suchen“, Cursor im Feld (${await focus(m)})`);
  await m.click('.bottomnav [data-go="home"]'); await m.waitForTimeout(600);
  await tap(m, '.welcome-steps [data-focus="bdLine"]'); await m.waitForTimeout(800);
  check(await focus(m) === '#budget bdLine', `„Haushaltsbuch beginnen“: Haushalt, Cursor in der Schnelleingabe (${await focus(m)})`);
  await m.click('.bottomnav [data-go="home"]'); await m.waitForTimeout(600);
  await tap(m, '.welcome [data-guide]'); await m.waitForTimeout(400);
  const guide = `${await text(m, '#drawerTitle')} ${await text(m, '#drawerBody')}`;
  check(/Kurze Anleitung/.test(guide) && ['Start', 'Depot', 'Ideen', 'Geld'].every(w => guide.includes(w)), '„Kurze Anleitung“ erklärt die vier Bereiche');
  await m.keyboard.press('Escape'); await m.waitForTimeout(500);
  await tap(m, '[data-welcome-done]'); await m.waitForTimeout(400);
  const tiles = await m.$$eval('.start-tile b', l => l.map(e => e.textContent));
  check(!(await m.$('.welcome')) && tiles.join('|') === 'Aktie prüfen|Ausgabe|Kursalarm|Erinnerung', `„Alles klar, ausblenden“: Willkommen weg, Schnellstart da (${tiles.join(', ')})`);
  await m.reload({ waitUntil: 'load' }); await m.waitForTimeout(1000);
  check(!(await m.$('.welcome')) && !!(await m.$('.start-tiles')), 'bleibt nach dem Neuladen so');
  await tap(m, '.start-tile[href="#erinnerungen"]'); await m.waitForTimeout(900);
  check(await m.evaluate(() => location.hash === '#erinnerungen' && !document.getElementById('watchlist').hidden && document.getElementById('erinnerungen').getBoundingClientRect().top < innerHeight * .75), 'Kachel „Erinnerung“ führt zur Karte auf der Watchlist');
  // Hinweis antippen schließt ihn
  await m.evaluate(() => toast('Test', 'Antippen schließt mich', 9000)); await m.waitForTimeout(100);
  await m.click('#toasts .toast'); await m.waitForTimeout(350);   // blendet kurz aus
  check(!(await m.$('#toasts .toast')), 'Hinweis antippen: sofort geschlossen');

  // 2) Leiste unten; ein ganz ausgeblendeter Bereich macht Platz; bestehender Nutzer ohne Willkommen
  const bar = p => p.$$eval('.bottomnav button', l => l.map(e => e.dataset.go).join());
  check(await bar(m) === 'home,depot,ideas,geld' && !!(await m.$('.bottomnav .nav-mid')), `Leiste unten: vier Bereiche, Platz für Mia in der Mitte (${await bar(m)})`);
  const u = await page({ width: 390, height: 844 }, { 'dtd-portfolio': [{ id: 'a', sym: 'NVDA', buy: 150, qty: 10 }, { id: 'b', sym: 'KO', buy: 60, qty: 2 }], 'dtd-layout': { v: 2, hide: ['ideen', 'suchen', 'markt', 'wissen'] } }, '2026-11-16T09:00:00Z');
  check(await bar(u) === 'home,depot,geld', `alle Seiten von „Ideen“ ausgeblendet: Der Bereich fehlt in der Leiste (${await bar(u)})`);
  const uTiles = await u.$$eval('.start-tile b', l => l.map(e => e.textContent).join('|'));
  check(!(await u.$('.welcome')) && /NVIDIA|Aktien/.test(await text(u, '#ovSmart [data-home="depot"]')) && uTiles === 'Ausgabe|Kursalarm|Erinnerung', `bestehender Nutzer: kein Willkommen, Depot oben, Ausgeblendetes fehlt auch bei den Kacheln (${uTiles})`);
  check(await text(u, '#ovGreeting') === 'Guten Morgen', 'vormittags „Guten Morgen“');

  // 3) Computer: Kacheln in einer Reihe, Leiste unten unsichtbar
  // mit Haushaltsbuch steht die Schnelleingabe schon oben – an die Stelle der „Ausgabe“ treten die Kaufideen
  const today = new Date().toISOString().slice(0, 10);
  const d = await page({ width: 1280, height: 900 }, { 'dtd-portfolio': [{ id: 'a', sym: 'NVDA', buy: 150, qty: 10 }], 'dtd-budget': { v: 2, limits: {}, goals: [], fix: [], items: [{ id: 'btest0001', d: today, t: 'in', a: 2000, c: 'gehalt', n: 'Gehalt' }, { id: 'btest0002', d: today, t: 'out', a: 45, c: 'food', n: 'Billa' }] } });
  const names = await d.$$eval('.start-tile b', l => l.map(e => e.textContent).join('|'));
  check(names === 'Aktie prüfen|Kaufideen|Kursalarm|Erinnerung' && !!(await d.$('#hgLine')), `mit Haushaltsbuch: Schnelleingabe oben, Kachel „Kaufideen“ (${names})`);
  const row = await d.$$eval('.start-tile', l => l.map(e => Math.round(e.getBoundingClientRect().top)));
  check(row.length === 4 && new Set(row).size === 1 && await d.$eval('.bottomnav', e => getComputedStyle(e).display === 'none'), `Computer: vier Kacheln in einer Reihe (${row.join(', ')})`);

  check(!errs.length, `Keine Skriptfehler${errs.length ? ': ' + [...new Set(errs)].join(' | ') : ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

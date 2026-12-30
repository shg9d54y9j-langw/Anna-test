// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// „Neu in RojkoMoney“: Karte, Links springen richtig, „Gelesen“ blendet aus und bleibt aus. node test-neu.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { allOpen, openRows, tap, text } = require('./helpers');
// Testdaten: feste Dateien in tests/browser/fixtures, abgeleitete aus make-fixtures.mjs (FIXTURES_TMP)
const FX = { 'stocks-2053.json': 'stocks.json', 'fund-cty.json': 'fund.json', 'swing-2053.json': 'swing.json', 'fund-earn.json': 'fund-earn.json' };
const fx = n => (FX[n] ? path.join(__dirname, 'fixtures', FX[n]) : path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', n));

(async () => {
  const [port, out] = process.argv.slice(2);
  const stocks = fs.readFileSync(fx('stocks-2053.json'), 'utf8'), swing = fs.readFileSync(fx('swing-2053.json'), 'utf8'), fund = fs.readFileSync(fx('fund-cty.json'), 'utf8');
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await allOpen(p);
  await p.addInitScript(() => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('dtd-portfolio', JSON.stringify([{ id: 'a', sym: 'NVDA', buy: 150, qty: 10 }, { id: 'b', sym: 'KO', buy: 60, qty: 10 }])); } });
  await p.route('**/stock-data/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
  await p.route('**/stock-data/swing.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: swing }));
  await p.route('**/fund-data/fund.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: fund }));
  await p.route(/tradingview|finnhub\.io|news-data|note-track/, r => r.abort());
  await p.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' });
  await p.waitForSelector('#ovSmart .whatsnew', { timeout: 15000 }).catch(() => null);
  const fresh = await p.$$eval('#ovSmart .whatsnew > .wn-list > li b', l => l.map(x => x.textContent)), hint = await text(p, '#ovSmart .whatsnew .card-head');
  const rest = await p.$$eval('#ovSmart .whatsnew details.more li', l => l.length);
  check(fresh.length === 3 && rest === 7 && /10 Neuerungen/.test(hint), `Startseite: drei sofort sichtbar, höchstens zehn als neu gezählt (${hint}: ${fresh.join(', ')})`);
  const order = await p.$eval('#ovSmart', e => [...e.children].map(c => c.dataset.home));
  check(order[order.length - 1] === 'neu', `Karte steht ganz unten, das Eigene zuerst (${order.join()})`);
  try { await (await p.$('#ovSmart .whatsnew')).screenshot({ path: `${out}/neu-phone.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }
  // ganze Liste in den Einstellungen; jeder Link führt an ein vorhandenes Ziel
  const list = async () => { await p.evaluate(() => { location.hash = 'neues'; }); await p.waitForSelector('#neues .wn-list'); await p.waitForTimeout(350); };
  await list();
  const items = await p.$$eval('#neues .wn-list li b', l => l.map(x => x.textContent));
  check(items.length >= 15 && items.every(Boolean) && new Set(items).size === items.length && fresh.every(t => items.includes(t)), `Einstellungen: alle ${items.length} Neuerungen`);
  const targets = [...new Set(await p.$$eval('#neues a[href^="#"]', l => l.map(a => a.getAttribute('href'))))];
  check(targets.length >= 12, `${targets.length} Sprungziele`);
  for (const href of targets) {
    await list();
    await tap(p, `#neues a[href="${href}"]`);
    await p.waitForTimeout(1300);
    const [id, sym] = href.slice(1).split('/');   // „#aktie/SXR8.DE“: die Seite dieses Werts
    const st = await p.evaluate(id => { const el = document.getElementById(id); const v = [...document.querySelectorAll('.view')].find(x => !x.hidden); return { ok: !!el && !!v && (el === v || v.contains(el)), view: v && v.id, top: el ? Math.round(el.getBoundingClientRect().top) : null }; }, id);
    const right = !sym || (await text(p, '.stock-head')).includes(sym);
    check(st.ok && right && (st.top === null || st.top < 400), `${href} → Seite ${st.view}, Ziel oben bei ${st.top}px`);
  }
  // Einträge mit eigener Aktion: öffnen Fenster, Mia oder die Schnellsuche
  const ACTS = { plan: /Monat planen/, import: /Einlesen/, guide: /Kurze Anleitung/, layout: /Startseite und Bereiche/, account: /Konto|teilen/i, status: /Datenstand/ };
  for (const [act, want] of Object.entries(ACTS)) {
    await list(); await tap(p, `#neues [data-wn-act="${act}"]`); await p.waitForTimeout(450);
    const t = await p.evaluate(() => (document.getElementById('drawer').hidden ? '' : document.getElementById('drawerTitle').textContent));
    check(want.test(t), `Aktion „${act}“ öffnet „${t}“`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(450);
  }
  // Rückblick: ohne Einträge gibt es die Karte noch nicht, dann führt der Tipp ins Haushaltsbuch
  await list(); await tap(p, '#neues [data-wn-act="review"]'); await p.waitForTimeout(500);
  check(await p.evaluate(() => location.hash === '#budget' && !document.getElementById('budget').hidden) && /ab drei Einträgen/.test(await p.evaluate(() => document.body.innerText)), 'Rückblick ohne Einträge: Haushaltsbuch und ein Hinweis');
  await p.evaluate(() => window.DTD.budget.addMany([1, 2, 3].map(d => ({ d: window.DTD.budget.plusDays(window.DTD.budget.today(), -d), t: 'out', a: 10 + d, c: 'food', n: 'Billa' }))));
  await list(); await tap(p, '#neues [data-wn-act="review"]'); await p.waitForTimeout(1300);
  check(await p.evaluate(() => { const e = document.getElementById('bdMonate'), t = e && e.getBoundingClientRect().top; return t !== null && t > -5 && t < 400; }), 'mit Einträgen springt er zur Karte „Rückblick“');
  await list(); await tap(p, '#neues [data-wn-act="search"]'); await p.waitForTimeout(250);
  check(await p.evaluate(() => document.activeElement && document.activeElement.id === 'qsInput'), 'Schnellsuche öffnet sich mit Fokus');
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  await list(); await tap(p, '#neues [data-wn-act="mia"]'); await p.waitForTimeout(700);
  check(await p.evaluate(() => { const m = document.getElementById('mia'); return !!m && !m.hidden; }), 'Eintrag zu Mia öffnet das Gespräch');
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await p.evaluate(() => { location.hash = 'home'; }); await p.waitForSelector('#ovSmart .whatsnew'); await p.waitForTimeout(500);
  // Gelesen: weg und bleibt weg
  await tap(p, '#ovSmart .whatsnew [data-wn-done]'); await p.waitForTimeout(300);
  check(!(await p.$('#ovSmart .whatsnew')), 'Nach „Gelesen“ ausgeblendet');
  await p.reload(); await p.waitForSelector('#ovSmart .card', { timeout: 15000 }); await p.waitForTimeout(500);
  check(!(await p.$('#ovSmart .whatsnew')), 'Bleibt nach dem Neuladen ausgeblendet');
  await list();
  check((await p.$$eval('#neues .wn-list li', l => l.length)) === items.length, 'die ganze Liste bleibt in den Einstellungen');
  const ov = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check(ov[0] <= ov[1], `Kein seitliches Scrollen (${ov[0]} ≤ ${ov[1]})`);
  check(!errs.length, `Keine Skriptfehler${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

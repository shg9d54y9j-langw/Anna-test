// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Schritt 3: Hinweise zu den eigenen Aktien (Seite „Watchlist“, Zahl am Menü nur für Neues) und persönliche Startseite – node check-step3.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { allOpen } = require('./helpers');
// Testdaten: feste Dateien in tests/browser/fixtures, abgeleitete aus make-fixtures.mjs (FIXTURES_TMP)
const FX = { 'stocks-2053.json': 'stocks.json', 'fund-cty.json': 'fund.json', 'swing-2053.json': 'swing.json', 'fund-earn.json': 'fund-earn.json' };
const fx = n => (FX[n] ? path.join(__dirname, 'fixtures', FX[n]) : path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', n));

(async () => {
  const [port, out] = process.argv.slice(2);
  // Testdaten: Kreuzungen und Termine gezielt auslösen
  const st = JSON.parse(fs.readFileSync(fx('stocks-2053.json'), 'utf8'));
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const set = (sym, f) => { const x = st.items.find(y => y.sym === sym); f(x); };
  set('NVDA', x => { x.d200 = -0.4; x.chg1d = -3; });               // fällt unter den 200er (Depot)
  set('TSLA', x => { x.d200 = 0.3; x.chg1d = 2; });                 // steigt über den 200er (Watchlist)
  set('AMD', x => { x.earn = { date: day(1), hour: 'amc', eps: 1.2 }; });   // Zahlen morgen (Depot)
  set('MU', x => { x.chg1d = -6.2; });                              // große Bewegung (Watchlist)
  const stocks = JSON.stringify(st), swing = fs.readFileSync(fx('swing-2053.json'), 'utf8'), fund = fs.readFileSync(fx('fund-cty.json'), 'utf8');
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(msg); };
  for (const [name, vp] of [['desk', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }], ['small', { width: 360, height: 740 }]]) {
    const ctx = await b.newContext({ viewport: vp, timezoneId: 'Europe/Vienna', locale: 'de-AT' });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(`${name}: ${e.message}`));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(`${name} console: ${m.text()}`); });
    await allOpen(p);
    await p.addInitScript(() => {
      if (localStorage.getItem('seeded')) return;
      localStorage.setItem('seeded', '1');
      localStorage.setItem('dtd-portfolio', JSON.stringify([{ id: 'p1', sym: 'NVDA', buy: 150, qty: 10 }, { id: 'p2', sym: 'AMD', buy: 120, qty: 5 }]));
      localStorage.setItem('dtd-watch', JSON.stringify(['TSLA', 'MU']));
    });
    await p.route('**/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
    await p.route('**/swing.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: swing }));
    await p.route('**/fund-data/fund.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: fund }));
    await p.route(/tradingview|finnhub\.io/, r => r.abort());
    const badge = () => p.evaluate(() => { const b = document.querySelector('#tab-watchlist .new'); return b && !b.hidden ? +b.textContent : 0; });
    await p.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' });
    await p.waitForSelector('#ovSmart .w-list .w-row', { timeout: 15000 });
    await p.waitForFunction(() => { const b = document.querySelector('#tab-watchlist .new'); return b && !b.hidden; }, null, { timeout: 8000 }).catch(() => {});
    const home = await p.evaluate(() => ({
      depot: (document.querySelector('#ovSmart .pf-total') || {}).innerText,
      watch: [...document.querySelectorAll('#ovSmart .w-list .w-row')].map(r => r.dataset.sym),
      dates: [...document.querySelectorAll('#ovSmart [data-fold="homeDates"] .al-row')].map(r => r.innerText.replace(/\s+/g, ' ').slice(0, 70)),
      header: document.querySelector('.appbar').offsetHeight,
      contentTop: Math.round(document.getElementById('ovSmart').getBoundingClientRect().top),
    }));
    const before = await badge();
    if (name === 'desk') { console.log(`  Depot: ${home.depot && home.depot.replace(/\s+/g, ' ')}`); console.log(`  Watchlist: ${home.watch}`); console.log(`  Termine: ${JSON.stringify(home.dates)}`); }
    console.log(`${name} Kopfzeile ${home.header}px · Inhalt beginnt bei ${home.contentTop}px`);
    check(home.watch.join() === 'TSLA,MU' && home.dates.some(d => /AMD/.test(d)), `${name}: Startseite ${JSON.stringify({ w: home.watch, d: home.dates })}`);
    if (name !== 'desk') check(home.header <= 110, `${name}: Kopfzeile ${home.header}px`);
    const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    check(w[0] <= w[1], `${name}: Startseite zu breit ${w}`);
    try { if (name !== 'small') { await p.screenshot({ path: `${out}/${name}-home.png` }); await p.screenshot({ path: `${out}/${name}-home-full.png`, fullPage: true }); } } catch { /* Bildschirmfoto nur zur Ansicht */ }
    // Hinweise: eigene Seite, die Zahl am Menü zählt nur Ungelesenes und verschwindet nach dem Lesen
    await p.evaluate(() => { location.hash = 'hinweise'; });
    await p.waitForSelector('#hinweise .al-row', { timeout: 15000 });
    const look = () => p.evaluate(() => [...document.querySelectorAll('#hinweise > .al-list .al-row')].map(r => r.innerText.replace(/\s+/g, ' ').slice(0, 90)));
    const alerts = await look();
    console.log(`${name} Hinweise (${before} neu): ${JSON.stringify(alerts)}`);
    const has = re => alerts.some(a => re.test(a));
    check(has(/^NVIDIA NVDA.*fällt unter den 200/) && has(/^Tesla.*steigt über den 200/) && has(/^AMD.*morgen Quartalszahlen/) && has(/^Micron.*−6,2 %/), `${name}: Hinweise ${JSON.stringify(alerts)}`);
    check(/^NVIDIA/.test(alerts[0]), `${name}: wichtigster Hinweis zuerst? ${alerts[0]}`);
    check(before >= 3, `${name}: Zahl am Menü ${before}`);
    await p.waitForTimeout(2600);
    check(await badge() === 0, `${name}: nach dem Lesen steht noch ${await badge()} am Menü`);
    // Hinweis-Typ abschalten
    await p.click('#hinweise .sa-set summary'); await p.click('#hinweise [data-smart="ma200"]'); await p.waitForTimeout(300);
    const after = await p.$$eval('#hinweise > .al-list .al-row', r => r.map(x => x.innerText.replace(/\s+/g, ' ').slice(0, 40)));
    check(!after.some(a => /200-Tage/.test(a)), `${name}: abgeschalteter Typ noch sichtbar ${JSON.stringify(after)}`);
    await p.click('#hinweise [data-smart="ma200"]'); await p.waitForTimeout(200);
    // Termine-Link zum Kalender
    await p.evaluate(() => { location.hash = 'home'; }); await p.waitForTimeout(500);
    await p.click('#ovSmart a[href="#kalender"]'); await p.waitForTimeout(1500);
    const kal = await p.evaluate(() => ({ v: [...document.querySelectorAll('.view')].filter(v => !v.hidden).map(v => v.id).join(), top: document.getElementById('kalender') ? Math.round(document.getElementById('kalender').getBoundingClientRect().top) : null }));
    check(kal.v === 'markt' && kal.top !== null && kal.top < 250, `${name}: Kalender-Link ${JSON.stringify(kal)}`);
    await ctx.close();
  }
  console.log('JS-Fehler:', JSON.stringify(errs));
  console.log(fails.length ? `FEHLER (${fails.length}):\n - ${fails.join('\n - ')}` : 'Alle Prüfungen bestanden.');
  await b.close();
})();

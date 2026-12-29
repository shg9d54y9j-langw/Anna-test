// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Bedienung: Karten sind zugeklappt und öffnen auf Tipp (Tastatur und Vorlesen: aria-expanded), Sprungziele öffnen ihre Karte, der
// Zustand bleibt beim Wechseln; Leiste unten mit Mia in der Mitte, langer Druck hört sofort zu; Fenster und Mia nach unten ziehen
// zum Schließen (kurzes Ziehen schließt nicht); Kopfzeile macht beim Lesen Platz; „Mehr“ mit Kacheln; Feiertage an Xetra und NYSE;
// nirgends läuft etwas seitlich über (fünf Breiten, alles aufgeklappt); mit „Bewegung reduzieren“ bewegt sich nichts.
// node test-ui.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, speech, text, allOpen, showBots, openRows } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');
const swing = fs.readFileSync(path.join(__dirname, 'fixtures', 'swing.json'), 'utf8');
const fund = fs.readFileSync(path.join(__dirname, 'fixtures', 'fund.json'), 'utf8');
const fx = fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', 'fx.json'), 'utf8');
const FILES = { 'stock-data/stocks.json': stocks, 'stock-data/swing.json': swing, 'fund-data/fund.json': fund, 'fx-data/fx.json': fx };
// erfundenes Depot
const SEED = { 'dtd-welcome': '1', 'dtd-swipe-hint': 'true', 'dtd-portfolio': [{ id: 'a', sym: 'NVDA', buy: 120, qty: 6 }, { id: 'b', sym: 'KO', buy: 60, qty: 10 }], 'dtd-watch': ['AMZN', 'META'], 'dtd-wn-seen': 'x',
  'dtd-budget': { v: 2, items: [{ id: 'b1', d: '2026-12-01', t: 'in', a: 2000, c: 'gehalt', n: 'Gehalt' }, { id: 'b2', d: '2026-12-03', t: 'out', a: 45, c: 'food', n: 'Billa' }], limits: {}, goals: [], fix: [], rules: {}, nofix: [] } };

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const context = async (o, { open = false, bots = false, time = null } = {}) => {
    const ctx = await b.newContext({ locale: 'de-AT', timezoneId: 'Europe/Vienna', ...o });
    ctx.setDefaultTimeout(10000);
    await offline(ctx, FILES); await speech(ctx);
    if (open) await allOpen(ctx);
    if (bots) await showBots(ctx);
    if (time) await ctx.clock.setFixedTime(new Date(time));
    await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }, SEED);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    return { ctx, p };
  };
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

  async function bedienung() {
    const { ctx, p } = await context(phone);
    await p.goto(`http://localhost:${port}/#portfolio`, { waitUntil: 'load' }); await p.waitForTimeout(1300);
    // Karten
    const f0 = await p.evaluate(() => { const c = [...document.querySelectorAll('#portfolio [data-fold]')].filter(e => e.offsetParent); return { n: c.length, shut: c.filter(e => e.classList.contains('is-folded')).length, aria: c.every(e => e.querySelector('.fold-btn').getAttribute('aria-expanded') === String(!e.classList.contains('is-folded'))) }; });
    check(f0.n >= 5 && f0.shut === f0.n && f0.aria, `Depot: Karten zuerst zugeklappt (${f0.shut} von ${f0.n})`);
    const btn = p.locator('[data-fold="pfRisk"] .fold-btn');
    await btn.evaluate(e => e.scrollIntoView({ block: 'center' })); await btn.tap(); await p.waitForTimeout(600);
    const open1 = await p.evaluate(() => { const c = document.querySelector('[data-fold="pfRisk"]'); return { on: !c.classList.contains('is-folded'), aria: c.querySelector('.fold-btn').getAttribute('aria-expanded'), body: c.children[1].getBoundingClientRect().height > 20 }; });
    check(open1.on && open1.aria === 'true' && open1.body, 'Antippen öffnet die Karte');
    await p.evaluate(() => { location.hash = 'markt'; }); await p.waitForTimeout(500); await p.evaluate(() => { location.hash = 'portfolio'; }); await p.waitForTimeout(500);
    check(await p.evaluate(() => !document.querySelector('[data-fold="pfRisk"]').classList.contains('is-folded')), 'bleibt offen nach dem Seitenwechsel');
    await btn.evaluate(e => { e.focus(); }); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    check(await p.evaluate(() => document.querySelector('[data-fold="pfRisk"]').classList.contains('is-folded')), 'mit der Tastatur wieder zu');
    // Sprungziele
    for (const [h, key] of [['pfTax', 'pfTax'], ['sparplan', 'sparplan'], ['bdFix', 'bdFix'], ['alarme', 'alarme']]) {
      await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(900);
      const j = await p.evaluate(([id, k]) => { const c = document.querySelector(`[data-fold="${k}"]`), r = c && c.getBoundingClientRect(); return { open: !!c && !c.classList.contains('is-folded'), seen: !!r && r.top < innerHeight * .75 && r.bottom > 60 }; }, [h, key]);
      check(j.open && j.seen, `Link #${h} öffnet und zeigt die Karte (${JSON.stringify(j)})`);
    }
    // Leiste, „Mehr“
    const bar = await p.evaluate(() => ({ names: [...document.querySelectorAll('.bottomnav button > span:not(.badge)')].map(e => e.textContent.trim()), h: Math.min(...[...document.querySelectorAll('.bottomnav button')].map(e => e.getBoundingClientRect().height)), mid: !!document.querySelector('.bottomnav .nav-mid') }));
    check(bar.names.join() === 'Start,Depot,Markt,Mehr' && bar.mid && bar.h >= 44, `Leiste: ${bar.names.join(', ')}, Mia in der Mitte, Knöpfe ${Math.round(bar.h)} px hoch`);
    await p.tap('.bottomnav [data-more]'); await p.waitForTimeout(500);
    const tiles = await p.$$eval('.navtiles .navtile b', l => l.map(e => e.textContent));
    check(tiles.join() === 'Vermögen,Haushalt,Rechner,Aktien-Check,Werkzeuge,Ideen', `„Mehr“: ${tiles.join(', ')}`);
    await p.tap('.navtile[data-hash="budget"]'); await p.waitForTimeout(700);
    check(await p.evaluate(() => location.hash === '#budget' && !document.getElementById('budget').hidden && document.getElementById('drawer').hidden), 'Kachel „Haushalt“ öffnet das Haushaltsbuch');
    // Ziehen zum Schließen
    const cdp = await ctx.newCDPSession(p);
    const touch = (t, x, y) => cdp.send('Input.dispatchTouchEvent', { type: t, touchPoints: t === 'touchEnd' ? [] : [{ x, y }] });
    const drag = async (x, y0, y1) => { await touch('touchStart', x, y0); for (let i = 1; i <= 8; i++) { await touch('touchMove', x, y0 + (y1 - y0) * i / 8); await p.waitForTimeout(16); } await touch('touchEnd'); };
    const hid = id => p.evaluate(i => document.getElementById(i).hidden, id);
    await p.tap('.bottomnav [data-more]'); await p.waitForTimeout(550);
    const y = await p.evaluate(() => { const r = document.querySelector('#drawer .drawer-panel, #drawer > *').getBoundingClientRect(); return Math.max(8, r.top) + 24; });
    await drag(195, y, y + 45); await p.waitForTimeout(500); const still = !(await hid('drawer'));
    await drag(195, y, y + 330); await p.waitForTimeout(600);
    check(still && await hid('drawer'), 'Fenster: kurz gezogen bleibt offen, weit gezogen schließt');
    await p.evaluate(() => document.querySelector('.mia-fab').click()); await p.waitForTimeout(800);
    await drag(195, 200, 235); await p.waitForTimeout(500); const miaStill = !(await hid('mia'));
    await drag(195, 200, 560); await p.waitForTimeout(700);
    check(miaStill && await hid('mia') && !(await p.isVisible('#mia')), 'Mia: kurz gezogen bleibt offen, weit gezogen schließt');
    // langer Druck auf Mia: sie hört sofort zu
    const f = await p.evaluate(() => { const r = document.querySelector('.mia-fab').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await touch('touchStart', f[0], f[1]); await p.waitForTimeout(620); await touch('touchEnd'); await p.waitForTimeout(600);
    check(await p.evaluate(() => !document.getElementById('mia').hidden && document.getElementById('mia').dataset.state === 'listening' && !!(window.__rec && window.__rec.started)), 'langer Druck auf Mia: Fenster offen und sie hört zu');
    await p.evaluate(() => { if (window.__rec) window.__rec.abort(); document.querySelector('[data-mia="close"]').click(); }); await p.waitForTimeout(600);
    // Kopfzeile
    await p.evaluate(() => { location.hash = 'portfolio'; window.DTD.folds.setAll(true); }); await p.waitForTimeout(700);
    await drag(195, 640, 240); await p.waitForTimeout(450); const away = await p.evaluate(() => document.querySelector('.appbar').getBoundingClientRect().bottom <= 1);
    await drag(195, 300, 420); await p.waitForTimeout(450); const back = await p.evaluate(() => document.querySelector('.appbar').getBoundingClientRect().top >= -1);
    check(away && back, 'Kopfzeile macht beim Lesen Platz und kommt beim Zurückwischen');
    await ctx.close();
  }

  // Feiertage und kurze Handelstage: 1. Jänner beide zu, 26. November 2026 (Thanksgiving) nur New York zu
  async function boersen() {
    for (const [time, xetra, nyse] of [['2027-01-01T15:00:00Z', 'zu', 'zu'], ['2026-11-26T15:00:00Z', 'offen', 'zu'], ['2026-12-29T15:00:00Z', 'offen', 'offen']]) {
      const { ctx, p } = await context({ viewport: { width: 1280, height: 800 } }, { time });
      await p.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' }); await p.waitForTimeout(700);
      const t = await text(p, '.appbar');
      check(new RegExp(`Xetra ${xetra}`).test(t) && new RegExp(`NYSE ${nyse}`).test(t), `${time.slice(0, 10)}: Xetra ${xetra}, NYSE ${nyse} (${t.replace(/.*(Xetra.*?NYSE \S+).*/, '$1')})`);
      await ctx.close();
    }
  }

  // Alles aufgeklappt, alle Bereiche: nichts läuft seitlich über
  async function breite(widths) {
    for (const [w, h, dev] of widths) {
      const { ctx, p } = await context({ viewport: { width: w, height: h }, isMobile: dev, hasTouch: dev }, { open: true, bots: true });
      await p.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' }); await p.waitForTimeout(1300);
      const bad = [];
      const views = await p.$$eval('#views > .view', l => l.map(v => v.id));
      for (const v of views) {
        if (v === 'aktie') await p.evaluate(() => window.DTD.openStock('AMZN')); else await p.evaluate(x => { location.hash = x; }, v);
        await p.waitForTimeout(450); await openRows(p, `#${v}`); await p.waitForTimeout(150);
        const o = await p.evaluate(id => {
          const over = document.documentElement.scrollWidth - innerWidth;
          if (over <= 1) return '';
          const e = [...document.querySelectorAll(`#${id} *`)].find(x => { const r = x.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !x.closest('.table-wrap, .wrap-seg, .subnav, .viewswitch, .hm, svg'); });
          return `${id}: ${over} px (${e ? `${e.tagName}.${String(e.className.baseVal ?? e.className).split(' ')[0]}` : '?'})`;
        }, v);
        if (o) bad.push(o);
      }
      check(!bad.length, `${w} px: ${views.length} Bereiche ohne seitliches Überlaufen${bad.length ? ` – ${bad.join(', ')}` : ''}`);
      if (w === 390) await p.screenshot({ path: path.join(out, 'ui-390.png') });
      await ctx.close();
    }
  }

  async function ruhig() {
    const { ctx, p } = await context({ ...phone, reducedMotion: 'reduce' });
    await p.goto(`http://localhost:${port}/#home`, { waitUntil: 'load' }); await p.waitForTimeout(900);
    const moving = [];
    for (const v of ['portfolio', 'vermoegen', 'budget', 'markt', 'home']) {
      await p.evaluate(x => { location.hash = x; }, v); await p.waitForTimeout(60);
      moving.push(...await p.evaluate(x => document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.getComputedTiming().duration > 20).map(a => `${x}: ${a.animationName || a.transitionProperty}`), v));
    }
    await p.evaluate(() => document.querySelector('.mia-fab').click()); await p.waitForTimeout(120);
    moving.push(...await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.getComputedTiming().duration > 20).map(a => `Mia: ${a.animationName || a.transitionProperty}`)));
    check(!moving.length, `„Bewegung reduzieren“: nichts bewegt sich${moving.length ? ` – ${[...new Set(moving)].join(', ')}` : ''}`);
    await ctx.close();
  }

  await Promise.all([bedienung(), (async () => { await boersen(); await ruhig(); })(), breite([[360, 740, true], [390, 844, true], [768, 1024, true]]), breite([[1024, 768, false], [1440, 900, false]])]);
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

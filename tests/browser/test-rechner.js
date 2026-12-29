// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Rechner-Seite (Nettovermögen mit Verlauf, Verkauf mit KESt, Nachkauf, Dividenden, Kaufentscheidung, Kredit, Währung), Zeitmaschine und was
// Mia daraus macht. Alle Beträge sind erfunden und werden hier nachgerechnet; nichts davon verlässt den Browser.
// Aufruf: node test-rechner.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, text, tellMia, tap } = require('./helpers');
const fix = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8'), tmp = n => fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', n), 'utf8');
const FUND = JSON.parse(fix('fund.json')); FUND.items.NVDA = { ...FUND.items.NVDA, div: 0.5, cty: 'US' };
const FILES = { 'stock-data/stocks.json': fix('stocks.json'), 'fund-data/fund.json': JSON.stringify(FUND), 'fx-data/fx.json': tmp('fx.json') };
const ST = JSON.parse(FILES['stock-data/stocks.json']).items, FX = JSON.parse(FILES['fx-data/fx.json']), usd = FX.rates.USD[FX.dates.length - 1], usdBuy = FX.rates.USD[FX.dates.findIndex(d => d >= '2026-01-02')];
const last = s => ST.find(x => x.sym === s).last, HIST = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'history.json'), 'utf8')).x;
const de = (v, d = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }), eur = (v, d = 0) => `${v < 0 ? '−' : ''}${de(Math.abs(v), d)} €`;

(async () => {
  const [port, out] = process.argv.slice(2), b = await chromium.launch(), errs = [], fails = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  // Depot: 10 NVDA zu 150 $ (gekauft am 2.1.2026), 4 SAP zu 200 €
  const nv = { v: 10 * last('NVDA') / usd, c: 10 * 150 / usdBuy }, sap = { v: 4 * last('SAP.DE'), c: 800 }, depot = nv.v + sap.v;
  const book = ['2026-10', '2026-11'].flatMap(m => [[2, 700], [9, 250], [16, 120], [23, 130]].map(([d, a], i) => ({ id: `e${m.slice(5)}${i}aa`, t: 'out', a, c: 'food', d: `${m}-${String(d).padStart(2, '0')}`, n: 'Test' })));
  const SEED = { 'dtd-portfolio': [{ id: 'a', sym: 'NVDA', buy: 150, qty: 10, date: '2026-01-02' }, { id: 'b', sym: 'SAP.DE', buy: 200, qty: 4 }], 'dtd-budget': { v: 2, items: book, limits: {}, goals: [], fix: [], rules: {} }, 'dtd-net': { v: 1, items: [], hist: { '2026-11': 1000 } }, 'dtd-mia': { speak: false }, 'dtd-folds': { all: true } };

  await Promise.all([['Computer', { width: 1280, height: 900 }], ['Handy', { width: 390, height: 844 }]].map(async ([name, vp]) => {
    const ctx = await b.newContext({ viewport: vp, locale: 'de-AT', timezoneId: 'Europe/Vienna', serviceWorkers: 'block', reducedMotion: 'reduce' }), sent = await offline(ctx, FILES), p = await ctx.newPage();
    ctx.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(`${name}: ${e.message}`));
    await ctx.clock.setFixedTime(new Date('2026-12-14T10:00:00+01:00'));
    await p.addInitScript(s => { if (localStorage.getItem('dtd-portfolio')) return; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, SEED);
    const mem = k => p.evaluate(k => JSON.parse(localStorage.getItem(k)), k), say = (ok, msg) => check(ok, `${name}: ${msg}`);
    const type = async (sel, v) => { await p.fill(sel, v); await p.waitForTimeout(60); }, res = t => text(p, `[data-rc-out="${t}"]`), open = async t => { await p.evaluate(t => { location.hash = `#rc-${t}`; }, t); await p.waitForFunction(t => { const d = document.getElementById(`rc-${t}`); return d && d.open; }, t); };
    const add = async (k, n, a) => { if (!(await p.$eval('[data-keep="nwNeu"]', d => d.open))) await tap(p, '[data-keep="nwNeu"] > summary'); await p.selectOption('#nwK', k); await p.fill('#nwN', n); await p.fill('#nwA', a); await tap(p, '#nwForm button[type=submit]'); await p.waitForTimeout(150); };

    // ---------- Nettovermögen ----------
    await p.goto(`http://localhost:${port}/#netto`, { waitUntil: 'load' });   // steht ganz oben auf der Seite „Vermögen“
    await p.waitForFunction(() => /€/.test((document.querySelector('#nwBody .pf-total b') || {}).textContent || ''));
    say((await text(p, '#nwBody .pf-total')).includes(eur(depot)), `Nettovermögen beginnt mit dem Depot (${eur(depot)})`);
    await add('spar', 'Notgroschen', '1.800');                                     // „hatte ich schon vorher“ ist angehakt
    let N = await mem('dtd-net'), t = await text(p, '#nwBody');
    say(N.items.length === 1 && N.items[0].a === 1800 && N.hist['2026-11'] === 2800 && t.includes(eur(depot + 1800)), `Sparbuch eingetragen, auch für November gezählt (${JSON.stringify(N.hist)})`);
    say(t.includes(`Reserve reicht ${de(1800 / 1200, 1)} Monate`) && t.includes(`fehlen ${eur(1200 * 3 - 1800)}`), 'Reserve aus dem Haushaltsbuch: 1,5 Monate, 1.800 € fehlen');
    await add('kredit', '', '2.500,50'); t = await text(p, '#nwBody');
    const sum = depot + 1800 - 2500.5;
    say(t.includes(`Das gehört Ihnen ${eur(sum)}`) && t.includes(`nach ${eur(2500.5)} Schulden`), `Kredit abgezogen: ${eur(sum)}`);
    await p.waitForSelector('#nwHist svg'); const lab = await p.$eval('#nwLab', e => e.textContent); await p.focus('#nwHist .hit'); await p.keyboard.press('ArrowLeft');
    say(/Dez/.test(lab) && /Nov/.test(await p.$eval('#nwLab', e => e.textContent)), 'Verlauf: Monat mit den Pfeiltasten wählen');
    const id = (await mem('dtd-net')).items[0].id;
    await tap(p, `[data-keep="nw-${id}"] > summary`); await p.fill(`[data-net-set="${id}"] input`, '4.000'); await p.press(`[data-net-set="${id}"] input`, 'Enter'); await p.waitForTimeout(150);
    say((await mem('dtd-net')).items[0].a === 4000 && (await text(p, '#nwBody .pf-total')).includes(eur(sum + 2200)), 'Stand geändert, Summe folgt');
    await tap(p, `[data-keep="nw-${id}"] > summary`); await tap(p, `[data-net-del="${id}"]`); await p.waitForTimeout(150);
    say((await mem('dtd-net')).items.length === 1, 'Posten gelöscht');
    try { await p.screenshot({ path: `${out}/rechner-netto-${name}.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }

    // ---------- Rund ums Depot ----------
    await open('verkauf');
    const s0 = await res('verkauf'), g0 = nv.v - nv.c;
    say(s0.includes(`Das bleibt Ihnen ${eur(nv.v - 1 - Math.max(0, g0) * 0.275)}`), `alles verkaufen: ${s0.slice(0, 120)}`);
    await type('[data-rc="verkauf.q1"]', '4'); await type('[data-rc="verkauf.p1"]', '200'); await type('[data-rc="verkauf.fee"]', '0,99');
    const g1 = 4 * (200 - nv.c / 10), s1 = await res('verkauf');
    say(s1.includes(`Das bleibt Ihnen ${eur(800 - 0.99 - g1 * 0.275)}`) && s1.includes(`KESt 27,5 % −${eur(g1 * 0.275)}`) && s1.includes(`Gebühr −0,99 €`), `4 Stück zu 200 €: ${s1.slice(0, 130)}`);
    await p.selectOption('[data-rc-sym="verkauf"]', 'SAP.DE'); await type('[data-rc="verkauf.p1"]', '150');
    say(/Verlust −200 €/.test(await res('verkauf')) && /KESt 27,5 % 0 €/.test(await res('verkauf')) && /Ins nächste Jahr mitnehmen geht nicht/.test(await res('verkauf')), 'Verlust: keine Steuer, Hinweis auf das Kalenderjahr');
    await open('nachkauf'); await type('[data-rc="nachkauf.add"]', '500');
    const q = 500 / (nv.v / 10), avg = (nv.c + 500) / (10 + q), r1 = await res('nachkauf');
    say(r1.includes(`Neuer Durchschnittskurs ${eur(avg, 2)}`) && r1.includes(`${de(nv.v / depot * 100)} % → ${de((nv.v + 500) / (depot + 500) * 100)} %`), `Nachkauf 500 €: ${r1.slice(0, 150)}`);
    await open('dividende'); await p.fill('[data-rc-y="SAP.DE"]', '1,5'); await p.press('[data-rc-y="SAP.DE"]', 'Tab'); await p.waitForTimeout(150);
    const dv = nv.v * 0.005, ds = sap.v * 0.015, d1 = await res('dividende');
    say(d1.includes(`Erwartet im Jahr ${eur(dv + ds, 2)}`) && d1.includes(`nach Steuer etwa ${eur(dv * 0.725 + ds * 0.61125, 2)}`), `Dividenden: ${d1.slice(0, 120)}`);

    // ---------- Im Alltag ----------
    await open('kauf'); await type('[data-rc="kauf.a"]', '499'); await type('[data-rc="kauf.netto"]', '2.100'); await type('[data-rc="kauf.n"]', 'Kopfhörer <b>');
    const h = 499 / (2100 / (38.5 * 52 / 12)), k1 = await res('kauf');
    say(k1.includes(`Dafür arbeiten Sie ${de(h)} Stunden`) && k1.includes(`${de(h / 7.7, 1)} Arbeitstage`), `499 € bei 2.100 € netto: ${k1.slice(0, 90)}`);
    await tap(p, '[data-rc-do="remind"]'); await tap(p, '[data-rc-do="goal"]'); await p.waitForTimeout(150);
    const R = await mem('dtd-reminders'), G = (await mem('dtd-budget')).goals;
    say(R && R.items.length === 1 && R.items[0].d === '2027-01-13' && /Kopfhörer/.test(R.items[0].t) && G.length === 1 && G[0].goal === 499, `Erinnerung in 30 Tagen und Sparziel angelegt (${R && R.items[0].t})`);
    await open('kredit'); for (const [f, v] of [['a', '10000'], ['z', '6'], ['y', '5'], ['e', '40']]) await type(`[data-rc="kredit.${f}"]`, v);
    const pay = 10000 * 0.005 / (1 - 1.005 ** -60); let rest = 10000, zins = 0, m = 0; while (rest > 0.005) { const z = rest * 0.005; zins += z; rest = rest + z - Math.min(pay + 40, rest + z); m++; }
    const c1 = await res('kredit');
    say(c1.includes(`Rate im Monat ${eur(pay, 2)}`) && c1.includes(`Früher fertig ${60 - m} Monate`) && c1.includes(`Gesparte Zinsen ${eur(pay * 60 - 10000 - zins)}`), `Kredit: ${c1.slice(0, 200)}`);
    await open('kurs'); await type('[data-rc="kurs.a"]', '250'); const w1 = await res('kurs'); await tap(p, '[data-rc-do="swap"]'); const w2 = await res('kurs');
    say(w1.includes(`250 USD sind ${eur(250 / usd, 2)}`) && w2.includes(`250 EUR sind ${de(250 * usd, 2)} USD`), `Währung hin und zurück: ${w1.slice(0, 60)} | ${w2.slice(0, 60)}`);
    const all = await p.$eval('#rechnerBody', e => e.textContent), wide = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    say(!/NaN|undefined|Infinity|\[object/.test(all) && wide[0] <= wide[1], 'keine leeren Zahlen, kein seitliches Scrollen');
    await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#rc-kredit', { state: 'attached' }); await p.waitForTimeout(300);
    say((await p.$eval('[data-rc="kredit.e"]', e => e.value)) === '40' && (await p.$eval('[data-rc="kurs.a"]', e => e.value)) === '250', 'Eingaben bleiben nach dem Neuladen');

    // ---------- Zeitmaschine: schlechtester, bester und jüngster Start, Monat für Monat nachgerechnet ----------
    await p.evaluate(() => { location.hash = '#zeitmaschine'; }); await p.waitForSelector('#zmPath svg');
    const plan = await p.evaluate(() => window.DTD.sparplanGet()), months = plan.years * 12, end = s => { let v = plan.start; for (let i = 0; i < months; i++) v = (v + plan.rate) * HIST[s + i + 1] / HIST[s + i]; return v; }, E = Array.from({ length: HIST.length - months }, (_, s) => end(s)), when = s => new Date(Date.UTC(1871, s, 15)).toLocaleDateString('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const zt = async () => text(p, '#zmText'), lo = E.indexOf(Math.min(...E)), hi = E.indexOf(Math.max(...E)), z0 = await zt();
    say(z0.includes(`Start im ${when(E.length - 1)}`) && z0.includes(eur(E[E.length - 1])), `zuletzt möglicher Start: ${z0.slice(0, 90)}`);
    await tap(p, '[data-zm="worst"]'); await p.waitForTimeout(150); const z1 = await zt(); await tap(p, '[data-zm="best"]'); await p.waitForTimeout(150); const z2 = await zt();
    say(z1.includes(when(lo)) && z1.includes(eur(E[lo])) && z2.includes(when(hi)) && z2.includes(eur(E[hi])), `Pech ab ${when(lo)}: ${eur(E[lo])}, Glück ab ${when(hi)}: ${eur(E[hi])}`);
    await p.$eval('#zmAt', e => { e.value = '700'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(150);
    say((await zt()).includes(when(700)) && (await zt()).includes(eur(E[700])), `Regler: Start im ${when(700)}`);

    // ---------- Mia rechnet mit denselben Zahlen ----------
    await p.evaluate(() => window.DTD.openMia('')); await p.waitForSelector('#miaText'); await p.waitForTimeout(400);
    const a1 = await tellMia(p, 'Auf dem Girokonto liegen 1.200 Euro'), n1 = await mem('dtd-net');
    say(n1.items.some(i => i.k === 'konto' && i.a === 1200) && a1.includes(`Girokonto notiert mit 1.200 €. Ihnen gehören zusammen ${eur(depot - 2500.5 + 1200)}`), `Kontostand angesagt: ${a1.slice(0, 150)}`);
    await tellMia(p, 'Am Girokonto sind jetzt 900 Euro'); const n2 = await mem('dtd-net');
    say(n2.items.filter(i => i.k === 'konto').length === 1 && n2.items.find(i => i.k === 'konto').a === 900 && (await mem('dtd-budget')).items.length === book.length, 'neuer Stand ersetzt den alten, keine Buchung im Haushaltsbuch');
    for (const [say1, want] of [['Wie viel sind 100 Dollar in Euro?', `100 Dollar sind rund ${de(100 / usd, 2)} Euro`], ['Kredit 10.000 Euro, 5 Jahre, 6 Prozent', `${eur(pay, 2)} im Monat`], ['Was bleibt, wenn ich NVIDIA verkaufe?', `bleiben rund ${eur(nv.v - 1 - Math.max(0, g0) * 0.275)}`],
      ['Wie viel Dividende bekomme ich?', `voraussichtlich ${eur(dv + ds, 2)} im Jahr`], ['Was wäre, wenn ich vor 20 Jahren begonnen hätte?', `Vor 20 Jahren begonnen, mit ${eur(plan.rate)} im Monat`]]) { const a = await tellMia(p, say1); say(a.includes(want), `Mia, „${say1}“: ${a.slice(0, 130)}`); }
    // Knopf unter der Antwort führt zum Rechner, schon ausgefüllt
    await tellMia(p, 'Kredit 7.500 Euro, 3 Jahre, 5 Prozent');
    for (let i = 0; i < 4 && !(await p.isVisible('#mia .mia-ask [data-mia-go="rc-kredit"], #mia .mia-stage [data-mia-go="rc-kredit"]')); i++) { await p.click('#mia .mia-nav .next', { timeout: 1500 }).catch(() => null); await p.waitForTimeout(250); }
    await p.locator('#mia [data-mia-go="rc-kredit"]:visible').first().click({ timeout: 2000 }).catch(() => null); await p.waitForTimeout(700);
    say((await p.$eval('[data-rc="kredit.a"]', e => e.value).catch(() => '')) === '7.500' && await p.$eval('#rc-kredit', d => d.open), 'Mias Knopf öffnet den Kreditrechner mit ihren Zahlen');
    say(!sent.some(r => r.method !== 'GET') && !sent.some(r => /1200|7500|NVDA/.test(r.url)), 'nichts verlässt den Browser');
    await ctx.close();
  }));
  check(!errs.length, `Keine Skriptfehler${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK');
  process.exit(fails.length ? 1 : 0);
})();

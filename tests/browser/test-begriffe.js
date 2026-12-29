// Aufruf: node test-begriffe.js <Port> <Ausgabeordner>
// Mia erklärt Begriffe aus dem Lexikon der App („Was ist ein ETF?“), nennt eine Kennzahl zu einer Aktie („Wie hoch ist das KGV von
// Apple?“), beantwortet die Steuerfrage mit den Zahlen aus dem Journal und verwechselt nichts mit Fragen zum Depot. Alles ohne KI und
// ohne dass etwas den Browser verlässt. Beträge und Trades sind erfunden.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { offline, text, tellMia, tap } = require('./helpers');
const base = `http://localhost:${process.argv[2]}`, out = process.argv[3];
const fix = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8'), tmp = n => fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', n), 'utf8');
const FILES = { 'stock-data/stocks.json': fix('stocks.json'), 'fund-data/fund.json': fix('fund.json'), 'fx-data/fx.json': tmp('fx.json') };
const ST = JSON.parse(FILES['stock-data/stocks.json']).items, FUND = JSON.parse(FILES['fund-data/fund.json']).items;
const de = (v, d = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
(async () => {
  const b = await chromium.launch(), fails = [], errs = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  // Zwei abgeschlossene Trades in Euro: +300 € und −100 €, also 200 € Gewinn und 55 € Steuer
  const journal = [{ id: 'j1', ts: '2026-10-02T10:00:00Z', date: '02.10.', sym: 'KO', dir: 'Long', in: 50, out: 60, qty: 30, cur: 'EUR', note: '' }, { id: 'j2', ts: '2026-10-05T10:00:00Z', date: '05.10.', sym: 'AMD', dir: 'Long', in: 100, out: 90, qty: 10, cur: 'EUR', note: '' }];
  const run = async (name, vp, mia) => {
    const ctx = await b.newContext({ viewport: vp, locale: 'de-AT', timezoneId: 'Europe/Vienna', serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await ctx.newPage();
    ctx.setDefaultTimeout(10000); p.on('pageerror', e => errs.push(e.message));
    await ctx.clock.setFixedTime(new Date('2026-11-16T09:00:00Z'));
    const sent = await offline(ctx, FILES), du = mia.anrede === 'du';
    await p.addInitScript(([m, j]) => { if (localStorage.getItem('dtd-mia')) return; localStorage.setItem('dtd-mia', JSON.stringify(m)); localStorage.setItem('daytrade-journal-v1', JSON.stringify(j)); localStorage.setItem('dtd-portfolio', JSON.stringify([{ id: 'a', sym: 'NVDA', buy: 150, qty: 3 }, { id: 'b', sym: 'KO', buy: 60, qty: 10 }])); }, [mia, journal]);
    await p.goto(`${base}/#home`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.DTD.shared.get('stocks'));
    await p.evaluate(() => window.DTD.openMia('')); await p.waitForSelector('#miaText'); await p.waitForTimeout(300);

    // ---------- Begriffe ----------
    const a1 = await tellMia(p, 'Was ist ein ETF?');
    check(/^Ein Fonds, den man wie eine Aktie kauft\./.test(a1) && /0,1 bis 0,2 %/.test(a1) && /Lexikon der App/.test(a1) && !/keinen geprüften Beleg/.test(a1), `${name}: „Was ist ein ETF?“ → ${a1.slice(0, 90)}`);
    const a2 = await tellMia(p, 'Erklär mir bitte mal den Spread');
    check(/^Die Spanne zwischen Kauf- und Verkaufskurs/.test(a2), `${name}: „Erklär mir bitte mal den Spread“ → ${a2.slice(0, 70)}`);
    const a3 = await tellMia(p, 'Was heißt steuereinfach?');
    check(/der die KESt selbst ausrechnet/.test(a3), `${name}: „Was heißt steuereinfach?“ → ${a3.slice(0, 70)}`);
    // ---------- Kennzahl zu einer Aktie ----------
    const a4 = await tellMia(p, 'Wie hoch ist das KGV von Apple?');
    check(a4.startsWith(`Apple: KGV ${de(FUND.AAPL.pe, 1)}`) && /Aktienkurs geteilt durch den Gewinn/.test(a4), `${name}: KGV von Apple mit Erklärung → ${a4.slice(0, 90)}`);
    const nv = ST.find(x => x.sym === 'NVDA'), a5 = await tellMia(p, 'Wie stark schwankt NVIDIA?');
    check(a5.startsWith(`NVIDIA: Schwankung ${de(nv.vol60, 1)} % pro Jahr`), `${name}: Schwankung der Aktie → ${a5.slice(0, 80)}`);
    // ---------- keine Verwechslung ----------
    const a6 = await tellMia(p, 'Wie stark schwankt mein Depot?');
    check(!/Lexikon der App/.test(a6) && /(Größte Positionen|Depot schwankt)/.test(a6), `${name}: Frage zum Depot bleibt eine Frage zum Depot → ${a6.slice(0, 70)}`);
    const a7 = await tellMia(p, 'Was ist heute zu tun?');
    check(!/Lexikon der App/.test(a7), `${name}: „Was ist heute zu tun?“ zeigt die Liste → ${a7.slice(0, 70)}`);
    // ---------- Steuer mit den Zahlen aus dem Journal ----------
    const a8 = await tellMia(p, 'Wie viele Steuern zahle ich beim Verkauf?');
    check(/27,5 Prozent an das Finanzamt/.test(a8) && a8.includes(`Laut Journal ${du ? 'hast du' : 'haben Sie'} 2026 bisher 200 € Gewinn gemacht. Das sind rund 55 € Steuer.`) && /Steuer in Österreich/.test(a8) && /1\. Jänner/.test(a8), `${name}: Steuer nach dem Journal → ${a8.replace(/Steuer in Österreich.*?Kapitalvermögen/, '…').slice(0, 220)}`);
    const a9 = await tellMia(p, 'Was bleibt nach Steuer, wenn ich Coca-Cola verkaufe?');
    check(new RegExp(`${du ? 'Verkaufst du' : 'Verkaufen Sie'} Coca-Cola ganz, bleiben rund \\d+ €`).test(a9) && !/27,5 Prozent an das/.test(a9), `${name}: Verkauf einer Aktie wird gerechnet → ${a9.slice(0, 80)}`);

    // ---------- Wie alt sind die Kurse? ----------
    const a10 = await tellMia(p, 'Von wann sind die Kurse?');
    check(/^Ich rechne mit Kursen vom 9\. November\./.test(a10) && /ohne feste Uhrzeit/.test(a10) && a10.includes(du ? 'schau in die App deines Brokers' : 'schauen Sie in die App Ihres Brokers'), `${name}: Alter der Kurse → ${a10.slice(0, 80)}`);

    // ---------- Knopf „Lexikon“ führt zur Karte, Antippen erklärt ----------
    await tellMia(p, 'Was bedeutet Beta?');
    for (let i = 0; i < 5 && !(await p.isVisible('#mia [data-mia-go="lexikon"]')); i++) { await p.click('#mia .mia-nav .next', { timeout: 1500 }).catch(() => null); await p.waitForTimeout(200); }
    await p.locator('#mia [data-mia-go="lexikon"]:visible').first().click(); await p.waitForTimeout(700);
    const n = await p.$$eval('#lexikon [data-term]', l => l.length);
    check(n >= 50 && await p.$eval('#lexikon [data-term="etf"]', e => e.offsetParent !== null) && new RegExp(`${n} Begriffe erklärt`).test(await text(p, '#lexikon')), `${name}: Lexikon offen, ${n} Begriffe`);
    await tap(p, '#lexikon [data-term="kaufzone"]'); await p.waitForTimeout(300);
    check(await text(p, '#drawerTitle') === 'Kaufzone' && /nahe an seinem 50-Tage-Schnitt/.test(await text(p, '#drawerBody')), `${name}: Kaufzone erklärt`);
    const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); check(w[0] <= w[1], `${name}: kein seitliches Scrollen`);
    try { await p.screenshot({ path: `${out}/begriffe-${vp.width}.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ }
    check(!sent.some(r => r.method !== 'GET' || /anthropic|KGV|Steuer/i.test(r.url)), `${name}: nichts verlässt den Browser`);
    await ctx.close();
  };
  await Promise.all([run('Handy, per Sie', { width: 390, height: 844 }, { speak: false }), run('Computer, per Du', { width: 1280, height: 900 }, { speak: false, anrede: 'du' })]);
  check(errs.length === 0, `keine Skriptfehler (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FEHLER` : '\nALLES OK'); process.exit(fails.length ? 1 : 0);
})();

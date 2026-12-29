// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Wege durch die App: vier Bereiche mit Unterseiten, jeder Bereich merkt sich seine Seite; „Zurück“ führt von einer Aktie genau an die
// Stelle, von der man kam (Handy: Kopfzeile, Computer: über der Seite); Sprünge auf der Aktien-Seite ändern die Adresse nicht; alte
// Adressen (#hot, #swing, #tools, #theorie, #merkliste) führen zu den neuen Seiten. Startseite: Reihenfolge der Karten, „Noch frei“ und
// Schnelleingabe. Kaufideen: nach Gesamtnote sortiert, Filter, keine Centaktien. Einstellungen: alles an einem Ort. Tablet: Der Screener
// zeigt ganze Firmennamen statt einzelner Buchstaben. Ausfall: Fehlt eine Datenquelle, fordert die App sie nicht endlos neu an und
// zeichnet die Seiten nicht dauernd neu. node test-wege.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { text, offline, tap } = require('./helpers');
const fix = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');
const stocks = fix('stocks.json'), fund = fix('fund.json');
// Planer-Daten der Testdateien, dazu eine Centaktie „in der Kaufzone“: Sie darf nirgends als Idee stehen
const swing = (() => { const s = JSON.parse(fix('swing.json')), a = s.setups.find(x => x.state === 'buy'); s.setups.push({ ...a, sym: 'CENT.US', name: 'Cent Mining Corp', tv: 'OTC:CENT', last: 0.42, entry: 0.42, stop: 0.3, s50: 0.4, s200: 0.35 }); return JSON.stringify(s); })();
const day = (n, now = '2026-11-16') => new Date(Date.parse(`${now}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
const SEED = {
  'dtd-portfolio': [{ id: 'a', sym: 'NVDA', buy: 150, qty: 10 }, { id: 'b', sym: 'KO', buy: 60, qty: 20 }],
  'dtd-watch': ['MSFT', 'AAPL'], 'dtd-welcome-done': true, 'dtd-swipe-hint': true,
  'dtd-budget': { v: 2, limits: {}, goals: [], fix: [], items: [
    { id: 'btest0001', d: '2026-11-02', t: 'in', a: 2400, c: 'gehalt', n: 'Gehalt' }, { id: 'btest0002', d: '2026-11-03', t: 'out', a: 880, c: 'wohnen', n: 'Miete' },
    { id: 'btest0003', d: '2026-10-02', t: 'in', a: 2400, c: 'gehalt', n: 'Gehalt' }, { id: 'btest0004', d: '2026-10-03', t: 'out', a: 880, c: 'wohnen', n: 'Miete' }] },
};

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [];
  const log = [];
  const tester = name => { const own = []; log.push(own); return (ok, msg) => { own.push(`${ok ? '✓' : '✗'} ${name}: ${msg}`); if (!ok) fails.push(msg); }; };
  const ALL = { 'stock-data/stocks.json': stocks, 'fund-data/fund.json': fund, 'swing.json': swing };
  async function open(hash, opts, seed = SEED, files = ALL) {
    const ctx = await b.newContext({ locale: 'de-AT', timezoneId: 'Europe/Vienna', ...opts });
    ctx.setDefaultTimeout(10000);
    await ctx.clock.setFixedTime(new Date('2026-11-16T09:00:00Z'));
    const sent = await offline(ctx, files);
    await ctx.addInitScript(s => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, seed);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(`http://localhost:${port}/${hash}`, { waitUntil: 'load' });
    await p.waitForTimeout(1200);
    p.sent = sent;
    return p;
  }
  const shot = async (p, n) => { try { await p.screenshot({ path: `${out}/wege-${n}.png` }); } catch { /* Bildschirmfoto nur zur Ansicht */ } };
  const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1366, height: 860 } }, TAB = { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true };
  const at = p => p.evaluate(() => ({ hash: decodeURIComponent(location.hash), view: (document.querySelector('.view:not([hidden])') || {}).id, y: Math.round(window.scrollY), title: document.title }));

  // ---------- Handy: Startseite und Schnelleingabe ----------
  async function start() {
    const check = tester('Start'), p = await open('#home', PHONE);
    const order = await p.$$eval('#ovSmart > [data-home]', l => l.map(e => e.dataset.home).filter(k => k !== 'dates' && k !== 'neu' && k !== 'market' && k !== 'since'));
    check(order.join() === 'brief,depot,geld,start', `Karten von oben: Heute wichtig, Depot, Haushalt, Schnellstart (${order.join(', ')})`);
    const free = async () => { const m = /Noch frei[^0-9−]*([\d.]+)/.exec(await text(p, '#homeGeld')); return m ? Number(m[1].replace(/\./g, '')) : NaN; };
    const before = await free();
    check(before > 0, `„Noch frei“ aus dem Haushalt (${before} €)`);
    await tap(p, '#hgLine'); await p.fill('#hgLine', '45 Billa'); await p.press('#hgLine', 'Enter'); await p.waitForTimeout(900);
    const last = await p.evaluate(() => JSON.parse(localStorage.getItem('dtd-budget')).items.find(x => /Billa/.test(x.n)));
    check(!!last && last.a === 45 && last.c === 'food' && last.d === '2026-11-16' && (await at(p)).hash === '#home', `„45 Billa“ ist gebucht, ohne die Seite zu verlassen (${JSON.stringify(last)})`);
    check(await free() === before - 45, `„Noch frei“ sinkt um 45 € (${before} → ${await free()})`);
    await tap(p, '#hgLine'); await p.fill('#hgLine', '30 Dings'); await p.press('#hgLine', 'Enter'); await p.waitForTimeout(900);
    const un = await at(p), line = await p.$eval('#bdLine', e => e.value).catch(() => null);
    check(un.view === 'budget' && line === '30 Dings', `Unklare Angabe: weiter im Haushalt, der Text steht schon im Feld (${un.view}, „${line}“)`);
    check(!(await p.evaluate(() => JSON.parse(localStorage.getItem('dtd-budget')).items.some(x => /Dings/i.test(x.n)))), 'und nichts ist ungefragt gebucht');
    await shot(p, 'schnelleingabe');
    await p.context().close();
  }

  // ---------- Handy: Bereiche, Unterseiten, Zurück ----------
  async function phone() {
    const check = tester('Handy'), p = await open('#home', PHONE);
    const bar = await p.$$eval('.bottomnav [data-go]', l => l.map(e => e.dataset.go).join());
    check(bar === 'home,depot,ideas,geld', `Leiste unten: vier Bereiche (${bar})`);
    await p.click('.bottomnav [data-go="ideas"]'); await p.waitForTimeout(900);
    const subs = await p.$$eval('#ideen .viewswitch a', l => l.map(e => e.textContent.replace(/\d+$/, '').trim()).join());
    check((await at(p)).hash === '#ideen' && subs === 'Kaufideen,Suchen,Markt,Wissen', `Ideen mit vier Seiten (${subs})`);
    // Kaufideen: Reihenfolge nach Note, Centaktien fehlen
    const notes = await p.$$eval('#ideenListe .idea .pf-worth b', l => l.map(e => Number(e.textContent)).filter(Number.isFinite));
    check(notes.length >= 3 && notes.every((n, i) => !i || n <= notes[i - 1]), `Kaufideen: beste Gesamtnote oben (${notes.join(', ')})`);
    check(!(await p.evaluate(() => /Cent Mining|CENT\.US/.test(document.getElementById('ideen').textContent))), 'Centaktie steht nicht unter den Ideen');
    const filters = await p.$$eval('[data-idea-filter]', l => l.map(e => [e.dataset.ideaFilter, Number((/\d+/.exec(e.textContent) || [0])[0])]));
    const f = filters.find(([k, n]) => k !== 'all' && n > 0 && n < filters[0][1]) || filters[1];
    await tap(p, `[data-idea-filter="${f[0]}"]`); await p.waitForTimeout(400);
    const shown = await p.$$eval('#ideenListe .idea', l => l.length);
    check(shown === Math.min(f[1], 10) || shown === f[1], `Filter „${f[0]}“ zeigt ${shown} von ${f[1]} Ideen`);
    await tap(p, '[data-idea-filter="all"]'); await p.waitForTimeout(400);
    // Idee aufklappen, zur Aktie, zurück an dieselbe Stelle
    const n = await p.$$eval('#ideenListe .idea', l => l.length), sel = `#ideenListe .idea:nth-of-type(${n})`;
    await tap(p, `${sel} > summary`); await p.waitForTimeout(600);
    const sym = await p.$eval(sel, e => e.dataset.sym);
    await p.$eval(`${sel} [data-open="${sym}"]`, e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300);
    const from = await at(p);
    await p.click(`${sel} [data-open="${sym}"]`); await p.waitForTimeout(1300);
    const on = await at(p), back = await text(p, '.bar-back');
    check(on.hash === `#aktie/${sym}` && on.view === 'aktie' && on.y === 0, `„Zur Aktie“ öffnet ihre eigene Seite von oben (${on.hash}, Stelle ${on.y})`);
    check(back === 'Zurück zu Kaufideen' && !(await p.isVisible('.appbar .brand')), `Kopfzeile: „${back}“ statt App-Name`);
    check(await p.$eval('.bottomnav [data-go="ideas"]', e => e.classList.contains('on')), 'Leiste unten bleibt bei „Ideen“');
    await shot(p, 'aktie');
    // Antwort unter dem Kurs: springt zum Abschnitt, Adresse bleibt
    const cells = await p.$$eval('#skAnswer .sk-a', l => l.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    check(cells.length === 2 && /^Kaufen\?/.test(cells[0]) && /^Gesamtnote \d+ · /.test(cells[1]), `Antwort gleich unter dem Kurs (${cells.join(' | ')})`);
    await tap(p, '#skAnswer .sk-a[data-to="skNote"]'); await p.waitForTimeout(900);
    const jump = await at(p), top = await p.$eval('#skNote', e => Math.round(e.getBoundingClientRect().top));
    check(jump.hash === on.hash && jump.y > 200 && top >= 0 && top < 400, `„Gesamtnote“ springt dorthin, Adresse bleibt (${jump.hash}, Abstand oben ${top})`);
    await p.click('.bar-back'); await p.waitForTimeout(1200);
    const home = await at(p);
    check(home.hash === '#ideen' && Math.abs(home.y - from.y) <= 4 && await p.$eval(sel, e => e.open), `Zurück: gleiche Stelle, Idee noch offen (${from.y} → ${home.y})`);
    // Bereich merkt sich seine Seite
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(400);
    await p.click('#ideen .viewswitch [data-view="markt"]'); await p.waitForTimeout(600);
    await p.click('.bottomnav [data-go="depot"]'); await p.waitForTimeout(700);
    check((await at(p)).hash === '#portfolio', 'Depot beginnt mit den Aktien');
    await p.click('.bottomnav [data-go="ideas"]'); await p.waitForTimeout(700);
    check((await at(p)).hash === '#markt', 'Ideen merkt sich die zuletzt geöffnete Seite');
    await p.click('.bottomnav [data-go="ideas"]'); await p.waitForTimeout(700);
    check((await at(p)).hash === '#ideen', 'noch einmal antippen: erste Seite des Bereichs');
    // Einstellungen über das Zahnrad und zurück
    await p.click('#setBtn'); await p.waitForTimeout(800);
    const set = await p.$$eval('#settingsBody [data-set]', l => l.map(e => e.dataset.set).join());
    check((await at(p)).hash === '#einstellungen' && ['mia', 'plan', 'layout', 'status', 'guide'].every(k => set.split(',').includes(k)), `Einstellungen an einem Ort (${set})`);
    check(await text(p, '.bar-back') === 'Zurück zu Kaufideen', 'auch dort führt „Zurück“ zur Seite davor');
    await tap(p, '[data-theme-set="dark"]'); await p.waitForLoadState('load'); await p.waitForTimeout(1300);
    check(await p.evaluate(() => document.documentElement.dataset.theme || window.RojkoTheme.effective()) === 'dark' && (await at(p)).hash === '#einstellungen', 'Dunkel wählen: Farben wechseln, die Seite bleibt');
    await p.context().close();
  }

  // ---------- alte Adressen, Direktaufruf ----------
  async function links() {
    const check = tester('Adressen'), p = await open('#hot', DESK);
    const WANT = { hot: 'ideen', swing: 'ideen', tools: 'suchen', theorie: 'wissen', merkliste: 'watchlist' }, CARD = { pfTax: 'journal', pfBackup: 'einstellungen', notebilanz: 'suchen', moon: 'wissen', screener: 'suchen', bilanz: 'ideen', lexikon: 'wissen', netto: 'vermoegen', bdImport: 'budget', alarme: 'watchlist' };
    const wrong = [];
    for (const [h, view] of [...Object.entries(WANT), ...Object.entries(CARD)]) {
      await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(350);
      const a = await at(p);
      if (a.view !== view || a.hash !== `#${WANT[h] ? view : h}` || !(await p.$(`#${WANT[h] ? view : h}`))) wrong.push(`${h} → ${a.view} ${a.hash}`);
    }
    check(!wrong.length, `alte Adressen und alle Karten finden ihre Seite${wrong.length ? `: ${wrong.join(', ')}` : ''}`);
    await p.context().close();
    const d = await open('#aktie/KO', DESK), a = await at(d);
    check(a.view === 'aktie' && /^Coca-Cola/.test(a.title) && await text(d, '#aktie .stock-name') === 'Coca-Cola', `Aktie direkt über ihre Adresse (${await text(d, '#aktie .stock-name')}, Titel „${a.title}“)`);
    check(/Suchen/.test(await text(d, '#aktie .backbar')), `ohne Seite davor führt „Zurück“ zur Suche (${await text(d, '#aktie .backbar')})`);
    const cells = await d.$$eval('#skAnswer .sk-a', l => l.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    check(cells.length === 3 && /^Ihre Position /.test(cells[0]) && /^Nachkaufen\? /.test(cells[1]), `gehaltene Aktie: zuerst die eigene Position (${cells.join(' | ')})`);
    await d.click('#aktie .backbar [data-back]'); await d.waitForTimeout(700);
    check((await at(d)).hash === '#suchen', 'und landet dort');
    // Von Aktie zu Aktie: „Zurück“ nennt die Aktie davor
    await d.evaluate(() => { location.hash = 'aktie/KO'; }); await d.waitForTimeout(700);
    await d.evaluate(() => { location.hash = 'aktie/MSFT'; }); await d.waitForTimeout(900);
    check(/Coca-Cola/.test(await text(d, '#aktie .backbar')), `von Aktie zu Aktie: „${await text(d, '#aktie .backbar')}“`);
    await d.click('#aktie .backbar [data-back]'); await d.waitForTimeout(900);
    check((await at(d)).hash === '#aktie/KO' && await text(d, '#aktie .stock-name') === 'Coca-Cola', 'und zeigt sie wieder');
    // Menü links: Bereiche mit ihren Seiten
    const rail = await d.$$eval('.tabs .tab', l => l.filter(e => e.offsetParent).map(e => e.dataset.view).join());
    check(rail === 'home,portfolio,watchlist,journal,ideen,suchen,markt,wissen,budget,vermoegen,rechner', `Menü links: alle Seiten auf einen Blick, ohne Bots (${rail})`);
    await d.context().close();
  }

  // ---------- Tablet: Tabelle ----------
  async function tablet() {
    const check = tester('Tablet'), p = await open('#screener', TAB);
    await p.waitForSelector('#screener table.scr .scr-name');
    const look = () => p.evaluate(() => { const w = document.querySelector('#screener .table-wrap'), names = [...document.querySelectorAll('#screener .scr-name')]; return { over: w.scrollWidth - w.clientWidth, min: Math.round(Math.min(...names.map(e => e.getBoundingClientRect().width))), cut: names.filter(e => e.getBoundingClientRect().width < 100).length, cols: [...document.querySelectorAll('#screener thead th')].filter(e => e.offsetParent).length }; });
    const t = await look();
    check(t.over <= 1 && t.min >= 100 && !t.cut, `Screener passt ganz auf den Schirm, Namen sind lesbar (schmalste ${t.min} px, ${t.cols} Spalten)`);
    const cutOff = q => q.$$eval('#screener .scr-name b', l => l.filter(e => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
    check(!(await cutOff(p)).length, `kein Firmenname abgeschnitten (${(await cutOff(p)).join(', ') || 'keiner'})`);
    await shot(p, 'tablet-screener');
    await p.context().close();
    // Handy: ganzer Name, der Trend steht darunter statt in einer eigenen Spalte
    const h = await open('#screener', PHONE);
    await h.waitForSelector('#screener table.scr .scr-name');
    const r = await h.evaluate(() => { const w = document.querySelector('#screener .table-wrap'); return { over: w.scrollWidth - w.clientWidth, heads: [...document.querySelectorAll('#screener thead th')].filter(e => e.offsetParent).map(e => e.innerText.replace(/[ ↓↑]+$/, '')).join('|'), under: [...document.querySelectorAll('#screener .scr-name small')].map(e => e.innerText.replace(/\s+/g, ' ')) }; });
    check(r.over <= 1 && r.heads === 'Aktie|12 Mon.|Note' && r.under.length >= 5 && r.under.every(t => /^[A-Z0-9.-]+ (Aufwärts|Uneinheitlich|Abwärts)$/.test(t)) && !(await cutOff(h)).length, `Handy: ganze Namen, Trend darunter (${r.heads}; ${r.under[0]})`);
    // Eigene Filter ausfüllen, während neue Daten kommen: Feld bleibt offen, Eingaben und Cursor bleiben; Eingabetaste filtert
    await h.click('#screener .scr-more summary'); await h.selectOption('#scRegion', 'us'); await h.click('#scPe'); await h.keyboard.type('2');
    await h.evaluate(() => { document.activeElement.__alt = 1; window.DTD.shared.get('stocks').updated = 'neu'; window.dispatchEvent(new CustomEvent('dtd:shared', { detail: 'stocks' })); });
    await h.waitForFunction(() => { const e = document.getElementById('scPe'); return e && !e.__alt; }, null, { timeout: 5000 }).catch(() => null);
    await h.keyboard.type('5');
    const state = () => h.evaluate(() => ({ neu: !document.getElementById('scPe').__alt, pe: document.getElementById('scPe').value, reg: document.getElementById('scRegion').value, open: document.querySelector('#screener .scr-more').open, n: parseInt(document.querySelector('#screener .card-head .muted').textContent, 10) }));
    const a1 = await state(); await h.keyboard.press('Enter'); await h.waitForTimeout(200); const a2 = await state();
    check(a1.neu && a1.pe === '25' && a1.reg === 'us' && a1.open, `Eigene Filter überstehen neue Daten beim Tippen (${JSON.stringify(a1)})`);
    check(a2.pe === '25' && a2.open && a2.n > 0 && a2.n !== a1.n, `Eingabetaste filtert (${a1.n} → ${a2.n} Werte)`);
    await h.click('#screener [data-act="scReset"]'); await h.waitForTimeout(200); const a3 = await state();
    check(a3.pe === '' && a3.reg === 'all' && a3.n === a1.n, `Zurücksetzen leert die Felder (${JSON.stringify(a3)})`);
    await h.context().close();
  }

  // ---------- Ausfall einer Datenquelle ----------
  async function outage() {
    const check = tester('Ausfall');
    await Promise.all([['portfolio', 'portfolioBody'], ['watchlist', 'watchBody'], ['suchen', 'toolsBody'], ['ideen', 'ideasBody'], ['einstellungen', 'settingsBody']].map(async ([page, host]) => {
      const p = await open(`#${page}`, DESK, SEED, { 'stock-data/stocks.json': stocks });   // Kaufideen, Bilanzdaten, Wechselkurse … antworten nicht
      await p.waitForTimeout(1500);
      const n = await p.evaluate(h => new Promise(done => { let k = 0; const o = new MutationObserver(l => { if (l.some(m => m.addedNodes.length)) k++; }); o.observe(document.getElementById(h), { childList: true }); setTimeout(() => { o.disconnect(); done(k); }, 2000); }), host);
      const calls = {}; for (const s of p.sent) { const f = /([\w-]+\.json)/.exec(s.url); if (f) calls[f[1]] = (calls[f[1]] || 0) + 1; }
      const many = Object.entries(calls).filter(([, k]) => k > 3);
      check(n <= 2 && !many.length, `Seite „${page}“ bleibt ruhig (${n}× neu gezeichnet in 2 s, höchstens ${Math.max(0, ...Object.values(calls))} Anfragen je Datei${many.length ? `: ${many.map(m => m.join(' ×')).join(', ')}` : ''})`);
      await p.context().close();
    }));
  }

  await Promise.all([start(), phone(), links(), tablet()]);
  await outage();
  for (const l of log) for (const m of l) console.log(m);
  console.log('JS-Fehler:', JSON.stringify(errs));
  console.log(fails.length || errs.length ? `FEHLER: ${fails.join('; ')}` : 'ALLES OK');
  await b.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();

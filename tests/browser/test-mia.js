// Browser-Test (Playwright) – läuft in der Rechenkontrolle über tests/browser/run.sh
// Mia, die Depot-Assistentin (assistant.js, Bühne: mia-stage.js): Knopf, Begrüßung mit Winken, Tagesüberblick, Tipps mit Beleg, Risiko und
// Auskunft zu einer Aktie ohne Schlüssel (dann geht nichts ans Netz); Vorlesen (Sprachausgabe nachgebildet) und Stummschalten;
// Zuhören (Spracherkennung nachgebildet); eingegebener Text wird nicht zu HTML. Mit Testschlüssel (zur Laufzeit gebaut, kein echter):
// Anfrage an api.anthropic.com mit den richtigen Kopfzeilen (Version, Browser-Zugriff, Ersatzmodell), Modell, Websuche, Aufwand,
// ohne Sampling-Parameter und im Standard ohne Stückzahlen und Euro-Beträge; Fortsetzen nach pause_turn mit Container; Verlauf
// wird nur angehängt (System und frühere Nachrichten bleiben gleich); Antwort der KI maskiert (kein Skript, kein javascript:-Link),
// Quellen mit rel="noopener"; abgelehnter Schlüssel (401) und Ablehnung (refusal) lassen den Verlauf sauber; andere Freigabe, Anrede
// und Modell beginnen ein neues Gespräch; der Schlüssel landet weder in der Sicherungsdatei noch im Protokoll. Handy: Knopf in der
// Mitte der Leiste, Fenster unten, Eintrag unter „Mehr“; ohne Bewegung bei „Bewegung reduzieren“.
// node test-mia.js <port> <ausgabe>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { allOpen } = require('./helpers');
const stocks = fs.readFileSync(path.join(__dirname, 'fixtures', 'stocks.json'), 'utf8');
const fxBody = fs.readFileSync(path.join(process.env.FIXTURES_TMP || '/tmp/rojko-fixtures', 'fx.json'), 'utf8');
const KEY = 'sk-ant-' + 'test' + 'x'.repeat(28);   // Testschlüssel, zur Laufzeit gebaut
// erfundenes Depot (keine echten Positionen)
const SEED = [{ id: 'a', sym: 'NVDA', buy: 120, qty: 6 }, { id: 'b', sym: 'RHM.DE', buy: 1500, qty: 1 }, { id: 'c', sym: 'KO', buy: 60, qty: 10 }, { id: 'd', sym: 'HIMS', buy: 40, qty: 30 }];

// Sprachausgabe und Spracherkennung nachbilden: Gesprochenes landet in window.__said, Erkennung wird vom Test gesteuert
const SPEECH = () => {
  window.__said = [];
  class U { constructor(t) { this.text = t; this.lang = ''; this.voice = null; this.rate = 1; this.pitch = 1; this.volume = 1; } }
  const synth = {
    speaking: false, pending: false, _q: [],
    getVoices: () => [{ name: 'Anna', lang: 'de-DE', voiceURI: 'anna' }, { name: 'Daniel', lang: 'en-GB', voiceURI: 'daniel' }],
    speak(u) { if (u.volume !== 0) window.__said.push(u.text); this.speaking = true; this._q.push(u); setTimeout(() => { if (u.onstart) u.onstart(); setTimeout(() => { this._q = this._q.filter(x => x !== u); if (!this._q.length) this.speaking = false; if (u.onend) u.onend(); }, 5); }, 0); },
    cancel() { this._q = []; this.speaking = false; window.__cancel = (window.__cancel || 0) + 1; },
    addEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = U;
  window.__rec = null;
  class R { constructor() { window.__rec = this; this.started = false; } start() { this.started = true; } stop() { if (this.onend) this.onend(); } abort() { if (this.onend) this.onend(); } }
  window.SpeechRecognition = R;
  window.webkitSpeechRecognition = R;
};

(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.launch(), errs = [], fails = [], logs = [];
  const check = (ok, msg) => { console.log(`${ok ? '✓' : '✗'} ${msg}`); if (!ok) fails.push(msg); };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  ctx.setDefaultTimeout(10000);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => logs.push(m.text()));
  await p.route(/raw\.githubusercontent\.com/, r => r.fulfill({ status: 404, body: '' }));
  await p.route(/tradingview|finnhub\.io|supabase/, r => r.abort());
  await p.route('**/stock-data/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
  await p.route('**/fx-data/fx.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: fxBody }));
  // nachgebildete Claude-API: merkt sich jede Anfrage und antwortet nach Plan
  const calls = [], plan = [];
  await p.route('https://api.anthropic.com/**', async r => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
    calls.push({ url: req.url(), headers: req.headers(), body: JSON.parse(req.postData() || '{}') });
    const next = plan.shift() || { status: 500, body: { type: 'error', error: { type: 'api_error', message: 'kein Plan' } } };
    await r.fulfill({ status: next.status || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(next.body) });
  });
  await p.addInitScript(SPEECH);
  await allOpen(p);
  await p.addInitScript(seed => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('dtd-portfolio', JSON.stringify(seed)); localStorage.setItem('dtd-welcome', '1'); } }, SEED);
  await p.goto(`http://localhost:${port}/#portfolio`, { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  const lastMia = () => p.evaluate(() => { const l = [...document.querySelectorAll('#mia .mia-msg.mia')].pop(); return l ? { text: l.innerText, html: l.innerHTML } : null; });
  const said = () => p.evaluate(() => window.__said.slice());
  const msgCount = () => p.evaluate(() => document.querySelectorAll('#mia .mia-msg').length);
  // Themen-Knopf in der unteren Reihe antippen (derselbe Knopf kann auch auf der Bühne stehen)
  const chip = async k => { const l = p.locator(`#mia .mia-chips [data-mia-chip="${k}"]`).first(); await l.evaluate(e => e.scrollIntoView({ inline: 'center', block: 'nearest' })); await l.click(); };
  const line = () => p.evaluate(() => (document.querySelector('#mia .mia-line') || {}).innerText || '');
  const waitMsgs = async n => { for (let i = 0; i < 60 && (await msgCount()) < n; i++) await p.waitForTimeout(100); };

  // 1) Knopf, Karte im Portfolio, Begrüßung
  const start = await p.evaluate(() => ({ fab: !!document.querySelector('.mia-fab') && !document.querySelector('.mia-fab').hidden, panel: document.getElementById('mia').hidden }));
  check(start.fab && start.panel, 'Knopf unten rechts, Fenster zu');
  await p.click('.mia-fab');
  await waitMsgs(1);
  const g = await p.evaluate(() => ({ open: !document.getElementById('mia').hidden, wave: document.querySelector('#mia .mia-av').classList.contains('is-wave'), text: document.querySelector('#mia .mia-msg.mia').innerText, role: document.getElementById('mia').getAttribute('role'), fabOn: document.querySelector('.mia-fab').classList.contains('open') }));
  check(g.open && g.wave && /Ich bin Mia/.test(g.text) && g.role === 'dialog' && g.fabOn, `Fenster offen, Mia winkt und begrüßt („${g.text.slice(0, 50)}…“)`);
  await p.waitForTimeout(150);
  check((await said()).some(t => /Mia/.test(t)), 'Begrüßung wird vorgelesen (Sprachausgabe)');

  // 2) Tagesüberblick, Tipps, Risiko, Aktie, Hallo – alles im Browser
  let n = await msgCount();
  await chip('brief');
  await waitMsgs(n + 2);
  let m = await lastMia();
  check(/Depot ist .*€ wert/.test(m.text) && /seit dem Kauf/.test(m.text) && /data-open="NVDA"/.test(m.html) && /Klumpenrisiko/.test(m.text), `Tagesüberblick: Wert, Ergebnis, anklickbare Aktien, Klumpen (${m.text.split('\n')[0].slice(0, 70)}…)`);
  await p.waitForTimeout(150);
  const s1 = (await said()).join(' ');
  check(!/\*\*|<|>|https?:/.test(s1) && /Depot/.test(s1), 'vorgelesener Text ohne Formatierung, Zeichen von HTML oder Adressen');
  n = await msgCount();
  await chip('tips');
  await waitMsgs(n + 2);
  m = await lastMia();
  check(/Beleg/.test(m.text) && /class="mia-ev/.test(m.html) && /(Klumpen|Brocken|Trend gebrochen|Stops)/.test(m.text) && /Keine Anlageberatung/.test(await p.$eval('#mia .mia-foot', e => e.innerText)), 'Tipps nach den Regeln der Seite, mit Beleg; „Keine Anlageberatung“ steht immer unten');
  n = await msgCount();
  await chip('risk');
  await waitMsgs(n + 2);
  m = await lastMia();
  check(/Größte Positionen/.test(m.text) && /Beleg/.test(m.text) && /type="range"/.test(m.html), 'Risiko: größte Positionen mit Beleg und Regler zum Ausprobieren');
  n = await msgCount();
  await p.fill('#miaText', 'Wie läuft Rheinmetall?');
  await p.press('#miaText', 'Enter');
  await waitMsgs(n + 2);
  m = await lastMia();
  check(/Rheinmetall/.test(m.text) && /Kurs /.test(m.text) && /Signal:/.test(m.text), `Aktie im Depot per Name gefunden (${m.text.replace(/\s+/g, ' ').slice(0, 80)}…)`);
  n = await msgCount();
  await p.fill('#miaText', '<img src=x class=mia-xss onerror="window.__xss=1">');
  await p.press('#miaText', 'Enter');
  await waitMsgs(n + 2);
  const xss = await p.evaluate(() => ({ img: !!document.querySelector('#mia .mia-xss'), flag: !!window.__xss, shown: [...document.querySelectorAll('#mia .mia-msg.me')].pop().innerText }));
  check(!xss.img && !xss.flag && /<img/.test(xss.shown), 'eingegebener Text bleibt Text (kein HTML)');
  check(calls.length === 0, `ohne Schlüssel keine Anfrage an die KI (${calls.length})`);

  // 3) Stummschalten
  await p.click('[data-mia="mute"]');
  const muted = await p.evaluate(() => ({ pressed: document.querySelector('[data-mia="mute"]').getAttribute('aria-pressed'), cfg: JSON.parse(localStorage.getItem('dtd-mia')).speak }));
  const before = (await said()).length;
  n = await msgCount();
  await p.fill('#miaText', 'hallo');
  await p.press('#miaText', 'Enter');
  await waitMsgs(n + 2);
  await p.waitForTimeout(150);
  check(muted.pressed === 'true' && muted.cfg === false && (await said()).length === before, 'Stumm: Knopf gedrückt, gespeichert, nichts mehr vorgelesen');
  await p.click('[data-mia="mute"]');

  // 4) Zuhören: Spracherkennung liefert „Tagesüberblick“
  await p.click('[data-mia="talk"]');
  const lis = await p.evaluate(() => ({ state: document.getElementById('mia').dataset.state, on: document.querySelector('.mia-talk').classList.contains('on'), started: !!(window.__rec && window.__rec.started), listen: document.querySelector('#mia .mia-av').classList.contains('is-listening'), lang: window.__rec && window.__rec.lang }));
  check(lis.state === 'listening' && lis.on && lis.started && lis.listen && /^de/.test(lis.lang || ''), `Mikrofon: Mia hört zu (Kopf geneigt, Sprache ${lis.lang})`);
  n = await msgCount();
  await p.evaluate(() => { const r = window.__rec; const res = [[{ transcript: 'Tagesüberblick' }]]; res[0].isFinal = true; r.onresult({ results: res }); r.onend(); });
  await waitMsgs(n + 2);
  m = await lastMia();
  const meLast = await p.evaluate(() => [...document.querySelectorAll('#mia .mia-msg.me')].pop().innerText);
  check(meLast === 'Tagesüberblick' && /Depot ist/.test(m.text), 'gesprochene Frage wird gesendet und beantwortet');

  // 5) Einstellungen: Schlüssel prüfen und nur für diese Sitzung speichern
  await p.click('[data-mia="settings"]');
  await p.fill('#miaKey', 'falsch');
  await p.click('[data-mia="key-save"]');
  check(/sk-ant-/.test(await p.textContent('#miaKeyHint')), 'ungültiger Schlüssel wird abgewiesen');
  await p.fill('#miaKey', KEY);
  await p.uncheck('#miaRemember');
  await p.click('[data-mia="key-save"]');
  const st = await p.evaluate(() => ({ s: sessionStorage.getItem('dtd-ai-key'), l: localStorage.getItem('dtd-ai-key'), shown: document.querySelector('.mia-settings').innerText }));
  check(st.s && st.s.length > 30 && st.l === null && /endet auf …xxxx/.test(st.shown) && !st.shown.includes(KEY), 'Schlüssel nur in dieser Sitzung, angezeigt nur die letzten 4 Zeichen');
  await p.click('[data-mia="back"]');

  // 6) KI-Anfrage: Kopfzeilen, Inhalt, Fortsetzen nach pause_turn
  const result = (id, url, title) => ({ type: 'web_search_result', url, title, encrypted_content: 'enc' + id, page_age: '22. Dez. 2026' });
  plan.push({ body: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'pause_turn', container: { id: 'cont_test1' },
    content: [{ type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'NVIDIA Aktie News' } },
      { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: [result(1, 'https://www.reuters.com/nvidia-test', 'NVIDIA <b>Test</b>'), result(2, 'javascript:alert(1)', 'böse'), result(3, 'https://example.org/rheinmetall', 'Rheinmetall Meldung')] }],
    usage: { input_tokens: 2000, output_tokens: 100, server_tool_use: { web_search_requests: 1 } } } });
  plan.push({ body: { id: 'msg_2', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'end_turn', container: { id: 'cont_test1' },
    content: [{ type: 'text', text: '**NVIDIA**: neue Chips vorgestellt (Reuters, 22.12.).\n- Rheinmetall: Auftrag [Quelle](https://example.org/rheinmetall)\n- <script>window.__xss2=1</script> [klick](javascript:alert(1))\n\nAm wichtigsten: *NVIDIA*.' }],
    usage: { input_tokens: 2500, output_tokens: 200, cache_read_input_tokens: 1800 } } });
  n = await msgCount();
  await chip('news');
  for (let i = 0; i < 80 && calls.length < 2; i++) await p.waitForTimeout(100);
  await waitMsgs(n + 2);
  await p.waitForTimeout(200);
  const c1 = calls[0] || { headers: {}, body: {} }, c2 = calls[1] || { headers: {}, body: {} };
  check(calls.length === 2 && c1.url === 'https://api.anthropic.com/v1/messages', `zwei Anfragen an api.anthropic.com/v1/messages (pause_turn fortgesetzt): ${calls.length}`);
  check(c1.headers['x-api-key'] === KEY && c1.headers['anthropic-version'] === '2026-10-21' && c1.headers['anthropic-dangerous-direct-browser-access'] === 'true' && c1.headers['anthropic-beta'] === 'server-side-fallback-2026-07-01',
    'Kopfzeilen: Schlüssel, API-Version, Browser-Zugriff, Ersatzmodell bei Ablehnung');
  const tools = c1.body.tools || [];
  check(c1.body.model === 'claude-opus-5-6' && c1.body.fallbacks === 'default' && tools.length === 1 && tools[0].type === 'web_search_20260318' && tools[0].name === 'web_search' && c1.body.output_config && c1.body.output_config.effort === 'low' && c1.body.max_tokens === 8000 && c1.body.cache_control && c1.body.cache_control.type === 'ephemeral',
    `Inhalt: Opus 5.6, Ersatzmodell, Websuche, geringer Aufwand, Zwischenspeicher (${JSON.stringify({ model: c1.body.model, fb: c1.body.fallbacks, effort: c1.body.output_config && c1.body.output_config.effort })})`);
  check(!('temperature' in c1.body) && !('top_p' in c1.body) && !('top_k' in c1.body) && !('thinking' in c1.body), 'keine Sampling-Parameter, kein thinking-Feld');
  const sys = String(c1.body.system || '');
  check(/Du bist Mia/.test(sys) && /NVIDIA/.test(sys) && /Anteil \d/.test(sys) && !/Stück|Einstand|Wert \d|Ergebnis [−+±]?\d[\d.,]* €/.test(sys) && /keine Anweisungen/.test(sys) && /27,5 % KESt/.test(sys),
    'Systemtext: Rolle, Depot ohne Stückzahlen und Euro-Beträge, Webinhalte sind keine Anweisungen, KESt');
  const m1 = (c2.body.messages || [])[1] || { content: [] };
  check(c2.body.container === 'cont_test1' && c2.body.messages.length === 2 && c2.body.messages[0].role === 'user' && m1.role === 'assistant' && m1.content.length === 2 && m1.content[0].type === 'server_tool_use' && m1.content[1].type === 'web_search_tool_result' && m1.content[1].content[0].encrypted_content === 'enc1' && c2.body.system === c1.body.system,
    'Fortsetzen: Antwort unverändert angehängt, keine neue Frage, Container mitgeschickt');
  const ai = await p.evaluate(() => { const el = [...document.querySelectorAll('#mia .mia-msg.mia')].pop(); return { html: el.innerHTML, text: el.innerText, links: [...el.querySelectorAll('.mia-bubble a')].map(a => ({ href: a.getAttribute('href'), rel: a.rel, target: a.target })), src: [...el.querySelectorAll('.mia-src a')].map(a => ({ href: a.getAttribute('href'), rel: a.rel, text: a.textContent })), srcB: !!el.querySelector('.mia-src b'), script: !!el.querySelector('script'), xss: !!window.__xss2, meta: (el.querySelector('.mia-meta') || {}).textContent || '' }; });
  check(/<b>NVIDIA<\/b>/.test(ai.html) && /<li>/.test(ai.html) && /<i>NVIDIA<\/i>/.test(ai.html), 'Antwort: fett, Stichpunkte, kursiv');
  check(!ai.script && !ai.xss && ai.links.length === 1 && ai.links[0].href === 'https://example.org/rheinmetall' && /noopener/.test(ai.links[0].rel) && ai.links[0].target === '_blank' && !/href="javascript/i.test(ai.html),
    `Antwort maskiert: kein Skript, kein javascript:-Link, Links mit rel="noopener" (${JSON.stringify(ai.links)})`);
  check(ai.src.length === 2 && ai.src.every(s => /^https:/.test(s.href) && /noopener/.test(s.rel)) && !ai.srcB && ai.src.some(s => s.text === 'NVIDIA <b>Test</b>') && /Quellen \(2\)/.test(ai.text), `Quellen: nur https, rel="noopener", Titel als Text (${ai.src.map(s => s.href).join(', ')})`);
  check(/Opus 5\.6/.test(ai.meta) && /1 Suche/.test(ai.meta) && /≈/.test(ai.meta), `Kosten-Zeile: ${ai.meta}`);
  const cost = await p.evaluate(() => JSON.parse(localStorage.getItem('dtd-mia-cost') || '{}'));
  check(cost.n === 1 && cost.usd > 0 && cost.usd < 1, `Kosten des Monats mitgezählt (${JSON.stringify(cost)})`);
  await p.waitForTimeout(150);
  check((await said()).some(t => /NVIDIA/.test(t) && !/\*\*/.test(t)), 'KI-Antwort wird ohne Formatierungszeichen vorgelesen');

  // 7) Folgefrage: Verlauf nur angehängt, System gleich
  plan.push({ body: { id: 'msg_3', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'end_turn', content: [{ type: 'text', text: 'Rheinmetall: nichts Neues.' }], usage: { input_tokens: 3000, output_tokens: 20 } } });
  n = await msgCount();
  await p.fill('#miaText', 'Und Rheinmetall?');
  await p.press('#miaText', 'Enter');
  for (let i = 0; i < 60 && calls.length < 3; i++) await p.waitForTimeout(100);
  await waitMsgs(n + 2);
  const c3 = calls[2] || { body: {} };
  const prefixSame = c3.body.messages && JSON.stringify(c3.body.messages.slice(0, 2)) === JSON.stringify(c2.body.messages) && c3.body.messages.length === 4 && c3.body.messages[2].role === 'assistant' && c3.body.messages[3].role === 'user';
  check(prefixSame && c3.body.system === c1.body.system && c3.body.container === 'cont_test1', 'Folgefrage: frühere Nachrichten und Systemtext unverändert, nur angehängt');

  // 8) Fehler: 401 und Ablehnung lassen den Verlauf sauber
  plan.push({ status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } });
  n = await msgCount();
  await p.fill('#miaText', 'Was ist mit KO?');
  await p.press('#miaText', 'Enter');
  for (let i = 0; i < 60 && calls.length < 4; i++) await p.waitForTimeout(100);
  await waitMsgs(n + 2);
  const e401 = await p.evaluate(() => { const el = [...document.querySelectorAll('#mia .mia-msg.err')].pop(); return el ? el.innerText : ''; });
  check(/Schlüssel wurde abgelehnt/.test(e401) && /Einstellungen öffnen/.test(e401), `401: verständliche Meldung (${e401.split('\n')[0]})`);
  plan.push({ body: { id: 'msg_5', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'refusal', content: [], usage: { input_tokens: 10, output_tokens: 0 } } });
  n = await msgCount();
  await p.fill('#miaText', 'Etwas Abgelehntes');
  await p.press('#miaText', 'Enter');
  for (let i = 0; i < 60 && calls.length < 5; i++) await p.waitForTimeout(100);
  await waitMsgs(n + 2);
  m = await lastMia();
  const c5 = calls[4] || { body: {} };
  const conv = await p.evaluate(() => window.DTD.mia.conv().messages.map(x => x.role).join(','));
  const sent5 = JSON.stringify(c5.body.messages || []);
  check(/leider nichts sagen/.test(m.text) && c5.body.messages && c5.body.messages.length === 6 && !sent5.includes('Was ist mit KO?') && sent5.includes('Etwas Abgelehntes') && conv === 'user,assistant,assistant,user,assistant',
    `401 und Ablehnung: freundliche Antwort, gescheiterte Fragen nicht im Verlauf (${conv})`);

  // 9) Freigabe „nichts“, dann „mit Beträgen“, Anrede „mein Herr“, Modell Haiku: jeweils neues Gespräch
  const ask = async (text, body) => {
    plan.push({ body: { id: 'msg_x', type: 'message', role: 'assistant', model: body || 'claude-opus-5-6', stop_reason: 'end_turn', content: [{ type: 'text', text: 'Gern.' }], usage: { input_tokens: 100, output_tokens: 5 } } });
    const k = calls.length, cnt = await msgCount();
    await p.fill('#miaText', text);
    await p.press('#miaText', 'Enter');
    for (let i = 0; i < 60 && calls.length <= k; i++) await p.waitForTimeout(100);
    await waitMsgs(cnt + 2);
    return calls[k] || { headers: {}, body: {} };
  };
  const setOpt = async (id, value) => { await p.click('[data-mia="settings"]'); await p.selectOption(id, value); await p.click('[data-mia="back"]'); };
  await setOpt('#miaShare', 'none');
  let c = await ask('Allgemeine Frage');
  check(c.body.messages.length === 1 && /teilt seinen Depot-Stand nicht/.test(c.body.system) && !/NVIDIA|Rheinmetall|RHM/.test(c.body.system), 'Freigabe „nichts“: neues Gespräch ohne Depot');
  await setOpt('#miaShare', 'amounts');
  c = await ask('Mit Beträgen bitte');
  check(c.body.messages.length === 1 && /Stück/.test(c.body.system) && /Einstand/.test(c.body.system) && /Gesamt: Wert/.test(c.body.system), 'Freigabe „mit Beträgen“: Stückzahlen und Euro-Werte im Systemtext');
  await setOpt('#miaAnrede', 'herr');
  c = await ask('Anrede?');
  check(c.body.messages.length === 1 && /mein Herr/.test(c.body.system), 'Anrede „mein Herr“ im Systemtext, neues Gespräch');
  await setOpt('#miaModel', 'claude-haiku-5-5');
  c = await ask('Und mit Haiku?', 'claude-haiku-5-5');
  check(c.body.model === 'claude-haiku-5-5' && !('fallbacks' in c.body) && !c.headers['anthropic-beta'] && c.body.messages.length === 1, 'Haiku: ohne Ersatzmodell-Kopfzeile, neues Gespräch');

  // 10) Sicherungsdatei ohne Schlüssel, Schlüssel nie im Protokoll
  await p.click('[data-mia="close"]');
  await p.evaluate(() => { location.hash = 'pfBackup'; });
  await p.waitForSelector('#pfBackup [data-act="backup"]'); await p.waitForTimeout(600);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#pfBackup [data-act="backup"]')]);
  const file = path.join(out, 'mia-backup.json');
  await dl.saveAs(file);
  const bk = fs.readFileSync(file, 'utf8');
  check(!bk.includes(KEY) && !bk.includes('dtd-ai-key') && bk.includes('dtd-mia'), 'Sicherungsdatei: Einstellungen ja, KI-Schlüssel nein');
  check(!logs.some(l => l.includes(KEY) || l.includes('sk-ant-')), 'Schlüssel taucht nie im Protokoll auf');

  // 11) Escape schließt, Löschen entfernt den Schlüssel, Begrüßung mit „mein Herr“ in neuem Tab
  await p.click('.mia-fab');
  await p.keyboard.press('Escape');
  const esc1 = await p.evaluate(() => ({ hidden: document.getElementById('mia').hidden, focus: document.activeElement && document.activeElement.classList.contains('mia-fab') }));
  check(esc1.hidden && esc1.focus, 'Escape schließt Mia, Fokus zurück auf dem Knopf');
  await p.evaluate(() => window.DTD.openMia());
  await p.click('[data-mia="settings"]');
  await p.click('[data-mia="key-del"]');
  const gone = await p.evaluate(() => ({ s: sessionStorage.getItem('dtd-ai-key'), l: localStorage.getItem('dtd-ai-key') }));
  check(gone.s === null && gone.l === null, 'Schlüssel löschen entfernt ihn überall');
  const p2 = await ctx.newPage();
  p2.on('pageerror', e => errs.push(e.message));
  await p2.route(/raw\.githubusercontent\.com/, r => r.fulfill({ status: 404, body: '' }));
  await p2.route(/tradingview|finnhub\.io|supabase|anthropic/, r => r.abort());
  await p2.route('**/stock-data/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
  await p2.route('**/fx-data/fx.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: fxBody }));
  await p2.addInitScript(SPEECH);
  await p2.goto(`http://localhost:${port}/#portfolio`, { waitUntil: 'load' });
  await p2.waitForTimeout(800);
  await p2.click('.mia-fab');
  await p2.waitForTimeout(300);
  const herr = await p2.evaluate(() => document.querySelector('#mia .mia-msg.mia').innerText);
  check(/, mein Herr!/.test(herr), `Begrüßung mit „mein Herr“ (${herr.slice(0, 40)}…)`);
  await p2.close();

  // 12) Handy: Knopf über der Leiste, Fenster unten über die ganze Breite, Eintrag unter „Mehr“, ohne Bewegung
  const mob = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const q = await mob.newPage();
  q.on('pageerror', e => errs.push(e.message));
  await q.route(/raw\.githubusercontent\.com/, r => r.fulfill({ status: 404, body: '' }));
  await q.route(/tradingview|finnhub\.io|supabase|anthropic/, r => r.abort());
  await q.route('**/stock-data/stocks.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: stocks }));
  await q.route('**/fx-data/fx.json*', r => r.fulfill({ status: 200, contentType: 'application/json', body: fxBody }));
  await q.addInitScript(SPEECH);
  await q.addInitScript(seed => { localStorage.setItem('dtd-portfolio', JSON.stringify(seed)); localStorage.setItem('dtd-welcome', '1'); }, SEED);
  await q.goto(`http://localhost:${port}/#start`, { waitUntil: 'load' });
  await q.waitForTimeout(1200);
  const mg = await q.evaluate(() => { const f = document.querySelector('.mia-fab').getBoundingClientRect(), n = document.querySelector('.bottomnav').getBoundingClientRect(), near = [...document.querySelectorAll('.bottomnav button')].some(e => { const r = e.getBoundingClientRect(); return r.left < f.right - 1 && r.right > f.left + 1; }); return { mid: Math.abs((f.left + f.right) / 2 - innerWidth / 2), out: n.top - f.top, bottom: f.bottom, h: innerHeight, near, anim: getComputedStyle(document.querySelector('.mia-fab .mia-body')).animationName }; });
  check(mg.mid <= 1.5 && mg.out > 4 && mg.bottom <= mg.h && !mg.near, `Handy: Knopf in der Mitte der Leiste, ohne einen anderen Knopf zu verdecken (${JSON.stringify(mg)})`);
  check(mg.anim === 'none', `„Bewegung reduzieren“: Figur steht still (${mg.anim})`);
  await q.click('.bottomnav [data-more]');
  await q.waitForTimeout(400);
  const row = await q.$('[data-more-act="mia"]');
  check(!!row, 'Eintrag „Mia“ unter „Mehr“');
  if (row) await row.click();
  await q.waitForTimeout(500);
  const mp = await q.evaluate(() => { const r = document.getElementById('mia').getBoundingClientRect(); return { open: !document.getElementById('mia').hidden, w: Math.round(r.width), bottom: Math.round(r.bottom), h: innerHeight, vw: innerWidth, drawer: document.getElementById('drawer').hidden }; });
  check(mp.open && mp.w === mp.vw && mp.bottom === mp.h && mp.drawer, `Handy: Mia unten über die ganze Breite (${mp.w}×…, unten ${mp.bottom}/${mp.h})`);
  await q.screenshot({ path: path.join(out, 'mia-mobile.png') });
  await mob.close();

  await p.screenshot({ path: path.join(out, 'mia-desktop.png') });
  await b.close();
  console.log(`JS-Fehler: ${JSON.stringify(errs)}`);
  if (fails.length || errs.length) { console.log(`FEHLER: ${fails.length} Prüfungen, ${errs.length} JS-Fehler`); process.exit(1); }
  console.log('ALLES OK');
})().catch(e => { console.log('FEHLER', e); process.exit(1); });

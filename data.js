// ---------- Gemeinsame Daten für Watchlist, Gesamtnote, Vergleiche, Alarme und Startseite ----------
// Lädt jede Quelle einmal und gibt sie an alle Bereiche weiter (Aktie, Kaufideen, Depot, Suchen, Markt, Wissen,
// Startseite) – die große Aktien-Datei kommt so nur einmal übers Netz. Erneutes Laden (Live-Prüfung, Ziehen zum
// Aktualisieren) holt höchstens einmal pro Minute neu; gleichzeitige Anfragen teilen sich einen Abruf.
// stocks.json: Kennzahlen aus eToro-Tageskerzen, Analysten und Quartalszahlen (an Börsentagen meist zweimal, ohne feste Uhrzeit)
// fund.json: Kennzahlen, Branche, Sitzland und Insider (nachts) · swing.json: Kaufideen · firms.json: Zukunftsfirmen
(() => {
  const RAW = "https://raw.githubusercontent.com/shg9d54y9j-langw/Anna-test/";
  const get = url => fetch(url, { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const SRC = {
    stocks: t => get(`${RAW}stock-data/stocks.json?t=${t}`).then(d => (d && Array.isArray(d.items) ? current(d) : null)),
    fund: t => get(`${RAW}fund-data/fund.json?t=${t}`).then(d => (d && d.items ? d : null)),
    swing: t => get(`${RAW}stock-data/swing.json?t=${t}`).then(d => (d && Array.isArray(d.setups) ? d : null)),
    firms: t => get(`data/firms.json?t=${t}`).then(d => (d && d.firms ? d : null)),
    recent: t => get(`${RAW}stock-data/note-recent.json?t=${t}`).then(d => (d && d.n && d.dates ? d : null)),   // Notenverlauf (scripts/note-track.mjs)
    fx: t => get(`${RAW}fx-data/fx.json?t=${t}`).then(d => (d && d.base === "EUR" && Array.isArray(d.dates) && d.rates ? d : null)),   // EZB-Kurse (scripts/fx-data.mjs)
    wealth: t => get(`data/wealth.json?t=${t}`).then(d => (d && d.version === 1 && Array.isArray(d.evidence) && Array.isArray(d.blocks) && d.profile ? d : null)),   // Bereich Vermögen (monatlich geprüft)
    macro: t => get(`${RAW}wealth-data/macro.json?t=${t}`).then(d => (d && d.series && typeof d.series === "object" ? d : null)),   // Zinsen und Inflation (scripts/wealth-data.mjs)
    status: t => get(`${RAW}status/status.json?t=${t}`).then(d => (d && Array.isArray(d.sources) ? d : null)),   // Datenstand (scripts/data-status.mjs)
    model: t => get(`${RAW}model-data/model.json?t=${t}`).then(d => (d && d.version === 1 && d.items && Array.isArray(d.horizons) && d.horizons.length > 1 ? d : null)),   // Rechenmodell: Schwankung, Zusammenhänge, Regel-Test (scripts/model-data.mjs, samstags)
    history: () => get("data/history.json").then(d => (d && d.version === 1 && Array.isArray(d.x) && d.x.length > 900 ? d : null)),   // US-Aktienmarkt seit 1871 (Zeitmaschine)
  };
  // Werte, zu denen seit über zehn Tagen kein Kurs mehr kommt (Pleite, Übernahme, Handel eingestellt), gehören in keine Liste und keine
  // Rangfolge mehr. Sie liegen in „gone“: Die Seite der Aktie und das Depot sagen damit, dass nicht mehr gehandelt wird.
  function current(d) {
    const day = x => Date.parse(`${x && x.asOf}T12:00:00Z`), newest = Math.max(...d.items.map(day).filter(Number.isFinite));
    const old = x => Number.isFinite(day(x)) && newest - day(x) > 10 * 864e5;
    const items = d.items.filter(x => !old(x));
    return { ...d, items, count: items.length, gone: [...(Array.isArray(d.gone) ? d.gone : []), ...d.items.filter(old)] };
  }
  // ---------- Was für ein Papier ist das? ----------
  // broad = breiter Aktienmarkt (viele Firmen, alle Branchen), bond und cash = Anleihen und Geldmarkt: langfristig jederzeit, zum Halten ·
  // gold = Edelmetall: Beimischung · geared = täglich gehebelt oder umgekehrt, roll = laufend getauschte Terminkontrakte: nichts zum
  // Halten · theme = Branche, Land oder Strategie: folgt denselben Trendregeln wie eine Aktie. Unbekannte Fonds erkennt der Name; was
  // offen bleibt, gilt als „theme“. Note-Bilanz und Handy-Meldungen auf dem Server lesen diese Datei mit (scripts/site-kind.mjs).
  const FUNDS = {
    broad: "ACWI VT.US IUSQ.DE SWDA.L VEA VEU VXUS IUSN.DE VGWD.DE AOA SPY VOO IVV VTI RSP CSP1.L CSPX.L IUSA.L SPY5.L SXR8.DE IEUR VGK IMEU.L SXXPIEX.DE EEM IEMG VWO",
    bond: "AGG BND BNDX IEF SHY TIP", cash: "BIL IB01.L", gold: "GLD GLDM IAU PPFB.DE SLV PSLV PALL",
    geared: "DFEN LABU.US SOXL SOXS SPXL SQQQ SSO TMF TNA TQQQ UPRO UVXY YINN", roll: "USO UNG WEAT VXX",
  };
  const KIND = new Map(Object.entries(FUNDS).flatMap(([k, l]) => l.split(" ").map(s => [s, k])));
  function kind(x) {
    if (!x || x.type !== "ETF") return "share";
    if (KIND.has(x.sym)) return KIND.get(x.sym);
    const n = String(x.name || "");
    if (/\b[2-5]x\b|\bultra(?:pro|short)?\b|\binverse\b|\bleveraged\b|\b(?:bull|bear)\b/i.test(n)) return "geared";
    if (/\bVIX\b/i.test(n)) return "roll";
    return /\b(?:MSCI (?:World|ACWI)|All[- ]World|S&P 500|STOXX Europe 600|Total (?:World|Stock Market|International Stock))\b/i.test(n)
      && !/growth|value|dividend|covered|premium|income|sector|technology|information|health|energy|financ|utilit|staples|discretionary|small|mid|equal|volatility|momentum|quality|short|\bex\b|20\d\d/i.test(n) ? "broad" : "theme";
  }
  const LONG = new Set(["broad", "bond", "cash"]);                        // Kauf ohne Warten auf den Einstieg, kein Klumpen
  const holds = x => { const k = kind(x); return LONG.has(k) || k === "gold"; };   // im Depot kein Verkauf wegen des Trends
  const noHold = x => { const k = kind(x); return k === "geared" || k === "roll"; };
  const rated = x => { const k = kind(x); return k === "share" || k === "theme"; };   // nur hier sagen Trend und Note etwas
  // Fonds aus den USA dürfen Broker in der EU Privatanlegern nicht verkaufen (kein Basisinformationsblatt) – dazu das nächste Gegenstück
  const TWIN = { SPY: "SXR8.DE", VOO: "SXR8.DE", IVV: "SXR8.DE", VTI: "SXR8.DE", ACWI: "IUSQ.DE", "VT.US": "IUSQ.DE", QQQ: "CNDX.L", VGK: "SXXPIEX.DE", IEUR: "SXXPIEX.DE",
    XLK: "QDVE.DE", VGT: "QDVE.DE", IYW: "QDVE.DE", GLD: "PPFB.DE", GLDM: "PPFB.DE", IAU: "PPFB.DE", MCHI: "ICGA.DE", INDA: "XCX5.L", EWG: "DAXEX.DE", BIL: "IB01.L" };
  const usFund = x => Boolean(x) && x.type === "ETF" && /^[A-Z]+(?:\.US)?$/.test(x.sym);
  const ON_DEMAND = new Set(["fx", "wealth", "macro", "status", "model", "history"]);   // nur laden, wenn ein Bereich sie braucht (Depot mit Aktien in Fremdwährung)
  // Solange ein Finger oder die Maus gedrückt ist, zeichnet die App nichts neu: Verschwindet der Knopf unter dem Finger, geht der Tipp ins
  // Leere. quiet(f) wartet damit, bis der Klick durch ist (am iPhone kommt er kurz nach dem Loslassen), calm(d) hält so lange eine Antwort
  // aus dem Netz zurück. Spätestens nach 0,9 Sekunden geht es weiter (langes Drücken), an einem Schieberegler erst beim Loslassen.
  // Alles, was zeitversetzt zeichnet, muss durch quiet – sonst schlägt tests/browser/test-tippen.js an.
  let press = false, drag = false, off = 0;
  const held = new Map();
  const free = ms => { clearTimeout(off); off = setTimeout(() => { press = false; [...held.values()].forEach(run => run()); }, ms); };
  function quiet(f) {
    if (!press) return void f();
    if (held.has(f)) return;   // wartet schon
    const run = () => { if (held.get(f) === run) { held.delete(f); f(); } };
    held.set(f, run);
    setTimeout(run, drag ? 2e4 : 900);
  }
  const calm = d => (press ? new Promise(ok => quiet(() => ok(d))) : d);
  const json = url => get(url).then(calm);   // für Bereiche mit eigenen Dateien (Marktlage, Nachrichten, Bots)
  if (window.addEventListener) {
    const on = (k, f) => window.addEventListener(k, f, { capture: true, passive: true });
    on("pointerdown", e => { clearTimeout(off); press = true; drag = Boolean(e.target.matches && e.target.matches('input[type="range"]')); });
    on("pointerup", () => free(350));
    on("click", () => { if (press) free(0); });
    on("pointercancel", () => free(60));
    on("blur", e => { if (e.target === window) free(60); });   // nicht das Feld, das beim Antippen eines Knopfs den Cursor verliert
  }
  const cache = {}, pending = {}, fetched = {};
  function load(name, force = false) {
    if (!SRC[name]) return Promise.resolve(null);
    if (pending[name]) return pending[name];
    // schon da – und beim erneuten Laden gerade erst geholt: nicht noch einmal übers Netz (nach einem Fehlschlag frühestens nach 5 Sekunden)
    if (name in cache && (!force || Date.now() - (fetched[name] || 0) < (cache[name] ? 60 : 5) * 1000)) return Promise.resolve(cache[name]);
    pending[name] = SRC[name](Date.now()).then(calm).then(d => {
      const old = cache[name], first = !(name in cache);
      if (d || first) cache[name] = d || null;
      fetched[name] = Date.now();
      delete pending[name];
      if (first || (d && (!old || old.updated !== d.updated))) window.dispatchEvent(new CustomEvent("dtd:shared", { detail: name }));
      return cache[name];
    });
    return pending[name];
  }
  // Nachschlagen nach Kürzel ohne jedes Mal die ganze Liste zu durchsuchen (je Datenstand einmal aufgebaut)
  const idx = {};
  function index(name, key) {
    const d = cache[name];
    if (!idx[name] || idx[name].d !== d) idx[name] = { d, m: new Map(d && Array.isArray(d[key]) ? d[key].map(x => [x.sym, x]) : []) };
    return idx[name].m;
  }
  // Von wann sind die Kurse? kurz für die Kopfzeile, in Worten für Alarme, Einstellungen und Mia
  function stand(now = new Date()) {
    const d = new Date((cache.stocks && cache.stocks.updated) || NaN);
    if (!Number.isFinite(d.getTime())) return null;
    const mid = x => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()), days = Math.round((mid(now) - mid(d)) / 864e5);
    const say = o => d.toLocaleDateString("de-AT", o), t = d.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" });
    if (days <= 0) return { pre: "von", short: t, von: `von heute um ${t} Uhr` };
    if (days === 1) return { pre: "von", short: "gestern", von: `von gestern um ${t} Uhr` };
    if (days < 7) return { pre: "von", short: say({ weekday: "long" }), von: `von ${say({ weekday: "long" })} um ${t} Uhr` };
    return { pre: "vom", short: say({ day: "numeric", month: "numeric" }), von: `vom ${say({ day: "numeric", month: "long" })}` };
  }
  // „Schlusskurs vom 29. Dezember“ – oder ein Kurs mitten im Handel: Es zählt, ob die Börse offen war, als die Kurse geholt wurden
  // (ein Lauf dauert gut 20 Minuten, deshalb auch die halbe Stunde davor)
  function priceText(x) {
    const day = new Date(`${String(x.asOf).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-AT", { day: "numeric", month: "long" });
    const u = Date.parse((cache.stocks && cache.stocks.updated) || ""), us = !String(x.sym).includes(".") || /\.US$/.test(x.sym);
    if (u > 0 && typeof marketState === "function") {
      const mk = MARKETS.find(m => m.name === (us ? "NYSE" : "Xetra")), that = new Date(u).toLocaleDateString("sv-SE", { timeZone: mk.tz });
      if (that === String(x.asOf).slice(0, 10) && [0, 30].some(m => marketState(mk, new Date(u - m * 6e4)).open)) return `Kurs vom ${day}, kurz vor ${new Date(u).toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" })} Uhr`;
    }
    return `Schlusskurs vom ${day}`;
  }
  // höchstens alle 5 Minuten neu nachsehen
  const refresh = () => Promise.all(Object.keys(SRC).filter(n => n in cache && Date.now() - (fetched[n] || 0) > 5 * 60 * 1000).map(n => load(n, true)));
  window.DTD.shared = {
    load, refresh, current, stand, priceText, quiet, calm, json,
    get: name => (name in cache ? cache[name] : null),
    all: () => Promise.all(Object.keys(SRC).filter(n => !ON_DEMAND.has(n)).map(n => load(n))),
    item: sym => index("stocks", "items").get(sym) || null,
    gone: sym => (cache.stocks && cache.stocks.gone.find(x => x.sym === sym)) || null,   // früher gehandelt, seit Tagen ohne neuen Kurs
    kind, holds, noHold, rated, isLong: x => LONG.has(kind(x)), usFund, twin: x => (usFund(x) ? (cache.stocks && cache.stocks.items.find(y => y.sym === TWIN[x.sym])) || null : null),
    fund: sym => { const f = cache.fund; return f && f.items ? f.items[sym] || null : null; },
    setup: sym => index("swing", "setups").get(sym) || null,
  };
})();

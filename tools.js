// ---------- Werkzeuge: Screener, Quartalszahlen-Kalender, Insider-Käufe, Kursalarme ----------
// (Der Steuer-Schätzer steht im Portfolio unter dem Journal, aus dem er rechnet.)
// Die Funktionen bekannter Börsen-Werkzeuge, gebaut aus den Daten dieser Seite: stocks.json (eToro-Kurse, Analysten und
// Quartalszahlen von Finnhub, 2× pro Börsentag), fund.json (Kennzahlen, Branche, Insider-Geschäfte – nachts von Finnhub),
// swing.json (Swing-Planer). Kursalarme, Portfolio und Journal bleiben nur in diesem Browser.
(() => {
  const fin = Number.isFinite;
  const RAW = "https://raw.githubusercontent.com/shg9d54y9j-langw/Anna-test/";
  const get = url => fetch(url, { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const A = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const sign = (x, d = 1) => (Number.isFinite(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const pc = pcHtml;
  const price = x => (!Number.isFinite(x) ? "–" : x >= 1000 ? fmt(x, 0) : x >= 1 ? fmt(x, 2) : fmt(x, 4));
  const num = parseNum;   // app.js
  const dDate = iso => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }) : "–");
  const big = v => (!Number.isFinite(v) ? "–" : v >= 1e9 ? `${fmt(v / 1e9, 1)} Mrd. $` : v >= 1e6 ? `${fmt(v / 1e6, 1)} Mio. $` : v >= 1e3 ? `${fmt(v / 1e3, 0)} Tsd. $` : `${fmt(v, 0)} $`);
  const SYM = /^[A-Z0-9][A-Z0-9.\-_]{0,19}$/;
  let stocks = null, fund = null, swing = null, firms = null, loading = false;
  const ui = Object.assign({ preset: "momentum", sort: "momRank", dir: -1, cal: "alle" }, store.get("dtd-tools", {}) || {});
  const saveUi = () => store.set("dtd-tools", { preset: ui.preset, sort: ui.sort, dir: ui.dir, cal: ui.cal });

  // ---------- Hilfen ----------
  const avgFrom = (last, d) => (Number.isFinite(last) && Number.isFinite(d) ? last / (1 + d / 100) : null);
  function trendOf(x) {
    const s50 = avgFrom(x.last, x.d50), s200 = avgFrom(x.last, x.d200);
    if (![x.last, s50, s200].every(Number.isFinite)) return "nodata";
    if (x.d200 > 0 && s50 > s200 && x.mom > 0) return "up";
    if (x.d200 < 0 && (s50 < s200 || x.mom < 0)) return "down";
    return "flat";
  }
  const TREND = { up: ["Auf", "green"], flat: ["Offen", "yellow"], down: ["Ab", "red"], nodata: ["–", ""] };
  // Region am Börsenkürzel (US-Aktiengattungen wie BRK.B bleiben USA); Land der Firma aus der Europa-Liste (cc), sonst aus der Börse
  const SUF = sym => { const m = /\.([A-Z]+)$/.exec(sym); return m ? m[1] : ""; };
  const EU_SUF = ["DE", "VI", "PA", "NV", "AS", "BR", "LSB", "LS", "MI", "MC", "ZU", "SW", "ST", "CO", "HE", "OL", "IR", "L"], ASIA_SUF = ["HK", "T", "KS", "KQ", "SS", "SZ", "TW", "SI", "AX", "ASX"];
  const region = sym => { const s = SUF(sym); return EU_SUF.includes(s) ? "eu" : ASIA_SUF.includes(s) ? "asia" : s.length <= 1 ? "us" : "other"; };
  const country = x => x.cc || ({ DE: "DE", VI: "AT", ZU: "CH", SW: "CH" })[SUF(x.sym)] || null;
  const inRegion = (x, r) => (["de", "at", "ch"].includes(r) ? country(x) === r.toUpperCase() : region(x.sym) === r);
  const total = r => (r ? r.sb + r.b + r.h + r.s + r.ss : 0);
  const buyPct = x => (x.rec && total(x.rec) >= 5 ? (x.rec.sb + x.rec.b) / total(x.rec) * 100 : null);
  const F = sym => (fund && fund.items && fund.items[sym]) || {};
  // Sitz außerhalb der USA: meist keine Meldungen nach SEC-Formular 4 – Insider-Zahlen nur eingeschränkt vergleichbar
  const foreign = fx => !!(fx && fx.cty && fx.cty !== "US");
  const planState = sym => { const s = swing && Array.isArray(swing.setups) ? swing.setups.find(y => y.sym === sym) : null; return s ? s.state : null; };
  const PLAN = { buy: ["Kaufzone", "green"], wait: ["Order", "yellow"], alert: ["Alarm", "yellow"], watch: ["Beobachten", ""], avoid: ["Finger weg", "red"] };
  const portfolio = () => { const l = store.get("dtd-portfolio", []); return Array.isArray(l) ? l.filter(h => h && typeof h.sym === "string") : []; };
  const themeSets = () => {
    const out = [];
    if (firms && firms.sectors) for (const [id, l] of Object.entries(firms.sectors)) out.push({ key: `sector:${id}`, syms: l });
    if (firms && firms.moon) for (const [id, m] of Object.entries(firms.moon)) out.push({ key: `moon:${id}`, syms: m.firms || [] });
    return out;
  };
  const themeName = key => { const info = window.DTD.themeInfo ? window.DTD.themeInfo() : {}; return info[key] ? info[key].title : key.replace(/^\w+:/, ""); };

  // ---------- Screener ----------
  const PRESETS = {
    best: { label: "Beste Gesamtnote", note: "Gesamtnote ab 85 (besser als 85 % aller Werte) aus Trend, Qualität, Bewertung, Wachstum, Experten und Sicherheit – nur Aktien mit Bilanzdaten (USA). Erklärt im Aktien-Check und im Lexikon.", f: { minNote: 85, type: "Aktie" }, sort: "note" },
    quality: { label: "Qualität zum fairen Preis", note: "Teilnote Qualität ab 70 (profitabel, solide finanziert) und Bewertung ab 50 (nicht teurer als der Durchschnitt der Branche) – der Ansatz „Quality at a reasonable price“ (Asness, Frazzini & Pedersen 2019).", f: { parts: { quality: 70, value: 50 }, type: "Aktie" }, sort: "note" },
    growthTrend: { label: "Wachstum mit Rückenwind", note: "Teilnote Wachstum ab 75 und Trend ab 60: stark wachsende Firmen, deren Kurs das schon bestätigt.", f: { parts: { growth: 75, trend: 60 }, type: "Aktie" }, sort: "note" },
    calm: { label: "Ruhige Dividendenwerte", note: "Dividendenrendite ab 2,5 % und Teilnote Sicherheit ab 65 (wenig Schwankung, kleine Rückgänge) – für den ruhigeren Teil des Depots.", f: { minDiv: 2.5, parts: { risk: 65 }, type: "Aktie" }, sort: "note" },
    experts: { label: "Experten und Insider", note: "Teilnote Experten ab 85: Analysten überwiegend positiv, zuletzt optimistischer oder Insider kaufen – nur mit Aufwärtstrend.", f: { parts: { experts: 85 }, trend: "up", type: "Aktie" }, sort: "note" },
    momentum: { label: "Momentum-Führer", note: "Momentum unter den besten 15 %, Aufwärtstrend, höchstens 7 % unter dem Jahreshoch – die Regel des Swing-Planers.", f: { trend: "up", minMom: 85, maxBelowHigh: 7 } },
    pullback: { label: "Rücksetzer im Aufwärtstrend", note: "Aufwärtstrend, aber zurück am 50-Tage-Schnitt (−3 % bis +2 %): klassische Kaufzone.", f: { trend: "up", d50min: -3, d50max: 2 } },
    highs: { label: "Neue Jahreshochs", note: "Höchstens 1 % unter dem 52-Wochen-Hoch.", f: { maxBelowHigh: 1 } },
    analysts: { label: "Analysten-Favoriten", note: "Mindestens 70 % der Analysten sagen Kauf (ab 5 Analysten), Aufwärtstrend.", f: { minBuy: 70, trend: "up" } },
    insider: { label: "Insider kaufen", note: "Mindestens zwei Insider haben in den letzten 90 Tagen am Markt gekauft (nur Firmen mit Sitz in den USA – sie melden nach SEC-Formular 4).", f: { minBuyers: 2 } },
    value: { label: "Wachstum zum fairen Preis", note: "KGV zwischen 0 und 25, Umsatz wächst um mehr als 10 %.", f: { maxPe: 25, minRevG: 10 } },
    earnings: { label: "Nach starken Zahlen", note: "Gewinn je Aktie mindestens 5 % über der Erwartung, gemeldet in den letzten 45 Tagen, Kurs über dem 50-Tage-Schnitt. Nach positiven Überraschungen driftet der Kurs oft noch Wochen nach (Bernard &amp; Thomas 1989) – bei großen, viel beachteten Aktien heute deutlich schwächer (Martineau 2022). Haltedauer etwa bis 3 Monate nach der Meldung; Kauf, Stop und Ziel im Aktien-Check.", f: { minSurprise: 5, d50min: 0 }, sort: "surprise", phoneHide: ["momRank"] },
    risers: { label: "Aufsteiger", note: "Gesamtnote um mindestens 15 Punkte gestiegen (zum Stand vor einem Monat, solange es den noch nicht gibt: vor einer Woche) und jetzt mindestens 60. Steigende Noten zeigen, dass sich Trend, Zahlen oder Analysten verbessern. Die Seite merkt sich die Noten seit dem 10.11.2026 – die ersten Vergleiche gibt es nach einer Woche.", f: { minRise: 15, minNote: 60, type: "Aktie" }, sort: "dnote" },
    finance: { label: "Finanzstark im Aufwärtstrend", note: "Finanzkraft-Ampel grün (mindestens 70 % der Punkte nach dem Piotroski-Prinzip: Gewinn, Geldzufluss, sinkende Schulden, steigende Liquidität, Marge und Effizienz) und Aufwärtstrend. Firmen mit hohen Punkten schlugen schwache in Studien deutlich (Piotroski 2000) – Jahreswerte von Finnhub, nur US-Aktien.", f: { fsGreen: true, trend: "up", type: "Aktie" }, sort: "fs" },
    dividend: { label: "Dividende", note: "Dividendenrendite ab 3 %, kein Abwärtstrend.", f: { minDiv: 3, trend: "notdown" } },
    theory: { label: "Theorie-Firmen", note: "Alle Firmen der Theorie-Seite.", f: { theory: "all" } },
    all: { label: "Alle", note: "Keine Vorauswahl – filtern Sie selbst.", f: {} },
  };
  const filter = () => Object.assign({ type: "Aktie", region: "all", theory: "", ind: "", trend: "", minMom: null, maxBelowHigh: null, d50min: null, d50max: null, minBuy: null, minBuyers: null, maxPe: null, minRevG: null, minDiv: null, minSurprise: null, minNote: null, parts: null, fsGreen: false, minRise: null, q: "" }, (PRESETS[ui.preset] || PRESETS.all).f, ui.custom || {});
  // Quartalszahlen-Überraschung der letzten 45 Tage (in %), sonst null
  const surprise = x => (x.lastEarn && Number.isFinite(x.lastEarn.surprisePct) && (Date.now() - Date.parse(`${x.lastEarn.date}T12:00:00Z`)) / 864e5 <= 45 ? x.lastEarn.surprisePct : null);
  function screen(f) {
    if (!stocks) return [];
    const theory = f.theory === "all" ? new Set(Object.keys((firms && firms.firms) || {})) : f.theory ? new Set((themeSets().find(t => t.key === f.theory) || { syms: [] }).syms) : null;
    const q = String(f.q || "").trim().toUpperCase();
    return stocks.items.filter(x => {
      const fx = F(x.sym), t = trendOf(x);
      if (f.type && f.type !== "all" && x.type !== f.type) return false;
      if (f.region !== "all" && !inRegion(x, f.region)) return false;
      if (theory && !theory.has(x.sym)) return false;
      if (f.ind && fx.ind !== f.ind) return false;
      if (f.trend === "up" && t !== "up") return false;
      if (f.trend === "notdown" && t === "down") return false;
      if (f.trend === "down" && t !== "down") return false;
      if (f.minMom !== null && !(x.momRank >= f.minMom)) return false;
      if (f.maxBelowHigh !== null && !(x.dHi52 >= -f.maxBelowHigh)) return false;
      if (f.d50min !== null && !(x.d50 >= f.d50min)) return false;
      if (f.d50max !== null && !(x.d50 <= f.d50max)) return false;
      if (f.minBuy !== null && !(buyPct(x) >= f.minBuy)) return false;
      if (f.minBuyers !== null && !((fx.ins && fx.ins.buyers) >= f.minBuyers && !foreign(fx))) return false;
      if (f.maxPe !== null && !(fx.pe > 0 && fx.pe <= f.maxPe)) return false;
      if (f.minRevG !== null && !(fx.revG >= f.minRevG)) return false;
      if (f.minDiv !== null && !(fx.div >= f.minDiv)) return false;
      if (f.minSurprise !== null && !(surprise(x) >= f.minSurprise)) return false;
      if (f.minRise !== null) { const h = window.DTD.noteHistory && window.DTD.noteHistory(x.sym); if (!(h && fin(h.delta) && h.delta >= f.minRise)) return false; }
      if (f.fsGreen) { const fsd = window.DTD.finStrength && window.DTD.finStrength(x.sym); if (!fsd || fsd.light !== "green") return false; }
      if (f.minNote !== null) { const s = window.DTD.score && window.DTD.score(x.sym); if (!(s && s.note >= f.minNote && s.coverage >= 0.6)) return false; }
      if (f.parts) { const s = window.DTD.score && window.DTD.score(x.sym); if (!s || Object.entries(f.parts).some(([k, v]) => !(s.parts[k] >= v))) return false; }
      if (q && !x.sym.includes(q) && !String(x.name || "").toUpperCase().includes(q)) return false;
      return true;
    });
  }
  const COLS = [
    { key: "sym", label: "Aktie", get: x => x.sym, cell: x => `<span class="scr-who">${window.DTD.watch ? window.DTD.watch.star(x.sym, "sm") : ""}${whoBtn(x.sym, x.name, "scr-name")}</span>` },
    { key: "last", label: "Kurs", num: true, opt: true, get: x => x.last, cell: x => price(x.last) },
    { key: "ret12m", label: "12 Mon.", num: true, get: x => x.ret12m, cell: x => pc(x.ret12m, 0) },
    { key: "note", label: "Note", num: true, get: x => { const s = window.DTD.score && window.DTD.score(x.sym); return s && Number.isFinite(s.note) ? s.note : null; }, cell: x => { const s = window.DTD.score && window.DTD.score(x.sym); return s && Number.isFinite(s.note) ? `<b class="${window.DTD.scoreTone(s.note)}">${s.note}</b>` : `<span class="muted">–</span>`; } },
    { key: "dnote", label: "Δ Note", num: true, opt: true, get: x => { const h = window.DTD.noteHistory && window.DTD.noteHistory(x.sym); return h && fin(h.delta) ? h.delta : null; }, cell: x => { const h = window.DTD.noteHistory && window.DTD.noteHistory(x.sym); return h && fin(h.delta) ? `<span class="${h.delta > 0 ? "up" : h.delta < 0 ? "down" : ""}" title="zum Stand ${h.base === "m1" ? "vor einem Monat" : "vor einer Woche"}">${h.delta > 0 ? "+" : ""}${fmt(h.delta, 0)}</span>` : `<span class="muted">–</span>`; } },
    { key: "fs", label: "Finanz", num: true, opt: true, get: x => { const fsd = window.DTD.finStrength && window.DTD.finStrength(x.sym); return fsd ? fsd.p / fsd.n : null; }, cell: x => { const fsd = window.DTD.finStrength && window.DTD.finStrength(x.sym); return fsd ? `<span class="fs-dot ${fsd.light}" title="Finanzkraft ${fsd.label}: ${fsd.p} von ${fsd.n} Punkten" aria-label="Finanzkraft ${fsd.label}, ${fsd.p} von ${fsd.n}"></span>${fsd.p}/${fsd.n}` : `<span class="muted">–</span>`; } },
    { key: "momRank", label: "Mom.", num: true, opt: true, get: x => x.momRank, cell: x => (Number.isFinite(x.momRank) ? x.momRank : "–") },
    { key: "trend", label: "Trend", get: x => ({ up: 2, flat: 1, down: 0, nodata: -1 })[trendOf(x)], cell: x => { const [l, c] = TREND[trendOf(x)]; return `<span class="light ${c}">${l}</span>`; } },
    { key: "dHi52", label: "zum Hoch", num: true, opt: true, get: x => x.dHi52, cell: x => pc(x.dHi52, 0) },
    { key: "pe", label: "KGV", num: true, opt: true, get: x => F(x.sym).pe, cell: x => (Number.isFinite(F(x.sym).pe) ? fmt(F(x.sym).pe, 1) : "–") },
    { key: "revG", label: "Umsatz +", num: true, opt: true, get: x => F(x.sym).revG, cell: x => pc(F(x.sym).revG, 0) },
    { key: "buy", label: "Analysten", num: true, opt: true, get: x => buyPct(x), cell: x => (Number.isFinite(buyPct(x)) ? `${fmt(buyPct(x), 0)} %` : "–") },
    { key: "surprise", label: "Zahlen", num: true, only: "earnings", get: x => surprise(x), cell: x => `${pc(surprise(x), 0)}<div class="muted small">${x.lastEarn ? new Date(`${x.lastEarn.date}T12:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) : ""}</div>` },
    { key: "plan", label: "Planer", opt: true, get: x => planState(x.sym) || "", cell: x => { const p = PLAN[planState(x.sym)]; return p ? `<span class="light ${p[1]}">${p[0]}</span>` : `<span class="muted">–</span>`; } },
  ];
  function screenerCard() {
    const f = filter(), rows = screen(f);
    const cols = COLS.filter(c => !c.only || c.only === ui.preset);
    const hide = new Set((PRESETS[ui.preset] || {}).phoneHide || []);
    const cls = c => `${c.num ? "num " : ""}${c.opt || hide.has(c.key) ? "opt" : ""}`;
    const col = cols.find(c => c.key === ui.sort) || cols.find(c => c.key === "momRank");
    rows.sort((a, b) => { const va = col.get(a), vb = col.get(b); if (va === vb) return 0; if (va === null || va === undefined || va === "") return 1; if (vb === null || vb === undefined || vb === "") return -1; return (va < vb ? -1 : 1) * ui.dir; });
    const inds = fund ? [...new Set(Object.values(fund.items).map(x => x.ind).filter(Boolean))].sort() : [];
    const sel = (id, opts, val) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val ?? "") ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    const inp = (id, val, ph) => `<input id="${id}" inputmode="decimal" value="${val ?? ""}" placeholder="${ph}">`;
    const noFund = !fund ? "Kennzahlen und Insider-Daten kommen mit dem ersten nächtlichen Lauf." : !fund.available.insider ? "Insider-Daten liefert Finnhub im Gratis-Tarif nicht – dafür OpenInsider (unten)." : "";
    return `<article class="card" data-section="Screener" id="screener">
      <div class="card-head"><h2 class="card-title">Screener</h2><span class="muted small">${stocks ? `${rows.length} von ${stocks.items.length} Werten` : "lade …"}</span></div>
      <div class="seg wrap-seg" role="group" aria-label="Vorlagen">${Object.entries(PRESETS).map(([k, p]) => `<button type="button" data-preset="${k}" aria-pressed="${ui.preset === k}">${p.label}</button>`).join("")}</div>
      <p class="muted small" style="margin:8px 0 0">${(PRESETS[ui.preset] || PRESETS.all).note}${noFund ? ` ${noFund}` : ""}</p>
      <details class="scr-more"${ui.custom && Object.keys(ui.custom).length ? " open" : ""}><summary>Eigene Filter</summary>
        <div class="calc scr-grid">
          <label>Suche<input id="scQ" value="${esc(f.q || "")}" placeholder="Name oder Kürzel"></label>
          <label>Art${sel("scType", [["Aktie", "Aktien"], ["ETF", "ETFs"], ["all", "Alle"]], f.type)}</label>
          <label>Region${sel("scRegion", [["all", "Alle"], ["us", "USA"], ["eu", "Europa"], ["de", "· Deutschland"], ["at", "· Österreich"], ["ch", "· Schweiz"], ["asia", "Asien"]], f.region)}</label>
          <label>Trend${sel("scTrend", [["", "egal"], ["up", "Aufwärts"], ["notdown", "kein Abwärtstrend"], ["down", "Abwärts"]], f.trend)}</label>
          <label>Theorie${sel("scTheory", [["", "egal"], ["all", "alle Theorie-Firmen"], ...themeSets().map(t => [t.key, themeName(t.key)])], f.theory)}</label>
          <label>Branche (USA)${sel("scInd", [["", "egal"], ...inds.map(i => [i, i])], f.ind)}</label>
          <label>Momentum-Rang ab${inp("scMom", f.minMom, "0–100")}</label>
          <label>Höchstens % unter dem Jahreshoch${inp("scHigh", f.maxBelowHigh, "z. B. 10")}</label>
          <label>Analysten Kauf ab %${inp("scBuy", f.minBuy, "z. B. 60")}</label>
          <label>KGV bis${inp("scPe", f.maxPe, "z. B. 25")}</label>
          <label>Umsatzwachstum ab %${inp("scRev", f.minRevG, "z. B. 10")}</label>
          <label>Dividende ab %${inp("scDiv", f.minDiv, "z. B. 3")}</label>
        </div>
        <div class="btn-row" style="margin-top:10px"><button type="button" class="btn ghost" data-act="scApply">Filtern</button><button type="button" class="btn ghost" data-act="scReset">Zurücksetzen</button></div>
      </details>
      <div class="table-wrap" style="margin-top:12px"><table class="scr"><thead><tr>${cols.map(c => `<th class="${cls(c)}"><button type="button" class="th-btn" data-sort="${c.key}">${c.label}${ui.sort === c.key ? (ui.dir < 0 ? " ↓" : " ↑") : ""}</button></th>`).join("")}</tr></thead>
        <tbody>${rows.slice(0, scrMax()).map(x => `<tr>${cols.map(c => `<td class="${cls(c)}">${c.cell(x)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${cols.length}" class="muted">Kein Wert erfüllt alle Bedingungen.</td></tr>`}</tbody></table></div>
      ${rows.length > SCR_LIMIT && !allOpen() ? `<button type="button" class="btn ghost more-btn" data-act="${scrAll ? "scrLess" : "scrAll"}" aria-expanded="${scrAll}">${scrAll ? "Weniger zeigen" : `Mehr zeigen (${Math.min(rows.length, 120)})`}</button>` : ""}
      ${rows.length > 120 && scrMax() === 120 ? `<p class="hint">Gezeigt werden die ersten 120 – enger filtern oder anders sortieren.</p>` : ""}
      <p class="hint">Antippen öffnet den Aktien-Check. Momentum-Rang 100 heißt: stärkste Rendite der letzten 12 Monate, ohne den letzten Monat.</p>
    </article>`;
  }

  // Tabelle zuerst kurz: die 15 besten, der Rest per Knopf („Alles offen“ zeigt gleich bis zu 120)
  const SCR_LIMIT = 15;
  let scrAll = false;
  const allOpen = () => !!(window.DTD.folds && window.DTD.folds.all());
  const scrMax = () => (scrAll || allOpen() ? 120 : SCR_LIMIT);

  // ---------- Quartalszahlen-Kalender ----------
  // Kalender zuerst kurz: die ersten zwölf Termine (je Tag die stärksten zuerst), der Rest per Knopf – sonst 11 Handy-Bildschirme
  const CAL_LIMIT = 12;
  let calAll = false;
  function calDays(days, row) {
    let shown = 0;
    const out = [];
    for (const [d, xs] of [...days.entries()].slice(0, 20)) {
      if (!calAll && shown >= CAL_LIMIT) break;
      const take = calAll ? xs : xs.slice(0, CAL_LIMIT - shown);
      shown += take.length;
      out.push(`<div class="cal-day"><p class="cal-date">${dDate(d)}${take.length < xs.length ? ` <span class="muted small">· ${take.length} von ${xs.length}</span>` : ""}</p>${take.map(row).join("")}</div>`);
    }
    return out.join("");
  }
  function calendarCard() {
    if (!stocks) return "";
    const today = new Date().toISOString().slice(0, 10), until = new Date(Date.now() + 28 * 864e5).toISOString().slice(0, 10);
    const mine = new Set(portfolio().map(h => h.sym)), ideas = new Set(swing && swing.setups ? swing.setups.filter(s => ["buy", "wait", "alert"].includes(s.state)).map(s => s.sym) : []);
    const theory = new Set(Object.keys((firms && firms.firms) || {}));
    const pick = { alle: () => true, meine: x => mine.has(x.sym), ideen: x => ideas.has(x.sym), theorie: x => theory.has(x.sym) }[ui.cal] || (() => true);
    const up = stocks.items.filter(x => x.earn && x.earn.date >= today && x.earn.date <= until && pick(x)).sort((a, b) => (a.earn.date < b.earn.date ? -1 : a.earn.date > b.earn.date ? 1 : (b.momRank || 0) - (a.momRank || 0)));
    const days = new Map();
    for (const x of up) { if (!days.has(x.earn.date)) days.set(x.earn.date, []); days.get(x.earn.date).push(x); }
    const HOUR = { bmo: "vor Börsenbeginn", amc: "nach Börsenschluss", dmh: "während des Handels" };
    const row = x => `<div class="cal-row"><span class="cal-name">${whoBtn(x.sym, x.name)}${mine.has(x.sym) ? ` <span class="light green">Ihre Aktie</span>` : ""}${ideas.has(x.sym) ? ` <span class="light yellow">Swing-Idee</span>` : ""}</span>
        <span class="muted small">${[HOUR[x.earn.hour], Number.isFinite(x.earn.eps) ? `erwartet ${fmt(x.earn.eps, 2)} je Aktie` : "", x.lastEarn && Number.isFinite(x.lastEarn.surprisePct) ? `letztes Mal ${sign(x.lastEarn.surprisePct, 0)} %` : ""].filter(Boolean).join(" · ") || "Uhrzeit noch offen"}</span></div>`;
    const recent = stocks.items.filter(x => x.lastEarn && Number.isFinite(x.lastEarn.surprisePct) && x.lastEarn.date >= new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10) && pick(x))
      .sort((a, b) => Math.abs(b.lastEarn.surprisePct) - Math.abs(a.lastEarn.surprisePct)).slice(0, 12);
    return `<article class="card" data-section="Kalender" id="kalender" data-fold="kalender">
      <div class="card-head"><h2 class="card-title">Quartalszahlen</h2><span class="muted small">${up.length} in 4 Wochen</span></div>
      <div class="seg wrap-seg" role="group" aria-label="Auswahl">${[["alle", "Alle"], ["meine", `Meine Aktien (${mine.size})`], ["ideen", "Swing-Ideen"], ["theorie", "Theorie-Firmen"]].map(([k, l]) => `<button type="button" data-cal="${k}" aria-pressed="${ui.cal === k}">${l}</button>`).join("")}</div>
      ${days.size ? `<div class="cal">${calDays(days, row)}</div>${up.length > CAL_LIMIT ? `<button type="button" class="btn ghost more-btn" data-act="${calAll ? "calLess" : "calAll"}" aria-expanded="${calAll}">${calAll ? "Weniger zeigen" : `Alle ${up.length} Termine zeigen`}</button>` : ""}` : `<p class="muted" style="margin-top:12px">In den nächsten 4 Wochen keine Termine in dieser Auswahl.</p>`}
      ${recent.length ? `<h3 class="swing-h3">Zuletzt gemeldet (14 Tage): größte Überraschungen</h3><div class="chips">${recent.map(x => nameChip(x.sym, x.name, pc(x.lastEarn.surprisePct, 0))).join(" ")}</div>` : ""}
      <p class="hint">An Zahlentagen springt der Kurs oft über den Stop hinweg; der Swing-Planer kauft deshalb 10 Tage vorher nicht neu.</p>
    </article>`;
  }

  // ---------- Insider-Käufe ----------
  const INS_LIMIT = 10;
  let insAll = false;
  function insiderCard() {
    const has = fund && fund.available && fund.available.insider;
    if (!has) {
      return `<article class="card" data-section="Insider" data-fold="insider">
        <div class="card-head"><h2 class="card-title">Insider-Käufe</h2></div>
        <p class="small">${!fund ? "Die Insider-Daten kommen mit dem ersten nächtlichen Kennzahlen-Lauf." : "Finnhub liefert im aktuellen Tarif keine Insider-Daten."} Bis dahin: ${A("http://openinsider.com/latest-cluster-buys", "OpenInsider – Käufe mehrerer Insider")} (kostenlos, US-Aktien).</p>
      </article>`;
    }
    const map = new Map(stocks ? stocks.items.map(x => [x.sym, x]) : []);
    // zuerst US-Firmen (SEC-Formular 4), darunter höchstens 5 Firmen mit Sitz im Ausland und Käufen mehrerer Insider
    const all = Object.entries(fund.items).filter(([, v]) => v.ins && v.ins.buys > 0).map(([sym, v]) => ({ sym, x: map.get(sym), ins: v.ins, cty: foreign(v) ? v.cty : "" }));
    const by = (a, b) => b.ins.buyers - a.ins.buyers || b.ins.buyVal - a.ins.buyVal;
    const list = [...all.filter(r => !r.cty).sort(by).slice(0, 25), ...all.filter(r => r.cty && r.ins.buyers >= 2).sort(by).slice(0, 5)];
    const shownList = insAll ? list : list.slice(0, INS_LIMIT);   // zuerst die zehn stärksten, der Rest per Knopf
    const rows = shownList.map(r => `<tr><td>${whoBtn(r.sym, r.x && r.x.name, "scr-name")}${r.cty ? `<div class="muted small" title="Sitz außerhalb der USA – meist keine Meldung nach SEC-Formular 4">Sitz ${esc(r.cty)}</div>` : ""}</td>
        <td class="num">${r.ins.buyers}</td><td class="num">${big(r.ins.buyVal)}</td><td class="num opt">${dDate(r.ins.lastBuy)}</td><td class="num opt">${r.ins.sellers}</td>
        <td>${r.x ? (() => { const [l, c] = TREND[trendOf(r.x)]; return `<span class="light ${c}">${l}</span>`; })() : "–"}</td>
        <td class="opt">${A(`http://openinsider.com/screener?s=${encodeURIComponent(r.sym)}`, "Details ↗")}</td></tr>`).join("");
    return `<article class="card" data-section="Insider" data-fold="insider">
      <div class="card-head"><h2 class="card-title">Insider-Käufe</h2><span class="muted small">letzte 90 Tage</span></div>
      <p class="muted small" style="margin:0 0 12px">US-Aktien, Stand ${new Date(fund.updated).toLocaleDateString("de-DE")}. Vorstände und Aufsichtsräte, die mit eigenem Geld am Markt kaufen (SEC-Formular 4, Code P). Laut Forschung haben vor allem gezielte Käufe Aussagekraft, Verkäufe kaum – sie haben oft private Gründe (${A("https://doi.org/10.1111/j.1540-6261.2012.01740.x", "Cohen, Malloy &amp; Pomorski 2012")}).</p>
      ${rows ? `<div class="table-wrap"><table class="scr"><thead><tr><th>Aktie</th><th class="num">Käufer</th><th class="num">gekauft für</th><th class="num opt">letzter Kauf</th><th class="num opt">Verkäufer</th><th>Trend</th><th class="opt">Quelle</th></tr></thead><tbody>${rows}</tbody></table></div>${list.length > INS_LIMIT ? `<button type="button" class="btn ghost more-btn" data-act="${insAll ? "insLess" : "insAll"}" aria-expanded="${insAll}">${insAll ? "Weniger zeigen" : `Alle ${list.length} zeigen`}</button>` : ""}` : `<p class="muted">In den letzten 90 Tagen keine Insider-Käufe in den Aktien dieser Seite.</p>`}
      <p class="hint">Am stärksten gilt ein Kauf mehrerer Insider in einem Aufwärtstrend. Gegen den Trend lieber abwarten. Firmen mit Sitz außerhalb der USA (Kennzeichen „Sitz …“, unten in der Liste) melden meist nicht nach SEC-Formular 4 – ihre Zahlen stammen aus anderen Quellen und sind nur eingeschränkt vergleichbar.</p>
    </article>`;
  }

  // ---------- Kursalarme ----------
  // Preise in der Währung der Börse, dazu in Euro (plan.js); das Feld nimmt beides an (portfolio.js: pfCur)
  const two = (sym, v) => (window.DTD.plan ? window.DTD.plan.dual(sym, v) : `<b class="num">${price(v)}</b>`);
  const C = () => window.DTD.pfCur;
  const wish = sym => { const el = $("alPrice"), c = $("alCur"); if (C() && c && SYM.test(sym)) return C().read(el, sym, c.value, null); const v = num(el.value); return v > 0 ? { p: v, e: null } : null; };
  const euroRate = sym => { const S = window.DTD.shared; if (S && !S.get("fx") && window.DTD.pfCurrency && !["EUR", ""].includes(window.DTD.pfCurrency(sym))) S.load("fx").then(d => { if (d) (alarms().length ? render : alNow)(); }).catch(() => null); };
  const alarms = () => { const l = store.get("dtd-alarms", []); return Array.isArray(l) ? l.filter(a => a && SYM.test(a.sym) && Number.isFinite(a.price) && (a.dir === "up" || a.dir === "down")) : []; };
  const saveAlarms = l => { store.set("dtd-alarms", l); window.dispatchEvent(new Event("dtd:alarms")); };
  const lastOf = sym => { const x = stocks ? stocks.items.find(y => y.sym === sym) : null; return x ? x : null; };
  const hit = a => { const x = lastOf(a.sym); if (!x) return null; return a.dir === "up" ? (x.hi1d ?? x.last) >= a.price : (x.lo1d ?? x.last) <= a.price; };
  window.DTD.addAlarm = (sym, dir, priceV, note = "") => {
    if (!SYM.test(sym) || !Number.isFinite(priceV)) return false;
    const l = alarms().filter(a => !(a.sym === sym && a.dir === dir && Math.abs(a.price - priceV) < 1e-9));
    l.push({ id: `a${Date.now().toString(36)}`, sym, dir, price: priceV, note: String(note).slice(0, 120), created: new Date().toISOString().slice(0, 10) });
    saveAlarms(l);
    badge();
    return true;
  };
  function alarmCard() {
    const l = alarms();
    const rows = l.map(a => {
      const x = lastOf(a.sym), h = hit(a);
      const dist = x && Number.isFinite(x.last) ? (a.price / x.last - 1) * 100 : null;
      return `<div class="al-row" data-id="${esc(a.id)}">${whoBtn(a.sym, x && x.name)}
        <div class="al-text">${a.dir === "up" ? "über" : "unter"} ${two(a.sym, a.price)}
          <div class="muted small">Kurs ${x ? `${price(x.last)}${window.DTD.plan ? window.DTD.plan.sign(a.sym) : ""}` : "–"}${Number.isFinite(dist) ? ` · noch ${pc(dist)}` : ""}${a.note ? ` · ${esc(a.note)}` : ""}</div></div>
        ${h === null ? `<span class="muted small">keine Daten</span>` : h ? `<span class="light green">erreicht</span>` : `<span class="light">wartet</span>`}
        <button type="button" class="icon-btn al-del" data-act="alDel" aria-label="Alarm für ${esc(a.sym)} entfernen">✕</button></div>`;
    }).join("");
    return `<article class="card" data-section="Kursalarme" id="alarme" data-fold="alarme">
      <div class="card-head"><h2 class="card-title">Kursalarme</h2><span class="muted small">${l.length ? `${l.length} aktiv` : "noch keine"}</span></div>
      <form id="alForm" class="al-form" autocomplete="off">
        <div class="calc">
          <label>Aktie<input id="alSym" required placeholder="z. B. Palantir" style="text-transform:uppercase"></label>
          <label>Wunschkurs<span class="with-cur"><input id="alPrice" inputmode="decimal" required placeholder="z. B. 150">${C() ? C().select('id="alCur"', "", C().last()) : ""}</span></label>
        </div>
        <p class="al-now" id="alNow" aria-live="polite"></p>
        <details class="scr-more" data-keep="alMore"><summary>Richtung und Notiz</summary>
          <div class="calc" style="margin-top:10px">
            <label>Melden, wenn der Kurs<select id="alDir"><option value="">automatisch</option><option value="up">darüber steigt</option><option value="down">darunter fällt</option></select></label>
            <label>Notiz<input id="alNote" maxlength="120" placeholder="freiwillig"></label>
          </div>
        </details>
        <div class="btn-row"><button type="submit">Alarm setzen</button></div>
      </form>
      ${rows ? `<h3 class="row-h">Aktive Alarme</h3><div class="al-list">${rows}</div>` : ""}
      <p class="hint">Geprüft zweimal pro Börsentag, mit <a href="#pfPush">Meldungen aufs Handy</a> etwa alle 15 Minuten. Die Alarme bleiben nur in diesem Browser.</p>
    </article>`;
  }

  // Richtung aus dem heutigen Kurs: Wunschkurs darüber → „steigt“, darunter → „fällt“
  const autoDir = (sym, p) => { const x = lastOf(sym); return x && Number.isFinite(x.last) && p > 0 ? (p >= x.last ? "up" : "down") : ""; };
  // Unter den Feldern: Kurs jetzt, vier Schnellwerte und was der Alarm meldet
  function alNow() {
    const box = $("alNow");
    if (!box) return;
    const sym = $("alSym").value.trim().toUpperCase(), x = lastOf(sym);
    if (!x || !Number.isFinite(x.last)) { box.innerHTML = ""; return; }
    euroRate(sym);
    const w = wish(sym), p = w && w.p;
    const dir = $("alDir").value || (p > 0 ? autoDir(sym, p) : "");
    box.innerHTML = `<span>${esc(nameOf(sym, x.name))} steht bei ${two(sym, x.last)}.${dir ? ` Meldung, sobald der Kurs ${dir === "up" ? "über" : "unter"} ${two(sym, p)} ${dir === "up" ? "steigt" : "fällt"}.` : ""}</span>`
      + [-10, -5, 5, 10].map(d => `<button type="button" class="btn ghost small-btn" data-al-pct="${d}">${d > 0 ? "+" : "−"}${Math.abs(d)} %</button>`).join("");
  }
  document.addEventListener("input", e => { if (["alSym", "alPrice", "alDir"].includes(e.target.id)) alNow(); });
  document.addEventListener("change", e => { if (e.target.id === "alCur") alNow(); });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-al-pct]"), x = b && lastOf($("alSym").value.trim().toUpperCase());
    if (!x) return;
    const own = x.last * (1 + Number(b.dataset.alPct) / 100), c = $("alCur"), v = (c && c.value === "EUR" && window.DTD.plan && window.DTD.plan.inEur(x.sym, own)) || own;
    $("alPrice").value = fmt(v, v >= 1000 ? 0 : v >= 1 ? 2 : 4).replace(/\./g, "");
    alNow();
  });

  // ---------- Was sich nicht nachbauen lässt ----------
  function moreCard() {
    const item = (t, body) => `<li><b>${t}</b> ${body}</li>`;
    return `<article class="card" data-section="Mehr" data-fold="toolsMehr">
      <div class="card-head"><h2 class="card-title">Weitere Werkzeuge</h2><span class="muted small">beim Anbieter</span></div>
      <ul class="checklist">
        ${item("Telefonkonferenzen zu Quartalszahlen:", `live und als Mitschrift in der kostenlosen ${A("https://quartr.com/app", "Quartr-App")} – Ton und Mitschriften lassen sich nicht frei einbinden.`)}
        ${item("Was große Investoren halten:", `${A("https://dataroma.com/", "Dataroma")} zeigt die Depots bekannter Investoren aus den Pflichtmeldungen (bis zu 45 Tage verzögert). Im Aktien-Check führt ein Link direkt zur jeweiligen Aktie.`)}
        ${item("Kursalarme in Echtzeit:", `${A("https://www.tradingview.com/", "TradingView")} (kostenloses Konto) – hier prüft die Seite zweimal pro Börsentag, mit Handy-Meldungen (ntfy) etwa alle 15 Minuten.`)}
        ${item("Steuer-Schätzer (Österreich, 27,5 % KESt):", `im <a href="#pfTax">Portfolio</a> unter Ihrem Journal – er rechnet aus den eingetragenen Trades.`)}
        ${item("Depot über mehrere Broker:", `${A("https://www.portfolio-performance.info/", "Portfolio Performance")} (kostenlos, am Computer) – sobald echtes Geld bei mehreren Anbietern liegt.`)}
        ${item("ETF-Mischungen zurückrechnen:", `${A("https://curvo.eu/backtest/", "Curvo Backtest")} (kostenlos, europäische ETFs).`)}
      </ul>
    </article>`;
  }

  // ---------- Anzeige ----------
  function render() {
    const host = $("toolsBody");
    if (!host || $("tools").hidden) { badge(); return; }
    const kept = ["scQ", "alSym", "alPrice", "alCur", "alDir", "alNote"].reduce((o, id) => { const el = $(id); if (el && el.value) o[id] = id === "alCur" && C() ? C().wish(el) : el.value; return o; }, {});
    const act = document.activeElement, focusId = act && act.id && host.contains(act) ? act.id : null;   // Tippen nicht unterbrechen
    const cmpOn = !!(window.DTD.compare && window.DTD.compare.list().length);   // gewählte Aktien oben, sonst die Erklärung weiter unten
    host.innerHTML = (stocks ? "" : `<article class="card"><div class="muted">${loading ? skel("Lade die Aktien-Daten …", 6) : "Noch keine Aktien-Daten vorhanden."}</div></article>`)
      + (cmpOn ? window.DTD.compare.card() : "") + screenerCard() + (window.DTD.noteTrackCard ? window.DTD.noteTrackCard() : "") + (stocks && window.DTD.sectorsCard ? window.DTD.sectorsCard() : "")
      + calendarCard() + insiderCard() + alarmCard() + (window.DTD.compare && !cmpOn ? window.DTD.compare.card() : "") + moreCard() + (window.DTD.lexiconCard ? window.DTD.lexiconCard() : "");
    if (window.DTD.compare) window.DTD.compare.charts();
    if (window.DTD.noteTrackDraw) window.DTD.noteTrackDraw();
    for (const [id, v] of Object.entries(kept)) if ($(id)) { $(id).value = v; if (id === "alCur") $(id).dataset.want = v; }
    if (C()) C().sync("alSym", "alCur");
    const foreign = alarms().find(a => window.DTD.pfCurrency && !["EUR", ""].includes(window.DTD.pfCurrency(a.sym)));
    if (foreign) euroRate(foreign.sym);
    if (focusId && $(focusId)) $(focusId).focus({ preventScroll: true });
    if ($("alSym") && window.DTD.attachSuggest) window.DTD.attachSuggest($("alSym"), { source: text => (stocks && text ? window.DTD.matchStocks(stocks.items, text, 8) : []), onPick: () => { if (C()) C().sync("alSym", "alCur"); alNow(); if ($("alPrice")) $("alPrice").focus(); } });
    alNow();
    badge();
    window.dispatchEvent(new Event("dtd:sections"));
  }
  function readFilters() {
    const v = id => ($(id) ? $(id).value : "");
    return { q: v("scQ"), type: v("scType"), region: v("scRegion"), trend: v("scTrend"), theory: v("scTheory"), ind: v("scInd"),
      minMom: num(v("scMom")), maxBelowHigh: num(v("scHigh")), minBuy: num(v("scBuy")), maxPe: num(v("scPe")), minRevG: num(v("scRev")), minDiv: num(v("scDiv")) };
  }
  document.addEventListener("click", e => {
    const host = $("toolsBody");
    const b = e.target.closest("[data-preset],[data-sort],[data-cal],[data-act]");
    if (!b || !host || !host.contains(b)) return;
    if (b.dataset.preset) { const p = PRESETS[b.dataset.preset]; ui.preset = b.dataset.preset; ui.custom = null; if (p && p.sort) { ui.sort = p.sort; ui.dir = -1; } else if (COLS.some(c => c.key === ui.sort && c.only && c.only !== ui.preset)) { ui.sort = "momRank"; ui.dir = -1; } saveUi(); return render(); }
    if (b.dataset.sort) { ui.dir = ui.sort === b.dataset.sort ? -ui.dir : (b.dataset.sort === "sym" ? 1 : -1); ui.sort = b.dataset.sort; saveUi(); return render(); }
    if (b.dataset.cal) { ui.cal = b.dataset.cal; calAll = false; saveUi(); return render(); }
    if (b.dataset.act === "scrAll" || b.dataset.act === "scrLess") { scrAll = b.dataset.act === "scrAll"; render(); if (!scrAll && $("screener")) $("screener").scrollIntoView({ block: "start" }); return; }
    if (b.dataset.act === "insAll" || b.dataset.act === "insLess") { insAll = b.dataset.act === "insAll"; render(); const sec = document.querySelector('#toolsBody [data-section="Insider"]'); if (!insAll && sec) sec.scrollIntoView({ block: "start" }); return; }
    if (b.dataset.act === "calAll" || b.dataset.act === "calLess") { calAll = b.dataset.act === "calAll"; render(); if (!calAll && $("kalender")) $("kalender").scrollIntoView({ block: "start" }); return; }
    if (b.dataset.act === "scApply") { ui.custom = readFilters(); ui.preset = "all"; return render(); }
    if (b.dataset.act === "scReset") { ui.custom = null; ui.preset = "momentum"; saveUi(); return render(); }
    if (b.dataset.act === "alDel") { const id = b.closest("[data-id]").dataset.id; saveAlarms(alarms().filter(a => a.id !== id)); return render(); }
  });
  document.addEventListener("submit", async e => {
    if (e.target.id !== "alForm") return;
    e.preventDefault();
    const sym = $("alSym").value.trim().toUpperCase(), c = $("alCur");
    if (c && SYM.test(sym) && C().needFx(sym, c.value)) await window.DTD.shared.load("fx").catch(() => null);
    const w = wish(sym);
    if (w && w.err) return toast("Kursalarm", w.err, 7000);
    if (!SYM.test(sym) || !w) return toast("Kursalarm", "Bitte Aktie und Wunschkurs eintragen.", 5000);
    const p = w.p >= 1 ? Math.round(w.p * 100) / 100 : w.p;
    if (c && !c.disabled) C().save(c.value);
    const dir = $("alDir").value || autoDir(sym, p);
    if (!dir) { const d = $("alDir").closest("details"); if (d) d.open = true; $("alDir").focus(); return toast("Kursalarm", "Zu dieser Aktie gibt es hier keinen Kurs. Bitte wählen, ob der Kurs darüber steigen oder darunter fallen soll.", 7000); }
    window.DTD.addAlarm(sym, dir, p, $("alNote").value.trim());
    $("alSym").value = ""; $("alPrice").value = ""; $("alNote").value = "";
    toast("Kursalarm gesetzt", `${nameOf(sym)}: Meldung, sobald der Kurs ${dir === "up" ? "über" : "unter"} ${price(p)}${window.DTD.plan ? window.DTD.plan.sign(sym) : ""}${w.e ? ` (${price(w.e)}\u00a0€)` : ""} ${dir === "up" ? "steigt" : "fällt"}.`, 5000);
    render();
  });
  // erreichte Alarme: Zahl am Reiter und (wenn erlaubt) Browser-Meldung, je Alarm nur einmal
  function badge() {
    const n = stocks ? alarms().filter(a => hit(a)).length : 0, b = $("toolsBadge");
    if (b) { b.textContent = String(n); b.hidden = !n; }
    if (!stocks) return;
    const seen = new Set(store.get("dtd-alarms-seen", []));
    const fresh = alarms().filter(a => hit(a) && !seen.has(a.id));
    if (fresh.length && "Notification" in window && Notification.permission === "granted") {
      for (const a of fresh.slice(0, 5)) { try { new Notification(`RojkoMoney: ${a.sym}`, { body: `Kurs ${a.dir === "up" ? "über" : "unter"} ${price(a.price)} – Alarm erreicht.`, icon: "icons/icon-192.png", tag: a.id }); } catch { /* Handy-Browser ohne Meldungen */ } }
    }
    store.set("dtd-alarms-seen", alarms().filter(a => hit(a)).map(a => a.id));
  }

  async function load(force = false) {
    if (loading || (stocks && !force)) { if (stocks) render(); return; }
    loading = true;
    if (!stocks) render();
    const S = window.DTD.shared;
    const [s, f1, w1, fi] = await Promise.all([S.load("stocks", force), S.load("fund", force), S.load("swing", force), S.load("firms")]);
    if (window.DTD.scoreReady) await window.DTD.scoreReady();
    if (s && Array.isArray(s.items)) stocks = s;
    if (f1 && f1.items) fund = f1;
    if (w1 && Array.isArray(w1.setups)) swing = w1;
    if (fi && fi.firms) firms = fi;
    loading = false;
    render();
  }
  window.DTD.startTools = () => load(false);
  // Branche aus dem Konkurrenz-Vergleich im Screener zeigen (nach Gesamtnote sortiert)
  let dirty = false;   // Filter von außen geändert, während die Werkzeuge verdeckt waren
  window.DTD.screenerIndustry = ind => {
    ui.custom = { ind, type: "Aktie" }; ui.preset = "all"; ui.sort = "note"; ui.dir = -1; saveUi();
    dirty = true;
    if (!$("tools").hidden && stocks) { dirty = false; render(); }
    location.hash = "screener";
  };
  window.addEventListener("dtd:view", e => { if (e.detail === "tools" && dirty && stocks) { dirty = false; render(); } });
  window.addEventListener("dtd:compare", () => { if (!$("tools").hidden && stocks) render(); });
  window.DTD.reloadTools = () => load(true);
  window.DTD.alarmCount = () => alarms().length;
  // Kennzahlen für den Aktien-Check (wird nach dem Zeichnen der Aktie aufgerufen)
  window.DTD.fundData = async () => { if (!fund) { const f = await window.DTD.shared.load("fund"); if (f && f.items) fund = f; } return fund; };
  if (alarms().length) setTimeout(() => load(false), 2000);
})();

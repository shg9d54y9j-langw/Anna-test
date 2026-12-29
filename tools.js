// ---------- Screener, Vergleich und Insider-Käufe (Seite „Suchen“), Quartalszahlen und Branchen (Seite „Markt“) ----------
// Die Funktionen bekannter Börsen-Werkzeuge, gebaut aus den Daten dieser Seite: stocks.json (eToro-Kurse, Analysten und
// Quartalszahlen von Finnhub, an Börsentagen meist zweimal), fund.json (Kennzahlen, Branche, Insider-Geschäfte – nachts von Finnhub),
// swing.json (Kaufregeln). Welche Aktien Ihnen gehören, bleibt nur in diesem Browser.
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
  const ui = Object.assign({ preset: "best", sort: "note", dir: -1, cal: "alle" }, store.get("dtd-tools", {}) || {});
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
  const planLabel = x => { const p = PLAN[planState(x.sym)], P = window.DTD.plan; return x.type === "ETF" && P && planState(x.sym) !== "nodata" ? P.label(P.get(x.sym)) : p; };   // Fonds: „Langfristig jederzeit“, „Nichts zum Halten“ …
  const planState = sym => { const p = window.DTD.plan ? window.DTD.plan.get(sym) : null; return p ? p.state : null; };   // für jede Aktie, nicht nur für die Kaufideen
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
    best: { label: "Beste Gesamtnote", note: "Gesamtnote ab 85, also besser als 85 % aller Werte. Nur US-Aktien, denn nur für sie gibt es alle Bilanzdaten.", f: { minNote: 85, type: "Aktie" }, sort: "note" },
    quality: { label: "Qualität zum fairen Preis", note: "Teilnote Qualität ab 70 (profitabel, solide finanziert) und Bewertung ab 50 (nicht teurer als der Durchschnitt der Branche) – der Ansatz „Quality at a reasonable price“ (Asness, Frazzini & Pedersen 2019).", f: { parts: { quality: 70, value: 50 }, type: "Aktie" }, sort: "note" },
    growthTrend: { label: "Wachstum mit Rückenwind", note: "Teilnote Wachstum ab 75 und Trend ab 60: stark wachsende Firmen, deren Kurs das schon bestätigt.", f: { parts: { growth: 75, trend: 60 }, type: "Aktie" }, sort: "note" },
    calm: { label: "Ruhige Dividendenwerte", note: "Dividendenrendite ab 2,5 % und Teilnote Sicherheit ab 65 (wenig Schwankung, kleine Rückgänge) – für den ruhigeren Teil des Depots.", f: { minDiv: 2.5, parts: { risk: 65 }, type: "Aktie" }, sort: "note" },
    experts: { label: "Experten und Insider", note: "Teilnote Experten ab 85: Analysten überwiegend positiv, zuletzt optimistischer oder Insider kaufen – nur mit Aufwärtstrend.", f: { parts: { experts: 85 }, trend: "up", type: "Aktie" }, sort: "note" },
    momentum: { label: "Momentum-Führer", note: "Momentum unter den besten 15 %, Aufwärtstrend, höchstens 7 % unter dem Jahreshoch – die Regel hinter den Kaufideen.", f: { trend: "up", minMom: 85, maxBelowHigh: 7 } },
    pullback: { label: "Rücksetzer im Aufwärtstrend", note: "Aufwärtstrend, aber zurück am 50-Tage-Schnitt (−3 % bis +2 %): klassische Kaufzone.", f: { trend: "up", d50min: -3, d50max: 2 } },
    highs: { label: "Neue Jahreshochs", note: "Höchstens 1 % unter dem 52-Wochen-Hoch.", f: { maxBelowHigh: 1 } },
    analysts: { label: "Analysten-Favoriten", note: "Mindestens 70 % der Analysten sagen Kauf (ab 5 Analysten), Aufwärtstrend.", f: { minBuy: 70, trend: "up" } },
    insider: { label: "Insider kaufen", note: "Mindestens zwei Insider haben in den letzten 90 Tagen am Markt gekauft (nur Firmen mit Sitz in den USA – sie melden nach SEC-Formular 4).", f: { minBuyers: 2 } },
    value: { label: "Wachstum zum fairen Preis", note: "KGV zwischen 0 und 25, Umsatz wächst um mehr als 10 %.", f: { maxPe: 25, minRevG: 10 } },
    earnings: { label: "Nach starken Zahlen", note: "Gewinn je Aktie mindestens 5 % über der Erwartung, gemeldet in den letzten 45 Tagen, Kurs über dem 50-Tage-Schnitt. Nach positiven Überraschungen driftet der Kurs oft noch Wochen nach (Bernard &amp; Thomas 1989) – bei großen, viel beachteten Aktien heute deutlich schwächer (Martineau 2022). Haltedauer etwa bis 3 Monate nach der Meldung; Kauf, Stop und Verkaufslinie auf der Seite der Aktie.", f: { minSurprise: 5, d50min: 0 }, sort: "surprise", phoneHide: ["momRank"] },
    risers: { label: "Aufsteiger", note: "Gesamtnote um mindestens 15 Punkte gestiegen (zum Stand vor einem Monat, solange es den noch nicht gibt: vor einer Woche) und jetzt mindestens 60. Steigende Noten zeigen, dass sich Trend, Zahlen oder Analysten verbessern. Die Seite merkt sich die Noten seit dem 10.11.2026 – die ersten Vergleiche gibt es nach einer Woche.", f: { minRise: 15, minNote: 60, type: "Aktie" }, sort: "dnote" },
    finance: { label: "Finanzstark im Aufwärtstrend", note: "Finanzkraft-Ampel grün (mindestens 70 % der Punkte nach dem Piotroski-Prinzip: Gewinn, Geldzufluss, sinkende Schulden, steigende Liquidität, Marge und Effizienz) und Aufwärtstrend. Firmen mit hohen Punkten schlugen schwache in Studien deutlich (Piotroski 2000) – Jahreswerte von Finnhub, nur US-Aktien.", f: { fsGreen: true, trend: "up", type: "Aktie" }, sort: "fs" },
    dividend: { label: "Dividende", note: "Dividendenrendite ab 3 %, kein Abwärtstrend.", f: { minDiv: 3, trend: "notdown" } },
    theory: { label: "Zukunftsfirmen", note: "Alle Firmen mit Steckbrief unter „Wissen“.", f: { theory: "all" } },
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
      if (!q && (x.type === "Aktie" ? pennyStock(x) : window.DTD.shared.noHold(x))) return false;   // Pennystocks, gehebelte Fonds und Terminkontrakte nur, wer sie namentlich sucht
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
  // Am Handy steht der Trend unter dem Namen statt in einer eigenen Spalte: So bleibt Platz für den ganzen Namen
  const LONG = { up: "Aufwärts", flat: "Uneinheitlich", down: "Abwärts", nodata: "" };
  const under = x => { const t = trendOf(x); return LONG[t] ? ` <span class="mob light ${TREND[t][1]}">${LONG[t]}</span>` : ""; };
  const COLS = [
    { key: "sym", label: "Aktie", get: x => x.sym, cell: x => `<span class="scr-who">${window.DTD.watch ? window.DTD.watch.star(x.sym, "sm") : ""}${whoBtn(x.sym, x.name, "scr-name").replace("</small>", `${under(x)}</small>`)}</span>` },
    { key: "last", label: "Kurs", num: true, opt: true, get: x => x.last, cell: x => price(x.last) },
    { key: "ret12m", label: "12 Mon.", num: true, get: x => x.ret12m, cell: x => pc(x.ret12m, 0) },
    { key: "note", label: "Note", num: true, get: x => { const s = window.DTD.score && window.DTD.score(x.sym); return s && Number.isFinite(s.note) ? s.note : null; }, cell: x => { const s = window.DTD.score && window.DTD.score(x.sym); return s && Number.isFinite(s.note) ? `<b class="${window.DTD.scoreTone(s.note)}">${s.note}</b>` : `<span class="muted">–</span>`; } },
    { key: "dnote", label: "Δ Note", num: true, opt: true, wide: true, get: x => { const h = window.DTD.noteHistory && window.DTD.noteHistory(x.sym); return h && fin(h.delta) ? h.delta : null; }, cell: x => { const h = window.DTD.noteHistory && window.DTD.noteHistory(x.sym); return h && fin(h.delta) ? `<span class="${h.delta > 0 ? "up" : h.delta < 0 ? "down" : ""}" title="zum Stand ${h.base === "m1" ? "vor einem Monat" : "vor einer Woche"}">${h.delta > 0 ? "+" : ""}${fmt(h.delta, 0)}</span>` : `<span class="muted">–</span>`; } },
    { key: "fs", label: "Finanz", num: true, opt: true, wide: true, get: x => { const fsd = window.DTD.finStrength && window.DTD.finStrength(x.sym); return fsd ? fsd.p / fsd.n : null; }, cell: x => { const fsd = window.DTD.finStrength && window.DTD.finStrength(x.sym); return fsd ? `<span class="fs-dot ${fsd.light}" title="Finanzkraft ${fsd.label}: ${fsd.p} von ${fsd.n} Punkten" aria-label="Finanzkraft ${fsd.label}, ${fsd.p} von ${fsd.n}"></span>${fsd.p}/${fsd.n}` : `<span class="muted">–</span>`; } },
    { key: "momRank", label: "Mom.", num: true, opt: true, get: x => x.momRank, cell: x => (Number.isFinite(x.momRank) ? x.momRank : "–") },
    { key: "trend", label: "Trend", desk: true, get: x => ({ up: 2, flat: 1, down: 0, nodata: -1 })[trendOf(x)], cell: x => { const [l, c] = TREND[trendOf(x)]; return `<span class="light ${c}">${l}</span>`; } },
    { key: "dHi52", label: "zum Hoch", num: true, opt: true, wide: true, get: x => x.dHi52, cell: x => pc(x.dHi52, 0) },
    { key: "pe", label: "KGV", num: true, opt: true, get: x => F(x.sym).pe, cell: x => (Number.isFinite(F(x.sym).pe) ? fmt(F(x.sym).pe, 1) : "–") },
    { key: "revG", label: "Umsatz +", num: true, opt: true, wide: true, get: x => F(x.sym).revG, cell: x => pc(F(x.sym).revG, 0) },
    { key: "buy", label: "Analysten", num: true, opt: true, wide: true, get: x => buyPct(x), cell: x => (Number.isFinite(buyPct(x)) ? `${fmt(buyPct(x), 0)} %` : "–") },
    { key: "surprise", label: "Zahlen", num: true, only: "earnings", get: x => surprise(x), cell: x => `${pc(surprise(x), 0)}<div class="muted small">${x.lastEarn ? new Date(`${x.lastEarn.date}T12:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) : ""}</div>` },
    { key: "plan", label: "Plan", opt: true, get: x => planState(x.sym) || "", cell: x => { const p = planLabel(x); return p ? `<span class="light ${p[1]}">${p[0]}</span>` : `<span class="muted">–</span>`; } },
  ];
  function screenerCard() {
    const f = filter(), rows = screen(f);
    const cols = COLS.filter(c => !c.only || c.only === ui.preset);
    const hide = new Set((PRESETS[ui.preset] || {}).phoneHide || []);
    const cls = c => `${c.num ? "num " : ""}${c.opt || hide.has(c.key) ? "opt" : ""}${c.wide && c.key !== ui.sort ? " wide" : ""}${c.desk ? " desk" : ""}`;
    const col = cols.find(c => c.key === ui.sort) || cols.find(c => c.key === "momRank");
    rows.sort((a, b) => { const va = col.get(a), vb = col.get(b); if (va === vb) return 0; if (va === null || va === undefined || va === "") return 1; if (vb === null || vb === undefined || vb === "") return -1; return (va < vb ? -1 : 1) * ui.dir; });
    const inds = fund ? [...new Set(Object.values(fund.items).map(x => x.ind).filter(Boolean))].sort() : [];
    const sel = (id, opts, val) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val ?? "") ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    const inp = (id, val, ph) => `<input id="${id}" inputmode="decimal" value="${val ?? ""}" placeholder="${ph}">`;
    const noFund = !fund ? "Die Bilanzdaten sind gerade nicht erreichbar, daher fehlen viele Noten. „Momentum-Führer“ und „Neue Jahreshochs“ gehen trotzdem." : !fund.available.insider ? "Insider-Daten liefert Finnhub im Gratis-Tarif nicht – dafür OpenInsider (unten)." : "";
    return `<article class="card" data-section="Screener" id="screener">
      <div class="card-head"><h2 class="card-title">Screener</h2><span class="muted small">${stocks ? `${rows.length} von ${stocks.items.length} Werten` : "lade …"}</span></div>
      <div class="seg wrap-seg" role="group" aria-label="Vorlagen">${Object.entries(PRESETS).map(([k, p]) => `<button type="button" data-preset="${k}" aria-pressed="${ui.preset === k}">${p.label}</button>`).join("")}</div>
      <p class="muted small" style="margin:8px 0 0">${(PRESETS[ui.preset] || PRESETS.all).note}${noFund ? ` ${noFund}` : ""}</p>
      <details class="scr-more" data-keep="scEigen"${ui.custom && Object.keys(ui.custom).length ? " open" : ""}><summary>Eigene Filter</summary>
        <div class="calc scr-grid">
          <label>Suche<input id="scQ" value="${esc(f.q || "")}" placeholder="Name oder Kürzel"></label>
          <label>Art${sel("scType", [["Aktie", "Aktien"], ["ETF", "ETFs"], ["all", "Alle"]], f.type)}</label>
          <label>Region${sel("scRegion", [["all", "Alle"], ["us", "USA"], ["eu", "Europa"], ["de", "· Deutschland"], ["at", "· Österreich"], ["ch", "· Schweiz"], ["asia", "Asien"]], f.region)}</label>
          <label>Trend${sel("scTrend", [["", "egal"], ["up", "Aufwärts"], ["notdown", "kein Abwärtstrend"], ["down", "Abwärts"]], f.trend)}</label>
          <label>Zukunftsthema${sel("scTheory", [["", "egal"], ["all", "alle Zukunftsfirmen"], ...themeSets().map(t => [t.key, themeName(t.key)])], f.theory)}</label>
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
      <div class="table-wrap scr-wrap" style="margin-top:12px"><table class="scr"><thead><tr>${cols.map(c => `<th class="${cls(c)}"><button type="button" class="th-btn" data-sort="${c.key}">${c.label}${ui.sort === c.key ? (ui.dir < 0 ? " ↓" : " ↑") : ""}</button></th>`).join("")}</tr></thead>
        <tbody>${rows.slice(0, scrMax()).map(x => `<tr>${cols.map(c => `<td class="${cls(c)}">${c.cell(x)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${cols.length}" class="muted">Kein Wert erfüllt alle Bedingungen.</td></tr>`}</tbody></table></div>
      ${rows.length > SCR_LIMIT && !allOpen() ? `<button type="button" class="btn ghost more-btn" data-act="${scrAll ? "scrLess" : "scrAll"}" aria-expanded="${scrAll}">${scrAll ? "Weniger zeigen" : `Mehr zeigen (${Math.min(rows.length, 120)})`}</button>` : ""}
      ${rows.length > 120 && scrMax() === 120 ? `<p class="hint">Gezeigt werden die ersten 120 – enger filtern oder anders sortieren.</p>` : ""}
      <p class="hint">Antippen öffnet die Seite der Aktie. Momentum-Rang 100 heißt: stärkste Rendite der letzten 12 Monate, ohne den letzten Monat.</p>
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
    const row = x => `<div class="cal-row"><span class="cal-name">${whoBtn(x.sym, x.name)}${mine.has(x.sym) ? ` <span class="light green">Ihre Aktie</span>` : ""}${ideas.has(x.sym) ? ` <span class="light yellow">Kaufidee</span>` : ""}</span>
        <span class="muted small">${[HOUR[x.earn.hour], Number.isFinite(x.earn.eps) ? `erwartet ${fmt(x.earn.eps, 2)} je Aktie` : "", x.lastEarn && Number.isFinite(x.lastEarn.surprisePct) ? `letztes Mal ${sign(x.lastEarn.surprisePct, 0)} %` : ""].filter(Boolean).join(" · ") || "Uhrzeit noch offen"}</span></div>`;
    const recent = stocks.items.filter(x => x.lastEarn && Number.isFinite(x.lastEarn.surprisePct) && x.lastEarn.date >= new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10) && pick(x))
      .sort((a, b) => Math.abs(b.lastEarn.surprisePct) - Math.abs(a.lastEarn.surprisePct)).slice(0, 12);
    return `<article class="card" data-section="Kalender" id="kalender" data-fold="kalender">
      <div class="card-head"><h2 class="card-title">Quartalszahlen</h2><span class="muted small">${up.length} in 4 Wochen</span></div>
      <div class="seg wrap-seg" role="group" aria-label="Auswahl">${[["alle", "Alle"], ["meine", `Meine Aktien (${mine.size})`], ["ideen", "Kaufideen"], ["theorie", "Zukunftsfirmen"]].map(([k, l]) => `<button type="button" data-cal="${k}" aria-pressed="${ui.cal === k}">${l}</button>`).join("")}</div>
      ${days.size ? `<div class="cal">${calDays(days, row)}</div>${up.length > CAL_LIMIT ? `<button type="button" class="btn ghost more-btn" data-act="${calAll ? "calLess" : "calAll"}" aria-expanded="${calAll}">${calAll ? "Weniger zeigen" : `Alle ${up.length} Termine zeigen`}</button>` : ""}` : `<p class="muted" style="margin-top:12px">In den nächsten 4 Wochen keine Termine in dieser Auswahl.</p>`}
      ${recent.length ? `<h3 class="swing-h3">Zuletzt gemeldet (14 Tage): größte Überraschungen</h3><div class="chips">${recent.map(x => nameChip(x.sym, x.name, pc(x.lastEarn.surprisePct, 0))).join(" ")}</div>` : ""}
      <p class="hint">An Zahlentagen springt der Kurs oft über den Stop hinweg. Deshalb gibt es 10 Tage vorher keine neue Kaufidee.</p>
    </article>`;
  }

  // ---------- Insider-Käufe ----------
  const INS_LIMIT = 10;
  let insAll = false;
  function insiderCard() {
    const has = fund && fund.available && fund.available.insider;
    if (!has) {
      return `<article class="card" id="insider" data-section="Insider" data-fold="insider">
        <div class="card-head"><h2 class="card-title">Insider-Käufe</h2></div>
        <p class="small">${!fund ? "Die Insider-Daten kommen mit dem ersten nächtlichen Kennzahlen-Lauf." : "Finnhub liefert im aktuellen Tarif keine Insider-Daten."} Bis dahin: ${A("http://openinsider.com/latest-cluster-buys", "OpenInsider – Käufe mehrerer Insider")} (kostenlos, US-Aktien).</p>
      </article>`;
    }
    const map = new Map(stocks ? stocks.items.map(x => [x.sym, x]) : []);
    // zuerst US-Firmen (SEC-Formular 4), darunter höchstens 5 Firmen mit Sitz im Ausland und Käufen mehrerer Insider
    const all = Object.entries(fund.items).filter(([, v]) => v.ins && v.ins.buys > 0).map(([sym, v]) => ({ sym, x: map.get(sym), ins: v.ins, cty: foreign(v) ? v.cty : "" })).filter(r => !(r.x && pennyStock(r.x)));
    const by = (a, b) => b.ins.buyers - a.ins.buyers || b.ins.buyVal - a.ins.buyVal;
    const list = [...all.filter(r => !r.cty).sort(by).slice(0, 25), ...all.filter(r => r.cty && r.ins.buyers >= 2).sort(by).slice(0, 5)];
    const shownList = insAll ? list : list.slice(0, INS_LIMIT);   // zuerst die zehn stärksten, der Rest per Knopf
    const rows = shownList.map(r => `<tr><td>${whoBtn(r.sym, r.x && r.x.name, "scr-name")}${r.cty ? `<div class="muted small" title="Sitz außerhalb der USA – meist keine Meldung nach SEC-Formular 4">Sitz ${esc(r.cty)}</div>` : ""}</td>
        <td class="num">${r.ins.buyers}</td><td class="num">${big(r.ins.buyVal)}</td><td class="num opt">${dDate(r.ins.lastBuy)}</td><td class="num opt">${r.ins.sellers}</td>
        <td>${r.x ? (() => { const [l, c] = TREND[trendOf(r.x)]; return `<span class="light ${c}">${l}</span>`; })() : "–"}</td>
        <td class="opt">${A(`http://openinsider.com/screener?s=${encodeURIComponent(r.sym)}`, "Details ↗")}</td></tr>`).join("");
    return `<article class="card" id="insider" data-section="Insider" data-fold="insider">
      <div class="card-head"><h2 class="card-title">Insider-Käufe</h2><span class="muted small">letzte 90 Tage</span></div>
      <p class="muted small" style="margin:0 0 12px">US-Aktien, Stand ${new Date(fund.updated).toLocaleDateString("de-DE")}. Vorstände und Aufsichtsräte, die mit eigenem Geld am Markt kaufen (SEC-Formular 4, Code P). Laut Forschung haben vor allem gezielte Käufe Aussagekraft, Verkäufe kaum – sie haben oft private Gründe (${A("https://doi.org/10.1111/j.1540-6261.2012.01740.x", "Cohen, Malloy &amp; Pomorski 2012")}).</p>
      ${rows ? `<div class="table-wrap"><table class="scr"><thead><tr><th>Aktie</th><th class="num">Käufer</th><th class="num">gekauft für</th><th class="num opt">letzter Kauf</th><th class="num opt">Verkäufer</th><th>Trend</th><th class="opt">Quelle</th></tr></thead><tbody>${rows}</tbody></table></div>${list.length > INS_LIMIT ? `<button type="button" class="btn ghost more-btn" data-act="${insAll ? "insLess" : "insAll"}" aria-expanded="${insAll}">${insAll ? "Weniger zeigen" : `Alle ${list.length} zeigen`}</button>` : ""}` : `<p class="muted">In den letzten 90 Tagen keine Insider-Käufe in den Aktien dieser Seite.</p>`}
      <p class="hint">Am stärksten gilt ein Kauf mehrerer Insider in einem Aufwärtstrend. Gegen den Trend lieber abwarten. Firmen mit Sitz außerhalb der USA (Kennzeichen „Sitz …“, unten in der Liste) melden meist nicht nach SEC-Formular 4 – ihre Zahlen stammen aus anderen Quellen und sind nur eingeschränkt vergleichbar.</p>
    </article>`;
  }

  // ---------- Was sich nicht nachbauen lässt ----------
  function moreCard() {
    const item = (t, body) => `<li><b>${t}</b> ${body}</li>`;
    return `<article class="card" data-section="Mehr" data-fold="toolsMehr">
      <div class="card-head"><h2 class="card-title">Weitere Werkzeuge</h2><span class="muted small">beim Anbieter</span></div>
      <ul class="checklist">
        ${item("Telefonkonferenzen zu Quartalszahlen:", `live und als Mitschrift in der kostenlosen ${A("https://quartr.com/app", "Quartr-App")} – Ton und Mitschriften lassen sich nicht frei einbinden.`)}
        ${item("Was große Investoren halten:", `${A("https://dataroma.com/", "Dataroma")} zeigt die Depots bekannter Investoren aus den Pflichtmeldungen (bis zu 45 Tage verzögert). Auf der Seite jeder Aktie führt ein Link direkt dorthin.`)}
        ${item("Kursalarme in Echtzeit:", `in der App Ihres Brokers oder bei ${A("https://www.tradingview.com/", "TradingView")} (kostenloses Konto). Ihre <a href="#alarme">Kursalarme</a> hier werden nur mit jedem neuen Kursstand geprüft, an Börsentagen meist zweimal.`)}
        ${item("Depot über mehrere Broker:", `${A("https://www.portfolio-performance.info/", "Portfolio Performance")} (kostenlos, am Computer) – sobald echtes Geld bei mehreren Anbietern liegt.`)}
        ${item("ETF-Mischungen zurückrechnen:", `${A("https://curvo.eu/backtest/", "Curvo Backtest")} (kostenlos, europäische ETFs).`)}
      </ul>
    </article>`;
  }

  // ---------- Anzeige ----------
  // Zwei Seiten zeigen diese Karten: Suchen (Screener, Vergleich, Note-Bilanz, Insider) und Markt (Branchen, Quartalszahlen)
  const shown = id => { const v = $(id); return !!v && !v.hidden; };
  function render() {
    if (shown("suchen")) drawSearch();
    if (shown("markt")) drawMarket();
  }
  const waiting = () => (stocks ? "" : `<article class="card"><div class="muted">${loading ? skel("Lade die Aktien-Daten …", 6) : "Noch keine Aktien-Daten vorhanden."}</div></article>`);
  // Kommen neue Daten, während jemand die eigenen Filter ausfüllt, bleiben die Eingaben und der Cursor. Nach „Filtern“, einer Vorlage
  // oder „Zurücksetzen“ (setFilter) gilt, was dort gewählt wurde.
  let chosen = false;
  const drawnValue = e => (e.tagName === "SELECT" ? ([...e.options].find(o => o.defaultSelected) || e.options[0] || {}).value : e.defaultValue);
  function drawSearch() {
    const host = $("toolsBody"), act = document.activeElement, back = act && act.id && host.contains(act) ? [act.id, caretOf(act)] : null;
    const typed = chosen ? [] : [...host.querySelectorAll(".scr-grid input, .scr-grid select")].filter(e => e.value !== drawnValue(e)).map(e => [e.id, e.value]);
    chosen = false;
    const cmpOn = !!(window.DTD.compare && window.DTD.compare.list().length);   // gewählte Aktien oben, sonst die Erklärung weiter unten
    redraw(host, waiting() + (cmpOn ? window.DTD.compare.card() : "") + screenerCard() + (window.DTD.compare && !cmpOn ? window.DTD.compare.card() : "")
      + insiderCard() + (window.DTD.noteTrackCard ? window.DTD.noteTrackCard() : "") + moreCard());
    if (window.DTD.compare) window.DTD.compare.charts();
    if (window.DTD.noteTrackDraw) window.DTD.noteTrackDraw();
    for (const [id, v] of typed) if ($(id)) $(id).value = v;
    if (back) caretBack($(back[0]), back[1]);
    window.dispatchEvent(new Event("dtd:sections"));
  }
  function drawMarket() {
    redraw($("marktTermine"), calendarCard());
    redraw($("marktBranchen"), stocks && window.DTD.sectorsCard ? window.DTD.sectorsCard() : "");
    window.dispatchEvent(new Event("dtd:sections"));
  }
  function readFilters() {
    const v = id => ($(id) ? $(id).value : "");
    return { q: v("scQ"), type: v("scType"), region: v("scRegion"), trend: v("scTrend"), theory: v("scTheory"), ind: v("scInd"),
      minMom: num(v("scMom")), maxBelowHigh: num(v("scHigh")), minBuy: num(v("scBuy")), maxPe: num(v("scPe")), minRevG: num(v("scRev")), minDiv: num(v("scDiv")) };
  }
  const setFilter = c => { ui.custom = c; chosen = true; };
  const applyFilters = () => { setFilter(readFilters()); ui.preset = "all"; render(); };
  document.addEventListener("keydown", e => {   // Eingabetaste im Filterfeld wirkt wie „Filtern“
    if (e.key !== "Enter" || !e.target.closest || !e.target.closest("#screener .scr-grid input")) return;
    e.preventDefault(); applyFilters();
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-preset],[data-sort],[data-cal],[data-act]");
    if (!b || !b.closest("#toolsBody, #marktTermine")) return;
    if (b.dataset.preset) { const p = PRESETS[b.dataset.preset]; ui.preset = b.dataset.preset; setFilter(null); if (p && p.sort) { ui.sort = p.sort; ui.dir = -1; } else if (COLS.some(c => c.key === ui.sort && c.only && c.only !== ui.preset)) { ui.sort = "momRank"; ui.dir = -1; } saveUi(); return render(); }
    if (b.dataset.sort) { ui.dir = ui.sort === b.dataset.sort ? -ui.dir : (b.dataset.sort === "sym" ? 1 : -1); ui.sort = b.dataset.sort; saveUi(); return render(); }
    if (b.dataset.cal) { ui.cal = b.dataset.cal; calAll = false; saveUi(); return render(); }
    if (b.dataset.act === "scrAll" || b.dataset.act === "scrLess") { scrAll = b.dataset.act === "scrAll"; render(); if (!scrAll && $("screener")) $("screener").scrollIntoView({ block: "start" }); return; }
    if (b.dataset.act === "insAll" || b.dataset.act === "insLess") { insAll = b.dataset.act === "insAll"; render(); if (!insAll && $("insider")) $("insider").scrollIntoView({ block: "start" }); return; }
    if (b.dataset.act === "calAll" || b.dataset.act === "calLess") { calAll = b.dataset.act === "calAll"; render(); if (!calAll && $("kalender")) $("kalender").scrollIntoView({ block: "start" }); return; }
    if (b.dataset.act === "scApply") return applyFilters();
    if (b.dataset.act === "scReset") { setFilter(null); ui.preset = "best"; ui.sort = "note"; ui.dir = -1; saveUi(); return render(); }
  });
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
  window.DTD.screenerIndustry = ind => {
    setFilter({ ind, type: "Aktie" }); ui.preset = "all"; ui.sort = "note"; ui.dir = -1; saveUi();
    location.hash = "screener";
  };
  // beide Seiten beim Öffnen neu zeichnen (Filter, Vergleich oder Depot können sich inzwischen geändert haben)
  window.addEventListener("dtd:view", e => { if ((e.detail === "suchen" || e.detail === "markt") && stocks) render(); });
  window.addEventListener("dtd:compare", () => { if (stocks) render(); });
  window.DTD.reloadTools = () => load(true);
  // Kennzahlen für die Seite der Aktie (wird nach dem Zeichnen der Aktie aufgerufen)
  window.DTD.fundData = async () => { if (!fund) { const f = await window.DTD.shared.load("fund"); if (f && f.items) fund = f; } return fund; };
})();

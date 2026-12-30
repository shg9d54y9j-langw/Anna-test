// =====================================================================
// RojkoMoney – Grundfunktionen: Hilfsfunktionen, Reiter, Börsenzeiten,
// TradingView-Grafiken, Setup- und Copy-Rechner, Journal.
// =====================================================================

// ---------- Hilfsfunktionen (auch von compare.js, daily.js, overview.js genutzt) ----------
const $ = id => document.getElementById(id);
// Farben für Diagramme und Widgets (gleiche Werte wie in style.css; Reihenfarben gegen beide Flächen und auf Farbfehlsichtigkeit geprüft)
// Grün und Rot nur für Gewinn und Verlust; Linien sonst in Tintenblau, Gold und Grau (dazu Strichart und Beschriftung)
// Farbschema (theme.js setzt es vor dem ersten Zeichnen): Diagramme und TradingView-Fenster in passenden Farben
const LIGHT_THEME = document.documentElement.dataset.theme !== "dark";
const PAL = LIGHT_THEME
  ? { up: "#17734a", down: "#b3263a", surface: "#ffffff", series1: "#2b5c98", series2: "#b0803a", gray: "#87919c", ink: "#17222e" }
  : { up: "#56c794", down: "#f0808c", surface: "#171f28", series1: "#6f9fd8", series2: "#c9a052", gray: "#7f8b97", ink: "#eef1f4" };
const TV = LIGHT_THEME ? { theme: "light", bg: "#ffffff", grid: "rgba(23,34,46,0.07)", muted: "#5d6976", hover: "rgba(23,34,46,0.05)" }
  : { theme: "dark", bg: "#171f28", grid: "rgba(214,224,235,0.08)", muted: "#98a4b0", hover: "rgba(214,224,235,0.08)" };
// Zahlen deutsch formatiert; je Nachkommastellen ein Formatierer (toLocaleString mit Optionen baut sonst bei jedem Aufruf einen
// neuen – in großen Tabellen war das der teuerste Teil beim Zeichnen)
const NUMF = new Map();
const fmt = (n, d = 2) => {
  if (!Number.isFinite(n)) return "–";
  let f = NUMF.get(d);
  if (!f) { f = new Intl.NumberFormat("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d }); NUMF.set(d, f); }
  const t = f.format(n);
  return t[0] === "-" ? (/[1-9]/.test(t) ? `−${t.slice(1)}` : t.slice(1)) : t;   // echtes Minuszeichen, kein „-0,0“
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const kpi = (lbl, val, cls = "") => `<div class="kpi"><div class="lbl">${lbl}</div><div class="val ${cls}">${val}</div></div>`;
const v = x => `<span class="v">${x}</span>`;
// Tag der letzten Kursbewegung in Worten: „heute“, „gestern“, der Wochentag (am Wochenende stammt der Kurs vom Freitag) oder das Datum
const DAY_VIENNA = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" });
const dayWord = (iso, long = false) => {
  const d = String(iso || "").slice(0, 10), t = Date.parse(`${d}T12:00:00Z`);
  if (!Number.isFinite(t)) return "zuletzt";
  const n = Math.round((Date.parse(`${DAY_VIENNA.format(new Date())}T12:00:00Z`) - t) / 864e5);
  if (n <= 0) return "heute";
  if (n === 1) return "gestern";
  return n < 7 ? new Date(t).toLocaleDateString("de-DE", { weekday: long ? "long" : "short", timeZone: "UTC" }) : new Date(t).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
};
const warnBox = list => list.map(w => `<div class="warn">⚠ ${w}</div>`).join("");
const store = {
  get(k, d = null) { try { const x = localStorage.getItem(k); return x === null ? d : JSON.parse(x); } catch { return d; } },
  set(k, val) { try { localStorage.setItem(k, JSON.stringify(val)); } catch {} },
};
window.DTD = window.DTD || {};
// Zuletzt getippt (oder geklickt) oder mit der Tastatur bedient? Danach richtet sich der Rahmen um angewählte Knöpfe (style.css, data-by)
for (const [ev, by] of [["pointerdown", "tap"], ["keydown", "key"]]) window.addEventListener(ev, () => { document.documentElement.dataset.by = by; }, { capture: true, passive: true });
// Cursor nach dem Neuzeichnen zurück an dieselbe Stelle, damit beim Tippen kein Buchstabe verloren geht
const caretOf = el => (el && /^(text|search|tel|url|password|textarea)$/.test(el.type) ? [el.selectionStart, el.selectionEnd] : null);
function caretBack(el, pos) {
  if (!el) return;
  if (document.activeElement !== el) el.focus({ preventScroll: true });
  if (pos && caretOf(el)) el.setSelectionRange(...pos);
}
// Neu zeichnen, ohne dass aufgeklappte Zeilen (details mit data-keep) wieder zufallen
// Zahl und Einheit bleiben in einer Zeile: „1 %“, „20 €“ – nur im sichtbaren Text, Attribute (value, data-…, aria-label) bleiben, wie sie sind
const tie = html => String(html).replace(/(\d) (?=[%€$](?![\w{]))(?![^<>]*>)/g, "$1\u00a0");
const redraw = (host, html) => {
  const open = new Set([...host.querySelectorAll("details[open][data-keep]")].map(d => d.dataset.keep));
  host.innerHTML = tie(html);
  if (open.size) host.querySelectorAll("details[data-keep]").forEach(d => { if (open.has(d.dataset.keep)) d.open = true; });
};
// Zeile zum Aufklappen, überall gleich (Depot, Watchlist, Markt, Ideen): links Name und Lage, rechts Wert, beim Antippen die Details
const foldRow = ({ key, name, sub = "", tag = "", state = "", mid = "", val = "–", small = "", cls = "", attrs = "", body = "" }) => `<details class="pf-card ${cls}" data-keep="${esc(key)}"${attrs}>
    <summary class="pf-row"><span class="pf-who"><b>${esc(name)}</b>${tag}${sub ? `<small>${esc(sub)}</small>` : ""}</span><span class="pf-state">${state}</span>${mid ? `<span class="pf-mid">${mid}</span>` : ""}<span class="pf-worth"><b class="num">${val}</b><small class="num">${small}</small></span></summary>
    <div class="pf-body">${body}</div></details>`;
// Firmenname ohne Rechtsform und Börsenzusatz: „NVIDIA Corporation“ → „NVIDIA“
const KNOWN = { "Muenchener Rueck": "Münchener Rück", "Hannover Rueck": "Hannover Rück", "Duerr": "Dürr", "Stroeer": "Ströer", "Kuehne & Nagel International": "Kühne + Nagel", "Advanced Micro Devices": "AMD", "Taiwan Semiconductor Manufacturing": "TSMC", "International Business Machines": "IBM", "Deutsche Boerse": "Deutsche Börse", "Hims & Hers Health": "Hims & Hers", "Tesla Motors": "Tesla", "Amazon.com": "Amazon", "GlaxoSmithKline": "GSK", "BlackStone": "Blackstone", "The Swatch": "Swatch", "Soundhound Ai": "SoundHound AI", "Amadeus IT Hold -A": "Amadeus", "Petroleo Brasileiro Petrobras": "Petrobras" };
const shortName = n => {
  let t = String(n || "").trim();
  // Zusätze am Ende können gehäuft sein: „Alphabet Inc Class A“, „Sandisk Corp/DE“, „Sea Ltd-ADR“, „The Swatch Group SA - B Shares“
  for (let i = 0; i < 3; i++) t = t.replace(/\s*\((?:The|ADR|NEW|DE|Class [A-C])\)|(?:\s*-\s*|\s+)(?:ADR|GDR|ADS|Class [A-C]|[A-C] Shares?)$|\s+Ser\.?\s?[A-C]$|\s+in München$|\/(?:[A-Z]{2}|NEW)$/gi, "").replace(/(\b(?:Inc|Corp|Co|Ltd)\.?)(?:-|\s+)[A-C]$/i, "$1").trim();
  t = t.replace(/,?\s+(?:Inc|Incorporated|Corp|Corporation|PLC|Ltd|Limited|AG|SE|N\.?V|S\.?A|S\.?p\.?A|SpA|AB|ASA|A\/S|Co|Company|Holdings?|Group|KGaA|GmbH|Aktiengesellschaft|L\.?P|Oyj|OAO|OJSC)\b\.?(?=\s|,|$)/gi, "").replace(/\s+(?:&|and)$/i, "").replace(/[,.\s-]+$/, "").trim();
  return KNOWN[t] || (t.length >= 2 ? t : String(n || ""));
};
// Prozent mit Vorzeichen und Farbe: was gerundet null ist, bleibt neutral; Zahl und Zeichen bleiben in einer Zeile (.pc)
const pcHtml = (x, d = 1) => { if (!Number.isFinite(x)) return "–"; const r = Number(x.toFixed(d)); return `<span class="pc${r < 0 ? " down" : r > 0 ? " up" : ""}">${r > 0 ? "+" : ""}${fmt(x, d)} %</span>`; };
// Branchen von Finnhub auf Deutsch
const IND_DE = { "Technology": "Software und IT", "Media": "Medien", "Financial Services": "Finanzdienste", "Semiconductors": "Halbleiter", "Biotechnology": "Biotechnologie", "Retail": "Handel", "Pharmaceuticals": "Pharma", "Energy": "Energie", "Health Care": "Gesundheit", "Real Estate": "Immobilien", "Metals & Mining": "Metalle und Bergbau", "Automobiles": "Autobauer", "Aerospace & Defense": "Luftfahrt und Rüstung", "Electrical Equipment": "Elektrotechnik", "Hotels, Restaurants & Leisure": "Hotels und Gastronomie", "Textiles, Apparel & Luxury Goods": "Mode und Luxus", "Food Products": "Lebensmittel", "Banking": "Banken", "Machinery": "Maschinenbau", "Telecommunication": "Telekom", "Life Sciences Tools & Services": "Labortechnik", "Consumer products": "Konsumgüter", "Beverages": "Getränke", "Airlines": "Fluglinien", "Professional Services": "Beratung und Dienste", "Chemicals": "Chemie", "Road & Rail": "Bahn und Straße", "Utilities": "Versorger", "Industrial Conglomerates": "Mischkonzerne", "Insurance": "Versicherungen", "Tobacco": "Tabak", "Communications": "Kommunikation", "Marine": "Schifffahrt", "Auto Components": "Autozulieferer", "Diversified Consumer Services": "Dienste für Verbraucher", "Leisure Products": "Freizeitprodukte", "Logistics & Transportation": "Logistik", "Commercial Services & Supplies": "Firmendienste", "Distributors": "Großhandel" };
const indName = i => IND_DE[i] || i;
// Pennystock: unter 1 der Kurswährung, in London unter 50 Pence – oft Pleite- oder Mantelfirmen. Sie stehen in keiner Liste, sind über
// die Suche aber zu finden (gleiche Regel wie in scripts/swing-planner.mjs)
const pennyStock = x => !(x.last >= (/\.L$/i.test(x.sym) ? 50 : 1));
// Name zu einem Kürzel (ohne Daten: das Kürzel selbst), als Knopf zur Seite der Aktie und als kleine Schaltfläche mit Zahl
const nameOf = (sym, name) => { const S = window.DTD.shared, x = !name && S ? S.item(sym) : null; return shortName(name || (x && x.name) || sym); };
const whoBtn = (sym, name, cls = "") => { const n = nameOf(sym, name); return `<button type="button" class="who-btn${cls ? ` ${cls}` : ""}" data-open="${esc(sym)}" title="${esc(name || n)}"><b>${esc(n)}</b>${n === sym ? "" : `<small>${esc(sym)}</small>`}</button>`; };
const nameChip = (sym, name, extra = "", title = "") => `<button type="button" class="chip-btn" data-open="${esc(sym)}" title="${esc(title || `${name || nameOf(sym)} (${sym})`)}"><span class="c-n">${esc(nameOf(sym, name))}</span>${extra ? ` ${extra}` : ""}</button>`;
// Zahl aus einem Eingabefeld: „1.234,56“, „1234.5“, „0,12“ – ein Punkt vor genau drei Ziffern ist ein Tausenderpunkt (nicht nach „0“)
// Regler: gefüllter Teil der Leiste (Verlauf im Stylesheet über --f)
const rangeFill = r => r.style.setProperty("--f", `${((r.value - r.min) / (r.max - r.min) * 100).toFixed(1)}%`);
document.addEventListener("input", e => { if (e.target.type === "range" && e.target.closest(".rng")) rangeFill(e.target); });
const parseNum = s => { const t = String(s ?? "").trim().replace(/[\s'’]/g, "").replace("−", "-"), v = parseFloat((/^[-+]?0\./.test(t) ? t : t.replace(/\.(?=\d{3}(\D|$))/g, "")).replace(",", ".")); return Number.isFinite(v) ? v : null; };

// ---------- Sortierbare Tabellen ----------
// cols: [{ key, label, get: row => wert, num: true|false, title?, sortable? }]
// Klick auf die Überschrift: Zahlen zuerst von hoch nach niedrig, Text zuerst A–Z; zweiter Klick dreht um.
function sortHead(cols, state) {
  return `<tr>${cols.map(c => {
    const cls = c.num ? ' class="num"' : "";
    const title = c.title ? ` title="${esc(c.title)}"` : "";
    if (c.sortable === false) return `<th${cls}${title}>${c.label}</th>`;
    const active = state.key === c.key;
    const aria = active ? ` aria-sort="${state.dir === "asc" ? "ascending" : "descending"}"` : "";
    const arrow = active ? (state.dir === "asc" ? "▲" : "▼") : "↕";
    return `<th${cls}${title}${aria}><button type="button" class="th-sort" data-key="${c.key}">${c.label}<span class="arrow" aria-hidden="true">${arrow}</span></button></th>`;
  }).join("")}</tr>`;
}
function sortRows(rows, cols, state) {
  const col = cols.find(c => c.key === state.key);
  if (!col) return rows;
  const dir = state.dir === "asc" ? 1 : -1;
  const empty = x => x === null || x === undefined || x === "" || (typeof x === "number" && Number.isNaN(x));
  return rows.map((r, i) => [r, i]).sort(([a, ia], [b, ib]) => {
    const x = col.get(a), y = col.get(b);
    if (empty(x) || empty(y)) return empty(x) && empty(y) ? ia - ib : empty(x) ? 1 : -1;   // leere Werte immer ans Ende
    if (x === y) return ia - ib;
    if (typeof x === "string" || typeof y === "string") return dir * String(x).localeCompare(String(y), "de", { sensitivity: "base", numeric: true });
    return dir * (x < y ? -1 : 1);
  }).map(([r]) => r);
}
function bindSort(thead, cols, state, onChange) {
  thead.addEventListener("click", e => {
    const b = e.target.closest(".th-sort");
    if (!b) return;
    const col = cols.find(c => c.key === b.dataset.key);
    if (!col) return;
    if (state.key === col.key) state.dir = state.dir === "asc" ? "desc" : "asc";
    else { state.key = col.key; state.dir = col.first || (col.num ? "desc" : "asc"); }
    onChange();
    const again = thead.querySelector(`.th-sort[data-key="${col.key}"]`);
    if (again) again.focus();
  });
}

// ---------- Hinweise (Toasts) und Detail-Fenster ----------
function toast(title, text, ms = 9000) {
  const t = document.createElement("div");
  t.className = "toast";
  t.title = "Antippen zum Schließen";
  const b = document.createElement("b");
  b.textContent = title;
  t.append(b, document.createTextNode(text));
  const bye = () => { if (!window.DTD.motion || window.DTD.motion.calm()) return t.remove(); t.style.pointerEvents = "none"; t.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(8px)" }], { duration: 170, fill: "forwards" }).finished.then(() => t.remove(), () => t.remove()); };
  t.addEventListener("click", bye);   // Hinweis antippen: sofort weg (verdeckt sonst Felder)
  $("toasts").append(t);
  setTimeout(bye, ms);
}
// Platzhalter beim Laden: graue Zeilen statt „Lade …“ (für Vorlesen und Suche bleibt der Text stehen)
const skel = (text, n = 3) => `<div class="skel" role="status"><span class="sr-only">${text}</span>${Array.from({ length: n }, () => "<i></i>").join("")}</div>`;
// Erster Besuch: noch keine eigenen Daten (Depot, Watchlist, Journal, Haushalt, Vermögen) – dann Willkommen statt Änderungsliste
window.DTD.isNewUser = () => !((store.get("dtd-budget", null) || {}).items || []).length && !((store.get("dtd-notice", null) || {}).auto || {}).on && !["dtd-portfolio", "dtd-watch", "daytrade-journal-v1", "dtd-net"].some(k => { const v = store.get(k, null); return Array.isArray(v) ? v.length > 0 : !!(v && typeof v === "object" && Object.keys(v).length); });
// Als App installieren: Chrome und Android bieten es selbst an (beforeinstallprompt), iPhone über „Teilen → Zum Home-Bildschirm“
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; });
window.DTD.installApp = () => {
  if (installEvt) { installEvt.prompt(); installEvt = null; return; }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  toast("Als App installieren", ios ? "Unten in Safari auf „Teilen“ (Quadrat mit Pfeil) tippen, dann „Zum Home-Bildschirm“." : "Im Browser-Menü (⋮) „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.", 9000);
};
// Kurze Anleitung: wie die App aufgebaut ist (aus den Einstellungen und der Willkommenskarte)
window.DTD.showGuide = () => openDrawer("Kurze Anleitung", `<ol class="guide">
  <li><b>Start</b> – was heute wichtig ist, Ihr Depot auf einen Blick und was im Haushalt noch frei ist.</li>
  <li><b>Depot</b> – Ihre Aktien mit Ergebnis und klarer Einschätzung: halten oder verkaufen. Daneben die Watchlist mit Kursalarmen und das Journal für die Steuer.</li>
  <li><b>Ideen</b> – Kaufideen mit Betrag und Stop, die Suche nach jeder Aktie, die Marktlage und Wissen zum Nachlesen.</li>
  <li><b>Geld</b> – Haushaltsbuch, Vermögen und alle Rechner.</li>
  <li><b>Mia</b> – das Gesicht in der Leiste. Kurz tippen öffnet das Gespräch, lange drücken hört sofort zu.</li>
  </ol><p class="small muted">Jede Aktie öffnet sich als eigene Seite, „Zurück“ bringt Sie wieder dorthin, wo Sie waren. Die Lupe oben sucht von überall. Fachbegriffe mit gepunkteter Linie erklären sich beim Antippen. Am Handy wechselt Wischen die Seite. Ihre Daten bleiben in diesem Browser.</p>`);
let drawerReturn = null;
function openDrawer(title, html, after) {
  drawerReturn = document.activeElement;
  $("drawerTitle").textContent = title;
  $("drawerBody").innerHTML = tie(html);
  $("drawer").hidden = false;
  $("drawerBackdrop").hidden = false;
  document.body.style.overflow = "hidden";
  $("drawerClose").focus();
  if (after) requestAnimationFrame(after);
}
function closeDrawer() {
  if ($("drawer").hidden) return;
  $("drawer").hidden = true;
  $("drawerBackdrop").hidden = true;
  document.body.style.overflow = "";
  if (drawerReturn && drawerReturn.focus) drawerReturn.focus();
}
$("drawerClose").addEventListener("click", closeDrawer);
$("drawerBackdrop").addEventListener("click", closeDrawer);
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });

// ---------- TradingView-Grafiken (werden erst geladen, wenn ihr Reiter geöffnet wird) ----------
function tvWidget(containerId, script, config) {
  const host = $(containerId);
  host.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "tradingview-widget-container";
  wrap.style.height = "100%";
  const inner = document.createElement("div");
  inner.className = "tradingview-widget-container__widget";
  inner.style.height = "100%";
  wrap.appendChild(inner);
  const s = document.createElement("script");
  s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${script}.js`;
  s.async = true;
  s.textContent = JSON.stringify(config);
  wrap.appendChild(s);
  host.appendChild(wrap);
}
const COMMON = { colorTheme: TV.theme, isTransparent: true, locale: "de_DE" };

// Großes Kursdiagramm einer Aktie: Tageskerzen der letzten 12 Monate (für die Seite der Aktie und das Depot)
function bigChart(containerId, symbol) {
  tvWidget(containerId, "advanced-chart", {
    ...COMMON, isTransparent: false, backgroundColor: TV.bg, gridColor: TV.grid, autosize: true, symbol,
    interval: "D", range: "12M", timezone: "Europe/Berlin", style: "1", allow_symbol_change: false, hide_side_toolbar: true, save_image: false,
  });
}
// Kurs-Leiter: die wichtigen Marken einer Aktie auf einer gemeinsamen Skala, mit Abstand zum Kurs.
// rows: [{ label, v, kind: "now" | "avg" | "buy" | "stop" | "target" | "range", from }] – from: Kaufpreis für die Gewinn-/Verlust-Strecke
function levelLadder(rows, caption = "") {
  const pts = rows.filter(r => r && Number.isFinite(r.v) && r.v > 0);
  const now = pts.find(r => r.kind === "now");
  if (pts.length < 3 || !now) return "";
  let lo = Math.min(...pts.map(r => r.v)), hi = Math.max(...pts.map(r => r.v));
  const pad = (hi - lo) * 0.05 || hi * 0.02;
  lo -= pad; hi += pad;
  const X = v => ((v - lo) / (hi - lo) * 100).toFixed(2);
  const pr = v => (v >= 1000 ? fmt(v, 0) : v >= 1 ? fmt(v, 2) : fmt(v, 4));
  const pct = v => `${v > 0 ? "+" : ""}${fmt(v, 1)} %`;
  const guide = `<i class="lad-guide" style="left:${X(now.v)}%"></i>`;
  const rowsHtml = [...pts].sort((a, b) => b.v - a.v || (a.kind === "now" ? -1 : 1)).map(r => {
    const seg = r.kind === "now" && Number.isFinite(r.from) && r.from > 0
      ? `<i class="lad-seg ${now.v >= r.from ? "up" : "down"}" style="left:${X(Math.min(r.from, now.v))}%;width:${(Math.abs(now.v - r.from) / (hi - lo) * 100).toFixed(2)}%"></i>` : "";
    const dist = r.kind === "now" ? (Number.isFinite(r.from) && r.from > 0 ? `<small class="${now.v >= r.from ? "up" : "down"}">${pct((now.v / r.from - 1) * 100)}<span class="lad-x"> seit Kauf</span></small>` : "")
      : `<small>${pct((r.v / now.v - 1) * 100)}</small>`;
    return `<div class="lad-row ${r.kind || ""}"><span class="lad-label">${r.label}</span><span class="lad-val"><b class="num">${pr(r.v)}</b>${dist}</span><span class="lad-track">${guide}${seg}<b class="lad-dot" style="left:${X(r.v)}%"></b></span></div>`;
  }).join("");
  const aria = pts.map(r => `${r.label} ${pr(r.v)}`).join(", ");
  return `<div class="ladder" role="img" aria-label="Kurs-Leiter: ${aria}">${caption ? `<p class="lad-cap">${caption}</p>` : ""}${rowsHtml}</div>`;
}
window.DTD.bigChart = bigChart;
window.DTD.levelLadder = levelLadder;

// Einstellbares Kursdiagramm (TradingView tv.js): Kerzen oder Linie, Tageskerzen, wählbare Linien und Kennzahlen.
// studies: Einträge wie "RSI@tv-basicstudies" oder { id: "MASimple@tv-basicstudies", inputs: { length: 50 } }
let tvLib = null;
function loadTvLib() {
  if (window.TradingView && window.TradingView.widget) return Promise.resolve(window.TradingView);
  if (!tvLib) {
    tvLib = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://s3.tradingview.com/tv.js";
      s.async = true;
      s.onload = () => (window.TradingView && window.TradingView.widget ? resolve(window.TradingView) : reject(new Error("tv.js ohne Widget")));
      s.onerror = () => reject(new Error("tv.js nicht geladen"));
      document.head.append(s);
    }).catch(e => { tvLib = null; throw e; });
  }
  return tvLib;
}
let tvSeq = 0;
function tvChart(containerId, symbol, { style = "1", studies = [], hideVolume = false, compact = false } = {}) {
  const host = $(containerId);
  if (!host) return;
  const inner = `${containerId}-tv`, token = String(++tvSeq);
  host.innerHTML = `<div id="${inner}" data-tv="${token}" style="height:100%"></div>`;
  loadTvLib().then(lib => {
    const el = document.getElementById(inner);
    if (!el || el.dataset.tv !== token) return;   // inzwischen neu gezeichnet: sonst entstünden zwei Diagramme übereinander
    new lib.widget({
      container_id: inner, autosize: true, symbol, interval: "D", range: "12M", timezone: "Europe/Vienna", theme: TV.theme, style, locale: "de_DE",
      toolbar_bg: TV.bg, backgroundColor: TV.bg, gridColor: TV.grid, enable_publishing: false, allow_symbol_change: false,
      withdateranges: false, hide_side_toolbar: compact, hide_top_toolbar: false, hide_legend: false, save_image: false, details: false,
      hide_volume: hideVolume, studies,
    });
  }).catch(() => {
    host.innerHTML = `<p class="muted small" style="padding:16px">Das Diagramm von TradingView ließ sich nicht laden. <a href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(symbol)}" target="_blank" rel="noopener noreferrer">Bei TradingView öffnen ↗</a></p>`;
  });
}
window.DTD.tvChart = tvChart;

// ---------- Aktie öffnen: jedes Element mit data-open="KÜRZEL" führt überall zur Seite dieser Aktie ----------
document.addEventListener("click", e => {
  const b = e.target.closest("[data-open]");
  if (!b || !b.dataset.open) return;
  e.preventDefault();
  closeDrawer();   // aus einer Erklärung heraus: Fenster schließen, dann zur Aktie
  if (window.DTD.openStock) window.DTD.openStock(b.dataset.open);
});

// ---------- Vorschläge beim Tippen (Aktien-Suche, Depot, Kursalarme) ----------
// Treffer nach Güte: Kürzel genau, Kürzel beginnt so, Name beginnt so, ein Wort im Namen beginnt so, enthält – sonst nach Beliebtheit.
// Namen auch über Zusatznamen (aka: z. B. „Münchener Rück“, Wiener Kürzel „POS“). Umlaute in jeder Schreibweise: „Münchener“,
// „Muenchener“ und „Munchener“ finden dasselbe – je zwei Formen (ohne Punkte; ae/oe/ue zusammengezogen) werden verglichen.
const normText = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const foldText = s => normText(String(s || "").replace(/[ÄäÖöÜü]/g, c => ({ Ä: "Ae", ä: "ae", Ö: "Oe", ö: "oe", Ü: "Ue", ü: "ue" })[c])).replace(/ß/g, "ss").replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
const forms = s => { const a = normText(s), b = foldText(s); return a === b ? [a] : [a, b]; };
const matchCache = new WeakMap();
function matchKeys(x) {
  let k = matchCache.get(x);
  if (!k || k.src !== x.name + "|" + (x.aka || "")) {
    const names = [x.name, ...String(x.aka || "").split(" · ")].filter(Boolean).flatMap(forms);
    k = { src: x.name + "|" + (x.aka || ""), s: normText(x.sym), names, words: names.map(n => n.split(/[\s\-.&,/()+']+/)) };
    matchCache.set(x, k);
  }
  return k;
}
// Güte eines Treffers: 0 Kürzel genau … 5 Name enthält, -1 kein Treffer
function matchRank(x, query, qs = forms(String(query || "").trim()).map(q => q.trim()).filter(Boolean)) {
  if (!x || typeof x !== "object" || !qs.length) return -1;
  const k = matchKeys(x), s = k.s, base = s.split(".")[0];
  let r = -1;
  for (const q of qs) {
    const t = s === q || base === q ? 0 : s.startsWith(q) ? 1 : k.names.some(n => n.startsWith(q)) ? 2 : k.words.some(ws => ws.some(w => w.startsWith(q))) ? 3 : s.includes(q) ? 4 : k.names.some(n => n.includes(q)) ? 5 : -1;
    if (t >= 0 && (r < 0 || t < r)) r = t;
  }
  return r;
}
function matchStocks(items, query, max = 8) {
  const qs = forms(String(query || "").trim()).map(q => q.trim()).filter(Boolean);
  if (!qs.length || !Array.isArray(items)) return [];
  const out = [];
  items.forEach((x, i) => { const r = matchRank(x, query, qs); if (r >= 0) out.push({ x, r, i }); });
  return out.sort((a, b) => a.r - b.r || a.i - b.i).slice(0, max).map(o => o.x);
}
// input: das Eingabefeld; source(text) liefert Einträge { sym, name, type?, last?, chg1d? }; onPick(sym) nach der Auswahl.
// emptyTitle: Überschrift, wenn das Feld leer ist (dann liefert source("") z. B. die zuletzt angesehenen Werte).
function attachSuggest(input, { source, onPick, emptyTitle = "" }) {
  if (!input || input.dataset.suggest) return;
  input.dataset.suggest = "1";
  input.removeAttribute("list");
  input.setAttribute("autocomplete", "off");
  const wrap = document.createElement("span");
  wrap.className = "suggest-wrap";
  const pos = document.activeElement === input ? caretOf(input) || [] : null;   // das Umhängen nimmt dem Feld den Cursor
  input.before(wrap);
  wrap.append(input);
  if (pos) caretBack(input, pos.length ? pos : null);
  const box = document.createElement("div");
  box.className = "suggest";
  box.id = `${input.id || "in"}-vorschlaege`;
  box.setAttribute("role", "listbox");
  box.hidden = true;
  wrap.append(box);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", box.id);
  input.setAttribute("aria-expanded", "false");
  let list = [], active = -1;
  const price = v => (!Number.isFinite(v) ? "" : v >= 1000 ? fmt(v, 0) : v >= 1 ? fmt(v, 2) : fmt(v, 4));
  const close = () => { box.hidden = true; active = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const mark = () => {
    box.querySelectorAll(".sugg-opt").forEach((o, i) => { const on = i === active; o.classList.toggle("on", on); o.setAttribute("aria-selected", String(on)); if (on) o.scrollIntoView({ block: "nearest" }); });
    if (active >= 0) input.setAttribute("aria-activedescendant", `${box.id}-${active}`); else input.removeAttribute("aria-activedescendant");
  };
  const update = () => {
    const text = input.value.trim();
    list = source(text) || [];
    if (!list.length) return close();
    box.innerHTML = (!text && emptyTitle ? `<p class="sugg-title">${esc(emptyTitle)}</p>` : "") + list.map((x, i) => `<div class="sugg-opt" role="option" id="${box.id}-${i}" data-i="${i}" aria-selected="false">
        <b class="sugg-name">${esc(x.name || x.sym)}</b><span class="sugg-sym">${esc(x.sym)}</span>
        <span class="sugg-meta">${x.type ? esc(x.type) : ""}${Number.isFinite(x.last) ? ` · ${price(x.last)}` : ""}${Number.isFinite(x.chg1d) ? ` <span class="${x.chg1d < 0 ? "down" : "up"}">${x.chg1d > 0 ? "+" : ""}${fmt(x.chg1d, 1)} %</span>` : ""}</span></div>`).join("");
    active = -1;
    box.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };
  const pick = i => { const x = list[i]; if (!x) return; input.value = x.sym; close(); onPick(x.sym); };
  input.addEventListener("input", update);
  input.addEventListener("focus", () => { if (!input.value.trim()) update(); });   // leeres Feld: z. B. zuletzt angesehen
  input.addEventListener("blur", () => setTimeout(close, 150));
  input.addEventListener("keydown", e => {
    if (box.hidden) { if (e.key === "ArrowDown") { update(); e.preventDefault(); } return; }
    if (e.key === "ArrowDown") { active = Math.min(list.length - 1, active + 1); mark(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = Math.max(-1, active - 1); mark(); e.preventDefault(); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(active); }
    else if (e.key === "Escape") { close(); e.preventDefault(); }
    else if (e.key === "Tab") close();
  });
  box.addEventListener("mousedown", e => e.preventDefault());   // Fokus im Feld lassen, sonst schließt die Liste vor dem Klick
  // preventDefault: steht das Feld in einem <label>, würde der Klick sonst den Fokus zurück ins Feld holen
  box.addEventListener("click", e => { e.preventDefault(); const o = e.target.closest(".sugg-opt"); if (o) pick(+o.dataset.i); });
}
// Suchbestand: Werte mit eToro-Daten, dahinter Werte der Europa-Liste, die eToro nicht führt (OMV, Post, EVN …) – mit dem
// TradingView-Kürzel der Heimatbörse als Kürzel; geöffnet zeigen sie Kurs und Diagramm von TradingView
const poolCache = new WeakMap();
function stockPool(d) {
  if (!d || !Array.isArray(d.items)) return [];
  let p = poolCache.get(d);
  if (!p) {
    const ext = (Array.isArray(d.outside) ? d.outside : []).filter(o => o && typeof o.name === "string" && o.name && /^[A-Z]+:[A-Z0-9_.]{1,20}$/.test(String(o.tv || "")))
      .map(o => ({ sym: o.tv, tv: o.tv, name: o.name.slice(0, 60), aka: typeof o.aka === "string" ? o.aka.slice(0, 80) : null, cc: /^[A-Z]{2}$/.test(o.cc || "") ? o.cc : null, type: "nicht bei eToro", outside: true }));
    p = ext.length ? [...d.items, ...ext] : d.items;
    poolCache.set(d, p);
  }
  return p;
}
window.DTD.stockPool = stockPool;
window.DTD.matchStocks = matchStocks;
window.DTD.matchRank = matchRank;
// Eingabe in einem Aktienfeld → Kürzel: „rhm.de“, „RHM“ und „Rheinmetall“ führen zu RHM.DE. Unbekanntes bleibt stehen (andere Börsen).
function symFrom(text) {
  const t = String(text || "").trim(), up = t.toUpperCase(), S = window.DTD.shared, d = S && S.get("stocks"), items = d && Array.isArray(d.items) ? d.items : [], qs = forms(t);
  if (!t || items.some(x => x.sym === up)) return up;
  const starts = (n, q) => n === q || (n.startsWith(q) && !/[a-z0-9]/.test(n[q.length]));   // ganzer Name oder ganze Wörter vom Anfang
  const hit = items.find(x => qs.includes(matchKeys(x).s.split(".")[0])) || (t.length > 2 && items.find(x => matchKeys(x).names.some(n => qs.some(q => starts(n, q)))));
  return hit ? hit.sym : up;
}
window.DTD.symFrom = symFrom;
window.DTD.attachSuggest = attachSuggest;

const heatSel = $("heatmapSource");
function loadHeatmap(source) {
  tvWidget("heatmapWidget", "stock-heatmap", {
    ...COMMON, exchanges: [], dataSource: source, grouping: "sector", blockSize: "market_cap_basic", blockColor: "change",
    hasTopBar: true, isDataSetEnabled: true, isZoomEnabled: true, hasSymbolTooltip: true, isMonoSize: false, width: "100%", height: "100%",
  });
}
heatSel.addEventListener("change", () => loadHeatmap(heatSel.value));
const loadHotlist = () => tvWidget("hotlistWidget", "hotlists", { ...COMMON, dateRange: "1D", exchange: "US", showChart: true, showSymbolLogo: true, showFloatingTooltip: false, width: "100%", height: "100%" });
const loadNews = () => tvWidget("newsWidget", "timeline", { ...COMMON, feedMode: "market", market: "stock", displayMode: "regular", width: "100%", height: "100%" });
const loadCalendar = () => tvWidget("calendarWidget", "events", { ...COMMON, importanceFilter: "0,1", countryFilter: "us,eu,de", width: "100%", height: "100%" });

const symIn = $("symbolInput");
function loadSymbol(sym) {
  tvWidget("chartWidget", "advanced-chart", {
    ...COMMON, isTransparent: false, backgroundColor: TV.bg, gridColor: TV.grid, autosize: true, symbol: sym, interval: "15",
    timezone: "Europe/Berlin", style: "1", studies: ["STD;VWAP", "STD;Average_True_Range"], allow_symbol_change: true, hide_side_toolbar: false,
  });
  tvWidget("taWidget", "technical-analysis", { ...COMMON, interval: "15m", symbol: sym, showIntervalTabs: true, displayMode: "single", width: "100%", height: "100%" });
}
$("symbolBtn").addEventListener("click", () => loadSymbol(symIn.value.trim().toUpperCase()));
symIn.addEventListener("keydown", e => { if (e.key === "Enter") loadSymbol(symIn.value.trim().toUpperCase()); });

// ---------- Navigation: vier Bereiche mit ihren Seiten, dazu Detailseiten mit „Zurück“ ----------
// Start · Depot (Aktien, Watchlist, Journal) · Ideen (Kaufideen, Suchen, Markt, Wissen) · Geld (Haushalt, Vermögen, Rechner).
// Am Computer stehen alle Seiten links im Menü, am Handy die Bereiche unten (nav.js) und ihre Seiten oben als Umschalter. Aktie,
// Day-Trade-Planer und Einstellungen sind Detailseiten: Oben steht, wohin „Zurück“ führt, und die Seite davor kommt an derselben
// Stelle wieder. Jede Aktie hat eine eigene Adresse (#aktie/AAPL). Alte Adressen führen zur neuen Seite (ALIAS, CARDS).
const GROUPS = { home: ["home"], depot: ["portfolio", "watchlist", "journal"], ideas: ["ideen", "suchen", "markt", "wissen"], geld: ["budget", "vermoegen", "rechner"], bots: ["bot", "daily"] };
const GROUP_LABEL = { home: "Start", depot: "Depot", ideas: "Ideen", geld: "Geld", bots: "Bots und Copy-Trading" };
const GROUP_ORDER = Object.keys(GROUPS);
const GROUP_OF = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, l]) => l.map(v => [v, g])));
const PARENT = { aktie: "suchen", setup: "suchen", einstellungen: "home" };   // Detailseite → Ziel von „Zurück“, wenn sie direkt geöffnet wurde
const VIEWS = [...GROUP_ORDER.flatMap(g => GROUPS[g]), ...Object.keys(PARENT)];
const PAGE = { home: "Start", portfolio: "Aktien", watchlist: "Watchlist", journal: "Journal", ideen: "Kaufideen", suchen: "Suchen", markt: "Markt", wissen: "Wissen", budget: "Haushalt", vermoegen: "Vermögen", rechner: "Rechner",
  bot: "Trend-Bot", daily: "Copy-Trading", aktie: "Aktie", setup: "Day-Trade planen", einstellungen: "Einstellungen" };
// Seiten von früher → wo ihr Inhalt jetzt steht
const ALIAS = { hot: "ideen", swing: "ideen", tools: "suchen", theorie: "wissen", merkliste: "watchlist" };
// Karten, die erst beim Öffnen ihrer Seite entstehen: Seite → Adressen
const CARDS = {
  portfolio: "pfForm pfImport pfMix pfHist pfRisk pfVol", watchlist: "alarme hinweise erinnerungen", journal: "pfTax",
  ideen: "ideenListe bald neuheute abwarten rueckenwind bilanz auswahl", suchen: "screener vergleich insider notebilanz", markt: "branchen kalender boersen", wissen: "zukunft moon strategien theorien termine lexikon",
  budget: "bdFlags bdAnalysis bdZiele bdFix bdMonate bdListe bdImport", vermoegen: "netto wProfil wPortfolio wAusblick wRebal wForschung wZinsen wSteuer",
  rechner: "sparplan zeitmaschine rc-verkauf rc-nachkauf rc-dividende rc-kauf rc-kredit rc-kurs", einstellungen: "pfBackup pfPush neues",
};
const LAZY = Object.fromEntries(Object.entries(CARDS).flatMap(([v, l]) => l.split(" ").map(id => [id, v])));
const calmMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
const offPages = () => new Set(window.DTD.layout ? window.DTD.layout.get().hide : []);   // unter „Startseite und Bereiche“ ausgeblendet
const pagesOf = g => { const off = offPages(), l = GROUPS[g].filter(v => !off.has(v)); return l.length ? l : GROUPS[g]; };
// zuletzt benutzte Seite je Bereich – gilt bis zum nächsten Start der App
const lastPage = {};
const lastOf = g => (pagesOf(g).includes(lastPage[g]) ? lastPage[g] : pagesOf(g)[0]);

// Umschalter oben auf jeder Seite eines Bereichs mit mehreren Seiten (am Computer steht dasselbe links im Menü)
for (const [g, pages] of Object.entries(GROUPS)) {
  if (pages.length < 2) continue;
  for (const m of pages) {
    const bar = document.createElement("nav");
    bar.className = "viewswitch";
    bar.setAttribute("aria-label", `Seiten in ${GROUP_LABEL[g]}`);
    bar.innerHTML = pages.map(x => `<a href="#${x}" data-view="${x}"${x === m ? ' aria-current="page"' : ""}>${PAGE[x]}</a>`).join("");
    $(m).prepend(bar);
  }
}
for (const id of Object.keys(PARENT)) {
  const bar = document.createElement("div");
  bar.className = "backbar";
  bar.innerHTML = `<button type="button" class="back" data-back><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7"/></svg><span class="sr-only">Zurück zu </span><b></b></button>`;
  $(id).prepend(bar);
}

// Erst laden, wenn der Abschnitt in die Nähe kommt (TradingView-Fenster sind schwer)
function whenNear(el, fn) {
  if (!el || !("IntersectionObserver" in window)) return fn();
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: "900px 0px" });
  io.observe(el);
}
const VIEW_INIT = {
  portfolio: () => window.DTD.startPortfolio(),
  watchlist: () => window.DTD.renderWatch(),
  ideen: () => window.DTD.startIdeas(),
  suchen: () => { window.DTD.startSearch(); window.DTD.startTools(); },
  // schwere Fenster erst laden, wenn sie zu sehen sind (zugeklappte Karten also erst beim Aufklappen)
  markt: () => {
    window.DTD.startTools();
    whenNear($("marketOverview"), () => window.DTD.loadMarketLive());
    whenNear($("heatmapWidget"), () => loadHeatmap(heatSel.value));
    whenNear($("hotlistWidget"), loadHotlist);
    whenNear($("newsWidget"), loadNews);
    whenNear($("calendarWidget"), loadCalendar);
    whenNear($("newsExplained"), () => { if (window.DTD.startNews) window.DTD.startNews(); });
  },
  wissen: () => window.DTD.startKnowledge(),
  vermoegen: () => { window.DTD.startRechner(); window.DTD.startWealth(); },
  budget: () => window.DTD.startBudget(),
  rechner: () => window.DTD.startRechner(),
  setup: () => loadSymbol(symIn.value.trim().toUpperCase()),
  einstellungen: () => window.DTD.startSettings(),
  bot: () => window.DTD.startBot(),
  daily: () => window.DTD.startBacktest(),
};
const initialized = new Set();

// Offene Seite: view = Seite, menu = ihr Platz im Menü (bei Detailseiten der Platz, von dem man kam), group = Bereich
let here = { view: "", menu: "", group: "" };
window.DTD.here = () => here;
// Name für „Zurück“: bei einer Aktie ihr Name
const hereName = () => (here.view === "aktie" ? ($("aktie").querySelector(".stock-name") || {}).textContent || PAGE.aktie : here.view === "portfolio" ? "Depot" : PAGE[here.view] || "");
// Verlauf: Jeder Eintrag merkt sich seine Nummer, den Namen der Seite davor (from) und ihren Platz im Menü (menu); dazu merkt sich
// die App je Eintrag die Stelle auf der Seite – so führt „Zurück“ genau dorthin, wo man war.
let spot = null;                 // offener Eintrag: { i, hash }
const scrollAt = new Map();      // Nummer → Stelle
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.addEventListener("scroll", () => { if (spot && spot.hash === location.hash) scrollAt.set(spot.i, window.scrollY); }, { passive: true });

function showView(id, { scrollTo = null, sym = "", y = 0 } = {}) {
  if (!VIEWS.includes(id)) id = "home";
  // Bots und Copy-Trading: mit eingerichteter Anmeldung nur für den Besitzer (login.js)
  if (GROUP_OF[id] === "bots" && window.DTD.botsAllowed && !window.DTD.botsAllowed()) { id = "home"; if (location.hash !== "#home") history.replaceState(history.state, "", "#home"); }
  const was = here.view, st = history.state || {};
  const menu = !PARENT[id] ? id : id === "einstellungen" ? "" : GROUP_OF[st.menu] ? st.menu : PARENT[id];
  const group = GROUP_OF[menu] || "", before = here;
  here = { view: id, menu, group };
  for (const name of VIEWS) $(name).hidden = name !== id;
  // sanfter Wechsel: Karten der neuen Seite gleiten gestaffelt herein (nur beim Wechsel, nicht beim Neuzeichnen)
  const el = $(id);
  if (was !== id && !calmMotion()) {
    // Richtung wie im Menü: weiter hinten kommt von rechts, Detailseiten kommen von rechts und gehen dorthin zurück
    const at = v => (PARENT[v] ? VIEWS.length : VIEWS.indexOf(v));
    el.style.setProperty("--dx", `${was ? Math.sign(at(id) - at(was)) * 20 : 0}px`);
    el.classList.toggle("same", !!was && !PARENT[id] && !PARENT[was] && before.group === group);   // der Umschalter oben bleibt ruhig stehen
    el.classList.remove("view-enter"); void el.offsetWidth; el.classList.add("view-enter");
    clearTimeout(showView.t); showView.t = setTimeout(() => el.classList.remove("view-enter", "same"), 800);
  }
  if (GROUP_OF[id] && GROUPS[group].length > 1) lastPage[group] = id;
  // Menü links bzw. oben: Seite und Bereich markieren
  for (const a of document.querySelectorAll(".tabs .tab")) { const on = a.dataset.view === menu; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", id === menu ? "page" : "true"); else a.removeAttribute("aria-current"); }
  for (const a of document.querySelectorAll(".tabs .tab-h")) { const g = a.dataset.group; a.classList.toggle("on", g === group); a.setAttribute("href", `#${lastOf(g)}`); }
  for (const [btn, on] of [[$("botsBtn"), group === "bots"], [$("setBtn"), id === "einstellungen"]]) if (btn) { if (on) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current"); }
  // „Zurück“ steht auf der Seite, am Handy in der Kopfzeile an der Stelle des App-Namens
  document.body.classList.toggle("detail", !!PARENT[id]);
  if (PARENT[id]) for (const b of document.querySelectorAll(".bar-back b, .view:not([hidden]) > .backbar b")) b.textContent = (st.i > 0 && st.from) || PAGE[PARENT[id]];
  document.title = `${id === "portfolio" ? "Depot" : PAGE[id]} · RojkoMoney`;
  window.dispatchEvent(new CustomEvent("dtd:view", { detail: id }));
  if (!initialized.has(id)) { initialized.add(id); if (VIEW_INIT[id]) VIEW_INIT[id](); }
  if (id === "aktie") window.DTD.showStock(sym);
  // Diagramme kennen ihre Breite erst, wenn die Seite sichtbar ist
  requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
  const link = document.querySelector(".tabs .on");
  if (link) link.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (y > 0) return backTo(y);
  if (scrollTo && $(scrollTo)) jumpTo($(scrollTo));
  else if (scrollTo) waitAndJump(scrollTo);
  else window.scrollTo(0, 0);
}
function waitAndJump(id, tries = 50) {
  if ($(id)) return jumpTo($(id));
  if (tries > 0) setTimeout(() => waitAndJump(id, tries - 1), 100);
}
const STOPS = ["wheel", "touchstart", "keydown", "pointerdown"];   // der Besucher bewegt die Seite selbst: nicht mehr nachführen
// „Zurück“: an die alte Stelle. Ist die Seite noch nicht hoch genug, weil Inhalte nachladen, bis zu eine Sekunde lang versuchen.
function backTo(y) {
  const end = performance.now() + 1000;
  let stop = false;
  const off = () => { stop = true; };
  STOPS.forEach(t => window.addEventListener(t, off, { once: true, passive: true }));
  const step = () => { if (stop) return; window.scrollTo(0, y); if (Math.abs(window.scrollY - y) > 2 && performance.now() < end) requestAnimationFrame(step); };
  step();
}
// Sprung zu einem Abschnitt: Inhalte darüber laden oft noch nach und schieben ihn weg – bis zu 3 Sekunden nachführen,
// aber sofort aufhören, sobald der Besucher selbst scrollt oder tippt.
function jumpTo(el) {
  let ro = null, done = false;
  // Seiten zeichnen nach dem Laden oft neu und ersetzen dabei das Element – daher das Ziel bei jedem Nachführen neu suchen
  const id = el.id;
  const cur = () => (id && document.getElementById(id)) || el;
  const go = () => {
    if (done) return;
    const t = cur();
    if (!t.offsetParent && t.closest(".view[hidden]")) return stop();   // Seite inzwischen gewechselt
    if (window.DTD.folds) window.DTD.folds.open(t);   // zugeklappte Karte oder <details>: beim Sprung dorthin aufklappen
    t.scrollIntoView({ block: "start" });
  };
  const stop = () => { done = true; if (ro) ro.disconnect(); STOPS.forEach(t => window.removeEventListener(t, stop, true)); };
  STOPS.forEach(t => window.addEventListener(t, stop, { capture: true, passive: true }));
  const view = el.closest(".view");
  if ("ResizeObserver" in window && view) { ro = new ResizeObserver(go); ro.observe(view); }
  go();
  setTimeout(stop, 3000);
}
// Adresse → Seite. Ein neuer Verlaufseintrag hat noch keine Nummer; ein bekannter kommt über „Zurück“ oder „Vor“.
const hashText = () => { const h = location.hash.slice(1); try { return decodeURIComponent(h); } catch { return h; } };
const readdress = to => { history.replaceState(history.state, "", `${location.pathname}${location.search}#${to}`); if (spot) spot.hash = location.hash; return to; };
function route() {
  const st = history.state, known = !!st && Number.isInteger(st.i) && !(spot && st.i === spot.i && location.hash !== spot.hash);
  if (!known) history.replaceState({ i: spot ? spot.i + 1 : 0, from: spot ? hereName() : "", menu: spot ? here.menu : "" }, "");
  const i = history.state.i, y = known && spot && i !== spot.i ? scrollAt.get(i) || 0 : 0;
  spot = null;                    // bis die Seite steht, keine Stelle merken
  let h = hashText();
  if (ALIAS[h]) h = readdress(ALIAS[h]);
  const stock = /^aktie(?:\/(.{1,60}))?$/.exec(h), sym = stock ? stock[1] || store.get("dtd-stock", "") : "";
  if (stock && !sym) h = readdress("suchen");       // noch keine Aktie angesehen: zur Suche
  else if (stock && !stock[1]) readdress(`aktie/${encodeURIComponent(sym)}`);
  spot = { i, hash: location.hash };
  if (sym) return showView("aktie", { sym, y });
  if (VIEWS.includes(h)) return showView(h, { y });
  if (/^depot=/.test(h)) return showView("portfolio");   // Depot-Link (depotlink.js): Adresse bleibt bis zur Bestätigung stehen
  if (/^einlesen=/.test(h)) return showView("budget");   // Kurzbefehl mit dem Text der Mitteilungen (budget-auto.js)
  if (GROUPS[h]) return showView(lastOf(h), { y });
  const el = h && document.getElementById(h), view = el && el.closest(".view");
  if (view) return showView(view.id, { scrollTo: h, y });
  if (LAZY[h]) return showView(LAZY[h], { scrollTo: h, y });
  showView("home", { y });
}
// Bereich öffnen: zuletzt benutzte Seite; wer schon dort ist, kommt zur ersten Seite des Bereichs und dann nach oben
function openGroup(g) {
  const first = pagesOf(g)[0], id = here.group !== g ? lastOf(g) : here.view !== here.menu ? here.menu : first;
  if (location.hash === `#${id}`) window.scrollTo({ top: 0, behavior: calmMotion() ? "auto" : "smooth" });
  else location.hash = id;
}
function goBack() {
  const st = history.state;
  if (st && st.i > 0) history.back(); else location.hash = PARENT[here.view] || "home";
}
window.DTD.openGroup = openGroup;
window.DTD.goBack = goBack;
window.DTD.readdress = readdress;
// Zahlen am Menü, je Seite aus mehreren Quellen: Depot (Handlungsbedarf), Watchlist (neue Hinweise, erreichte Kursalarme). Am Handy
// steht die Summe des Bereichs an der Leiste unten und die Zahl der Seite am Umschalter oben.
const BADGES = {};
function paintBadges() {
  const sum = v => Object.values(BADGES[v] || {}).reduce((a, b) => a + b, 0);
  const put = (host, cls, n) => { if (!host) return; let b = host.querySelector(`.${cls}`); if (!b) { if (!n) return; b = document.createElement("b"); b.className = cls; host.append(b); } b.textContent = String(n); b.hidden = !n; };
  for (const g of GROUP_ORDER) {
    for (const v of GROUPS[g]) { put($(`tab-${v}`), "new", sum(v)); document.querySelectorAll(`.viewswitch [data-view="${v}"]`).forEach(a => put(a, "vs-n", sum(v))); }
    const all = GROUPS[g].reduce((a, v) => a + sum(v), 0);
    put(document.querySelector(`.bottomnav [data-go="${g}"]`), "nav-badge", all);
    put(document.querySelector(`.tabs .tab-h[data-group="${g}"]`), "new", all);
  }
}
window.DTD.badge = (view, src, n) => { (BADGES[view] = BADGES[view] || {})[src] = n; paintBadges(); };
window.addEventListener("dtd:bar", paintBadges);
if ($("botsBtn")) $("botsBtn").addEventListener("click", () => openGroup("bots"));
document.addEventListener("click", e => {
  if (e.target.closest("[data-back]")) return goBack();
  // schon offene Seite noch einmal angetippt: nach oben
  const a = e.target.closest(".tabs a, .viewswitch a");
  if (a && a.hash === location.hash && !e.metaKey && !e.ctrlKey) { e.preventDefault(); window.scrollTo({ top: 0, behavior: calmMotion() ? "auto" : "smooth" }); }
});
// Beim Öffnen springt der Browser sonst zum Anker (#home …) und schiebt Kopfzeile mit Logo und Live-Uhr aus dem Bild
window.addEventListener("load", () => { const h = hashText(); if (!h || VIEWS.includes(h) || /^aktie\//.test(h)) setTimeout(() => window.scrollTo(0, 0), 0); });
window.addEventListener("hashchange", route);

// ---------- Börsenzeiten mit Countdown (mit Feiertagen und kurzen Tagen) ----------
// Feiertage nach Regel, damit die Liste nicht jedes Jahr gepflegt werden muss. Xetra: Neujahr, Karfreitag, Ostermontag, 1. Mai,
// 24.–26. und 31. Dezember; am letzten Handelstag des Jahres nur bis 14 Uhr. NYSE: die zehn US-Feiertage (am Samstag → Freitag, am
// Sonntag → Montag; Neujahr am Samstag entfällt); nach Thanksgiving, am 24. Dezember und am 3. Juli nur bis 13 Uhr Ortszeit.
const ymd = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const wdOf = iso => new Date(`${iso}T00:00:00Z`).getUTCDay();
const nthDay = (y, m, wd, n) => { const first = (wd - wdOf(ymd(y, m, 1)) + 7) % 7 + 1; if (n > 0) return ymd(y, m, first + (n - 1) * 7); const len = new Date(Date.UTC(y, m, 0)).getUTCDate(); return ymd(y, m, first + Math.floor((len - first) / 7) * 7); };
function easter(y) {   // Ostersonntag (gregorianisch, Verfahren nach Meeus/Jones/Butcher)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return [Math.floor((h + l - 7 * m + 114) / 31), (h + l - 7 * m + 114) % 31 + 1];
}
const HOLI = new Map();
function holidays(name, y) {
  const key = `${name}${y}`;
  if (HOLI.has(key)) return HOLI.get(key);
  const [em, ed] = easter(y), off = new Set(), short = new Map();
  if (name === "Xetra") {
    for (const d of [ymd(y, 1, 1), ymd(y, em, ed - 2), ymd(y, em, ed + 1), ymd(y, 5, 1), ymd(y, 12, 24), ymd(y, 12, 25), ymd(y, 12, 26), ymd(y, 12, 31)]) off.add(d);
    let d = 30;
    while ([0, 6].includes(wdOf(ymd(y, 12, d)))) d--;
    short.set(ymd(y, 12, d), [14, 0]);
  } else {
    const obs = (m, d) => { const iso = ymd(y, m, d), w = wdOf(iso); return w === 6 ? ymd(y, m, d - 1) : w === 0 ? ymd(y, m, d + 1) : iso; };
    if (wdOf(ymd(y, 1, 1)) !== 6) off.add(obs(1, 1));
    for (const d of [nthDay(y, 1, 1, 3), nthDay(y, 2, 1, 3), ymd(y, em, ed - 2), nthDay(y, 5, 1, -1), obs(6, 19), obs(7, 4), nthDay(y, 9, 1, 1), nthDay(y, 11, 4, 4), obs(12, 25)]) off.add(d);
    const thx = nthDay(y, 11, 4, 4);
    for (const d of [ymd(y, 11, Number(thx.slice(8)) + 1), ymd(y, 12, 24), ymd(y, 7, 3)]) if (!off.has(d) && ![0, 6].includes(wdOf(d))) short.set(d, [13, 0]);
  }
  const out = { off, short };
  HOLI.set(key, out);
  return out;
}
const MARKETS = [
  { name: "Xetra", tz: "Europe/Berlin", open: [9, 0], close: [17, 30] },
  { name: "NYSE", tz: "America/New_York", open: [9, 30], close: [16, 0] },
];
const TZF = new Map();   // ein Formatierer je Zeitzone (läuft im Sekundentakt)
function tzParts(tz, d = new Date()) {
  let f = TZF.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", weekday: "short" });
    TZF.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, H: +p.hour % 24, M: +p.minute, S: +p.second, wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
function marketState(mk, now = new Date()) {
  const t = tzParts(mk.tz, now);
  const nowL = Date.UTC(t.y, t.m - 1, t.d, t.H, t.M, t.S);
  const at = (off, [h, mi]) => Date.UTC(t.y, t.m - 1, t.d + off, h, mi);
  const iso = off => ymd(t.y, t.m, t.d + off), hol = off => holidays(mk.name, Number(iso(off).slice(0, 4)));
  const trades = off => ![0, 6].includes(wdOf(iso(off))) && !hol(off).off.has(iso(off));
  const close = off => hol(off).short.get(iso(off)) || mk.close;
  const free = ![0, 6].includes(wdOf(iso(0))) && !trades(0), short = trades(0) && hol(0).short.has(iso(0));   // Feiertag bzw. kurzer Tag heute
  if (trades(0) && nowL >= at(0, mk.open) && nowL < at(0, close(0))) return { open: true, ms: at(0, close(0)) - nowL, free, short };
  for (let off = 0; off < 12; off++) if (trades(off) && at(off, mk.open) > nowL) return { open: false, ms: at(off, mk.open) - nowL, free, short };
  return { open: false, ms: NaN, free, short };
}
function duration(ms) {
  const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60);
  if (h >= 24) return `${Math.floor(h / 24)} T. ${h % 24} Std.`;
  return h ? `${h} Std. ${m % 60} Min.` : `${m} Min.`;
}
const marketsNow = () => MARKETS.map(mk => ({ ...mk, ...marketState(mk) }));
let sessHtml = "";
function renderSessions() {
  if (document.hidden) return;   // im Hintergrund nichts zeichnen (Akku); beim Zurückkehren folgt die nächste Sekunde
  const html = marketsNow().map(mk =>
    `<span class="pill"><span class="status-dot ${mk.open ? "open" : ""}"></span><b>${mk.name}</b> ${mk.open ? "offen" : "zu"}<span class="pill-x"> · ${mk.open ? "schließt" : "öffnet"} in ${duration(mk.ms)}</span></span>`).join("");
  if (html !== sessHtml) { $("sessions").innerHTML = html; sessHtml = html; }   // ändert sich nur jede Minute
  window.dispatchEvent(new Event("dtd:clock"));
}
renderSessions();
setInterval(renderSessions, 1000);   // Börsenzeiten im Sekundentakt

// ---------- Setup-Rechner ----------
const STYLES = {
  scalp:    { stopAtr: 1.0, rr: 1.5 },
  momentum: { stopAtr: 1.5, rr: 2.0 },
  trend:    { stopAtr: 2.0, rr: 3.0 },
};

const broker = () => (store.get("dtd-broker", "eu") === "etoro" ? "etoro" : "eu");
// Kontowährung: die gemerkte Wahl, sonst die des Brokers (eToro rechnet in Dollar)
const calcCur = () => { const c = store.get("dtd-calc-cur", null); return c === "$" || c === "€" ? c : broker() === "etoro" ? "$" : "€"; };
$("cCur").value = calcCur();
$("jMoney").value = store.get("dtd-journal-cur", "EUR") === "USD" ? "USD" : "EUR";
function calc() {
  document.querySelectorAll("[data-broker]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.broker === broker())));
  const account = +$("cAccount").value, riskPct = +$("cRisk").value;
  const entry = +$("cEntry").value, atr = +$("cAtr").value;
  const long = $("cDir").value === "long";
  const cur = $("cCur").value;
  const lev = +$("cLev").value;
  const st = STYLES[$("cStyle").value];
  const P = n => fmt(n, Math.abs(entry) < 10 ? 4 : 2);  // Kurs
  const M = n => `${fmt(n)}\u00a0${cur}`;                  // Geldbetrag
  const sym = esc(symIn.value.split(":").pop().trim().toUpperCase() || "AAPL");

  const sign = long ? 1 : -1;
  const stopDist = atr * st.stopAtr;
  const stop = entry - sign * stopDist;
  const tp1 = entry + sign * stopDist;
  const tp2 = entry + sign * stopDist * st.rr;

  if (!(account > 0 && entry > 0 && atr > 0) || stop <= 0) {
    $("calcResult").innerHTML = warnBox(["Bitte Kontostand, Einstiegskurs und ATR eintragen (ATR kleiner als der Kurs)."]);
    $("brokerSteps").innerHTML = $("brokerFollow").innerHTML = "";
    return;
  }

  let qty = Math.floor(account * riskPct / 100 / stopDist);
  const maxQty = Math.floor(account * lev / entry);       // mehr erlaubt das Konto mit diesem Hebel nicht
  const capped = qty > maxQty;
  if (capped) qty = maxQty;
  const amount = qty * entry / lev;                       // eigenes eingesetztes Geld
  const maxLoss = qty * stopDist;
  const gain = maxLoss * st.rr;
  const half = Math.floor(qty / 2);

  $("calcResult").innerHTML =
    kpi("Stop-Loss", P(stop), "down") +
    kpi("Teilgewinn (1R)", P(tp1), "up") +
    kpi(`Ziel (${String(st.rr).replace(".", ",")}R)`, P(tp2), "up") +
    kpi("Stückzahl", qty.toLocaleString("de-DE")) +
    kpi("Betrag", M(amount)) +
    kpi("Max. Verlust", M(maxLoss), "down") +
    kpi("Möglicher Gewinn", M(gain), "up");

  const warnings = [];
  if (qty === 0) warnings.push(`Bei diesem Kurs reicht das Konto nicht für 1 Stück – kleinere Aktie wählen.`);
  else if (capped) warnings.push(`Mit x${lev} reicht Ihr Konto nur für ${qty} Stück. Dadurch riskieren Sie nur ${M(maxLoss)} (${fmt(maxLoss / account * 100)} %) statt ${fmt(riskPct, 1)} %. Das ist in Ordnung – mehr Hebel ist für Einsteiger nicht empfohlen.`);
  if (riskPct > 2) warnings.push(`Mehr als 2 % Risiko pro Trade ist für Einsteiger sehr aggressiv.`);
  const eu = broker() === "eu", direct = long && lev === 1;   // bei Trade Republic und Scalable gibt es Aktien nur ohne Hebel und nur auf steigende Kurse
  if (!long) warnings.push(eu ? `Auf fallende Kurse setzen geht bei Trade Republic und Scalable nur mit Derivaten. Für Einsteiger nicht geeignet.` : `Short-Trades auf Aktien führt eToro immer als CFD (Differenzkontrakt), auch mit x1.`);
  if (lev > 1) warnings.push(eu ? `Hebel gibt es bei Trade Republic und Scalable nur über Derivate. Für Einsteiger nicht geeignet.` : `Mit Hebel handelt eToro einen CFD. Über Nacht kostet er Gebühren – auch deshalb vor Börsenschluss schließen.`);
  $("calcResult").innerHTML += warnBox(warnings);

  const steps = l => l.map(s => `<li>${s}</li>`).join("");
  if (eu) {
    $("brokerSteps").innerHTML = qty === 0 ? "" : !direct ? `<li>Mit echten Aktien geht dieser Trade dort nicht. Wählen Sie oben „Long“ und Hebel x1, oder lassen Sie ihn aus.</li>` : steps([
      `${v(sym)} suchen und <b>„Kaufen“</b> wählen.`,
      `Auftragsart <b>„Limit“</b>: Kurs ${v(P(entry))}, Stückzahl ${v(qty)}. Das sind ca. ${M(amount)}.`,
      `Ist gekauft, gleich eine Verkaufs-Order vom Typ <b>„Stop“</b> anlegen: ${v(P(stop))}, ${v(qty)} Stück. Greift sie, verlieren Sie ca. ${M(maxLoss)}.`,
      `<b>Kursalarme</b> bei ${v(P(tp1))} (Teilgewinn) und ${v(P(tp2))} (Ziel) setzen.`,
    ]);
    $("brokerFollow").innerHTML = qty === 0 || !direct ? "" : steps([
      half > 0
        ? `Kurs erreicht ${v(P(tp1))}: ${v(half)} Stück verkaufen. Den alten Stop löschen und für den Rest neu bei ${v(P(entry))} (Einstiegskurs) anlegen.`
        : `Kurs erreicht ${v(P(tp1))}: den alten Stop löschen und neu bei ${v(P(entry))} (Einstiegskurs) anlegen.`,
      `Kurs erreicht ${v(P(tp2))}: Stop löschen und den Rest verkaufen.`,
      `Spätestens um ${v("17:15 Uhr")} (deutsche Aktien) bzw. ${v("21:45 Uhr")} (US-Aktien) alles verkaufen. Von selbst schließt der Broker nichts.`,
    ]);
    return;
  }
  $("brokerSteps").innerHTML = qty === 0 ? "" : steps([
    `In eToro oben in die Suche ${v(sym)} eingeben, die Aktie öffnen und auf <b>„Trade“</b> (bzw. „Investieren“) tippen.`,
    `Oben <b>${long ? "„Kaufen“" : "„Verkaufen“"}</b> wählen.`,
    `Steht der Kurs gerade bei ${v(P(entry))}: direkt weiter. Sonst auf <b>„Order“</b> umschalten und als Kurs ${v(P(entry))} eintragen – eToro eröffnet den Trade dann erst bei diesem Kurs.`,
    `Den Schalter von „Betrag“ auf <b>„Einheiten“</b> stellen und ${v(qty)} eintragen. eToro zeigt dann einen Betrag von ca. ${M(amount)}.`,
    `<b>„Hebel“</b>: ${v("x" + lev)} wählen.`,
    `<b>„Stop-Loss“</b> antippen, auf Kurs umschalten und ${v(P(stop))} eintragen. eToro zeigt dann ca. −${M(maxLoss)}.`,
    `<b>„Take-Profit“</b> antippen, auf Kurs umschalten und ${v(P(tp2))} eintragen. eToro zeigt dann ca. +${M(gain)}.`,
    `Alles prüfen und auf <b>„Trade eröffnen“</b> (bzw. „Order setzen“) tippen.`,
  ]);

  $("brokerFollow").innerHTML = qty === 0 ? "" : steps([
    half > 0
      ? `Kurs erreicht ${v(P(tp1))}: unter <b>„Portfolio“</b> die Position antippen → <b>„Schließen“</b> → nur einen Teil schließen: ${v(half)} Einheiten. Danach die Position <b>bearbeiten</b> und den Stop-Loss auf ${v(P(entry))} (Einstiegskurs) setzen.`
      : `Kurs erreicht ${v(P(tp1))}: unter <b>„Portfolio“</b> die Position antippen, <b>bearbeiten</b> und den Stop-Loss auf ${v(P(entry))} (Einstiegskurs) setzen.`,
    `Wird der Stop-Loss erreicht, schließt eToro den Trade automatisch. Nicht sofort neu einsteigen – Tagesregeln beachten.`,
    `Spätestens um ${v("21:45 Uhr")} (US-Aktien) bzw. ${v("17:15 Uhr")} (deutsche Aktien) alles schließen: Position antippen → <b>„Schließen“</b>. eToro schließt zum Tagesende nicht von selbst.`,
  ]);
}
$("calc").addEventListener("input", calc);
document.addEventListener("click", e => {
  const b = e.target.closest("[data-broker]");
  if (!b) return;
  store.set("dtd-broker", b.dataset.broker);
  $("cCur").value = calcCur();
  calc();
});
symIn.addEventListener("input", calc);
calc();

// ---------- Copy-Rechner (eToro CopyTrader) ----------
function copyCalc() {
  const acc = +$("kAccount").value, share = +$("kShare").value, loss = +$("kLoss").value;
  const amount = Math.floor(acc * share / 100);
  const warnings = [];
  let csl = amount > 0 ? Math.floor(loss / amount * 100) : 0;
  if (csl < 5) {
    csl = 5;
    warnings.push(`eToro erlaubt mindestens 5 % Copy Stop Loss. Damit Ihr Verlust bei ${fmt(loss)} $ bleibt, höchstens ${fmt(Math.floor(loss / 0.05), 0)} $ kopieren.`);
  }
  if (csl > 95) { csl = 95; warnings.push(`Mehr als 95 % Copy Stop Loss sind bei eToro nicht möglich.`); }
  if (amount < 200) warnings.push(`eToro verlangt mindestens 200 $ pro kopiertem Trader – Anteil erhöhen oder Konto aufstocken.`);
  if (share > 20) warnings.push(`Mehr als 20 % des Kontos bei einem einzigen Trader ist riskant – lieber auf 2–3 Trader verteilen.`);
  const maxLoss = amount * csl / 100;

  $("copyResult").innerHTML =
    kpi("Betrag", `${fmt(amount, 0)} $`) +
    kpi("Copy Stop Loss", `${csl} %`, "down") +
    kpi("Max. Verlust", `${fmt(maxLoss)} $`, "down") +
    kpi("Offene Trades kopieren", "Ja") +
    warnBox(warnings);

  $("copySteps").innerHTML = [
    `Im Profil des Traders oben auf <b>„Kopieren“</b> tippen.`,
    `Feld <b>„Betrag“</b>: ${v(fmt(amount, 0) + " $")} eintragen.`,
    `<b>„Copy Stop Loss“</b> (steht beim Stop-Loss bzw. hinter dem Zahnrad, Standard 40 %) auf ${v(csl + " %")} stellen. Damit verlieren Sie mit dieser Kopie höchstens ca. ${fmt(maxLoss)} $.`,
    `Häkchen <b>„Offene Trades kopieren“</b>: ${v("anhaken")}. Nur so läuft Ihre Kopie wie die Zahlen, nach denen der Trader ausgewählt wurde – ohne Häkchen starten Sie mit leerem Portfolio und bekommen nur neue Trades.`,
    `Mit <b>„Kopieren“</b> bestätigen.`,
  ].map(s => `<li>${s}</li>`).join("");
}
$("copyCalc").addEventListener("input", copyCalc);
copyCalc();

// ---------- Trade-Journal (nur lokal im Browser) ----------
const J_KEY = "daytrade-journal-v1";
const DAY_LIMIT_PCT = 3, DAY_LIMIT_LOSSES = 3;   // Tagesregeln: −3 % des Kontos oder 3 Verlusttrades
// Ergebnis eines Trades: in Euro, sobald für jeden Trade der Wechselkurs bekannt ist (tradeEur in portfolio.js) – sonst ließen sich
// Dollar- und Euro-Aktien nicht zusammenzählen. Bis dahin in der Währung der Trades, bei gemischten in der Kontowährung.
const jUnit = { eur: false, cur: "€", mixed: false };
const pl = t => (jUnit.eur ? window.DTD.tradeEur(t) : (t.out - t.in) * t.qty * (t.dir === "Short" ? -1 : 1));
const jCur = () => jUnit.cur;
function setUnit() {
  const D = window.DTD, all = D.tradeCur ? [...new Set(journal.map(D.tradeCur))] : [];
  jUnit.eur = !!D.tradeEur && journal.every(t => Number.isFinite(D.tradeEur(t)));
  jUnit.mixed = !jUnit.eur && all.length > 1;
  jUnit.cur = jUnit.eur || !journal.length ? "€" : (all.length === 1 && { EUR: "€", USD: "$", GBP: "£" }[all[0]]) || $("cCur").value;
}
window.DTD.journalCur = jCur;
const dayKey = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
function parseOldDate(s) {   // ältere Einträge: „04.11.26, 19:05“
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4}),?\s*(\d{1,2}):(\d{2})/.exec(s || "");
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  return new Date(y, +m[2] - 1, +m[1], +m[4], +m[5]).toISOString();
}
let journal = store.get(J_KEY, []).filter(t => t && typeof t === "object").map((t, i) => ({
  ...t, id: t.id || `j${Date.now().toString(36)}${i}`, ts: t.ts || parseOldDate(t.date) || new Date(0).toISOString(),
}));
const saveJ = () => store.set(J_KEY, journal);
// Verkäufe aus dem Depot und nachgetragene Trades haben nur einen Tag, keine Uhrzeit (gespeichert als 12:00 UTC). Sie zählen nicht zum
// Tageslimit fürs Day-Trading und nicht zur Auswertung nach Tageszeit.
const jTimed = t => !/T12:00:00\.000Z$/.test(t.ts);
const account = () => { const x = parseFloat($("cAccount").value); return Number.isFinite(x) && x > 0 ? x : null; };

function journalSummary() {
  setUnit();
  const today = dayKey(new Date());
  const todays = journal.filter(t => jTimed(t) && dayKey(new Date(t.ts)) === today);
  const todayPl = todays.reduce((s, t) => s + pl(t), 0);
  const losses = todays.filter(t => pl(t) < 0).length;
  // Kontostand in derselben Währung wie die Ergebnisse
  const usd = jUnit.eur && $("cCur").value === "$" ? window.DTD.pfRateOn("USD", null) : 1, acc = account() && usd ? account() / usd : null;
  const lossPct = acc && todayPl < 0 ? -todayPl / acc * 100 : 0;
  const usage = Math.max(lossPct / DAY_LIMIT_PCT, losses / DAY_LIMIT_LOSSES);
  const pls = journal.map(pl);
  const wins = pls.filter(p => p > 0).length;
  return {
    trades: todays.length, todayPl, losses, lossPct, usage, stop: usage >= 1, acc,
    total: pls.reduce((a, b) => a + b, 0), count: journal.length, winRate: journal.length ? wins / journal.length : null,
  };
}
window.DTD.journalSummary = journalSummary;

function limitHtml(s) {
  const pct = Math.min(100, Math.round(s.usage * 100));
  const cls = s.stop ? "stop" : s.usage >= 0.66 ? "warn-bar" : "";
  const text = s.stop
    ? `<b class="down">Tageslimit erreicht – heute nicht mehr handeln.</b>`
    : `Noch ${Math.max(0, DAY_LIMIT_LOSSES - s.losses)} ${DAY_LIMIT_LOSSES - s.losses === 1 ? "Verlusttrade" : "Verlusttrades"}${s.acc ? ` bzw. ${fmt(Math.max(0, DAY_LIMIT_PCT - s.lossPct), 1)} % des Kontos` : ""} bis zum Tageslimit.`;
  return `<div class="meter ${cls}"><span style="width:${pct}%"></span></div><p class="small muted">${text}</p>`;
}

function renderJ() {
  const s = journalSummary(), cur = jCur();
  $("journal").classList.toggle("no-trades", !journal.length);   // leeres Journal: nur „Trade eintragen“ zeigen
  $("jToday").hidden = !s.trades;   // Tageslimit nur an Tagen mit einem Trade, sonst steht es unter „Day-Trade planen“
  $("jToday").innerHTML = `
    <article class="card ${s.stop ? "reco no" : ""}">
      <h2 class="card-title">Heute</h2>
      <div class="result" style="margin-top:0">
        ${kpi("Gewinn/Verlust heute", `${fmt(s.todayPl)} ${cur}`, s.todayPl < 0 ? "down" : s.todayPl > 0 ? "up" : "")}
        ${kpi("Trades heute", s.trades)}
        ${kpi("Verlusttrades heute", `${s.losses} / ${DAY_LIMIT_LOSSES}`, s.losses ? "down" : "")}
        ${kpi("Verlust in % vom Konto", s.acc ? `${fmt(s.lossPct, 1)} / ${DAY_LIMIT_PCT} %` : "–", s.lossPct ? "down" : "")}
      </div>
      ${limitHtml(s)}
      ${s.acc ? "" : `<p class="small muted">Kontostand im <a href="#setup">Day-Trade-Planer</a> eintragen, dann wird auch das Limit in Prozent geprüft.</p>`}
    </article>`;

  const pls = journal.map(pl);
  const wins = pls.filter(p => p > 0), losses = pls.filter(p => p < 0);
  const sum = a => a.reduce((x, y) => x + y, 0);
  const pf = losses.length ? sum(wins) / Math.abs(sum(losses)) : null;
  $("jFx").hidden = !jUnit.mixed;
  $("jStats").innerHTML =
    kpi("Trades gesamt", journal.length) +
    kpi("Trefferquote", journal.length ? `${fmt(wins.length / journal.length * 100, 0)} %` : "–") +
    kpi("Gesamt", `${fmt(s.total)} ${cur}`, s.total >= 0 ? "up" : "down") +
    kpi("Ø Gewinn", wins.length ? `${fmt(sum(wins) / wins.length)} ${cur}` : "–", "up") +
    kpi("Ø Verlust", losses.length ? `${fmt(sum(losses) / losses.length)} ${cur}` : "–", "down") +
    kpi("Profit-Faktor", pf === null ? "–" : fmt(pf), pf !== null && pf >= 1 ? "up" : "down");
  renderEquity();
  window.dispatchEvent(new Event("dtd:journal"));
}

// Verlaufskurve: aufsummierter Gewinn/Verlust in zeitlicher Reihenfolge
function renderEquity() {
  const host = $("jChart");
  if (!host || host.closest(".view").hidden) return;
  const trades = [...journal].sort((a, b) => a.ts.localeCompare(b.ts));
  if (trades.length < 2) { host.innerHTML = `<p class="muted">Ab zwei eingetragenen Trades erscheint hier die Verlaufskurve.</p>`; return; }
  let run = 0;
  const pts = [{ i: 0, y: 0, t: null }, ...trades.map((t, i) => ({ i: i + 1, y: (run += pl(t)), t }))];
  const W = Math.max(240, host.clientWidth), H = 220, m = { l: 64, r: 14, t: 12, b: 26 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const ys = pts.map(p => p.y);
  const raw = (Math.max(0, ...ys) - Math.min(0, ...ys) || 1) / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => s >= raw);
  const lo = Math.floor(Math.min(0, ...ys) / step) * step, hi = Math.ceil(Math.max(0, ...ys) / step) * step;
  const ticks = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(+t.toFixed(10));
  const X = i => m.l + i / (pts.length - 1) * pw, Y = y => m.t + (hi - y) / (hi - lo || 1) * ph;
  const cur = jCur(), last = pts[pts.length - 1].y, color = last >= 0 ? PAL.up : PAL.down;
  const line = pts.map((p, k) => `${k ? "L" : "M"}${X(p.i).toFixed(1)},${Y(p.y).toFixed(1)}`).join("");
  const area = `${line}L${X(pts.length - 1).toFixed(1)},${Y(0).toFixed(1)}L${X(0).toFixed(1)},${Y(0).toFixed(1)}Z`;
  host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf des Gewinns über ${trades.length} Trades, zuletzt ${fmt(last)} ${cur}">
    ${ticks.map(t => `<line class="grid" x1="${m.l}" x2="${m.l + pw}" y1="${Y(t)}" y2="${Y(t)}"/><text class="tick" x="${m.l - 8}" y="${Y(t) + 4}" text-anchor="end">${fmt(t, 0)} ${cur}</text>`).join("")}
    <line class="base" x1="${m.l}" x2="${m.l + pw}" y1="${Y(0)}" y2="${Y(0)}"/>
    <path d="${area}" fill="${color}" opacity=".10"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${X(pts.length - 1)}" cy="${Y(last)}" r="4.5" fill="${color}" stroke="${PAL.surface}" stroke-width="2"/>
    <text class="tick" x="${m.l}" y="${H - 6}">1. Trade</text><text class="tick" x="${m.l + pw}" y="${H - 6}" text-anchor="end">${trades.length}. Trade</text>
  </svg>`;
}
window.addEventListener("resize", () => { if (!$("journal").hidden) renderEquity(); });

const J_DAY = /^\d{4}-\d{2}-\d{2}$/, isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
$("jForm").addEventListener("submit", e => {
  e.preventDefault();
  const now = new Date(), today = isoDay(now), num = id => parseNum($(id).value), sym = symFrom($("jSym").value), cur = $("jMoney").value, from = $("jFrom").value;
  const d = J_DAY.test($("jDate").value) && $("jDate").value <= today ? $("jDate").value : today, t = { in: num("jIn"), out: num("jOut"), qty: num("jQty") };
  if (!sym || !(t.in > 0) || !(t.out > 0) || !(t.qty > 0)) return toast("Nicht eingetragen", "Bitte Aktie, Stück und beide Preise eintragen.", 4000);
  if (J_DAY.test(from) && from > d) return toast("Nicht eingetragen", "Der Kauf liegt vor dem Verkauf. Bitte die beiden Tage prüfen.", 4000);
  const at = d === today ? now : new Date(`${d}T12:00:00.000Z`);   // heute mit Uhrzeit, sonst zählt nur der Tag
  store.set("dtd-journal-cur", cur);
  window.DTD.addJournal({ ts: at.toISOString(), date: at.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }), sym, dir: $("jDir").value === "Short" ? "Short" : "Long", ...t, note: $("jNote").value.trim(), cur, ...(J_DAY.test(from) ? { from } : {}) });
  e.target.reset(); $("jMoney").value = cur; $("jDate").value = today;
  const s = journalSummary();
  if (s.stop && d === today) toast("Tageslimit erreicht", " Für heute nicht mehr handeln – so steht es in Ihren Tagesregeln.");
  else toast("Eingetragen", `${nameOf(sym)} steht jetzt im Journal.`, 3000);
});
// Einträge aus anderen Bereichen (Teilverkauf im Depot) – über das Journal hier, damit nichts überschrieben wird
window.DTD.addJournal = t => {
  const id = `j${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  journal.push({ id, ...t });
  saveJ(); renderJ();
  return id;
};
window.DTD.dropJournal = ids => { journal = journal.filter(t => !ids.includes(t.id)); saveJ(); renderJ(); };
// Für die Liste „Alle Trades“ (journal-list.js): lesen, geänderte oder zurückgeholte Trades ablegen
window.DTD.journal = {
  list: () => [...journal], pl: t => pl(t), cur: jCur, timed: jTimed,
  put: l => { const ids = new Set(l.map(t => t.id)); journal = [...journal.filter(t => !ids.has(t.id)), ...l]; saveJ(); renderJ(); },
};
$("cCur").addEventListener("change", () => { store.set("dtd-calc-cur", $("cCur").value); renderJ(); });
// Wechselkurse erst holen, wenn das Journal sie braucht
window.addEventListener("dtd:view", e => {
  if (e.detail !== "journal" && e.detail !== "setup") return;
  renderJ();
  const S = window.DTD.shared, today = isoDay(new Date());
  $("jDate").max = $("jFrom").max = today;
  if (!$("jDate").value) $("jDate").value = today;
  attachSuggest($("jSym"), { source: text => { const d = S.get("stocks"); return d && text ? matchStocks(d.items, text, 8) : []; }, onPick: () => $("jQty").focus() });
  if (!jUnit.eur && journal.length && S && !S.get("fx")) S.load("fx").then(d => { if (d) renderJ(); }).catch(() => null);
});
window.addEventListener("dtd:shared", e => { if (e.detail === "fx" && journal.length) renderJ(); });
$("cAccount").addEventListener("input", renderJ);
renderJ();

// Erst ganz am Ende: den passenden Reiter anzeigen
// Erst starten, wenn alle Skripte geladen sind (Cockpit, Wissen, Rückblick-Test, Psychologie-Check)
document.addEventListener("DOMContentLoaded", route);

// ---------- App-Modus: Service Worker (schneller Start, Offline-Ansicht) und Hinweis ohne Netz ----------
// Tabellen, die seitlich scrollen, per Tastatur erreichbar machen (Tab, dann Pfeiltasten) und für Screenreader benennen.
// Geprüft wird nur, wenn neue Tabellen erscheinen oder sich die Breite ändert.
(() => {
  let queued = false;
  const fix = () => {
    queued = false;
    document.querySelectorAll(".table-wrap:not([tabindex])").forEach(w => {
      if (w.offsetParent === null || w.scrollWidth <= w.clientWidth + 2) return;
      w.tabIndex = 0;
      w.setAttribute("role", "region");
      // eigene Überschrift direkt über der Tabelle zuerst (mehrere Tabellen in einer Karte bekommen so verschiedene Namen)
      const prev = w.previousElementSibling, own = prev && /^H[2-4]$/.test(prev.tagName) ? prev : null;
      const box = w.closest(".card, details, section"), t = own || (box && box.querySelector(".card-title, h2, h3, summary"));
      w.setAttribute("aria-label", `Tabelle${t ? `: ${t.textContent.trim().slice(0, 60)}` : ""} – seitlich scrollbar`);
    });
  };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(fix); } };
  new MutationObserver(muts => {
    for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.classList.contains("table-wrap") || n.querySelector(".table-wrap"))) return later();
  }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener("resize", later);
  window.addEventListener("dtd:view", later);
})();

// Reihen zum Wischen (.wrap-seg am Handy): der gewählte Knopf bleibt nach dem Neuzeichnen im Bild
(() => {
  let queued = false;
  const show = () => {
    queued = false;
    document.querySelectorAll("#views .wrap-seg:not([data-seen])").forEach(r => {
      if (!r.clientWidth) return;
      r.dataset.seen = "1";
      const on = r.querySelector('[aria-pressed="true"]');
      if (on && r.scrollWidth > r.clientWidth) r.scrollLeft = Math.max(0, on.offsetLeft - r.offsetLeft - 40);
    });
  };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(show); } };
  const views = document.getElementById("views");
  if (views) new MutationObserver(l => { if (l.some(m => m.addedNodes.length)) later(); }).observe(views, { childList: true, subtree: true });
  window.addEventListener("dtd:view", later);
  window.addEventListener("resize", later);
})();

if ("serviceWorker" in navigator && (location.protocol === "https:" || /[?&]sw=1/.test(location.search))) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { /* ohne Service Worker geht alles weiter */ }));
}
(() => {
  const bar = document.createElement("div");
  bar.className = "offline-bar";
  bar.setAttribute("role", "status");
  bar.textContent = "Offline – Sie sehen den zuletzt geladenen Stand. Kurse und Diagramme kommen zurück, sobald wieder Netz da ist.";
  bar.hidden = navigator.onLine !== false;
  document.body.append(bar);
  window.addEventListener("offline", () => { bar.hidden = false; });
  window.addEventListener("online", () => { bar.hidden = true; });
})();

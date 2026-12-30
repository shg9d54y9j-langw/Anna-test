// ---------- Journal: Karte „Alle Trades“ ----------
// Abgeschlossene Trades nach Monaten mit Summe: Firma, Stück, wie lange gehalten, Ergebnis in Euro und Prozent. Ein Tipp öffnet den
// Trade: Preise, was der Kurs seit dem Verkauf gemacht hat, Grund zum Antippen, Notiz, Zahlen berichtigen, löschen. „Rückgängig“ steht
// dort, wo etwas gelöscht wurde. Der Grund ist ein Schlagwort in der Notiz (#regel), so zählt ihn auch die Auswertung.
// Speichern: window.DTD.journal in app.js; Umrechnung in Euro: portfolio.js.
(() => {
  const D = window.DTD, J = D.journal, S = D.shared, fin = Number.isFinite;
  const UI = { all: false, fix: "", undo: null, stale: false };
  const WHY = { regel: "Nach Regel", gewinn: "Gewinn gesichert", tausch: "Umgeschichtet", geld: "Geld gebraucht", steuer: "Wegen der Steuer", bauch: "Bauchgefühl" };
  const SIGN = { EUR: "€", USD: "$", GBP: "£" }, SAFE = /^[A-Z0-9][A-Z0-9.\-_:]{0,24}$/;
  const words = (n, one, many) => `${n} ${n === 1 ? one : many}`, pad = n => String(n).padStart(2, "0");
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, day = t => iso(new Date(t.ts)), at = d => new Date(`${d}T12:00:00`);
  const dLong = d => at(d).toLocaleDateString("de-AT", { day: "numeric", month: "long", year: "numeric" });
  const list = () => J.list().filter(t => fin(Date.parse(t.ts))).sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0)), byId = id => J.list().find(t => t.id === id);
  const sign = t => { const c = D.tradeCur(t); return SIGN[c] || c || ""; }, price = (v, t) => `${fmt(v, Math.abs(v) >= 1 ? 2 : 4)}\u00a0${esc(sign(t))}`, pcs = q => fmt(q, q % 1 ? 2 : 0);
  const money = v => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v), 2)}\u00a0${esc(J.cur())}`, pc = v => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v), 1)}\u00a0%`;

  // ---------- Notiz: Vermerk aus dem Depot, eigener Text, Grund ----------
  const AUTO = /^(?:Teilverkauf|Verkauf) aus dem Depot(?: \(Durchschnittspreis [^)]*\))?\s*/, TAG = new RegExp(`(^|\\s)#(${Object.keys(WHY).join("|")})(?=\\s|$)`, "gi");
  function parts(t) {
    const all = String(t.note || ""), auto = (AUTO.exec(all) || [""])[0];
    let why = "";
    const text = all.slice(auto.length).replace(TAG, (_, a, k) => { why = why || k.toLowerCase(); return ""; }).trim();
    return { auto: auto.trim(), text, why };
  }
  const noteOf = p => [p.auto, p.text, p.why ? `#${p.why}` : ""].filter(Boolean).join(" ").slice(0, 240);

  // ---------- Kennzahlen eines Trades ----------
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const held = t => (DAY.test(t.from || "") && t.from <= day(t) ? Math.round((at(day(t)) - at(t.from)) / 864e5) : null);   // Tage im Besitz
  const span = n => (n < 14 ? words(Math.round(n), "Tag", "Tage") : n < 60 ? `${Math.round(n / 7)} Wochen` : n < 700 ? `${Math.round(n / 30.4)} Monate` : `${fmt(n / 365.25, 1)} Jahre`);
  // Prozent passend zum Ergebnis in Euro: Bei Verkäufen aus dem Depot steckt auch der Wechselkurs darin
  function pct(t) {
    const own = t.in > 0 ? (t.out / t.in - 1) * 100 * (t.dir === "Short" ? -1 : 1) : null;
    if (!fin(t.ge)) return own;
    const c = D.tradeCur(t), r = c ? D.pfRateOn(c, day(t)) : null, cost = r ? t.out * t.qty / r - t.ge : 0;
    return cost > 0 ? t.ge / cost * 100 : own;
  }
  // Kurs seit dem Verkauf in Prozent, frühestens nach einer Woche. Unglaubwürdige Sprünge fallen weg: Nach einem Aktiensplit passen
  // alter und neuer Kurs nicht zusammen
  function since(t) {
    const x = t.dir !== "Short" && S.get("stocks") ? S.item(String(t.sym || "")) : null;
    if (!x || !fin(x.last) || !(t.out > 0) || (Date.now() - Date.parse(t.ts)) / 864e5 < 7) return null;
    const c = D.tradeCur(t), now = c === D.pfCurrency(x.sym) ? x.last : c === "EUR" ? D.plan.inEur(x.sym, x.last) : null, q = now ? now / t.out : 0;
    return q > .25 && q < 4 ? (q - 1) * 100 : null;
  }

  // ---------- Zeilen ----------
  const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const who = t => (SAFE.test(String(t.sym || "")) ? nameOf(t.sym) : String(t.sym || "–"));
  const head = t => { const n = held(t), p = J.pl(t), q = pct(t), w = parts(t).why; return `<span class="bd-e-n"><b>${esc(who(t))}</b><small>${[t.dir === "Short" ? "Short" : "", n === null ? "" : n < 1 ? "am selben Tag" : span(n), w ? WHY[w] : ""].filter(Boolean).join(" · ") || `${pcs(t.qty)} Stück`}</small></span><b class="num jl-r ${p < 0 ? "down" : p > 0 ? "up" : ""}">${money(p)}${q === null ? "" : `<small>${pc(q)}</small>`}</b>`; };
  function detail(t) {
    const P = parts(t), s = since(t), d = day(t), short = t.dir === "Short", de = v => String(+Number(v).toFixed(v >= 1 ? 4 : 6)).replace(".", ",");
    const facts = `${pcs(t.qty)} Stück, ${short ? "Einstieg" : "gekauft"}${DAY.test(t.from || "") ? ` am ${dLong(t.from)}` : ""} zu ${price(t.in, t)} und ${short ? "Ausstieg" : "verkauft"} am ${dLong(d)} zu ${price(t.out, t)}.`;
    return `<div class="jl-d"><p>${facts}</p>${s === null ? "" : `<p>${Math.abs(s) < .5 ? "Seit dem Verkauf steht der Kurs etwa gleich." : `Seit dem Verkauf ist der Kurs um ${fmt(Math.abs(s), s > -10 && s < 10 ? 1 : 0)}\u00a0% ${s > 0 ? "gestiegen" : "gefallen"}.`}</p>`}
      ${short ? "" : `<div class="jl-why" role="group" aria-label="Warum verkauft?"><span>Warum verkauft?</span>${Object.entries(WHY).map(([k, l]) => `<button type="button" class="tchip" data-jl="why:${k}" aria-pressed="${P.why === k}">${l}</button>`).join("")}</div>`}
      <div class="bd-edit"><label class="wide">Notiz<input type="text" maxlength="140" data-jl-ed="note" value="${esc(P.text)}" placeholder="Was lief gut, was nicht?"></label>
        ${UI.fix === t.id ? `<label>Verkauft am<input type="date" data-jl-ed="d" value="${d}" max="${iso(new Date())}"></label><label>Gekauft am<input type="date" data-jl-ed="from" value="${DAY.test(t.from || "") ? t.from : ""}" max="${d}"></label>
        <label>${short ? "Einstieg" : "Kaufpreis"} (${esc(sign(t) || "Kurs")})<input type="text" inputmode="decimal" data-jl-ed="in" value="${de(t.in)}"></label><label>${short ? "Ausstieg" : "Verkaufspreis"} (${esc(sign(t) || "Kurs")})<input type="text" inputmode="decimal" data-jl-ed="out" value="${de(t.out)}"></label><label>Stück<input type="text" inputmode="decimal" data-jl-ed="qty" value="${de(t.qty)}"></label>` : ""}
        <div class="btn-row">${SAFE.test(String(t.sym || "")) ? `<button type="button" class="btn ghost" data-open="${esc(t.sym)}">Zur Aktie</button>` : ""}${UI.fix === t.id ? "" : '<button type="button" class="btn ghost" data-jl="fix" aria-label="Zahlen ändern">Ändern</button>'}<button type="button" class="btn ghost bd-x" data-jl="del">Löschen</button></div></div></div>`;
  }
  const note = () => `<p class="bd-undo" role="status"><span>${esc(who(UI.undo.t))} gelöscht</span><button type="button" class="link-btn" data-jl="undo">Rückgängig</button></p>`;
  function body(open) {
    const l = list();
    let n = UI.all ? l.length : Math.min(l.length, 10), month = "", last = "", put = !UI.undo, out = "";
    for (const t of l.slice(0, n)) {
      const d = day(t), m = d.slice(0, 7), key = `jl-${t.id}`;
      if (m !== month) {
        const M = l.filter(x => day(x).slice(0, 7) === m), sum = M.reduce((a, x) => a + J.pl(x), 0);
        out += `<h3 class="jl-m"><span>${esc(at(`${m}-15`).toLocaleDateString("de-AT", { month: "long", year: "numeric" }))}</span>${M.length > 1 ? `<b class="num ${sum < 0 ? "down" : sum > 0 ? "up" : ""}">${money(sum)}</b>` : ""}</h3>`;
        month = m; last = "";
      }
      if (!put && UI.undo.next === t.id) { out += note(); put = true; }
      out += `<details class="bd-e${d === last ? " same" : ""}" data-keep="${esc(key)}" data-jl-id="${esc(t.id)}"><summary><span class="bd-e-d">${d === last ? `<span class="sr-only">${WD[at(d).getDay()]} ${+d.slice(8)}.</span>` : `${WD[at(d).getDay()]} ${+d.slice(8)}.`}</span>${head(t)}</summary>${open.has(key) ? detail(t) : ""}</details>`;
      last = d;
    }
    return `${put ? "" : note()}${out}${l.length ? `<div class="bl-foot">${l.length > n || UI.all && l.length > 10 ? `<button type="button" class="link-btn" data-jl="all">${UI.all ? "Weniger zeigen" : `Alle ${l.length} zeigen`}</button>` : "<span></span>"}<button type="button" class="link-btn" data-jl="xls">Excel-Datei</button></div>` : ""}`;
  }

  // ---------- Karte zeichnen ----------
  let editing = null;   // Eintrag, dessen Feld gerade gespeichert wird: Beim Sprung ins nächste Feld ist kurz keines aktiv
  function paint() {
    const el = $("jListe"), host = $("jlBody");
    if (!el || $("journal").hidden) return;
    const n = J.list().length;
    el.hidden = !n && !UI.undo;
    $("jlSum").textContent = n ? words(n, "Trade", "Trades") : "";
    // Wer gerade etwas ändert, behält Feld und Tastatur: nur die Zeile darüber wird erneuert, der Rest beim Verlassen
    const a = document.activeElement, box = a && host.contains(a) && a.matches("input") ? a.closest("[data-jl-id]") : editing && host.contains(editing) ? editing : null, t = box ? byId(box.dataset.jlId) : null;
    if (t) { UI.stale = true; const s = box.querySelector("summary"); s.querySelector(".jl-r").remove(); s.querySelector(".bd-e-n").outerHTML = tie(head(t)); return; }
    UI.stale = false;
    redraw(host, body(new Set([...host.querySelectorAll("details[open][data-keep]")].map(d => d.dataset.keep))));
  }

  // ---------- Ändern, löschen, Excel-Datei ----------
  async function set(t, k, raw) {
    if (k === "note") return J.put([{ ...t, note: noteOf({ ...parts(t), text: String(raw).replace(/\s+/g, " ").trim().slice(0, 140) }) }]);
    if (k === "from") { const { from, ...x } = t; return raw && !(DAY.test(raw) && raw <= day(t)) ? toast("Nicht gespeichert", "Der Kauf liegt vor dem Verkauf.", 3500) : J.put([raw ? { ...x, from: raw } : x]); }
    if (k === "d") {
      if (!DAY.test(raw) || raw > iso(new Date()) || (t.from && raw < t.from)) return toast("Nicht gespeichert", "Dieses Datum passt nicht.", 3500);
      return J.put([{ ...t, ts: `${raw}T12:00:00.000Z`, date: at(raw).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) }]);
    }
    const v = parseNum(raw);
    if (fin(t.ge) && !S.get("fx")) await S.load("fx").catch(() => null);
    if (!(v > 0)) return toast("Nicht gespeichert", "Bitte eine Zahl größer als null eintragen.", 3500);
    return J.put([D.tradeFix(t, { ...t, [k]: v })]);
  }
  function drop(id) {
    const l = list(), i = l.findIndex(t => t.id === id);
    if (i < 0) return;
    UI.undo = { t: l[i], next: l[i + 1] ? l[i + 1].id : "" };
    D.dropJournal([id]);
    const u = document.querySelector("#jlBody .bd-undo");   // der offene Eintrag war lang: „Rückgängig“ im Bild behalten
    if (u) u.scrollIntoView({ block: "nearest" });
  }
  function excel() {
    const q = s => `"${String(s ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`, n = (v, d = 2) => (fin(v) ? String(+v.toFixed(d)).replace(".", ",") : ""), dd = s => (DAY.test(s || "") ? s.split("-").reverse().join(".") : ""), a = document.createElement("a");
    const rows = list().reverse().map(t => [dd(day(t)), dd(t.from), q(who(t)), q(t.sym), t.dir === "Short" ? "Short" : "Long", n(t.qty, 6), n(t.in, 4), n(t.out, 4), q(D.tradeCur(t) || ""), n(J.pl(t)), n(pct(t), 1), q([parts(t).text, WHY[parts(t).why]].filter(Boolean).join(", "))].join(";"));
    a.href = URL.createObjectURL(new Blob([`\ufeff${["Verkauft am", "Gekauft am", "Aktie", "Kürzel", "Richtung", "Stück", "Kaufpreis", "Verkaufspreis", "Währung", `Gewinn/Verlust in ${J.cur()}`, "in %", "Notiz"].map(q).join(";")}\r\n${rows.join("\r\n")}`], { type: "text/csv;charset=utf-8" }));
    a.download = `journal-${iso(new Date())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }

  const fill = el => { const t = el.querySelector(":scope > .jl-d") ? null : byId(el.dataset.jlId); if (t) el.insertAdjacentHTML("beforeend", tie(detail(t))); };   // Einzelheiten erst beim Öffnen
  const opened = e => { const el = e.target.closest ? e.target.closest("#jlBody [data-jl-id]") : null; if (el && (e.type === "toggle" ? el.open : e.target.closest("summary"))) fill(el); };
  document.addEventListener("click", opened, true);
  document.addEventListener("toggle", opened, true);
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-jl]");
    if (!b) return;
    const [a, x] = b.dataset.jl.split(":"), box = b.closest("[data-jl-id]"), id = box ? box.dataset.jlId : "", t = id ? byId(id) : null;
    const back = sel => { const o = [...document.querySelectorAll("#jlBody [data-jl-id]")].find(o => o.dataset.jlId === id), f = o && o.querySelector(sel); if (f) f.focus({ preventScroll: true }); };
    if (a === "all") { UI.all = !UI.all; paint(); if (!UI.all) $("jListe").scrollIntoView({ block: "nearest" }); return; }
    if (a === "xls") return excel();
    if (a === "undo" && UI.undo) { const u = UI.undo.t; UI.undo = null; return J.put([u]); }
    if (!t) return;
    if (a === "why") { const P = parts(t); UI.undo = null; J.put([{ ...t, note: noteOf({ ...P, why: P.why === x ? "" : x }) }]); return back(`[data-jl="why:${x}"]`); }
    if (a === "fix") { UI.fix = id; paint(); return back('[data-jl-ed="d"]'); }
    if (a === "del") return drop(id);
  });
  document.addEventListener("change", async e => {
    const k = e.target.dataset ? e.target.dataset.jlEd : "", box = k ? e.target.closest("[data-jl-id]") : null, t = box ? byId(box.dataset.jlId) : null;
    if (!t) return;
    UI.undo = null; editing = box;
    try { await set(t, k, e.target.value); } finally { editing = null; }
  });
  const fresh = () => { if (UI.stale) paint(); };
  document.addEventListener("focusout", e => { if (UI.stale && e.target.closest && e.target.closest("#jlBody")) setTimeout(() => S.quiet(fresh), 350); });
  window.addEventListener("dtd:journal", paint);
  window.addEventListener("dtd:view", e => { if (e.detail !== "journal") return;
    UI.undo = null; UI.fix = ""; paint();
    if (J.list().length && !S.get("stocks")) S.load("stocks").catch(() => null);   // Namen und der Kurs seit dem Verkauf
    if (!S.get("fx") && J.list().some(t => D.tradeCur(t) !== "EUR" || D.pfCurrency(String(t.sym || "")) !== "EUR")) S.load("fx").catch(() => null);
  });
  window.addEventListener("dtd:shared", e => { if (e.detail === "stocks" || e.detail === "fx") paint(); });
  D.journalList = { WHY, parts, held, span, since, pct, timed: J.timed };
})();

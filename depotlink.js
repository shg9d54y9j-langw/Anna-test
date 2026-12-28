// ---------- Depot-Link: Positionen aus einem Link übernehmen – nur in diesem Browser ----------
// Ein Link wie …/#depot=tr,eur,SAP.DE:3:180,NVDA:2.5:100 trägt je Wert Kürzel, Stück und Einstandskurs (optional
// ein Kaufdatum als vierten Teil) hinter dem #. Dieser Teil der Adresse geht nie an einen Server, auch nicht an GitHub Pages – so
// landen keine Positionen im öffentlichen Repository. Die Seite zeigt sie zur Bestätigung und übernimmt erst dann (pfImport aus
// portfolio.js, mit „Stand vor dem Laden zurückholen“); danach oder beim Abbrechen verschwinden sie aus der Adresse.
// Kurse in Euro (wie in Trade Republic und Scalable): Werte mit Dollar- oder Franken-Kursen werden zum EZB-Kurs umgerechnet. Ohne
// Kaufdatum gilt der Tag dieses EZB-Kurses, damit der Einstand in Euro genau dem aus der Broker-App entspricht.
// Dieses Skript sendet nichts und schreibt nichts ins Protokoll.
(() => {
  const SYM = /^[A-Z0-9][A-Z0-9.\-_]{0,19}$/, DAY = /^\d{4}-\d{2}-\d{2}$/, MAX = 60;
  const DEPOTS = { tr: "Trade Republic", sc: "Scalable Capital", ot: "anderes Depot" };
  const S = () => window.DTD.shared;
  const F_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" });
  const dDate = iso => new Date(`${iso}T12:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const qty = v => fmt(v, v % 1 ? Math.min(4, Math.max(2, (String(v).split(".")[1] || "").length)) : 0);   // Anzeige; übernommen wird genau
  const eur = v => (Number.isFinite(v) ? `${v < 0 ? "−" : ""}${fmt(Math.abs(v), Math.abs(v) >= 1000 ? 0 : 2)} €` : "–");
  const pct = v => (Number.isFinite(v) ? `<span class="${v < 0 ? "down" : "up"}">${v > 0 ? "+" : v < 0 ? "−" : "±"}${fmt(Math.abs(v), 1)} %</span>` : "");

  // ---------- Lesen ----------
  // Text mit „#depot=…“ (ganzer Link oder nur der Teil) → { src, cur, recs: [{ sym, lots: [{ q, p, d }] }], bad: [...] }
  function parse(text) {
    const s = String(text || "").trim(), m = /#depot=([^\s#]*)/.exec(s) || /^depot=([^\s#]*)$/.exec(s);
    if (!m) return null;
    let raw = m[1];
    try { raw = decodeURIComponent(raw); } catch { /* ungültige %-Folge: so lesen, wie es ist */ }
    let src = "tr", cur = "EUR";
    const recs = new Map(), bad = [];
    for (const part of raw.split(/[,;]/).map(x => x.trim()).filter(Boolean).slice(0, MAX + 5)) {
      const low = part.toLowerCase();
      if (DEPOTS[low]) { src = low; continue; }
      if (["eur", "usd", "chf"].includes(low)) { cur = low.toUpperCase(); continue; }
      const [a, b, c, d] = part.split(":"), sym = String(a || "").toUpperCase(), q = Number(b), p = Number(c);
      if (!SYM.test(sym) || !(q > 0 && q < 1e9) || !(p > 0 && p < 1e7) || (d && !DAY.test(d))) { bad.push(part.slice(0, 24)); continue; }
      if (!recs.has(sym) && recs.size >= MAX) continue;
      if (!recs.has(sym)) recs.set(sym, { sym, lots: [] });
      recs.get(sym).lots.push({ q, p, d: d || null });
    }
    return { src, cur, recs: [...recs.values()], bad };
  }

  // ---------- Umrechnen in die Währung der Kursdaten ----------
  // EZB-Kurse: Einheiten je 1 Euro. Ohne Datum: Tag des letzten EZB-Kurses (oder heute, wenn nichts umzurechnen ist).
  function build(P) {
    const fx = S() && S().get("fx"), fxDay = fx && fx.last, today = F_DAY.format(new Date());
    const rate = (c, d) => (c === "EUR" ? 1 : window.DTD.pfRateOn ? window.DTD.pfRateOn(c, d) : null);
    const recs = [], skip = [];
    for (const r of P.recs) {
      const target = window.DTD.pfCurrency ? window.DTD.pfCurrency(r.sym) : "";
      if (!target) { skip.push({ sym: r.sym, why: "Währung der Kursdaten unklar – bitte von Hand eintragen" }); continue; }
      const lots = r.lots.map((l, k) => {
        const conv = target !== P.cur, d = l.d || (conv ? fxDay : today) || today;
        const a = rate(P.cur, d), b = rate(target, d), p = conv ? (a && b ? l.p / a * b : null) : l.p;
        return { q: l.q, p: p ? Math.round(p * 1e4) / 1e4 : null, d, t: k, eurIn: P.cur === "EUR" ? l.p : null };
      });
      if (lots.some(l => !(l.p > 0))) { skip.push({ sym: r.sym, why: "Wechselkurs fehlt – später noch einmal öffnen" }); continue; }
      recs.push({ sym: r.sym, target, lots });
    }
    return { recs, skip };
  }

  // ---------- Fenster ----------
  let cur = null;   // { P, fromAddress }
  const iosBrowser = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !(window.matchMedia && matchMedia("(display-mode: standalone)").matches) && !navigator.standalone;
  function row(r) {
    const x = S() && S().item(r.sym), q = r.lots.reduce((a, l) => a + l.q, 0);
    const costEur = r.lots.every(l => l.eurIn) ? r.lots.reduce((a, l) => a + l.q * l.eurIn, 0) : null;
    const now = r.target === "EUR" ? 1 : window.DTD.pfRateOn ? window.DTD.pfRateOn(r.target, null) : null;
    const value = x && Number.isFinite(x.last) && now ? q * x.last / now : null;
    return { html: `<tr><td><b>${esc(x && x.name ? x.name : r.sym)}</b><div class="muted small">${esc(r.sym)}${r.lots.length > 1 ? ` · ${r.lots.length} Käufe` : ""}</div></td>
      <td class="num">${qty(Math.round(q * 1e6) / 1e6)}</td><td class="num">${costEur !== null ? eur(costEur / q) : "–"}</td>
      <td class="num">${value !== null ? `${eur(value)}<div class="small">${costEur ? pct((value / costEur - 1) * 100) : ""}</div>` : '<span class="muted small">Kurs fehlt</span>'}</td></tr>`, costEur, value };
  }
  function body() {
    const P = cur.P, B = build(P), rows = B.recs.map(row);
    const sum = k => (rows.length && rows.every(r => Number.isFinite(r[k])) ? rows.reduce((a, r) => a + r[k], 0) : null);
    const cost = sum("costEur"), value = sum("value"), conv = B.recs.filter(r => r.target !== P.cur).map(r => r.sym);
    const fx = S() && S().get("fx"), n = B.recs.length;
    if (!n) return `<p class="small">Im Link steht keine Position, die sich übernehmen lässt.${B.skip.length ? ` ${B.skip.map(s => `${esc(s.sym)}: ${esc(s.why)}`).join(" · ")}` : ""}${P.bad.length ? ` Unlesbar: ${P.bad.length} Eintrag/Einträge.` : ""}</p>
      <div class="btn-row"><button type="button" class="btn ghost" data-dl-act="cancel">Schließen</button></div>`;
    return `<p class="small">Dieser Link enthält <b>${n} ${n === 1 ? "Position" : "Positionen"}</b> aus <b>${esc(DEPOTS[P.src])}</b>. Sie stehen nur in der Adresse – gespeichert werden sie erst nach Ihrer Bestätigung, und nur in diesem Browser.</p>
      <div class="table-wrap"><table class="dl-table"><thead><tr><th scope="col">Aktie</th><th scope="col" class="num">Stück</th><th scope="col" class="num">Einstand</th><th scope="col" class="num">Wert jetzt</th></tr></thead>
      <tbody>${rows.map(r => r.html).join("")}</tbody>
      ${cost !== null ? `<tfoot><tr><th scope="row">Summe</th><td></td><td class="num">${eur(cost)}</td><td class="num">${value !== null ? `${eur(value)}<div class="small">${pct((value / cost - 1) * 100)}</div>` : "–"}</td></tr></tfoot>` : ""}</table></div>
      ${B.skip.length ? `<p class="small warn-t">Nicht übernommen: ${B.skip.map(s => `${esc(s.sym)} (${esc(s.why)})`).join(", ")}.</p>` : ""}
      ${P.bad.length ? `<p class="small warn-t">${P.bad.length} ${P.bad.length === 1 ? "Eintrag ist" : "Einträge sind"} unlesbar und ${P.bad.length === 1 ? "bleibt" : "bleiben"} draußen.</p>` : ""}
      <p class="small muted">${conv.length ? `Werte mit Kursen in anderer Währung (${conv.map(esc).join(", ")}) werden zum EZB-Kurs${fx && fx.last ? ` vom ${dDate(fx.last)}` : ""} umgerechnet – der Einstand in Euro bleibt wie in der Broker-App. ` : ""}Ältere Einträge aus ${esc(DEPOTS[P.src])} zu diesen Werten werden ersetzt, Käufe aus anderen Depots bleiben. Rückgängig: „Stand vor dem Laden zurückholen“ unter Sichern und übertragen (7 Tage). Kurse in der Spalte „Wert jetzt“ kommen aus den Kursdaten der Seite und können etwas älter sein als in der App.</p>
      ${cur.fromAddress && iosBrowser() ? `<p class="small dl-ios"><b>App vom Home-Bildschirm?</b> Safari, die App und Browser in anderen Apps (WhatsApp, Claude …) speichern getrennt. Dann „Link kopieren“ tippen und in der App unter Depot → Sichern und übertragen → „Depot-Link einfügen“ einfügen.</p>` : ""}
      <div class="btn-row"><button type="button" class="btn" data-dl-act="apply">${n === 1 ? "Position" : `${n} Positionen`} übernehmen</button>${cur.fromAddress ? '<button type="button" class="btn ghost" data-dl-act="copy">Link kopieren</button>' : ""}<button type="button" class="btn ghost" data-dl-act="cancel">Abbrechen</button></div>`;
  }
  // Adresse ohne Positionen (ersetzt den Eintrag im Verlauf)
  const clearAddress = () => { if (/^#depot=/.test(location.hash)) history.replaceState(null, "", `${location.pathname}${location.search}#portfolio`); };
  async function show(P, fromAddress) {
    cur = { P, fromAddress, link: fromAddress ? location.href : "" };
    openDrawer("Depot aus Link übernehmen", `<p class="muted small">Lade Kurse und Wechselkurse …</p>`);
    await Promise.all([S().get("stocks") ? null : S().load("stocks"), S().get("fx") ? null : S().load("fx")]).catch(() => null);
    if (cur && cur.P === P && !$("drawer").hidden && $("drawerTitle").textContent === "Depot aus Link übernehmen") $("drawerBody").innerHTML = body();
  }
  function apply() {
    const P = cur.P, B = build(P);
    if (!B.recs.length || !window.DTD.pfImport) return;
    if ($("portfolio").hidden) location.hash = "portfolio";
    clearAddress();
    const res = window.DTD.pfImport(B.recs.map(r => ({ sym: r.sym, lots: r.lots.map(({ q, p, d, t }) => ({ q, p, d, t })), sells: [], note: "" })), `Depot-Link (${DEPOTS[P.src]})`, P.src, []);
    cur = null;
    closeDrawer();
    toast("Depot übernommen", `${res.added} ${res.added === 1 ? "Wert" : "Werte"} aus dem Link übernommen${res.merged ? `, ${res.merged} mit einem anderen Depot zusammengeführt` : ""}${res.replaced ? `, ${res.replaced} ersetzt` : ""}. Gespeichert nur in diesem Browser.`, 8000);
    setTimeout(() => { if (window.DTD.startPortfolio) window.DTD.startPortfolio(); window.dispatchEvent(new CustomEvent("dtd:portfolio")); }, 50);
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-dl-act]");
    if (!b) return;
    const act = b.dataset.dlAct;
    if (act === "apply" && cur) return apply();
    if (act === "cancel") { cur = null; clearAddress(); return closeDrawer(); }
    if (act === "copy" && cur && cur.link) {
      const t = cur.link, done = () => toast("Link kopiert", "Jetzt RojkoMoney vom Home-Bildschirm öffnen: Depot → Sichern und übertragen → „Depot-Link einfügen“.", 7000);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => toast("Kopieren ging nicht", "Bitte die Adresse oben im Browser lange drücken und kopieren.", 6000));
      return;
    }
    if (act === "read") {
      const P = parse(($("dlText") || {}).value);
      if (!P) { const h = $("dlHint"); if (h) h.textContent = "Kein Depot-Link erkannt – er enthält „#depot=“."; return; }
      return show(P, false);
    }
  });
  // Schließen über ✕ oder Hintergrund: Positionen aus der Adresse nehmen
  const drawerClosed = () => { if (cur && $("drawer").hidden) { cur = null; clearAddress(); } };
  new MutationObserver(drawerClosed).observe($("drawer"), { attributes: true, attributeFilter: ["hidden"] });

  // Einfügen von Hand (Portfolio → Sichern und übertragen)
  window.DTD.openDepotLink = () => openDrawer("Depot-Link einfügen", `<p class="small">Den ganzen Link einfügen – er beginnt mit https:// und enthält „#depot=“. Die Positionen werden zuerst angezeigt und erst nach Ihrer Bestätigung gespeichert, nur in diesem Browser.</p>
    <label class="small" for="dlText">Depot-Link</label><textarea id="dlText" rows="4" spellcheck="false" autocomplete="off" placeholder="https://…/#depot=tr,eur,…"></textarea>
    <p class="small warn-t" id="dlHint" role="status"></p>
    <div class="btn-row"><button type="button" class="btn" data-dl-act="read">Weiter</button><button type="button" class="btn ghost" data-dl-act="cancel">Abbrechen</button></div>`, () => { const t = $("dlText"); if (t) t.focus(); });
  window.DTD.depotLink = { parse, build };

  // Beim Öffnen der Seite mit #depot=…: nach dem ersten Zeichnen (app.js zeigt dafür das Portfolio) zur Bestätigung.
  // Ist die Seite schon offen (Link in die Adresszeile eingefügt), ändert sich nur der Teil hinter dem # – dann ebenso.
  const P0 = parse(location.hash);
  if (P0) document.addEventListener("DOMContentLoaded", () => setTimeout(() => show(P0, true), 0));
  window.addEventListener("hashchange", () => { const P = parse(location.hash); if (P) setTimeout(() => show(P, true), 0); });
})();

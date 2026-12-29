// ---------- Live: Uhr im Sekundentakt, Daten von selbst auf Neues prüfen ----------
// Kurse und Grafiken (TradingView) laufen in Echtzeit. Die Auswertungen entstehen auf GitHub: Marktlage alle 15 Minuten,
// Aktien-Daten zweimal täglich. Die App sieht jede Minute bzw. alle 5 Minuten nach und zeichnet nur, was sich geändert hat –
// ohne neu zu laden.
(() => {
  const bar = document.querySelector(".appbar");
  if (!bar) return;
  // Knopf: öffnet den Datenstand (status.js) – die tickende Uhr ist nur zum Ansehen und für Screenreader ausgeblendet
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "livechip";
  chip.setAttribute("aria-label", "Datenstand anzeigen");
  chip.title = "Datenstand: wann welche Auswertung zuletzt kam. Kurse und Grafiken: Echtzeit. Die App prüft von selbst auf Neues.";
  chip.innerHTML = `<span class="dot on" aria-hidden="true"></span><b aria-hidden="true">Live</b><span class="lc-clock num" aria-hidden="true"></span><span class="lc-age muted" aria-hidden="true"></span>`;
  chip.addEventListener("click", () => { if (window.DTD && window.DTD.openDataStatus) window.DTD.openDataStatus(); });
  bar.insertBefore(chip, document.getElementById("setBtn"));
  const clock = chip.querySelector(".lc-clock"), age = chip.querySelector(".lc-age");
  let checked = Date.now(), last = Date.now();
  const tick = () => {
    clock.textContent = new Date().toLocaleTimeString("de-DE");
    const s = Math.round((Date.now() - checked) / 1000);
    age.textContent = `geprüft vor ${s} s`;
  };
  const visible = id => { const el = document.getElementById(id); return el && !el.hidden; };
  async function refresh() {
    if (document.hidden) return;
    checked = Date.now();
    const D = window.DTD || {};
    if (D.reloadBot && (visible("bot") || D.trendBot)) D.reloadBot(true);
    // Aktien-Daten, Kennzahlen, Kaufideen: alle 5 Minuten nachsehen genügt, und nur bei dem, was schon geladen ist
    if (Date.now() - last < 5 * 60 * 1000 || !D.shared) return;
    last = Date.now();
    await D.shared.refresh();   // was sich geändert hat, meldet data.js mit dtd:shared
  }
  // Seiten mit eigener Kopie der Daten nachziehen (die anderen hören selbst auf dtd:shared) – auch wenn eine andere Seite offen ist:
  // Das Depot rechnet Hinweise und Meldungen
  let soon = 0;
  window.addEventListener("dtd:shared", e => {
    if (!["stocks", "fund", "swing", "firms"].includes(e.detail)) return;
    clearTimeout(soon);
    soon = setTimeout(() => {
      const D = window.DTD;
      if (D.portfolioCount && D.portfolioCount() && D.reloadPortfolio) D.reloadPortfolio();
      if (D.reloadTools && (visible("suchen") || visible("markt"))) D.reloadTools();
    }, 120);
  });
  tick();
  setInterval(tick, 1000);
  setInterval(refresh, 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { refresh(); tick(); } });
})();

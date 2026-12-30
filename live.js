// ---------- Kopfzeile: von wann sind die Kurse? Dazu von selbst auf Neues prüfen ----------
// Die Auswertungen entstehen auf GitHub, die Kurse an Börsentagen meist zweimal – ohne feste Uhrzeit, denn GitHub startet geplante
// Läufe oft Stunden später. Darum steht oben, von wann die Kurse sind, statt „Live“. Die App sieht alle 5 Minuten nach und zeichnet
// nur, was sich geändert hat, ohne neu zu laden.
(() => {
  const bar = document.querySelector(".appbar"), D = window.DTD;
  if (!bar) return;
  // Knopf: öffnet den Datenstand (status.js); der Punkt davor zeigt, ob alles da ist
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "livechip";
  chip.setAttribute("aria-label", "Datenstand anzeigen");
  chip.innerHTML = `<span class="dot" aria-hidden="true"></span><span class="lc-w">Kurse<span class="lc-v"></span></span><b class="num"></b>`;
  chip.addEventListener("click", () => { if (D.openDataStatus) D.openDataStatus(); });
  bar.insertBefore(chip, document.getElementById("setBtn"));
  const when = chip.querySelector("b"), pre = chip.querySelector(".lc-v");
  function paint() {
    const s = D.shared.stand();
    when.innerHTML = s ? s.short.replace(/^((?:Mon|Diens|Mitt|Donners|Frei|Sams|Sonn).*)$/, d => `${d.slice(0, 2)}<span class="lc-v">${d.slice(2)}</span>`) : "";   // am Handy genügt „Do“
    pre.textContent = s ? ` ${s.pre}` : "";   // am Handy ausgeblendet: „Kurse 22:16“ statt „Kurse von 22:16“
    chip.title = s ? `Die App rechnet mit Kursen ${s.von}. Antippen zeigt, wann welche Daten kamen.` : "Antippen zeigt, wann welche Daten kamen.";
  }
  const visible = id => { const el = document.getElementById(id); return el && !el.hidden; };
  let last = Date.now();
  async function refresh() {
    if (document.hidden) return;
    if (D.reloadBot && (visible("bot") || D.trendBot)) D.reloadBot(true);
    // Aktien-Daten, Kennzahlen, Kaufideen: alle 5 Minuten nachsehen genügt, und nur bei dem, was schon geladen ist
    if (Date.now() - last < 5 * 60 * 1000) return;
    last = Date.now();
    await D.shared.refresh();   // was sich geändert hat, meldet data.js mit dtd:shared
  }
  // Seiten mit eigener Kopie der Daten nachziehen (die anderen hören selbst auf dtd:shared) – auch wenn eine andere Seite offen ist:
  // Das Depot rechnet Hinweise und Meldungen
  const pull = () => {
    if (D.portfolioCount && D.portfolioCount() && D.reloadPortfolio) D.reloadPortfolio();
    if (D.reloadTools && (visible("suchen") || visible("markt"))) D.reloadTools();
  };
  let soon = 0;
  window.addEventListener("dtd:shared", e => {
    if (e.detail === "stocks") paint();
    if (!["stocks", "fund", "swing", "firms"].includes(e.detail)) return;
    clearTimeout(soon);
    soon = setTimeout(() => D.shared.quiet(pull), 120);
  });
  paint();
  setInterval(() => { paint(); refresh(); }, 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { paint(); refresh(); } });
})();

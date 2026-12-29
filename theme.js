// ---------- Farbschema: hell (Standard), dunkel oder wie das Gerät ----------
// Läuft im <head> vor dem ersten Zeichnen, damit nichts aufblitzt. Die Wahl bleibt in diesem Browser (dtd-theme, Teil der
// Sicherung). Wechsel per Schalter lädt die Seite neu, damit auch Diagramme und TradingView-Fenster die neuen Farben bekommen.
(() => {
  const KEY = "dtd-theme", ORDER = ["light", "dark", "auto"];
  // Neues helles Design (Dezember 2026): einmalig auf hell stellen, auch wenn früher „dunkel“ oder „wie das Gerät“ galt – danach
  // zählt wieder nur die eigene Wahl.
  const LOOK = "dtd-look", NOW = "papier";
  let pref = "light";
  try {
    if (JSON.parse(localStorage.getItem(LOOK) || "null") === NOW) {
      const v = JSON.parse(localStorage.getItem(KEY) || '"light"');
      if (ORDER.includes(v)) pref = v;
    } else {
      localStorage.removeItem(KEY);
      localStorage.setItem(LOOK, JSON.stringify(NOW));
    }
  } catch { /* ohne Speicher: hell */ }
  const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const effective = () => (pref === "dark" || (pref === "auto" && mq && mq.matches) ? "dark" : "light");
  function apply() {
    const t = effective();
    document.documentElement.dataset.theme = t;
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = t === "dark" ? "#171f28" : "#ffffff";   // wie die Kopfzeile
  }
  apply();
  // Gerät stellt um (z. B. abends auf dunkel): Farben sofort, Diagramme beim nächsten Zeichnen
  if (mq && mq.addEventListener) mq.addEventListener("change", () => { if (pref === "auto") apply(); });
  window.RojkoTheme = {
    get: () => pref,
    effective,
    set(p) {
      if (!ORDER.includes(p)) return;
      const before = effective();
      pref = p;
      try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ohne Speicher nur für diesen Besuch */ }
      apply();
      if (effective() !== before) setTimeout(() => location.reload(), 60);
    },
    next() { this.set(ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length]); },
  };
})();

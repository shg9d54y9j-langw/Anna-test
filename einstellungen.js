// ---------- Einstellungen: eine Seite für alles, was man selten braucht ----------
// Mia und Kaufregeln · Aussehen · Sicherung und Meldungen (Karten aus portfolio.js) · Konto, Datenstand, Anleitung, Neuerungen.
// Jede Einstellung wirkt sofort und bleibt in diesem Browser.
(() => {
  const D = window.DTD;
  const seg = (attr, label, list, on) => `<div class="seg" role="group" aria-label="${label}">${list.map(([k, l]) => `<button type="button" ${attr}="${k}" aria-pressed="${k === on}">${l}</button>`).join("")}</div>`;
  const link = (act, name, sub) => `<button type="button" class="set-row" data-set="${act}"><span class="set-n"><b>${name}</b><small>${sub}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7"/></svg></button>`;
  const ctrl = (name, sub, html) => `<div class="set-row"><span class="set-n"><b>${name}</b>${sub ? `<small>${sub}</small>` : ""}</span>${html}</div>`;
  const toggle = (attr, on, label) => `<label class="switch"><input type="checkbox" ${attr}${on ? " checked" : ""} aria-label="${label}"><i aria-hidden="true"></i></label>`;
  const card = (title, rows) => `<article class="card set-card"><div class="card-head"><h2 class="card-title">${title}</h2></div><div class="set-list">${rows.filter(Boolean).join("")}</div></article>`;
  const ACCOUNT = { off: "App-Link teilen", out: "nicht angemeldet", lock: "Sync-Passwort fehlt", err: "Abgleich gestört", on: "angemeldet und abgeglichen" };
  const age = t => { const h = (Date.now() - Date.parse(t)) / 36e5; return !Number.isFinite(h) ? "wann welche Daten kamen" : h < 1 ? "Kurse gerade eben" : h < 24 ? `Kurse vor ${Math.round(h)} Std.` : `Kurse vor ${Math.round(h / 24)} ${Math.round(h / 24) === 1 ? "Tag" : "Tagen"}`; };

  function render() {
    const host = $("settingsBody");
    if (!host || $("einstellungen").hidden) return;
    const cfg = D.plan ? D.plan.cfg() : null, stocks = D.shared.get("stocks"), folds = D.folds, theme = window.RojkoTheme;
    redraw(host, card("Mia und Kaufregeln", [
        link("mia", "Mia", "Stimme, Anrede, Knopf in der Leiste"),
        cfg && link("plan", "Kaufregeln", `höchstens ${fmt(cfg.risk, cfg.risk % 1 ? 1 : 0)}\u00a0% des Depots riskieren, höchstens ${cfg.max}\u00a0% je Aktie`),
      ])
      + card("Aussehen", [
        theme && ctrl("Farben", "", seg("data-theme-set", "Farben", [["light", "Hell"], ["dark", "Dunkel"], ["auto", "Wie das Gerät"]], theme.get())),
        folds && ctrl("Karten", "", seg("data-folds-set", "Karten", [["false", "Übersichtlich"], ["true", "Alles offen"]], String(folds.all()))),
        link("layout", "Startseite und Bereiche", "Karten sortieren, Seiten ausblenden"),
        D.swipe && ctrl("Wischen wechselt die Seite", "am Handy nach links oder rechts", toggle("data-swipe-toggle", D.swipe.enabled(), "Wischen wechselt die Seite")),
      ])
      + D.pfCards.backup() + D.pfCards.push()
      + card("App und Konto", [
        link("account", "Konto und App teilen", ACCOUNT[D.accountState ? D.accountState() : "off"]),
        link("status", "Datenstand", age(stocks && stocks.updated)),
        link("guide", "Kurze Anleitung", "wie die App aufgebaut ist"),
        link("install", "Als App installieren", "auf den Home-Bildschirm legen"),
      ])
      + (D.whatsNewAll ? D.whatsNewAll() : ""));
    window.dispatchEvent(new Event("dtd:sections"));
  }
  const ACT = {
    mia: () => D.openMia("set:miaName"), plan: () => D.openMia("set:miaPlan"), layout: () => D.layout.open(), account: () => D.openAccount(),
    status: () => D.openDataStatus(), guide: () => D.showGuide(), install: () => D.installApp(),
  };
  document.addEventListener("click", e => {
    const r = e.target.closest("[data-set]");
    if (r && ACT[r.dataset.set]) return ACT[r.dataset.set]();
    const ts = e.target.closest("[data-theme-set]");
    if (ts) { window.RojkoTheme.set(ts.dataset.themeSet); return render(); }
    const fs = e.target.closest("[data-folds-set]");
    if (fs) { D.folds.setAll(fs.dataset.foldsSet === "true"); return render(); }
  });
  // Eigene Eingaben sofort zeigen; treffen nur Daten ein, warten, solange der Cursor in einem Textfeld steht (Kanalname, Push-Liste)
  let soon = 0;
  const busy = () => { const a = document.activeElement; return !!a && $("settingsBody").contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== "checkbox"; };
  const fresh = () => { if (busy()) soon = setTimeout(later, 1000); else render(); };
  const later = () => D.shared.quiet(fresh);   // erst nach dem Tipp entscheiden – er kann ins Textfeld gegangen sein
  window.addEventListener("dtd:settings", () => { clearTimeout(soon); render(); });
  for (const ev of ["dtd:backup", "dtd:watch", "dtd:alarms", "dtd:portfolio", "dtd:plan", "dtd:access", "dtd:shared", "dtd:layout"]) window.addEventListener(ev, () => { clearTimeout(soon); soon = setTimeout(later, 60); });
  window.addEventListener("dtd:view", e => { if (e.detail === "einstellungen") render(); });
  D.startSettings = () => { render(); D.shared.load("stocks"); };
})();

// ---------- Navigation: Unter-Navigation je Bereich, auf dem Handy unten vier Bereiche und „Mehr“ ----------
// Leiste unten: Start, Depot, in der Mitte Mia, dann Markt – die übrigen Bereiche und die Einstellungen stehen im Fenster „Mehr“.
// Aktien findet die Lupe oben auf jeder Seite. Ohne Mia-Knopf (abschaltbar) rückt der Aktien-Check in die Leiste. Ein in „Seite
// anpassen“ ausgeblendeter Hauptbereich macht seinen Platz für den nächsten frei.
(() => {
  const tabs = [...document.querySelectorAll(".tabs .tab")];
  const ALL = tabs.map(t => t.dataset.tab), PRIMARY = ["home", "portfolio", "markt", "aktie"];
  const SHORT = { home: "Start", portfolio: "Depot", vermoegen: "Vermögen", aktie: "Aktie", markt: "Markt", tools: "Werkzeuge", ideas: "Ideen", bots: "Bots" };
  const WHAT = { home: "Heute wichtig, Hinweise und Termine", portfolio: "Ihre Aktien, Journal, Import und Steuer", vermoegen: "Musterportfolio und Sparplan", aktie: "Note, Plan und Nachrichten",
    markt: "Marktlage, Heatmap und Nachrichten", tools: "Screener, Kalender, Alarme", ideas: "Favoriten, Swing-Planer, Theorie", bots: "Trend-Bot, Copy-Trading und Tagesempfehlung" };
  const icon = id => { const t = id === "bots" ? $("botsBtn") : $(`tab-${id}`); const svg = t && t.querySelector("svg"); return svg ? svg.outerHTML : ""; };
  const PURSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5V18a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-3M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5A1.5 1.5 0 0 0 5.5 8H19a1 1 0 0 1 1 1v3"/><path d="M21 12h-5a2 2 0 0 0 0 4h5z"/></svg>';
  const CALC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01"/></svg>';
  const MORE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
  const go = g => window.DTD.openGroup(g);
  const hiddenViews = () => new Set(window.DTD.layout ? window.DTD.layout.get().hide : []);
  const botsOk = () => !window.DTD.botsAllowed || window.DTD.botsAllowed();
  const miaOn = () => !!(window.DTD.mia && window.DTD.mia.shown && window.DTD.mia.shown());
  // drei Plätze und Mia, sonst vier: die Hauptbereiche, ausgeblendete werden durch den nächsten sichtbaren ersetzt
  function slots() {
    const off = hiddenViews(), n = miaOn() ? 3 : 4, main = PRIMARY.filter(g => !off.has(g));
    for (const g of ALL) { if (main.length >= n) break; if (!main.includes(g) && !off.has(g)) main.push(g); }
    return main.slice(0, n);
  }
  const moreGroups = () => { const off = hiddenViews(), main = slots(); return [...ALL.filter(g => !main.includes(g) && !off.has(g)), ...(botsOk() && !off.has("bots") ? ["bots"] : [])]; };

  // Knopfleiste unten (Handy)
  const bar = document.createElement("nav");
  bar.className = "bottomnav";
  bar.setAttribute("aria-label", "Hauptbereiche");
  const paintBar = () => {
    const b = slots().map(id => `<button type="button" data-go="${id}">${icon(id)}<span>${SHORT[id] || id}</span></button>`);
    if (miaOn()) b.splice(2, 0, `<i class="nav-mid" aria-hidden="true"></i>`);   // Platz für Mia (assistant.js legt ihren Knopf darüber)
    bar.innerHTML = b.join("") + `<button type="button" class="nav-more" data-more aria-haspopup="dialog" aria-label="Mehr: weitere Bereiche und Einstellungen">${MORE_ICON}<span>Mehr</span></button>`;
  };
  paintBar();
  document.body.append(bar);
  // Fenster „Mehr“: weitere Bereiche mit Erklärung, dazu Einstellungen
  function openMore() {
    const cur = (document.querySelector("#views > .view:not([hidden])") || {}).id, curG = cur ? window.DTD.groupOf(cur) : "";
    const tile = (id, go, on, svg, name, what) => `<button type="button" class="navtile${on ? " on" : ""}" ${go}="${id}"${on ? ' aria-current="page"' : ""}>${svg}<b>${name}</b><small>${what}</small></button>`;
    const row = g => tile(g, "data-go", g === curG && cur !== "budget" && cur !== "rechner", icon(g), g === "aktie" ? "Aktien-Check" : SHORT[g], WHAT[g])
      + (g === "vermoegen" ? tile("budget", "data-hash", cur === "budget", PURSE, "Haushalt", "Ausgaben, Limits, Sparziele") + tile("rechner", "data-hash", cur === "rechner", CALC, "Rechner", "Nettovermögen, Verkauf, Kredit") : "");
    const util = (act, label, sub) => `<button type="button" class="navsheet-row util" data-more-act="${act}"><span><b>${label}</b><small>${sub}</small></span></button>`;
    openDrawer("Mehr", `<nav class="navsheet navtiles" aria-label="Weitere Bereiche">${moreGroups().map(row).join("")}</nav>
      <h3 class="swing-h3">Einstellungen</h3>
      <div class="navsheet">${util("mia", "Mia einstellen", "Anrede, Stimme, Risiko je Kauf")}${util("layout", "Seite anpassen", "Bereiche und Karten ein- oder ausblenden")}${util("account", "Konto und App teilen", "Link an Freunde schicken, anmelden")}${util("theme", "Farbschema", "Hell, dunkel oder wie das Gerät")}${util("help", "Kurze Anleitung", "Wie die App aufgebaut ist")}</div>`);
  }
  bar.addEventListener("click", e => {
    if (e.target.closest("[data-more]")) return openMore();
    const b = e.target.closest("button[data-go]");
    if (b) go(b.dataset.go);
  });
  document.addEventListener("click", e => {
    const r = e.target.closest(".navsheet [data-go]");
    if (r) { closeDrawer(); return go(r.dataset.go); }
    const h = e.target.closest(".navsheet [data-hash]");
    if (h) { closeDrawer(); location.hash = h.dataset.hash; return; }
    const u = e.target.closest("[data-more-act]");
    if (!u) return;
    const act = u.dataset.moreAct;
    closeDrawer();
    if (act === "mia" && window.DTD.openMia) window.DTD.openMia("set:miaAnrede");
    if (act === "layout" && window.DTD.layout) window.DTD.layout.open();
    if (act === "account" && window.DTD.openAccount) window.DTD.openAccount();
    if (act === "theme" && window.RojkoTheme) { window.RojkoTheme.next(); toast("Farbschema", `Jetzt: ${({ auto: "wie das Gerät", light: "hell", dark: "dunkel" })[window.RojkoTheme.get()]} – nochmals antippen zum Wechseln.`, 3500); }
    if (act === "help" && window.DTD.showGuide) window.DTD.showGuide();
  });
  for (const ev of ["dtd:layout", "dtd:access", "dtd:mia"]) window.addEventListener(ev, () => { paintBar(); sync(); });

  // Farbschema-Schalter in der Kopfzeile (am Handy unter „Mehr“): hell → dunkel → wie das Gerät
  const THEME_ICON = {
    auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none"/></svg>',
    light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>',
    dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  };
  const THEME_NAME = { auto: "wie das Gerät", light: "hell", dark: "dunkel" };
  const appbar = document.querySelector(".appbar");
  if (appbar && window.RojkoTheme) {
    const tb = document.createElement("button");
    tb.type = "button";
    tb.className = "icon-btn theme-btn";
    const paint = () => { const p = window.RojkoTheme.get(); tb.innerHTML = THEME_ICON[p]; tb.setAttribute("aria-label", `Farbschema: ${THEME_NAME[p]} – umschalten`); tb.title = `Farbschema: ${THEME_NAME[p]} (antippen zum Wechseln)`; };
    paint();
    tb.addEventListener("click", () => { window.RojkoTheme.next(); paint(); });
    appbar.insertBefore(tb, appbar.querySelector(".livechip"));
  }

  // Unter-Navigation: Knöpfe für alle Abschnitte mit data-section im sichtbaren Bereich
  function buildSubnav(view) {
    if (!view) return;
    let nav = view.querySelector(":scope > .subnav");
    const sections = [...view.querySelectorAll("[data-section]")].filter(s => s.offsetParent !== null);
    // Zusammengeklappte Karten sind selbst das Verzeichnis der Seite – die Sprungleiste gibt es nur bei „Alles offen“
    const compact = window.DTD.folds && !window.DTD.folds.all() && view.querySelectorAll("[data-fold]").length > 1;
    if (compact || sections.length < 2) { if (nav) nav.remove(); return; }
    if (!nav) {
      nav = document.createElement("div");
      nav.className = "subnav";
      nav.setAttribute("role", "navigation");
      nav.setAttribute("aria-label", "Abschnitte");
      const head = view.querySelector(":scope > .view-head");
      if (head) head.after(nav); else view.prepend(nav);
    }
    nav.innerHTML = `<span class="label">Springen zu</span>` + sections.map((s, i) => `<button type="button" data-i="${i}">${s.dataset.section}</button>`).join("");
    nav.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
      const s = sections[+b.dataset.i];
      if (window.DTD.folds) window.DTD.folds.open(s);
      s.scrollIntoView({ behavior: "smooth", block: "start" });
    }));
    // läuft die Leiste nach rechts weiter, blendet sie dort weich aus
    const edge = () => nav.classList.toggle("more-right", nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4);
    if (!nav.dataset.edge) { nav.dataset.edge = "1"; nav.addEventListener("scroll", edge, { passive: true }); window.addEventListener("resize", edge); }
    edge();
    observe(view, sections, nav);
  }
  let io = null;
  function observe(view, sections, nav) {
    if (io) io.disconnect();
    if (!("IntersectionObserver" in window)) return;
    io = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (!vis) return;
      const i = sections.indexOf(vis.target);
      nav.querySelectorAll("button").forEach(b => b.classList.toggle("on", +b.dataset.i === i));
      // aktiven Abschnitt in der Leiste sichtbar halten (nur waagrecht, die Seite springt nicht)
      const on = nav.querySelector("button.on");
      if (on && (on.offsetLeft < nav.scrollLeft || on.offsetLeft + on.offsetWidth > nav.scrollLeft + nav.clientWidth)) nav.scrollTo({ left: on.offsetLeft - 24, behavior: "smooth" });
    }, { rootMargin: "-120px 0px -60% 0px" });
    sections.forEach(s => io.observe(s));
  }
  function sync() {
    const v = document.querySelector("#views > .view:not([hidden])"), g = (v && window.DTD.groupOf(v.id)) || "home";
    bar.querySelectorAll("[data-go]").forEach(b => { const on = b.dataset.go === g; b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    // Bereich aus „Mehr“ offen (nicht Bots – die haben oben ihren eigenen Knopf): „Mehr“ hervorheben
    const more = bar.querySelector("[data-more]"), inMore = g !== "bots" && !slots().includes(g);
    if (more) { more.classList.toggle("on", inMore); if (inMore) more.setAttribute("aria-current", "page"); else more.removeAttribute("aria-current"); }
    const at = [...bar.children].findIndex(b => b.classList.contains("on"));
    bar.classList.toggle("none", at < 0);
    if (at >= 0) bar.style.setProperty("--at", String(at));   // der Goldstrich gleitet zum gewählten Bereich
    requestAnimationFrame(() => buildSubnav(document.querySelector("#views > .view:not([hidden])")));
  }
  window.addEventListener("hashchange", () => setTimeout(sync, 0));
  window.addEventListener("dtd:data", () => setTimeout(sync, 50));
  window.addEventListener("dtd:sections", () => setTimeout(sync, 50));
  window.addEventListener("dtd:market", () => setTimeout(sync, 50));
  document.addEventListener("DOMContentLoaded", () => setTimeout(() => { paintBar(); sync(); }, 0));
  window.DTD.syncNav = sync;
  // Handy: lange Einleitungen sind auf drei Zeilen gekürzt – Antippen zeigt alles
  document.addEventListener("click", e => { const l = e.target.closest(".view-head .lead"); if (l && !e.target.closest("a, button")) l.classList.toggle("open"); });
})();

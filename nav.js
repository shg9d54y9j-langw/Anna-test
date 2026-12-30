// ---------- Handy: Leiste unten mit den vier Bereichen, in der Mitte Mia ----------
// Start · Depot · (Mia) · Ideen · Geld. Ohne Mia-Knopf (abschaltbar) verteilen sich die vier Bereiche auf die ganze Breite. Ein
// Bereich, dessen Seiten alle ausgeblendet sind (Einstellungen → „Startseite und Bereiche“), fehlt. Welche Seite sich öffnet und
// was „noch einmal tippen“ bewirkt, regelt app.js (openGroup). Dazu die Leiste „Springen zu“ für „Alles offen“.
(() => {
  const S = window.DTD.shared;
  const FIRST = { home: "home", depot: "portfolio", ideas: "ideen", geld: "budget" };   // das Zeichen der ersten Seite steht für den Bereich
  const icon = g => { const svg = document.querySelector(`#tab-${FIRST[g]} svg`); return svg ? svg.outerHTML : ""; };
  const miaOn = () => !!(window.DTD.mia && window.DTD.mia.shown && window.DTD.mia.shown());
  const shown = () => { const off = new Set(window.DTD.layout ? window.DTD.layout.get().hide : []); return Object.keys(FIRST).filter(g => GROUPS[g].some(v => !off.has(v))); };

  const bar = document.createElement("nav");
  bar.className = "bottomnav";
  bar.setAttribute("aria-label", "Bereiche");
  function paintBar() {
    const b = shown().map(g => `<button type="button" data-go="${g}">${icon(g)}<span>${GROUP_LABEL[g]}</span></button>`);
    if (miaOn()) b.splice(Math.ceil(b.length / 2), 0, `<i class="nav-mid" aria-hidden="true"></i>`);   // Platz für Mia (assistant.js legt ihren Knopf darüber)
    bar.innerHTML = b.join("");
    bar.style.setProperty("--n", String(b.length));
    document.documentElement.style.setProperty("--mia-x", String((Math.ceil((b.length - 1) / 2) + .5) / b.length));   // ihr Knopf sitzt in der Mitte dieser Spalte
  }
  paintBar();
  document.body.append(bar);
  bar.addEventListener("click", e => { const b = e.target.closest("button[data-go]"); if (b) window.DTD.openGroup(b.dataset.go); });
  for (const ev of ["dtd:layout", "dtd:access", "dtd:mia"]) window.addEventListener(ev, () => S.quiet(freshBar));

  // Unter-Navigation: Knöpfe für alle Abschnitte mit data-section im sichtbaren Bereich
  const targets = new WeakMap(), drawn = new WeakMap();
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
      nav.addEventListener("click", e => {
        const b = e.target.closest("button[data-i]"), s = b && (targets.get(e.currentTarget) || [])[+b.dataset.i];
        if (!s) return;
        if (window.DTD.folds) window.DTD.folds.open(s);
        s.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      const head = view.querySelector(":scope > .view-head");
      if (head) head.after(nav); else view.prepend(nav);
    }
    // dieselben Abschnitte wie vorher: Knöpfe stehen lassen, nur die (neu gezeichneten) Ziele tauschen
    const html = `<span class="label">Springen zu</span>` + sections.map((s, i) => `<button type="button" data-i="${i}">${s.dataset.section}</button>`).join("");
    targets.set(nav, sections);
    if (drawn.get(nav) !== html) { nav.innerHTML = html; drawn.set(nav, html); }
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
    const { view, menu, group } = window.DTD.here();
    bar.querySelectorAll("[data-go]").forEach(b => { const on = b.dataset.go === group; b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", view === menu ? "page" : "true"); else b.removeAttribute("aria-current"); });
    const at = [...bar.children].findIndex(b => b.classList.contains("on"));
    bar.classList.toggle("none", at < 0);
    if (at >= 0) bar.style.setProperty("--at", String(at));   // der Goldstrich gleitet zum gewählten Bereich
    requestAnimationFrame(() => S.quiet(freshNav));
  }
  function freshNav() { buildSubnav(document.querySelector("#views > .view:not([hidden])")); }
  function freshBar() { paintBar(); sync(); window.dispatchEvent(new Event("dtd:bar")); }
  for (const [ev, ms] of [["dtd:view", 0], ["dtd:data", 50], ["dtd:sections", 50], ["dtd:market", 50]]) window.addEventListener(ev, () => setTimeout(sync, ms));
  document.addEventListener("DOMContentLoaded", () => setTimeout(() => { paintBar(); sync(); window.dispatchEvent(new Event("dtd:bar")); }, 0));
  window.DTD.syncNav = sync;
  // Handy: lange Einleitungen sind auf zwei Zeilen gekürzt – Antippen zeigt alles
  document.addEventListener("click", e => { const l = e.target.closest(".view-head .lead"); if (l && !e.target.closest("a, button")) l.classList.toggle("open"); });
})();

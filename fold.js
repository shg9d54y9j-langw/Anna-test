// ---------- Karten zum Auf- und Zuklappen: jede Seite zeigt zuerst das Wichtigste, der Rest ist eine Zeile ----------
// Eine Karte mit data-fold="schlüssel" zeigt zugeklappt nur ihre Kopfzeile (ihr erstes Element: Titel und kurze Angabe). Ein Tipp
// darauf öffnet sie. Der Zustand gilt für diesen Besuch (sessionStorage) und übersteht das Neuzeichnen; beim nächsten Öffnen der
// App ist die Seite wieder aufgeräumt. data-fold-open: Karte ist von Anfang an offen, lässt sich aber zuklappen.
// „Seite anpassen“ → „Alles offen“ zeigt alle Karten aufgeklappt (dtd-folds, nur in diesem Browser).
(() => {
  const KEY = "dtd-folds", VISIT = "dtd-folds-visit";
  const views = document.getElementById("views");
  let mem = {};
  try { const m = JSON.parse(sessionStorage.getItem(VISIT) || "{}"); if (m && typeof m === "object" && !Array.isArray(m)) mem = m; } catch { /* ohne Speicher: alles zu */ }
  const isAll = () => (store.get(KEY, {}) || {}).all === true;
  const isOpen = el => { const k = el.dataset.fold; return k in mem ? mem[k] === true : isAll() || el.hasAttribute("data-fold-open"); };

  // Kopfzeile herrichten: der Titel wird zum Knopf (Tastatur und Vorlesen funktionieren), der Knopf füllt die ganze Zeile
  function dress(el) {
    const head = el.firstElementChild, title = head && (head.matches("h2, h3") ? head : head.querySelector("h2, h3"));
    if (!title) return;
    head.classList.add("fold-head");
    let b = title.querySelector(":scope > .fold-btn");
    if (!b) { b = document.createElement("button"); b.type = "button"; b.className = "fold-btn"; b.append(...title.childNodes); title.append(b); }
    const on = isOpen(el);
    b.setAttribute("aria-expanded", String(on));
    el.classList.toggle("is-folded", !on);
  }
  // Zugeklappte Karten, die aufeinanderfolgen, bilden ein gemeinsames Blatt mit feinen Linien statt vieler Kästen
  function join() {
    const view = views && views.querySelector(":scope > .view:not([hidden])");
    if (!view) return;
    const blocks = [], walk = p => { for (const c of p.children) { if (c.matches(".stack, [data-home]:not(.card)")) walk(c); else if (c.getClientRects().length) blocks.push(c); } };
    walk(view);
    const folded = c => !!c && c.matches(".card.is-folded, details.card:not([open])");
    blocks.forEach((c, i) => {
      if (!c.matches(".card[data-fold], details.card")) return;
      c.classList.toggle("join-prev", folded(c) && folded(blocks[i - 1]));
      c.classList.toggle("join-next", folded(c) && folded(blocks[i + 1]));
    });
  }
  function paint(force = false) {
    let n = 0;
    for (const el of views.querySelectorAll("[data-fold]")) if (force || !el.firstElementChild || !el.firstElementChild.classList.contains("fold-head")) { dress(el); n++; }
    if (n || force) join();
  }
  const remember = (key, on) => { mem[key] = on; try { sessionStorage.setItem(VISIT, JSON.stringify(mem)); } catch { /* gilt dann nur bis zum Neuladen */ } };
  const grow = (el, from) => { if (window.DTD.motion) window.DTD.motion.height(el, from); };
  function set(el, on, { smooth = false } = {}) {
    const from = smooth ? el.offsetHeight : 0;
    remember(el.dataset.fold, on);
    dress(el);
    join();
    if (smooth) grow(el, from);
    if (!on) return;
    if (smooth) { el.classList.add("unfolding"); setTimeout(() => el.classList.remove("unfolding"), 500); }
    requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));   // Diagramme messen ihre Breite erst, wenn sie sichtbar sind
  }
  // Sprungziel sichtbar machen: die Karte selbst und alle Karten darum herum öffnen
  function unfold(el) {
    for (let f = el && el.closest("[data-fold]"); f; f = f.parentElement && f.parentElement.closest("[data-fold]")) if (f.classList.contains("is-folded")) set(f, true);
    for (let d = el && el.closest("details"); d; d = d.parentElement && d.parentElement.closest("details")) d.open = true;
  }
  document.addEventListener("click", e => {
    const b = e.target.closest(".fold-btn"), el = b && b.closest("[data-fold]");
    if (el) set(el, el.classList.contains("is-folded"), { smooth: true });
  });
  // Übrige Aufklapper (<details>): Inhalt gleitet nur beim Antippen herein, nicht bei jedem Neuzeichnen
  document.addEventListener("click", e => {
    const s = e.target.closest("summary"), d = s && s.parentElement;
    if (!d || d.tagName !== "DETAILS") return;
    if (!d.open) { d.classList.add("unfolding"); setTimeout(() => d.classList.remove("unfolding"), 500); }
    const from = d.offsetHeight;
    requestAnimationFrame(() => { if (d.isConnected) grow(d, from); });
  });
  document.addEventListener("toggle", e => { if (e.target.matches && e.target.matches("details.card")) join(); }, true);
  window.DTD.folds = {
    all: isAll, open: unfold, remember,
    setAll(on) { mem = {}; try { sessionStorage.removeItem(VISIT); } catch { /* egal */ } store.set(KEY, { all: on === true }); paint(true); if (on) window.dispatchEvent(new Event("resize")); },
  };
  if (!views) return;
  new MutationObserver(l => { if (l.some(m => m.addedNodes.length)) paint(); }).observe(views, { childList: true, subtree: true });
  window.addEventListener("dtd:view", () => requestAnimationFrame(join));
  window.addEventListener("dtd:layout", () => requestAnimationFrame(join));
  paint(true);
})();

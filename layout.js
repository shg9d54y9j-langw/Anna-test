// ---------- Seite anpassen: Bereiche ausblenden, Karten der Startseite ausblenden und umsortieren ----------
// Nur in diesem Browser (dtd-layout, Teil der Sicherung). Ausgeblendete Bereiche verschwinden aus den Reitern, der Leiste unten
// und „Alle Themen“; über Links (z. B. „Neu in RojkoMoney“) bleiben sie erreichbar. Die Übersicht lässt sich nicht ausblenden.
// Bots und Copy-Trading sind von Anfang an ausgeblendet (bots: true blendet sie ein); im Demokonto laufen sie davon unberührt weiter.
(() => {
  const KEY = "dtd-layout";
  const VIEWS = [...document.querySelectorAll(".tabs .tab")].map(t => ({ id: t.dataset.tab, label: (t.querySelector("span") || t).textContent.trim() }))
    .concat(document.getElementById("botsBtn") ? [{ id: "bots", label: "Bots und Copy-Trading" }] : []);
  const TOP = [["brief", "Mia und „Heute wichtig“"], ["depot", "Depot und Watchlist"], ["start", "Schnellknöpfe"], ["since", "Seit Ihrem letzten Besuch"], ["neu", "Neu in RojkoMoney"], ["alerts", "Hinweise zu Ihren Aktien"], ["today", "Neu heute und Termine"]];
  const TOP_OLD = "brief,since,neu,start,alerts,depot,today";   // Grundordnung bis 28.12.2026: wer sie nie geändert hat, bekommt die neue
  const DASH = [["market", "Marktlage"], ["sessions", "Börsen"], ["journal", "Mein Handelstag"], ["rules", "Tagesregeln"]];
  const arr = a => (Array.isArray(a) ? a.filter(x => typeof x === "string") : []);
  // gespeicherte Reihenfolge; später hinzugekommene Karten hinter ihren Vorgänger in der Grundordnung (sonst ganz nach vorn)
  const order = (saved, all) => {
    const ids = all.map(([k]) => k), out = arr(saved).filter(k => ids.includes(k));
    ids.forEach((k, i) => { if (out.includes(k)) return; const prev = ids.slice(0, i).reverse().find(x => out.includes(x)); out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, k); });
    return out;
  };
  function get() {
    const c = store.get(KEY, {}) || {};
    const bots = c.bots === true, hide = arr(c.hide).filter(id => id !== "home" && id !== "bots" && VIEWS.some(v => v.id === id));
    return { bots, hide: bots ? hide : [...hide, "bots"], homeHide: arr(c.homeHide), top: order(arr(c.top).join() === TOP_OLD ? [] : c.top, TOP), dash: order(c.dash, DASH) };
  }
  const set = c => { store.set(KEY, c); apply(); window.dispatchEvent(new Event("dtd:layout")); };
  window.addEventListener("dtd:access", () => apply());   // Anmeldung geändert: Bots-Knopf ein- oder ausblenden

  let style = null;
  function apply() {
    const c = get(), hide = new Set(c.hide);
    for (const v of VIEWS) {
      const off = hide.has(v.id);
      const tab = document.getElementById(v.id === "bots" ? "botsBtn" : `tab-${v.id}`);
      const denied = v.id === "bots" && window.DTD.botsAllowed && !window.DTD.botsAllowed();   // nur für den Besitzer (login.js)
      if (tab) tab.hidden = off || denied;
      document.querySelectorAll(`.bottomnav [data-go="${v.id}"], .navsheet [data-go="${v.id}"]`).forEach(b => { b.hidden = off; });
    }
    // Karten der Startseite: ausblenden und umsortieren
    if (!style) { style = document.createElement("style"); style.id = "layoutStyle"; document.head.append(style); }
    style.textContent = c.homeHide.map(k => `#home [data-home="${k}"]{display:none!important}`).join("");
    const dash = document.getElementById("ovDash");
    const at = dash ? c.dash.map(k => dash.querySelector(`:scope > [data-home="${k}"]`)).filter(Boolean) : [];
    if (at.some((el, i) => dash.children[i] !== el)) dash.prepend(...at);   // echte Reihenfolge – so stimmt sie auch für Tastatur und Vorlesen
  }

  function body() {
    const c = get(), hide = new Set(c.hide), hh = new Set(c.homeHide);
    const row = (kind, id, label, on, i, n) => `<li><label><input type="checkbox" data-lay="${kind}" data-id="${id}"${on ? " checked" : ""}> ${esc(label)}</label>${n ? `<button type="button" class="icon-btn" data-lay-move="${kind}" data-id="${id}" data-dir="-1" aria-label="${esc(label)} nach oben"${i === 0 ? " disabled" : ""}>↑</button><button type="button" class="icon-btn" data-lay-move="${kind}" data-id="${id}" data-dir="1" aria-label="${esc(label)} nach unten"${i === n - 1 ? " disabled" : ""}>↓</button>` : ""}</li>`;
    const label = (all, k) => (all.find(([x]) => x === k) || [k, k])[1];
    const th = window.RojkoTheme ? window.RojkoTheme.get() : "light";
    const themeRow = window.RojkoTheme ? `<h3 class="swing-h3">Farbschema</h3>
      <div class="seg" role="group" aria-label="Farbschema">${[["light", "Hell"], ["dark", "Dunkel"], ["auto", "Wie das Gerät"]].map(([k, l]) => `<button type="button" data-theme-set="${k}" aria-pressed="${th === k}">${l}</button>`).join("")}</div>` : "";
    return `<p class="small">Was Sie nicht brauchen, blenden Sie hier aus. Gespeichert nur in diesem Browser – „Sicherung herunterladen“ im Portfolio nimmt es mit.</p>
      ${themeRow}
      ${window.DTD.folds ? `<h3 class="swing-h3">Karten</h3>
      <div class="seg" role="group" aria-label="Karten">${[[false, "Übersichtlich"], [true, "Alles offen"]].map(([on, l]) => `<button type="button" data-folds-set="${on}" aria-pressed="${window.DTD.folds.all() === on}">${l}</button>`).join("")}</div>
      <p class="muted small">Übersichtlich: Jede Seite zeigt zuerst das Wichtigste, der Rest klappt beim Antippen auf.</p>` : ""}
      ${window.DTD.swipe ? `<h3 class="swing-h3">Bedienung am Handy</h3><label class="lay-swipe"><input type="checkbox" data-swipe-toggle${window.DTD.swipe.enabled() ? " checked" : ""}> Nach links oder rechts wischen wechselt den Bereich</label>` : ""}
      <h3 class="swing-h3">Bereiche</h3>
      <ul class="lay-list">${VIEWS.filter(v => v.id !== "home" && !(v.id === "bots" && window.DTD.botsAllowed && !window.DTD.botsAllowed())).map(v => row("view", v.id, v.label, !hide.has(v.id))).join("")}</ul>
      <h3 class="swing-h3">Startseite: Ihre Karten oben</h3>
      <ul class="lay-list">${c.top.map((k, i) => row("top", k, label(TOP, k), !hh.has(k), i, c.top.length)).join("")}</ul>
      <h3 class="swing-h3">Startseite: weitere Karten</h3>
      <ul class="lay-list">${c.dash.map((k, i) => row("dash", k, label(DASH, k), !hh.has(k), i, c.dash.length)).join("")}</ul>
      <div class="btn-row"><button type="button" class="btn ghost" data-lay-reset>Alles zurücksetzen</button></div>`;
  }
  const refresh = () => { const el = document.getElementById("layBody"); if (el) el.innerHTML = body(); };
  function open() { openDrawer("Seite anpassen", `<div id="layBody">${body()}</div>`); }

  document.addEventListener("click", e => {
    if (e.target.closest("[data-layout-open]")) { e.preventDefault(); return open(); }
    const ts = e.target.closest("[data-theme-set]");
    if (ts && window.RojkoTheme) { window.RojkoTheme.set(ts.dataset.themeSet); return refresh(); }
    const fs = e.target.closest("[data-folds-set]");
    if (fs && window.DTD.folds) { window.DTD.folds.setAll(fs.dataset.foldsSet === "true"); return refresh(); }
    const mv = e.target.closest("[data-lay-move]");
    if (mv) {
      const c = get(), list = c[mv.dataset.layMove], i = list.indexOf(mv.dataset.id), j = i + Number(mv.dataset.dir);
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      set(c); refresh();
      const again = document.querySelector(`[data-lay-move="${mv.dataset.layMove}"][data-id="${mv.dataset.id}"][data-dir="${mv.dataset.dir}"]`);
      if (again && !again.disabled) again.focus();
      return;
    }
    if (e.target.closest("[data-lay-reset]")) { store.set(KEY, {}); if (window.DTD.folds) window.DTD.folds.setAll(false); apply(); window.dispatchEvent(new Event("dtd:layout")); refresh(); toast("Seite anpassen", "Alles wieder wie am Anfang.", 3000); }
  });
  document.addEventListener("change", e => {
    const cb = e.target.closest("input[data-lay]");
    if (!cb) return;
    const c = get(), id = cb.dataset.id;
    if (id === "bots") c.bots = cb.checked;
    else if (cb.dataset.lay === "view") c.hide = cb.checked ? c.hide.filter(x => x !== id) : [...new Set([...c.hide, id])];
    else c.homeHide = cb.checked ? c.homeHide.filter(x => x !== id) : [...new Set([...c.homeHide, id])];
    set(c);
  });
  window.DTD.layout = { get, apply, open, botsShown: () => get().bots };
  // nav.js baut die Leiste unten und „Alle Themen“ erst später: danach noch einmal anwenden
  apply();
  document.addEventListener("DOMContentLoaded", apply);
  setTimeout(apply, 0);
})();

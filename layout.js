// ---------- Startseite und Bereiche: Karten ausblenden und umsortieren, nicht gebrauchte Seiten ausblenden ----------
// Nur in diesem Browser (dtd-layout, Teil der Sicherung). Ausgeblendete Seiten verschwinden aus dem Menü, dem Umschalter oben und
// vom Wischen; über Links (z. B. „Neu in RojkoMoney“) bleiben sie erreichbar. Sind alle Seiten eines Bereichs ausgeblendet, fehlt er
// auch in der Leiste unten (nav.js). Die Startseite lässt sich nicht ausblenden.
// Bots und Copy-Trading sind von Anfang an ausgeblendet (bots: true blendet sie ein); im Demokonto laufen sie davon unberührt weiter.
(() => {
  const KEY = "dtd-layout";
  const PAGES = GROUP_ORDER.filter(g => g !== "bots").flatMap(g => GROUPS[g]).filter(v => v !== "home");
  const TOP = [["brief", "Mia und „Heute wichtig“"], ["depot", "Depot und Watchlist"], ["geld", "Haushalt: noch frei"], ["start", "Schnellknöpfe"], ["since", "Seit Ihrem letzten Besuch"], ["market", "Marktlage"], ["dates", "Termine"], ["neu", "Neu in RojkoMoney"]];
  const arr = a => (Array.isArray(a) ? a.filter(x => typeof x === "string") : []);
  // Stand vor dem Umbau (29.12.2026): sieben Bereiche und zwei Kartenlisten → heutige Seiten und Karten
  const OLD_PAGES = { portfolio: ["portfolio"], vermoegen: ["budget", "vermoegen", "rechner"], markt: ["markt"], tools: ["suchen"], ideas: ["ideen", "wissen"] };
  const OLD_CARDS = { today: "dates" };
  function upgrade(c) {
    if (c.v === 2 || !Object.keys(c).length) return c;
    const cards = l => [...new Set(arr(l).map(k => OLD_CARDS[k] || k))].filter(k => TOP.some(([x]) => x === k));
    return { v: 2, bots: c.bots === true, hide: [...new Set(arr(c.hide).flatMap(id => OLD_PAGES[id] || []))], homeHide: cards(c.homeHide), top: [] };   // neue Startseite: neue Grundordnung
  }
  // gespeicherte Reihenfolge; später hinzugekommene Karten hinter ihren Vorgänger in der Grundordnung (sonst ganz nach vorn)
  const order = saved => {
    const ids = TOP.map(([k]) => k), out = arr(saved).filter(k => ids.includes(k));
    ids.forEach((k, i) => { if (out.includes(k)) return; const prev = ids.slice(0, i).reverse().find(x => out.includes(x)); out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, k); });
    return out;
  };
  function get() {
    const c = upgrade(store.get(KEY, {}) || {});
    const bots = c.bots === true, hide = arr(c.hide).filter(id => PAGES.includes(id));
    return { v: 2, bots, hide: bots ? hide : [...hide, ...GROUPS.bots], homeHide: arr(c.homeHide), top: order(c.top) };
  }
  const set = c => { store.set(KEY, { ...c, hide: c.hide.filter(id => PAGES.includes(id)) }); apply(); window.dispatchEvent(new Event("dtd:layout")); };
  window.addEventListener("dtd:access", () => apply());   // Anmeldung geändert: Bots-Knopf ein- oder ausblenden

  function apply() {
    const c = get(), off = new Set(c.hide);
    for (const v of PAGES) { const tab = $(`tab-${v}`); if (tab) tab.hidden = off.has(v); }
    document.querySelectorAll(".viewswitch").forEach(bar => {
      const links = [...bar.querySelectorAll("[data-view]")];
      links.forEach(a => { a.hidden = off.has(a.dataset.view) && !a.hasAttribute("aria-current"); });   // die offene Seite bleibt sichtbar
      bar.hidden = links.filter(a => !a.hidden).length < 2;
    });
    document.querySelectorAll(".tabs .tab-h").forEach(a => { a.hidden = GROUPS[a.dataset.group].every(v => off.has(v)); });
    const bots = $("botsBtn"), denied = window.DTD.botsAllowed && !window.DTD.botsAllowed();   // nur für den Besitzer (login.js)
    if (bots) bots.hidden = !c.bots || !!denied;
  }

  function body() {
    const c = get(), off = new Set(c.hide), hh = new Set(c.homeHide), n = c.top.length;
    const move = (id, label, i) => [[-1, "nach oben", "↑", i === 0], [1, "nach unten", "↓", i === n - 1]].map(([d, w, s, no]) => `<button type="button" class="icon-btn" data-lay-move data-id="${id}" data-dir="${d}" aria-label="${esc(label)} ${w}"${no ? " disabled" : ""}>${s}</button>`).join("");
    const row = (kind, id, label, on, tail = "") => `<li><label><input type="checkbox" data-lay="${kind}" data-id="${id}"${on ? " checked" : ""}> ${esc(label)}</label>${tail}</li>`;
    const name = k => TOP.find(([x]) => x === k)[1], botsOk = !window.DTD.botsAllowed || window.DTD.botsAllowed();
    return `<h3 class="swing-h3">Karten der Startseite</h3>
      <ul class="lay-list">${c.top.map((k, i) => row("top", k, name(k), !hh.has(k), move(k, name(k), i))).join("")}</ul>
      ${GROUP_ORDER.filter(g => g !== "home" && g !== "bots").map(g => `<h3 class="swing-h3">${GROUP_LABEL[g]}</h3><ul class="lay-list">${GROUPS[g].map(v => row("view", v, PAGE[v], !off.has(v))).join("")}</ul>`).join("")}
      ${botsOk ? `<h3 class="swing-h3">Bots</h3><ul class="lay-list">${row("view", "bots", GROUP_LABEL.bots, c.bots)}</ul>` : ""}
      <p class="muted small">Ausgeblendetes geht nicht verloren. Gespeichert nur in diesem Browser.</p>
      <div class="btn-row"><button type="button" class="btn ghost" data-lay-reset>Alles zurücksetzen</button></div>`;
  }
  const refresh = () => { const el = $("layBody"); if (el) el.innerHTML = body(); };
  const open = () => openDrawer("Startseite und Bereiche", `<div id="layBody">${body()}</div>`);

  document.addEventListener("click", e => {
    if (e.target.closest("[data-layout-open]")) { e.preventDefault(); return open(); }
    const mv = e.target.closest("[data-lay-move]");
    if (mv) {
      const c = get(), i = c.top.indexOf(mv.dataset.id), j = i + Number(mv.dataset.dir);
      if (i < 0 || j < 0 || j >= c.top.length) return;
      [c.top[i], c.top[j]] = [c.top[j], c.top[i]];
      set(c); refresh();
      const again = document.querySelector(`[data-lay-move][data-id="${mv.dataset.id}"][data-dir="${mv.dataset.dir}"]`);
      if (again && !again.disabled) again.focus();
      return;
    }
    if (e.target.closest("[data-lay-reset]")) { store.set(KEY, {}); apply(); window.dispatchEvent(new Event("dtd:layout")); refresh(); toast("Startseite und Bereiche", "Alles wieder wie am Anfang.", 3000); }
  });
  document.addEventListener("change", e => {
    const cb = e.target.closest("input[data-lay]");
    if (!cb) return;
    const c = get(), id = cb.dataset.id, flip = l => (cb.checked ? l.filter(x => x !== id) : [...new Set([...l, id])]);
    if (id === "bots") c.bots = cb.checked;
    else if (cb.dataset.lay === "view") c.hide = flip(c.hide);
    else c.homeHide = flip(c.homeHide);
    set(c);
  });
  window.DTD.layout = { get, apply, open, botsShown: () => get().bots };
  apply();
  window.addEventListener("dtd:view", apply);   // eine ausgeblendete, über einen Link geöffnete Seite steht im Umschalter
})();

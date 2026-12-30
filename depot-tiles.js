// ---------- Depot als Kacheln ----------
// Dieselben Positionen wie in der Liste, als Fläche: Je größer die Kachel, desto mehr Geld steckt darin; die Farbe zeigt die Bewegung am
// letzten Handelstag oder das Ergebnis seit dem Kauf. Antippen zeigt darunter die ganze Zeile. Anordnung: „squarified treemap“ (Bruls,
// Huizing, van Wijk) – möglichst quadratische Kacheln, die größte links oben. Gewählte Ansicht bleibt in diesem Browser (dtd-pf-view).
(() => {
  const KEY = "dtd-pf-view", CAP = { day: 3, all: 30 };   // ab hier ist die Farbe voll
  const UI = { sel: "", T: [] };
  const opt = () => { const o = store.get(KEY, {}) || {}; return { tiles: o.tiles === true, by: o.by === "all" ? "all" : "day" }; };
  const pc = v => (Number.isFinite(v) ? `${v < 0 ? "−" : "+"}${fmt(Math.abs(v), Math.abs(v) >= 100 ? 0 : 1)}\u00a0%` : "–"), eur = v => `${fmt(v, 0)}\u00a0€`;

  // items absteigend sortiert [{ v }] → Rechtecke [{ x, y, w, h }] in den Maßen der Fläche
  function squarify(items, W, H) {
    const sum = items.reduce((a, i) => a + i.v, 0), out = [];
    if (!(sum > 0) || !(W > 0) || !(H > 0)) return out;
    const A = items.map(i => i.v / sum * W * H);
    const worst = (row, side) => { const s = row.reduce((a, b) => a + b, 0), t = s / side; return Math.max(...row.map(a => Math.max(t * t / a, a / (t * t)))); };
    let x = 0, y = 0, w = W, h = H, k = 0;
    while (k < A.length) {
      const side = Math.min(w, h), row = [A[k]];
      while (k + row.length < A.length && worst([...row, A[k + row.length]], side) <= worst(row, side)) row.push(A[k + row.length]);
      const t = row.reduce((a, b) => a + b, 0) / side;   // Dicke der Reihe entlang der langen Seite
      let p = 0;
      for (const a of row) { const l = a / t; out.push(w >= h ? { x, y: y + p, w: t, h: l } : { x: x + p, y, w: l, h: t }); p += l; }
      if (w >= h) { x += t; w -= t; } else { y += t; h -= t; }
      k += row.length;
    }
    return out;
  }
  const seg = n => (n > 1 ? `<div class="seg bk-seg" role="group" aria-label="Darstellung"><button type="button" data-pt="list" aria-pressed="${!opt().tiles}">Liste</button><button type="button" data-pt="tiles" aria-pressed="${opt().tiles}">Kacheln</button></div>` : "");
  // Platz für die Kacheln; gezeichnet wird nach dem Einsetzen, wenn die Breite feststeht (paint)
  function view(T, missing) {
    UI.T = [...T].sort((a, b) => b.v - a.v);
    if (!UI.T.some(t => t.id === UI.sel)) UI.sel = "";
    const by = opt().by, cap = CAP[by], ends = [-1, -.5, 0, .5, 1].map(f => `<i class="${f < 0 ? "dn" : f > 0 ? "up" : ""}" style="--o:${Math.abs(f)}"></i>`).join("");
    return UI.T.length ? `<div class="pt-map" id="ptMap"></div><p class="small muted pt-rest" id="ptRest" hidden></p>
      <div class="pt-key"><span class="pt-by" role="group" aria-label="Farbe zeigt"><button type="button" class="link-btn" data-pt="day" aria-pressed="${by === "day"}">Letzter Tag</button><button type="button" class="link-btn" data-pt="all" aria-pressed="${by === "all"}">Seit Kauf</button></span><span class="pt-scale" role="img" aria-label="Farbe von minus ${cap} Prozent, rot, bis plus ${cap} Prozent, grün">−${cap}\u00a0%<span>${ends}</span>+${cap}\u00a0%</span></div>
      <p class="hint">Je größer, desto mehr Geld steckt darin. Antippen zeigt die Position.${missing ? ` ${missing === 1 ? "Eine Position ohne Stückzahl oder Kurs steht" : `${missing} Positionen ohne Stückzahl oder Kurs stehen`} darunter.` : ""}</p>` : `<p class="muted">Für Kacheln braucht es Stückzahlen. Tragen Sie sie in der Liste nach.</p>`;
  }
  function paint() {
    const el = $("ptMap"), list = document.querySelector("#portfolioBody .pf-list"), tiled = new Set(el ? UI.T.map(t => t.id) : []);
    if (list) list.querySelectorAll(":scope > .pf-card").forEach(c => { c.hidden = tiled.has(c.dataset.id) && c.dataset.id !== UI.sel; });   // was keine Kachel hat, bleibt als Zeile stehen
    if (!el) return;
    const W = el.clientWidth || 330, H = el.clientHeight || 310, R = squarify(UI.T, W, H), by = opt().by, sum = UI.T.reduce((a, t) => a + t.v, 0), val = t => (by === "all" ? t.pct : t.day), named = r => r.w >= 44 && r.h >= 20;
    el.innerHTML = tie(UI.T.map((t, i) => {
      const r = R[i], v = val(t), o = Number.isFinite(v) && Math.abs(v) >= .05 ? Math.min(1, .2 + .8 * Math.abs(v) / CAP[by]) : 0, big = r.w >= 92 && r.h >= 62, mid = r.w >= 52 && r.h >= 38, amount = big && r.h >= 84;
      const lines = r.h - (amount ? 61 : 45) >= 35 ? 2 : 1;   // Platz für den Namen: Höhe ohne Rand, Prozent und Betrag, je Zeile 17,4 px
      return `<button type="button" class="pt${big ? " big" : ""}${v < 0 ? " dn" : v > 0 ? " up" : ""}" data-pt="sel:${esc(t.id)}" aria-pressed="${t.id === UI.sel}" style="left:${(r.x / W * 100).toFixed(2)}%;top:${(r.y / H * 100).toFixed(2)}%;width:${(r.w / W * 100).toFixed(2)}%;height:${(r.h / H * 100).toFixed(2)}%;--o:${o.toFixed(2)};--n:${lines}" aria-label="${esc(`${t.n}, ${eur(t.v)}, ${fmt(t.v / sum * 100, 0)} % vom Depot, ${by === "all" ? "seit Kauf" : "letzter Tag"} ${pc(v)}`)}"><span>${named(r) ? `<b>${esc(big ? t.n : t.sym.split(".")[0])}</b>` : ""}${mid ? `<em class="num">${pc(v)}</em>` : ""}${amount ? `<small class="num">${eur(t.v)}</small>` : ""}</span></button>`;
    }).join(""));
    // Kleine Positionen: Für einen Namen reicht die Kachel nicht, darum stehen sie darunter – auch zum Antippen
    const rest = $("ptRest"), small = UI.T.filter((t, i) => !named(R[i]));
    if (rest) { rest.hidden = !small.length; rest.innerHTML = tie(`Zu klein für Text: ${small.map(t => `<button type="button" class="link-btn" data-pt="sel:${esc(t.id)}">${esc(t.n)}</button> ${pc(val(t))}`).join(", ")}`); }
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-pt]");
    if (!b) return;
    const [a, id] = b.dataset.pt.split(":"), o = opt();
    if (a === "sel") {
      UI.sel = UI.sel === id ? "" : id;
      paint();
      const n = document.querySelector(`#ptMap [data-pt="sel:${CSS.escape(id)}"]`), c = UI.sel && document.querySelector(`#portfolioBody .pf-card[data-id="${CSS.escape(UI.sel)}"]`);
      if (n) n.focus({ preventScroll: true });
      if (c) { c.open = true; c.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
      return;
    }
    store.set(KEY, { tiles: a === "list" ? false : true, by: a === "day" || a === "all" ? a : o.by });
    window.dispatchEvent(new Event("dtd:pf-view"));
    const n = document.querySelector(`#portfolioBody [data-pt="${a}"]`);
    if (n) n.focus({ preventScroll: true });
  });
  let t = 0, last = innerWidth;
  window.addEventListener("resize", () => { if (Math.abs(innerWidth - last) < 8) return; last = innerWidth; clearTimeout(t); t = setTimeout(paint, 160); });
  window.addEventListener("dtd:view", e => { if (e.detail === "portfolio") requestAnimationFrame(paint); });
  window.DTD.depotTiles = { seg, view, paint, squarify, on: () => opt().tiles };
})();

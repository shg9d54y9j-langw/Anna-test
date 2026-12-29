// ---------- Bewegung: ruhige Übergänge statt harter Sprünge ----------
// Karten wachsen beim Öffnen, Umschalter gleiten, große Zahlen zählen hoch, Diagramme zeichnen sich, Fenster lassen sich am Handy
// nach unten wegziehen, die Kopfzeile weicht beim Lesen. Alles ist nur Beiwerk: Die Inhalte stehen sofort richtig im Dokument, auch
// während eine Zahl läuft. „Bewegung reduzieren“ in den Einstellungen des Geräts schaltet alles ab.
(() => {
  const EASE = "cubic-bezier(.22, .8, .24, 1)";
  const still = window.matchMedia("(prefers-reduced-motion: reduce)"), small = window.matchMedia("(max-width: 760px)");
  const calm = () => still.matches || !Element.prototype.animate;
  const phone = () => small.matches;
  const views = document.getElementById("views");
  const shown = () => views && views.querySelector(":scope > .view:not([hidden])");

  // Fläche wächst oder schrumpft von der alten zur neuen Höhe (nur beim Antippen, nie beim Neuzeichnen)
  function height(el, from) {
    if (calm() || !el || !from) return;
    const to = el.offsetHeight, d = Math.abs(to - from);
    if (d < 8 || !to) return;
    for (const a of el.getAnimations()) if (a.id === "fold") a.cancel();
    el.style.overflow = "clip";
    const a = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: Math.min(460, 200 + d * 0.16), easing: EASE });
    a.id = "fold";
    const end = () => { el.style.overflow = ""; };
    a.finished.then(end, end);
  }

  // Umschalter: Das helle Feld gleitet von der alten zur neuen Auswahl, auch wenn die Leiste inzwischen neu gezeichnet wurde
  const ON = '[aria-selected="true"], [aria-pressed="true"]';
  const place = b => (b && b.offsetWidth ? { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth } : null);
  function slide(b, from) {
    const to = place(b);
    if (!to || !from || calm()) return;
    const dx = from.x - to.x, dy = from.y - to.y;
    if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    b.style.setProperty("--sx", `${dx}px`);
    b.style.setProperty("--sy", `${dy}px`);
    b.style.setProperty("--sw", (from.w / to.w).toFixed(3));
    b.classList.remove("slid"); void b.offsetWidth; b.classList.add("slid");
    setTimeout(() => b.classList.remove("slid"), 420);
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest(".seg button"), seg = b && b.parentElement;
    const from = seg && place(seg.querySelector(ON));
    if (!from) return;
    const box = seg.closest("[id]"), i = box ? [...box.querySelectorAll(".seg")].indexOf(seg) : -1, id = box && box.id;
    requestAnimationFrame(() => {
      const now = seg.isConnected ? seg : i >= 0 && document.getElementById(id) ? document.getElementById(id).querySelectorAll(".seg")[i] : null;
      if (now) slide(now.querySelector(ON), from);
    });
  }, true);
  let was = (shown() || {}).id || "";
  window.addEventListener("dtd:view", e => {
    const id = e.detail, bar = document.querySelector(`#${id} > .viewswitch`), old = bar && was && was !== id && bar.querySelector(`[data-view="${was}"]`);
    was = id;
    if (old) requestAnimationFrame(() => slide(bar.querySelector(ON), place(old)));
  });

  // Große Zahlen zählen beim ersten Blick hoch und rollen bei einer Änderung weiter. Der echte Text bleibt stehen (kurz unsichtbar),
  // gezeigt wird eine laufende Kopie darüber – Vorlesen und Suchen sehen nie einen Zwischenstand.
  const NUM = /^([^\d]*)(\d[\d.]*)(?:,(\d+))?([\s\S]*)$/, last = new Map();
  function count(el, key) {
    const m = el.childElementCount ? null : NUM.exec(el.textContent);
    if (!m) return;
    const dec = (m[3] || "").length, val = Number(m[2].replace(/\./g, "") + (dec ? `.${m[3]}` : "")), from = last.has(key) ? last.get(key) : 0;
    last.set(key, val);
    if (calm() || !Number.isFinite(val) || from === val) return;
    const ms = from ? 520 : 850, f = x => m[1] + x.toLocaleString("de-DE", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[4];
    el.style.setProperty("--ink-now", getComputedStyle(el).color);
    el.dataset.now = f(from);
    el.classList.add("counting");
    const t0 = performance.now(), step = t => {
      if (!el.isConnected) return;
      const p = Math.min(1, Math.max(0, (t - t0) / ms));
      el.dataset.now = f(from + (val - from) * (1 - Math.pow(1 - p, 4)));
      if (p < 1) return void requestAnimationFrame(step);
      el.classList.remove("counting");
      el.style.removeProperty("--ink-now");
      delete el.dataset.now;
    };
    requestAnimationFrame(step);
  }

  // Diagramme zeichnen sich von links nach rechts, sobald sie zum ersten Mal ins Bild kommen
  const drawn = new Map();
  const io = "IntersectionObserver" in window ? new IntersectionObserver(l => {
    for (const x of l) {
      const el = x.target;
      if (!x.isIntersecting || el.dataset.drawn || !el.querySelector("svg")) continue;
      el.dataset.drawn = "1";
      io.unobserve(el);
      const k = el.id || el.className, t = drawn.get(k) || 0;
      drawn.set(k, Date.now());
      if (calm() || Date.now() - t < 3e5) continue;   // nach dem Neuzeichnen einer Karte nicht noch einmal
      el.classList.add("drawing");
      setTimeout(() => el.classList.remove("drawing"), 1300);
    }
  }, { threshold: 0.2 }) : null;

  let queued = false;
  function scan() {
    queued = false;
    const view = shown();
    if (!view) return;
    view.querySelectorAll(".pf-total > b.num").forEach((el, i) => {
      if (el.dataset.counted || !el.offsetParent) return;
      el.dataset.counted = "1";
      const lab = el.previousElementSibling;
      if (el.getBoundingClientRect().top < innerHeight) count(el, `${view.id}|${i}|${lab ? lab.textContent : ""}`);
    });
    if (io) for (const el of view.querySelectorAll(".chart-host, .spark")) if (!el.dataset.drawn && el.offsetParent && el.querySelector("svg")) { io.unobserve(el); io.observe(el); }
  }
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(scan); } };
  if (views) {
    new MutationObserver(later).observe(views, { childList: true, subtree: true });
    window.addEventListener("dtd:view", later);
    window.addEventListener("resize", later);
  }

  // Kleines Goldfunkeln: Sparziel erreicht, Alarm gesetzt
  function sparks(el, n = 18) {
    const r = el && el.getBoundingClientRect();
    if (calm() || !r || !r.width) return;
    const box = document.createElement("div");
    box.className = "sparks";
    box.setAttribute("aria-hidden", "true");
    box.style.left = `${r.left + r.width / 2}px`;
    box.style.top = `${r.top + r.height / 2}px`;
    document.body.append(box);
    let end = 0;
    for (let i = 0; i < n; i++) {
      const s = document.createElement("i"), a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = 44 + Math.random() * 78, ms = 700 + Math.random() * 500;
      const x = Math.cos(a) * d, y = Math.sin(a) * d - 26, z = 0.5 + Math.random() * 0.9;
      box.append(s);
      s.animate([{ transform: "translate(0, 0) scale(0) rotate(0deg)", opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(${z}) rotate(90deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${x * 1.15}px, ${y + 34}px) scale(0) rotate(200deg)`, opacity: 0 }], { duration: ms, easing: "cubic-bezier(.16, .8, .3, 1)", fill: "both" });
      end = Math.max(end, ms);
    }
    setTimeout(() => box.remove(), end + 60);
  }

  // Fenster am Handy: an der Kopfzeile nach unten ziehen schließt es
  function sheet(el, handle, close, through = "") {   // through: Knopf, auf dem das Ziehen trotzdem beginnen darf
    if (!el || !handle) return;
    let s = null;
    handle.addEventListener("pointerdown", e => {
      const hit = e.target.closest("button, a, input, select, textarea, summary");
      if (!phone() || e.button || (hit && !(through && hit.matches(through)))) return;
      s = { id: e.pointerId, y: e.clientY, at: e.timeStamp, d: 0 };
    });
    handle.addEventListener("pointermove", e => {
      if (!s || e.pointerId !== s.id) return;
      s.d = Math.max(0, e.clientY - s.y);
      if (s.d < 6) return;
      if (!s.on) { s.on = true; try { handle.setPointerCapture(s.id); } catch { /* egal */ } for (const a of el.getAnimations()) a.finish(); el.style.transition = "none"; }   // ein laufendes Einblenden zuerst beenden
      el.style.transform = `translateY(${s.d}px)`;
    });
    const end = e => {
      if (!s || e.pointerId !== s.id) return;
      const { d, on, at } = s, fast = d / Math.max(1, e.timeStamp - at) > 0.6;
      s = null;
      if (!on) return;
      void el.offsetWidth;
      el.style.transition = "";
      el.style.transform = "";
      if (e.type === "pointerup" && (d > 120 || (fast && d > 36))) close();
    };
    for (const t of ["pointerup", "pointercancel"]) handle.addEventListener(t, end);
  }

  // Handy: Die Kopfzeile geht beim Lesen weg und kommt beim Hochwischen zurück – die Suche ist so immer nah
  const head = document.querySelector(".appbar");
  let y0 = 0, run = 0;
  if (head) {
    window.addEventListener("scroll", () => {
      const y = Math.max(0, window.scrollY), d = y - y0;
      y0 = y;
      if (!phone()) return head.classList.remove("away");
      run = Math.sign(d) === Math.sign(run) ? run + d : d;
      if (y < 80 || run < -14) head.classList.remove("away");
      else if (run > 26) head.classList.add("away");
    }, { passive: true });
    head.addEventListener("focusin", () => head.classList.remove("away"));
    window.addEventListener("dtd:view", () => head.classList.remove("away"));
  }

  window.DTD.motion = { calm, phone, height, slide, count, sparks, sheet };
  if ($("drawer")) sheet($("drawer"), $("drawer").querySelector(".drawer-head"), closeDrawer);   // app.js: Fenster am Handy nach unten ziehen schließt
  later();
})();

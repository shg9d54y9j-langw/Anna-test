// ---------- Zeitmaschine: derselbe Sparplan, nur zu einer anderen Zeit begonnen ----------
// Rechnet Startbetrag, Rate und Dauer aus dem Sparplan mit den echten Monaten des US-Aktienmarkts seit 1871 durch
// (data/history.json: realer Gesamtertrag nach Shiller). Alles in heutiger Kaufkraft, vor Kosten und Steuer. Nur im Browser.
(() => {
  let H = null, at = null, trip = 0;
  const eur = v => `${v < 0 ? "−" : ""}${fmt(Math.abs(v), 0)}\u00a0€`;
  const short = v => (v >= 1e6 ? `${fmt(v / 1e6, v >= 1e7 ? 0 : 1)} Mio. €` : v >= 1e4 ? `${fmt(v / 1000, 0)} Tsd. €` : eur(v));
  const A = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const years = n => `${n} ${n === 1 ? "Jahr" : "Jahre"}`, inYears = n => `${n} ${n === 1 ? "Jahr" : "Jahren"}`;
  const plan = () => { const p = window.DTD.sparplanGet ? window.DTD.sparplanGet() : {}, n = (v, d) => (Number.isFinite(v) ? v : d); return { start: n(p.start, 1000), rate: n(p.rate, 200), years: Math.max(1, Math.min(60, n(p.years, 20))) }; };
  // Startmonat als Datum: Monat i nach Beginn der Reihe
  const when = (i, o = { month: "long", year: "numeric" }) => { const [y, m] = H.start.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + i, 15)).toLocaleDateString("de-DE", { ...o, timeZone: "UTC" }); };
  const yearAt = i => { const [y, m] = H.start.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + i, 15)).getUTCFullYear(); };
  /** Endwert für jeden möglichen Startmonat. Die Rate kommt am Monatsanfang dazu, real immer gleich viel. */
  function runs(x, p) {
    const n = p.years * 12, out = [], sum = new Float64Array(x.length + 1);
    for (let i = 0; i < x.length; i++) sum[i + 1] = sum[i] + 1 / x[i];
    for (let s = 0; s + n < x.length; s++) out.push(x[s + n] * (p.start / x[s] + p.rate * (sum[s + n] - sum[s])));
    return out;
  }
  /** Weg eines Starts Monat für Monat: Wert, Einzahlung und der tiefste Kursrückgang dazwischen (in %). */
  function path(x, p, s) {
    const n = p.years * 12, v = [p.start], paid = [p.start]; let peak = x[s], dd = 0;
    for (let k = 0; k < n; k++) { v.push((v[k] + p.rate) * x[s + k + 1] / x[s + k]); paid.push(paid[k] + p.rate); peak = Math.max(peak, x[s + k + 1]); dd = Math.max(dd, 1 - x[s + k + 1] / peak); }
    return { v, paid, dd: dd * 100 };
  }
  /** Schlechtester, mittlerer und bester Start und der Anteil unter der Einzahlung (in %). */
  function summary(F, paid) {
    const o = F.map((v, i) => i).sort((a, b) => F[a] - F[b]);
    return { worst: o[0], median: o[Math.floor((o.length - 1) / 2)], best: o[o.length - 1], late: F.length - 1, below: F.filter(v => v < paid).length / F.length * 100, n: F.length };
  }
  const EVENTS = [[1873, "der Gründerkrach", 2], [1893, "die Bankenpanik von 1893", 2], [1907, "die Bankenpanik von 1907", 3], [1914, "der Erste Weltkrieg", 5], [1929, "der Börsenkrach von 1929", 6], [1939, "der Zweite Weltkrieg", 5], [1973, "die Ölkrise", 4], [1987, "der Schwarze Montag 1987", 2], [2000, "der Dotcom-Crash", 4], [2008, "die Finanzkrise", 5], [2020, "der Corona-Crash", 3]];
  function events(s, p) {
    const a = yearAt(s), b = yearAt(s + p.years * 12), l = EVENTS.filter(([y]) => y >= a && y < b).sort((x, y) => y[2] - x[2]).slice(0, 3).sort((x, y) => x[0] - y[0]).map(e => e[1]);
    return l.length ? ` In diese Zeit ${l.length > 1 ? "fallen" : "fällt"} ${l.length > 1 ? `${l.slice(0, -1).join(", ")} und ${l[l.length - 1]}` : l[0]}.` : "";
  }

  // ---------- Karte ----------
  function card() {
    return `<article class="card" id="zeitmaschine" data-section="Zeitmaschine" data-fold="zeitmaschine">
      <div class="card-head"><h2 class="card-title">Zeitmaschine</h2><span class="muted small">seit 1871</span></div>
      <div id="zmOut">${H ? "" : skel("Lade 150 Jahre Börsengeschichte …", 5)}</div>
    </article>`;
  }
  function frame() {
    return `<div id="zmText" role="status"></div>
      <div class="legend-row" aria-hidden="true"><span class="legend-item"><span class="lkey" style="background:${PAL.series1}"></span>Wert des Depots</span><span class="legend-item"><span class="lkey" style="background:${PAL.gray}"></span>Eingezahlt</span></div>
      <div class="chart-host" id="zmPath"></div>
      <h3 class="swing-h3">Wann hätten Sie begonnen?</h3>
      <p class="small" id="zmAll"></p>
      <div class="zm-pick"><div class="chart-host" id="zmSky"></div>
        <div class="rng"><input type="range" id="zmAt" min="0" max="0" step="1" value="0" aria-label="Startmonat"></div></div>
      <div class="seg even" role="group" aria-label="Start wählen"><button type="button" data-zm="worst" aria-label="Schlechtester Start">Pech</button><button type="button" data-zm="median" aria-label="Mittlerer Start">Mitte</button><button type="button" data-zm="best" aria-label="Bester Start">Glück</button><button type="button" data-zm="late" aria-label="Jüngster Start">Zuletzt</button></div>
      <details class="scr-more" data-keep="zmHow"><summary>Woher die Daten kommen</summary><div><ul class="checklist">
        <li><b>Daten:</b> Monatsdurchschnitte des S&amp;P 500 und seiner Vorgänger, Dividenden wieder angelegt, US-Inflation abgezogen (${A("https://github.com/datasets/s-and-p-500", "Robert Shiller, Yale")}), bis ${when(H.x.length - 1)}. Vor Kosten und Steuer.</li>
        <li><b>Die USA waren ein Glücksfall.</b> Eine Untersuchung vieler Industrieländer kommt für 30 Jahre auf 12\u00a0% Risiko, nach Inflation Geld zu verlieren. Nur mit US-Daten wären es rund 1\u00a0% (${A("https://ideas.repec.org/a/eee/jfinec/v143y2022i1p409-433.html", "Anarkulova, Cederburg &amp; O’Doherty 2022")}).</li>
        <li><b>Was bleibt:</b> Je länger die Zeit, desto enger rücken gute und schlechte Starts zusammen. Eine Zusage für die Zukunft ist das nicht.</li>
      </ul></div></details>
      <div class="btn-row zm-go"><button type="button" class="btn ghost" data-zm-go="wAusblick">Rate und Dauer ändern</button></div>`;
  }
  let cur = null;                                            // { p, F, S, paid } für den aktuellen Sparplan
  function calc() {
    const p = plan(), F = runs(H.x, p);
    cur = { p, F, S: summary(F, p.start + p.rate * p.years * 12), paid: p.start + p.rate * p.years * 12 };
    at = at === null ? cur.S.late : Math.max(0, Math.min(F.length - 1, at));
  }
  function text() {
    const { p, F, S, paid } = cur, r = path(H.x, p, at), end = F[at];
    return `<div class="pf-total"><span>Start im ${when(at)}, nach ${inYears(p.years)}</span><b class="num">${eur(end)}</b>
      <p>${paid > 0 ? `Eingezahlt ${eur(paid)}, geworden ist daraus das ${fmt(end / paid, 1)}fache in heutiger Kaufkraft. ` : ""}Zwischendurch fielen die Kurse um bis zu <b class="down">${fmt(r.dd, 0)}\u00a0%</b>.${events(at, p)}</p></div>`;
  }
  const all = () => { const { p, F, S, paid } = cur; return `${fmt(S.n, 0)} mögliche Startmonate, ${p.start > 0 ? `${eur(p.start)} zu Beginn und ` : ""}${eur(p.rate)} im Monat, ${years(p.years)} lang: ${S.below < 0.05 ? "Keiner endete" : `${fmt(S.below, S.below < 10 ? 1 : 0)}\u00a0% endeten`} unter der Einzahlung. In der Mitte wurde daraus das ${fmt(F[S.median] / paid, 1)}fache.`; };
  const nice = max => { const raw = (max || 1) / 3, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => s >= raw), out = []; for (let v = 0; v < max + step * 0.999; v += step) out.push(+v.toFixed(6)); return out; };
  function drawPath() {
    const host = $("zmPath");
    if (!host || !host.clientWidth) return;
    const { p, F } = cur, r = path(H.x, p, at), n = r.v.length - 1, W = Math.max(240, host.clientWidth), wide = W >= 560, Ht = wide ? 230 : 190, m = { l: 66, r: wide ? 130 : 14, t: 10, b: 24 }, pw = W - m.l - m.r, ph = Ht - m.t - m.b;
    // gleiche Skala für alle Starts bis zum mittleren – so sieht man den Unterschied; bessere Verläufe strecken sie
    const top0 = Math.max(F[cur.S.median] * 1.1, ...r.v), ticks = nice(top0), top = ticks[ticks.length - 1], X = i => m.l + i / n * pw, Y = v => m.t + (top - v) / top * ph;
    const step = Math.max(1, Math.floor(n / 240)), idx = []; for (let i = 0; i < n; i += step) idx.push(i); idx.push(n);
    const line = a => idx.map((i, k) => `${k ? "L" : "M"}${X(i).toFixed(1)},${Y(a[i]).toFixed(1)}`).join(""), y0 = yearAt(at), ys = p.years, gap = ys <= 10 ? 2 : ys <= 30 ? 5 : 10, xt = []; for (let y = gap; y < ys; y += gap) if (X(n) - X(y * 12) > 34) xt.push(y);
    host.innerHTML = `<svg width="${W}" height="${Ht}" viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Verlauf ab ${when(at)}: aus ${eur(cur.paid)} wurden ${eur(r.v[n])}">
      ${ticks.map(t => `<line class="${t ? "grid" : "base"}" x1="${m.l}" x2="${m.l + pw}" y1="${Y(t)}" y2="${Y(t)}"/><text class="tick" x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end">${t >= 1e6 ? `${fmt(t / 1e6, 1)} Mio.` : fmt(t, 0)}</text>`).join("")}
      <path d="${line(r.v)}L${X(n)},${Y(0)}L${X(0)},${Y(0)}Z" fill="${PAL.series1}" opacity=".12"/>
      <path d="${line(r.paid)}" fill="none" stroke="${PAL.gray}" stroke-width="1.5"/>
      <path d="${line(r.v)}" fill="none" stroke="${PAL.series1}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="${X(n)}" cy="${Y(r.v[n])}" r="4" fill="${PAL.series1}" stroke="${PAL.surface}" stroke-width="2"/>
      ${wide ? `<text class="dlabel" x="${m.l + pw + 8}" y="${Y(r.v[n]) + 4}">${short(r.v[n])}</text>${Math.abs(Y(r.v[n]) - Y(r.paid[n])) > 14 ? `<text class="dlabel" x="${m.l + pw + 8}" y="${Y(r.paid[n]) + 4}">${short(r.paid[n])} eingezahlt</text>` : ""}` : ""}
      <text class="tick" x="${m.l}" y="${Ht - 5}">${y0}</text>${xt.map(y => `<text class="tick" x="${X(y * 12)}" y="${Ht - 5}" text-anchor="middle">${y0 + y}</text>`).join("")}<text class="tick" x="${m.l + pw}" y="${Ht - 5}" text-anchor="end">${y0 + ys}</text></svg>`;
  }
  // Übersicht aller Starts: Höhe = Endwert. Links und rechts so viel Rand wie der halbe Reglerknopf, damit beide übereinander liegen.
  const EDGE = 14;
  function drawSky() {
    const host = $("zmSky");
    if (!host || !host.clientWidth) return;
    const { F, paid } = cur, W = Math.max(240, host.clientWidth), Ht = 96, pw = W - EDGE * 2, n = F.length - 1, top = Math.max(...F), X = i => EDGE + (n ? i / n : 0) * pw, Y = v => 8 + (top - v) / top * (Ht - 26), step = Math.max(1, Math.round(n / pw / 1.5));
    const idx = []; for (let i = 0; i < n; i += step) idx.push(i); idx.push(n);
    const line = idx.map((i, k) => `${k ? "L" : "M"}${X(i).toFixed(1)},${Y(F[i]).toFixed(1)}`).join(""), a = yearAt(0), b = yearAt(n), xt = []; for (let y = Math.ceil((a + 10) / 25) * 25; y < b - 8; y += W < 500 ? 50 : 25) xt.push(y);
    const at0 = y => (y - a) * 12 - (Number(H.start.split("-")[1]) - 1);
    host.innerHTML = `<svg width="${W}" height="${Ht}" viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Endwert je Startmonat von ${a} bis ${b}, eingezahlt ${eur(paid)}">
      <path d="${line}L${X(n)},${Y(0)}L${X(0)},${Y(0)}Z" fill="${PAL.series1}" opacity=".28"/>
      <line class="threshold" x1="${EDGE}" x2="${EDGE + pw}" y1="${Y(paid)}" y2="${Y(paid)}"/><text class="tick zm-ref" id="zmRef" y="${Y(paid) - 5}">eingezahlt ${short(paid)}</text>
      <text class="tick" x="${EDGE}" y="${Ht - 3}">${a}</text>${xt.map(y => `<text class="tick" x="${X(at0(y))}" y="${Ht - 3}" text-anchor="middle">${y}</text>`).join("")}<text class="tick" x="${EDGE + pw}" y="${Ht - 3}" text-anchor="end">${b}</text>
      <line class="cross" id="zmLine" x1="0" x2="0" y1="4" y2="${Ht - 18}"/><circle id="zmDot" r="4.5" fill="${PAL.series1}" stroke="${PAL.surface}" stroke-width="2"/></svg>`;
    host.dataset.top = String(top);
    mark();
  }
  function mark() {
    const host = $("zmSky"), l = $("zmLine"), d = $("zmDot"), r = $("zmAt");
    if (host && l && d) {
      const { F } = cur, W = Math.max(240, host.clientWidth), top = Number(host.dataset.top), x = EDGE + (F.length > 1 ? at / (F.length - 1) : 0) * (W - EDGE * 2), y = 8 + (top - F[at]) / top * 70;
      l.setAttribute("x1", x); l.setAttribute("x2", x); d.setAttribute("cx", x); d.setAttribute("cy", y);
      const ref = $("zmRef"), left = x > W / 2;                // Beschriftung auf der freien Seite
      if (ref) { ref.setAttribute("x", left ? EDGE + 3 : W - EDGE - 3); ref.setAttribute("text-anchor", left ? "start" : "end"); }
    }
    if (r) { r.max = String(cur.F.length - 1); if (document.activeElement !== r || Number(r.value) !== at) r.value = String(at); r.setAttribute("aria-valuetext", when(at)); rangeFill(r); }
    document.querySelectorAll("#zeitmaschine [data-zm]").forEach(b => b.setAttribute("aria-pressed", String(cur.S[b.dataset.zm] === at)));
  }
  function show() { if ($("zmText")) $("zmText").innerHTML = text(); drawPath(); mark(); }
  const still = () => { for (const id of ["zmPath", "zmSky"]) if ($(id)) $(id).classList.remove("drawing"); };   // beim Verschieben nicht jedes Bild neu einzeichnen
  /** Zu einem Startmonat reisen: die Jahre laufen vorbei (sofort, wenn Bewegung reduziert ist). */
  function travel(to) {
    cancelAnimationFrame(trip); still();
    const from = at, t0 = performance.now(), M = window.DTD.motion;
    if (!M || M.calm() || Math.abs(to - from) < 3) { at = to; return show(); }
    const step = t => { const k = Math.min(1, (t - t0) / 900), e = 1 - (1 - k) ** 3; at = k < 1 ? Math.round(from + (to - from) * e) : to; show(); if (k < 1) trip = requestAnimationFrame(step); };
    trip = requestAnimationFrame(step);
  }
  function draw() {
    const o = $("zmOut");
    if (!o || !H) return;
    calc();
    if (!(cur.paid > 0)) { o.innerHTML = `<p class="muted">Mit einem Startbetrag oder einer monatlichen Rate geht die Reise los: <button type="button" class="link-btn" data-zm-go="wAusblick">Beträge eintragen</button>.</p>`; return; }
    if (!$("zmPath")) o.innerHTML = frame();
    $("zmAll").innerHTML = all();
    drawSky(); show();
  }
  function start() {
    if (H) return draw();
    whenNear($("zmOut"), () => window.DTD.shared.load("history").then(d => { H = d; if (d) draw(); else if ($("zmOut")) $("zmOut").innerHTML = `<p class="muted">Die Geschichtsdaten sind gerade nicht erreichbar.</p>`; }));
  }
  let queued = false;
  const later = () => { if (queued || !H || !$("zmOut")) return; queued = true; requestAnimationFrame(() => { queued = false; if ($("zmOut") && $("zmOut").clientWidth) draw(); }); };
  document.addEventListener("input", e => { if (e.target.id !== "zmAt" || !cur) return; cancelAnimationFrame(trip); still(); at = Number(e.target.value); requestAnimationFrame(show); });
  document.addEventListener("click", e => {
    const b = e.target.closest("#zeitmaschine [data-zm]"), g = e.target.closest("#zeitmaschine [data-zm-go]");
    if (b && cur) travel(cur.S[b.dataset.zm]);
    if (g && typeof jumpTo === "function") jumpTo($(g.dataset.zmGo));
  });
  window.addEventListener("resize", later);
  window.addEventListener("dtd:sparplan", later);
  window.DTD.zeit = { card, start, runs, path, summary };
})();

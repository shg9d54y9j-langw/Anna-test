// ---------- Rechenmodell: Depot-Schwankung, Kursspanne, Regel-Test ----------
// Rechnet im Browser mit model.json (scripts/model-data.mjs, jeden Samstag aus eToro-Kerzen und EZB-Kursen). Je Wert stehen dort
// die erwartete Schwankung und die Ladungen auf ein paar gemeinsame Einflüsse. Daraus folgt für jedes beliebige Depot:
//  - wie stark es in Euro schwankt, welche Position wie viel dazu beiträgt und was eine Beimischung ändert,
//  - in welcher Spanne ein Kurs in 1 bis 12 Monaten meist liegt und wie oft er dabei Stop oder Verkaufslinie berührt.
// Positionen und Beträge bleiben im Browser – diese Datei sendet nichts.
(() => {
  const S = () => window.DTD.shared;
  const data = () => (S() ? S().get("model") : null);
  const load = () => (S() ? S().load("model") : Promise.resolve(null));
  const item = sym => { const d = data(); return d && Object.hasOwn(d.items, sym) ? d.items[sym] : null; };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const eur0 = v => `${v < 0 ? "−" : ""}${fmt(Math.abs(v), 0)}\u00a0€`;
  const DOI = (doi, text) => `<a href="https://doi.org/${doi}" target="_blank" rel="noopener noreferrer">${text}</a>`;

  // ---------- Rechnen ----------
  /** Verteilungsfunktion der Normalverteilung (Abramowitz & Stegun 26.2.17, Fehler unter 1e-7). */
  const cdf = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), p = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? 1 - p : p; };
  /** Gleichlauf zweier Werte in Euro: 1 = im Gleichschritt, 0 = unabhängig. */
  function corr(a, b) {
    const x = item(a), y = item(b);
    if (!x || !y) return null;
    if (a === b) return 1;
    let s = 0; x.l.forEach((v, k) => { s += v * y.l[k]; });
    return clamp(s / 1e4, -1, 1);
  }
  /**
   * Depot aus [{ sym, eur }]. vol = Schwankung pro Jahr in Prozent (in Euro), rows = je Wert Anteil am Geld und an der Schwankung,
   * bets = so viele gleich große, voneinander unabhängige Werte wären gleich ruhig, left = Prozent des Geldes ohne Modell-Daten.
   */
  function basket(list) {
    const m = new Map(); let all = 0;
    for (const p of list || []) { if (!(p.eur > 0)) continue; all += p.eur; if (item(p.sym)) m.set(p.sym, (m.get(p.sym) || 0) + p.eur); }
    const sum = [...m.values()].reduce((a, b) => a + b, 0);
    if (!(sum > 0)) return null;
    const K = item([...m.keys()][0]).l.length, F = new Array(K).fill(0);
    const rows = [...m].map(([sym, eur]) => {
      const x = item(sym), l = x.l.map(v => v / 100), w = eur / sum, s = w * x.e / 100, own = 1 - Math.min(1, l.reduce((a, v) => a + v * v, 0));
      l.forEach((v, k) => { F[k] += s * v; });
      return { sym, eur, w, s, l, own, vol: x.e };
    });
    const v = F.reduce((a, x) => a + x * x, 0) + rows.reduce((a, r) => a + r.s * r.s * r.own, 0), sd = Math.sqrt(v), single = rows.reduce((a, r) => a + r.s, 0);
    return { vol: sd * 100, bets: (single / sd) ** 2, value: sum, left: (1 - sum / all) * 100,
      rows: rows.map(r => ({ sym: r.sym, eur: r.eur, money: r.w * 100, risk: r.s * (r.l.reduce((a, x, k) => a + x * F[k], 0) + r.s * r.own) / v * 100, vol: r.vol })).sort((a, b) => b.risk - a.risk) };
  }
  /** Wie stark geht das Depot mit einem Wert mit? 1,3 heißt: Bewegt sich der Wert um 10 %, bewegt es sich im Schnitt um 13 %. */
  function beta(b, sym) { const y = item(sym); return b && y ? b.rows.reduce((a, r) => a + r.money / 100 * r.vol * corr(r.sym, sym), 0) / y.e : null; }
  /** Gleichlauf eines Werts mit einem ganzen Depot. */
  function corrTo(b, sym) { const y = item(sym); return b && y ? clamp(beta(b, sym) * y.e / b.vol, -1, 1) : null; }
  const WORLD = ["IUSQ.DE", "SWDA.L", "ACWI", "VT.US"];
  /** Vergleich: der erste Welt-ETF, zu dem es Daten gibt. */
  const world = () => WORLD.find(item) || null;
  /** Anteil share (0–1) des Geldes in einen Wert umschichten – alle anderen schrumpfen gleichmäßig. */
  function blend(list, sym, share) { const all = list.reduce((a, p) => a + (p.eur > 0 ? p.eur : 0), 0); return [...list.map(p => ({ sym: p.sym, eur: p.eur * (1 - share) })), { sym, eur: all * share }]; }

  /** Form der Verteilung und Schwankung für einen Zeitraum in Wochen; zwischen den geeichten Zeiträumen wird interpoliert. */
  function hor(weeks) {
    const h = data().horizons; let i = 1; while (i < h.length - 1 && weeks > h[i].w) i++;
    const f = h.length < 2 ? 0 : clamp(Math.log(Math.max(weeks, 1e-6) / h[i - 1].w) / Math.log(h[i].w / h[i - 1].w), 0, 1), b = h[Math.min(i, h.length - 1)];
    return { q: h[i - 1].q.map((a, k) => a + (b.q[k] - a) * f), vol: v => v[i - 1] + ((v[i] === undefined ? v[i - 1] : v[i]) - v[i - 1]) * f };
  }
  const drift = weeks => Math.log(1 + data().drift / 100) * weeks / 52;
  /** Rendite (Faktor) bei Schwankung vol (% pro Jahr) nach so vielen Wochen für einen Wert q der Verteilung. */
  const factor = (vol, weeks, q) => { const v = (vol / 100) ** 2 * weeks / 52; return Math.exp(drift(weeks) - v / 2 + q * Math.sqrt(v)); };
  /** Verlust in Prozent, der nur in 1 von 20 Zeiträumen übertroffen wird (Standard: ein Monat). */
  const low = (vol, weeks = 4) => (factor(vol, weeks, hor(weeks).q[0]) - 1) * 100;
  /** Spanne eines Kurses: 7 Faktoren (5, 10, 25, 50, 75, 90, 95 %). */
  function range(sym, weeks) { const m = item(sym); if (!m) return null; const h = hor(weeks), vol = h.vol(m.v); return { vol, f: h.q.map(q => (weeks > 0 ? factor(vol, weeks, q) : 1)) }; }
  /** Wie oft berührt der Kurs eine Marke (Faktor zum Kurs von heute) in so vielen Wochen allein durch normales Schwanken? 0–1 */
  function touch(sym, ratio, weeks) {
    const m = item(sym);
    if (!m || !(ratio > 0) || !(weeks > 0)) return null;
    const v = (hor(weeks).vol(m.v) / 100) ** 2 * weeks / 52, s = Math.sqrt(v), mu = drift(weeks) - v / 2, b = Math.log(ratio);
    if (b === 0) return 1;
    return clamp(b < 0 ? cdf((b - mu) / s) + Math.exp(2 * mu * b / v) * cdf((b + mu) / s) : cdf((mu - b) / s) + Math.exp(2 * mu * b / v) * cdf((-b - mu) / s), 0, 1);
  }

  // ---------- Depot ----------
  /** Eigenes Depot als [{ sym, eur }]; ohne Stückzahlen zählt jede Aktie gleich viel (known = false). */
  function depot() {
    const snap = window.DTD.pfSnapshot ? window.DTD.pfSnapshot() : null, rows = snap ? snap.rows : [], E = rows.filter(r => r.eur && r.eur.value > 0);
    return E.length ? { list: E.map(r => ({ sym: r.sym, eur: r.eur.value })), known: true, missing: rows.length - E.length } : { list: rows.map(r => ({ sym: r.sym, eur: 1 })), known: false, missing: 0 };
  }
  const label = sym => { const x = S().item(sym); return nameOf(sym, x && x.name); };
  const strong = r => (r < 0.9 ? "Ihr Depot ist ruhiger." : r < 1.1 ? "Ihr Depot schwankt etwa gleich stark." : r < 1.35 ? "Ihr Depot schwankt etwas stärker." : r < 1.7 ? "Ihr Depot schwankt etwa anderthalbmal so stark." : r < 2.3 ? "Ihr Depot schwankt etwa doppelt so stark." : `Ihr Depot schwankt rund ${fmt(r, 1)}-mal so stark.`);
  let mixPart = 20;                                          // Regler „Welt-ETF beimischen“ in Prozent
  /** Satz unter dem Regler: vorher → nachher. */
  function mixText(D, b) {
    const w = world(), n = basket(blend(D.list, w, mixPart / 100)), a = low(b.vol), c = low(n.vol);
    if (!mixPart) return "Schieben Sie den Regler: So viel ruhiger würde das Depot mit einem Welt-ETF.";
    const fall = [fmt(beta(b, w) * -20, 0), fmt(beta(n, w) * -20, 0)];   // gleiche Zahl vorher und nachher sagt nichts – dann weglassen
    return `Schwankung <b>${fmt(b.vol, 0)} → ${fmt(n.vol, 0)}\u00a0%</b>, schlechter Monat <b>${D.known ? `${eur0(a / 100 * b.value)} → ${eur0(c / 100 * b.value)}` : `${fmt(a, 0)} → ${fmt(c, 0)}\u00a0%`}</b>${fall[0] === fall[1] ? "" : `, Weltmarkt −20\u00a0%: <b>${fall[0]} → ${fall[1]}\u00a0%</b>`}.`;
  }
  const rowHtml = (r, max) => `<div class="rk-row">${whoBtn(r.sym)}<span class="num">${fmt(r.money, 0)}\u00a0%</span><b class="num">${fmt(r.risk, 0)}\u00a0%</b>
      <span class="rk-bars" aria-hidden="true"><i class="m" style="width:${clamp(r.money / max * 100, 0.5, 100).toFixed(1)}%"></i><i class="r" style="width:${clamp(r.risk / max * 100, 0.5, 100).toFixed(1)}%"></i></span></div>`;
  function howHtml() {
    const d = data(), t = d.factors.test, day = iso => new Date(`${iso}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
    return `<ul class="checklist">
        <li><b>Schwankung:</b> In etwa zwei von drei Jahren liegt das Ergebnis höchstens so weit über oder unter dem Durchschnitt. Gerechnet in Euro, Wechselkurse zählen also mit.</li>
        <li><b>Zusammenhänge:</b> aus den Wochenrenditen von ${fmt(d.count, 0)} Werten der letzten ${fmt(d.factors.weeks / 52, 0)} Jahre. ${fmt(d.factors.k, 0)} gemeinsame Einflüsse (Markt, Branchen, Währungen) erklären, was gemeinsam steigt und fällt. Das ist verlässlicher als jedes Aktienpaar einzeln zu messen (${DOI("10.1016/S0047-259X(03)00096-4", "Ledoit &amp; Wolf 2004")}).</li>
        ${t ? `<li><b>Geprüft:</b> ${fmt(t.n, 0)} zufällige Depots, vorhergesagt nur mit dem Wissen von damals. Im folgenden Halbjahr war die wirkliche Schwankung im Mittel das ${fmt(t.med, 2)}-Fache der Vorhersage, in 8 von 10 Fällen das ${fmt(t.lo, 1)}- bis ${fmt(t.hi, 1)}-Fache.</li>` : ""}
        <li><b>Streut wie:</b> So viele gleich große Werte, die nichts miteinander zu tun haben, wären zusammen genauso ruhig.</li>
        <li><b>Grenze:</b> In einer Krise fallen Aktien stärker im Gleichschritt, als es ruhige Jahre zeigen. Rechnen Sie dann mit mehr.</li>
      </ul>
      <p class="muted small">Kurse bis ${day(d.asOf)}, jeden Samstag neu gerechnet. Keine Anlageberatung.</p>`;
  }
  /** Karte „Depot-Risiko“ im Portfolio (leer, solange das Modell fehlt). */
  function depotCard() {
    if (!data()) return "";
    const D = depot(), b = basket(D.list), w = world();
    if (!b) return "";
    const base = w ? item(w).e : null, bad = low(b.vol), mk = w ? beta(b, w) * -20 : null, max = Math.max(...b.rows.flatMap(r => [r.money, r.risk])), top = b.rows[0];
    const half = w && b.rows.length > 1 && top.sym !== w ? basket([...D.list.map(p => (p.sym === top.sym ? { ...p, eur: p.eur / 2 } : p)), { sym: w, eur: D.list.reduce((a, p) => a + (p.sym === top.sym ? p.eur / 2 : 0), 0) }]) : null;
    return `<article class="card" id="pfVol" data-section="Depot-Risiko" data-fold="pfVol">
      <div class="card-head"><h2 class="card-title">Depot-Risiko</h2><span class="muted small">schwankt ${fmt(b.vol, 0)}\u00a0% im Jahr</span></div>
      <div class="pf-total"><span>Schwankung im Jahr</span><b class="num">${fmt(b.vol, 0)}\u00a0%</b>
        <p>${base ? `Ein Welt-ETF schwankt um ${fmt(base, 0)}\u00a0%. ${strong(b.vol / base)}` : "Gerechnet in Euro, mit allen Zusammenhängen zwischen den Werten."}${b.left >= 0.5 ? ` ${fmt(b.left, 0)}\u00a0% des Geldes stecken in Werten ohne Daten und zählen hier nicht mit.` : ""}</p></div>
      <div class="stats">
        ${kpi("Schlechter Monat", `<span class="down">${D.known ? eur0(bad / 100 * b.value) : `${fmt(bad, 0)}\u00a0%`}</span>`)}
        ${mk !== null ? kpi("Weltmarkt −20\u00a0%", `<span class="${mk < 0 ? "down" : ""}">${fmt(mk, 0)}\u00a0%</span>`) : ""}
        ${kpi("Streut wie", `${fmt(b.bets, b.bets < 9.95 ? 1 : 0)} Werte`)}
      </div>
      <p class="small rk-note">So viel oder mehr verliert das Depot in etwa 1 von 20 Monaten${D.known ? ` (${fmt(bad, 0)}\u00a0%)` : ""}.</p>
      ${b.rows.length > 1 ? `<h3 class="swing-h3">Geld und Risiko je Position</h3>
      <p class="small">Am meisten Schwankung kommt von <b>${esc(label(top.sym))}</b>: ${fmt(top.money, 0)}\u00a0% des Geldes, ${fmt(top.risk, 0)}\u00a0% des Risikos.${half && half.vol < b.vol - 0.5 ? ` Halb so viel davon und der Rest in einen Welt-ETF: ${fmt(b.vol, 0)} → ${fmt(half.vol, 0)}\u00a0%.` : ""}</p>
      <div class="rk-list"><div class="rk-head" aria-hidden="true"><span></span><span><i class="m"></i>Geld</span><span><i class="r"></i>Risiko</span></div>
        ${b.rows.slice(0, 7).map(r => rowHtml(r, max)).join("")}</div>
      ${b.rows.length > 7 ? `<details class="scr-more" data-keep="pfVolAll"><summary>${b.rows.length - 7} weitere</summary><div class="rk-list">${b.rows.slice(7).map(r => rowHtml(r, max)).join("")}</div></details>` : ""}` : ""}
      ${w && !(b.rows.length === 1 && b.rows[0].sym === w) ? `<div class="rng rk-mix"><label>Welt-ETF beimischen <b class="num" id="pfVolPart">${mixPart}\u00a0%</b><input type="range" id="pfVolMix" min="0" max="80" step="5" value="${mixPart}" style="--f:${(mixPart / 80 * 100).toFixed(1)}%" aria-label="Welt-ETF beimischen"></label></div>
      <p class="small" id="pfVolOut" role="status">${mixText(D, b)}</p>` : ""}
      <details class="scr-more" data-keep="pfVolHow"><summary>So wird gerechnet</summary><div>${howHtml()}</div></details>
    </article>`;
  }
  document.addEventListener("input", e => {
    if (e.target.id !== "pfVolMix") return;
    mixPart = Number(e.target.value);
    const D = depot(), b = basket(D.list), o = $("pfVolOut"), p = $("pfVolPart");
    e.target.setAttribute("aria-valuetext", `${mixPart} Prozent`);
    if (p) p.textContent = `${mixPart}\u00a0%`;
    if (b && o) o.innerHTML = mixText(D, b);
  });
  /** Ein Satz für den Einstiegsplan: Wie ändert sich das eigene Depot, wenn dieser Betrag dazukommt? */
  function fitText(sym, add) {
    if (!data() || !item(sym)) return "";
    const D = depot(), b = D.known ? basket(D.list) : null;
    if (!b) return "";
    const rest = basket(D.list.filter(p => p.sym !== sym)), n = add > 0 ? basket([...D.list, { sym, eur: add }]) : null;
    if (!rest) return "";
    const c = corrTo(rest, sym), near = rest.rows.map(r => [r.sym, corr(sym, r.sym)]).sort((x, y) => y[1] - x[1])[0], mine = rest.rows.length < b.rows.length ? "dem Rest Ihres Depots" : "Ihrem Depot";
    const how = c >= 0.7 ? `läuft fast im Gleichschritt mit ${mine} und streut kaum` : c >= 0.45 ? `läuft oft mit ${mine} mit und streut wenig` : c >= 0.2 ? `läuft recht unabhängig von ${mine} und streut` : `läuft unabhängig von ${mine} und streut gut`;
    return `${esc(label(sym))} ${how}${near && near[1] >= 0.5 ? `, am ähnlichsten ist <b>${esc(label(near[0]))}</b>` : ""}.${n ? ` Mit diesem Betrag schwankt das Depot um ${fmt(n.vol, 1)} statt ${fmt(b.vol, 1)}\u00a0% im Jahr.` : ""}`;
  }

  // ---------- Kursspanne einer Aktie ----------
  const SPANS = [[4, "1 Monat"], [13, "3 Monate"], [26, "6 Monate"], [52, "1 Jahr"]], IN = { 4: "In einem Monat", 13: "In 3 Monaten", 26: "In 6 Monaten", 52: "In einem Jahr" };
  let span = 13;
  const p2 = v => fmt(v, v >= 1000 ? 0 : v < 1 ? 4 : 2), often = p => (p < 0.05 ? "in weniger als 1 von 20 Fällen" : p < 0.1 ? "in etwa 1 von 15 Fällen" : `in etwa ${clamp(Math.round(p * 10), 1, 9)} von 10 Fällen`);
  const money = (sym, v) => `${p2(v)}${window.DTD.plan ? window.DTD.plan.sign(sym) : ""}`;
  const inEuro = (sym, a, b) => { const P = window.DTD.plan, c = P ? P.sign(sym).trim() : "€", x = c && c !== "€" ? P.inEur(sym, a) : null, y = x !== null ? P.inEur(sym, b) : null; return Number.isFinite(x) && Number.isFinite(y) ? ` <span class="muted">(${p2(x)} bis ${p2(y)}\u00a0€)</span>` : ""; };
  const spanHint = x => { const r = range(x.sym, 13); return r ? `3 Monate: ${fmt((r.f[1] - 1) * 100, 0)} bis +${fmt((r.f[5] - 1) * 100, 0)}\u00a0%` : ""; };
  function marksOf(x) {
    const p = window.DTD.plan ? window.DTD.plan.get(x.sym) : null;
    return p && p.stop > 0 && p.s200 > 0 && (p.state === "buy" || p.state === "wait" || p.state === "alert") ? [{ v: p.stop, t: "Stop" }, { v: p.s200, t: "Verkaufslinie" }].sort((a, b) => b.v - a.v) : [];
  }
  function spanHtml(x) {
    const r = range(x.sym, span), d = data(), h = d ? d.horizons.find(y => y.w === span) : null;
    if (!r || !h) return "";
    const lo = x.last * r.f[1], hi = x.last * r.f[5], M = marksOf(x), t = h.test, now = M.filter(m => m.v < x.last).map(m => ({ ...m, p: touch(x.sym, m.v / x.last, span) }));
    return `<div class="seg even" role="group" aria-label="Zeitraum">${SPANS.map(([w, l]) => `<button type="button" data-span="${w}" aria-pressed="${w === span}">${l}</button>`).join("")}</div>
      <p class="rk-lead">${IN[span]} liegt der Kurs in 8 von 10 Fällen zwischen <b>${money(x.sym, lo)}</b> und <b>${money(x.sym, hi)}</b>${inEuro(x.sym, lo, hi)}.</p>
      <div class="legend-row" aria-hidden="true"><span class="legend-item"><span class="lkey" style="background:${PAL.series1}"></span>Mitte</span><span class="legend-item"><span class="lkey" style="background:${PAL.series1};opacity:.5;height:8px"></span>jeder zweite Fall</span><span class="legend-item"><span class="lkey" style="background:${PAL.series1};opacity:.22;height:8px"></span>8 von 10</span></div>
      <div class="chart-host" id="skCone"></div>
      ${now.length ? `<p class="small">Allein durch normales Schwanken berührt der Kurs in dieser Zeit ${now.map(m => `${m.t === "Stop" ? "den Stop" : "die heutige Verkaufslinie"} bei ${money(x.sym, m.v)} ${often(m.p)}`).join(" und ")}.</p>` : ""}
      <details class="scr-more" data-keep="skSpanHow"><summary>So gerechnet und geprüft</summary><div><ul class="checklist">
        <li><b>Breite:</b> aus der Schwankung der letzten Wochen, des letzten Jahres und dem Üblichen am Markt. Starke Schwankung beruhigt sich meist wieder (${DOI("10.1093/jjfinec/nbp001", "Corsi 2009")}).</li>
        <li><b>Mitte:</b> keine Vorhersage, sondern eine feste Annahme von ${fmt(d.drift, 0)}\u00a0% im Jahr. Ob dieser Kurs steigt oder fällt, weiß niemand.</li>
        ${t ? `<li><b>Geprüft</b> an ${fmt(t.n, 0)} Verläufen ab ${t.from}, die das Modell nicht kannte: Der Kurs lag in ${fmt(t.h80, 0)}\u00a0% der Fälle in der Spanne, die 80\u00a0% treffen soll${t.worst ? `, im schlechtesten Jahr (${t.worst[0]}) in ${fmt(t.worst[1], 0)}\u00a0%` : ""}.</li>` : ""}
      </ul></div></details>`;
  }
  /** Fächer: Mitte, jeder zweite und 8 von 10 Verläufen; Stop und Verkaufslinie gestrichelt, die obere oben beschriftet. */
  function drawCone(x) {
    const host = $("skCone");
    if (!host || !host.clientWidth || !range(x.sym, span)) return;
    const N = 36, pts = Array.from({ length: N + 1 }, (_, i) => range(x.sym, span * i / N).f.map(f => f * x.last));
    const Wd = Math.max(240, host.clientWidth), wide = Wd >= 560, H = wide ? 280 : 230, m = { l: 58, r: wide ? 110 : 14, t: 12, b: 26 }, pw = Wd - m.l - m.r, ph = H - m.t - m.b;
    let lo = pts[N][1], hi = pts[N][5]; const span0 = hi - lo, marks = marksOf(x).filter(k => k.v > lo - span0 * 0.45 && k.v < hi + span0 * 0.45);
    for (const k of marks) { lo = Math.min(lo, k.v); hi = Math.max(hi, k.v); }
    const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => s >= raw), y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
    const ticks = []; for (let v = y0; v <= y1 + step * 1e-6; v += step) ticks.push(+v.toPrecision(10));
    const X = i => m.l + i / N * pw, Y = v => m.t + (y1 - v) / (y1 - y0) * ph, at = (i, k) => `${X(i).toFixed(1)},${Y(pts[i][k]).toFixed(1)}`;
    const line = k => pts.map((_, i) => `${i ? "L" : "M"}${at(i, k)}`).join(""), band = (a, b) => `${line(b)}${pts.map((_, i) => i).reverse().map(i => `L${at(i, a)}`).join("")}Z`;
    const digits = step < 0.1 ? 3 : step < 1 ? 2 : step % 1 ? 1 : 0, day = i => new Date(Date.now() + span * 7 * 864e5 * i / N), dt = (i, o = { day: "numeric", month: "short" }) => day(i).toLocaleDateString("de-DE", o);
    const xt = (wide ? [0.25, 0.5, 0.75] : [0.5]).map(f => Math.round(f * N));
    const L = wide ? [[5, "günstig"], [3, "Mitte"], [1, "ungünstig"]].map(([k, t]) => ({ t, v: pts[N][k], y: Y(pts[N][k]) })).map((o, i, a) => { if (i && o.y - a[i - 1].y < 14) o.y = a[i - 1].y + 14; return o; }).map(o => `<text class="dlabel" x="${m.l + pw + 8}" y="${o.y + 4}">${fmt(o.v, digits)} ${o.t}</text>`).join("") : "";
    host.innerHTML = `<svg width="${Wd}" height="${H}" viewBox="0 0 ${Wd} ${H}" role="group" aria-label="Kursspanne für ${esc(label(x.sym))}: ${IN[span].toLowerCase()} in 8 von 10 Fällen zwischen ${p2(pts[N][1])} und ${p2(pts[N][5])}">
      ${ticks.map(t => `<line class="grid" x1="${m.l}" x2="${m.l + pw}" y1="${Y(t)}" y2="${Y(t)}"/><text class="tick" x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end">${fmt(t, digits)}</text>`).join("")}
      <path d="${band(1, 5)}" fill="${PAL.series1}" opacity=".15"/><path d="${band(2, 4)}" fill="${PAL.series1}" opacity=".22"/>
      ${marks.map((k, i) => `<line class="threshold" x1="${m.l}" x2="${m.l + pw}" y1="${Y(k.v)}" y2="${Y(k.v)}"/><text class="dlabel" x="${m.l + 6}" y="${Y(k.v) + (i === marks.length - 1 ? 14 : -6)}">${k.t} ${p2(k.v)}</text>`).join("")}
      <path d="${line(3)}" fill="none" stroke="${PAL.series1}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="${X(0)}" cy="${Y(x.last)}" r="4" fill="${PAL.series1}" stroke="${PAL.surface}" stroke-width="2"/>${L}
      <text class="tick" x="${m.l}" y="${H - 6}">heute</text>${xt.map(i => `<text class="tick" x="${X(i)}" y="${H - 6}" text-anchor="middle">${dt(i)}</text>`).join("")}<text class="tick" x="${m.l + pw}" y="${H - 6}" text-anchor="end">${dt(N)}</text>
      <line class="cross" x1="0" x2="0" y1="${m.t}" y2="${m.t + ph}" visibility="hidden"/>
      <rect class="hit" x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="${N}" aria-valuenow="${N}" aria-label="Spanne je Tag anzeigen (Pfeiltasten)"/></svg>`;
    const svg = host.querySelector("svg"), cross = svg.querySelector(".cross"), hit = svg.querySelector(".hit"), tip = document.createElement("div");
    tip.className = "viz-tip"; tip.hidden = true; host.append(tip);
    let idx = N;
    const show = i => {
      idx = clamp(i, 0, N);
      const p = pts[idx], px = X(idx);
      cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.setAttribute("visibility", "visible");
      tip.innerHTML = `<div class="tip-head">${idx ? dt(idx, { day: "numeric", month: "long", year: "numeric" }) : "heute"}</div>${idx ? `<div class="tip-row"><span class="lkey" style="background:${PAL.series1};opacity:.3"></span>8 von 10: <strong>${p2(p[1])} bis ${p2(p[5])}</strong></div>
        <div class="tip-row"><span class="lkey" style="background:${PAL.series1};opacity:.6"></span>jeder zweite: <strong>${p2(p[2])} bis ${p2(p[4])}</strong></div>` : ""}
        <div class="tip-row"><span class="lkey" style="background:${PAL.series1}"></span>${idx ? "Mitte" : "Kurs"}: <strong>${p2(p[3])}</strong></div>`;
      tip.hidden = false;
      hit.setAttribute("aria-valuenow", String(idx)); hit.setAttribute("aria-valuetext", tip.textContent.replace(/\s+/g, " ").trim());
      const w = tip.offsetWidth; tip.style.left = `${px + 12 + w > host.clientWidth ? Math.max(8, px - w - 12) : px + 12}px`; tip.style.top = "8px";
    };
    const hide = () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; };
    hit.addEventListener("pointermove", e => { const b = svg.getBoundingClientRect(); show(Math.round(((e.clientX - b.left) * (Wd / b.width) - m.l) / pw * N)); });
    hit.addEventListener("pointerleave", hide);
    hit.addEventListener("focus", () => show(idx));
    hit.addEventListener("blur", hide);
    hit.addEventListener("keydown", e => { if (e.key === "ArrowLeft") { show(idx - 1); e.preventDefault(); } if (e.key === "ArrowRight") { show(idx + 1); e.preventDefault(); } });
  }
  /** Kursspanne in #skSpan zeichnen (Aktien-Check). Das Diagramm braucht Breite, kommt also erst beim Aufklappen. */
  function fillSpan(x) {
    const el = $("skSpan");
    if (!el || !x) return;
    el.dataset.sym = x.sym;
    redraw(el, spanHtml(x));
    whenNear($("skCone"), () => drawCone(x));
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("#skSpan [data-span]");
    if (!b) return;
    span = Number(b.dataset.span);
    const x = S().item(b.closest("#skSpan").dataset.sym);
    if (!x) return;
    redraw($("skSpan"), spanHtml(x)); drawCone(x);
    const n = document.querySelector(`#skSpan [data-span="${span}"]`); if (n) n.focus({ preventScroll: true });
  });
  /** Kennzahlen des Regel-Tests für kurze Sätze anderswo; null ohne Daten. */
  function ruleFacts() {
    const R = data() && data().rule, A = R && R.daily ? R.daily[R.used] : null, L = R && R.weekly ? R.weekly[R.used] : null, T = R && R.weekly ? R.weekly.trail : null;
    return A && L && T ? { n: A.n, win: A.win, avgWin: A.avgWin, avgLoss: A.avgLoss, year: L.year, dd: L.dd, trailYear: T.year, trailDd: T.dd, from: L.years ? Math.min(...Object.keys(L.years).map(Number)) : 2009 } : null;
  }
  /** Regel-Test: wie der Einstiegsplan bei dieser Aktie lief, und bei allen. Leer ohne Daten. */
  function ruleHtml(sym) {
    const d = data(), R = d && d.rule, A = R && R.daily ? R.daily[R.used] : null, m = item(sym);
    if (!A) return "";
    const L = R.weekly ? R.weekly[R.used] : null, r = m && m.r, pct = (v, n = 0) => `<b class="num ${v < 0 ? "down" : v > 0 ? "up" : ""}">${v > 0 ? "+" : ""}${fmt(v, n)}\u00a0%</b>`, row = (a, b) => `<div><span>${a}</span> <span class="num">${b}</span></div>`;
    const ways = L && R.weekly.trail && R.weekly.half ? [["Stop liegen lassen, Verkauf an der Verkaufslinie", L], ["Stop eng nachziehen", R.weekly.trail], ["Hälfte am Ziel verkaufen, Rest nachziehen", R.weekly.half]] : null, etf = S().item(sym) && S().item(sym).type === "ETF" ? R.etf && R.etf[R.used] : null;
    const since = new Date(`${R.from}T12:00:00Z`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
    return `${r ? `<p>Seit ${since} gab es bei <b>${esc(label(sym))}</b> ${r[0] === 1 ? "einen Kauf" : `${r[0]} Käufe`} nach diesen Regeln, ${r[1] === 0 ? "keiner" : r[1] === 1 ? "einer" : r[1]} davon mit Gewinn.</p>
      <div class="pf-nums">${row("Nach der Regel", `${pct(r[3])} <span class="muted">zwischendurch −${fmt(r[5], 0)}\u00a0%</span>`)}${row("Einfach gehalten", `${pct(r[4])} <span class="muted">zwischendurch −${fmt(r[6], 0)}\u00a0%</span>`)}</div>
      <p class="small muted">Wenige Käufe sagen wenig. Aussagekräftiger sind alle Aktien zusammen:</p>` : ""}
      <p>${fmt(A.n, 0)} Käufe bei ${fmt(R.stocks, 0)} Aktien: ${fmt(A.win, 0)}\u00a0% endeten mit Gewinn, im Schnitt ${pct(A.avgWin)}. Die anderen verloren im Schnitt ${pct(A.avgLoss)}.</p>
      <div class="pf-nums">${row("Pro Jahr investiert, nach Kosten", pct(A.year, 1))}${row("Alle Aktien an denselben Tagen", pct(A.mkt, 1))}${L ? row(`Seit ${ruleFacts().from}, mit Wochenkursen`, `${pct(L.year, 1)} <span class="muted">alle: ${fmt(L.mkt, 1)}\u00a0%</span>`) : ""}</div>
      ${etf ? `<p><b>Bei ETFs</b> ist der Vorteil klein: ${pct(etf.year, 1)} im Jahr gegen ${fmt(etf.mkt, 1)}\u00a0% für alle ETFs an denselben Tagen. Einen breiten ETF hält man am besten einfach.</p>` : ""}
      ${ways ? `<h3 class="swing-h3">Warum der Stop liegen bleibt</h3>
      <div class="pf-nums">${ways.map(([t, w]) => row(t, `${pct(w.year, 1)} <span class="muted">zwischendurch −${fmt(w.dd, 0)}\u00a0%</span>`)).join("")}</div>
      <p class="small">Pro Jahr investiert, seit ${ruleFacts().from}. Der enge Stop wirft die großen Gewinner zu früh hinaus. Der Preis sind tiefere Rückschläge zwischendurch.</p>` : ""}
      <p class="muted small">Getestet mit den Aktien, die heute in der App stehen. Die meisten Pleiten fehlen darin, darum sehen beide Zahlen zu gut aus. Entscheidend ist der Abstand zwischen ihnen. Kurse bis ${new Date(`${d.asOf}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}.</p>`;
  }
  let queued = false;
  window.addEventListener("resize", () => { if (queued || !$("skCone")) return; queued = true; requestAnimationFrame(() => { queued = false; const el = $("skSpan"), x = el && S().item(el.dataset.sym); if (x) drawCone(x); }); });

  window.DTD.model = { load, get: data, item, corr, corrTo, basket, beta, blend, world, low, range, touch, hor, depot, depotCard, fitText, spanHint, fillSpan, ruleHtml, ruleFacts, setMix: v => { mixPart = clamp(Math.round(v), 0, 80); } };
})();

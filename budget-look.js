// ---------- Haushaltsbuch: Verlauf und Rückblick ----------
// Vier Darstellungen, alle aus den eigenen Einträgen und nur in diesem Browser:
// 1. Tempo-Linie im Kopf der Seite: durchgezogen, was im Alltag ausgegeben ist, gestrichelt dasselbe Geld gleichmäßig verteilt. Fixkosten
//    sind ausgenommen, sonst macht die Miete eine Stufe. Der Abstand der Linie zum Ende der gestrichelten ist genau „noch frei“.
// 2. Kontostand bis zum Gehalt (Karte „Fixkosten und Abos“, budget-fix.js).
// 3. Karte „Rückblick“: Woche, Monat, Quartal oder Jahr, verglichen mit dem Zeitraum davor bis zum gleichen Tag, dazu der Geldfluss,
//    die Geschäfte, die größten Ausgaben und die Tage ohne Ausgaben (Fixkosten zählen dabei nicht).
// 4. Rückblick zum Wischen: der letzte Monat oder das Jahr auf wenigen Karten. Sachlich und freundlich, niemand wird ermahnt.
(() => {
  const B = window.DTD.budget, SEEN = "dtd-look-seen";
  const UI = { kind: "m", k: 0 };
  const STEP = { m: 1, q: 3, y: 12 }, KINDS = { w: "Woche", m: "Monat", q: "Quartal", y: "Jahr" };
  const eur = (v, d = 0) => `${fmt(v, d)}\u00a0€`, words = (n, one, many) => `${n} ${n === 1 ? one : many}`, mal = n => (n === 1 ? "einmal" : `${n}-mal`), pad = n => String(n).padStart(2, "0"), pct = v => `${fmt(v, 0)}\u00a0%`;
  const at = iso => new Date(`${iso}T12:00:00`), day = iso => at(iso).toLocaleDateString("de-AT", { day: "numeric", month: "short" }).replace(/\.$/, "");
  const month = m => B.monthName(m).split(" ")[0], short = c => c.n.split(/ & | /)[0];

  // ---------- Rechnen ----------
  function span(kind, k = 0) {
    const now = B.today(), m = B.monthOf(now), y = +now.slice(0, 4) + k;
    if (kind === "w") { const from = B.plusDays(now, 7 * k - (at(now).getDay() + 6) % 7); return { from, to: B.plusDays(from, 6) }; }
    if (kind === "y") return { from: `${y}-01-01`, to: `${y}-12-31` };
    const a = B.shift(kind === "q" ? `${m.slice(0, 5)}${pad(Math.floor((+m.slice(5) - 1) / 3) * 3 + 1)}` : m, k * STEP[kind]);
    return { from: `${a}-01`, to: B.dueIn(B.shift(a, STEP[kind] - 1), 31) };
  }
  function title(kind, s) {
    if (kind === "w") return `${day(s.from)} bis ${day(s.to)}`;
    return kind === "m" ? B.monthName(B.monthOf(s.from)) : kind === "q" ? `${Math.ceil(+s.from.slice(5, 7) / 3)}. Quartal ${s.from.slice(0, 4)}` : s.from.slice(0, 4);
  }
  // „als im November“, „als 2025“ – wie der Zeitraum davor im Satz heißt
  const before = (kind, s) => (kind === "w" ? "in der Woche davor" : kind === "m" ? `im ${month(B.monthOf(s.from))}` : kind === "q" ? `im ${Math.ceil(+s.from.slice(5, 7) / 3)}. Quartal` : s.from.slice(0, 4));
  function sumUp(items, from, to) {
    const r = { out: 0, in: 0, save: 0, fix: 0, back: 0, n: 0, tax: 0, taxN: 0, cats: {}, inc: {}, day: {}, list: [] };
    for (const e of items) {
      if (e.d < from || e.d > to) continue;
      r.n++; r.list.push(e);
      if (e.x) { r.tax += B.val(e); r.taxN++; }
      if (e.t === "in") { r.in += e.a; r.inc[e.c] = (r.inc[e.c] || 0) + e.a; continue; }
      if (e.c === "save") { r.save += e.a; continue; }
      r.out += B.val(e); r.cats[e.c] = (r.cats[e.c] || 0) + B.val(e);
      if (e.f) r.fix += e.a; else r.day[e.d] = (r.day[e.d] || 0) + B.val(e);
    }
    return r;
  }
  const firstDay = l => (l.length ? l[l.length - 1].d : B.today());
  function review(kind, k = 0) {
    const s = span(kind, k), p = span(kind, k - 1), now = B.today(), running = s.to >= now, end = running ? now : s.to, all = B.list(), first = firstDay(all);
    const pe = !running ? p.to : kind === "w" ? B.plusDays(p.from, B.gapDays(end, s.from)) : B.dueIn(B.shift(B.monthOf(end), -STEP[kind]), +end.slice(8));
    // Verglichen wird nur, wenn das Buch den Zeitraum davor schon von Anfang an kennt
    const cur = sumUp(all, s.from, end), was = first <= B.plusDays(p.from, 3) ? sumUp(all, p.from, pe) : null;
    const cats = Object.keys(B.CATS).filter(id => cur.cats[id] || (was && was.cats[id])).map(id => ({ id, n: B.CATS[id].n, v: cur.cats[id] || 0, was: was ? was.cats[id] || 0 : null })).sort((a, b) => b.v - a.v);
    const G = new Map();
    for (const e of cur.list) if (e.t === "out" && e.c !== "save" && !e.f && B.ruleKey(e.n).length > 1) { const key = B.ruleKey(e.n), g = G.get(key); if (g) { g.v += B.val(e); g.n += e.r ? 0 : 1; } else G.set(key, { name: e.n, v: B.val(e), n: e.r ? 0 : 1 }); }
    const shops = [...G.values()].filter(g => g.n && g.v > 0).sort((a, b) => b.v - a.v);
    const big = cur.list.filter(e => e.t === "out" && e.c !== "save" && !e.f && !e.r).sort((a, b) => b.a - a.a).slice(0, 5);
    // Tage ohne eigene Ausgaben, gezählt erst, seit das Buch geführt wird; dazu die längste Serie
    let quiet = 0, run = 0, days = 0, streak = { n: 0, from: "", to: "" };
    const start = first > s.from ? first : s.from;
    for (let d = start; d <= end; d = B.plusDays(d, 1)) { days++; if ((cur.day[d] || 0) > 0) { run = 0; continue; } quiet++; run++; if (run > streak.n) streak = { n: run, from: B.plusDays(d, 1 - run), to: d }; }
    const top = Object.entries(cur.day).sort((a, b) => b[1] - a[1])[0] || null;
    return { kind, k, ...s, end, running, first, start, title: title(kind, s), before: before(kind, p), ...cur, cats, shops, big, quiet, streak, days, top: top && top[1] > 0 ? { d: top[0], v: top[1] } : null, was };
  }
  // Die letzten Zeiträume für die Säulen, älteste zuerst
  function periods(kind, n = 6) {
    const all = B.list(), first = firstDay(all), out = [];
    for (let k = 1 - n; k <= 0; k++) { const s = span(kind, k); if (s.to >= first) { const r = sumUp(all, s.from, s.to); out.push({ k, v: r.out, n: r.n, l: kind === "w" ? `${+s.from.slice(8)}.${+s.from.slice(5, 7)}.` : kind === "m" ? at(s.from).toLocaleDateString("de-AT", { month: "short" }).replace(/\.$/, "") : kind === "q" ? `Q${Math.ceil(+s.from.slice(5, 7) / 3)}` : s.from.slice(0, 4), t: title(kind, s) }); } }
    return out;
  }
  // Woher das Geld kam und wohin es ging. Beide Seiten sind gleich groß: Fehlt links etwas, kam es vom Ersparten
  function money(r) {
    const C = r.cats.filter(c => c.v > 0), head = C.length > 7 ? C.slice(0, 6) : C, more = C.slice(head.length), right = head.map(c => ({ id: c.id, n: c.n, v: c.v, k: "out" }));
    if (more.length) right.push({ id: "other", n: words(more.length, "weitere", "weitere"), v: more.reduce((a, c) => a + c.v, 0), k: "out", more: 1 });
    if (r.save > 0) right.push({ id: "save", n: "Gespart", v: r.save, k: "save" });
    const back = -r.cats.reduce((a, c) => a + Math.min(0, c.v), 0), rest = r.in - r.out - r.save;
    if (r.in > 0 && rest >= 1) right.push({ id: "", n: r.running ? "Noch da" : "Übrig", v: rest, k: "free" });
    const left = r.in > 0 ? Object.entries(r.inc).sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ n: B.label("in", c), v })) : [{ n: r.save > 0 ? "Ausgegeben und gespart" : "Ausgaben", v: r.out + r.save, plain: 1 }];
    if (r.in > 0 && back >= 1) left.push({ n: "Geld zurück", v: back });
    if (r.in > 0 && rest <= -1) left.push({ n: "Vom Ersparten", v: -rest, short: 1 });
    return { left, right, all: right.reduce((a, x) => a + x.v, 0) };
  }

  // ---------- Tempo-Linie und Kontostand ----------
  // Zu jeder Linie, was beim Darüberfahren steht: n Punkte, Lage x (in Prozent), zurück vom Finger zum Punkt, Text
  const TIP = {};
  function curve(t, m) {
    if (!t.v && !(t.plan > 0)) return "";
    const top = Math.max(t.plan || 0, t.v, t.by === "prev" ? t.prev[t.prev.length - 1] : 0, 1) * 1.04, X = d => (d / t.days * 100).toFixed(2), Y = v => ((1 - Math.max(0, v) / top) * 100).toFixed(2);
    const line = P => `M0,100${P.map((v, i) => `L${X(i + 1)},${Y(v)}`).join("")}`, tone = t.plan === null || t.by !== "free" ? "" : t.v > t.plan ? " bad" : t.diff < -5 ? " fast" : "";
    const say = `Alltagsausgaben bis ${t.day}. ${month(m)}: ${eur(t.v)}${t.ideal !== null && t.by === "free" ? `, gleichmäßig verteilt wären es ${eur(t.ideal)}` : ""}`;
    TIP.tempo = { n: t.days, at: t.pts.length, x: i => i / t.days * 100, to: f => Math.ceil(f * t.days), html: i => tip(day(`${m}-${pad(i)}`), [t.pts[i - 1] === undefined ? "" : `Alltag bis dahin <strong>${eur(t.pts[i - 1])}</strong>`, t.plan && t.by === "free" ? `gleichmäßig <strong>${eur(t.plan * i / t.days)}</strong>` : t.by === "prev" ? `${esc(month(B.shift(m, -1)))} <strong>${eur(t.prev[Math.min(t.prev.length, i) - 1])}</strong>` : ""]) };
    return `<figure class="bk-curve${tone}" data-bk-curve="tempo" role="img" tabindex="0" aria-label="${esc(say)}">
        <div class="bk-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="base" d="M0,100H100"/>${t.by === "free" && t.plan ? `<path class="plan" d="M0,100L100,${Y(t.plan)}"/>` : t.by === "prev" ? `<path class="plan" d="${line(t.prev.slice(0, t.days))}"/>` : ""}<path class="area" d="${line(t.pts)}L${X(t.pts.length)},100Z"/><path class="line" d="${line(t.pts)}"/></svg>
          <i class="bk-dot" style="left:${X(t.day)}%;top:${Y(t.v)}%"></i><u class="bk-hair" hidden></u></div>
        <figcaption><span><i class="solid"></i>Alltag bisher <b class="num">${eur(t.v)}</b></span>${t.plan ? `<span><i></i>${t.by === "free" ? "gleichmäßig verteilt" : `wie im ${month(B.shift(m, -1))}`} <b class="num">${eur(t.plan)}</b></span>` : ""}</figcaption></figure>`;
  }
  // Kontostand Tag für Tag bis zum Gehalt: was fällig wird und der übliche Alltag
  function forecast(o) {
    const L = o.line, n = L.length;
    if (!o.bal || n < 4) return "";
    const lo = Math.min(0, ...L.map(p => p.v)), hi = Math.max(1, ...L.map(p => p.v)), X = k => (k / (n - 1) * 100).toFixed(2), Y = v => (4 + (hi - v) / (hi - lo) * 96).toFixed(2), end = L[n - 1], low = L.reduce((a, p) => (p.v < a.v ? p : a), L[0]);
    const path = L.map((p, k) => `${k ? "L" : "M"}${X(k)},${Y(p.v)}`).join(""), due = d => o.list.filter(f => f.d === d);
    TIP.konto = { n, at: 1, x: i => (i - 1) / (n - 1) * 100, to: f => Math.round(f * (n - 1)) + 1, html: i => tip(day(L[i - 1].d), [`Konto etwa <strong>${eur(L[i - 1].v)}</strong>`, ...due(L[i - 1].d).slice(0, 3).map(f => `${esc(f.n || B.label(f.t, f.c))} <strong>${f.t === "in" ? "+" : "−"}${eur(f.a)}</strong>`)]) };
    return `<figure class="bk-curve${low.v < 0 ? " bad" : ""}" data-bk-curve="konto" role="img" tabindex="0" aria-label="${esc(`Kontostand heute ${eur(L[0].v)}, am ${day(end.d)} voraussichtlich ${eur(end.v)}, am niedrigsten am ${day(low.d)} mit ${eur(low.v)}`)}">
        <div class="bk-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="base" d="M0,${Y(0)}H100"/><path class="area" d="${path}L100,${Y(0)}L0,${Y(0)}Z"/><path class="line" d="${path}"/></svg>
          <i class="bk-dot" style="left:0;top:${Y(L[0].v)}%"></i><i class="bk-dot" style="left:100%;top:${Y(end.v)}%"></i><u class="bk-hair" hidden></u></div>
        <figcaption><span>Heute <b class="num">${eur(L[0].v)}</b></span><span>am ${esc(day(end.d))} etwa <b class="num">${eur(end.v)}</b></span></figcaption></figure>`;
  }
  // Ein Satz zum Tempo; in den ersten Tagen und bei kleinen Abständen sagt er nichts
  function pace(t, an) {
    if (!an.running || t.day < 3 || t.day >= t.days) return "";
    if (t.by === "free" && t.diff !== null && Math.abs(t.diff) >= 5 && t.v <= t.plan) return ` Sie liegen <b class="num">${eur(Math.abs(t.diff))}</b> ${t.diff > 0 ? "unter" : "über"} dem gleichmäßigen Tempo.`;
    if (t.by === "prev") { const d = t.v - (t.prev[t.day - 1] || 0); if (Math.abs(d) >= 5) return ` Im Alltag sind es <b class="num">${eur(Math.abs(d))}</b> ${d < 0 ? "weniger" : "mehr"} als im ${month(B.shift(an.month, -1))} um diese Zeit.`; }
    return "";
  }

  // ---------- Geldfluss: links das Einkommen, rechts, wohin es ging ----------
  function flow(r) {
    const M = money(r), brief = x => (x.id && !x.more && x.id !== "save" ? B.label("out", x.id).split(/ & | und |\/| essen/)[0] : x.n);
    if (!(M.all > 0) || !M.right.length) return "";
    const H0 = [0, 44, 110, 150][M.right.length] || 190, scale = H0 / M.all;   // wenig Zeilen, niedriges Bild
    let y = 0;
    const R = M.right.map(x => { const h = Math.max(2, x.v * scale), slot = Math.max(40, h + 8), o = { ...x, h, y: y + (slot - h) / 2, top: y, slot }; y += slot; return o; }), H = Math.max(y, H0 + 8);
    let ly = (H - R.reduce((a, x) => a + x.h, 0)) / 2;
    const y0 = ly, paths = R.map(x => { const a = ly, b = x.y; ly += x.h; return `<path class="bf-${x.k}" d="M0,${a.toFixed(1)}C50,${a.toFixed(1)} 50,${b.toFixed(1)} 100,${b.toFixed(1)}V${(b + x.h).toFixed(1)}C50,${(b + x.h).toFixed(1)} 50,${(a + x.h).toFixed(1)} 0,${(a + x.h).toFixed(1)}Z"/>`; }).join("");
    const all = M.left.reduce((a, x) => a + x.v, 0) || 1, find = x => (x.id && !x.more && (r.kind === "m" || r.kind === "y") ? `${B.label("out", x.id).split(" & ")[0]} ${r.kind === "m" ? B.monthName(B.monthOf(r.from)) : r.from.slice(0, 4)}` : "");
    return `<div class="bk-flow"><p class="bk-src">${M.left.map(x => `<span>${esc(x.n)} <b class="num">${eur(x.v)}</b></span>`).join("")}</p>
      <div class="bk-river" style="height:${H.toFixed(0)}px"><div class="bk-left" style="top:${y0.toFixed(1)}px;height:${(ly - y0).toFixed(1)}px" aria-hidden="true">${M.left.map(x => `<i${x.short ? ' class="short"' : x.plain ? ' class="plain"' : ""} style="flex:${(x.v / all).toFixed(4)}"></i>`).join("")}</div>
        <svg viewBox="0 0 100 ${H.toFixed(0)}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>
        <ul>${R.map(x => { const q = find(x), in_ = `<i class="bf-${x.k}" style="height:${x.h.toFixed(1)}px" aria-hidden="true"></i>${x.id && !x.more ? B.icon(x.id) : ""}<span>${esc(brief(x))}<small class="num">${pct(x.v / M.all * 100)}</small></span><b class="num">${eur(x.v)}</b>`; return `<li style="top:${x.top.toFixed(1)}px;height:${x.slot.toFixed(1)}px">${q ? `<button type="button" data-bk="find:${esc(q)}" aria-label="${esc(x.n)}, ${eur(x.v)}: Einträge ansehen">${in_}</button>` : `<div>${in_}</div>`}</li>`; }).join("")}</ul></div></div>`;
  }

  // ---------- Karte „Rückblick“ ----------
  function sayDiff(r) {
    if (!r.was || !r.was.out) return "";
    const d = r.out - r.was.out, to = r.running ? " bis zum gleichen Tag" : "";
    return Math.abs(d) < Math.max(5, r.was.out * .02) ? `Etwa gleich viel wie ${r.before}${to}.` : `Das sind <b class="num">${eur(Math.abs(d))}</b> ${d < 0 ? "weniger" : "mehr"} als ${r.before}${to}.`;
  }
  // Die Kategorie mit der größten Veränderung – nur, wenn sie ins Gewicht fällt
  function mover(r) {
    if (!r.was || !r.was.out) return "";
    const c = r.cats.slice().sort((a, b) => Math.abs(b.v - b.was) - Math.abs(a.v - a.was))[0], d = c ? c.v - c.was : 0;
    return c && Math.abs(d) >= Math.max(20, r.was.out * .03) ? `Am stärksten verändert: ${esc(c.n)}, <b class="num">${eur(Math.abs(d))}</b> ${d < 0 ? "weniger" : "mehr"}.` : "";
  }
  const bars = (L, on, tap = true) => {
    const max = Math.max(1, ...L.map(x => x.v)), one = x => `<span class="bd-colbar"><i style="height:${Math.max(0, x.v / max * 100).toFixed(1)}%"></i></span><span>${esc(x.l)}</span><small class="num">${x.v >= 1e5 ? `${fmt(x.v / 1e3, 0)} T` : fmt(x.v, 0)}</small>`;
    return `<div class="bd-cols bk-cols" role="group" aria-label="Ausgaben im Vergleich, in Euro">${L.map(x => (tap ? `<button type="button" class="bd-col${x.k === on ? " on" : ""}" data-bk="k:${x.k}" aria-pressed="${x.k === on}" aria-label="${esc(x.t)}: ${eur(x.v)}">${one(x)}</button>` : `<div class="bd-col${x.k === on ? " on" : ""}">${one(x)}</div>`)).join("")}</div>`;
  };
  const more = (key, t, side, html) => `<details class="w-ev acc" data-keep="${key}"><summary><span class="w-ev-title">${t}<small class="muted">${side}</small></span></summary>${html}</details>`;
  function card() {
    const all = B.list();
    if (all.length < 3) return "";
    const L = periods(UI.kind), r = review(UI.kind, UI.k), full = periods("m", 7).filter(x => x.k < 0 && x.n), avg = full.length ? full.reduce((a, x) => a + x.v, 0) / full.length : 0, older = span(UI.kind, UI.k - 1).to >= r.first;
    const s0 = r.shops[0], b0 = r.big[0], line = (n, v, small = "") => `<li><span>${n}${small ? `<small class="muted">${small}</small>` : ""}</span><b class="num">${v}</b></li>`;
    return `<article class="card" id="bdMonate" data-fold="bdMonate"><div class="card-head"><h2 class="card-title">Rückblick</h2><span class="muted small">${avg ? `im Schnitt ${eur(avg)} im Monat` : "Woche, Monat, Jahr"}</span></div>
      <div class="seg bk-seg" role="group" aria-label="Zeitraum">${Object.entries(KINDS).map(([k, n]) => `<button type="button" data-bk="kind:${k}" aria-pressed="${k === UI.kind}">${n}</button>`).join("")}</div>
      <div class="bk-head"><div class="pf-total"><span>${esc(r.title)}</span><b class="num">${eur(r.out)}</b><p>${r.n ? [sayDiff(r), mover(r)].filter(Boolean).join(" ") || `Im Schnitt <b class="num">${eur(r.out / Math.max(1, r.days))}</b> am Tag.` : "Keine Einträge in diesem Zeitraum."}</p></div>
        <div class="bk-nav"><button type="button" class="mia-ico" data-bk="step:-1" aria-label="Zeitraum davor"${older ? "" : " disabled"}>‹</button><button type="button" class="mia-ico" data-bk="step:1" aria-label="Zeitraum danach"${UI.k < 0 ? "" : " disabled"}>›</button></div></div>
      ${L.length > 1 ? bars(L, UI.k) : ""}
      ${r.n ? `<h3>Wohin das Geld geflossen ist</h3>${flow(r)}
      <div class="w-evs">${s0 ? more("bkShops", "Geschäfte", `${esc(s0.name)}, ${mal(s0.n)}, ${eur(s0.v)}`, `<ul class="bk-list">${r.shops.slice(0, 6).map(g => line(esc(g.name), eur(g.v), g.n > 1 ? `${mal(g.n)}, im Schnitt ${eur(g.v / g.n)}` : mal(1))).join("")}</ul>`) : ""}
        ${b0 ? more("bkBig", "Größte Ausgaben", `${esc(b0.n || B.label("out", b0.c))}, ${eur(b0.a)}`, `<ul class="bk-list">${r.big.map(e => line(esc(e.n || B.label("out", e.c)), eur(e.a), `${esc(day(e.d))}, ${esc(B.label("out", e.c))}`)).join("")}</ul>`) : ""}
        ${r.days >= 5 ? more("bkQuiet", "Tage ohne Ausgaben", `${r.quiet} von ${r.days}`, `<p>${r.streak.n > 1 ? `Die längste Serie dauerte ${words(r.streak.n, "Tag", "Tage")}, vom ${esc(day(r.streak.from))} bis ${esc(day(r.streak.to))}. ` : ""}${r.top ? `Der teuerste Tag war der ${esc(day(r.top.d))} mit ${eur(r.top.v)}. ` : ""}Fixkosten zählen hier nicht mit.</p>`) : ""}
        ${r.taxN ? more("bkTax", "Für die Steuer gemerkt", `${words(r.taxN, "Beleg", "Belege")}, ${eur(r.tax)}`, `<ul class="bk-list">${r.list.filter(e => e.x).slice(0, 12).map(e => line(esc(e.n || B.label(e.t, e.c)), eur(B.val(e), 2), esc(day(e.d)))).join("")}</ul><p class="btn-row"><button type="button" class="btn ghost" data-bk="find:absetzbar${r.kind === "y" ? ` ${r.from.slice(0, 4)}` : ""}">Einträge und Excel-Datei</button></p><p class="hint">Arbeitsmittel und Fortbildung zählen erst, soweit sie zusammen über der Pauschale von 132 € im Jahr liegen. Kirchenbeitrag und Spenden werden meist von selbst gemeldet (<a href="https://www.arbeiterkammer.at/10steuertipps" target="_blank" rel="noopener noreferrer">Arbeiterkammer</a>).</p>`) : ""}</div>
      ${(UI.kind === "m" || UI.kind === "y") && r.n >= 8 ? `<div class="btn-row"><button type="button" class="btn ghost" data-bk="story:${UI.kind}:${UI.k}">${UI.kind === "y" ? `${r.title} zum Durchblättern` : "Zum Durchblättern"}</button></div>` : ""}` : ""}</article>`;
  }

  // ---------- Rückblick zum Wischen ----------
  const slide = (ic, l, v, p, extra = "") => `<section class="bk-slide"><span class="bk-ic">${ic}</span><p class="bk-l">${l}</p><p class="bk-v">${v}</p><p class="bk-p">${p}</p>${extra}</section>`;
  const SUN = '<svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.6"/><path d="M12 4.4v1.8M12 17.8v1.8M4.4 12h1.8M17.8 12h1.8M6.6 6.6l1.3 1.3M16.1 16.1l1.3 1.3M17.4 6.6l-1.3 1.3M7.9 16.1l-1.3 1.3"/></svg>';
  const FLAG = '<svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 20V4.6M6 5.4h11.4l-2.2 3.8 2.2 3.8H6"/></svg>';
  const BOOK = '<svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7.2C10 5.6 7.4 5 4.4 5.2v12.6c3-.2 5.6.4 7.6 2 2-1.6 4.6-2.2 7.6-2V5.2c-3-.2-5.6.4-7.6 2zM12 7.2v12.6"/></svg>';
  function slides(kind, k) {
    const r = review(kind, k), y = kind === "y", out = [], name = y ? r.from.slice(0, 4) : month(B.monthOf(r.from)), after = y ? String(+name + 1) : month(B.shift(B.monthOf(r.from), 1)), T = r.cats.filter(c => c.v > 0), all = T.reduce((a, c) => a + c.v, 0);
    const months = y ? Array.from({ length: 12 }, (_, i) => `${name}-${pad(i + 1)}`).filter(m => B.dueIn(m, 31) >= r.first && `${m}-01` <= r.end).map(m => { const s = sumUp(r.list, `${m}-01`, B.dueIn(m, 31)); return { k: m, v: s.out, n: s.n, l: at(`${m}-15`).toLocaleDateString("de-AT", { month: "short" }).slice(0, 1), t: B.monthName(m) }; }) : [];
    // 1. Die Summe
    out.push(slide(BOOK, y ? `Ihr Jahr ${name}` : `Ihr ${name}`, eur(r.out), y && months.length > 1 ? `Im Schnitt <b class="num">${eur(r.out / months.length)}</b> im Monat, über ${words(months.length, "Monat", "Monate")}.` : sayDiff(r) || `Im Schnitt <b class="num">${eur(r.out / Math.max(1, r.days))}</b> am Tag.`, y ? (months.length > 1 ? bars(months, "", false) : "") : (l => (l.length > 1 ? bars(l, k, false) : ""))(periods("m"))));
    // 2. Teuerster und günstigster Monat
    const M = months.filter(m => m.n >= 4).sort((a, b) => b.v - a.v);
    if (M.length > 2) out.push(slide(B.icon("kapital", "in"), "Teuerster Monat", esc(month(M[0].k)), `<b class="num">${eur(M[0].v)}</b> sind da zusammengekommen. Am günstigsten war ${esc(month(M[M.length - 1].k))} mit <b class="num">${eur(M[M.length - 1].v)}</b>.`));
    // 3. Wofür
    if (T.length) out.push(slide(B.icon(T[0].id), "Wofür am meisten", esc(short(T[0])), `<b class="num">${eur(T[0].v)}</b>, das sind ${pct(T[0].v / all * 100)} aller Ausgaben.`, `<ul class="bk-top">${T.slice(0, 4).map(c => `<li>${B.icon(c.id)}<span>${esc(short(c))}</span><i style="width:${(c.v / T[0].v * 100).toFixed(1)}%"></i><b class="num">${eur(c.v)}</b></li>`).join("")}</ul>`));
    // 4. Das Geschäft mit den meisten Besuchen
    const S = r.shops.slice().sort((a, b) => b.n - a.n || b.v - a.v)[0];
    if (S && S.n > 2) out.push(slide(B.icon("shop"), "Am öftesten", esc(S.name), `${mal(S.n)}, zusammen <b class="num">${eur(S.v)}</b>. Im Schnitt <b class="num">${eur(S.v / S.n)}</b> je Einkauf.`));
    // 5. Abos im Jahr
    const abo = B.fixed().filter(f => f.t === "out" && f.c === "abo").reduce((a, f) => a + f.monthly, 0);
    if (y && abo >= 5) out.push(slide(B.icon("abo"), "Abos und Handy", `${eur(abo * 12)}`, `So viel kosten sie zusammen in einem Jahr, <b class="num">${eur(abo)}</b> im Monat. Ist eines dabei, das Sie kaum nutzen?`, `<div class="btn-row"><button type="button" class="btn ghost" data-bk="fix">Abos ansehen</button></div>`));
    // 6. Tage ohne Ausgaben als Punkte
    if (r.days >= 10 && r.quiet) { const dots = []; if (!y) for (let d = r.start; d <= r.end; d = B.plusDays(d, 1)) dots.push(`<i${(r.day[d] || 0) > 0 ? "" : ' class="free"'}></i>`); out.push(slide(SUN, "Ohne Ausgaben", words(r.quiet, "Tag", "Tage"), `${r.streak.n > 1 ? `Die längste Serie: ${r.streak.n} Tage, vom ${esc(day(r.streak.from))} bis ${esc(day(r.streak.to))}. ` : ""}Fixkosten zählen nicht mit.`, dots.length ? `<div class="bk-dots" aria-hidden="true">${dots.join("")}</div>` : "")); }
    // 7. Geblieben
    if (r.in > 0) { const rest = r.in - r.out, share = rest / r.in * 100; out.push(rest >= 0 ? slide(B.icon("save"), r.running ? "Bisher geblieben" : "Geblieben", eur(rest), `Das sind ${pct(share)} der Einnahmen.${r.save > 0 ? ` Davon haben Sie <b class="num">${eur(r.save)}</b> gleich gespart.` : ""}`) : slide(B.icon("save"), "Mehr hinaus als herein", eur(-rest), "Das kommt vor, zum Beispiel bei einer größeren Anschaffung. Wichtig ist nur, dass es nicht zur Regel wird.")); }
    // 8. Ein Vorschlag für danach
    const an = B.analyze(y ? undefined : B.monthOf(r.from)), F = an.flags.find(f => B.CATS[f.id] && f.id !== "wohnen" && f.id !== "save"), sg = F && !B.limits()[F.id] ? B.suggestLimit(F.id, an) : null, G = B.goals().find(g => !g.done && g.need);
    out.push(sg ? slide(FLAG, `Für ${after}`, esc(short(B.CATS[F.id])), `Hier war es zuletzt am meisten über dem Üblichen. Ein Limit von <b class="num">${eur(sg.v)}</b> im Monat hilft, ohne zu verzichten.`, `<div class="btn-row"><button type="button" class="btn" data-bk="limit:${F.id}:${sg.v}">Limit setzen</button></div>`)
      : G ? slide(FLAG, `Für ${after}`, esc(G.n), `<b class="num">${eur(Math.ceil(G.need))}</b> im Monat, dann ist das Ziel bis ${esc(B.monthName(G.by))} erreicht.`)
        : slide(FLAG, `Für ${after}`, "Weiter so", B.goals().length ? "Alles im Rahmen. Mehr braucht es nicht." : "Alles im Rahmen. Wenn Sie mögen, geben Sie dem, was übrig bleibt, ein Ziel.", B.goals().length ? "" : `<div class="btn-row"><button type="button" class="btn ghost" data-bk="goals">Sparziel anlegen</button></div>`));
    return { t: y ? `Ihr Jahr ${name}` : `Ihr ${name}`, id: y ? name : B.monthOf(r.from), out };
  }
  function story(kind, k) {
    const S = slides(kind, k);
    const seen = store.get(SEEN, []);
    store.set(SEEN, [...(Array.isArray(seen) ? seen : []).filter(x => x !== S.id), S.id].slice(-20));
    openDrawer(S.t, `<div class="bk-story" data-bk-story tabindex="0" role="group" aria-label="${esc(S.t)}, ${S.out.length} Karten zum Wischen">${S.out.join("")}</div>
      <div class="bk-steps"><button type="button" class="mia-ico" data-bk="turn:-1" aria-label="Karte davor" disabled>‹</button><span aria-hidden="true">${S.out.map((_, i) => `<i${i ? "" : ' class="on"'}></i>`).join("")}</span><button type="button" class="mia-ico" data-bk="turn:1" aria-label="Nächste Karte">›</button></div>`);
  }
  const strip = () => document.querySelector("[data-bk-story]"), here = el => Math.round(el.scrollLeft / Math.max(1, el.firstElementChild.offsetWidth + 12));
  function mark() { const el = strip(); if (!el) return; const i = here(el), n = el.children.length; document.querySelectorAll(".bk-steps i").forEach((d, k) => d.classList.toggle("on", k === i)); const [a, b] = document.querySelectorAll(".bk-steps button"); a.disabled = i <= 0; b.disabled = i >= n - 1; }
  function turn(by) { const el = strip(); if (!el) return; const x = el.children[Math.max(0, Math.min(el.children.length - 1, here(el) + by))]; el.scrollTo({ left: x.offsetLeft - el.children[0].offsetLeft, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
  // Zeile auf der Startseite: das Jahr von 27. Dezember bis Mitte Jänner, sonst der letzte Monat in der ersten Woche – bis man sie geöffnet hat
  function teaser() {
    const now = B.today(), dm = now.slice(5), seen = store.get(SEEN, []), was = id => Array.isArray(seen) && seen.includes(id), all = B.list(), y = dm >= "12-27" ? 0 : dm <= "01-14" ? -1 : null;
    if (y !== null) { const s = span("y", y), id = s.from.slice(0, 4), l = all.filter(e => e.d >= s.from && e.d <= s.to); if (!was(id) && l.length >= 20 && new Set(l.map(e => B.monthOf(e.d))).size > 1) return { t: `Ihr Jahr ${id} im Rückblick`, go: `story:y:${y}` }; }
    if (+now.slice(8) <= 7) { const id = B.shift(B.monthOf(now), -1); if (!was(id) && all.filter(e => B.monthOf(e.d) === id).length >= 8) return { t: `Ihr ${month(id)} im Rückblick`, go: "story:m:-1" }; }
    return null;
  }

  // ---------- Bedienung ----------
  // Werte je Tag: Finger oder Maus über der Linie, mit der Tastatur die Pfeiltasten
  const tip = (head, rows) => `<div class="tip-head">${esc(head)}</div>${rows.filter(Boolean).map(r => `<div class="tip-row">${r}</div>`).join("")}`;
  function look(fig, x) {
    const T = TIP[fig.dataset.bkCurve], box = fig.querySelector(".bk-plot").getBoundingClientRect(), hair = fig.querySelector(".bk-hair");
    if (!T || !box.width) return;
    const i = Math.max(1, Math.min(T.n, x === null ? +fig.dataset.i || T.at : T.to((x - box.left) / box.width)));
    let el = fig.querySelector(".viz-tip");
    if (!el) { el = document.createElement("div"); el.className = "viz-tip"; fig.append(el); }
    fig.dataset.i = i; el.innerHTML = tie(T.html(i)); el.hidden = hair.hidden = false; hair.style.left = `${T.x(i)}%`;
    const w = el.offsetWidth, px = T.x(i) / 100 * box.width;
    el.style.left = `${px + 12 + w > box.width ? Math.max(0, px - w - 12) : px + 12}px`; el.style.top = "0px";
  }
  const unlook = fig => { const t = fig && fig.querySelector(".viz-tip"); if (t) t.hidden = true; const h = fig && fig.querySelector(".bk-hair"); if (h) h.hidden = true; };
  const fig = e => (e.target.closest ? e.target.closest("[data-bk-curve]") : null);
  document.addEventListener("pointermove", e => { const f = fig(e); if (f) look(f, e.clientX); });
  document.addEventListener("pointerdown", e => { const f = fig(e); document.querySelectorAll("[data-bk-curve]").forEach(x => { if (x !== f) unlook(x); }); if (f) look(f, e.clientX); });
  document.addEventListener("pointerout", e => { const f = fig(e); if (f && e.pointerType === "mouse" && !f.contains(e.relatedTarget)) unlook(f); });
  document.addEventListener("focusout", e => { const f = fig(e); if (f) unlook(f); });
  document.addEventListener("keydown", e => {
    const f = fig(e), by = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (f && by && TIP[f.dataset.bkCurve]) { f.dataset.i = (+f.dataset.i || TIP[f.dataset.bkCurve].at) + by; look(f, null); e.preventDefault(); }
    else if (by && strip() && strip().contains(e.target)) { turn(by); e.preventDefault(); }
  });
  document.addEventListener("scroll", e => { if (e.target.matches && e.target.matches("[data-bk-story]")) mark(); }, true);
  // Neu zeichnen und den Finger auf dem gedrückten Knopf lassen (aufgeklappte Zeilen bleiben offen)
  const again = d => { window.dispatchEvent(new CustomEvent("dtd:budget-draw")); const n = document.querySelector(`#bdMonate [data-bk="${d}"]`); if (n && !n.disabled) n.focus({ preventScroll: true }); };
  const jump = id => { closeDrawer(); location.hash = id; };
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-bk]");
    if (!b) return;
    const [a, x, z] = b.dataset.bk.split(":");
    if (a === "kind") { UI.kind = x; UI.k = 0; return again(b.dataset.bk); }
    if (a === "k") { UI.k = +x; return again(b.dataset.bk); }
    if (a === "step") { UI.k = Math.min(0, UI.k + +x); return again(b.dataset.bk); }
    if (a === "find") return window.DTD.budgetList.show(b.dataset.bk.slice(5));
    if (a === "story") return story(x, +z);
    if (a === "turn") return turn(+x);
    if (a === "fix") return jump("bdFix");
    if (a === "goals") return jump("bdZiele");
    if (a === "limit" && B.setLimit(x, +z)) { b.disabled = true; b.textContent = "Limit gesetzt"; toast("Limit gesetzt", `${B.label("out", x)}: ${eur(+z)} im Monat`, 2600); }
  });
  window.DTD.budgetLook = { card, curve, forecast, pace, review, periods, money, span, story, teaser, slides };
})();

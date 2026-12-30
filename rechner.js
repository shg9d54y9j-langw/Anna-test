// ---------- Rechner: Nettovermögen und sechs kleine Rechner ----------
// Alles bleibt nur in diesem Browser (localStorage dtd-net und dtd-rechner): in der Sicherungsdatei enthalten, nicht im Abgleich.
// Depotwert, Ausgaben, freier Betrag, Kurse, Wechselkurse und das Urteil des Planers kommen aus den anderen Bereichen; hier wird nur
// gerechnet. Jeder Rechner zeigt eine große Zahl, wenige Zeilen dazu und einen Satz, was das bedeutet.
(() => {
  const KEY = "dtd-net", KEY_R = "dtd-rechner", KEST = 0.275;
  const fin = Number.isFinite, num = parseNum;
  const eur = (v, d = 0) => (fin(v) ? `${v < 0 ? "−" : ""}${fmt(Math.abs(v), d)}\u00a0€` : "–");
  const auto = v => eur(v, fin(v) && Math.abs(v) < 1000 && Math.abs(v - Math.round(v)) > 0.004 ? 2 : 0);   // kleine Beträge mit Cent
  const pct = (v, d = 1) => `${fmt(v, d)}\u00a0%`;
  const show = v => (fin(v) ? v.toLocaleString("de-DE", { maximumFractionDigits: 4, useGrouping: Math.abs(v) >= 1000 }) : "");
  const pad = n => String(n).padStart(2, "0");
  const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const monthName = (m, o = { month: "long", year: "numeric" }) => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 15).toLocaleDateString("de-AT", o);
  const nums = rows => `<div class="pf-nums">${rows.filter(Boolean).map(([l, v]) => `<div><span>${l}</span> <span class="num">${v}</span></div>`).join("")}</div>`;
  const total = (label, val, p = "", cls = "") => `<div class="pf-total"><span>${label}</span><b class="num ${cls}">${val}</b>${p ? `<p>${p}</p>` : ""}</div>`;
  const plural = (n, one, many) => `${fmt(n, 0)} ${n === 1 ? one : many}`;

  // ---------- Nettovermögen ----------
  const KINDS = {
    konto: { n: "Girokonto", g: "cash" }, spar: { n: "Tagesgeld, Sparbuch", g: "cash" },
    etf: { n: "Anderes Depot, Krypto", g: "invest" },
    vorsorge: { n: "Vorsorge, Versicherung", g: "fixed" }, immo: { n: "Immobilie", g: "fixed" }, sache: { n: "Auto, Wertsachen", g: "fixed" },
    kredit: { n: "Kredit, Schulden", g: "debt" },
  };
  const GROUP = { cash: "Verfügbar", invest: "Angelegt", fixed: "Gebunden" };
  let seq = 0;
  const cleanItem = e => {
    if (!e || typeof e !== "object" || !KINDS[e.k] || !fin(e.a) || e.a < 0 || e.a > 1e10) return null;
    const n = String(e.n || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
    return { id: /^n[a-z0-9]{4,20}$/.test(e.id) ? e.id : `n${Date.now().toString(36)}${(seq++ % 1296).toString(36).padStart(2, "0")}`, k: e.k, n: n || KINDS[e.k].n, a: Math.round(e.a * 100) / 100, t: /^\d{4}-\d{2}-\d{2}$/.test(e.t || "") ? e.t : "" };
  };
  function read() {
    const o = store.get(KEY, null) || {}, hist = {};
    if (o.hist && typeof o.hist === "object") for (const [m, v] of Object.entries(o.hist)) if (/^\d{4}-\d{2}$/.test(m) && fin(v)) hist[m] = v;
    return { v: 1, items: (Array.isArray(o.items) ? o.items : []).map(cleanItem).filter(Boolean).slice(0, 60), hist, spend: fin(o.spend) && o.spend > 0 ? o.spend : null };
  }
  const write = (db, tell = true) => { store.set(KEY, db); if (tell) window.dispatchEvent(new CustomEvent("dtd:net")); };
  const earlier = () => Object.keys(read().hist).some(m => m < thisMonth());
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  /** Neuer Posten. old: Es gab ihn schon früher – dann zählt er auch in den gemerkten Monaten, sonst sähe das Eintragen wie ein Gewinn aus. */
  function addItem(e, old = false) {
    const x = cleanItem({ ...e, id: "", t: today() }), db = read();
    if (!x || db.items.length >= 60) return null;
    const v = KINDS[x.k].g === "debt" ? -x.a : x.a, hist = old ? Object.fromEntries(Object.entries(db.hist).map(([m, a]) => [m, m < thisMonth() ? a + v : a])) : db.hist;
    write({ ...db, items: [...db.items, x], hist });
    remember();
    return x;
  }
  function setItem(id, a) { const db = read(), x = db.items.find(i => i.id === id); if (!x || !fin(a) || a < 0) return false; write({ ...db, items: db.items.map(i => (i.id === id ? { ...i, a: Math.round(a * 100) / 100, t: today() } : i)) }); remember(); return true; }
  function dropItem(id) { const db = read(), n = db.items.filter(i => i.id !== id); if (n.length === db.items.length) return false; write({ ...db, items: n }); remember(); return true; }
  const depotValue = () => { const s = window.DTD.pfSnapshot ? window.DTD.pfSnapshot() : null; return s && s.value > 0 ? s.value : null; };
  const depotCount = () => (window.DTD.portfolioCount ? window.DTD.portfolioCount() : 0);
  /** Ausgaben im Monat: Schnitt der letzten vollen Monate aus dem Haushaltsbuch, sonst der selbst eingetragene Wert. */
  function spending() {
    const B = window.DTD.budget, full = B ? B.history(4).filter(h => h.m !== B.thisMonth() && h.n >= 4 && h.out > 0).slice(-3) : [];
    if (full.length) return { v: full.reduce((a, h) => a + h.out, 0) / full.length, src: "budget", n: full.length };
    const own = read().spend;
    if (own) return { v: own, src: "own" };
    const an = B ? B.analyze() : null;
    return an && an.pace > 0 ? { v: an.pace, src: "pace" } : null;
  }
  /** Alles zusammen: Gruppen, Summe, Reserve in Monaten, Verlauf. */
  function net() {
    const db = read(), depot = depotValue(), g = { cash: 0, invest: depot || 0, fixed: 0, debt: 0 };
    for (const i of db.items) g[KINDS[i.k].g] += i.a;
    const sum = g.cash + g.invest + g.fixed - g.debt, s = spending(), m = thisMonth(), wait = depotCount() > 0 && depot === null;   // Kurse noch nicht da
    return { items: db.items, depot, wait, groups: g, sum, spend: s, months: s && g.cash > 0 ? g.cash / s.v : null, empty: !db.items.length && !depotCount(), own: db.items.length > 0,
      hist: Object.entries({ ...db.hist, ...(db.items.length && !wait ? { [m]: sum } : {}) }).sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
  }
  // Stand des Monats merken (letzter Wert zählt), sobald eigene Posten da sind
  function remember() {
    const n = net(), db = read(), m = thisMonth();
    if (!n.own || n.wait || Math.abs((db.hist[m] ?? NaN) - n.sum) < 0.5) return;
    write({ ...db, hist: { ...Object.fromEntries(Object.entries(db.hist).slice(-119)), [m]: Math.round(n.sum) } }, false);
  }
  const reserveText = n => {
    if (!n.spend) return `<p class="small">Wie lange Ihre Reserve reicht, steht hier, sobald der <a href="#budget">Haushalt</a> einen vollen Monat kennt. Oder gleich: <button type="button" class="link-btn" data-net-spend>Ausgaben im Monat eintragen</button></p>`;
    const src = n.spend.src === "budget" ? "laut Haushaltsbuch" : n.spend.src === "own" ? "wie von Ihnen eingetragen" : "hochgerechnet aus diesem Monat";
    if (n.months === null) return `<p class="small"><b>Noch keine Reserve eingetragen.</b> Bei ${eur(n.spend.v)} Ausgaben im Monat (${src}) wären drei Monate ${eur(n.spend.v * 3)}.</p>`;
    const need = n.spend.v * 3 - n.groups.cash;
    return `<p class="small"><b>Reserve reicht ${fmt(n.months, n.months < 10 ? 1 : 0)} Monate.</b> Gerechnet mit ${eur(n.spend.v)} Ausgaben im Monat (${src}). ${need > 0 ? `Bis zur Faustregel von drei Monaten fehlen ${eur(need)}${n.groups.invest > need ? ", erst danach weiter in Aktien" : ""}.` : n.months > 8 ? "Das ist mehr als die üblichen drei bis sechs Monate. Der Rest könnte breit gestreut arbeiten." : "Damit liegen Sie in der Faustregel von drei bis sechs Monaten."}</p>`;
  };
  function netBody() {
    const n = net();
    if (n.empty) return `<p>Konten, Depots, Immobilie, Kredite: Tragen Sie einmal ein, was da ist. Dann sehen Sie Ihr Vermögen auf einen Blick, wie es Monat für Monat wächst und wie lange die Reserve reicht.</p>${netForm(true)}`;
    const G = Object.keys(GROUP).filter(k => n.groups[k] > 0), all = G.reduce((a, k) => a + n.groups[k], 0), prev = n.hist.filter(([m]) => m < thisMonth()).slice(-1)[0], diff = prev ? n.sum - prev[1] : null;
    const p = [diff !== null && Math.abs(diff) >= 1 ? `<b class="num ${diff < 0 ? "down" : "up"}">${diff < 0 ? "−" : "+"}${eur(Math.abs(diff))}</b> seit ${monthName(prev[0], { month: "long" })}` : "", n.groups.debt > 0 ? `nach ${eur(n.groups.debt)} Schulden` : ""].filter(Boolean).join(", ");
    const bar = G.length > 1 ? `<div class="bd-flow" role="img" aria-label="${G.map(k => `${GROUP[k]} ${eur(n.groups[k])}`).join(", ")}">${G.map(k => `<span class="nv-${k}" style="width:${(n.groups[k] / all * 100).toFixed(2)}%"></span>`).join("")}</div>
      <ul class="bd-keys nv-keys">${G.map(k => `<li><i class="nv-${k}" aria-hidden="true"></i><span>${GROUP[k]}</span><b class="num">${eur(n.groups[k])}</b></li>`).join("")}</ul>` : "";
    const row = i => `<details class="bd-goal" data-keep="nw-${esc(i.id)}"><summary><span class="bd-cat-n"><b>${esc(i.n)}</b>${i.n !== KINDS[i.k].n ? `<small class="muted">${KINDS[i.k].n}</small>` : ""}</span><b class="num${i.k === "kredit" ? " down" : ""}">${i.k === "kredit" ? "−" : ""}${eur(i.a)}</b></summary>
      <form class="bd-edit" data-net-set="${esc(i.id)}" autocomplete="off"><label>${i.k === "kredit" ? "Noch offen in €" : "Stand heute in €"}<input type="text" inputmode="decimal" name="a" value="${show(i.a)}"></label><button type="submit" class="btn">Speichern</button><button type="button" class="btn ghost" data-net-del="${esc(i.id)}">Löschen</button></form></details>`;
    const dep = n.wait ? `<a class="nv-dep" href="#portfolio"><span class="bd-cat-n"><b>Ihr Depot</b><small class="muted">Kurse laden noch</small></span><b class="num">…</b></a>`
      : n.depot !== null ? `<a class="nv-dep" href="#portfolio"><span class="bd-cat-n"><b>Ihr Depot</b><small class="muted">rechnet sich von selbst</small></span><b class="num">${eur(n.depot)}</b></a>` : "";
    return `${total("Das gehört Ihnen", n.wait ? "…" : eur(n.sum), p, n.sum < 0 ? "down" : "")}${bar}
      ${n.hist.length >= 2 ? `<div class="chart-host" id="nwHist"></div>` : ""}
      ${reserveText(n)}<div class="bd-cats nv-list">${dep}${[...n.items].sort((a, b) => (a.k === "kredit") - (b.k === "kredit") || b.a - a.a).map(row).join("")}</div>${netForm(!n.own)}`;
  }
  const netForm = open => `<details class="scr-more" data-keep="nwNeu"${open ? " open" : ""}><summary>Konto oder Posten eintragen</summary><div><form class="bd-new nv-new" id="nwForm" autocomplete="off">
      <label>Was?<select id="nwK">${Object.entries(KINDS).map(([k, x]) => `<option value="${k}">${x.n}</option>`).join("")}</select></label>
      <label>Name (frei)<input id="nwN" type="text" maxlength="40" placeholder="z. B. Erste Bank"></label>
      <label>Betrag in €<input id="nwA" type="text" inputmode="decimal" placeholder="1.200"></label>
      <button type="submit" class="btn">Eintragen</button>${earlier() ? `<label class="nv-old"><input type="checkbox" id="nwOld" checked> Hatte ich schon vorher (zählt auch für frühere Monate)</label>` : ""}</form></div></details>`;
  function drawHist() {
    const host = $("nwHist");
    if (!host || !host.clientWidth) return;
    const h = net().hist.slice(-24), V = h.map(x => x[1]), W = Math.max(240, host.clientWidth), H = 130, m = { l: 8, r: 8, t: 26, b: 22 }, lo = Math.min(...V), hi = Math.max(...V), pd = (hi - lo) * 0.12 || Math.abs(hi) * 0.05 || 1;
    const X = i => m.l + i / (h.length - 1) * (W - m.l - m.r), Y = v => m.t + (hi + pd - v) / (hi - lo + pd * 2) * (H - m.t - m.b), line = V.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(""), n = h.length - 1, short = x => monthName(x, { month: "short", year: "2-digit" });
    host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="Nettovermögen von ${monthName(h[0][0])} bis ${monthName(h[n][0])}: ${eur(V[0])} bis ${eur(V[n])}">
      <line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}"/><path d="${line}" fill="none" stroke="${PAL.series1}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${n < 13 ? V.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3" fill="${PAL.series1}"/>`).join("") : ""}<circle id="nwDot" cx="${X(n)}" cy="${Y(V[n])}" r="4.5" fill="${PAL.series1}" stroke="${PAL.surface}" stroke-width="2"/>
      <text class="tick" x="${m.l}" y="${H - 5}">${short(h[0][0])}</text><text class="tick" x="${W - m.r}" y="${H - 5}" text-anchor="end">${short(h[n][0])}</text><text class="dlabel" id="nwLab" x="${W - m.r}" y="14" text-anchor="end">${short(h[n][0])}: ${eur(V[n])}</text>
      <rect class="hit" x="0" y="0" width="${W}" height="${H - m.b}" fill="transparent" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${n}" aria-valuetext="${monthName(h[n][0])}: ${eur(V[n])}" aria-label="Monat wählen (Pfeiltasten)"/></svg>`;
    const hit = host.querySelector(".hit"); let at = n;
    const go = i => { at = Math.max(0, Math.min(n, i)); const t = `${short(h[at][0])}: ${eur(V[at])}`, l = $("nwLab"); $("nwDot").setAttribute("cx", X(at)); $("nwDot").setAttribute("cy", Y(V[at])); l.textContent = t; hit.setAttribute("aria-valuenow", at); hit.setAttribute("aria-valuetext", t); };
    hit.addEventListener("pointermove", e => go(Math.round((e.offsetX - m.l) / (W - m.l - m.r) * n)));
    hit.addEventListener("pointerdown", e => go(Math.round((e.offsetX - m.l) / (W - m.l - m.r) * n)));
    hit.addEventListener("pointerleave", () => go(n));
    hit.addEventListener("keydown", e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); go(at + d); } });
  }

  // ---------- Rechenkerne (ohne Anzeige, auch für Mia und die Tests) ----------
  /** Kredit mit gleichbleibender Monatsrate; extra = zusätzliche Tilgung im Monat. */
  function loan(sum, rate, years, extra = 0) {
    const n = Math.round(years * 12), i = rate / 1200;
    if (!(sum > 0) || !(n > 0) || !(rate >= 0)) return null;
    const a = i ? sum * i / (1 - (1 + i) ** -n) : sum / n;
    const run = pay => { let rest = sum, zins = 0, k = 0; while (rest > 0.005 && k < 1200) { const z = rest * i; zins += z; rest = rest + z - Math.min(pay, rest + z); k++; } return { months: k, interest: zins }; };
    const base = run(a), more = extra > 0 ? run(a + extra) : null;
    return { pay: a, months: n, interest: base.interest, total: sum + base.interest, ...(more ? { extra: { months: more.months, sooner: n - more.months, interest: more.interest, saved: base.interest - more.interest } } : {}) };
  }
  /** Verkauf in Österreich: Erlös, Gewinn, KESt (Gewinne des Jahres zählen mit) und was bleibt. year = Saldo aus Gewinnen und Verlusten heuer. */
  function sell(qty, price, avg, fee = 0, year = null) {
    if (!(qty > 0) || !(price > 0) || !(avg > 0)) return null;
    const gross = qty * price, gain = qty * (price - avg), before = year === null ? 0 : year, tax = KEST * (Math.max(0, before + gain) - Math.max(0, before));
    return { gross, gain, pct: (price / avg - 1) * 100, tax, net: gross - fee - tax, fee };   // tax < 0: der Verlust holt schon gezahlte Steuer zurück
  }
  /** Nachkauf: neuer Durchschnitt und wie weit es bis zum Nullpunkt ist. */
  function average(qty, avg, add, price) {
    if (!(qty > 0) || !(avg > 0) || !(add > 0) || !(price > 0)) return null;
    const q = add / price, a = (qty * avg + add) / (qty + q);
    return { qty: qty + q, more: q, avg: a, toZero: (a / price - 1) * 100, wasZero: (avg / price - 1) * 100 };
  }
  // Was Österreich von einer Dividende übrig lässt: Quellensteuer des Landes, höchstens 15 % davon rechnet die KESt an (Doppelbesteuerungsabkommen)
  const WHT = { US: 15, DE: 26.375, CH: 35 };
  const divNet = cc => (WHT[cc] === undefined ? null : 1 - WHT[cc] / 100 - (KEST - Math.min(15, WHT[cc]) / 100));
  const landOf = sym => { const s = (/\.([A-Z]+)$/.exec(sym) || [])[1] || ""; return s === "DE" ? "DE" : ["ZU", "SW"].includes(s) ? "CH" : s.length <= 1 ? "US" : s === "VI" ? "AT" : null; };
  function dividends(yields = {}) {
    const S = window.DTD.shared, P = window.DTD.pfSnapshot ? window.DTD.pfSnapshot() : { rows: [] }, fund = S.get("fund"), rows = [];
    for (const r of P.rows) {
      if (!r.eur) continue;
      const f = fund && fund.items ? fund.items[r.sym] : null, data = f && fin(f.div) ? f.div : null, y = fin(yields[r.sym]) ? yields[r.sym] : data, cc = (f && f.cty) || (r.x && r.x.cc) || landOf(r.sym), k = cc === "AT" ? 1 - KEST : divNet(cc);
      rows.push({ sym: r.sym, name: r.name, value: r.eur.value, y, own: fin(yields[r.sym]), data, known: !!f, cc, gross: fin(y) ? r.eur.value * y / 100 : null, net: fin(y) && k !== null ? r.eur.value * y / 100 * k : null, keep: k });
    }
    rows.sort((a, b) => (b.gross ?? -1) - (a.gross ?? -1) || b.value - a.value);
    const G = rows.filter(r => r.gross !== null), N = G.filter(r => r.net !== null || r.gross === 0);
    return { rows, gross: G.reduce((a, r) => a + r.gross, 0), net: N.reduce((a, r) => a + (r.net || 0), 0), sure: N.length === G.length, value: rows.reduce((a, r) => a + r.value, 0), missing: rows.filter(r => r.y === null && !r.known).length };
  }
  const rateOf = cur => (cur === "EUR" ? 1 : window.DTD.pfRateOn ? window.DTD.pfRateOn(cur, null) : null);
  const convert = (v, from, to) => { const a = rateOf(from), b = rateOf(to); return fin(v) && a > 0 && b > 0 ? v / a * b : null; };
  /** Reale Rendite im Jahr nach laufenden Kosten, aus den Annahmen des Sparplans. */
  function realReturn() { const p = window.DTD.sparplanGet ? window.DTD.sparplanGet() : {}, r = fin(p.ret) ? p.ret : 7, i = fin(p.infl) ? p.infl : 2, t = fin(p.ter) ? p.ter : 0.2; return { v: (1 + r / 100) * (1 - t / 100) / (1 + i / 100) - 1, ret: r, infl: i }; }

  // ---------- Die sechs Rechner ----------
  const st = store.get(KEY_R, {}) || {};
  // Zahlen aus älteren Sicherungen können als Text gespeichert sein („1.200“); „n“ ist die freie Bezeichnung
  for (const o of Object.values(st)) if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (typeof v === "string" && k !== "n" && /^-?[\d.]+(,\d+)?$/.test(v)) o[k] = num(v);
  const val = (t, id, d = null) => { const v = st[t] && st[t][id]; return v === undefined || v === null || v === "" ? d : v; };
  const put = (t, id, v) => { (st[t] = st[t] && typeof st[t] === "object" ? st[t] : {})[id] = v; store.set(KEY_R, st); };
  const field = (t, id, label, d, { unit = "", ph = "", text = false, cls = "" } = {}) => { const v = val(t, id, d); return `<label${cls ? ` class="${cls}"` : ""}>${label}<span class="rc-in"><input type="text" ${text ? `maxlength="40"` : `inputmode="decimal"`} data-rc="${t}.${id}" value="${esc(text ? v || "" : show(v))}"${ph ? ` placeholder="${esc(ph)}"` : ""}>${unit ? `<i aria-hidden="true">${unit}</i>` : ""}</span></label>`; };
  const income = () => { const B = window.DTD.budget; if (!B) return null; const an = B.analyze(); return an.expect > 0 ? Math.round(an.expect) : null; };
  const positions = () => (window.DTD.pfSnapshot ? window.DTD.pfSnapshot().rows.filter(r => r.eur && r.qty > 0) : []);
  const pick = t => { const P = positions(), s = val(t, "sym", ""), p = P.find(r => r.sym === s) || (s === "own" ? null : P[0]) || null; return { P, p }; };
  const chooser = t => { const { P, p } = pick(t); return P.length ? `<label class="wide">Aktie<select data-rc-sym="${t}">${P.map(r => `<option value="${esc(r.sym)}"${p && p.sym === r.sym ? " selected" : ""}>${esc(nameOf(r.sym, r.name))}</option>`).join("")}<option value="own"${p ? "" : " selected"}>Andere (selbst eintragen)</option></select></label>` : ""; };
  const ownFields = t => field(t, "qty", "Stück", null, { ph: "10" }) + field(t, "avg", "Ø Kaufkurs", null, { unit: "€", ph: "50" });
  // Kurs in Euro und Durchschnittskurs einer Position; eigene Eingaben gelten nur für die gewählte Aktie
  const lastEur = p => p.eur.value / p.qty, avgEur = p => p.eur.cost / p.qty;
  const live = (t, id, p) => (p && val(t, "for") !== p.sym ? null : val(t, id));

  const TOOLS = {
    kauf: {
      name: "Kann ich mir das leisten?", what: "Arbeitszeit, Monatsbudget und was sonst daraus würde", group: "alltag",
      fields: () => field("kauf", "a", "Preis", null, { unit: "€", ph: "499" }) + field("kauf", "netto", "Netto im Monat", income(), { unit: "€", ph: "2.100" }) + field("kauf", "std", "Stunden je Woche", 38.5, { ph: "38,5" }) + field("kauf", "n", "Wofür? (frei)", "", { text: true, ph: "Kopfhörer" }),
      out() {
        const a = val("kauf", "a"), netto = val("kauf", "netto", income()), std = val("kauf", "std", 38.5);
        if (!(a > 0)) return `<p class="muted">Preis eintragen, dann rechne ich.</p>`;
        const h = netto > 0 && std > 0 ? a / (netto / (std * 52 / 12)) : null, B = window.DTD.budget, an = B ? B.analyze() : null, free = an && an.free ? an.free.v : null, r = realReturn(), later = y => a * (1 + r.v) ** y;
        const big = h === null ? total("Preis", auto(a), "Mit dem Nettoeinkommen dazu steht hier, wie lange Sie dafür arbeiten.")
          : total("Dafür arbeiten Sie", h < 1 ? plural(Math.max(1, Math.round(h * 60)), "Minute", "Minuten") : `${fmt(h, h < 20 ? 1 : 0)} Stunden`, h >= std / 2 ? `Das sind etwa ${fmt(h / (std / 5), 1)} Arbeitstage oder ${pct(a / netto * 100, 0)} vom Monatsnetto.` : `Das sind ${pct(a / netto * 100, a / netto < 0.02 ? 1 : 0)} vom Monatsnetto.`);
        return `${big}${nums([free !== null && ["Frei bis Monatsende", eur(free)], free !== null && ["Danach noch frei", `<span class="${free - a < 0 ? "down" : ""}">${eur(free - a)}</span>`], ["Angelegt in 10 Jahren", `≈ ${eur(later(10))}`], ["Angelegt in 20 Jahren", `≈ ${eur(later(20))}`]])}
          <p class="small">${free === null ? "" : free - a >= 0 ? "Es geht sich diesen Monat aus. " : `Dafür fehlen diesen Monat ${eur(a - free)}: verschieben oder als Sparziel ansparen. `}Größere Wünsche ruhig 30 Tage liegen lassen. Wer dann noch will, kauft mit gutem Gewissen.</p>
          <div class="btn-row"><button type="button" class="btn ghost" data-rc-do="remind">In 30 Tagen fragen</button><button type="button" class="btn ghost" data-rc-do="goal">Als Sparziel</button></div>
          <p class="hint">Angelegt: in heutiger Kaufkraft und vor Steuer, mit ${pct(r.ret, r.ret % 1 ? 1 : 0)} Rendite und ${pct(r.infl, r.infl % 1 ? 1 : 0)} Inflation wie im <a href="#sparplan">Sparplan-Rechner</a>. Eine Annahme, keine Zusage.</p>`;
      },
    },
    kredit: {
      name: "Kredit", what: "Rate, Zinsen und was eine Sondertilgung bringt", group: "alltag",
      fields: () => field("kredit", "a", "Kreditsumme", 10000, { unit: "€" }) + field("kredit", "z", "Zinssatz im Jahr", 6, { unit: "%" }) + field("kredit", "y", "Laufzeit in Jahren", 5) + field("kredit", "e", "Extra im Monat", 0, { unit: "€" }),
      out() {
        const z = val("kredit", "z", 6), x = loan(val("kredit", "a", 10000), z, val("kredit", "y", 5), val("kredit", "e", 0));
        if (!x) return `<p class="muted">Bitte Summe, Zinssatz und Laufzeit eintragen.</p>`;
        const e = x.extra, span = m => [Math.floor(m / 12) ? plural(Math.floor(m / 12), "Jahr", "Jahre") : "", m % 12 ? plural(m % 12, "Monat", "Monate") : ""].filter(Boolean).join(", ") || "0 Monate";
        return `${total("Rate im Monat", eur(x.pay, 2), `Insgesamt zahlen Sie ${eur(x.total)} zurück, davon <b>${eur(x.interest)}</b> Zinsen.`)}
          ${e ? nums([["Mit Extra-Tilgung fertig in", span(e.months)], ["Früher fertig", span(e.sooner)], ["Gesparte Zinsen", `<span class="up">${eur(e.saved)}</span>`]]) : ""}
          ${z > 0 ? `<p class="small">Jeder Euro Extra-Tilgung bringt sicher ${pct(z, z % 1 ? 1 : 0)} im Jahr. Eine Anlage müsste vor Steuer ${pct(z / (1 - KEST), 1)} abwerfen, damit nach der KESt gleich viel bleibt, und das ohne Garantie. Teure Kredite also zuerst.</p>` : ""}
          <p class="hint">Gleichbleibender Zinssatz und Monatsraten. Spesen, Gebühren und Versicherung kommen dazu: Vergleichen Sie Angebote am Effektivzins.</p>`;
      },
    },
    kurs: {
      name: "Währung umrechnen", what: "Mit dem Referenzkurs der EZB", group: "alltag",
      fields() {
        const fx = window.DTD.shared.get("fx"), dn = (() => { try { return new Intl.DisplayNames(["de"], { type: "currency" }); } catch { return null; } })(), C = ["EUR", ...Object.keys((fx && fx.rates) || { USD: 1 })], opt = s => C.map(c => `<option value="${esc(c)}"${c === s ? " selected" : ""}>${esc(dn ? dn.of(c) : c)}</option>`).join("");
        return `${field("kurs", "a", "Betrag", 100, { cls: "wide" })}<label>Von<select data-rc-sel="kurs.from">${opt(val("kurs", "from", "USD"))}</select></label><label>In<select data-rc-sel="kurs.to">${opt(val("kurs", "to", "EUR"))}</select></label>`;
      },
      out() {
        const a = val("kurs", "a", 100), f = val("kurs", "from", "USD"), t = val("kurs", "to", "EUR"), v = convert(a, f, t), one = convert(1, f, t), fx = window.DTD.shared.get("fx");
        if (!fx) return `<p class="muted">Lade die Wechselkurse …</p>`;
        if (v === null) return `<p class="muted">Dafür fehlt gerade ein Kurs.</p>`;
        const day = fx.last ? new Date(`${fx.last}T12:00:00Z`).toLocaleDateString("de-AT", { day: "numeric", month: "long" }) : "";
        return `${total(`${fmt(a, a % 1 ? 2 : 0)} ${esc(f)} sind`, `${fmt(v, 2)}\u00a0${t === "EUR" ? "€" : esc(t)}`, `1 ${esc(f)} = ${fmt(one, one < 0.1 ? 5 : 4)} ${esc(t)}${day ? `, Kurs vom ${day}` : ""}.`)}
          <div class="btn-row"><button type="button" class="btn ghost" data-rc-do="swap">⇄ Umdrehen</button></div>
          <p class="hint">Banken und Broker rechnen mit einem Aufschlag, am Schalter oft mehrere Prozent. Im Ausland mit Karte immer in der Landeswährung zahlen.</p>`;
      },
    },
    verkauf: {
      name: "Was bleibt beim Verkauf?", what: "Gewinn, KESt und Auszahlung", group: "depot",
      fields() { const { p } = pick("verkauf"); return chooser("verkauf") + (p ? field("verkauf", "q1", "Stück", null, { ph: show(p.qty) }) + field("verkauf", "p1", "Kurs", null, { unit: "€", ph: show(Math.round(lastEur(p) * 100) / 100) }) : ownFields("verkauf") + field("verkauf", "price", "Verkaufskurs", null, { unit: "€", ph: "60" })) + field("verkauf", "fee", "Gebühr", 1, { unit: "€" }); },
      out() {
        const { p } = pick("verkauf"), q = p ? Math.min(p.qty, live("verkauf", "q1", p) || p.qty) : val("verkauf", "qty"), pr = p ? live("verkauf", "p1", p) || lastEur(p) : val("verkauf", "price"), Y = window.DTD.pfYear ? window.DTD.pfYear() : null, s = sell(q, pr, p ? avgEur(p) : val("verkauf", "avg"), val("verkauf", "fee", 1), Y ? Y.net : null);
        if (!s) return `<p class="muted">Stück, Kaufkurs und Verkaufskurs eintragen, dann rechne ich.</p>`;
        const loss = s.gain < 0, year = new Date().getFullYear(), G = Y ? Y.net : null;
        const why = !loss ? (G !== null && G < 0 ? `Ihre Verluste aus ${year} (${eur(-G)} laut Journal) mindern die Steuer schon.` : "Haben Sie heuer schon Verluste gemacht, wird die Steuer entsprechend kleiner.")
          : G > 0 ? `Der Verlust zählt gegen Ihre Gewinne aus ${year} (${eur(G)} laut Journal) und holt rund ${eur(-s.tax)} KESt zurück.` : `Der Verlust hilft nur gegen Gewinne oder Dividenden im Kalenderjahr ${year}: Bei genug davon spart er bis zu ${eur(-s.gain * KEST)} KESt. Ins nächste Jahr mitnehmen geht nicht.`;
        return `${total("Das bleibt Ihnen", eur(s.net), `${loss ? "Verlust" : "Gewinn"} <b class="num ${loss ? "down" : "up"}">${loss ? "−" : "+"}${eur(Math.abs(s.gain))}</b> (${pcHtml(s.pct)})`)}
          ${nums([["Verkaufserlös", eur(s.gross)], [s.tax < 0 ? "KESt zurück" : "KESt 27,5\u00a0%", s.tax < 0 ? `<span class="up">+${eur(-s.tax)}</span>` : s.tax > 0 ? `−${eur(s.tax)}` : eur(0)], ["Gebühr", `−${eur(s.fee, 2)}`]])}
          <p class="small">${why}</p><p class="hint">Gerechnet mit dem gleitenden Durchschnittskurs in Euro, wie es die österreichische KESt vorsieht. Gebühren mindern den Gewinn dabei nicht. Schätzung, keine Steuerberatung.</p>`;
      },
    },
    nachkauf: {
      name: "Nachkaufen?", what: "Neuer Durchschnitt, Anteil und was der Planer sagt", group: "depot",
      fields() { const { p } = pick("nachkauf"); return chooser("nachkauf") + (p ? "" : ownFields("nachkauf")) + field("nachkauf", "add", "Betrag", 200, { unit: "€" }) + (p ? field("nachkauf", "p1", "Kurs", null, { unit: "€", ph: show(Math.round(lastEur(p) * 100) / 100) }) : field("nachkauf", "price", "Kurs heute", null, { unit: "€", ph: "40" })); },
      out() {
        const { p } = pick("nachkauf"), pr = p ? live("nachkauf", "p1", p) || lastEur(p) : val("nachkauf", "price"), add = val("nachkauf", "add", 200), a = average(p ? p.qty : val("nachkauf", "qty"), p ? avgEur(p) : val("nachkauf", "avg"), add, pr);
        if (!a) return `<p class="muted">Stück, Kaufkurs, Betrag und Kurs eintragen, dann rechne ich.</p>`;
        const all = depotValue(), w0 = p && all ? p.eur.value / all * 100 : null, w1 = p && all ? (p.eur.value + add) / (all + add) * 100 : null, M = window.DTD.plan, P = p && M ? M.get(p.sym) : null, lab = P && P.state !== "nodata" ? M.label(P) : null, max = M ? M.cfg().max : 10;
        const say = !P || !lab ? "" : P.state === "avoid" && !P.edge ? "Der Planer rät ab: Der Trend zeigt nach unten. Nachkaufen macht den Durchschnitt schöner, nicht die Aktie besser." : P.size && P.size.full ? `Sie haben genug davon. Mehr als ${pct(max, 0)} sollen nicht in einer Aktie stecken.` : P.state === "buy" ? `Der Planer sieht eine Kaufzone${P.size && P.size.eur ? `, höchstens für ca. ${eur(P.size.eur)}` : ""}.` : M.when(P);
        return `${total("Neuer Durchschnittskurs", eur(a.avg, 2), `Vorher ${eur(p ? avgEur(p) : val("nachkauf", "avg"), 2)}. Sie hätten dann ${fmt(a.qty, a.qty < 100 ? 2 : 0)} Stück.`)}
          ${nums([a.wasZero > 0 && ["Bis zum Nullpunkt vorher", `+${pct(a.wasZero)}`], a.wasZero > 0 && ["Bis zum Nullpunkt danach", `+${pct(a.toZero)}`], w1 !== null && ["Anteil am Depot", `${pct(w0, 0)} → <span class="${w1 > max ? "down" : ""}">${pct(w1, 0)}</span>`], lab && ["Planer", `<span class="light ${lab[1]}">${lab[0]}</span>`]])}
          ${say ? `<p class="small">${say}</p>` : ""}${p ? `<div class="btn-row"><button type="button" class="btn ghost" data-open="${esc(p.sym)}">${esc(nameOf(p.sym, p.name))} prüfen</button></div>` : ""}`;
      },
    },
    dividende: {
      name: "Dividenden im Jahr", what: "Was Ihr Depot voraussichtlich ausschüttet", group: "depot",
      fields: () => "",
      out() {
        const S = window.DTD.shared;
        if (!depotCount()) return `<p class="muted">Dafür brauche ich Ihr Depot: <a href="#portfolio">Aktien eintragen</a>.</p>`;
        if (!S.get("fund") || !positions().length) return `<p class="muted">Lade die Dividendenrenditen …</p>`;
        const d = dividends(st.dividende && st.dividende.y ? st.dividende.y : {}), row = r => `<div class="rc-div"><span class="bd-cat-n"><b>${esc(nameOf(r.sym, r.name))}</b><small class="muted">${r.gross === null ? (r.known ? "zahlt derzeit keine" : "Rendite selbst eintragen") : r.net === null && r.gross > 0 ? "vor Steuer, Quellensteuer unklar" : r.gross > 0 ? `${eur(r.net, 2)} nach Steuer` : "zahlt derzeit keine"}</small></span>
          <span class="rc-in rc-y"><input type="text" inputmode="decimal" data-rc-y="${esc(r.sym)}" value="${show(r.y)}" placeholder="–" aria-label="Dividendenrendite ${esc(nameOf(r.sym, r.name))} in Prozent"><i aria-hidden="true">%</i></span><b class="num">${r.gross === null ? "–" : eur(r.gross, r.gross < 100 ? 2 : 0)}</b></div>`;
        return `${total("Erwartet im Jahr", eur(d.gross, d.gross < 100 ? 2 : 0), `${d.value > 0 ? `Das sind ${pct(d.gross / d.value * 100, 2)} vom Depotwert` : ""}${d.gross > 0 && d.sure ? ` und nach Steuer etwa <b>${eur(d.net, d.net < 100 ? 2 : 0)}</b>` : ""}.`)}
          <div class="rc-divs">${d.rows.map(row).join("")}</div>
          <p class="hint">Rendite der letzten zwölf Monate bei US-Börsen (Finnhub). Für andere Börsen tragen Sie die Rendite selbst ein, sie steht in jeder Broker-App. Steuer: USA und Österreich zusammen 27,5\u00a0%, Deutschland 38,9\u00a0% und Schweiz 47,5\u00a0%, bis Sie die zu viel bezahlte Quellensteuer dort zurückholen. Firmen können Dividenden jederzeit kürzen.</p>`;
      },
    },
  };
  const box = (t, x) => `${x.fields() ? `<div class="calc rc-form" data-rc-form="${t}">${x.fields()}</div>` : ""}<div class="rc-out" data-rc-out="${t}" role="status">${x.out()}</div>`;
  const rowsOf = g => Object.entries(TOOLS).filter(([, x]) => x.group === g).map(([t, x]) => `<details class="pf-card rc-row" id="rc-${t}" data-keep="rc-${t}"><summary class="pf-row"><span class="pf-who"><b>${x.name}</b><small>${x.what}</small></span></summary><div class="pf-body">${box(t, x)}</div></details>`).join("");

  // ---------- Zwei Seiten: „Vermögen“ beginnt mit dem Nettovermögen, „Rechner“ zeigt Sparplan, Zeitmaschine und die kleinen Rechner ----------
  let started = false;
  const shown = id => { const v = $(id); return !!v && !v.hidden; };
  const typing = () => { const a = document.activeElement; return !!(a && a.closest && a.closest("#rechnerBody, #netBody") && /^(INPUT|SELECT)$/.test(a.tagName)); };
  function render() {
    if (shown("vermoegen") && !$("netto")) {
      redraw($("netBody"), `<article class="card" id="netto" data-section="Nettovermögen"><div class="card-head"><h2 class="card-title">Nettovermögen</h2><span class="muted small">bleibt in diesem Browser</span></div><div id="nwBody">${netBody()}</div></article>`);
      drawHist();
    }
    if (shown("rechner") && !$("rcDepot")) {
      const D = window.DTD;
      redraw($("rechnerBody"), `${D.sparplanCard ? D.sparplanCard() : ""}${D.zeit ? D.zeit.card() : ""}
        <div class="grid-2 rc-grid"><article class="card" id="rcDepot" data-section="Rund ums Depot"><div class="card-head"><h2 class="card-title">Rund ums Depot</h2></div><div class="pf-list">${rowsOf("depot")}</div></article>
        <article class="card" id="rcAlltag" data-section="Im Alltag"><div class="card-head"><h2 class="card-title">Im Alltag</h2></div><div class="pf-list">${rowsOf("alltag")}</div></article></div>`);
      if (D.sparplanDraw) D.sparplanDraw();
      if (D.zeit) D.zeit.start();
    }
    window.dispatchEvent(new Event("dtd:sections"));
  }
  // keep: neue Kurse kommen, während ein Posten halb ausgefüllt ist – dann bleiben die Eingaben stehen
  const netFields = () => [...document.querySelectorAll("#nwForm input, #nwForm select, #nwBody [data-net-set] input")].map(e => [e.id || `${e.form.dataset.netSet}|${e.name}`, e]);
  function paintNet(keep = false) {
    if (!$("nwBody")) return;
    const was = new Map(keep ? netFields().filter(([, e]) => (e.type === "checkbox" ? e.checked !== e.defaultChecked : e.value !== e.defaultValue)).map(([k, e]) => [k, e.type === "checkbox" ? e.checked : e.value]) : []);
    redraw($("nwBody"), netBody());
    for (const [k, e] of netFields()) if (was.has(k)) { if (e.type === "checkbox") e.checked = was.get(k); else e.value = was.get(k); }
    drawHist();
  }
  const paintOut = t => { const o = document.querySelector(`[data-rc-out="${t}"]`); if (o) redraw(o, TOOLS[t].out()); };
  const paintTool = t => { const b = document.querySelector(`#rc-${t} .pf-body`); if (b) b.innerHTML = box(t, TOOLS[t]); };
  // Neue Kurse oder Buchungen: Ergebnisse auffrischen, ohne jemandem beim Tippen das Feld wegzunehmen
  let queued = false;
  function later() {
    if (queued || !started || !(shown("rechner") || shown("vermoegen"))) return;
    queued = true;
    requestAnimationFrame(() => window.DTD.shared.quiet(fresh));
  }
  function fresh() {
    queued = false;
    if (typing()) return;
    remember(); paintNet(true);
    for (const t of Object.keys(TOOLS)) paintTool(t);
  }
  function start() {
    const S = window.DTD.shared, first = !started;
    started = true;
    render(); remember();
    if (!first) return later();
    Promise.all(["stocks", "fx", "fund", "swing", "firms"].map(n => S.load(n))).then(later);
  }

  document.addEventListener("submit", e => {
    if (e.target.id === "nwForm") {
      e.preventDefault();
      const a = num($("nwA").value);
      if (!(a > 0)) { $("nwA").focus(); return toast("Nettovermögen", "Bitte einen Betrag eintragen, zum Beispiel 1.200.", 3000); }
      const x = addItem({ k: $("nwK").value, n: $("nwN").value, a }, !!($("nwOld") && $("nwOld").checked));
      if (x) { paintNet(); toast("Eingetragen", `${x.n}: ${eur(x.a)}`, 2500); }
    }
    const f = e.target.closest && e.target.closest("[data-net-set]");
    if (f) { e.preventDefault(); const a = num(f.elements.a.value); if (a === null || a < 0) return f.elements.a.focus(); const d = f.closest("details"); if (d) d.open = false; setItem(f.dataset.netSet, a); paintNet(); }
  });
  document.addEventListener("input", e => {
    const el = e.target, k = el.dataset && el.dataset.rc;
    if (k) {
      const [t, id] = k.split("."), text = !el.hasAttribute("inputmode");
      if (["q1", "p1"].includes(id)) { const { p } = pick(t); if (p && val(t, "for") !== p.sym) { put(t, "for", p.sym); put(t, "q1", null); put(t, "p1", null); } }
      put(t, id, text ? el.value.slice(0, 40) : num(el.value));
      return paintOut(t);
    }
    if (el.dataset && el.dataset.rcY) {
      const y = num(el.value), o = { ...(st.dividende && st.dividende.y ? st.dividende.y : {}) };
      if (y === null || y < 0 || y > 100) delete o[el.dataset.rcY]; else o[el.dataset.rcY] = y;
      put("dividende", "y", o);
    }
  });
  document.addEventListener("change", e => {
    const el = e.target, d = el.dataset || {};
    if (d.rcSym) { put(d.rcSym, "sym", el.value); put(d.rcSym, "for", null); put(d.rcSym, "q1", null); put(d.rcSym, "p1", null); paintTool(d.rcSym); }
    if (d.rcSel) { const [t, id] = d.rcSel.split("."); put(t, id, el.value); paintOut(t); }
    if (d.rcY) paintOut("dividende");
  });
  document.addEventListener("click", e => {
    const del = e.target.closest("[data-net-del]"), act = e.target.closest("#rechnerBody [data-rc-do]");
    if (del && dropItem(del.dataset.netDel)) paintNet();
    if (e.target.closest("[data-net-spend]")) {
      const p = e.target.closest("p");
      p.innerHTML = `<label class="nv-spend">Ausgaben im Monat in € <span class="rc-in"><input type="text" inputmode="decimal" id="nwSpend" placeholder="1.600"></span></label>`;
      $("nwSpend").focus();
    }
    if (!act) return;
    const a = val("kauf", "a"), n = String(val("kauf", "n", "") || "").trim();
    if (act.dataset.rcDo === "remind" && window.DTD.reminders) {
      const d = new Date(); d.setDate(d.getDate() + 30);
      const r = window.DTD.reminders.add({ t: `Will ich ${n ? `„${n}“` : "den Wunsch"} für ${auto(a).replace(/\u00a0/g, " ")} noch?`, d: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` });
      if (r) { toast("Erinnerung gesetzt", `Ich frage Sie ${window.DTD.reminders.when(r)} noch einmal.`, 3500); act.disabled = true; act.textContent = "Erinnerung gesetzt ✓"; }
    }
    if (act.dataset.rcDo === "goal" && window.DTD.budget) {
      const g = window.DTD.budget.addGoal({ n: n || "Wunsch", goal: a });
      if (g) { toast("Sparziel angelegt", `${g.n}: ${auto(g.goal)}. Es steht jetzt im Haushaltsbuch.`, 3500); act.disabled = true; act.textContent = "Sparziel angelegt ✓"; }
      else toast("Sparziel", "Das ließ sich nicht anlegen. Bitte im Haushaltsbuch versuchen.", 3500);
    }
    if (act.dataset.rcDo === "swap") { const f = val("kurs", "from", "USD"), t = val("kurs", "to", "EUR"); put("kurs", "from", t); put("kurs", "to", f); paintTool("kurs"); }
  });
  document.addEventListener("keydown", e => { if (e.target.id === "nwSpend" && e.key === "Enter") e.target.blur(); });
  document.addEventListener("focusout", e => {
    if (e.target.id !== "nwSpend") return;
    const v = num(e.target.value), db = read();
    if (v > 0) write({ ...db, spend: v });
    setTimeout(() => window.DTD.shared.quiet(paintNet), 0);
  });
  for (const ev of ["dtd:portfolio", "dtd:shared", "dtd:budget", "dtd:sparplan", "dtd:journal"]) window.addEventListener(ev, later);
  for (const ev of ["dtd:view", "dtd:net"]) window.addEventListener(ev, later);
  window.addEventListener("resize", () => { if (started && shown("vermoegen")) drawHist(); });
  window.DTD.startRechner = start;
  // Monatsstand auch ohne Besuch dieser Seite merken, sobald Kurse da sind
  window.addEventListener("dtd:shared", e => { if (e.detail === "stocks" || e.detail === "fx") setTimeout(remember, 0); });
  /** Felder von außen setzen (Mia); das Ergebnis steht beim Öffnen schon da. */
  function prefill(t, o) { if (!TOOLS[t]) return; for (const [k, v] of Object.entries(o)) put(t, k, v); if (started) paintTool(t); }
  window.DTD.rechner = { net, addItem, setItem, dropItem, KINDS, loan, sell, average, dividends, divNet, convert, realReturn, prefill, yields: () => (st.dividende && st.dividende.y) || {}, hours: () => val("kauf", "std", 38.5) };
})();

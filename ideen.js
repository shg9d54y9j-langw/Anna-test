// ---------- Kaufideen: eine Liste statt vieler (früher HotStuff und Swing-Planer) ----------
// Daten: swing.json (scripts/swing-planner.mjs, nach jedem Aktien-Datenlauf neu): Zukunftsfirmen mit Steckbrief (data/firms.json),
// Favoriten der Analysten und Aktien mit starkem Trend – kaufbar nur im Aufwärtstrend und nicht überhitzt. Einstieg, Stop, Verkaufslinie
// und Betrag rechnet plan.js: dieselben Zahlen wie auf der Seite der Aktie, in der Watchlist und bei Mia.
(() => {
  const D = window.DTD, S = D.shared;
  const A = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const DOI = (doi, text) => A(`https://doi.org/${doi}`, text);
  const fin = Number.isFinite, pc = pcHtml;
  const sign = (x, d = 1) => (fin(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const price = x => (!fin(x) ? "–" : x >= 1000 ? fmt(x, 0) : x >= 1 ? fmt(x, 2) : fmt(x, 4));
  const dDate = iso => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "–");
  const dShort = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-AT", { day: "numeric", month: "long" });
  const ago = iso => (Date.now() - Date.parse(`${String(iso).slice(0, 10)}T12:00:00Z`)) / 864e5;
  const link = (u, t) => (/^https:\/\//.test(u) ? A(esc(u), esc(t)) : esc(t));
  const firstSentence = s => { const m = /^(.+?[.!?])(?:\s|$)/.exec(s || ""); return m ? m[1] : s || ""; };
  const num = (l, v) => `<div><span>${l}</span> <span class="num">${v}</span></div>`;
  const count = n => `${n} ${n === 1 ? "Aktie" : "Aktien"}`;
  const data = () => S.get("swing"), firm = sym => { const f = S.get("firms"); return f && f.firms ? f.firms[sym] || null : null; };
  const total = r => (r ? r.sb + r.b + r.h + r.s + r.ss : 0);
  const buyOf = r => (total(r) >= 8 ? (r.sb + r.b) / total(r) : null), sellOf = r => (total(r) >= 8 ? (r.s + r.ss) / total(r) : null);
  const noteOf = sym => { const g = D.score ? D.score(sym) : null; return g && fin(g.note) ? g.note : null; };
  const themeInfo = () => (D.themeInfo ? D.themeInfo() : {}), themeName = (key, info) => (info[key] ? info[key].title : key.replace(/^\w+:/, ""));

  // ---------- Warum eine Aktie auf der Liste steht ----------
  const REASON = { future: "Zukunft", experts: "Experten", raised: "Hochgestuft", trend: "Starker Trend", earn: "Starke Zahlen", insider: "Insider" };
  const insiders = sym => { const f = S.fund(sym); return f && f.ins && f.ins.buyers >= 2 && !(f.cty && f.cty !== "US") && f.ins.lastBuy ? f.ins : null; };
  function reasons(s) {
    const r = [], ins = insiders(s.sym);
    if (s.src === "theory") r.push("future");
    if (s.nRec >= 8 && s.buy >= 65) r.push("experts");
    if (s.nRec >= 8 && s.buy >= 50 && s.recDelta >= 8) r.push("raised");
    if (s.momRank >= 90 && s.dHi52 >= -10) r.push("trend");
    if (s.surprise >= 10 && s.surpriseDate && ago(s.surpriseDate) <= 30) r.push("earn");
    if (ins && ago(ins.lastBuy) <= 60) r.push("insider");
    return r;
  }
  function reasonList(s, keys) {
    const f = firm(s.sym), text = {
      future: f ? esc(firstSentence(f.why)) : "Firma aus den Zukunftstrends.",
      experts: `${fmt(s.buy, 0)}\u00a0% von ${s.nRec} Analysten sagen Kauf.`,
      raised: `${sign(s.recDelta, 0)} Prozentpunkte mehr Kaufempfehlungen als vor einem Monat.`,
      trend: `stärker gestiegen als ${s.momRank}\u00a0% aller Aktien${s.dHi52 >= -3 ? " und nahe am Jahreshoch" : ""}.`,
      earn: `Gewinn ${fmt(s.surprise, 0)}\u00a0% über der Erwartung (${dDate(s.surpriseDate)}).`,
      insider: `${(insiders(s.sym) || {}).buyers} Führungskräfte haben eigene Aktien gekauft.`,
    };
    return `<ul class="idea-why">${keys.map(k => `<li><b>${REASON[k]}:</b> ${text[k]}</li>`).join("")}</ul>`;
  }
  // Steckbrief einer Zukunftsfirma – auch auf der Seite der Aktie („Über die Firma“)
  const ROLE = { leader: "Marktführer", supplier: "Zulieferer", challenger: "Herausforderer", spec: "Spekulativ" };
  function firmHtml(sym) {
    const f = firm(sym);
    if (!f) return "";
    return `<div class="firm-text"><p><b>Was sie macht:</b> ${esc(f.what)}</p><p><b>Warum diese Firma:</b> ${esc(f.why)}</p><p><b>Worauf achten:</b> ${esc(f.watch)}</p>
      <p class="muted small">${ROLE[f.role] ? `${ROLE[f.role]} · ` : ""}Quelle: ${(f.src || []).map(([u, t]) => link(u, t)).join(" · ")}</p></div>`;
  }

  // ---------- Zeilen ----------
  function numbers(p) {
    const P = D.plan, buy = p.entryType === "market" ? "Kauf zum Kurs von heute" : p.entryType === "limit" ? "Kauf mit Limit" : "Kauf erst ab";
    const z = p.size, sum = !z || z.need ? `<a href="#portfolio">Depot eintragen</a>` : z.full ? "davon haben Sie genug" : `<b>ca.\u00a0${fmt(z.eur, 0)}\u00a0€</b> <span class="muted">Verlust am Stop ${fmt(z.loss, 0)}\u00a0€</span>`;
    return `<div class="pf-nums">${num(buy, P.dual(p.sym, p.entry))}${num("Stop", `${P.dual(p.sym, p.stop)} ${pc(p.stopPct)}`)}${num("Verkaufslinie, steigt mit", `${P.dual(p.sym, p.s200)} ${pc((p.s200 / p.entry - 1) * 100)}`)}${num("Betrag", sum)}</div>`;
  }
  const actions = (sym, extra = "") => `<div class="btn-row pf-actions"><button type="button" class="btn" data-open="${esc(sym)}">Plan öffnen</button>${extra}${D.watch ? D.watch.button(sym) : ""}</div>`;
  const more = (o, key) => (firm(o.s.sym) ? `<details class="swing-more" data-keep="${key}-${esc(o.s.sym)}"><summary>Mehr über die Firma</summary>${firmHtml(o.s.sym)}</details>` : "");
  const move = x => (x && Math.abs(x.chg1d) >= 4 ? `<div class="why" data-why="${esc(x.sym)}"></div>` : "");

  function buyRow(o) {
    const { s, p, keys, note } = o;
    return foldRow({
      key: `idee-${s.sym}`, name: shortName(p.name || s.name || s.sym), sub: s.sym, cls: "idea", attrs: ` data-sym="${esc(s.sym)}"`, tag: o.fresh ? `<i class="pf-n">neu</i>` : "",
      state: `<span class="idea-tags">${keys.slice(0, 3).map((k, i) => `<span>${i ? " · " : ""}${REASON[k]}</span>`).join("")}</span>`, mid: D.plan.amount(p),
      val: note === null ? "–" : `<span class="w-note ${D.scoreTone(note)}">${note}</span>`, small: "Note",
      body: `${move(p.x)}${reasonList(s, keys)}${p.edge ? `<p class="small">Der Kurs liegt nur hauchdünn über der Verkaufslinie. Ein paar Tage abwarten oder klein anfangen.</p>` : ""}${numbers(p)}${more(o, "ideeF")}${actions(s.sym)}`,
    });
  }
  function soonRow(o) {
    const { s, p, keys } = o, cur = D.plan.sign(s.sym);
    const [text, tone] = p.state === "buy" ? [`nach den Zahlen am ${dShort(p.earnSoon)}`, "yellow"] : p.state === "wait" ? [`Limit ${price(p.entry)}${cur}`, "yellow"] : [`über ${price(p.entry)}${cur}`, "yellow"];
    const gap = p.state === "buy" ? null : (p.entry / p.x.last - 1) * 100;
    return foldRow({
      key: `bald-${s.sym}`, name: shortName(p.name || s.name || s.sym), sub: s.sym, cls: "idea", attrs: ` data-sym="${esc(s.sym)}"`,
      state: `<span class="light ${tone}">${text}</span>`, mid: D.plan.amount(p), val: gap === null ? "–" : `${sign(gap)}\u00a0%`, small: gap === null ? "abwarten" : "bis zum Kauf",
      body: `<p>${esc(D.plan.when(p))}</p>${reasonList(s, keys)}${numbers(p)}${more(o, "baldF")}${actions(s.sym, p.alarm && p.state !== "buy" ? `<button type="button" class="btn ghost" data-plan-alarm="${esc(s.sym)}">Alarm setzen</button>` : "")}`,
    });
  }

  // ---------- Listen: Grund aus swing.json, Zustand und Marken aus den aktuellen Kursen (plan.js) ----------
  function lists() {
    const d = data(), day = String(d.dataUpdated || d.updated).slice(0, 10), now = [], soon = [], rest = [];
    for (const s of d.setups) {
      const p = D.plan.get(s.sym);
      if (!p.x) continue;
      const o = { s, p, keys: reasons(s), note: noteOf(s.sym), fresh: s.state === "buy" && s.since === day && Boolean(d.ledger && d.ledger.startedAt !== day) };
      if (p.state === "buy" && !p.earnSoon) now.push(o);
      else if (p.state === "buy" || p.state === "wait" || p.state === "alert") soon.push(o);
      else if (s.src === "theory") rest.push(o);
    }
    const best = (a, b) => (b.note ?? -1) - (a.note ?? -1) || (b.s.score || 0) - (a.s.score || 0);
    return { now: now.sort(best), soon: soon.sort(best), rest };
  }
  const FILTER = { all: ["Alle", () => true], future: ["Zukunft", o => o.keys.includes("future")], experts: ["Experten", o => o.keys.includes("experts") || o.keys.includes("raised")], trend: ["Trend", o => o.keys.includes("trend")] };
  let filter = "all";
  const open = new Set(), TOP = 10, TOP_SOON = 8;
  const moreBtn = (key, n, top) => (n > top ? `<button type="button" class="btn ghost more-btn" data-idea-more="${key}" aria-expanded="${open.has(key)}">${open.has(key) ? "Weniger zeigen" : `Alle ${n} zeigen`}</button>` : "");

  function buyCard(L, t) {
    const list = L.now.filter(FILTER[filter][1]), shown = open.has("now") ? list : list.slice(0, TOP), c = D.plan.cfg(), b = D.plan.base();
    const pct = v => `${fmt(v, v % 1 ? 1 : 0)}\u00a0%`;
    return `<article class="card" id="ideenListe" data-section="Jetzt kaufbar">
      <div class="card-head"><h2 class="card-title">Jetzt kaufbar</h2><span class="muted small">${count(L.now.length)}</span></div>
      ${L.now.length > 3 ? `<div class="seg wrap-seg idea-filter" role="group" aria-label="Nach Grund filtern">${Object.entries(FILTER).map(([k, [l, f]]) => `<button type="button" data-idea-filter="${k}" aria-pressed="${k === filter}">${l}\u00a0${L.now.filter(f).length}</button>`).join("")}</div>` : ""}
      ${list.length ? `<div class="pf-list">${shown.map(buyRow).join("")}</div>${moreBtn("now", list.length, TOP)}` : `<p class="muted">${L.now.length ? "Aus diesem Grund ist heute keine Aktie dabei." : "Heute erfüllt keine Aktie alle Bedingungen. Abwarten ist dann die bessere Entscheidung."}</p>`}
      <p class="hint">${b.value ? `Beträge für ${b.src === "manual" ? "Ihr Kapital" : "Ihr Depot"}: höchstens ${pct(c.risk)} Verlust am Stop, höchstens ${pct(c.max)} in einer Aktie.` : "Mit Ihrem Depotwert steht hier auch, wie viel Geld zu jeder Aktie passt."} <button type="button" class="link-btn" data-mia-open="set:miaPlan">Ändern</button></p>
      <p class="muted small">Geprüft wurden ${fmt(S.get("stocks").items.length, 0)} Aktien und ETFs, Kurse vom ${t} Uhr. Die beste Gesamtnote steht oben.</p>
    </article>`;
  }
  function soonCard(L) {
    if (!L.soon.length) return "";
    const shown = open.has("soon") ? L.soon : L.soon.slice(0, TOP_SOON);
    return `<article class="card" id="bald" data-section="Bald kaufbar" data-fold="ideenBald"><div class="card-head"><h2 class="card-title">Bald kaufbar</h2><span class="muted small">${count(L.soon.length)}</span></div>
      <p class="muted small idea-lead">Der Trend stimmt, der Kurs noch nicht. Mit einem Alarm verpassen Sie den Einstieg nicht.</p>
      <div class="pf-list">${shown.map(soonRow).join("")}</div>${moreBtn("soon", L.soon.length, TOP_SOON)}</article>`;
  }

  // ---------- Neu heute: was sich in den Daten geändert hat ----------
  function newsCard() {
    const st = S.get("stocks"), d = data();
    if (!st) return "";
    const items = st.items.filter(x => x.type === "Aktie" && !pennyStock(x)), lines = [], F = sym => S.fund(sym) || {};
    const day = String(d.dataUpdated || d.updated).slice(0, 10), zone = d.setups.filter(s => s.state === "buy" && s.since === day);
    if (zone.length) lines.push(["Neu kaufbar", zone.slice(0, 6).map(s => nameChip(s.sym, s.name))]);
    const jump = x => (buyOf(x.rec) !== null && buyOf(x.recPrev) !== null ? buyOf(x.rec) - buyOf(x.recPrev) : 0);
    const up = items.filter(x => jump(x) >= 0.1).sort((a, b) => jump(b) - jump(a)).slice(0, 5);
    if (up.length) lines.push(["Hochgestuft", up.map(x => nameChip(x.sym, x.name, `<span class="up">${sign(jump(x) * 100, 0)}</span>`))]);
    const ins = items.filter(x => { const i = insiders(x.sym); return i && ago(i.lastBuy) <= 21; }).sort((a, b) => F(b.sym).ins.buyers - F(a.sym).ins.buyers).slice(0, 5);
    if (ins.length) lines.push(["Insider kaufen", ins.map(x => nameChip(x.sym, x.name, `<span class="muted">${F(x.sym).ins.buyers}×</span>`))]);
    const earn = items.filter(x => x.lastEarn && x.lastEarn.surprisePct >= 10 && ago(x.lastEarn.date) <= 7).sort((a, b) => b.lastEarn.surprisePct - a.lastEarn.surprisePct).slice(0, 5);
    if (earn.length) lines.push(["Starke Zahlen", earn.map(x => nameChip(x.sym, x.name, `<span class="up">${sign(x.lastEarn.surprisePct, 0)}\u00a0%</span>`))]);
    const highs = items.filter(x => fin(x.hi1d) && fin(x.hi52) && x.hi1d >= x.hi52).map(x => ({ x, n: noteOf(x.sym) ?? 0 })).sort((a, b) => b.n - a.n).slice(0, 6);
    if (highs.length) lines.push(["Neues Jahreshoch", highs.map(o => nameChip(o.x.sym, o.x.name))]);
    if (!lines.length) return "";
    return `<article class="card" id="neuheute" data-section="Neu heute" data-fold="ideenNeu"><div class="card-head"><h2 class="card-title">Neu heute</h2><span class="muted small">${lines[0][0]}${lines.length > 1 ? ` +${lines.length - 1}` : ""}</span></div>
      <div class="nh-list">${lines.map(([l, chips]) => `<div class="nh-row"><b class="nh-l">${l}</b><div class="nh-c">${chips.join(" ")}</div></div>`).join("")}</div>
      <p class="hint">Kein Kaufsignal, nur Auffälliges aus den Daten der letzten Tage. Hochgestuft: Prozentpunkte mehr Kaufempfehlungen als vor einem Monat.</p></article>`;
  }

  // ---------- Gerade nicht kaufen: gute Geschichte ohne Trend, dazu Aktien mit skeptischen Analysten ----------
  function why(p) {
    if (p.state === "avoid") return p.edge ? "genau am 200-Tage-Schnitt, Richtung offen" : "Abwärtstrend: unter der Verkaufslinie";
    if (p.why === "volatile") return "schwankt zu stark, der Stop läge zu weit weg";
    if (p.why === "correction") return "starker Rücksetzer, Trend beschädigt";
    return "Trend noch nicht bestätigt";
  }
  function restCard(L) {
    const d = data(), info = themeInfo(), groups = new Map(), st = S.get("stocks");
    for (const o of L.rest) { const r = why(o.p); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(o); }
    const block = (title, chips, n) => `<div class="rest-group"><p class="small"><b>${title}</b> <span class="muted">${n}</span></p><div class="chips">${chips.join(" ")}</div></div>`;
    const blocks = [...groups.entries()].sort((a, b) => b[1].length - a[1].length)
      .map(([r, xs]) => block(r, xs.sort((a, b) => (b.s.ret3m || 0) - (a.s.ret3m || 0)).map(o => nameChip(o.s.sym, o.s.name, pc(o.s.ret3m, 0), `${o.s.name} – ${(o.s.themes || []).map(k => themeName(k, info)).join(", ")}`)), xs.length));
    const doubt = st ? st.items.filter(x => x.type === "Aktie" && !pennyStock(x) && x.d200 < 0 && x.mom < 0 && sellOf(x.rec) >= 0.2).sort((a, b) => sellOf(b.rec) - sellOf(a.rec)).slice(0, 10) : [];
    if (doubt.length) blocks.push(block("Analysten raten ab, und der Kurs fällt", doubt.map(x => nameChip(x.sym, x.name, `<span class="muted">${fmt(sellOf(x.rec) * 100, 0)}\u00a0% Verkauf</span>`)), doubt.length));
    const missing = (d.missing || []).map(sym => { const f = firm(sym); return f && f.tv ? `<a class="chip-btn ext" href="https://www.tradingview.com/symbols/${encodeURIComponent(f.tv.replace(":", "-"))}/" target="_blank" rel="noopener noreferrer" title="${esc(f.listing || "")}">${esc(shortName(f.name))} ↗</a>` : `<span class="chip-btn off">${esc(f ? shortName(f.name) : sym)}</span>`; });
    if (missing.length) blocks.push(block("Ohne tägliche Kurse, andere Börse", missing, missing.length));
    if (!blocks.length) return "";
    return `<article class="card" id="abwarten" data-section="Gerade nicht kaufen" data-fold="ideenRest"><div class="card-head"><h2 class="card-title">Gerade nicht kaufen</h2><span class="muted small">${count(L.rest.length + doubt.length)}</span></div>
      <p class="muted small idea-lead">Die Geschichte mag stimmen, der Kurs bestätigt sie nicht. Die Zahl ist die Rendite der letzten 3 Monate. Halten Sie eine Aktie aus dem Abwärtstrend, prüfen Sie den Verkauf.</p>${blocks.join("")}</article>`;
  }

  // ---------- Welche Zukunftstrends der Markt gerade bestätigt ----------
  function themeCard() {
    const d = data(), info = themeInfo(), LAB = { tail: ["Rückenwind", "green"], mixed: ["Gemischt", "yellow"], head: ["Gegenwind", "red"], nodata: ["Keine Daten", ""] };
    const rows = d.themes.map(t => {
      const [lab, cls] = LAB[t.status] || LAB.nodata, share = t.n ? t.up / t.n : 0;
      return `<div class="trow">
        <div class="trow-name"><b>${esc(themeName(t.key, info))}</b>${t.kind === "moon" ? ` <span class="muted small">1000-%-Idee</span>` : ""}</div>
        <div class="trow-state"><span class="light ${cls}">${lab}</span></div>
        <div class="trow-num small"><span class="mini-bar" role="img" aria-label="${t.up} von ${t.n} im Aufwärtstrend"><b style="width:${Math.round(share * 100)}%"></b></span>${t.up} von ${t.n} im Aufwärtstrend</div>
        <div class="trow-num small">3 Monate ${pc(t.med3m, 0)}</div>
        <div class="trow-top">${t.top.length ? t.top.map(s => nameChip(s)).join(" ") : ""}</div>
      </div>`;
    }).join("");
    return `<article class="card" id="rueckenwind" data-section="Rückenwind" data-fold="swTheorien"><div class="card-head"><h2 class="card-title">Trends mit Rückenwind</h2><span class="muted small">${d.themes.filter(t => t.status === "tail").length} von ${d.themes.length}</span></div>
      <p class="muted small idea-lead">Rückenwind heißt: Mindestens 60\u00a0% der Firmen eines Trends steigen, und die letzten 3 Monate waren im Plus. Was hinter den Trends steckt, steht unter <a href="#zukunft">Wissen</a>.</p><div class="trows">${rows}</div></article>`;
  }

  // ---------- Bilanz der Verkaufsregel, die gerade gilt ----------
  // Trades der alten Regel (Stop nachgezogen, Hälfte am Ziel) stehen getrennt darunter; solange der Datenlauf noch im alten Format
  // liefert, ist die neue Bilanz leer.
  function ledgerCard() {
    const d = data(), L0 = d.ledger;
    if (!L0) return "";
    const now = L0.rule === "fix", isNew = t => t.rule === "fix", L = { startedAt: L0.startedAt, open: L0.open.filter(isNew), closed: L0.closed.filter(isNew) }, T = now ? L0.stats || {} : {};
    const O = L0.old || (now ? null : { ...(L0.stats || {}), from: L0.startedAt, to: d.updated }), oldClosed = L0.closed.filter(t => !isNew(t));
    const lineOf = sym => { const s = S.setup(sym); return s && s.s200 > 0 ? price(s.s200) : "–"; };
    const rows = L.open.map(t => `<tr><td>${whoBtn(t.sym, t.name)}<div class="muted small">seit ${dDate(t.opened)}</div></td><td class="num">${price(t.entry)}</td><td class="num">${price(t.stop)}</td><td class="num opt">${lineOf(t.sym)}</td><td class="num">${pc(t.ret)}</td></tr>`).join("");
    const done = list => (list.length ? `<div class="table-wrap"><table class="swing-ledger"><thead><tr><th>Aktie</th><th class="num">Ergebnis</th><th>Grund</th></tr></thead><tbody>${list.slice(0, 12).map(t => `<tr><td>${whoBtn(t.sym, t.name)}<div class="muted small">${dDate(t.opened)} – ${dDate(t.closed)}</div></td><td class="num">${pc(t.ret)}</td><td class="wrap small">${esc(t.exitB.why)}</td></tr>`).join("")}</tbody></table></div>` : "");
    const wins = O && O.n ? Math.round(O.n * (O.winRate || 0) / 100) : 0;
    const old = O && (O.n || O.open) ? `<details class="scr-more" data-keep="swOld"><summary>Alte Verkaufsregel: ${O.n || 0} abgeschlossen</summary><div>
        <p class="small">Vom ${dDate(O.from)} bis ${dDate(O.to)} wurde der Stop nachgezogen und die Hälfte am Ziel verkauft.${O.n ? ` Von ${O.n} Käufen ${wins === 1 ? "endete einer" : `endeten ${wins}`} mit Gewinn, im Schnitt ${pc(O.avgRet)} je Trade.` : ""}${O.open ? ` ${O.open} ${O.open === 1 ? "ist" : "sind"} noch offen (Ø ${pc(O.openRet)}) und ${O.open === 1 ? "läuft" : "laufen"} nach der alten Regel aus.` : ""}</p>
        <p class="small">Das war schwach. Im Test mit rund 1.000 Aktien schnitt die neue Regel deutlich besser ab. Ob sie das auch hier tut, zeigt die neue Bilanz.</p>${done(oldClosed)}</div></details>` : "";
    const part = [["theory", "Zukunft"], ["experts", "Experten"], ["scan", "Starker Trend"]].filter(([k]) => T[k] && T[k].n).map(([k, l]) => `${l} ${T[k].n} Käufe, Ø ${sign(T[k].avgRet)}\u00a0%`);
    return `<article class="card" id="bilanz" data-section="Bilanz" data-fold="swBilanz"><div class="card-head"><h2 class="card-title">Bilanz der Kaufideen</h2><span class="muted small">${T.n ? `${T.n} abgeschlossen` : `${T.open || 0} offen`}</span></div>
      <p class="muted small idea-lead">Jede Idee wird so verfolgt, als hätte man sie genau so umgesetzt, nach Kosten (${fmt(d.rules.cost, 1)}\u00a0% je Kauf und Verkauf). ${now ? `Läuft seit ${dDate(L.startedAt)}.` : "Beginnt mit dem nächsten Datenlauf."}</p>
      <div class="stats">${kpi("Abgeschlossen", String(T.n || 0))}${kpi("Mit Gewinn", T.n ? `${fmt(T.winRate, 0)}\u00a0%` : "–")}${kpi("Ø je Kauf", T.n ? pc(T.avgRet) : "–")}${kpi("Offen", `${T.open || 0}${fin(T.openRet) ? ` · ${pc(T.openRet)}` : ""}`)}</div>
      ${rows ? `<details class="scr-more" data-keep="swOpen"><summary>Offene Ideen: ${L.open.length}</summary><div class="table-wrap"><table class="swing-ledger"><thead><tr><th>Aktie</th><th class="num">Kauf</th><th class="num">Stop</th><th class="num opt">Verkaufslinie</th><th class="num">Stand</th></tr></thead><tbody>${rows}</tbody></table></div></details>` : ""}
      ${L.closed.length ? `<details class="scr-more" data-keep="swDone"><summary>Zuletzt abgeschlossen</summary>${done(L.closed)}</details>` : ""}
      ${T.n >= 5 && part.length > 1 ? `<p class="hint">Nach Grund: ${part.join(" · ")}.</p>` : ""}${old}</article>`;
  }

  // ---------- Regeln und Belege ----------
  function methodCard() {
    const R = data().rules;
    return `<article class="card" id="auswahl" data-section="Regeln" data-fold="swRegeln">
      <div class="card-head"><h2 class="card-title">So wird ausgewählt</h2><span class="muted small">Regeln</span></div>
      <ul class="checklist">
        <li><b>Erst der Grund:</b> Zukunftsfirma mit Steckbrief und Quellen, mindestens 65\u00a0% Kaufempfehlungen (oder deutlich hochgestuft) oder ein Kurs, der stärker stieg als 90\u00a0% aller Aktien.</li>
        <li><b>Dann der Trend:</b> Der Kurs liegt über dem 200-Tage-Schnitt, der 50er auch, und das Jahr war im Plus. Solche Aktien laufen im Schnitt 3 bis 12 Monate weiter (${DOI("10.1111/j.1540-6261.1993.tb04702.x", "Jegadeesh &amp; Titman 1993")}), besonders nahe am Jahreshoch (${DOI("10.1111/j.1540-6261.2004.00695.x", "George &amp; Hwang 2004")}).</li>
        <li><b>Experten nur zusammen mit dem Trend:</b> Die am besten bewerteten Aktien schlugen die schlechtesten vor Kosten um rund 4\u00a0% pro Jahr, nach Kosten blieb kaum etwas (${DOI("10.1111/0022-1082.00336", "Barber u. a. 2001")}). Banken, die an der Firma verdienen, urteilen zu freundlich (${DOI("10.1093/rfs/12.4.653", "Michaely &amp; Womack 1999")}). Änderungen sagen mehr als der Stand (${DOI("10.1111/j.1540-6261.2004.00657.x", "Jegadeesh u. a. 2004")}).</li>
        <li><b>Nicht hinterherlaufen:</b> Gekauft wird nahe am 50-Tage-Schnitt. Liegt der Kurs weit darüber, wartet ein Limit tiefer.</li>
        <li><b>Stop ${R.stopAtr} Tagesspannen unter dem Kauf, und dort bleibt er.</b> Stops helfen vor allem, wenn Kurse Trends haben (${DOI("10.1016/j.finmar.2013.07.001", "Kaminski &amp; Lo 2014")}). Läge er weiter als ${R.maxStopPct}\u00a0% entfernt, ist die Aktie zu unruhig (${DOI("10.1016/j.jfineco.2014.11.010", "Barroso &amp; Santa-Clara 2015")}).</li>
        <li><b>Verkauf an der Verkaufslinie:</b> wenn der Kurs unter dem 200-Tage-Schnitt schließt. Ein festes Ziel gibt es nicht, denn Anleger verkaufen Gewinner sonst zu früh (${DOI("10.1111/j.1540-6261.1985.tb05002.x", "Shefrin &amp; Statman 1985")}).<span id="swTest"></span></li>
        <li><b>Vor Quartalszahlen warten:</b> In den ${R.earnDays} Tagen davor keine neuen Käufe.</li>
        <li><b>Außen vor:</b> Pennystocks, Aktien mit Übernahmeangebot und Firmen, die bei der wöchentlichen Prüfung durchfielen.</li>
        <li><b>Was schiefgehen kann:</b> Die meisten Käufe enden mit einem kleinen Verlust, wenige große Gewinner müssen das ausgleichen. Selten brechen starke Trends plötzlich ein (${DOI("10.1016/j.jfineco.2015.12.002", "Daniel &amp; Moskowitz 2016")}).</li>
      </ul>
      <p class="hint">Keine Anlageberatung: feste Regeln, die auch oft danebenliegen. Gerechnet mit Kursen ${(S.stand() || { von: "vom letzten Handelstag" }).von}; neue kommen an Börsentagen meist zweimal. Stand der Steckbriefe: ${dDate(data().firmsAsOf)}.</p>
    </article>`;
  }
  // Satz zum Regel-Test (model.json, erst auf dieser Seite geladen)
  function fillTest() {
    const M = D.model, el = $("swTest"), F = M && M.ruleFacts ? M.ruleFacts() : null;
    if (el && F) el.textContent = ` Eigener Test seit ${F.from}: ${fmt(F.year, 1)}\u00a0% pro Jahr investiert, mit eng nachgezogenem Stop nur ${fmt(F.trailYear, 1)}\u00a0%. Dafür ging es zwischendurch tiefer hinunter (${fmt(F.dd, 0)} statt ${fmt(F.trailDd, 0)}\u00a0%).`;
  }

  // ---------- Zeichnen ----------
  let ready = false;
  function render() {
    const host = $("ideasBody");
    if (!host || $("ideen").hidden) return;
    const d = data();
    if (!d || !S.get("stocks")) { host.innerHTML = `<article class="card"><div class="muted">${ready ? "Noch keine Kaufideen vorhanden. Sie entstehen mit dem nächsten Kursstand an einem Börsentag." : skel("Lade die Kaufideen …", 6)}</div></article>`; return; }
    const L = lists(), t = new Date(d.dataUpdated || d.updated).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
    redraw(host, buyCard(L, t) + soonCard(L) + newsCard() + restCard(L) + themeCard() + ledgerCard() + methodCard());
    fillTest();
    if (D.fillWhy) D.fillWhy(host);
    window.dispatchEvent(new Event("dtd:sections"));
  }
  document.addEventListener("click", e => {
    const f = e.target.closest("[data-idea-filter]"), m = e.target.closest("[data-idea-more]");
    if (f) { filter = f.dataset.ideaFilter; open.delete("now"); render(); const b = document.querySelector(`[data-idea-filter="${filter}"]`); if (b) b.focus({ preventScroll: true }); }
    if (m) {
      const k = m.dataset.ideaMore, opening = !open.has(k);
      if (opening) open.add(k); else open.delete(k);
      render();
      const card = $(k === "now" ? "ideenListe" : "bald");
      if (card && !opening) card.scrollIntoView({ block: "start" });
    }
  });
  let soon = 0;
  const later = () => { clearTimeout(soon); soon = setTimeout(() => S.quiet(render), 60); };
  for (const ev of ["dtd:plan", "dtd:portfolio"]) window.addEventListener(ev, later);
  window.addEventListener("dtd:shared", e => { if (["swing", "stocks", "fund", "firms", "fx", "recent"].includes(e.detail)) later(); });
  window.addEventListener("dtd:view", e => { if (e.detail === "ideen") render(); });
  D.firmHtml = firmHtml;
  D.startIdeas = async () => {
    render();
    await Promise.all([S.load("swing"), S.load("firms"), D.scoreReady ? D.scoreReady() : S.load("stocks")]);
    ready = true;
    render();
    S.load("fx").catch(() => null);
    if (D.model && !D.model.get()) D.model.load().then(fillTest);
  };
})();

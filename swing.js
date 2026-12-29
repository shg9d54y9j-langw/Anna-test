// ---------- Swing-Planer: Aktien mit ihrer Theorie für Swing-Trades über Monate – mit den Einstellungen für eToro ----------
// Daten: swing.json (Zweig stock-data; nach jedem Aktien-Datenlauf neu gerechnet von scripts/swing-planner.mjs) und
// data/firms.json (Firmen-Steckbriefe). Budget und Risiko je Trade stellt der Besitzer ein; das bleibt nur in diesem Browser.
(() => {
  const A = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const DOI = (doi, text) => A(`https://doi.org/${doi}`, text);
  const sign = (x, d = 1) => (Number.isFinite(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const pc = pcHtml;
  const price = x => (!Number.isFinite(x) ? "–" : x >= 1000 ? fmt(x, 0) : x >= 1 ? fmt(x, 2) : fmt(x, 4));
  const eur = x => (Number.isFinite(x) ? `${fmt(x, 0)} €` : "–");
  const dDate = iso => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "–");
  const link = (u, t) => (/^https:\/\//.test(u) ? A(esc(u), esc(t)) : esc(t));
  const firstSentence = s => { const m = /^(.+?[.!?])(?:\s|$)/.exec(s || ""); return m ? m[1] : s || ""; };
  const ACTIVE = ["buy", "wait", "alert"];
  const STATE = {
    buy: ["Kaufzone", "green"], wait: ["Order setzen", "yellow"], alert: ["Kursalarm", "yellow"],
    watch: ["Beobachten", ""], avoid: ["Finger weg", "red"], nodata: ["Keine Daten", ""],
  };
  const ROLE = { leader: "Marktführer", supplier: "Zulieferer", challenger: "Herausforderer", spec: "Spekulativ" };
  let data = null, firms = null, loading = false;

  // Budget und Risiko je Trade (nur im eigenen Browser gespeichert)
  const pref = { budget: 2000, risk: 1 };
  const saved = store.get("dtd-swing", {}) || {};
  if (Number.isFinite(saved.budget) && saved.budget >= 100 && saved.budget <= 1e7) pref.budget = saved.budget;
  if ([0.5, 1, 2].includes(saved.risk)) pref.risk = saved.risk;
  const savePref = () => store.set("dtd-swing", pref);

  // Betrag je Idee: höchstens pref.risk % des Budgets verlieren, wenn der Stop greift; spekulative Firmen mit halbem Risiko.
  // Höchstens 20 % des Budgets in einer Aktie (spekulativ 10 %), damit mehrere Ideen Platz haben.
  function size(s) {
    if (!(s.stopPct < 0)) return null;
    const spec = s.role === "spec", want = pref.budget * pref.risk / 100 * (spec ? 0.5 : 1), cap = pref.budget * (spec ? 0.1 : 0.2);
    const amount = Math.min(want / (-s.stopPct / 100), cap);
    return { amount, loss: amount * -s.stopPct / 100, capped: amount >= cap - 0.5, spec };
  }
  const themeInfo = () => (window.DTD.themeInfo ? window.DTD.themeInfo() : {});
  const themeName = (key, info) => (info[key] ? info[key].title : key.replace(/^\w+:/, ""));
  const themeChips = (s, info) => {
    const f = firms && firms.firms[s.sym];
    const keys = s.themes || [];
    const chips = keys.map(k => `<span class="chip-tag">${esc(themeName(k, info))}${k.startsWith("moon:") ? " · 1000 %-Idee" : ""}</span>`);
    if (!keys.length && f && f.theme) chips.push(`<span class="chip-tag">${esc(f.theme)}</span>`);
    if (s.src === "scan") chips.push(`<span class="chip-tag">Neu entdeckt${s.found ? ` seit ${dDate(s.found)}` : ""}</span>`);
    return chips.length ? `<div class="chip-tags">${chips.join("")}</div>` : "";
  };
  const label = s => (s.state === "buy" && s.earnSoon ? ["Zahlen abwarten", "yellow"] : STATE[s.state] || STATE.nodata);
  const entryText = s => ({
    market: `zum Marktpreis (jetzt ${price(s.entry)})`,
    limit: `per Order bei ${price(s.entry)}`,
    alert: `erst über ${price(s.entry)} (Kursalarm)`,
  })[s.entryType] || "–";
  function reason(s) {
    if (s.state === "avoid") return "Kurs unter dem 200-Tage-Schnitt, Trend fällt";
    if (s.why === "volatile") return `zu schwankungsreich – der Stop läge über ${data.rules.maxStopPct} % entfernt`;
    if (s.why === "correction") return "starker Rücksetzer weit unter den 50-Tage-Schnitt – Trend beschädigt";
    if (s.state === "nodata") return "zu wenige Kursdaten";
    return s.d200 > 0 ? "über dem 200er, aber 50er darunter oder Momentum schwach – Bestätigung abwarten" : "knapp unter dem 200er – Trend unklar";
  }
  // Theorie: Steckbrief der Firma oder – bei neu entdeckten – was die Daten sagen
  function thesis(s, full) {
    const f = firms && firms.firms[s.sym];
    if (f) {
      if (!full) return `<p class="small idea-why"><b>Theorie:</b> ${esc(firstSentence(f.why))}</p>`;
      return `<p class="small"><b>Was die Firma macht:</b> ${esc(f.what)}</p>
        <p class="small"><b>Warum diese Firma:</b> ${esc(f.why)}</p>
        <p class="small"><b>Worauf achten:</b> ${esc(f.watch)}</p>
        <p class="muted small">${ROLE[f.role] ? `${ROLE[f.role]} · ` : ""}Quelle: ${(f.src || []).map(([u, t]) => link(u, t)).join(" · ")}</p>`;
    }
    const parts = [`Momentum-Rang ${s.momRank ?? "–"} von 100`, `12 Monate ${sign(s.ret12m, 0)} %`];
    if (Number.isFinite(s.buy)) parts.push(`${fmt(s.buy, 0)} % der Analysten sagen Kauf`);
    if (Number.isFinite(s.surprise) && s.surprise > 0) parts.push(`Quartalszahlen ${sign(s.surprise, 0)} % über der Erwartung`);
    const txt = `Die Daten sprechen dafür: ${parts.join(", ")}. Welche Geschichte dahintersteckt, prüft die wöchentliche Recherche – danach steht hier ein Steckbrief mit Quellen.`;
    return `<p class="small idea-why"><b>Theorie:</b> ${full ? txt : `${parts.slice(0, 3).join(", ")}.`}</p>`;
  }
  // Kurs in der Währung der Börse und in Euro (plan.js)
  const cur = sym => (window.DTD.plan ? window.DTD.plan.sign(sym) : ""), two = (sym, v) => (window.DTD.plan ? window.DTD.plan.dual(sym, v) : `<b class="num">${price(v)}</b>`);
  function howTo(s, z) {
    const buy = s.state === "buy" && s.earnSoon
      ? `Erst nach den Quartalszahlen am ${dDate(s.earnSoon)} kaufen – an Zahlentagen springt der Kurs oft über den Stop hinweg. Danach gilt der Plan, wenn der Kurs noch in der Kaufzone liegt.`
      : s.entryType === "market" ? `Jetzt kaufen, etwa zu ${two(s.sym, s.entry)} – am besten mit einem Limit knapp darüber.`
      : s.entryType === "limit" ? `Eine Limit-Order bei ${two(s.sym, s.entry)} aufgeben. Gekauft wird, sobald der Kurs dorthin zurückfällt. Fällt er nicht, entgeht Ihnen nur ein überhitzter Kauf.`
      : `Erst kaufen, wenn der Kurs ${s.why === "high" ? "über das Jahreshoch" : "wieder über den 50-Tage-Schnitt"} steigt: ${two(s.sym, s.entry)}. <button type="button" class="btn ghost small-btn" data-alarm="${esc(s.sym)}" data-price="${s.entry}" data-why="${s.why === "high" ? "Ausbruch über das Jahreshoch" : "zurück über den 50-Tage-Schnitt"}">Kursalarm setzen</button>`;
    return `<div class="howto">
        <p class="howto-title">So geben Sie es beim Broker ein</p>
        <ol class="steps">
          <li><b>Kauf:</b> ${buy}</li>
          <li><b>Betrag:</b> ${z ? `rund <b class="num">${eur(z.amount)}</b>` : "–"}, ohne Hebel.${z && z.spec ? " Spekulative Firma: halbes Risiko." : ""}${z && z.capped ? " Auf den Höchstanteil je Aktie begrenzt." : ""}</li>
          <li><b>Stop:</b> gleich danach eine Stop-Order bei ${two(s.sym, s.stop)} (${pc(s.stopPct)}) für alle Stücke. Sie bleibt dort liegen.${z ? ` Greift sie, verlieren Sie etwa ${eur(z.loss)}.` : ""}</li>
          <li><b>Verkaufen,</b> wenn der Kurs unter der Verkaufslinie schließt, dem 200-Tage-Schnitt (heute ${two(s.sym, s.s200)}). Sie steigt mit der Aktie von selbst mit, ein festes Ziel gibt es nicht.</li>
          <li><b>Nachsehen:</b> nach 3 Monaten ohne Fortschritt, ob die Theorie noch stimmt; spätestens nach 12 Monaten neu entscheiden.</li>
        </ol>
        <p class="muted small">Bei Trade Republic und Scalable sind Kauf und Stop zwei Aufträge. Bei eToro tragen Sie den Stop gleich beim Kauf ein, „Take-Profit“ brauchen Sie nicht.</p>
      </div>`;
  }
  function dataLine(s) {
    const parts = [`Kurs ${price(s.last)}`, `12 Monate ${pc(s.ret12m, 0)}`, `3 Monate ${pc(s.ret3m, 0)}`, `Momentum-Rang ${s.momRank ?? "–"}`, `zum Jahreshoch ${pc(s.dHi52)}`];
    if (Number.isFinite(s.buy)) parts.push(`Analysten ${fmt(s.buy, 0)} % Kauf (${s.nRec})${Number.isFinite(s.recDelta) && Math.abs(s.recDelta) >= 5 ? `, ${sign(s.recDelta, 0)} Punkte zum Vormonat` : ""}`);
    if (s.earn) parts.push(`nächste Zahlen ${dDate(s.earn)}`);
    return `<p class="muted small">${parts.join(" · ")}</p>`;
  }
  // eine Zeile je Aktie: Name, Zustand und Betrag, Einstieg und Stop – Theorie, Marken und eToro-Einstellungen beim Antippen
  const num = (l, v) => `<div><span>${l}</span> <span class="num">${v}</span></div>`;
  function card(s, info) {
    const [lab, cls] = label(s), z = size(s), n = window.DTD.score && window.DTD.score(s.sym);
    const isNew = s.since && data && s.since === data.updated.slice(0, 10) && s.state === "buy";
    return foldRow({
      key: `sw-${s.sym}`, name: shortName(s.name || s.sym), sub: s.sym, cls: "idea swing-card", attrs: ` data-sym="${esc(s.sym)}"`, tag: isNew ? `<i class="pf-n">neu</i>` : "",
      state: `<span class="light ${cls}">${lab}</span>`, mid: z ? `ca. ${eur(z.amount)}` : "", val: `${price(s.entry)}${cur(s.sym)}`, small: `Stop ${pc(s.stopPct, 0)}`,
      body: `${themeChips(s, info)}
        ${thesis(s, false)}
        <div class="pf-nums">${num(s.entryType === "market" ? "Kauf zum Marktpreis" : s.entryType === "limit" ? "Kauf mit Limit" : "Kauf erst ab", two(s.sym, s.entry))}${num("Stop", `${two(s.sym, s.stop)} ${pc(s.stopPct)}`)}${num("Verkaufslinie, steigt mit", `${two(s.sym, s.s200)} ${pc((s.s200 / s.entry - 1) * 100)}`)}${num("Betrag", `<b>${z ? eur(z.amount) : "–"}</b>`)}${n && Number.isFinite(n.note) ? num("Gesamtnote", `<b class="w-note ${window.DTD.scoreTone(n.note)}">${n.note}</b> <span class="muted">von 100</span>`) : ""}</div>
        <details class="swing-more" data-keep="swm-${esc(s.sym)}"><summary>Theorie, Daten und Schritte beim Broker</summary>
          ${thesis(s, true)}
          ${dataLine(s)}
          ${howTo(s, z)}
        </details>
        <details class="swing-more swing-chart" data-tv="${esc(s.tv || s.sym)}"><summary>Diagramm</summary>
          ${window.DTD.levelLadder ? window.DTD.levelLadder([
            { label: "Kurs jetzt", v: s.last, kind: "now" },
            s.entryType !== "market" ? { label: s.entryType === "limit" ? "Kauf-Order" : "Kursalarm", v: s.entry, kind: "buy" } : null,
            { label: "Stop Loss", v: s.stop, kind: "stop" },
            { label: "50-Tage-Schnitt", v: s.s50, kind: "avg" },
            { label: "Verkaufslinie (Ø 200)", v: s.s200, kind: "stop" },
            { label: "52-Wochen-Hoch", v: s.hi52, kind: "range" },
            { label: "52-Wochen-Tief", v: s.lo52, kind: "range" },
          ], `Kauf, Stop und Verkaufslinie · Kurs vom ${dDate(s.asOf)}`) : ""}
          <div class="big-chart" id="swChart-${esc(s.sym.replace(/[^A-Za-z0-9_-]/g, "_"))}"></div>
          <p class="small muted">Tageskerzen der letzten 12 Monate, live von TradingView.</p>
        </details>
        <div class="btn-row pf-actions"><button type="button" class="btn ghost" data-open="${esc(s.sym)}">Aktien-Check</button>${window.DTD.watch ? window.DTD.watch.button(s.sym) : ""}</div>`,
    });
  }
  // info: Anzahl der Aktien oder eine kurze Angabe; nur die Kaufzone ist von Anfang an offen
  const section = (name, title, sub, body, info) => `<article class="card" data-section="${name}" data-fold="sw${name.replace(/[^A-Za-z]/g, "")}"${name === "Kaufzone" ? " data-fold-open" : ""}>
      <div class="card-head"><h2 class="card-title">${title}</h2>${info === undefined ? "" : `<span class="muted small">${typeof info === "number" ? `${info} ${info === 1 ? "Aktie" : "Aktien"}` : info}</span>`}</div>
      ${sub ? `<p class="muted small" style="margin:0 0 12px">${sub}</p>` : ""}${body}
    </article>`;
  const cards = (list, info, empty) => (list.length ? `<div class="pf-list">${list.map(s => card(s, info)).join("")}</div>` : `<p class="muted">${empty}</p>`);

  function standLine() {
    const t = new Date(data.dataUpdated || data.updated).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
    return `<p class="stand-line muted small">Kurse vom ${t} Uhr · ${data.setups.length} Firmen geprüft</p>`;
  }
  function headCard() {
    const theory = data.setups.filter(s => s.src === "theory"), n = st => theory.filter(s => s.state === st).length;
    return `<article class="card" data-section="Einstellungen" data-fold="swEinstellungen">
      <div class="card-head"><h2 class="card-title">Budget und Risiko</h2><span class="muted small">${eur(pref.budget)} · ${fmt(pref.risk, pref.risk % 1 ? 1 : 0)} %</span></div>
      <p class="small">Jede Firma hat eine Theorie (warum sie profitieren sollte) – gekauft wird aber nur, wenn der Kurstrend sie bestätigt. Heute: <b>${n("buy")}</b> in der Kaufzone, <b>${n("wait") + n("alert")}</b> bald kaufbar, <b>${n("watch")}</b> zum Beobachten, <b>${n("avoid")}</b> Finger weg.${n("buy") < 3 ? " Wenige Käufe sind Absicht: Die Regeln kaufen nur im Aufwärtstrend und warten in Korrekturen ab." : ""}</p>
      ${data.preview ? `<p class="hint">Vorschau aus den Kursen vom ${dDate(data.dataUpdated)}. Ab dem nächsten Aktien-Datenlauf rechnet der Planer zweimal pro Börsentag selbst neu, und die Bilanz der Signale beginnt.</p>` : ""}
      <div class="calc" style="margin-top:12px">
        <label>Ihr Budget für Swing-Trades (€)<input id="swingBudget" type="number" inputmode="numeric" min="100" step="100" value="${pref.budget}"></label>
        <label>Risiko je Idee, wenn der Stop greift<select id="swingRisk">${[0.5, 1, 2].map(r => `<option value="${r}"${r === pref.risk ? " selected" : ""}>${fmt(r, r % 1 ? 1 : 0)} % des Budgets (${eur(pref.budget * r / 100)})</option>`).join("")}</select></label>
      </div>
      <p class="hint">Daraus rechnet der Planer den Betrag je Idee: Greift der Stop, verlieren Sie höchstens das gewählte Risiko. Höchstens 20 % des Budgets in einer Aktie, spekulative Firmen mit halbem Risiko. Profis riskieren selten mehr als 1–2 % je Trade.</p>
    </article>`;
  }
  function themeCard(info) {
    const LAB = { tail: ["Rückenwind", "green"], mixed: ["Gemischt", "yellow"], head: ["Gegenwind", "red"], nodata: ["Keine Daten", ""] };
    const rows = data.themes.map(t => {
      const [lab, cls] = LAB[t.status] || LAB.nodata;
      const share = t.n ? t.up / t.n : 0;
      return `<div class="trow">
        <div class="trow-name"><b>${esc(themeName(t.key, info))}</b> <span class="muted small">${t.kind === "moon" ? "1000 %-Idee" : "Sparte"}</span></div>
        <div class="trow-state"><span class="light ${cls}">${lab}</span></div>
        <div class="trow-num small"><span class="meter" role="img" aria-label="${t.up} von ${t.n} im Aufwärtstrend"><b style="width:${Math.round(share * 100)}%"></b></span>${t.up} von ${t.n} im Aufwärtstrend</div>
        <div class="trow-num small">3 Monate ${pc(t.med3m, 0)}</div>
        <div class="trow-top">${t.top.length ? t.top.map(s => nameChip(s)).join(" ") : `<span class="muted small">nichts kaufbar</span>`}</div>
      </div>`;
    }).join("");
    return section("Theorien", "Theorien mit Rückenwind", "Welche Theorien der Markt gerade bestätigt. Rückenwind heißt: Mindestens 60 % der Firmen einer Theorie sind im Aufwärtstrend und der Median der letzten 3 Monate ist im Plus. Die Einschätzung der Theorie selbst steht auf der Theorie-Seite – hier zählt, ob der Markt ihr gerade folgt. Rechts die kaufbaren Firmen.",
      `<div class="trows">${rows}</div>`, `${data.themes.filter(t => t.status === "tail").length} von ${data.themes.length}`);
  }
  function restCard(list, info) {
    const missing = (data.missing || []).map(sym => {
      const f = firms && firms.firms[sym];
      return f && f.tv ? `<a class="chip-btn ext" href="https://www.tradingview.com/symbols/${encodeURIComponent(f.tv.replace(":", "-"))}/" target="_blank" rel="noopener noreferrer" title="${esc(f.listing || "")}">${esc(sym)} ↗</a>` : `<span class="chip-btn off" title="noch nicht in den Aktien-Daten">${esc(sym)}</span>`;
    }).join(" ");
    const groups = new Map();
    for (const s of list) { const r = reason(s); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(s); }
    const order = s => (s.state === "avoid" ? 2 : s.why ? 0 : 1);
    const blocks = [...groups.entries()].sort((a, b) => order(a[1][0]) - order(b[1][0])).map(([r, xs]) => {
      const [lab, cls] = label(xs[0]);
      const chips = xs.map(s => nameChip(s.sym, s.name, pc(s.ret3m, 0), `${s.name || s.sym} – ${(s.themes || []).map(k => themeName(k, info)).join(", ")}`)).join(" ");
      return `<div class="rest-group"><p class="small"><span class="light ${cls}">${lab}</span> ${r} <span class="muted">(${xs.length})</span></p><div class="chips">${chips}</div></div>`;
    }).join("");
    return section("Abwarten", "Abwarten oder meiden", "Die Theorie mag stimmen, der Kurs bestätigt sie gerade nicht. Die Zahl ist die Rendite der letzten 3 Monate. <b>Halten Sie eine davon?</b> Bei „Finger weg“ den Verkauf prüfen – unter dem 200-Tage-Schnitt verkauft auch der Planer.",
      (blocks || `<p class="muted">Keine.</p>`)
      + (missing ? `<p class="small" style="margin-top:14px"><b>Ohne tägliche Kursdaten</b> (andere Börse oder noch nicht erfasst):</p><div class="chips">${missing}</div>` : ""), list.length);
  }
  // Bilanz der Verkaufsregel, die gerade gilt. Trades der alten Regel (Stop nachgezogen, Hälfte am Ziel) stehen getrennt darunter;
  // solange der Datenlauf noch im alten Format liefert, ist die neue Bilanz leer.
  function ledgerCard() {
    const L0 = data.ledger, now = L0.rule === "fix", isNew = t => t.rule === "fix", L = { startedAt: L0.startedAt, open: L0.open.filter(isNew), closed: L0.closed.filter(isNew) }, S = now ? L0.stats || {} : {};
    const O = L0.old || (now ? null : { ...(L0.stats || {}), from: L0.startedAt, to: data.updated }), oldClosed = L0.closed.filter(t => !isNew(t));
    const lineOf = sym => { const s = data.setups.find(x => x.sym === sym); return s && s.s200 > 0 ? price(s.s200) : "–"; };
    const kpi = (lbl, val) => `<div class="kpi"><div class="lbl">${lbl}</div><div class="val">${val}</div></div>`;
    const open = L.open.map(t => `<tr><td>${whoBtn(t.sym)}<div class="muted small">seit ${dDate(t.opened)}</div></td><td class="num">${price(t.entry)}</td><td class="num">${price(t.stop)}</td><td class="num opt">${lineOf(t.sym)}</td><td class="num">${pc(t.ret)}</td></tr>`).join("");
    const done = list => (list.length ? `<div class="table-wrap"><table class="swing-ledger"><thead><tr><th>Aktie</th><th class="num">Ergebnis</th><th>Grund</th></tr></thead><tbody>${list.slice(0, 12).map(t => `<tr><td>${whoBtn(t.sym)}<div class="muted small">${dDate(t.opened)} – ${dDate(t.closed)}</div></td><td class="num">${pc(t.ret)}</td><td class="wrap small">${esc(t.exitB.why)}</td></tr>`).join("")}</tbody></table></div>` : "");
    const closed = done(L.closed);
    const old = O && (O.n || O.open) ? `<details class="scr-more" data-keep="swOld"><summary>Alte Verkaufsregel: ${O.n || 0} abgeschlossen</summary><div>
        <p class="small">Vom ${dDate(O.from)} bis ${dDate(O.to)} wurde der Stop nachgezogen und die Hälfte am Ziel verkauft.${O.n ? ` Von ${O.n} Käufen ${Math.round(O.n * (O.winRate || 0) / 100) === 1 ? "endete einer" : `endeten ${Math.round(O.n * (O.winRate || 0) / 100)}`} mit Gewinn, im Schnitt ${pc(O.avgRet)} je Trade.` : ""}${O.open ? ` ${O.open} ${O.open === 1 ? "ist" : "sind"} noch offen (Ø ${pc(O.openRet)}) und ${O.open === 1 ? "läuft" : "laufen"} nach der alten Regel aus.` : ""}</p>
        <p class="small">Das war schwach. Im Test mit rund 1.000 Aktien schnitt die neue Regel deutlich besser ab. Ob sie das auch hier tut, zeigt die neue Bilanz.</p>${done(oldClosed)}</div></details>` : "";
    return section("Bilanz", "Bilanz der Signale", `Jedes Kaufsignal wird verfolgt, als hätte man es genau so umgesetzt: fester Stop, Verkauf unter der Verkaufslinie, nach Kosten (${fmt(data.rules.cost, 1)} % je Trade). So sehen Sie ehrlich, ob die Regeln funktionieren. ${now ? `Läuft seit ${dDate(L.startedAt)}.` : "Beginnt mit dem nächsten Datenlauf."}`,
      `<div class="stats">${kpi("Abgeschlossen", S.n || 0)}${kpi("Trefferquote", S.n ? `${fmt(S.winRate, 0)} %` : "–")}${kpi("Ø je Trade", S.n ? pc(S.avgRet) : "–")}${kpi("Offen", `${S.open || 0}${Number.isFinite(S.openRet) ? ` · ${pc(S.openRet)}` : ""}`)}</div>
      ${open ? `<h3 class="swing-h3">Offene Signale</h3><div class="table-wrap"><table class="swing-ledger"><thead><tr><th>Aktie</th><th class="num">Kauf</th><th class="num">Stop</th><th class="num opt">Verkaufslinie</th><th class="num">Stand</th></tr></thead><tbody>${open}</tbody></table></div>` : `<p class="muted" style="margin-top:12px">Noch keine offenen Signale – das erste kommt, sobald eine Firma in die Kaufzone läuft.</p>`}
      ${closed ? `<h3 class="swing-h3">Zuletzt abgeschlossen</h3>${closed}` : ""}
      ${S.n >= 5 && S.theory && S.scan && S.theory.n && S.scan.n ? `<p class="hint">Mit Theorie: ${S.theory.n} Trades, Ø ${sign(S.theory.avgRet)} %. Neu entdeckt: ${S.scan.n} Trades, Ø ${sign(S.scan.avgRet)} %.</p>` : ""}${old}`, S.n ? `${S.n} abgeschlossen` : `${S.open || 0} offen`);
  }
  function methodCard() {
    const R = data.rules;
    return `<article class="card" data-section="Regeln" data-fold="swRegeln">
      <div class="card-head"><h2 class="card-title">Die Regeln</h2><span class="muted small">und warum</span></div>
      <ul class="checklist">
        <li><b>Theorie plus Trend:</b> Eine gute Geschichte allein reicht nicht. Gekauft wird nur, wenn der Kurs über dem 200-Tage-Schnitt liegt, der 50er darüber und das Momentum (12 bis 1 Monat) positiv ist. Aktien mit starkem Momentum laufen im Schnitt 3–12 Monate weiter (${DOI("10.1111/j.1540-6261.1993.tb04702.x", "Jegadeesh &amp; Titman 1993")}), besonders nahe am 52-Wochen-Hoch (${DOI("10.1111/j.1540-6261.2004.00695.x", "George &amp; Hwang 2004")}).</li>
        <li><b>Kaufzone statt Hinterherlaufen:</b> zwischen dem 50-Tage-Schnitt und 2 Tagesspannen (ATR) darüber, am Jahreshoch bis 3 ATR. Liegt der Kurs höher, ist er überhitzt – dann eine Order an der Obergrenze der Zone. Für Käufe über dem aktuellen Kurs (Ausbruch, Rückkehr über den 50er) genügt ein Kursalarm.</li>
        <li><b>Stop ${R.stopAtr} ATR unter dem Kauf, und dort bleibt er:</b> Platz für normale Schwankungen, aber kein großer Verlust. Ein Stop um 10 % hat Momentum-Crashs in der Forschung stark gedämpft (${A("https://doi.org/10.2139/ssrn.2407199", "Han, Zhou &amp; Zhu, Arbeitspapier")}, vor Kosten); Stops helfen vor allem, wenn Kurse Trends haben (${DOI("10.1016/j.finmar.2013.07.001", "Kaminski &amp; Lo 2014")}). Läge der Stop weiter als ${R.maxStopPct} % entfernt, wartet der Planer: In unruhigen Phasen bricht Momentum am ehesten ein (${DOI("10.1016/j.jfineco.2014.11.010", "Barroso &amp; Santa-Clara 2015")}).</li>
        <li><b>Kein Ziel, sondern eine Verkaufslinie:</b> Verkauft wird, wenn der Kurs unter dem 200-Tage-Schnitt schließt; spätestens nach 12 Monaten wird neu entschieden. Die Linie steigt mit der Aktie mit. Anleger verkaufen Gewinner sonst zu früh und halten Verlierer zu lange (${DOI("10.1111/j.1540-6261.1985.tb05002.x", "Shefrin &amp; Statman 1985")}).<span id="swTest"></span></li>
        <li><b>Vor Quartalszahlen warten:</b> In den ${R.earnDays} Tagen vor Zahlen keine neuen Käufe – Kurssprünge über den Stop hinweg sind dann häufig.</li>
        <li><b>Was schiefgehen kann:</b> Seltene, heftige Momentum-Crashs bleiben das größte Risiko (${DOI("10.1016/j.jfineco.2015.12.002", "Daniel &amp; Moskowitz 2016")}). Und die meisten Käufe enden mit einem kleinen Verlust; wenige große Gewinner müssen das ausgleichen.</li>
        <li><b>Immer aktuell:</b> Kurse und Zustände rechnet der Planer an jedem Börsentag zweimal neu, aus eToro-Daten und Finnhub (Analysten, Quartalszahlen). Jede Woche sucht eine Recherche neue Firmen und Theorien mit Quellen und prüft die Steckbriefe der neu Entdeckten.</li>
      </ul>
      <p class="hint">Keine Anlageberatung – mechanische Regeln, die auch oft danebenliegen; deshalb hat jede Idee einen Stop, und die Bilanz zeigt ehrlich, wie sie abschneiden. Stand der Firmen-Steckbriefe: ${dDate(data.firmsAsOf)}.</p>
    </article>`;
  }

  // Satz zum Regel-Test (model.json, erst auf dieser Seite geladen)
  function fillTest() {
    const M = window.DTD.model, el = $("swTest"), F = M && M.ruleFacts ? M.ruleFacts() : null;
    if (el && F) el.textContent = ` Eigener Test seit ${F.from}: ${fmt(F.year, 1)} % pro Jahr investiert, mit eng nachgezogenem Stop nur ${fmt(F.trailYear, 1)} %. Dafür ging es zwischendurch tiefer hinunter (${fmt(F.dd, 0)} statt ${fmt(F.trailDd, 0)} %).`;
  }
  function render() {
    const host = $("swingBody");
    if (!host) return;
    if (!data) { host.innerHTML = `<article class="card"><div class="muted">${loading ? skel("Lade den Swing-Plan …", 6) : "Noch kein Swing-Plan vorhanden – er entsteht beim nächsten Aktien-Datenlauf (Mo–Fr gegen 6 und 14:35 Uhr)."}</div></article>`; return; }
    const info = themeInfo(), theory = data.setups.filter(s => s.src === "theory");
    const buyNow = theory.filter(s => s.state === "buy" && !s.earnSoon);
    const soon = theory.filter(s => (s.state === "buy" && s.earnSoon) || s.state === "wait" || s.state === "alert");
    const found = data.setups.filter(s => s.src === "scan");
    const rest = theory.filter(s => !ACTIVE.includes(s.state));
    redraw(host, standLine()
      + section("Kaufzone", "Jetzt in der Kaufzone", "Theorie und Trend passen, der Kurs ist nicht überhitzt. Die stärksten zuerst.", cards(buyNow, info, "Heute liegt keine Firma der Theorie-Seite in der Kaufzone."), buyNow.length)
      + section("Bald kaufbar", "Bald kaufbar", "Im Aufwärtstrend, aber noch nicht jetzt: Order oder Kursalarm setzen.", cards(soon, info, "Zurzeit keine."), soon.length)
      + section("Neu entdeckt", "Neu entdeckt", `Starke Aktien ohne Steckbrief, aus rund ${fmt(700, 0)} beliebten Aktien: Momentum unter den besten 10 %, Aufwärtstrend, höchstens 10 % unter dem Jahreshoch, Analysten nicht skeptisch. Die wöchentliche Recherche prüft die Geschichte dahinter.`, cards(found, info, "Heute erfüllt keine Aktie ohne Steckbrief alle Bedingungen."), found.length)
      + restCard(rest, info) + headCard() + themeCard(info) + ledgerCard() + methodCard());
    fillTest();
    if (window.DTD.model && !window.DTD.model.get()) window.DTD.model.load().then(fillTest);
    host.querySelectorAll("[data-alarm]").forEach(b => b.addEventListener("click", () => {
      const ok = window.DTD.addAlarm && window.DTD.addAlarm(b.dataset.alarm, "up", Number(b.dataset.price), `Swing-Planer: ${b.dataset.why}`);
      if (ok) { b.textContent = "Alarm gesetzt ✓"; b.disabled = true; toast("Kursalarm", `${b.dataset.alarm}: Alarm bei ${b.dataset.price} gesetzt – zu sehen unter Werkzeuge.`, 5000); }
    }));
    // Kursdiagramm erst laden, wenn „Diagramm“ geöffnet wird
    host.querySelectorAll("details.swing-chart").forEach(d => d.addEventListener("toggle", () => {
      const el = d.querySelector(".big-chart");
      if (d.open && el && !el.dataset.loaded && window.DTD.bigChart) { el.dataset.loaded = "1"; window.DTD.bigChart(el.id, d.dataset.tv); }
    }));
    const budget = $("swingBudget"), risk = $("swingRisk");
    if (budget) budget.addEventListener("change", () => { const v = Number(budget.value); if (Number.isFinite(v) && v >= 100 && v <= 1e7) { pref.budget = Math.round(v); savePref(); render(); } else budget.value = pref.budget; });
    if (risk) risk.addEventListener("change", () => { pref.risk = Number(risk.value); savePref(); render(); });
    window.dispatchEvent(new Event("dtd:sections"));
  }

  async function load(force = false) {
    if (loading || (data && !force)) return;
    loading = true;
    if (!data) render();
    // gemeinsamer Lader (data.js): Swing- und Firmen-Daten nur einmal übers Netz
    const S = window.DTD.shared;
    const [next, f] = await Promise.all([S.load("swing", force), firms ? Promise.resolve(firms) : S.load("firms"),
      window.DTD.scoreReady ? window.DTD.scoreReady() : null]);   // Gesamtnote in den Karten
    if (f && f.firms) firms = f;
    if (!S.get("fx")) S.load("fx").then(d => { if (d && data) render(); }).catch(() => null);   // Euro-Kurse für die Schritte beim Broker
    loading = false;
    if (data && next && next.updated === data.updated) return;   // nichts Neues
    data = next || data;
    render();
  }
  window.DTD.startSwing = () => load(false);
  window.DTD.reloadSwing = () => load(true);
})();

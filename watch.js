// ---------- Watchlist: Stern bei jeder Aktie, eigene Seite im Depot und kurze Liste auf der Startseite ----------
// Bleibt nur in diesem Browser (localStorage, Schlüssel dtd-watch) – wie das Depot nirgends hochgeladen.
(() => {
  const KEY = "dtd-watch";
  const SYM = /^[A-Z0-9][A-Z0-9.\-_:]{0,24}$/;
  const S = window.DTD.shared;
  const list = () => { const l = store.get(KEY, []); return Array.isArray(l) ? l.filter(s => typeof s === "string" && SYM.test(s)).slice(0, 80) : []; };
  const has = sym => list().includes(sym);
  const sign = (x, d = 1) => (Number.isFinite(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const pc = pcHtml;
  const price = x => (!Number.isFinite(x) ? "–" : x >= 1000 ? fmt(x, 0) : x >= 1 ? fmt(x, 2) : fmt(x, 4));
  const dDate = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  const starTitle = on => (on ? "Von der Watchlist nehmen" : "Auf die Watchlist setzen");
  const star = (sym, cls = "") => { const on = has(sym); return `<button type="button" class="star ${cls}" data-watch="${esc(sym)}" aria-pressed="${on}" title="${starTitle(on)}" aria-label="${esc(sym)}: ${starTitle(on)}">${on ? "★" : "☆"}</button>`; };
  // Knopf mit Text für aufgeklappte Zeilen
  const btnText = on => (on ? "★ Auf der Watchlist" : "☆ Watchlist");
  const button = sym => { const on = has(sym); return `<button type="button" class="btn ghost" data-watch="${esc(sym)}" data-watch-text="1" aria-pressed="${on}">${btnText(on)}</button>`; };
  function toggle(sym) {
    const l = list(), on = !l.includes(sym);
    store.set(KEY, on ? [sym, ...l] : l.filter(s => s !== sym));
    document.querySelectorAll("[data-watch]").forEach(b => { if (b.dataset.watch !== sym || b.dataset.watchText === "") return; if (b.dataset.watchText) { b.setAttribute("aria-pressed", String(on)); b.textContent = btnText(on); return; } b.setAttribute("aria-pressed", String(on)); b.textContent = on ? "★" : "☆"; b.title = starTitle(on); b.setAttribute("aria-label", `${sym}: ${starTitle(on)}`); });
    toast("Watchlist", on ? `${sym} ist jetzt auf Ihrer Watchlist.` : `${sym} von der Watchlist genommen.`, 3500);
    render();
    window.dispatchEvent(new CustomEvent("dtd:watch", { detail: { sym, on } }));
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-watch]");
    if (!b || !b.dataset.watch) return;
    e.preventDefault();
    e.stopPropagation();
    toggle(b.dataset.watch);
  });

  // Eine Zeile je Aktie: links Name und Plan (wann, wie viel), rechts Kurs und Tag. Auf der Seite „Watchlist“ klappt sie auf (Satz zum
  // Einstieg, Betrag und Verkauf, Note, Knöpfe), auf der Startseite führt sie direkt zur Seite der Aktie. Was jetzt zu tun ist, steht
  // vorn: Kaufzone, dann Limit-Kauf und Kursalarm; bei Gleichstand die zuletzt gemerkte.
  const RANK = { buy: 0, wait: 1, alert: 2, long: 3, watch: 4, avoid: 5, nodata: 6 };
  const sorted = () => { const P = window.DTD.plan, at = s => { const p = P && S.item(s) ? P.get(s) : null; return p && RANK[p.state] !== undefined ? RANK[p.state] : 7; }; return list().map((s, i) => [s, at(s), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(r => r[0]); };
  const SHORT = { buy: "Kaufzone", wait: "Limit-Kauf", alert: "Alarm setzen", watch: "Beobachten", avoid: "Finger weg", nodata: "Zu wenig Daten" };
  function head(sym, x, plan) {
    const P = window.DTD.plan, much = plan && P ? P.amount(plan) : "", amt = much ? ` · ${much}` : "";
    const cur = x && window.DTD.pfCurrency ? window.DTD.pfCurrency(sym) : "";
    const days = x && x.earn && x.earn.date ? Math.round((Date.parse(`${x.earn.date}T12:00:00Z`) - Date.now()) / 864e5) : null;
    return `<span class="pf-who"><b>${esc(nameOf(sym))}</b>${days !== null && days >= 0 && days <= 14 ? `<i class="pf-n">Zahlen ${days === 0 ? "heute" : dDate(x.earn.date)}</i>` : ""}<small>${esc(sym)}</small></span>
      <span class="pf-state">${plan && P ? `<span class="light ${P.label(plan)[1]}">${plan.state === "avoid" || plan.state === "long" ? P.label(plan)[0] : SHORT[plan.state] || SHORT.nodata}${amt}</span>` : `<span class="light">Noch keine Daten</span>`}</span>
      <span class="pf-worth"><b class="num">${x ? `${price(x.last)}${cur ? ` <i>${esc(CUR[cur] || cur)}</i>` : ""}` : "–"}</b><small class="num">${x && fin(x.chg1d) ? pc(x.chg1d) : ""}</small></span>`;
  }
  const CUR = { USD: "$", EUR: "€", GBP: "£", GBX: "p", CHF: "CHF" };
  const fin = Number.isFinite;
  function row(sym, compact = false) {
    const x = S.item(sym), P = window.DTD.plan, plan = P && x ? P.get(sym) : null;
    if (compact) return `<button type="button" class="pf-row w-row w-link" data-open="${esc(sym)}" data-sym="${esc(sym)}">${head(sym, x, plan)}</button>`;
    const s = window.DTD.score ? window.DTD.score(sym) : null;
    // Trend wie im Screener: aufwärts = über dem 200er, 50er über dem 200er, Momentum positiv
    const s50 = x && fin(x.d50) ? x.last / (1 + x.d50 / 100) : null, s200 = x && fin(x.d200) ? x.last / (1 + x.d200 / 100) : null;
    const trend = s50 === null || s200 === null ? null : x.d200 > 0 && s50 > s200 && x.mom > 0 ? ["Aufwärts", "green"] : x.d200 < 0 && (s50 < s200 || x.mom < 0) ? ["Abwärts", "red"] : ["Offen", "yellow"];
    const much = plan && P.howMuch ? P.howMuch(plan) : "";
    return `<details class="pf-card w-row" data-sym="${esc(sym)}" data-keep="w-${esc(sym)}"><summary class="pf-row">${head(sym, x, plan)}</summary>
      <div class="pf-body">${x ? `
        ${Math.abs(x.chg1d) >= 4 ? `<div class="why" data-why="${esc(sym)}"></div>` : ""}
        ${plan ? `<div><p><b>${esc(P.when(plan))}</b></p>${much ? `<p class="small">${esc(much)}</p>` : ""}</div>` : ""}
        <div class="pf-nums">
          ${s && fin(s.note) ? `<div><span>Gesamtnote</span> <span><b class="w-note ${window.DTD.scoreTone(s.note)}">${s.note}</b> <span class="muted">von 100</span></span></div>` : ""}
          ${trend ? `<div><span>Trend</span> <span class="light ${trend[1]}">${trend[0]}</span></div>` : ""}
          <div><span>12 Monate</span> <span class="num">${pc(x.ret12m, 0)}</span></div>
        </div>` : `<p class="small">Kennzahlen erscheinen nach dem nächsten Datenlauf, sofern es die Aktie bei eToro gibt.</p>`}
        <div class="btn-row pf-actions">
          <button type="button" class="btn ghost" data-open="${esc(sym)}">Zur Aktie</button>
          ${plan && plan.alarm ? `<button type="button" class="btn ghost" data-plan-alarm="${esc(sym)}">${plan.state === "buy" ? "Stop-Alarm setzen" : "Alarm setzen"}</button>` : ""}
          <button type="button" class="btn ghost" data-watch="${esc(sym)}" data-watch-text aria-pressed="true">Entfernen</button>
        </div>
      </div></details>`;
  }
  function render() {
    const host = $("watchBody");
    if (!host || $("watchlist").hidden) return;
    const l = sorted();
    redraw(host, l.length
      ? `<article class="card"><div class="card-head"><h2 class="card-title">Ihre Watchlist</h2><span class="muted small">${l.length} ${l.length === 1 ? "Aktie" : "Aktien"}</span></div><div class="pf-list">${l.map(s => row(s)).join("")}</div><p class="hint">Betrag: Greift der Stop, verlieren Sie höchstens ${window.DTD.plan ? fmt(window.DTD.plan.cfg().risk, window.DTD.plan.cfg().risk % 1 ? 1 : 0) : 1} % Ihres Depots. Antippen zeigt Stop, Verkaufslinie und Gründe.</p></article>`
      : `<article class="card"><p class="small">Noch leer. Tippen Sie bei einer Aktie auf den Stern ☆, dann steht hier, wann und mit wie viel Sie einsteigen. Oder sagen Sie Mia: „Setz Apple auf die Watchlist.“</p><div class="btn-row"><a class="btn" href="#suchen">Aktie suchen</a><a class="btn ghost" href="#ideen">Kaufideen ansehen</a></div></article>`);
    if (window.DTD.fillWhy) window.DTD.fillWhy(host);
  }
  window.DTD.watch = { list, sorted, has, toggle, star, button, row };
  window.DTD.renderWatch = () => S.all().then(() => (window.DTD.scoreReady ? window.DTD.scoreReady() : null)).then(render);
  window.addEventListener("dtd:shared", () => render());
  window.addEventListener("dtd:plan", () => render());
  window.addEventListener("dtd:view", e => { if (e.detail === "watchlist") window.DTD.renderWatch(); });
})();

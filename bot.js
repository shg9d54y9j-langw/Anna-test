// ---------- Trend-Bot: Status, Start/Stopp, heutige Signale, Rückblick-Test, Bot-Tagebuch, Forschung ----------
// Daten: trend-bot.json vom Zweig trend-data (schreibt der Workflow „Trend-Bot“ einmal pro Börsentag).
(() => {
  const RAW = "https://raw.githubusercontent.com/shg9d54y9j-langw/Anna-test/trend-data/trend-bot.json";
  const WORKFLOW = "https://github.com/shg9d54y9j-langw/Anna-test/actions/workflows/trend-bot.yml";
  const SECRETS = "https://github.com/shg9d54y9j-langw/Anna-test/settings/secrets/actions";
  const VARIABLES = "https://github.com/shg9d54y9j-langw/Anna-test/settings/variables/actions";
  const get = url => fetch(url, { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const sign = (x, d = 1) => (Number.isFinite(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const pct = (x, d = 0) => (Number.isFinite(x) ? `${fmt(x * 100, d)} %` : "–");
  const cls = x => (x < 0 ? "down" : x > 0 ? "up" : "");
  const v = t => `<code>${esc(t)}</code>`;
  const SRC = (href, text) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const DOI = (doi, text) => SRC(`https://doi.org/${doi}`, text);
  const dateDe = d => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }) : "–");
  const dayDe = d => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "long" }) : "–");
  const timeDe = d => (d ? new Date(d).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "–");
  let st = null, loading = false, range = null;   // Standard: der längste Rückblick (aussagekräftiger als wenige Jahre)

  // Vergleichsdepot im Rückblick: 60/40 (der Kern allein) – ältere Stände: alle 6 ETFs gleich gewichtet
  const benchLabel = bt => (bt && bt.benchName === "60/40" ? "60/40 fest (Kern allein)" : "Alle 6 ETFs gleich gewichtet");
  const benchShort = bt => (bt && bt.benchName === "60/40" ? "60/40" : "6 ETFs");
  // nächster planmäßiger Lauf: Mo–Fr 14:17 UTC (London und Frankfurt offen)
  function nextRun() {
    const t = new Date();
    for (let i = 0; i < 8; i++) {
      const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + i, 14, 17));
      if (d > t && d.getUTCDay() % 6 !== 0) return d;
    }
    return null;
  }

  function status() {
    if (!st) return { light: "", text: "Lädt", title: "Trend-Bot", sub: "" };
    if (st.setup === false) return { light: "red", text: "Nicht eingerichtet", title: "Bot-Schlüssel fehlt", sub: "Zum Starten braucht der Bot einen eToro-Schlüssel nur für das Demokonto – Anleitung unten, drei Schritte." };
    if (st.enabled && st.stopRequested) return { light: "yellow", text: "Wird gestoppt", title: "Verkauft gerade seine Positionen", sub: "Beim nächsten Lauf sind alle Bot-Positionen geschlossen." };
    if (st.enabled) return { light: "green", text: "Läuft · Demokonto", title: "Handelt selbstständig", sub: `Seit ${dayDe(st.startedAt)} prüft er an jedem Börsentag einmal die Märkte und schichtet um, wenn es nötig ist.${st.waiting ? ` Gerade: ${esc(st.waiting)}.` : ""}` };
    if (st.stoppedAt) return { light: "yellow", text: "Gestoppt", title: "Pausiert", sub: `Gestoppt am ${dateDe(st.stoppedAt)}. Alle Bot-Positionen wurden verkauft. Neu starten jederzeit mit dem Knopf.` };
    return { light: "yellow", text: "Bereit", title: "Bereit zum Start", sub: "Schlüssel ist eingerichtet, die Signale werden täglich gerechnet. Der Bot kauft erst, wenn Sie ihn starten." };
  }

  const SHORT = { us: "US-Aktien", intl: "Aktien ohne USA", bonds: "US-Anleihen", gold: "Gold", commod: "Rohstoffe", reits: "Immobilien", cash: "Geldmarkt" };
  // Zeile zum Aufklappen (fold.js): Titel links, kurze Angabe rechts
  const fold = (key, section, title, hint, body) => `<article class="card" data-fold="${key}" data-section="${section}"><div class="card-head"><h2 class="card-title">${title}</h2><span class="muted small">${hint}</span></div>${body}</article>`;
  const num = (l, x) => `<div><span>${l}</span> <span class="num">${x}</span></div>`;

  function hero() {
    const s = status(), M = st && st.model, nr = nextRun();
    // das Modell-Depot zählt erst ab dem ersten ausgeführten Kauf (vorher: „–“)
    const live = !!(M && M.live), model = live && Number.isFinite(M.index) ? M.index - 100 : null;
    // Rückgang aus denselben ungerundeten Werten wie das Modell-Depot (sonst rundet er anders)
    const dd = live && M.peak > 0 && Number.isFinite(M.index) ? (1 - M.index / M.peak) * 100 : null;
    const cap = st && Number.isFinite(st.capitalEur) ? st.capitalEur : st && Number.isFinite(st.budgetEur) ? st.budgetEur : null;
    const on = !!(st && st.enabled && !st.stopRequested);
    const go = (what, label, main) => `<a class="btn${main ? "" : " ghost"}" href="${WORKFLOW}" target="_blank" rel="noopener noreferrer" data-go-bot="${what}">${label}</a>`;
    return `<section class="hero ${s.light}">
      <div class="hero-top"><span class="light big ${s.light}">${s.text}</span></div>
      <div class="hero-title" style="margin-top:14px">${s.title}</div>
      <p class="hero-sub">${s.sub}</p>
      <div class="hero-grid three">
        <div class="kpi"><div class="lbl">Seit Start</div><div class="val ${cls(model)}">${model !== null ? `${sign(model)} %` : "–"}</div></div>
        <div class="kpi"><div class="lbl">Investiert</div><div class="val">${st && st.enabled ? pct(st.exposure) : "–"}</div></div>
        <div class="kpi"><div class="lbl">Spielgeld</div><div class="val">${cap !== null ? `${fmt(cap, 0)}\u00a0€` : "–"}</div></div>
      </div>
      <div class="btn-row" style="margin-top:18px">
        ${on ? go("stoppen", "Bot stoppen") : go("starten", "Bot starten", true)}
        <button type="button" class="btn ghost" id="botReload">Neu laden</button>
      </div>
      <p class="hint" id="botHint" role="status" hidden></p>
      <details class="scr-more" data-keep="botMehr"><summary>Mehr Zahlen, Start und Stopp</summary>
        <div class="pf-nums">
          ${num("Rückgang vom Hoch", dd !== null ? `<span class="${dd > 0.05 ? "down" : ""}">${fmt(-dd, 1)} %</span>` : "–")}
          ${num("Offene Positionen", st && Number.isFinite(st.openPnlPct) ? `<span class="${cls(st.openPnlPct)}">${sign(st.openPnlPct)} %</span>` : "–")}
          ${num("Nächster Lauf", nr ? `${timeDe(nr)} Uhr` : "–")}
          ${num("Stand", st && st.updated ? `${timeDe(st.updated)} Uhr` : "–")}
        </div>
        <p class="small">Start und Stopp laufen über GitHub, damit nur Sie den Bot steuern können: Auf der Seite „Trend-Bot“ <b>„Run workflow“</b> antippen, Befehl <b>starten</b> oder <b>stoppen</b> wählen, dann den grünen Knopf <b>„Run workflow“</b>. Nach etwa einer Minute steht der neue Stand hier.</p>
        <div class="btn-row">${on ? go("starten", "Bot neu starten") : go("stoppen", "Bot stoppen")}</div>
      </details>
    </section>`;
  }

  function signalsCard() {
    const S = st && st.signals;
    if (!S || !S.assets) return `<article class="card" data-section="Heute"><h2 class="card-title">Heute</h2><p class="muted">Die Signale erscheinen nach dem ersten Lauf des Workflows „Trend-Bot“ (an Börsentagen gegen 15:20 Uhr, im Sommer 16:20 Uhr).${st && st.signalErrors && st.signalErrors.length ? ` Meldung: ${esc(st.signalErrors.join(" · "))}` : ""}</p></article>`;
    const held = new Map((st.holdings || []).map(h => [h.key, h]));
    const target = st.enabled && st.target ? st.target : null;
    const blocked = st.blocked || {};
    // gekauft wird ein europäisches Gegenstück (UCITS); zuletzt der US-ETF selbst – den lehnt eToro bei gesperrten CFDs ab
    // kaufbar: nicht gesperrt, laut eToro offen und – wenn das Konto keine CFDs darf – als echter Anteil erhältlich
    const usable = t => !blocked[t.id] && !(t.elig && t.elig.open === false) && !(st.cfdBlocked && t.elig && t.elig.real === false);
    const viaSym = a => { const h = held.get(a.key), list = (a.trade || []).filter(usable); return (h && h.via) || (list[0] && list[0].sym) || null; };
    const CHECKS = ["3 Monate im Plus", "6 Monate im Plus", "12 Monate im Plus", "über dem 200-Tage-Schnitt"];
    const sq = c => `<span class="sq-row" role="img" aria-label="${c.filter(Boolean).length} von 4 Prüfungen erfüllt">${c.map(x => `<span class="sq ${x ? "on" : ""}"></span>`).join("")}</span>`;
    const buys = a => { const sym = viaSym(a), t = (a.trade || []).find(x => x.sym === sym); return sym ? `<button type="button" class="name-link" data-open="${esc(sym)}">${esc((t && !t.us && t.name) || sym)}</button>` : "kein kaufbares ETF, Anteil im Geldmarkt"; };
    const row = (a, name, checks, goal, have, body) => foldRow({ key: `bot-${a.key || "cash"}`, name, cls: "bot-row", sub: viaSym(a) ? `gekauft als ${viaSym(a)}` : "Anteil im Geldmarkt",
      state: checks ? sq(checks) : `<span class="muted small">immer</span>`, val: pct(goal, 0), small: st.enabled && Number.isFinite(have) ? `jetzt ${pct(have, 0)}` : "", body });
    const rows = S.assets.map(a => {
      const goal = target ? target[a.key] : a.weightBase ?? a.weight, have = held.get(a.key), c = a.checks || [];
      return row(a, SHORT[a.key] || a.name, c, goal, st.enabled ? (have ? have.pct : 0) : NaN, `<ul class="bot-checks">${CHECKS.map((t, i) => `<li class="${c[i] ? "yes" : "no"}">${t}</li>`).join("")}</ul>
        <div class="pf-nums">${num("Rendite in 12 Monaten", `<span class="${cls(a.r12)}">${sign(a.r12)} %</span>`)}${num("Schwankung im Jahr", `${fmt(a.vol, 1)} %`)}${Number.isFinite(a.core) ? `${num("Fester Kern", pct(a.core, 0))}${num("Trend-Teil", pct(a.trend, 1))}` : ""}${num("Gekauft als", buys(a))}</div>
        <p class="small muted">${esc(a.name)}. Signal aus dem US-ETF ${esc(a.sym)} mit langer Kurshistorie, Dividenden und Zinsen eingerechnet.</p>`);
    }).join("");
    const C = S.cash;
    const cashRow = C ? (() => {
      const goal = target ? target.cash : C.weight, have = held.get("cash");
      return row({ ...C, key: "cash" }, "Geldmarkt", null, goal, st.enabled ? (have ? have.pct : 0) : NaN, `<p>Freies Geld des Trend-Teils${C.rate ? `, Zins ${fmt(C.rate.value, 2)} % im Jahr` : ""}. Es arbeitet mit, statt zinslos zu liegen.</p><div class="pf-nums">${num("Gekauft als", buys(C))}</div>`);
    })() : "";
    const sum = target ? Object.entries(target).filter(([k]) => k !== "cash").reduce((x, [, y]) => x + y, 0) : S.assets.reduce((x, a) => x + (a.weightBase ?? a.weight), 0);
    const brake = st.enabled ? st.ddMult : 1;
    return `<article class="card" data-section="Heute">
      <div class="card-head"><h2 class="card-title">Was der Bot hält</h2><span class="muted small">Ziel und Trend, Kurse bis ${dayDe(S.asOf)}</span></div>
      <div class="pf-list">${rows}${cashRow}</div>
      <details class="scr-more" data-keep="botAufbau"><summary>Wie sich das zusammensetzt</summary>
        <p class="small">${S.core ? `Die Hälfte des Spielgelds ist fester Kern und immer investiert: 60 % S&amp;P 500, 40 % US-Staatsanleihen. Die andere Hälfte steuert der lernende Trend-Teil; was er nicht braucht, liegt verzinst im Geldmarkt. ` : ""}In Märkten zusammen: <b>${pct(sum, 0)}</b>${C ? `, im Geldmarkt <b>${pct(target ? target.cash : C.weight, 0)}</b>` : ""}.${Number.isFinite(S.portVol) ? ` Schwankung des Depots: ${fmt(S.portVol, 1)} % im Jahr.` : ""} Verlustbremse im Trend-Teil: ${brake < 1 ? `<b>aktiv, nur ${fmt(brake * 100, 0)} % des üblichen Einsatzes</b>` : "aus"}.</p>
        <p class="small">Vier Kästchen heißen vier Prüfungen: gefüllt ist positiv. Gekauft werden europäische UCITS-ETFs als echte Anteile, weil eToro US-ETFs in der EU nur als CFD anbietet${Object.keys(blocked).length ? ` (für Ihr Konto gesperrt: ${Object.values(blocked).map(b => esc(b.sym)).join(", ")})` : ""}.</p>
      </details>
    </article>`;
  }

  // Wachstum von 100 im Rückblick: Bot, Vergleichsdepot (60/40 bzw. alle 6 ETFs gleich), S&P 500
  function chart(host, bt) {
    const c = bt.curve, N = c.length - 1;
    if (N < 2) { host.innerHTML = ""; return; }
    const W = Math.max(240, host.clientWidth), H = W < 520 ? 240 : 300, m = { l: 48, r: W < 520 ? 12 : 150, t: 14, b: 26 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const S = [
      { i: 1, name: "Trend-Bot", short: "Bot", color: PAL.series1, width: 2.5, dash: "" },
      { i: 2, name: benchLabel(bt), short: benchShort(bt), color: PAL.series2, width: 2, dash: "" },
      { i: 3, name: "S&P 500 (SPY)", short: "S&P 500", color: PAL.gray, width: 2, dash: "5 4" },
    ];
    const val = (row, i) => row[i] / c[0][i] * 100;
    const all = S.flatMap(s => c.map(row => val(row, s.i)));
    const lo = Math.min(100, ...all), hi = Math.max(100, ...all);
    const step = [5, 10, 20, 25, 50, 100, 200].find(x => (hi - lo) / x <= 5) || 500;
    const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
    const X = k => m.l + k / N * pw, Y = x => m.t + (y1 - x) / (y1 - y0) * ph;
    const ticks = []; for (let t = y0; t <= y1 + 1e-9; t += step) ticks.push(t);
    const path = s => c.map((row, k) => `${k ? "L" : "M"}${X(k).toFixed(1)},${Y(val(row, s.i)).toFixed(1)}`).join("");
    const labels = W < 520 ? "" : S.map(s => ({ s, y: Y(val(c[N], s.i)), v: val(c[N], s.i) })).sort((a, b) => a.y - b.y)
      .map((o, k, arr) => { if (k && o.y - arr[k - 1].y < 15) o.y = arr[k - 1].y + 15; return o; })
      .map(o => `<text class="dlabel" x="${m.l + pw + 8}" y="${o.y + 4}">${fmt(o.v, 0)} · ${o.s.short}</text>`).join("");
    host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="Wachstum von 100: Bot ${fmt(val(c[N], 1), 0)}, sechs ETFs ${fmt(val(c[N], 2), 0)}, S&P 500 ${fmt(val(c[N], 3), 0)}">
      ${ticks.map(t => `<line class="${t === 100 ? "base" : "grid"}" x1="${m.l}" x2="${m.l + pw}" y1="${Y(t)}" y2="${Y(t)}"/><text class="tick" x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end">${fmt(t, 0)}</text>`).join("")}
      ${S.slice().reverse().map(s => `<path d="${path(s)}" fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-dasharray="${s.dash}" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}
      ${S.map(s => `<circle cx="${X(N)}" cy="${Y(val(c[N], s.i))}" r="4" fill="${s.color}" stroke="${PAL.surface}" stroke-width="2"/>`).join("")}
      ${labels}
      <text class="tick" x="${m.l}" y="${H - 6}">${dateDe(c[0][0]).slice(5)}</text><text class="tick" x="${m.l + pw}" y="${H - 6}" text-anchor="end">${dateDe(c[N][0]).slice(5)}</text>
      <line class="cross" x1="0" x2="0" y1="${m.t}" y2="${m.t + ph}" visibility="hidden"/>
      <rect class="hit" x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="${N}" aria-valuenow="${N}" aria-label="Werte je Zeitpunkt anzeigen (Pfeiltasten)"/>
    </svg>`;
    const svg = host.querySelector("svg"), cross = svg.querySelector(".cross"), hit = svg.querySelector(".hit");
    let tip = host.querySelector(".viz-tip");
    if (!tip) { tip = document.createElement("div"); tip.className = "viz-tip"; tip.hidden = true; host.append(tip); }
    let idx = N;
    const show = k => {
      idx = Math.max(0, Math.min(N, k));
      const x = X(idx);
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible");
      tip.innerHTML = `<div class="tip-head">${dateDe(c[idx][0])} · Bot investiert ${fmt(c[idx][4] * 100, 0)} %</div>` + S.map(s => `<div class="tip-row"><span class="lkey${s.dash ? " dash" : ""}" style="${s.dash ? `color:${s.color}` : `background:${s.color}`}"></span>${s.name}: <strong>${fmt(val(c[idx], s.i), 1)}</strong></div>`).join("");
      tip.hidden = false;
      hit.setAttribute("aria-valuenow", String(idx)); hit.setAttribute("aria-valuetext", tip.textContent.replace(/\s+/g, " ").trim());
      const w = tip.offsetWidth;
      tip.style.left = `${x + 12 + w > host.clientWidth ? Math.max(8, x - w - 12) : x + 12}px`; tip.style.top = "8px";
    };
    const hide = () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; };
    const fromEvent = e => { const b = svg.getBoundingClientRect(); return Math.round(((e.clientX - b.left) * (W / b.width) - m.l) / pw * N); };
    hit.addEventListener("pointermove", e => show(fromEvent(e)));
    hit.addEventListener("pointerleave", hide);
    hit.addEventListener("focus", () => show(idx));
    hit.addEventListener("blur", hide);
    hit.addEventListener("keydown", e => { if (e.key === "ArrowLeft") { show(idx - 1); e.preventDefault(); } if (e.key === "ArrowRight") { show(idx + 1); e.preventDefault(); } });
  }

  function backtestCard() {
    const B = st && st.backtest;
    if (!B || !B.daily) return fold("botRueck", "Rückblick", "Rückblick", "noch leer", `<p class="muted">Erscheint nach dem ersten Lauf des Workflows „Trend-Bot“.</p>`);
    if (!range) range = B.weekly ? "weekly" : "daily";
    const bt = range === "weekly" && B.weekly ? B.weekly : B.daily;
    const k = ["bot", "ew", "spy"];
    const years = bt.bot.years.map((y, i) => ({ y: y.year, partial: y.partial, b: y.ret, e: bt.ew.years[i] && bt.ew.years[i].ret, s: bt.spy.years[i] && bt.spy.years[i].ret }));
    const negYears = years.filter(y => !y.partial && y.b < 0).length, fullYears = years.filter(y => !y.partial).length;
    const val = (l, f, color) => `<tr><th scope="row">${l}</th>${k.map(x => `<td class="num ${color ? color(bt[x]) : ""}">${f(bt[x])}</td>`).join("")}</tr>`;
    return fold("botRueck", "Rückblick", "Rückblick", `${sign(bt.bot.cagr)} % im Jahr`, `
      ${B.weekly ? `<div class="seg" role="group" aria-label="Zeitraum wählen">
          <button type="button" data-range="weekly" aria-pressed="${range === "weekly"}">Seit ${esc(B.weekly.start.slice(0, 4))}</button>
          <button type="button" data-range="daily" aria-pressed="${range === "daily"}">Seit ${esc(B.daily.start.slice(0, 4))}</button>
        </div>` : ""}
      <p>In <b>${fmt(bt.bot.pos12, 0)} %</b> aller Zeiträume von 12 Monaten lag der Bot im Plus. Der schlechteste brachte <b class="down">${sign(bt.bot.worst12)} %</b>${fullYears ? `, ${negYears} von ${fullYears} vollen Kalenderjahren endeten im Minus` : ""}.</p>
      <div class="table-wrap"><table class="bt-table">
        <thead><tr><th><span class="sr-only">Kennzahl</span></th><th class="num">Bot</th><th class="num">${benchShort(bt)}</th><th class="num">S&amp;P 500</th></tr></thead>
        <tbody>
          ${val("Rendite im Jahr", x => `${sign(x.cagr)} %`, x => cls(x.cagr))}
          ${val("Schwankung", x => `${fmt(x.vol, 1)} %`)}
          ${val("Größter Rückgang", x => `−${fmt(x.maxDD, 1)} %`, () => "down")}
          ${val("Schlechteste 12 Monate", x => `${sign(x.worst12)} %`, x => cls(x.worst12))}
          ${val("Rendite je Risiko", x => fmt(x.sharpe, 2))}
        </tbody></table></div>
      <h3>Aus 100 wurden</h3>
      <div class="legend-row"><span class="legend-item"><span class="lkey" style="background:${PAL.series1}"></span>Trend-Bot</span><span class="legend-item"><span class="lkey" style="background:${PAL.series2}"></span>${benchLabel(bt)}</span><span class="legend-item"><span class="lkey dash" style="color:${PAL.gray}"></span>S&amp;P 500 (SPY)</span></div>
      <div class="chart-host" id="botChart"></div>
      <details class="scr-more" data-keep="botJahre"><summary>Jahr für Jahr</summary>
        <div class="table-wrap"><table><thead><tr><th>Jahr</th><th class="num">Trend-Bot</th><th class="num">${benchShort(bt)}</th><th class="num">S&amp;P 500</th></tr></thead>
        <tbody>${years.slice().reverse().map(y => `<tr><td>${esc(y.y)}${y.partial ? ' <span class="chip">Teiljahr</span>' : ""}</td><td class="num ${cls(y.b)}">${sign(y.b)} %</td><td class="num ${cls(y.e)}">${sign(y.e)} %</td><td class="num ${cls(y.s)}">${sign(y.s)} %</td></tr>`).join("")}</tbody></table></div>
      </details>
      <details class="scr-more" data-keep="botWie"><summary>Wie gerechnet wurde</summary>
        <p class="small">${dateDe(bt.start)} bis ${dateDe(bt.end)}, mit genau den Regeln des Bots und eToro-Kursen; Dividenden und Zinsen geschätzt dazugerechnet, freies Geld verzinst wie US-Staatsanleihen. Gehandelt wird immer erst am Tag nach dem Signal, ${fmt(0.15, 2)} % Kosten je umgeschichtetem Anteil sind abgezogen.${range === "weekly" ? " Wochenkurse: längerer Zeitraum, dafür wöchentlich statt täglich geprüft." : ""}${B.trendOnly && B.trendOnly[range] ? ` Der Trend-Teil allein hätte ${sign(B.trendOnly[range].cagr)} % im Jahr gebracht, größter Rückgang −${fmt(B.trendOnly[range].maxDD, 1)} %.` : ""} Im Schnitt investiert: ${fmt(bt.avgExposure, 0)} %, Umschlag ${fmt(bt.turnoverPerYear, 0)} % im Jahr.</p>
        <p class="small">„Rendite je Risiko“ ist die Sharpe-Zahl. Ein Rückblick auf wenige Jahre ist kein Beweis, er zeigt nur, wie die Regeln in genau dieser Zeit gewirkt hätten.</p>
      </details>`);
  }

  function learnCard() {
    const L = st && st.learning;
    if (!L || !L.variants) return fold("botLernen", "Lernen", "Wie der Bot lernt", "noch leer", `<p class="muted">Erscheint nach dem nächsten Lauf des Workflows „Trend-Bot“.</p>`);
    const src = v => (v.doi ? DOI(v.doi, esc(v.src)) : v.url ? SRC(v.url, esc(v.src)) : esc(v.src));
    const hist = (L.history || []).slice(-6).reverse();
    const top = Math.max(0.01, ...L.variants.map(v => v.weight || 0));
    const rules = L.variants.map(v => foldRow({ key: `botL-${v.name}`, name: v.name.split(":")[0].replace(/ Monate\b| \([^)]*\)/g, ""), cls: "bot-row bot-rule",
      state: `<span class="wbar"><span style="width:${Math.max(0, Math.min(100, v.weight / top * 100))}%"></span></span>`, val: pct(v.weight, 0),
      body: `<div class="pf-nums">${num("Rendite je Risiko, 36 Monate", Number.isFinite(v.score) ? fmt(v.score, 2) : "–")}${v.weekly ? `${num(`Rückblick seit ${esc(String((st.backtest && st.backtest.weekly && st.backtest.weekly.start) || "").slice(0, 4))}`, `<span class="${cls(v.weekly.cagr)}">${sign(v.weekly.cagr)} %</span> im Jahr`)}${num("Größter Rückgang", `<span class="down">−${fmt(v.weekly.maxDD, 1)} %</span>`)}` : ""}${num("Heute investiert", pct(v.exposure, 0))}</div><p class="small">Quelle: ${src(v)}</p>` })).join("");
    return fold("botLernen", "Lernen", "Wie der Bot lernt", `${L.variants.length} Regeln`, `
      <p>Der Trend-Teil verteilt sein Geld auf fünf belegte Regeln. Einmal im Monat bekommt die mehr Gewicht, die in 36 Monaten mehr Rendite je Risiko gebracht hat, höchstens 10 Prozentpunkte auf einmal.</p>
      <div class="pf-list">${rules}</div>
      ${hist.length ? `<details class="scr-more" data-keep="botLernV"><summary>Gewichte der letzten Monate</summary><div class="table-wrap"><table><thead><tr><th>Monat</th>${L.variants.map(v => `<th class="num">${esc(v.name.split(" (")[0].split(":")[0])}</th>`).join("")}</tr></thead>
        <tbody>${hist.map(h => `<tr><td>${esc(h[0].slice(0, 7))}</td>${h.slice(1).map(w => `<td class="num">${fmt(w * 100, 0)} %</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>` : ""}
      <details class="scr-more" data-keep="botLernW"><summary>Woher die Zahlen kommen</summary><p class="small">Täglich die eToro-Kurse aller sechs Märkte, dazu wöchentlich die Finanzlage der US-Notenbank Chicago (NFCI${L.nfci ? `, zuletzt ${fmt(L.nfci.value, 2)} am ${dateDe(L.nfci.asOf)}: ${L.nfci.value > 0 ? "<b>angespannt</b>, die Finanzlage-Regel halbiert riskante Anlagen" : "entspannt"}` : ""}). Die Hälfte des Gewichts bleibt immer gleich verteilt, damit der Bot keiner Glückssträhne hinterherläuft. Einmal im Monat prüft zusätzlich Claude Leistung, Fehler und neue Forschung; geändert wird der Bot nur nach Ihrer Freigabe.</p></details>`);
  }

  function journalCard() {
    const J = (st && st.journal) || [];
    const name = k => SHORT[k] || (st && st.signals && st.signals.assets || []).find(a => a.key === k)?.name || k;
    const change = (a, b) => (a && b && Number.isFinite(a.model) && Number.isFinite(b.model) ? (b.model / a.model - 1) * 100 : null);
    // Tage ohne Umschichtung stehen als eine Zeile: „18. bis 25. Dezember, 6 Börsentage: nichts zu tun“
    const groups = [];
    J.forEach((j, i) => {
      const busy = (j.trades || []).length > 0 || !!j.learnNote, g = groups[groups.length - 1];
      if (!busy && g && !g.busy) g.to = i; else groups.push({ busy, from: i, to: i });
    });
    const line = g => {
      const a = J[g.from], b = J[g.to], chg = change(J[g.from - 1], b), days = g.to - g.from + 1;
      const when = g.from === g.to ? dayDe(a.day) : `${dayDe(a.day)} bis ${dayDe(b.day)}`;
      const state = [Number.isFinite(b.liveDd) ? `${fmt(b.liveDd, 1)} % unter dem Hoch` : "", b.ddMult < 1 ? `Verlustbremse ${fmt(b.ddMult * 100, 0)} %` : ""].filter(Boolean).join(", ");
      const trades = (b.trades || []).map(t => { const main = `${t.side === "kauf" ? "Kauf" : "Verkauf"} ${t.sym === "alle" ? "aller Positionen" : `<b>${esc(t.sym)}</b>`}${t.pct ? ` ${fmt(t.pct, 1)} %` : ""}`; return `<li>${t.rejected ? `<s class="muted">${main}</s>` : main}${t.reason || t.units ? ` <span class="muted">${esc([t.reason, t.units && !/Stückzahl/.test(t.reason || "") ? "nach Stückzahl" : ""].filter(Boolean).join(", "))}</span>` : ""}</li>`; }).join("");
      const tgt = b.target ? Object.entries(b.target).filter(([, w]) => w > 0.004).map(([k, w]) => `${esc(name(k))} ${fmt(w * 100, 0)} %`).join(", ") : "";
      return `<li class="jr"><div class="jr-day"><b>${when}</b>${chg !== null ? pcHtml(chg) : ""}</div>
        <div class="jr-body">${g.busy ? `${trades ? `<ul class="jr-trades">${trades}</ul>` : ""}${b.learnNote ? `<p>${esc(b.learnNote)}</p>` : ""}${tgt ? `<p class="muted small">Ziel danach: ${tgt}</p>` : ""}` : `<p class="muted">${days > 1 ? `${days} Börsentage ohne Umschichtung` : `Keine Umschichtung${b.note ? `, ${esc(b.note)}` : ""}`}</p>`}${state ? `<p class="muted small">${state}</p>` : ""}</div></li>`;
    };
    const all = groups.slice().reverse().map(line), events = ((st && st.events) || []).slice(-8).reverse().map(e => `<li><b>${esc(e.kind)}</b>, ${timeDe(e.at)} Uhr: ${esc(e.text)}</li>`).join("");
    const lastTrade = J.slice().reverse().find(j => (j.trades || []).length);
    return fold("botTagebuch", "Tagebuch", "Tagebuch", lastTrade ? `zuletzt am ${dayDe(lastTrade.day)}` : J.length ? `${J.length} Tage` : "noch leer", all.length ? `
      <ol class="journal-list">${all.slice(0, 6).join("")}</ol>
      ${all.length > 6 ? `<details class="scr-more" data-keep="botAlt"><summary>Ältere Einträge</summary><ol class="journal-list">${all.slice(6).join("")}</ol></details>` : ""}
      ${events ? `<details class="scr-more" data-keep="botMeld"><summary>Meldungen des Bots</summary><ul class="checklist">${events}</ul></details>` : ""}` : `<p class="muted">Das Tagebuch füllt sich ab dem ersten Börsentag nach dem Start von selbst.</p>`);
  }

  function guideCard() {
    return fold("botEin", "Starten", "Einrichten", "sechs Schritte", `
      <ol class="steps">
        <li><b>eToro-Schlüssel nur für das Demokonto:</b> In eToro <b>Einstellungen</b> → <b>Trading</b> → <b>API-Key-Verwaltung</b> → <b>„Neuen Schlüssel erstellen“</b>. Nur ${v("Trading – Demo → Write")} ankreuzen – nichts bei „Trading – Real“, nichts unter „Geld“. (Haben Sie den Schlüssel schon für den Copy-Bot angelegt, überspringen Sie die Schritte 1 und 2.)</li>
        <li><b>Schlüssel sicher hinterlegen:</b> ${SRC(SECRETS, "GitHub → Settings → Secrets → Actions")} → <b>„New repository secret“</b>: ${v("ETORO_BOT_API_KEY")} = öffentlicher Schlüssel, ${v("ETORO_BOT_USER_KEY")} = privater Schlüssel. Schlüssel nie in einen Chat oder eine Nachricht kopieren.</li>
        <li><b>Starten:</b> oben <b>„Bot starten“</b> → GitHub zeigt „Trend-Bot“ → <b>„Run workflow“</b> → Befehl ${v("starten")} → grüner Knopf <b>„Run workflow“</b>.</li>
        <li><b>Fertig.</b> Ab jetzt prüft der Bot an jedem Börsentag gegen 15:20 Uhr (Sommerzeit 16:20 Uhr) selbstständig die Trends, schichtet bei Bedarf um und schreibt das Tagebuch. Wichtige Ereignisse (Start, Stopp, Verlustbremse, Fehler) kommen als GitHub-Benachrichtigung aufs Handy.</li>
        <li><b>Optional – Spielgeld:</b> Standard sind 1.000 € (eToro rechnet in Dollar, der Bot rechnet zum Tageskurs um). Ändern unter ${SRC(VARIABLES, "Variables")}: ${v("TREND_BOT_BUDGET_EUR")} = z. B. ${v("2000")}. Für den Copy-Bot gilt ${v("COPY_BOT_BUDGET_EUR")} (ebenfalls 1.000 €).</li>
        <li><b>Stoppen:</b> gleicher Weg, Befehl ${v("stoppen")}. Der Bot verkauft dann alle seine Positionen; Ihre eigenen Positionen und Kopien fasst er nie an.</li>
      </ol>
      <p class="hint">Sicherheit: Der Bot kennt nur die Demo-Adressen von eToro – Echtgeld ist im Programm gesperrt. Er kauft ohne Hebel, setzt nie auf fallende Kurse, legt bei jeder Position eine Notbremse 30 % unter dem Kaufkurs fest und sendet unklare Aufträge nie ein zweites Mal. Alles ist mit einem nachgebauten eToro-Server automatisch getestet.</p>`);
  }

  // Echtes Geld in Österreich: Broker, Steuern und was davon für einen Bot taugt (Stand November 2026, Quellen verlinkt)
  const BROKERS_AT = [
    { name: "Scalable Capital", tax: ["ja", "seit 8.10.2026 für Neukunden (Wiener Niederlassung, österreichische IBAN)"], bot: ["halb", "offizielle Schnittstelle „Agentic Investing“ (Kommandozeile und MCP, seit Aug. 2026): Aufträge mit Vorschau und Bestätigung, regelmäßig Anmeldung mit zweitem Faktor"], cost: "0,99 € je Auftrag, ETF-Sparpläne gratis", note: "Guthabenzinsen werden als Bankzinsen mit 25 % besteuert.", src: [["https://www.broker-test.at/news/faq-scalable-capital-steuereinfach-in-oesterreich/", "broker-test.at"], ["https://de.scalable.capital/en/newsroom/scalable-agentic-investing", "Scalable: Agentic Investing"]] },
    { name: "Bitpanda", tax: ["ja*", "Aktien und ETFs laut broker-test.at seit 29.1.2026 steuereinfach – andere Vergleiche widersprechen, vorher bestätigen lassen"], bot: ["voll", "offizielle API mit Schlüssel, Handelsrecht und Tageslimit je Schlüssel – läuft ohne Bestätigung, wie heute bei eToro"], cost: "1 € je Auftrag plus Spread (laut Vergleich 0,5–0,7 %)", note: "Der Spread macht häufiges Umschichten teuer.", src: [["https://www.broker-test.at/news/bitpanda-steuereinfache-aktien-und-etfs-ab-29-1-2026-in-oesterreich/", "broker-test.at"], ["https://support.bitpanda.com/hc/en-us/articles/29245292945052-Bitpanda-API-MCP-Broker", "Bitpanda: API & MCP"]] },
    { name: "Trade Republic", tax: ["ja", "seit 24.4.2025"], bot: ["nein", "keine offizielle Schnittstelle – nur inoffizielle Werkzeuge (Risiko für Konto und AGB)"], cost: "1 € je Auftrag, Sparpläne gratis", note: "Bot nur als Vorschlag, Sie klicken selbst.", src: [["https://www.capitalo.at/depot/steuereinfach", "capitalo.at"]] },
    { name: "flatex, DADAT, easybank", tax: ["ja", "österreichische Anbieter"], bot: ["nein", "keine öffentliche Handels-Schnittstelle"], cost: "meist teurer als Neobroker", note: "Bewährt, aber für einen Bot ungeeignet.", src: [["https://www.capitalo.at/depot/steuereinfach", "capitalo.at"]] },
    { name: "Trading 212", tax: ["nein", "für Österreich nicht geplant – Steuer selbst über die Beilage E1kv"], bot: ["voll", "offizielle API (noch Beta), Marktorders auch im echten Konto"], cost: "keine Ordergebühr, 0,15 % beim Währungstausch", note: "Günstig, aber die Steuer inklusive ausschüttungsgleicher ETF-Erträge machen Sie selbst.", src: [["https://docs.trading212.com/api", "Trading 212 API"], ["https://www.broker-test.at/news/trading-212-wird-in-deutschland-steuereinfach-und-verschaerft-den-wettbewerb/", "broker-test.at"]] },
    { name: "eToro", tax: ["nein", "Steuer selbst über E1kv (Hilfe z. B. über Steuer-Tools)"], bot: ["voll", "offizielle API – der Bot läuft dort schon im Demokonto"], cost: "ETFs ohne Kommission; mit EUR-Konto kein Währungstausch", note: "Gut zum Üben; für echtes Geld in Österreich steuerlich aufwendig.", src: [["https://www.capitalo.at/anbieter/etoro/produkte/depot", "capitalo.at"]] },
    { name: "Interactive Brokers / LYNX", tax: ["nein", "LYNX liefert nur einen informativen Steuerbericht"], bot: ["voll", "die stärkste Schnittstelle am Markt – für Profis"], cost: "Mindestgebühr je Auftrag – bei kleinen Beträgen spürbar", note: "Für 2.000 € zu teuer und zu aufwendig; ab größeren Beträgen interessant.", src: [["https://finanzinfo.at/broker/lynx/", "finanzinfo.at"]] },
  ];
  function realMoneyCard() {
    const tag = (k, t) => `<span class="light ${{ ja: "green", "ja*": "yellow", voll: "green", halb: "yellow", nein: "" }[k] ?? ""}">${t}</span>`;
    return fold("botEcht", "Echtgeld", "Echtes Geld", "Broker und Steuer", `
      <p><b>Kurz gesagt:</b> Der Steuersatz ist überall gleich – <b>27,5 % KESt</b> auf Kursgewinne, Dividenden und Fondserträge, egal bei welchem Broker. „Steuerlich besser“ heißt deshalb vor allem: ein <b>steuereinfacher</b> Broker, der die KESt selbst abführt, Verluste im Depot verrechnet und die ETF-Erträge meldet – und ein Bot, der teure Steuerfallen meidet. Bei 2.000 € kosten Gebühren übrigens mehr als die Steuer.</p>
      <details class="scr-more" data-keep="botBroker"><summary>Alle ${BROKERS_AT.length} Broker im Vergleich</summary>
      <div class="broker-grid">${BROKERS_AT.map(b => `
        <div class="broker">
          <h3>${esc(b.name)}</h3>
          <p class="small">${tag(b.tax[0], `Steuereinfach: ${b.tax[0].replace("*", "")}`)} ${tag(b.bot[0], `Bot: ${b.bot[0] === "voll" ? "voll automatisch" : b.bot[0] === "halb" ? "halb automatisch" : "nein"}`)}</p>
          <p class="small"><b>Steuer:</b> ${esc(b.tax[1])}</p>
          <p class="small"><b>Bot:</b> ${esc(b.bot[1])}</p>
          <p class="small"><b>Kosten:</b> ${esc(b.cost)}</p>
          <p class="small muted">${esc(b.note)} · ${b.src.map(([u, t]) => SRC(u, esc(t))).join(" · ")}</p>
        </div>`).join("")}</div></details>
      <details class="scr-more" data-keep="botSteuer"><summary>Steuer-Regeln, die für einen Bot zählen</summary>
      <ul class="checklist">
        <li><b>Bankzinsen 25 %, alles andere 27,5 %:</b> Zinsen auf Guthaben beim Broker werden wie Sparbuchzinsen mit 25 % besteuert, ein Geldmarkt-ETF mit 27,5 % (${SRC("https://www.bmf.gv.at/themen/steuern/sparen-veranlagen/information-zu-einkuenften-aus-kapitalvermoegen.html", "BMF")}). Für das freie Geld ist verzinstes Guthaben also besser als ein Geldmarkt-ETF – und spart Ordergebühren.</li>
        <li><b>Nicht-Meldefonds meiden:</b> Fonds ohne Steuermeldung an die Kontrollbank (OeKB) werden jedes Jahr pauschal besteuert – 27,5 % auf 90 % des Jahresgewinns, mindestens auf 10 % des Werts, auch ohne Gewinn (${SRC("https://www.broker-test.at/news/nichtmeldefonds-pauschale-besteuerung/", "broker-test.at")}). Betroffen sind viele US-ETFs (etwa VOO, QQQ) – und laut OeKB auch das iShares-Gold-ETC IGLN, das der Bot im Demokonto nutzt (${SRC("https://www.broker-test.at/news/gold-und-silber-etc-als-aif-und-somit-nichtmeldefonds-isin-ie00b4nd3602-und-ie00b4ncwg09/", "broker-test.at")}).</li>
        <li><b>Verluste nur im selben Jahr:</b> Verluste lassen sich nur mit Gewinnen desselben Kalenderjahres verrechnen, ein Vortrag ist nicht möglich; automatisch nur innerhalb eines Depots, über mehrere Broker nur per Steuererklärung (${SRC("https://www.broker-test.at/steuern/verlustausgleich/", "broker-test.at")}).</li>
        <li><b>Ohne steuereinfachen Broker:</b> Alles kommt in die Beilage E1kv, bei ETFs auch die „ausschüttungsgleichen Erträge“ aus der OeKB-Datenbank – bei einem Bot mit vielen Käufen und Verkäufen viel Arbeit (${SRC("https://www.broker-test.at/steuern/ausschuettungsgleiche-ertraege/", "broker-test.at")}).</li>
        <li><b>Vorsicht CFDs:</b> Nicht verbriefte Derivate wie CFDs bei ausländischen Brokern fallen laut Fachportalen nicht unter die 27,5 %, sondern unter den normalen Einkommensteuer-Tarif – das betrifft auch Copy-Trading mit Tradern, die CFDs nutzen (${SRC("https://www.broker-test.at/steuern/verlustausgleich/", "broker-test.at")}). Im Zweifel einen Steuerberater fragen.</li>
      </ul></details>
      <h3>Empfehlung für Österreich, bis 2.000 €</h3>
      <ul class="checklist">
        <li><b>Erst weiter üben:</b> 6–12 Monate im eToro-Demokonto, wie geplant.</li>
        <li><b>Dann Scalable Capital</b> – steuereinfach, günstig, mit offizieller Schnittstelle. Der Bot würde dort im <b>halbautomatischen</b> Modus laufen: Er rechnet die Aufträge aus, Sie bestätigen sie einmal im Monat (Zwei-Faktor-Anmeldung).</li>
        <li><b>Wer gar nichts bestätigen will:</b> Bitpanda mit API-Schlüssel und Tageslimit – vorher die Steuereinfachheit für ETFs schriftlich bestätigen lassen und die Spreads prüfen.</li>
        <li><b>Für echtes Geld würde ich den Bot so anpassen:</b> nur Meldefonds (Prüfung gegen die OeKB-Liste), kein IGLN, freies Geld als verzinstes Guthaben statt Geldmarkt-ETF, weniger ETFs, Umschichten monatlich statt wöchentlich. Vor Jahresende verrechnet er Verluste gezielt gegen Gewinne.</li>
      </ul>
      <p class="hint">Stand: November 2026, aus Vergleichsportalen und Anbieterangaben. Konditionen ändern sich oft – vor einer Kontoeröffnung beim Anbieter prüfen. Keine Steuerberatung.</p>`);
  }

  function rulesCard() {
    return fold("botRegeln", "Regeln", "Die Regeln", "mit Quellen", `
      <ul class="checklist">
        <li><b>Kern + Trend – warum so:</b> Ein Forschungs-Lauf auf echten eToro-Kursen 2011–2026 (getrennt nach zwei Hälften, damit nichts auf Zufall getrimmt ist) zeigte: Reine Trendfolge schützt vor Abstürzen, verpasst aber in langen Aufwärtsjahren viel Rendite. Deshalb ist die Hälfte des Spielgelds ein fester Kern, der immer investiert bleibt – 60 % S&amp;P 500, 40 % US-Staatsanleihen –, die andere Hälfte steuert der selbstlernende Trend-Teil. Diese Aufteilung empfehlen Faber &amp; Richardson in „The Ivy Portfolio“ (2009). Im Rückblick brachte sie deutlich mehr Rendite als der Trend-Teil allein, bei weiterhin kleineren Rückgängen als Aktien allein – die Zahlen stehen oben im Rückblick.</li>
        <li><b>Freies Geld arbeitet mit:</b> Was der Trend-Teil gerade nicht investiert, liegt in einem Geldmarkt-ETF (kurzlaufende US-Staatsanleihen bis 1 Jahr) und bekommt den T-Bill-Zins, statt zinslos im Konto zu liegen. Dividenden und Zinsen der Märkte rechnet der Bot in seine Trends ein – eToros Kurse enthalten sie nicht, Anleihen sahen dadurch früher schlechter aus, als sie waren.</li>
        <li><b>Sechs breite Märkte statt Einzelaktien:</b> US-Aktien (SPY), Aktien anderer Industrieländer (EFA), US-Staatsanleihen (IEF), Gold (GLD), Rohstoffe (DBC), Immobilien (VNQ). Breite Streuung ist der einzige „kostenlose“ Risikoschutz; die Märkte laufen oft gegeneinander.</li>
      </ul>
      <details class="scr-more" data-keep="botAlle"><summary>Alle Regeln im Detail</summary>
      <ul class="checklist">
        <li><b>Gekauft werden europäische Gegenstücke:</b> US-ETFs haben kein Basisinformationsblatt nach der ${SRC("https://eur-lex.europa.eu/eli/reg/2014/1286/oj", "PRIIPs-Verordnung")} und sind für Kunden in der EU bei eToro nur als CFD zu haben – CFDs sind in Ihrem Konto gesperrt. Der Bot sucht deshalb selbst in der eToro-Liste gleichwertige UCITS-ETFs (z. B. einen S&amp;P-500-ETF aus London statt SPY), prüft Name, aktuelle Kurse und Gleichlauf mit dem US-ETF und kauft sie als echte Anteile. Lehnt eToro eines ab, sperrt er es und nimmt sofort das nächste.</li>
        <li><b>Fünf Regeln statt einer:</b> Trend 3–6–12 Monate, schneller Trend 1–3–12, die 10-Monats-Linie, Dual Momentum (nur die drei stärksten Märkte) und Trend plus Finanzlage. Kombinieren ist robuster als jede Einzelregel (${DOI("10.1093/rfs/hhp063", "Rapach, Strauss &amp; Zhou 2010")}); die Gewichte lernt der Bot nur vorsichtig, weil geschätzte Gewichte sonst mehr schaden als nützen (${DOI("10.1093/rfs/hhm075", "DeMiguel, Garlappi &amp; Uppal 2009")}) und Regeln mit gutem Lauf eher weiterlaufen (${DOI("10.1111/jofi.13131", "Ehsani &amp; Linnainmaa 2022")}).</li>
        <li><b>Trend je Markt aus vier Prüfungen (Grundregel):</b> Rendite über 3, 6 und 12 Monate positiv, Kurs über dem 200-Tage-Schnitt. Je mehr erfüllt, desto größer der Anteil; bei 0 von 4 wird sofort verkauft. Zeitreihen-Momentum ist über mehr als 100 Jahre und viele Märkte belegt (${DOI("10.1016/j.jfineco.2011.11.003", "Moskowitz, Ooi &amp; Pedersen 2012")}, ${DOI("10.3905/jpm.2017.44.1.015", "Hurst, Ooi &amp; Pedersen 2017")}, ${DOI("10.3905/jwm.2007.674809", "Faber 2007")}).</li>
        <li><b>Passt sich dem Markt an – automatisch:</b> Ruhige Märkte bekommen mehr Gewicht, unruhige weniger; steigt die Schwankung des ganzen Depots über 10 % pro Jahr, wird alles kleiner (${DOI("10.1111/jofi.12513", "Moreira &amp; Muir 2017")}, ${DOI("10.3905/jpm.2018.45.1.014", "Harvey u. a. 2018")}). Fällt das Modell-Depot mehr als 5 % unter sein Hoch, sinkt der Einsatz schrittweise bis auf die Hälfte (${DOI("10.1111/j.1467-9965.1993.tb00044.x", "Grossman &amp; Zhou 1993")}). In Abwärtsphasen ist der Bot so großteils in Geld.</li>
        <li><b>Täglich prüfen, selten handeln:</b> Voll umgeschichtet wird einmal pro Woche und erst ab 3 Prozentpunkten Abweichung; Ausstiege bei gebrochenem Trend sofort. Wer viel handelt, verliert vor allem an Kosten (${DOI("10.1111/0022-1082.00226", "Barber &amp; Odean 2000")}).</li>
        <li><b>Warum nicht „mit möglichst vielen Informationen füttern“?</b> Jede zusätzliche Regel lässt sich auf die Vergangenheit passend machen – und versagt dann in der Zukunft. Von hunderten veröffentlichten „Erfolgsfaktoren“ halten die meisten strengen Tests nicht stand (${DOI("10.1093/rfs/hhv059", "Harvey, Liu &amp; Zhu 2016")}, ${DOI("10.1090/noti1105", "Bailey u. a. 2014")}). Deshalb nutzt der Bot nur die robustesten Größen: Trend, Schwankung, Zusammenhang der Märkte und den eigenen Verlust. Die Regeln wurden vor dem Test festgelegt und nicht auf gute Rückblick-Zahlen getrimmt.</li>
      </ul></details>`);
  }

  function researchCard() {
    const R = [
      ["Trendfolge (Zeitreihen-Momentum)", "stark", "Über 100 Jahre und viele Märkte positiv, schützt in langen Abschwüngen; Schwäche: Seitwärtsphasen mit Fehlsignalen.", `${DOI("10.3905/jpm.2017.44.1.015", "Hurst u. a. 2017")}`, "gewählt"],
      ["Schwankungssteuerung", "gemischt", "Senkt verlässlich das Risiko großer Verluste; ob sie die Rendite erhöht, ist umstritten.", `${DOI("10.1111/jofi.12513", "Moreira &amp; Muir 2017")}, ${DOI("10.1016/j.jfineco.2020.04.015", "Cederburg u. a. 2020")}`, "als Bremse gewählt"],
      ["Querschnitts-Momentum (Gewinner-Aktien kaufen)", "stark", "Belegt, aber mit seltenen, sehr heftigen Crashs und hohem Umschlag – für ein kleines Konto teuer.", `${DOI("10.1111/j.1540-6261.1993.tb04702.x", "Jegadeesh &amp; Titman 1993")}, ${DOI("10.1016/j.jfineco.2015.12.002", "Daniel &amp; Moskowitz 2016")}`, "im Aktien-Check"],
      ["Kurzfristige Umkehr (Mean Reversion)", "schwach nach Kosten", "Verlierer der Woche erholen sich oft leicht – der Vorteil ist meist kleiner als Spread und Gebühren.", `${DOI("10.2307/2937816", "Lehmann 1990")}`, "nein"],
      ["Paarhandel (Pairs Trading)", "nachlassend", "War profitabel, die Renditen sind seit den 2000ern stark gesunken.", `${DOI("10.1093/rfs/hhj020", "Gatev u. a. 2006")}, ${DOI("10.2469/faj.v66.n4.1", "Do &amp; Faff 2010")}`, "nein"],
      ["Chart-Regeln (Indikatoren)", "nicht belegt", "Nach Korrektur für das Ausprobieren vieler Regeln bleibt kein verlässlicher Vorteil.", `${DOI("10.1111/j.1540-6261.1992.tb04681.x", "Brock u. a. 1992")}, ${DOI("10.1111/0022-1082.00163", "Sullivan u. a. 1999")}`, "nein"],
      ["Maschinelles Lernen", "vielversprechend, schwer", "Kann Renditen in Studien besser vorhersagen, braucht aber riesige Datenmengen und ist sehr anfällig für Selbsttäuschung.", `${DOI("10.1093/rfs/hhaa009", "Gu, Kelly &amp; Xiu 2020")}`, "nein"],
      ["Daytrading- und Hochfrequenz-Bots", "negativ für Privatanleger", "Fast alle privaten Daytrader verlieren; Hochfrequenzhändler gewinnen durch Millisekunden-Vorsprung in Rechenzentren an der Börse.", `${DOI("10.1016/j.finmar.2013.05.006", "Barber u. a. 2014")}, ${DOI("10.1093/qje/qjv027", "Budish u. a. 2015")}`, "nein"],
    ];
    return fold("botForschung", "Forschung", "Welche Bots funktionieren?", "Studien", `
      <div class="w-evs">${R.map((r, i) => `<details class="w-ev acc" data-keep="botF${i}"><summary><span class="w-ev-title">${r[0]}</span><span class="muted">${r[1]}</span></summary><div class="acc-body"><p>${r[2]}</p><p>In dieser App: <b>${r[4]}</b>. Quelle: ${r[3]}</p></div></details>`).join("")}</div>
      <p class="hint">Am besten belegt sind Trendfolge über breite Märkte und Risikosteuerung. Genau das macht dieser Bot.</p>`);
  }

  function honestCard() {
    const L = st && st.backtest && (st.backtest.weekly || st.backtest.daily), b = L && L.bot, spy = L && L.spy;
    const neg = b ? b.years.filter(y => !y.partial && y.ret < 0) : [], full = b ? b.years.filter(y => !y.partial).length : 0;
    return fold("botEhrlich", "Ehrlich", "Kann er verlieren?", "ja", `
      <p>Ja. <b>Kein Bot kann garantieren, dass er nach einem Jahr im Plus ist</b> – jede Anlage mit mehr Rendite als Tagesgeld kann Verluste machen. Wer etwas anderes verspricht, lügt oder verkauft etwas.</p>
      <ul class="checklist">
        <li><b>Was die Regeln leisten:</b> Sie machen große Verluste unwahrscheinlicher. In Abwärtsmärkten steigt der Bot schrittweise aus, die Verlustbremse senkt den Einsatz, jede Position hat eine Notbremse.${b ? ` Im Rückblick ${esc(L.start.slice(0, 4))}–heute lagen ${fmt(b.pos12, 0)} % der 12-Monats-Zeiträume im Plus, der schlechteste bei ${sign(b.worst12)} % (S&amp;P 500: ${sign(spy.worst12)} %); ${neg.length} von ${full} vollen Jahren endeten im Minus${neg.length ? ` (${neg.map(y => `${esc(y.year)}: ${sign(y.ret)} %`).join(", ")})` : ""}.` : ""}</li>
        <li><b>Was sie nicht leisten:</b> In Seitwärtsmärkten kauft und verkauft der Bot öfter zur falschen Zeit („Whipsaw“) – das kostet. Auch Trendfolge-Fonds mit Milliarden hatten Jahre im Minus.</li>
        <li><b>Erwartung – der Preis der Sicherheit:</b> deutlich weniger Rendite als „nur Aktien“, dafür viel kleinere Verluste.${b ? ` Im Rückblick ${esc(L.start.slice(0, 4))}–heute: Bot ${sign(b.cagr)} % pro Jahr bei höchstens −${fmt(b.maxDD, 0)} % Rückgang, S&amp;P 500 ${sign(spy.cagr)} % pro Jahr bei bis zu −${fmt(spy.maxDD, 0)} %.` : ""} Gerade in langen Aufwärtsphasen mit kurzen, heftigen Rücksetzern (wie 2011–2021) hinkt Trendfolge hinterher, weil sie nach dem Fall aus- und nach der Erholung wieder einsteigt – deshalb bleibt die Hälfte des Geldes als fester Kern immer investiert. Fallen Aktien und Anleihen gleichzeitig wie 2022, verliert auch der Kern.</li>
        <li><b>„Sehr ertragreich“ und „sicher im Plus“ gibt es nicht zusammen.</b> Wer mehr Rendite will, muss mehr Schwankung aushalten – die belegte Alternative ist ein breiter Aktien-ETF über viele Jahre, mit Rückgängen von 30 % und mehr zwischendurch.</li>
        <li><b>Erst Demo, dann vielleicht echt:</b> Lassen Sie den Bot mindestens 6–12 Monate im Demokonto laufen und vergleichen Sie Tagebuch und Rückblick. Echtgeld ist bewusst gesperrt und wird nur auf Ihren ausdrücklichen Wunsch freigeschaltet.</li>
      </ul>`);
  }

  function render() {
    const host = $("botBody");
    if (!host) return;
    if (!st && loading) { host.innerHTML = `<article class="card"><p class="muted">Lade den Stand des Trend-Bots …</p></article>`; return; }
    redraw(host, hero() + signalsCard() + journalCard() + backtestCard() + learnCard() + rulesCard() + honestCard() + researchCard() + guideCard() + realMoneyCard());
    const B = st && st.backtest;
    if (B && B.daily && $("botChart")) whenNear($("botChart"), () => chart($("botChart"), range === "weekly" && B.weekly ? B.weekly : B.daily));   // erst beim Aufklappen, sonst fehlt die Breite
    host.querySelectorAll("[data-range]").forEach(b => b.addEventListener("click", () => { range = b.dataset.range; render(); }));
    const rl = $("botReload");
    if (rl) rl.addEventListener("click", () => load(true, false));
    host.querySelectorAll("[data-go-bot]").forEach(a => a.addEventListener("click", () => {
      const h = $("botHint");
      if (h) h.hidden = false, h.innerHTML = `GitHub ist geöffnet: <b>„Run workflow“</b> → Befehl <b>${esc(a.dataset.goBot)}</b> wählen → grüner Knopf <b>„Run workflow“</b>. Danach hier <b>„Neu laden“</b>.`;
    }));
    window.dispatchEvent(new Event("dtd:sections"));
  }

  async function load(force = false, quiet = false) {
    if (loading || (st && !force)) return;
    loading = true;
    if (!st) render();
    const t = Date.now();
    const list = (await Promise.all([get(`data/trend-bot.json?t=${t}`), get(`${RAW}?t=${t}`)])).filter(d => d && Array.isArray(d.journal));
    const next = list.sort((a, b) => new Date(b.updated) - new Date(a.updated))[0] || null;
    loading = false;
    if (st && (!next || next.updated === st.updated)) {   // nichts Neues → nicht neu zeichnen
      if (!quiet && $("botHint")) $("botHint").hidden = false, $("botHint").innerHTML = `Kein neuer Stand. Zuletzt aktualisiert: ${timeDe(st.updated)} Uhr. Nach einem Start oder Stopp dauert es etwa eine Minute.`;
      return;
    }
    st = next || { setup: false, journal: [], events: [] };
    window.DTD.trendBot = st;
    window.dispatchEvent(new Event("dtd:trendbot"));
    if (!$("bot").hidden || !st.updated) render(); else needsRender = true;
  }
  let needsRender = false;
  window.addEventListener("hashchange", () => setTimeout(() => { if (needsRender && !$("bot").hidden) { needsRender = false; render(); } }, 0));
  window.DTD.startBot = () => load(false);
  window.DTD.reloadBot = (quiet = true) => load(true, quiet);
  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { const B = st && st.backtest; if (B && B.daily && $("botChart") && $("botChart").clientWidth) chart($("botChart"), range === "weekly" && B.weekly ? B.weekly : B.daily); }, 120); });
})();

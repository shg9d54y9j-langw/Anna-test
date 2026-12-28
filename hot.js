// ---------- HotStuff: Experten-Favoriten, Hoch- und Herabstufungen, skeptische Experten ----------
// Grundlage: dieselben Tagesdaten wie der Aktien-Check (stocks.json: eToro-Kurse, optional Finnhub-Analysten und Quartalszahlen).
// Regeln aus der Forschung: Empfehlungen zählen vor allem, wenn sie zum Kurstrend passen, und Änderungen (Hoch-/Herabstufungen)
// sagen mehr als der Stand (Jegadeesh u. a. 2004). Swing-Trades über Monate (Momentum nahe dem Jahreshoch) stehen im
// Swing-Planer – HotStuff zeigt nur dessen aktive Ideen; „Nach starken Zahlen“ ist eine Vorlage im Screener (Werkzeuge).
(() => {
  const A = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const DOI = (doi, text) => A(`https://doi.org/${doi}`, text);
  const sign = (x, d = 1) => (Number.isFinite(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const pc = (x, d = 1) => (Number.isFinite(x) ? `<span class="${x < 0 ? "down" : "up"}">${sign(x, d)} %</span>` : "–");
  const price = x => (!Number.isFinite(x) ? "–" : x >= 1000 ? fmt(x, 0) : x >= 10 ? fmt(x, 2) : fmt(x, 4));
  const COST = 0.3, STOP_ATR = 3, TARGET_ATR = 6;   // Swing über Monate: weiter Stop, Chance/Risiko 2 : 1
  let data = null, plan = null, loading = false;

  const total = r => (r ? r.sb + r.b + r.h + r.s + r.ss : 0);
  const buyShare = r => (total(r) ? (r.sb + r.b) / total(r) : null);
  const sellShare = r => (total(r) ? (r.s + r.ss) / total(r) : null);
  const delta = x => (x.rec && x.recPrev && total(x.recPrev) ? buyShare(x.rec) - buyShare(x.recPrev) : null);
  const trendUp = x => x.d200 > 0 && x.mom > 0, trendDown = x => x.d200 < 0 && x.mom < 0;

  function lists(items) {
    const st = items.filter(x => Number.isFinite(x.last) && Number.isFinite(x.atr) && x.atr > 0);
    const withRec = st.filter(x => x.rec && total(x.rec) >= 8);
    const fav = withRec.filter(x => buyShare(x.rec) >= 0.65 && trendUp(x))
      .map(x => ({ x, score: buyShare(x.rec) + 0.5 * (x.momRank || 0) / 100 + Math.max(-0.2, Math.min(0.2, delta(x) || 0)) }))
      .sort((a, b) => b.score - a.score).slice(0, 12).map(o => o.x);
    const up = withRec.filter(x => delta(x) >= 0.08).sort((a, b) => delta(b) - delta(a)).slice(0, 10);
    const skeptic = withRec.filter(x => (sellShare(x.rec) >= 0.2 || delta(x) <= -0.08) && trendDown(x)).sort((a, b) => sellShare(b.rec) - sellShare(a.rec)).slice(0, 10);
    // Momentum-Führer nahe am Jahreshoch (wie im Swing-Planer) – hier nur, um Favoriten mit dieser Stärke zu markieren
    const mom = st.filter(x => x.momRank >= 85 && x.d200 > 0 && x.d50 > 0 && x.dHi52 >= -7);
    return { fav, up, skeptic, momSet: new Set(mom.map(x => x.sym)) };
  }

  function swing(x) {
    const stopD = STOP_ATR * x.atr, tgtD = TARGET_ATR * x.atr, costD = x.last * COST / 100;
    return { entry: x.last, stop: x.last - stopD, target: x.last + tgtD, stopPct: -stopD / x.last * 100, tgtPct: tgtD / x.last * 100, pNoEdge: stopD / (stopD + tgtD), pNeeded: (stopD + costD) / (stopD + tgtD) };
  }
  function recBar(r, prev) {
    const n = total(r);
    if (!n) return "";
    const part = (k, cls, label) => (r[k] ? `<span class="rb ${cls}" style="flex:${r[k]}" title="${label}: ${r[k]}">${r[k]}</span>` : "");
    const d = prev && total(prev) ? (buyShare(r) - buyShare(prev)) * 100 : null;
    return `<div class="recbar" role="img" aria-label="${r.sb} starker Kauf, ${r.b} Kauf, ${r.h} Halten, ${r.s} Verkauf, ${r.ss} starker Verkauf">
      ${part("sb", "r1", "Starker Kauf")}${part("b", "r2", "Kauf")}${part("h", "r3", "Halten")}${part("s", "r4", "Verkauf")}${part("ss", "r5", "Starker Verkauf")}</div>
      <p class="muted small">${n} Analysten · ${fmt(buyShare(r) * 100, 0)} % Kauf, ${fmt(sellShare(r) * 100, 0)} % Verkauf${d !== null ? ` · zum Vormonat ${d > 0 ? "+" : ""}${fmt(d, 0)} Prozentpunkte Kauf` : ""}</p>`;
  }
  // eine Zeile je Aktie: Name, Einschätzung und Anteil der Kaufempfehlungen – Kauf, Stop, Ziel und Begründung beim Antippen
  const num = (l, v) => `<div><span>${l}</span> <span class="num">${v}</span></div>`;
  function card(x, { label, kind, why }, name) {
    const s = swing(x), g = window.DTD.score && window.DTD.score(x.sym), cls = kind === "sell" ? "red" : kind === "buy" ? "green" : "yellow";
    const note = g && Number.isFinite(g.note) ? `<b class="w-note ${window.DTD.scoreTone(g.note)}">${g.note}</b> <span class="muted">von 100</span>` : "–";
    const share = kind === "sell" ? `${fmt(sellShare(x.rec) * 100, 0)} % Verkauf` : `${fmt(buyShare(x.rec) * 100, 0)} % Kauf`;
    return foldRow({
      key: `hot-${name}-${x.sym}`, name: shortName(x.name), sub: x.sym, cls: "idea", attrs: ` data-sym="${esc(x.sym)}"`,
      state: `<span class="light ${cls}">${label}</span>`, mid: x.rec ? share : "", val: price(x.last), small: pc(x.chg1d),
      body: `${Math.abs(x.chg1d) >= 4 ? `<div class="why" data-why="${esc(x.sym)}"></div>` : ""}
        <p class="small">${why}</p>
        ${x.rec ? `<div>${recBar(x.rec, x.recPrev)}</div>` : ""}
        <div class="pf-nums">${kind === "sell"
          ? `${num("Zum 200-Tage-Schnitt", pc(x.d200))}${num("Momentum", pc(x.mom))}`
          : `${num("Kauf", `<b>${price(s.entry)}</b>`)}${num("Stop", `<b>${price(s.stop)}</b> ${pc(s.stopPct)}`)}${num("Ziel in 2–6 Monaten", `<b>${price(s.target)}</b> ${pc(s.tgtPct)}`)}`}${num("Gesamtnote", note)}${num("12 Monate", pc(x.ret12m))}</div>
        <div class="btn-row pf-actions"><button type="button" class="btn ghost" data-open="${esc(x.sym)}">Aktien-Check</button>${window.DTD.watch ? window.DTD.watch.button(x.sym) : ""}</div>`,
    });
  }
  // je Liste zuerst nur die stärksten sechs
  const openSec = new Set();
  const limit = () => 6;
  const section = (title, sub, items, render, empty, name) => {
    const all = openSec.has(name), shown = all ? items : items.slice(0, limit());
    return `<article class="card" data-section="${name}" data-fold="hot${name}"${name === "Favoriten" ? " data-fold-open" : ""}>
      <div class="card-head"><h2 class="card-title">${title}</h2><span class="muted small">${items.length} ${items.length === 1 ? "Aktie" : "Aktien"}</span></div>
      <p class="muted small" style="margin:0 0 12px">${sub}</p>
      ${items.length ? `<div class="pf-list">${shown.map(x => render(x, name)).join("")}</div>${items.length > limit() ? `<button type="button" class="btn ghost more-btn" data-hot-more="${name}" aria-expanded="${all}">${all ? "Weniger zeigen" : `Alle ${items.length} zeigen`}</button>` : ""}` : `<p class="muted">${empty}</p>`}
    </article>`;
  };
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-hot-more]");
    if (!b) return;
    const n = b.dataset.hotMore, opening = !openSec.has(n);
    if (opening) openSec.add(n); else openSec.delete(n);
    render();
    const sec = document.querySelector(`#hotBody [data-section="${n}"]`);
    if (sec && !opening) sec.scrollIntoView({ block: "start" });
  });

  function keyCard() {
    return `<details class="info card" data-section="Experten freischalten">
      <summary>Expertenmeinungen freischalten</summary>
      <p>Kostenlos, einmalig etwa 3 Minuten. Die Analysten-Einschätzungen und Quartalszahlen kommen von Finnhub. Ohne Schlüssel bleiben die Experten-Listen leer – der Swing-Planer rechnet auch ohne.</p>
      <ol class="steps">
        <li>Auf ${A("https://finnhub.io/register", "finnhub.io/register")} ein kostenloses Konto anlegen und den <b>API Key</b> kopieren.</li>
        <li>In GitHub: ${A("https://github.com/shg9d54y9j-langw/Anna-test/settings/secrets/actions", "Settings → Secrets → Actions")} → <b>„New repository secret“</b> → Name <code>FINNHUB_API_KEY</code>, Wert = der Schlüssel. Nie in einen Chat kopieren.</li>
        <li>Fertig. Beim nächsten Datenlauf (Mo–Fr gegen 6 und 14:35 Uhr) erscheinen Analysten, Hoch- und Herabstufungen und Quartalszahlen – hier und im Aktien-Check.</li>
      </ol>
      <p class="muted small">Der Schlüssel wird nur an finnhub.io gesendet. Finnhub liefert Analystendaten für US-Aktien.</p>
    </details>`;
  }

  const PLAN = { buy: ["Kaufzone", "green"], wait: ["Order setzen", "yellow"], alert: ["Kursalarm", "yellow"] };
  function planCard() {
    const act = plan && Array.isArray(plan.setups) ? plan.setups.filter(s => PLAN[s.state]).sort((a, b) => Object.keys(PLAN).indexOf(a.state) - Object.keys(PLAN).indexOf(b.state) || (b.score || 0) - (a.score || 0)).slice(0, 8) : [];
    const t = plan && plan.updated ? new Date(plan.updated).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : null;
    const row = s => { const [l, c] = s.state === "buy" && s.earnSoon ? ["Zahlen abwarten", "yellow"] : PLAN[s.state]; return `<button type="button" class="pf-row w-row w-link hs-plan-row" data-open="${esc(s.sym)}" data-sym="${esc(s.sym)}"><span class="pf-who"><b>${esc(shortName(s.name || s.sym))}</b><small>${esc(s.sym)}</small></span>
        <span class="pf-state"><span class="light ${c}">${l}</span></span><span class="pf-worth"><b class="num">${price(s.entry)}</b><small class="num">Stop ${pc(s.stopPct, 0)}</small></span></button>`; };
    return `<article class="card" data-section="Swing-Trades" data-fold="hotSwing">
      <div class="card-head"><h2 class="card-title">Swing-Trades</h2><span class="muted small">${act.length ? `${act.length} aktiv` : plan === null ? "lade …" : "gerade keine"}</span></div>
      <p class="small" style="margin-bottom:10px">${t ? `Stand ${t} Uhr. ` : ""}${act.length ? "Kauf und Stop aus dem Swing-Planer; dort stehen auch Betrag und Teilziel." : plan ? "Gerade ist keine Idee kaufbereit – der Planer wartet auf bessere Kurse." : ""}</p>
      ${act.length ? `<div class="hs-plan">${act.map(row).join("")}</div>` : ""}
      <div class="btn-row" style="margin-top:12px"><a class="btn ghost" href="#swing">Zum Swing-Planer →</a><a class="btn ghost" href="#tools">Screener: nach starken Zahlen →</a></div>
    </article>`;
  }

  function render() {
    const host = $("hotBody");
    if (!host) return;
    if (!data) { host.innerHTML = `<article class="card"><p class="muted">${loading ? "Lade die Tagesdaten …" : "Noch keine Tagesdaten vorhanden – sie erscheinen nach dem nächsten Datenlauf."}</p></article>`; return; }
    const L = lists(data.items), hasExperts = data.items.some(x => x.rec);
    const t = new Date(data.updated).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
    const head = `<p class="stand-line muted small">Stand ${t} Uhr · ${data.items.length} Aktien und ETFs geprüft${hasExperts ? "" : " · ohne Analystendaten"}</p>`;
    const expertSections = hasExperts ? [
      section("Experten-Favoriten", "Mindestens 65 % der Analysten sagen Kauf, und der Kurs steigt.", L.fav,
        (x, n) => card(x, { label: "Kaufen-Kandidat", kind: "buy", why: `${fmt(buyShare(x.rec) * 100, 0)} % der Analysten sagen Kauf, Kurs ${sign(x.d200)} % über dem 200-Tage-Schnitt, Momentum-Rang ${x.momRank}.${L.momSet.has(x.sym) ? " <b>Zusätzlich Momentum-Führer nahe am Jahreshoch</b> – die stärkste Kombination." : ""}` }, n),
        "Heute erfüllt keine Aktie beide Bedingungen.", "Favoriten"),
      section("Hochgestuft", "Deutlich mehr Kaufempfehlungen als vor einem Monat (mindestens 8 Prozentpunkte).", L.up,
        (x, n) => card(x, { label: trendUp(x) ? "Kaufen-Kandidat" : "Beobachten", kind: trendUp(x) ? "buy" : "watch", why: `Hochstufungen sagen mehr als der Stand der Empfehlungen (${DOI("10.1111/j.1540-6261.2004.00657.x", "Jegadeesh u. a. 2004")}). ${trendUp(x) ? "Der Kurstrend passt." : "Der Kurstrend bestätigt es noch nicht – abwarten, bis der Kurs über dem 200-Tage-Schnitt liegt."}` }, n),
        "Diesen Monat keine deutlichen Hochstufungen.", "Hochgestuft"),
      section("Lieber meiden", "Mindestens 20 % der Analysten sagen Verkauf oder haben deutlich herabgestuft – und der Kurs fällt.", L.skeptic,
        (x, n) => card(x, { label: "Lieber meiden", kind: "sell", why: `Skeptische Analysten und fallender Trend zeigen in dieselbe Richtung. Verkaufsempfehlungen sind selten (Banken empfehlen ungern Verkauf, ${DOI("10.1093/rfs/12.4.653", "Michaely &amp; Womack 1999")}) – wenn sie kommen, haben sie mehr Gewicht. Wenn Sie den Wert halten: Verkauf prüfen. Leerverkauf (auf fallende Kurse setzen) ist für Einsteiger zu riskant.` }, n),
        "Heute keine Aktie mit skeptischen Analysten und Abwärtstrend.", "Skeptisch"),
    ].join("") : keyCard();
    const method = `<article class="card" data-section="Methode" data-fold="hotMethode">
      <div class="card-head"><h2 class="card-title">So wird ausgewählt</h2><span class="muted small">Regeln</span></div>
      <p class="small">Ausgewählt wird nach festen Regeln, nicht nach Bauchgefühl. <b>Kaufen-Kandidat</b> heißt: Experten und Kurstrend zeigen in dieselbe Richtung – das ist der Fall, in dem Empfehlungen laut Forschung am ehesten etwas taugen. Eine Garantie ist das nie: Auch die besten Signale liegen oft daneben, deshalb hat jede Idee einen Stop.</p>
      <ul class="checklist">
        <li><b>Analysten liegen oft daneben.</b> Die am besten bewerteten Aktien schlugen die schlechtesten vor Kosten um rund 4 % pro Jahr, nach Kosten blieb kaum etwas (${DOI("10.1111/0022-1082.00336", "Barber u. a. 2001")}). Analysten von Banken, die an der Firma verdienen, sind zu optimistisch (${DOI("10.1093/rfs/12.4.653", "Michaely &amp; Womack 1999")}).</li>
        <li><b>Deshalb nur mit Bestätigung durch den Kurs:</b> Hervorgehoben wird nur, wo Experten und Trend übereinstimmen; Änderungen zählen mehr als der Stand (${DOI("10.1111/j.1540-6261.2004.00657.x", "Jegadeesh u. a. 2004")}).</li>
        <li><b>Kauf, Stop und Ziel:</b> Stop 3 × ATR (Platz für normale Schwankungen), Ziel 6 × ATR – Chance zu Risiko 2 : 1. Setzen Sie Stop und Ziel bei eToro direkt beim Kauf („Stop Loss“, „Take Profit“), und riskieren Sie pro Idee höchstens 1–2 % des Kontos (Rechner im Aktien-Check, fertige Pläne im Swing-Planer).</li>
        <li><b>Streuen:</b> Lieber mehrere kleine Positionen aus verschiedenen Branchen als eine große. Einzelne Ideen scheitern oft – die Regel wirkt erst über viele Trades.</li>
        <li><b>Weitere Expertenmeinungen:</b> In eToro beim Wert unter „Analyse“ (Kursziele der Analysten) und „Nachrichten“; Live-Nachrichten auch im Aktien-Check.</li>
      </ul>
      <p class="muted small">Keine Anlageberatung. Daten: eToro-Kurse${hasExperts ? ", Finnhub (Analysten, Quartalszahlen)" : ""}. Aktualisierung an Börsentagen gegen 6 und 14:35 Uhr.</p>
    </article>`;
    redraw(host, head + expertSections + planCard() + method);
    if (window.DTD.fillWhy) window.DTD.fillWhy(host);
    window.dispatchEvent(new Event("dtd:sections"));
  }

  async function load(force = false) {
    if (loading || (data && !force)) return;
    loading = true;
    if (!data) render();
    // gemeinsamer Lader (data.js): dieselbe Aktien-Datei wie in allen Bereichen, nur einmal übers Netz
    let [next, p] = await Promise.all([window.DTD.shared.load("stocks", force), window.DTD.shared.load("swing", force)]);
    next = next || data;
    if (window.DTD.scoreReady) await window.DTD.scoreReady();   // Gesamtnote in den Karten
    loading = false;
    const newPlan = p && (!plan || p.updated !== plan.updated);
    if (p) plan = p; else if (plan === null) plan = false;
    if (data && next && next.updated === data.updated && !newPlan) return;   // nichts Neues
    data = next;
    render();
  }
  window.DTD.startHot = () => load(false);
  window.DTD.reloadHot = () => load(true);
  window.DTD.hotLists = () => (data ? lists(data.items) : null);
})();

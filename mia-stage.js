// ---------- Mias Bühne: ein Gedanke nach dem anderen, zum Anfassen ----------
// Statt einer Chatliste steht Mia groß vor heller See (Himmel nach Tageszeit, Wetter nach der Marktlage) und sagt im Textfeld
// einen Gedanken nach dem anderen. Eine Szene = { beats, ask }; ein Gedanke = { s: Text (gezeigt und gesprochen), more: nur
// gesprochen, h: weiteres HTML, p: Regler oder Diagramm, ev: Belege (mia-wissen.js), k: Art der Aussage, m: Stimmung, ask, go }.
// Mit Ton geht es nach jedem Gedanken von selbst weiter – außer man fasst etwas an; ohne Ton per Tipp auf „Weiter“ oder den Text.
// props: kleine Regler und Diagramme ohne Bibliothek. Alles wird im Browser gerechnet.
(() => {
  const fin = Number.isFinite;
  const W = () => window.DTD.miaWissen;
  const eur0 = v => `${v < 0 ? "−" : ""}${fmt(Math.abs(v), 0)}\u00a0€`;
  const pc0 = (v, d = 0) => `${v < 0 ? "−" : v > 0 ? "+" : ""}${fmt(Math.abs(v), d)} %`;
  const px = v => (!fin(v) ? "–" : v >= 1000 ? fmt(v, 0) : v >= 1 ? fmt(v, 2) : fmt(v, 4));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---------- Hintergrund: Himmel, Wolken, See ----------
  const CUMULUS = "M4 66C-2 56 4 44 18 45 18 28 38 18 53 27 62 8 90 5 102 22 118 13 139 23 139 41 156 40 166 52 160 66Z";
  const cloud = (x, y, k, cls) => `<g class="sk-cloud ${cls}"><g transform="translate(${x} ${y}) scale(${k})"><path class="c1" d="${CUMULUS}"/><path class="c2" d="M8 66C24 57 40 63 56 56 72 64 92 53 110 59 128 52 146 58 160 66Z"/></g></g>`;
  const SKY = `<svg class="mia-sky" viewBox="0 0 480 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs><linearGradient id="skA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sky-1)"/><stop offset=".62" style="stop-color:var(--sky-2)"/><stop offset="1" style="stop-color:var(--sky-3)"/></linearGradient>
        <linearGradient id="skB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sea-1)"/><stop offset="1" style="stop-color:var(--sea-2)"/></linearGradient></defs>
      <rect width="480" height="420" fill="url(#skA)"/>
      <g class="sk-stars">${[[40, 40], [96, 84], [150, 28], [330, 50], [392, 96], [440, 34], [272, 22], [214, 70]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.3 : 2}"/>`).join("")}</g>
      <g class="sk-sun"><circle class="s2" cx="386" cy="108" r="46"/><circle class="s1" cx="386" cy="108" r="30"/></g>
      ${cloud(-26, 150, 1.25, "a")}${cloud(300, 176, 1.12, "b")}${cloud(168, 66, .5, "c")}<g class="sk-more">${cloud(14, 70, .82, "d")}${cloud(300, 24, .8, "e")}</g>
      <path class="sk-gull" d="M92 120q7-7 12 0 5-7 12 0M124 104q5-5 9 0 4-5 9 0"/>
      <rect y="272" width="480" height="148" fill="url(#skB)"/><path class="sk-line" d="M0 272H480"/>
      <g class="sk-boat"><path class="hull" d="M404 270h30l-5 8h-20z"/><path class="sail" d="M418 268V240q12 10 13 28zM415 268V246q-9 8-10 22z"/></g>
      <g class="sk-waves">${[[24, 292, 46], [120, 304, 60], [372, 298, 70], [250, 316, 52], [40, 330, 76], [410, 334, 52], [170, 346, 64], [310, 358, 80]].map(([x, y, w]) => `<path d="M${x} ${y}q${w / 8}-4 ${w / 4} 0t${w / 4} 0 ${w / 4} 0 ${w / 4} 0"/>`).join("")}</g>
      <g class="sk-rain">${Array.from({ length: 18 }, (_, i) => `<path d="M${(i * 53) % 480 + 14} ${(i * 37) % 210 + 40}l-7 22"/>`).join("")}</g></svg>`;
  const TOD = h => (h >= 5 && h < 10 ? "morning" : h >= 10 && h < 17 ? "day" : h >= 17 && h < 21 ? "evening" : "night");
  const WEATHER = { green: ["Rückenwind", "Die Marktlage ist gut"], yellow: ["wechselhaft", "Die Marktlage ist gemischt"], red: ["stürmisch", "Die Marktlage ist schwach"] };

  // ---------- Regler und Diagramme ----------
  // Jeder Baustein ist ein Stück HTML mit data-mp; update() rechnet ihn nach jeder Berührung neu
  const range = (k, min, max, step, v, label) => `<input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${esc(label)}">`;
  const props = {
    // Was, wenn eine Aktie (oder das ganze Depot) fällt? w = Anteil am Depot in %, v = Depotwert in Euro (oder null)
    drop({ name, w = 100, value = null, start = 20, whole = false }) {
      return `<div class="mp" data-mp="drop" data-w="${w}" data-v="${fin(value) ? value : ""}" data-whole="${whole ? 1 : ""}">
        <p class="mp-q">Was, wenn ${whole ? "alle Aktien" : `<b>${esc(name)}</b>`} um <b class="num" data-o="p"></b> ${whole ? "fallen" : "fällt"}?</p>${range("p", 5, 80, 5, start, `Kursrückgang ${name || ""}`)}
        <div class="mp-keep" aria-hidden="true"><span></span></div><p class="mp-r" data-o="r"></p></div>`;
    },
    // Sparplan: Betrag und Jahre, 5 % im Jahr nach Inflation (langjähriger Schnitt der Welt-Aktien, Beleg „praemie“)
    save({ m = 200, y = 25 } = {}) {
      return `<div class="mp" data-mp="save"><div class="mp-two"><label>Im Monat <b class="num" data-o="m"></b>${range("m", 25, 1500, 25, clamp(Math.round(m / 25) * 25, 25, 1500), "Betrag im Monat")}</label><label>Dauer <b class="num" data-o="y"></b>${range("y", 1, 40, 1, clamp(Math.round(y), 1, 40), "Dauer in Jahren")}</label></div>
        <svg class="mp-chart" viewBox="0 0 320 120" role="img" aria-label="Verlauf: eingezahlter Betrag und Wert"><path class="a" d=""/><path class="l" d=""/><path class="i" d=""/><circle class="d" r="4"/></svg>
        <p class="mp-leg"><span class="v">Wert</span><span class="i">eingezahlt</span></p><p class="mp-r" data-o="r"></p><p class="mp-n">5 % im Jahr nach Inflation, vor Steuern und Kosten – ein Durchschnitt, kein Versprechen.</p></div>`;
    },
    // Kaufkraft von 1.000 Euro bei p % Inflation
    inflation({ p = 2, y = 10 } = {}) {
      return `<div class="mp" data-mp="infl" data-p="${p}"><p class="mp-q">1.000 € am Girokonto, nach <b class="num" data-o="y"></b> bei ${fmt(p, 1)} % Teuerung:</p>${range("y", 1, 40, 1, y, "Jahre")}<div class="mp-keep" aria-hidden="true"><span></span></div><p class="mp-r" data-o="r"></p></div>`;
    },
    // Wie viel Plus braucht es, um ein Minus aufzuholen?
    catchup({ start = 30, name = "" } = {}) {
      return `<div class="mp" data-mp="catch"><p class="mp-q">${name ? `<b>${esc(name)}</b>: ` : ""}Ein Minus von <b class="num" data-o="p"></b> braucht zum Aufholen</p>${range("p", 5, 90, 5, clamp(Math.round(start / 5) * 5, 5, 90), "Verlust in Prozent")}
        <div class="mp-pair" aria-hidden="true"><span class="neg"></span><span class="pos"></span></div><p class="mp-r" data-o="r"></p></div>`;
    },
    // Tagesbewegungen: Balken nach links (Minus) und rechts (Plus), antippen öffnet die Aktie
    moves(rows) {
      const L = rows.filter(r => fin(r.v)).sort((a, b) => b.v - a.v);
      if (!L.length) return "";
      const show = L.length > 7 ? [...L.slice(0, 4), ...L.slice(-3)] : L, mx = Math.max(1, ...L.map(r => Math.abs(r.v)));
      return `<div class="mp mp-moves" role="list">${show.map(r => `<button type="button" role="listitem" class="mp-mv ${r.v < 0 ? "down" : "up"}" data-open="${esc(r.sym)}"><span class="n">${esc(r.name)}</span><span class="t" aria-hidden="true"><i style="width:${(Math.abs(r.v) / mx * 50).toFixed(1)}%"></i></span><b class="num">${pc0(r.v, 1)}</b></button>`).join("")}${L.length > show.length ? `<p class="mp-n">und ${L.length - show.length} weitere dazwischen</p>` : ""}</div>`;
    },
    // Balken in einer Farbe mit Richtwert-Strich: Anteile im Depot oder Ausgaben
    bars(rows, { ref = null, refText = "", max = 0 } = {}) {
      if (!rows.length) return "";
      const mx = Math.max(max, ref || 0, ...rows.map(r => Math.max(r.v, r.ref || 0))) || 1, at = v => `${Math.min(100, v / mx * 100).toFixed(1)}%`;
      return `<div class="mp mp-bars" role="list">${rows.map(r => { const tag = r.sym ? "button" : "div"; return `<${tag}${r.sym ? ` type="button" data-open="${esc(r.sym)}"` : ""} role="listitem" class="mp-b${r.over ? " over" : ""}"><span class="n">${esc(r.name)}</span><b class="num">${esc(r.t)}</b><span class="t" aria-hidden="true"><i style="width:${at(r.v)}"></i>${ref || r.ref ? `<u style="left:${at(r.ref || ref)}"></u>` : ""}</span></${tag}>`; }).join("")}${refText ? `<p class="mp-n">${esc(refText)}</p>` : ""}</div>`;
    },
    // Kurs auf einen Blick: Marken auf einer Linie. marks = [{ v, l, k: stop|entry|target|buy|high }], last = Kurs jetzt
    gauge({ last, marks, cur = "" }) {
      const M = marks.filter(m => fin(m.v)).sort((a, b) => a.v - b.v);
      if (!fin(last) || !M.length) return "";
      const lo = Math.min(last, M[0].v), hi = Math.max(last, M[M.length - 1].v), pad = (hi - lo || last * .1) * .08, X = v => (v - lo + pad) / (hi - lo + 2 * pad) * 100;
      // Beschriftung unter der Linie: Überlappt sie sich (geschätzte Breite), rutscht sie eine Zeile tiefer
      const side = x => (x < 16 ? "l" : x > 84 ? "r" : "m"), ends = [];
      const lab = M.map(m => {
        const x = X(m.v), w = (m.l.length + px(m.v).length + 1) * 2.15, sd = side(x), from = sd === "l" ? x : sd === "r" ? x - w : x - w / 2;
        let r = 0;
        while (r < 3 && ends[r] !== undefined && ends[r] > from - 2) r++;
        ends[r] = from + w;
        return { ...m, x, row: r };
      }), rows = ends.length;
      return `<div class="mp mp-g" style="--rows:${rows}"><div class="g-l" aria-hidden="true"></div><span class="g-now ${side(X(last))}" style="left:${X(last).toFixed(1)}%"><b class="num">${px(last)}</b> jetzt</span>${lab.map(m => `<span class="g-m ${esc(m.k)} ${side(m.x)}" style="left:${m.x.toFixed(1)}%;--r:${m.row}"><i></i><span>${esc(m.l)} <b class="num">${px(m.v)}</b></span></span>`).join("")}${cur ? `<span class="g-c">${esc(cur)}</span>` : ""}</div>`;
    },
    // Risiko je Kauf und Obergrenze je Aktie: ausprobieren und übernehmen (plan.js)
    risk({ value = null, stop = 15 } = {}) {
      const P = window.DTD.plan;
      if (!P) return "";
      const c = P.cfg(), seg = (k, L, cur, f) => `<div class="seg" role="group" data-seg="${k}">${L.map(v => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${f(v)}</button>`).join("")}</div>`;
      return `<div class="mp" data-mp="risk" data-v="${fin(value) ? value : ""}" data-stop="${clamp(stop, 3, 20)}"><div class="mp-two"><div><span>Verlust je Kauf, höchstens</span>${seg("risk", P.RISKS, c.risk, v => `${fmt(v, v % 1 ? 1 : 0)} %`)}</div><div><span>In einer Aktie, höchstens</span>${seg("max", P.MAXES, c.max, v => `${v} %`)}</div></div><p class="mp-r" data-o="r"></p></div>`;
    },
    // Monatslimit einer Ausgaben-Kategorie: schieben, beim Loslassen gespeichert (budget.js). days = Tage bis Monatsende
    limit({ c, name, spent = 0, days = 1, v = 0, avg = null }) {
      const max = Math.max(100, Math.ceil(Math.max(v * 2, spent * 1.6, (avg || 0) * 2) / 50) * 50);
      return `<div class="mp" data-mp="limit" data-c="${esc(c)}" data-spent="${spent}" data-days="${days}" data-avg="${fin(avg) ? avg : ""}"><p class="mp-q">${esc(name)}: höchstens <b class="num" data-o="v"></b> im Monat</p>${range("v", 0, max, 10, clamp(Math.round(v / 10) * 10, 0, max), `Limit für ${name}`)}<p class="mp-r" data-o="r"></p></div>`;
    },
    // Sparziel: Wie schnell geht es mit x Euro im Monat?
    goal({ name, left, need = null, m = 100 }) {
      const max = Math.max(200, Math.ceil(Math.max(m * 2.5, (need || 0) * 2.5, left / 6) / 50) * 50);
      return `<div class="mp" data-mp="goal" data-left="${left}" data-need="${fin(need) ? need : ""}"><p class="mp-q">Mit <b class="num" data-o="m"></b> im Monat ist <b>${esc(name)}</b></p>${range("m", 10, max, 10, clamp(Math.round(m / 10) * 10, 10, max), `Betrag im Monat für ${name}`)}<p class="mp-r" data-o="r"></p></div>`;
    },
    // Schätzfrage: drei Antworten, danach der Beleg
    quiz(i) { return `<div class="mp mp-quiz" data-mp="quiz">${W().QUIZ[i].a.map((a, k) => `<button type="button" data-q="${i}" data-a="${k}">${esc(a)}</button>`).join("")}</div>`; },
  };
  const out = (el, k, html) => { const o = el.querySelector(`[data-o="${k}"]`); if (o) o.innerHTML = html; };
  const val = (el, k) => Number(el.querySelector(`input[data-k="${k}"]`).value);
  const fill = rangeFill;   // app.js
  const jahre = n => `${n} ${n === 1 ? "Jahr" : "Jahren"}`;
  const UPD = {
    drop(el) {
      const p = val(el, "p"), w = Number(el.dataset.w), v = el.dataset.v === "" ? null : Number(el.dataset.v), loss = w * p / 100;
      out(el, "p", `${p} %`);
      el.querySelector(".mp-keep span").style.width = `${100 - loss}%`;
      const depot = el.dataset.whole ? (v === null ? "" : `Das wären <b class="num">${eur0(-v * loss / 100)}</b>. `) : `Das Depot verliert <b class="num">${v === null ? "" : `${eur0(-v * loss / 100)} · `}${pc0(-loss, loss < 10 ? 1 : 0)}</b>. `;
      out(el, "r", `${depot}Zum Aufholen braucht es <b class="num">${pc0((1 / (1 - p / 100) - 1) * 100)}</b>.`);
      return `minus ${p} Prozent`;
    },
    save(el) {
      const m = val(el, "m"), y = val(el, "y"), i = Math.pow(1.05, 1 / 12) - 1, at = n => (m * (Math.pow(1 + i, n) - 1)) / i, N = y * 12, end = at(N), paid = m * N;
      out(el, "m", eur0(m)); out(el, "y", `${y} ${y === 1 ? "Jahr" : "Jahre"}`);
      const X = n => 4 + n / N * 300, Y = v => 114 - v / end * 104, pts = Array.from({ length: 41 }, (_, k) => { const n = N * k / 40; return `${X(n).toFixed(1)} ${Y(at(n)).toFixed(1)}`; });
      el.querySelector(".a").setAttribute("d", `M4 114L${pts.join("L")}L304 114Z`);
      el.querySelector(".l").setAttribute("d", `M${pts.join("L")}`);
      el.querySelector(".i").setAttribute("d", `M4 114L304 ${Y(paid).toFixed(1)}`);
      const d = el.querySelector(".d"); d.setAttribute("cx", "304"); d.setAttribute("cy", Y(end).toFixed(1));
      out(el, "r", `Eingezahlt <b class="num">${eur0(paid)}</b>, daraus würden etwa <b class="num">${eur0(Math.round(end / 100) * 100)}</b> in heutiger Kaufkraft.`);
      return "";
    },
    infl(el) {
      const y = val(el, "y"), left = 1000 / Math.pow(1 + Number(el.dataset.p) / 100, y);
      out(el, "y", jahre(y));
      el.querySelector(".mp-keep span").style.width = `${left / 10}%`;
      out(el, "r", `Damit kauft man noch so viel wie heute mit <b class="num">${eur0(left)}</b>.`);
      return jahre(y);
    },
    catch(el) {
      const p = val(el, "p"), need = (1 / (1 - p / 100) - 1) * 100;
      out(el, "p", `${p} %`);
      const mx = Math.max(100, need) / 100;
      el.querySelector(".neg").style.width = `${p / mx}%`; el.querySelector(".pos").style.width = `${need / mx}%`;
      out(el, "r", `<b class="num">${pc0(need)}</b>${p === 50 ? " – eine Verdopplung" : p > 50 ? " – mehr als eine Verdopplung" : ""}`);
      return `minus ${p} Prozent`;
    },
    risk(el) {
      const on = k => Number((el.querySelector(`[data-seg="${k}"] [aria-pressed="true"]`) || {}).dataset?.v), r = on("risk"), m = on("max"), stop = Number(el.dataset.stop), base = el.dataset.v === "" ? 10000 : Number(el.dataset.v);
      const byRisk = base * r / 100 / (stop / 100), cap = base * m / 100, amt = Math.min(byRisk, cap);
      out(el, "r", `Bei ${el.dataset.v === "" ? "10.000 € Kapital" : "diesem Depot"} und einem Stop ${fmt(stop, 0)} % unter dem Kauf: höchstens <b class="num">${eur0(amt)}</b> je Aktie, Verlust am Stop rund <b class="num">${eur0(amt * stop / 100)}</b>.${byRisk > cap ? ` Hier bremst die Grenze von ${m} %.` : ""}`);
      return "";
    },
    limit(el) {
      const v = val(el, "v"), spent = Number(el.dataset.spent), days = Number(el.dataset.days), avg = el.dataset.avg === "" ? null : Number(el.dataset.avg), left = v - spent;
      out(el, "v", v ? eur0(v) : "– kein Limit –");
      out(el, "r", !v ? `Bisher sind es <b class="num">${eur0(spent)}</b>${avg ? `, im Schnitt der Vormonate <b class="num">${eur0(avg)}</b>` : ""}.` : `${left >= 0 ? `Davon sind noch <b class="num">${eur0(left)}</b> frei${days > 1 ? `, also <b class="num">${eur0(left / days)}</b> am Tag` : ""}.` : `Das sind schon <b class="num down">${eur0(-left)}</b> zu viel.`}${avg ? ` Schnitt der Vormonate: ${eur0(avg)}.` : ""}`);
      return v ? `${v} Euro` : "kein Limit";
    },
    goal(el) {
      const m = val(el, "m"), n = Math.ceil(Number(el.dataset.left) / m), d = new Date();
      d.setDate(1); d.setMonth(d.getMonth() + n - 1);
      out(el, "m", eur0(m));
      out(el, "r", `in <b class="num">${n} ${n === 1 ? "Monat" : "Monaten"}</b> geschafft, also ${n > 600 ? "erst in vielen Jahren" : `im ${d.toLocaleDateString("de-AT", { month: "long", year: "numeric" })}`}.${el.dataset.need ? ` Für den Termin braucht es <b class="num">${eur0(Math.ceil(Number(el.dataset.need)))}</b> im Monat.` : ""}`);
      return `${m} Euro im Monat`;
    },
    quiz() { return ""; },
  };
  function update(el) {
    const f = UPD[el.dataset.mp];
    if (!f) return;
    for (const r of el.querySelectorAll('input[type="range"]')) fill(r);
    const txt = f(el), r1 = el.querySelector('input[type="range"]');
    if (txt && r1) r1.setAttribute("aria-valuetext", txt);
  }
  const init = root => { for (const el of root.querySelectorAll("[data-mp]")) update(el); };

  // ---------- Belege und Art der Aussage ----------
  const KIND = { rat: ["Mias Einschätzung", "Dafür gibt es keinen eindeutigen Beleg – entscheiden Sie selbst."], data: ["aus Ihren Daten", ""], stand: ["Daten der App", ""], rechnung: ["reine Rechnung", ""], regel: ["Regel der App", "Faustregel, keine Garantie."], lex: ["Lexikon der App", "Erklärung eines Begriffs, keine Empfehlung."] };
  function proof(b) {
    const chips = (b.ev || []).map(id => (W() ? W().chip(id) : "")).join("");
    const tax = b.k === "steuer" ? taxChip(b.tax) : "", k = KIND[b.k];
    const tag = k && !(b.k === "rechnung" && chips.includes("mia-ev-dot rechnung")) ? `<span class="mia-k" title="${esc(k[1])}">${esc(k[0])}${b.src ? ` · ${esc(b.src)}` : ""}</span>` : "";
    return chips || tag || tax ? `<div class="mia-evs">${chips}${tax}${tag}</div>` : "";
  }
  function taxChip(name = "Steuersatz") {
    const w = window.DTD.shared.get("wealth"), t = w && Array.isArray(w.tax) ? w.tax.find(x => x.t === name) || w.tax[0] : null;
    return `<details class="mia-ev"><summary><span class="mia-ev-dot amtlich" aria-hidden="true"></span>Steuer in Österreich <span class="mia-ev-l">Stand ${t && w.reviewed ? esc(w.reviewed.slice(0, 4)) : "2026"}</span></summary><div class="mia-ev-b"><p>${t ? esc(t.text) : "27,5 % Kapitalertragsteuer (KESt) auf Kursgewinne und Dividenden."}</p><ul><li><a href="https://www.bmf.gv.at/themen/steuern/sparen-veranlagen/information-zu-einkuenften-aus-kapitalvermoegen.html" target="_blank" rel="noopener noreferrer">Finanzministerium: Einkünfte aus Kapitalvermögen</a></li></ul></div></details>`;
  }
  // Antworten zum Antippen: ["Text", "watch"] öffnet ein Thema, "say:…" sagt einen Satz, "fill:…" schreibt ihn vor, "go:…" zeigt eine Stelle der App
  const askBtn = ([label, to]) => (to.startsWith("go:") ? `<button type="button" class="mia-chip go" data-mia-go="${esc(to.slice(3))}">${esc(label)}</button>` : to.startsWith("say:") ? `<button type="button" class="mia-chip" data-mia-say="${esc(to.slice(4))}">${esc(label)}</button>` : to.startsWith("fill:") ? `<button type="button" class="mia-chip" data-mia-fill="${esc(to.slice(5))}">${esc(label)}</button>` : `<button type="button" class="mia-chip" data-mia-chip="${esc(to)}">${esc(label)}</button>`);
  const row = L => { const l = L.filter(Boolean); return l.length ? `<div class="mia-asks">${l.join("")}</div>` : ""; };
  const asks = (b, more = []) => row([...(b.btn || []), ...[...(b.ask || []), ...(b.go || []).map(([l, t]) => [l, `go:${t}`]), ...more].map(askBtn)]);
  const UNIT = /^(%|€|\$|USD|EUR|Prozent|Euro|Stück|Jahre?n?)/;   // Zahl und Einheit bleiben in einer Zeile
  // ganzer Gedanke als HTML (für den Verlauf)
  const beatHtml = b => `<div class="mia-b">${b.s ? `<p>${esc(b.s)}</p>` : ""}${b.h || ""}${b.p || ""}${proof(b)}${row(b.btn || [])}</div>`;

  // ---------- Bühne ----------
  // opt: { root, words(text) → gesprochene Fassung, speak(text, done), hush(), voice() → Ton an?, mood(m), end() }
  function create(opt) {
    const root = opt.root, q = s => root.querySelector(s);
    const scene = q(".mia-scene"), box = q(".mia-box"), scroll = q(".mia-box-s"), inner = q(".mia-box-i"), you = q(".mia-you"), beatEl = q(".mia-beat"), nav = q(".mia-nav");
    let sc = null, i = 0, auto = true, timer = null;
    const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    function paintSky(hour, light) { scene.dataset.tod = TOD(hour); scene.dataset.weather = WEATHER[light] ? light : "yellow"; }
    // Textfeld so hoch wie sein Inhalt, höchstens bis unter Mias Kinn; die Bühne darüber gleitet mit
    function fit() {
      if (!root.clientHeight || box.hidden) return;
      const free = root.clientHeight - q(".mia-dock").offsetHeight, want = inner.offsetHeight + nav.offsetHeight + (box.offsetHeight - scroll.offsetHeight - nav.offsetHeight);
      const tight = want > free - 236, max = free - (tight ? Math.min(178, Math.max(132, Math.round(free * .3))) : 236);
      root.classList.toggle("is-tight", tight);
      box.style.height = `${Math.round(Math.min(want, max))}px`;
      box.classList.toggle("scrolls", want > max + 2);
    }
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => fit()); ro.observe(inner); ro.observe(root); }
    window.addEventListener("resize", fit);

    function say(text) { you.textContent = text; you.hidden = !text; }
    function show(k, speak = true) {
      if (!sc || !sc.beats[k]) return;
      clearTimeout(timer);
      i = k;
      const b = sc.beats[k], text = opt.words(b.s || ""), n = sc.beats.length, voice = opt.voice();
      beatEl.innerHTML = `${text ? `<p class="mia-line${voice && speak ? " is-live" : ""}">${text.split(/\s+/).map((w, j, L) => `${j ? (UNIT.test(w) && /\d$/.test(L[j - 1]) ? "\u00a0" : " ") : ""}<span data-w="${j}">${esc(w)}</span>`).join("")}</p>` : ""}${b.h ? `<div class="mia-more">${b.h}</div>` : ""}${b.p || ""}${proof(b)}${asks(b, k === n - 1 && sc.ask ? sc.ask : [])}`;
      beatEl.classList.remove("in"); void beatEl.offsetWidth; beatEl.classList.add("in");
      nav.hidden = n < 2;
      nav.querySelector(".prev").disabled = k === 0;
      nav.querySelector(".next").hidden = k === n - 1;
      nav.querySelector(".dots").innerHTML = sc.beats.map((_, j) => `<i${j === k ? ' class="on"' : ""}></i>`).join("");
      nav.querySelector(".dots").setAttribute("aria-label", `Gedanke ${k + 1} von ${n}`);
      scroll.scrollTop = 0;
      init(beatEl);
      fit();
      if (b.m) opt.mood(b.m);
      if (b.onShow) b.onShow(beatEl);
      if (!speak) return;
      const cur = sc;
      opt.speak(`${text}${b.more ? ` ${opt.words(b.more)}` : ""}`, b.m, () => {
        if (cur !== sc || i !== k) return;
        const line = beatEl.querySelector(".mia-line"); if (line) line.classList.remove("is-live");
        if (k < n - 1) { if (voice && auto && !b.hold) timer = setTimeout(() => window.DTD.shared.quiet(() => { if (cur === sc && i === k && auto) show(k + 1); }), 650); }
        else opt.end();
      });
    }
    // Wort für Wort: gesprochene Wörter dunkel, das aktuelle mit Goldlinie
    function word(j) {
      const line = beatEl.querySelector(".mia-line.is-live");
      if (!line) return;
      const old = line.querySelector(".now"); if (old) old.classList.remove("now");
      const L = line.children;
      for (let k = 0; k <= j && k < L.length; k++) L[k].classList.add("said");
      if (L[j]) L[j].classList.add("now");
    }
    function play(scene2) { sc = { ...scene2, beats: scene2.beats.filter(Boolean) }; auto = true; if (!sc.beats.length) return; show(0, scene2.quiet !== true); }
    function append(b) { if (!sc) return play({ beats: [b] }); sc.beats.splice(i + 1, 0, b); auto = true; show(i + 1); }
    const step = d => { if (!sc) return false; const k = i + d; if (k < 0 || k >= sc.beats.length) return false; opt.hush(); show(k); return true; };
    // Stimme ausgefallen: Text ganz zeigen, nicht von selbst weiterblättern
    function mute() { auto = false; clearTimeout(timer); const l = beatEl.querySelector(".mia-line"); if (l) l.classList.remove("is-live"); }
    // Warten auf die KI: Punkte statt Text
    function wait(text) {
      clearTimeout(timer); sc = null; nav.hidden = true;
      beatEl.innerHTML = `<p class="mia-wait"><span class="dotty" aria-hidden="true"><i></i><i></i><i></i></span> <span class="t">${esc(text)}</span></p>`;
      fit();
    }
    function waitText(text) { const t = beatEl.querySelector(".mia-wait .t"); if (t) t.textContent = text; }
    function hint(text, extra = "") { beatEl.insertAdjacentHTML("beforeend", `<p class="mia-hint">${esc(text)}${extra}</p>`); fit(); }

    box.addEventListener("click", e => {
      const b = e.target.closest(".mia-nav button");
      if (b) { step(b.classList.contains("prev") ? -1 : 1); return; }
      if (e.target.closest(".mia-line") && !String(window.getSelection && getSelection()).length) step(1);
    });
    // Berührt man Regler, Beleg oder Diagramm, bleibt der Gedanke stehen
    for (const ev of ["pointerdown", "keydown", "focusin"]) box.addEventListener(ev, e => { if (e.target.closest(".mp, .mia-ev, .mia-more, select, input")) { auto = false; clearTimeout(timer); } });
    return { play, append, say, word, mute, wait, waitText, hint, fit, paintSky, next: () => step(1), prev: () => step(-1), hold: () => { auto = false; clearTimeout(timer); }, stop: () => clearTimeout(timer), index: () => i, scene: () => sc, reduced };
  }

  // Regler und Knöpfe der Bausteine – auch im Verlauf
  function wire(root, on) {
    root.addEventListener("input", e => { const mp = e.target.closest("[data-mp]"); if (mp) update(mp); else if (e.target.type === "range") fill(e.target); });
    root.addEventListener("change", e => { const mp = e.target.closest('[data-mp="limit"]'); if (mp && e.target.type === "range" && window.DTD.budget) on.limit(mp.dataset.c, Number(e.target.value)); });
    root.addEventListener("click", e => {
      const s = e.target.closest("[data-seg] button"), mp = s && s.closest('[data-mp="risk"]');
      if (mp) {
        for (const b of s.parentElement.children) b.setAttribute("aria-pressed", String(b === s));
        window.DTD.plan.setCfg({ [s.parentElement.dataset.seg]: Number(s.dataset.v) });
        update(mp);
        return;
      }
      const a = e.target.closest("[data-q][data-a]");
      if (a && !a.disabled) {
        const Q = W().QUIZ[Number(a.dataset.q)], k = Number(a.dataset.a);
        for (const b of a.parentElement.children) { b.disabled = true; if (Number(b.dataset.a) === Q.r) b.classList.add("right"); else if (b === a) b.classList.add("wrong"); }
        on.quiz(Number(a.dataset.q), k === Q.r);
      }
    });
  }
  const MARKUP = `<div class="mia-scene" data-tod="day" data-weather="yellow">${SKY}<button type="button" class="mia-portrait" data-mia="portrait" aria-label="Mia – antippen, um das Vorlesen anzuhalten"></button></div>
    <div class="mia-box"><div class="mia-plate"><b class="mia-name"></b><span class="mia-status"></span></div><div class="mia-box-s"><div class="mia-box-i"><p class="mia-you" hidden></p><div class="mia-beat" aria-live="polite"></div></div></div>
      <div class="mia-nav" hidden><button type="button" class="prev" aria-label="Zurück"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><span class="dots" role="img"></span><button type="button" class="next">Weiter <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div></div>`;
  window.DTD.miaStage = { MARKUP, WEATHER, TOD, props, create, wire, init, beatHtml, proof, askBtn };
})();

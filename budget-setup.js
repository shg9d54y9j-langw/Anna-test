// ---------- Haushaltsbuch: Monat planen in drei Schritten ----------
// 1. Was kommt herein (Gehalt und Tag), 2. was fix abgeht (Übliches antippen, Betrag dazu), 3. wie viel für den Alltag bleiben soll (Limits
// mit Summe und Rest). Gespeichert wird erst am Schluss; bis dahin lässt sich alles ändern oder abbrechen. Vorschläge kommen aus den eigenen
// Vormonaten, ohne sie aus Faustregeln vom Einkommen. Rechnen und Speichern: budget.js.
(() => {
  const B = window.DTD.budget, UI = { step: 0 };
  const eur = v => `${v < 0 ? "−" : ""}${fmt(Math.abs(v), 0)}\u00a0€`, num = s => { const a = B.amounts(`${String(s || "").trim()} €`)[0]; return a ? a.v : 0; }, show = v => (v ? fmt(v, v % 1 ? 2 : 0) : "");
  // Übliche Fixkosten zum Antippen: [Name, Kategorie, Tag]
  const USUAL = [["Miete", "wohnen", 1], ["Strom und Gas", "wohnen", 5], ["Internet", "wohnen", 5], ["Handy", "abo", 10], ["Versicherung", "health", 1], ["Öffi-Ticket", "mobil", 1], ["Auto", "mobil", 5], ["Streaming", "abo", 10], ["Fitness", "fun", 1], ["Sparplan", "save", 2], ["Kredit", "wohnen", 5]];
  const days = d => Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${i + 1 === d ? " selected" : ""}>am ${i + 1}.</option>`).join("");

  // Vorbelegen: was schon eingetragen ist, sonst was aus den Buchungen zu erkennen ist
  function begin() {
    const F = B.fixed(), pay = F.filter(f => f.t === "in" && f.every === 1).sort((a, b) => b.a - a.a)[0] || null, R = B.findRecurring(), rin = R.filter(r => r.t === "in" && r.every === 1).sort((a, b) => b.a - a.a)[0] || null;
    Object.assign(UI, { step: 0, pay: pay ? { id: pay.id, a: pay.a, day: pay.day, n: pay.n } : rin ? { key: rin.key, a: rin.a, day: rin.day, n: rin.n } : { a: 0, day: 1, n: "Gehalt" }, more: F.filter(f => f.t === "in" && f !== pay), have: F.filter(f => f.t === "out"),
      add: R.filter(r => r.t === "out" && !USUAL.some(u => u[0] === r.n)).slice(0, 6).map(r => ({ key: r.key, n: r.n, c: r.c, a: r.a, day: r.day, every: r.every })), lim: null, mine: {} });
  }
  const income = () => UI.pay.a + UI.more.reduce((a, f) => a + f.monthly, 0);
  const fixOf = c => UI.have.filter(f => f.c === c).reduce((a, f) => a + f.monthly, 0) + UI.add.filter(f => f.c === c).reduce((a, f) => a + f.a / (f.every || 1), 0);
  const fixSum = () => UI.have.reduce((a, f) => a + f.monthly, 0) + UI.add.reduce((a, f) => a + f.a / (f.every || 1), 0);
  // Alltag: alle Kategorien außer Wohnen und Sparen; das Limit umfasst die Fixkosten darin
  const DAILY = () => Object.keys(B.CATS).filter(c => c !== "wohnen" && c !== "save");
  function suggest() {
    const an = B.analyze(), L = B.limits(), r10 = v => Math.ceil(v / 10) * 10;
    UI.lim = {}; UI.why = {}; UI.home = (an.cats.find(k => k.id === "wohnen") || {}).avg || 0;   // Wohnen ohne Fixkosten: wie in den Vormonaten
    for (const c of DAILY()) {
      if (c in UI.mine) { UI.lim[c] = UI.mine[c]; UI.why[c] = "selbst eingestellt"; continue; }   // bleibt, auch wer noch einmal zurückblättert
      const f = fixOf(c), x = an.cats.find(k => k.id === c), s = x && x.avg > 0 ? B.suggestLimit(c, an) : null, ref = an.prevN ? 0 : B.CATS[c].ref;   // mit Vormonaten zählen die eigenen Zahlen, sonst die Faustregel
      UI.lim[c] = L[c] || (s ? Math.max(s.v, r10(f)) : ref && income() ? r10(Math.max(income() * ref / 100, f)) : r10(f));
      UI.why[c] = [L[c] ? "Ihr Limit bisher" : s ? s.why.replace("wie im Schnitt der Vormonate", "wie zuletzt") : ref && income() ? `Faustregel ${ref} %` : f ? "" : "zuletzt nichts", f ? `${eur(f)} fix` : ""].filter(Boolean).join(", ");
    }
  }
  // Wohin das Einkommen im Plan geht: Wohnen und andere Fixkosten ohne Limit, Alltag, Sparen, Rest
  function plan() {
    const goals = B.goals().filter(g => !g.done && g.need && !UI.have.some(f => f.g === g.id)).reduce((a, g) => a + g.need, 0);
    const home = Math.max(fixOf("wohnen"), UI.home || 0), save = fixOf("save") + goals, life = DAILY().reduce((a, c) => a + Math.max(UI.lim ? UI.lim[c] : 0, fixOf(c)), 0);
    return { inc: income(), home, save, life, left: income() - home - save - life };
  }

  // ---------- Die drei Schritte ----------
  const head = (t, p) => `<p class="bs-n">Schritt ${UI.step + 1} von 3<i aria-hidden="true">${[0, 1, 2].map(i => `<b${i <= UI.step ? ' class="on"' : ""}></b>`).join("")}</i></p><h3 class="bs-t" tabindex="-1">${t}</h3><p class="muted">${p}</p>`;
  const foot = (next, dis = false) => `<div class="btn-row bs-foot">${UI.step ? '<button type="button" class="btn ghost" data-bs="back">Zurück</button>' : ""}<button type="submit" class="btn"${dis ? " disabled" : ""}>${next}</button></div>`;
  const STEP = [
    () => `${head("Was kommt im Monat herein?", "Netto, also was am Konto ankommt.")}
      <div class="bs-pay"><label>Gehalt (€)<input type="text" inputmode="decimal" data-bs-pay="a" value="${show(UI.pay.a)}" placeholder="2.100" required></label><label>Kommt<select data-bs-pay="day">${days(UI.pay.day)}</select></label></div>
      ${UI.more.length ? `<p class="small muted">Dazu ${esc(UI.more.map(f => `${f.n || B.label(f.t, f.c)} ${eur(f.monthly)}`).join(", "))}.</p>` : ""}
      <p class="hint">Bei schwankendem Einkommen lieber einen schwachen Monat nehmen. Kommt mehr, bleibt mehr übrig.</p>${foot("Weiter")}`,
    () => {
      const on = new Set([...UI.have.map(f => B.fold(f.n)), ...UI.add.map(f => B.fold(f.n))]), rest = USUAL.filter(u => !on.has(B.fold(u[0])));
      return `${head("Was geht jeden Monat fix ab?", "Antippen und Betrag eintragen. Was Sie weglassen, können Sie später nachtragen.")}
        ${UI.have.length ? `<ul class="bs-have">${UI.have.map(f => `<li>${B.icon(f.c)}<span>${esc(f.n || B.label("out", f.c))}</span><b class="num">${eur(f.monthly)}</b></li>`).join("")}</ul>` : ""}
        ${UI.add.map((f, i) => `<div class="bs-row${f.own ? " own" : ""}" data-bs-i="${i}">${B.icon(f.c)}${f.own ? `<input type="text" maxlength="40" data-bs-f="n" value="${esc(f.n)}" placeholder="Wofür" aria-label="Wofür">` : `<span>${esc(f.n)}</span>`}<input type="text" inputmode="decimal" data-bs-f="a" value="${show(f.a)}" placeholder="€" aria-label="${esc(f.n || "Neue Zahlung")}: Betrag in Euro"><select data-bs-f="day" aria-label="${esc(f.n || "Neue Zahlung")}: Tag im Monat">${days(f.day)}</select><button type="button" class="mia-ico" data-bs="del:${i}" aria-label="${esc(f.n || "Zeile")} entfernen">×</button></div>`).join("")}
        <div class="wrap-seg bs-chips" role="group" aria-label="Übliche Fixkosten">${rest.map(u => `<button type="button" class="chip-btn" data-bs="add:${esc(u[0])}">+ ${esc(u[0])}</button>`).join("")}<button type="button" class="chip-btn" data-bs="own">+ Andere</button></div>
        <p class="bs-sum" id="bsSum"></p>${foot("Weiter")}`;
    },
    () => `${head("Wie viel soll im Alltag drin sein?", "Vorschläge zum Anpassen. 0 heißt: kein Limit.")}
      <div class="bs-plan" id="bsPlan"></div><div id="bsKeys"></div>
      ${DAILY().map(c => `<div class="bs-lim">${B.icon(c)}<span><b>${esc(B.CATS[c].n)}</b><small class="muted">${esc(UI.why[c] || "")}</small></span><span class="bs-step"><button type="button" data-bs="dec:${c}" aria-label="${esc(B.CATS[c].n)}: 10 € weniger">−</button><input type="text" inputmode="numeric" data-bs-l="${c}" value="${UI.lim[c]}" aria-label="${esc(B.CATS[c].n)}: Limit in Euro"><button type="button" data-bs="inc:${c}" aria-label="${esc(B.CATS[c].n)}: 10 € mehr">+</button></span></div>`).join("")}
      <p class="hint">Limits sind eine Orientierung, kein Verbot. Wird eines zu eng, lässt sich im laufenden Monat aus einer anderen Kategorie ausgleichen.</p>${foot("Fertig")}`,
  ];
  function sums() {
    const s = $("bsSum"), p = $("bsPlan");
    if (s) { const f = fixSum(), i = income(); s.innerHTML = tie(`Fix im Monat <b class="num">${eur(f)}</b>${i ? `, bleiben <b class="num${i - f < 0 ? " down" : ""}">${eur(i - f)}</b>` : ""}`); }
    if (p) {
      const P = plan(), low = P.left < 0;
      const bar = window.DTD.budgetBar([{ n: "Wohnen", v: P.home, k: "out" }, { n: "Alltag", v: P.life, k: "soon" }, { n: "Sparen", v: P.save, k: "save" }, { n: "Übrig", v: Math.max(0, P.left), k: "free" }], P.inc), cut = bar.indexOf("<ul");
      p.innerHTML = tie(`<p><span>${low ? "Mehr verplant als hereinkommt" : "Bleibt übrig"}</span><b class="num${low ? " down" : ""}">${eur(Math.abs(P.left))}</b></p>${bar.slice(0, cut)}`);   // läuft beim Blättern mit
      $("bsKeys").innerHTML = tie(`${bar.slice(cut)}<p class="small muted">${low ? "Bei einem Limit etwas weniger, dann geht es sich aus." : P.inc ? `Sparen und Rest zusammen ${fmt((P.save + P.left) / P.inc * 100, 0)} % vom Einkommen, als Faustregel gelten 20 %.` : ""}</p>`);
    }
  }
  function draw() {
    if (UI.step === 2 && !UI.lim) suggest();
    openDrawer("Monat planen", `<form class="bs" id="bsForm" autocomplete="off">${STEP[UI.step]()}</form>`, () => { const t = document.querySelector(".bs-t"); if (t) t.focus({ preventScroll: true }); $("drawerBody").scrollTop = 0; });
    sums();
  }
  function open() { begin(); draw(); }

  // Ab wann gebucht wird: gegen Monatsende erst ab dem nächsten, sonst stünde der alte Monat halb im Buch
  const startMonth = () => (+B.today().slice(8) > 20 ? B.shift(B.thisMonth(), 1) : B.thisMonth());
  function finish() {
    const from = startMonth(), P = UI.pay;
    if (P.id) B.updateFix(P.id, { a: P.a, day: P.day });
    else if (P.key && B.takeRecurring(P.key, true)) { const f = B.fixed().find(x => x.t === "in" && x.n === P.n); if (f) B.updateFix(f.id, { a: P.a, day: P.day }); }
    else if (P.a) B.addFix({ t: "in", a: P.a, c: "gehalt", n: P.n || "Gehalt", day: P.day, every: 1, from });
    for (const f of UI.add) {
      if (f.key && B.takeRecurring(f.key, true)) { const x = B.fixed().find(k => k.t === "out" && k.n === f.n); if (x) B.updateFix(x.id, { a: f.a, day: f.day }); } else if (f.a) B.addFix({ t: "out", a: f.a, c: f.c, n: f.n, day: f.day, every: 1, from });
    }
    B.setLimits(UI.lim);
    B.setOpt({ done: 1 });
    const left = plan().left;
    closeDrawer();
    toast("Monat geplant", `${left >= 0 ? `Bleibt voraussichtlich ${eur(left)} übrig.` : `Verplant ist um ${eur(-left)} mehr, als hereinkommt.`}${from === B.thisMonth() ? "" : ` Gebucht wird ab ${B.monthName(from).split(" ")[0]}.`}`, 5000);
  }

  // ---------- Bedienung ----------
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-bs]");
    if (!b) return;
    const i = b.dataset.bs.indexOf(":"), a = i < 0 ? b.dataset.bs : b.dataset.bs.slice(0, i), x = i < 0 ? "" : b.dataset.bs.slice(i + 1);
    if (a === "open") return open();
    if (a === "back") { UI.step--; return draw(); }
    if (a === "add" || a === "own") {
      const u = a === "own" ? ["", "other", 1] : USUAL.find(k => k[0] === x);
      UI.add.push({ n: u[0], c: u[1], day: u[2], a: 0, every: 1, own: a === "own" });
      draw();
      const r = document.querySelectorAll(".bs-row"), t = r[r.length - 1] && r[r.length - 1].querySelector("input");
      if (t) requestAnimationFrame(() => t.focus());
      return;
    }
    if (a === "del") { UI.add.splice(+x, 1); return draw(); }
    if (a === "dec" || a === "inc") { UI.lim[x] = UI.mine[x] = Math.max(0, Math.round((UI.lim[x] + (a === "inc" ? 10 : -10)) / 10) * 10); document.querySelector(`[data-bs-l="${x}"]`).value = UI.lim[x]; sums(); }
  });
  document.addEventListener("input", e => {
    const t = e.target, d = t.dataset || {}, r = t.closest && t.closest("[data-bs-i]");
    if (d.bsPay === "a") UI.pay.a = num(t.value);
    else if (d.bsF === "a" && r) { UI.add[r.dataset.bsI].a = num(t.value); sums(); }
    else if (d.bsF === "n" && r) UI.add[r.dataset.bsI].n = t.value.trim();
    else if (d.bsL) { UI.lim[d.bsL] = UI.mine[d.bsL] = Math.round(num(t.value)); sums(); }
  });
  document.addEventListener("change", e => {
    const t = e.target, d = t.dataset || {}, r = t.closest && t.closest("[data-bs-i]");
    if (d.bsPay === "day") UI.pay.day = +t.value;
    else if (d.bsF === "day" && r) UI.add[r.dataset.bsI].day = +t.value;
    else if (d.bsF === "n" && r) { const f = UI.add[r.dataset.bsI], c = B.catOf(f.n, "out", true); if (c && c !== f.c) { f.c = c; r.querySelector(".ci").outerHTML = B.icon(c); sums(); } }   // „Kirche“, „Hundesteuer“ …: Kategorie aus dem Namen
    else if (d.bsL && !t.value.trim()) t.value = 0;
  });
  document.addEventListener("submit", e => {
    if (e.target.id !== "bsForm") return;
    e.preventDefault();
    if (UI.step === 0 && !UI.pay.a) return toast("Betrag fehlt", "Bitte eintragen, was im Monat hereinkommt, z. B. 2.100.", 3000);
    if (UI.step === 1) { UI.add = UI.add.filter(f => f.a > 0 && f.n); UI.lim = null; }   // leere Zeilen fallen weg, Limits neu vorschlagen
    if (UI.step === 2) return finish();
    UI.step++; draw();
  });
  window.DTD.budgetSetup = { open, plan: () => (UI.lim ? plan() : null) };
})();

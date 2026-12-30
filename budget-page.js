// ---------- Haushaltsbuch: die Seite ----------
// Oben, was bis Monatsende noch frei ist, mit der Tempo-Linie; darunter eine Zeile zum Eintragen („45 Billa“ – Kategorie, Datum und
// Rhythmus erkennt die App und zeigt sie als Auswahl zum Ändern; kennt sie die Kategorie nicht, genügt ein Tipp auf ein Zeichen) mit
// „Einlesen“ für Kontoauszug und Mitteilungen (budget-import.js) und Trade Republic (budget-auto.js), alle Einträge als Liste oder
// Kalender (budget-list.js), Auffälliges mit Tipps, die Kategorien mit Limits, Fixkosten (budget-fix.js), Rückblick (budget-look.js) und
// Sparziele. Rechnen und Speichern: budget.js.
(() => {
  const B = window.DTD.budget;
  const UI = { month: B.thisMonth(), pick: {}, fresh: "" };
  const fin = Number.isFinite;
  const eur = (v, d = 0) => `${fmt(v, d)}\u00a0€`, eur2 = v => eur(v, 2);
  const pad = n => String(n).padStart(2, "0");
  const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const shortDay = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("de-AT", { day: "numeric", month: "short" }).replace(/\.$/, "");
  const dayName = iso => { const t = todayIso(), y = new Date(); y.setDate(y.getDate() - 1); return iso === t ? "Heute" : iso === `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}` ? "Gestern" : shortDay(iso); };
  const opts = (o, sel) => Object.entries(o).map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(sel) ? " selected" : ""}>${esc(typeof t === "string" ? t : t.n)}</option>`).join("");
  const catOpts = (t, sel) => opts(t === "in" ? B.INC : B.CATS, sel);
  const EVERY = { 0: "einmalig", ...B.EVERY };
  const MIC = () => (window.DTD.mia ? window.DTD.mia.mic : "");

  // ---------- Kopf: was noch frei ist ----------
  const freeFlow = f => flow([{ n: "Ausgegeben", v: f.out, k: "out" }, { n: "Kommt noch", v: f.soon, k: "soon" }, { n: f.goals ? "Sparen und Ziele" : "Gespart", v: f.saved + f.goals, k: "save" }, { n: "Puffer", v: f.buf, k: "buf" }, { n: "Frei", v: Math.max(0, f.v), k: "free" }], f.expect);
  const flow = (parts, all) => {
    const P = parts.filter(p => p.v > 0), sum = Math.max(all, P.reduce((a, p) => a + p.v, 0)) || 1;
    return `<div class="bd-flow" role="img" aria-label="${esc(P.map(p => `${p.n} ${eur(p.v)}`).join(", "))}">${P.map(p => `<span class="bf-${p.k}" style="width:${(p.v / sum * 100).toFixed(2)}%"></span>`).join("")}</div>
      <ul class="bd-keys">${P.map(p => `<li><i class="bf-${p.k}" aria-hidden="true"></i><span>${esc(p.n)}</span><b class="num">${eur(p.v)}</b></li>`).join("")}</ul>`;
  };
  // Die wichtigste Zahl des Monats mit einem Satz dazu – Kopf der Seite und Karte auf der Startseite
  function headline(an, more = "") {
    const f = an.free;
    let l, v, cls = "", p, bar = "", act = "";
    if (f) {
      l = f.v >= 0 ? "Noch frei bis Monatsende" : "Über den Einnahmen"; v = Math.abs(f.v); cls = f.v < 0 ? "down" : "";
      p = f.v < 0 ? "Bis Monatsende lieber nur noch das Nötigste." : `Das sind <b class="num">${eur(f.perDay)}</b> am Tag${f.days > 1 ? ` für ${f.days} Tage` : ""}.${more}${f.assumed ? ` Gerechnet mit dem Einkommen wie zuletzt (${eur(f.expect)}).` : ""}`;
      bar = freeFlow(f);
    } else if (!an.running && an.income) {
      l = an.left >= 0 ? "Übrig geblieben" : "Mehr ausgegeben als eingenommen"; v = Math.abs(an.left); cls = an.left < 0 ? "down" : "up";
      p = `Sparquote ${fmt(Math.max(0, an.rate || 0), 0)} % bei ${eur(an.income)} Einnahmen.`;
      bar = flow([{ n: "Ausgegeben", v: an.out, k: "out" }, { n: "Gespart", v: an.saved, k: "save" }, { n: "Übrig", v: Math.max(0, an.left), k: "free" }], an.income);
    } else {
      const soon = an.running ? B.fixed().find(x => x.t === "in" && x.from > an.month && !x.last) : null;   // geplant ab dem nächsten Monat
      l = an.running ? "Bisher ausgegeben" : "Ausgegeben"; v = an.out;
      p = soon ? `Ihr Plan beginnt im ${esc(B.monthName(soon.from).split(" ")[0])} mit ${eur(soon.a)} Einkommen. Dann steht hier, was noch frei ist.${more}` : an.n ? `Mit dem Einkommen dazu steht hier, was bis Monatsende noch frei ist.${more}` : "Noch keine Einträge in diesem Monat.";
      if (an.running && !soon) act = `<div class="btn-row"><button type="button" class="btn" data-bs="open">Monat planen</button><button type="button" class="btn ghost" data-bd-fill="Gehalt  jeden Monat">Nur Gehalt eintragen</button></div>`;
    }
    return { html: `<div class="pf-total"><span>${l}</span><b class="num ${cls}">${eur(v)}</b><p>${p}</p></div>`, bar, act };
  }
  // Puffer: ein Teil bleibt von vornherein unberührt. Wer eine genaue Restsumme vor sich hat, gibt eher alles aus (Pocheptsova Ghosh, Huang)
  function buffer(an) {
    const v = B.opt().buf || 0, top = Math.max(200, Math.ceil(Math.max((an.base || 0) * .15, v * 1.5) / 50) * 50);
    return `<div class="rng bd-buf"><label>Puffer, der unberührt bleibt <b class="num" data-bd-bo>${v ? eur(v) : "keiner"}</b><input type="range" data-bd-buf min="0" max="${top}" step="10" value="${v}" aria-label="Puffer, der unberührt bleibt" aria-valuetext="${v ? eur(v) : "kein Puffer"}"></label></div>
      <p class="hint">Wer eine genaue Restsumme sieht, lässt leicht den Sicherheitsabstand weg und gibt am Ende mehr aus (<a href="https://www.behavioraleconomics.com/the-budgeting-app-trap-when-spending-information-backfires" target="_blank" rel="noopener noreferrer">Untersuchung</a>). Ein Puffer hält ihn frei.</p>`;
  }
  function top(an) {
    const L = window.DTD.budgetLook, t = B.tempo(an), H = headline(an, L.pace(t, an));
    const next = B.shift(UI.month, 1) <= B.thisMonth();
    return `<article class="card bd-top"><div class="bd-month"><button type="button" class="mia-ico" data-bd-month="-1" aria-label="Vormonat">‹</button><b>${esc(B.monthName(UI.month))}</b><button type="button" class="mia-ico" data-bd-month="1" aria-label="Nächster Monat"${next ? "" : " disabled"}>›</button></div>
      ${H.html}${an.n ? L.curve(t, an.month) : ""}${H.act}${H.bar ? `<details class="scr-more" data-keep="bdHow"><summary>So gerechnet</summary>${H.bar}${an.running ? buffer(an) : ""}</details>` : ""}</article>`;
  }
  // Startseite: noch frei und dieselbe Zeile zum Eintragen (nur, wer das Haushaltsbuch benutzt)
  const PLUS = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;
  function homeCard() {
    if (!B.list().length && !B.fixed().length && !window.DTD.budgetAuto.due()) return "";
    const look = window.DTD.budgetLook.teaser();
    return `<article class="card" id="homeGeld"><div class="card-head"><h2 class="card-title">Haushalt</h2><a class="small" href="#budget">Öffnen →</a></div>
      ${look ? `<button type="button" class="bk-tease" data-bk="${look.go}">${B.icon("kapital", "in")}<span>${esc(look.t)}</span><span aria-hidden="true">→</span></button>` : ""}
      <div class="hg">${headline(B.analyze()).html}${window.DTD.budgetAuto.due() ? window.DTD.budgetAuto.line() : ""}
      <form id="hgForm" autocomplete="off"><label class="small muted" for="hgLine">Ausgabe eintragen</label><span class="bd-field"><input id="hgLine" type="text" maxlength="300" enterkeyhint="done" placeholder="45 Billa"><button type="submit" class="mia-send" aria-label="Eintragen">${PLUS}</button></span></form></div></article>`;
  }
  // Erkennt die App Betrag und Kategorie, ist es gebucht; sonst geht es zum Auswählen auf die Seite „Haushalt“
  document.addEventListener("submit", e => {
    if (e.target.id !== "hgForm") return;
    e.preventDefault();
    const i = $("hgLine"), t = i.value.trim(), l = readLine(t);
    if (!t) return i.focus();
    i.value = ""; i.blur();
    if (!l.length || l.some(x => !x.sure)) { UI.want = t; location.hash = "budget"; return; }
    let done = null;
    for (const x of l) done = B.add(x) || done;
    if (!done) return toast("Nicht gespeichert", "Diese Angabe passt nicht.", 3000);
    UI.month = B.thisMonth(); UI.fresh = done.id;
    const f = B.analyze().free;
    toast(done.planned ? "Vorgemerkt" : done.r ? "Erstattung eingetragen" : "Eingetragen", `${B.plus(done) ? "+" : "−"}${eur2(done.a)} · ${B.label(done.t, done.c)}${f && f.v >= 0 ? `, noch ${eur(f.v)} frei` : ""}`, 3200);
  });

  // ---------- Eintragen: eine Zeile ----------
  const readLine = t => (window.DTD.budgetImport && window.DTD.budgetImport.single(t)) || B.parse(t);   // auch eine hineinkopierte Mitteilung der Bank
  const lineEntries = () => {
    const t = ($("bdLine") || {}).value || "", l = readLine(t);
    if (l.length || !/\d/.test(t)) return l;
    const a = B.amounts(`${t} €`)[0];   // nur eine Zahl: Kategorie wählt der Nutzer
    return a ? [{ t: "out", a: a.v, c: B.catOf(t) || "other", d: todayIso(), n: t.replace(/[\d.,€]+/g, " ").trim().slice(0, 40), sure: false }] : [];
  };
  function quick() {
    return `<article class="card bd-quick" id="bdQuick"><div class="card-head"><h2 class="card-title">Eintragen</h2><button type="button" class="link-btn small" id="bdImport" data-bi="open">Einlesen</button></div>
      <form id="bdForm" autocomplete="off"><div class="bd-line"><button type="button" class="btn bd-say" data-bd-say aria-label="Mia sagen">${MIC()}</button>
        <span class="bd-field"><input id="bdLine" type="text" maxlength="300" enterkeyhint="done" placeholder="45 Billa" aria-label="Betrag und wofür, zum Beispiel 45 Billa"><button type="submit" class="mia-send" aria-label="Eintragen">${PLUS}</button></span></div>
        <div class="bd-picks" id="bdPicks" aria-live="polite"></div></form>
      <div id="bdOften"></div><div id="bdLast"></div><div id="bdAuto"></div></article>`;
  }
  // Erkanntes und selbst Gewähltes zusammen; „Geld zurück“ ist eine Erstattung und mindert die Kategorie
  const wayOf = e => (e.r ? "back" : e.t);
  function chosen(x, P) {
    const { t, ...o } = P, e = { ...x, ...o };
    if (t && t !== wayOf(x)) { const was = e.t; delete e.r; e.t = t === "in" ? "in" : "out"; if (t === "back") e.r = 1; if (!P.c && was !== e.t) e.c = t === "in" ? "gehalt" : "other"; }
    if (e.r || !e.every) { delete e.every; delete e.day; }
    return e;
  }
  // Kategorie unbekannt: ein Tipp auf das Zeichen wählt sie und trägt gleich ein; beim nächsten Mal weiß die App es
  const icons = t => `<div class="bd-ics" role="group" aria-label="Wofür? Ein Tipp trägt ein">${Object.entries(t === "in" ? B.INC : B.CATS).map(([c, x]) => { const n = typeof x === "string" ? x : x.n; return `<button type="button" data-bd-pick="${esc(c)}" aria-label="${esc(n)}">${B.icon(c, t)}<span>${esc(B.short(c, t))}</span></button>`; }).join("")}</div>`;
  // Was erkannt wurde – jedes Stück lässt sich antippen und ändern
  function picks() {
    const host = $("bdPicks");
    if (!host) return;
    const l = lineEntries(), P = UI.pick;
    if (!l.length) { host.innerHTML = $("bdLine").value.trim() ? '<p class="hint">Noch ein Betrag, z. B. „45 Billa“.</p>' : ""; return; }
    if (l.length > 1) { host.innerHTML = `<p class="hint">${l.length} Einträge: ${l.map(e => `${eur2(e.a)} ${esc(B.label(e.t, e.c))}`).join(", ")}</p>`; return; }
    const e = chosen(l[0], P), way = wayOf(e), every = e.every || 0, ask = !l[0].sure && !P.c;
    if (host.contains(document.activeElement)) { host.querySelector(".bd-pick-a").textContent = eur2(e.a); return; }
    host.innerHTML = `<b class="num bd-pick-a">${eur2(e.a)}</b>
      <select data-pick="t" aria-label="Art">${opts({ out: "Ausgabe", in: "Einnahme", back: "Geld zurück" }, way)}</select>
      ${ask ? "" : `<select data-pick="c" aria-label="Kategorie">${catOpts(e.t, e.c)}</select>`}
      ${way === "back" ? "" : `<select data-pick="every" aria-label="Wie oft">${opts(EVERY, every)}</select>`}
      ${every ? `<label>am <select data-pick="day" aria-label="Tag im Monat">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${i + 1 === (P.day || e.day || +e.d.slice(8, 10)) ? " selected" : ""}>${i + 1}.</option>`).join("")}</select></label>` : `<input type="date" data-pick="d" value="${e.d}" max="${todayIso()}" aria-label="Datum">`}${ask ? icons(e.t) : ""}`;
  }
  // Häufiges zum Antippen: Name und letzter Betrag
  function often() {
    const G = new Map();
    for (const e of B.list().slice(0, 300)) { if (!e.n || e.f || e.s || B.plus(e) || e.c === "save" || e.c === "abo") continue; const k = B.fold(e.n), g = G.get(k); if (g) g.k++; else G.set(k, { n: e.n, a: e.a, k: 1 }); }
    return [...G.values()].filter(g => g.k >= 2).sort((a, b) => b.k - a.k).slice(0, 4);
  }
  function updateQuick() {
    const o = often();
    if ($("bdOften")) $("bdOften").innerHTML = o.length ? `<div class="wrap-seg bd-often" role="group" aria-label="Häufig">${o.map(g => `<button type="button" class="chip-btn" data-bd-fill="${esc(`${fmt(g.a, g.a % 1 ? 2 : 0)} ${g.n}`)}"><span class="c-n">${esc(g.n)}</span> ${eur(g.a, g.a % 1 ? 2 : 0)}</button>`).join("")}</div>` : B.list().length ? "" : '<p class="hint">Zum Beispiel „45 Billa“, „gestern 60 getankt“ oder „Miete 750 jeden Monat am 1.“ – oder auf das Mikrofon tippen und es Mia sagen.</p>';
    $("bdLast").innerHTML = window.DTD.budgetImport.lastLine();
    $("bdAuto").innerHTML = window.DTD.budgetAuto.line();
  }

  // ---------- Auffälliges und Kategorien ----------
  function flagsCard(an) {
    if (!an.n) return "";
    const F = an.flags.slice(0, 4), C = window.DTD.budgetList.checks(an.month), n = F.length + C.length, t = an.tips.find(x => !F.some(f => f.tip === x));
    const top = B.checks(an.month).filter(c => c.kind === "ended").length;   // trotz Kündigung abgebucht: ganz oben
    const rows = C.slice(0, top).join("") + F.map(f => `<details class="w-ev acc" data-keep="fl-${esc(f.id)}"><summary><span class="w-ev-title">${esc(f.n)}<small class="${f.rank >= 3 ? "down" : "warn-t"}">${esc(f.text)}</small></span></summary><p>${esc(f.tip)}</p>${B.CATS[f.id] && (!f.limit || (f.rank === 4 && B.spare(an).length)) ? `<div class="btn-row"><button type="button" class="btn ghost" data-bd-cat="${esc(f.id)}">${f.limit ? "Ausgleichen" : "Limit setzen"}</button></div>` : ""}</details>`).join("") + C.slice(top).join("");
    return `<article class="card" id="bdFlags"><div class="card-head"><h2 class="card-title">Das fällt auf</h2><span class="muted small">${n ? (n === 1 ? "ein Punkt" : `${n} Punkte`) : "alles im Rahmen"}</span></div>
      ${rows ? `<div class="w-evs">${rows}</div>` : `<p>Keine Kategorie liegt über einem Limit oder deutlich über den Faustregeln${an.prevN ? " und dem eigenen Schnitt" : ""}.</p>`}
      ${t ? `<p class="bd-tip"><b>Tipp:</b> ${esc(t)}</p>` : ""}</article>`;
  }
  function stateOf(c, an) {
    if (c.limit && c.over) return [`${eur(c.sum - c.limit)} über dem Limit`, "down"];
    const left = Math.max(0, c.limit - c.sum);
    if (c.limit) return [c.soon > left + .5 ? `mit Fixkosten ${eur(c.soon - left)} über dem Limit` : c.soon ? `noch ${eur(left)}, davon ${eur(c.soon)} fix` : `noch ${eur(left)} bis zum Limit`, c.tight ? "warn-t" : "muted"];
    if (!c.sum && c.soon) return [`${eur(c.soon)} kommen noch`, "muted"];
    if (c.id === "save") return [`${fmt(c.share, 0)} % ${an.base ? "vom Einkommen" : "aller Beträge"}`, "muted"];
    if (c.over) return ["über dem Richtwert", "down"];
    if (c.more) return ["mehr als sonst", "warn-t"];
    return [`${fmt(c.share, 0)} % ${an.base ? "vom Einkommen" : "der Ausgaben"}`, "muted"];
  }
  // Limit überschritten: aus einer Kategorie ausgleichen, in der noch etwas übrig ist – nur für diesen Monat (wie Umschläge umfüllen)
  function shiftRow(c, an) {
    if (!an.running) return "";
    const need = Math.ceil(c.sum - (c.limit || 0)), S = c.limit && c.over ? B.spare(an).slice(0, 3) : [], M = c.moved ? B.movesOf(c.id) : [], from = [...new Set(M.map(m => (m.to === c.id ? m.from : m.to)))].map(id => B.label("out", id)).join(", ");
    return `${M.length ? `<p class="bx-bal"><span>Für ${esc(B.monthName(an.month).split(" ")[0])} ${c.moved > 0 ? "+" : "−"}${eur(Math.abs(c.moved))} ${c.moved > 0 ? "von" : "an"} ${esc(from)}</span><button type="button" class="link-btn" data-bd-unmove="${c.id}">Zurücknehmen</button></p>` : ""}
      ${S.length ? `<div class="bx-move"><p>${eur(need)} ausgleichen, nur für diesen Monat, aus:</p><div class="btn-row">${S.map(s => `<button type="button" class="btn ghost" data-bd-move="${s.id}:${c.id}:${Math.min(need, s.v)}">${B.icon(s.id)}${esc(s.n)}${s.v < need ? ` ${eur(s.v)}` : ""}<small>noch ${eur(s.v)}</small></button>`).join("")}</div></div>` : ""}`;
  }
  function catRow(c, an, max) {
    const [txt, cls] = stateOf(c, an), w = v => `${Math.min(100, Math.max(0, v / max * 100)).toFixed(1)}%`, red = c.over && c.mark && c.sum > c.mark;
    const line = (l, v) => `<div><span>${l}</span><b class="num">${v}</b></div>`, s = c.id === "save" ? null : B.suggestLimit(c.id, an), lim = c.set || 0;
    const top = Math.max(100, Math.ceil(Math.max(lim * 2, c.sum * 1.6, s ? s.v * 2 : 0) / 50) * 50), rec = B.list().filter(e => e.t === "out" && e.c === c.id && e.d.slice(0, 7) === an.month).slice(0, 4);
    return `<details class="bd-cat" data-keep="c-${c.id}" id="bdc-${c.id}"><summary>${B.icon(c.id)}<span class="bd-cat-n"><b>${esc(c.n)}</b><small class="${cls}">${txt}</small></span><b class="num">${eur(c.sum)}</b>
        <span class="bd-track"><i class="bd-fill${c.id === "save" ? " save" : ""}" style="width:${w(red ? c.mark : c.sum)}"></i>${red ? `<i class="bd-fill over" style="left:${w(c.mark)};width:${w(c.sum - c.mark)}"></i>` : ""}${c.mark ? `<i class="bd-ref" style="left:${w(c.mark)}"></i>` : ""}</span></summary>
      <div class="bd-cat-b">${shiftRow(c, an)}<div class="pf-nums">${line(an.base ? "Anteil am Einkommen" : "Anteil an den Ausgaben", `${fmt(Math.max(0, c.share), 0)} %`)}${c.ref ? line(an.base ? "Richtwert (Faustregel)" : "Schnitt in Österreich", `${an.base && c.id === "save" ? "ab " : "etwa "}${c.ref} %`) : ""}${c.avg ? line("Schnitt der Vormonate", eur(c.avg)) : ""}${c.soon ? line("Kommt noch (Fixkosten)", eur(c.soon)) : ""}${an.running && c.fore > c.sum * 1.05 ? line("Voraussichtlich bis Monatsende", eur(c.fore)) : ""}${c.rare ? line("davon Jahres- oder Quartalszahlung", eur(c.rare)) : ""}</div>
        ${c.id === "save" ? "" : `<div class="rng bd-limit"><label>Limit im Monat <b class="num" data-bd-lo="${c.id}">${lim ? eur(lim) : "keines"}</b><input type="range" data-bd-lim="${c.id}" min="0" max="${top}" step="10" value="${lim}" aria-label="Limit im Monat für ${esc(c.n)}" aria-valuetext="${lim ? eur(lim) : "kein Limit"}"></label></div>
        ${s && !lim ? `<p class="small muted">Vorschlag: ${eur(s.v)}, ${esc(s.why)}. <button type="button" class="link-btn" data-bd-take="${c.id}:${s.v}">Übernehmen</button></p>` : ""}`}
        <p class="bd-tip"><b>Tipp:</b> ${esc(B.CATS[c.id].tip)}</p>
        ${rec.length ? `<ul class="bd-rec">${rec.map(e => `<li><span>${esc(dayName(e.d))}</span><span>${esc(e.n || B.label(e.t, e.c))}</span><b class="num${e.r ? " up" : ""}">${e.r ? "+" : ""}${eur2(e.a)}</b></li>`).join("")}</ul>` : ""}</div></details>`;
  }
  function catsCard(an) {
    const rows = an.cats.filter(c => c.sum || c.limit || c.soon).sort((a, b) => (a.id === "save") - (b.id === "save") || b.sum - a.sum);
    if (!rows.length) return "";
    // Noch ohne Ausgabe und ohne Limit: Da kommen nur Fixkosten – zusammengefasst in einer Zeile
    const wait = rows.filter(c => !c.sum && !c.limit), late = wait.length > 1 ? wait : [], main = rows.filter(c => !late.includes(c));
    const max = Math.max(...rows.map(c => Math.max(c.sum, c.mark || 0)), 1), g = an.groups;
    const rule = g ? [["Grundbedarf", g.need, 50, "höchstens"], ["Wünsche", g.want, 30, "höchstens"], ["Sparen und übrig", Math.max(0, g.save || 0), 20, "mindestens"]] : null;
    return `<article class="card" id="bdAnalysis"><div class="card-head"><h2 class="card-title">Wo geht das Geld hin?</h2><span class="muted small">${eur(an.out)}${an.running ? " bisher" : ""}</span></div>
      ${main.length ? `<div class="bd-cats">${main.map(c => catRow(c, an, max)).join("")}</div>` : ""}
      ${late.length ? `<details class="scr-more" data-keep="bdLate"><summary>Kommt noch in ${late.length} Kategorien: ${eur(late.reduce((a, c) => a + c.soon, 0))}</summary><div class="bd-cats">${late.map(c => catRow(c, an, max)).join("")}</div></details>` : ""}
      <p class="hint">Strich: das eigene Limit${rows.some(c => c.mark && !c.limit) ? `, sonst ${an.base ? "die Faustregel" : "der Schnitt der Haushalte in Österreich"}` : ""}.</p>
      ${rule ? `<details class="scr-more" data-keep="bdRule"><summary>Vergleich mit 50/30/20</summary><div class="bd-rule">${rule.map(([n, v, r, w]) => { const bad = w === "höchstens" ? v > r * 1.1 : v < r * .5; return `<div><span>${n}</span><b class="num ${bad ? "down" : ""}">${fmt(v, 0)} %</b><span class="bd-track"><i class="bd-fill" style="width:${Math.min(100, v).toFixed(1)}%"></i><i class="bd-ref" style="left:${r}%"></i></span><small class="muted">${w} ${r} %</small></div>`; }).join("")}</div><p class="hint">Faustregel, kein Gesetz: höchstens die Hälfte des Einkommens für das Nötige, 30 % für Wünsche, mindestens 20 % sparen.</p></details>` : ""}${ownCats()}<div class="btn-row bd-plan"><button type="button" class="btn ghost" data-bs="open">Monat planen</button></div></article>`;
  }
  // Eigene Kategorien: anlegen, umbenennen, löschen
  function ownCats() {
    const O = B.own();
    return `<details class="scr-more" data-keep="bdOwn"><summary>Eigene Kategorien${O.length ? ` (${O.length})` : ""}</summary>
      ${O.map(o => `<div class="bd-ownr" data-bd-own="${esc(o.id)}">${B.icon(o.id)}<input type="text" maxlength="28" value="${esc(o.n)}" data-own="n" aria-label="Name der Kategorie"><button type="button" class="btn ghost bd-x" data-bd-owndel="${esc(o.id)}" aria-label="${esc(o.n)} löschen">Löschen</button></div>`).join("")}
      ${O.length < 12 ? `<form class="bd-pay" id="bdOwnForm" autocomplete="off"><label>Neue Kategorie<input type="text" id="bdOwnN" maxlength="28" placeholder="Haustier" required></label><button type="submit" class="btn">Anlegen</button></form>` : ""}
      <p class="hint">Der Name gilt auch als Stichwort: „Haustier 30“ landet gleich richtig.</p></details>`;
  }

  // ---------- Sparziele ----------
  function goalsCard() {
    const G = B.goals(), open = G.filter(g => !g.done);
    const row = g => `<details class="bd-goal" data-keep="g-${esc(g.id)}"><summary><span class="bd-cat-n"><b>${esc(g.n)}</b><small class="${g.done ? "up" : g.late ? "down" : "muted"}">${g.done ? "geschafft" : g.late ? `Termin ${esc(B.monthName(g.by))} vorbei` : g.need ? `${eur(g.need)} im Monat bis ${esc(B.monthName(g.by))}` : g.eta ? `bei diesem Tempo ${esc(B.monthName(g.eta))}` : "ohne Termin"}</small></span><b class="num">${fmt(g.pct, 0)} %</b><span class="bd-track"><i class="bd-fill save" style="width:${g.pct.toFixed(1)}%"></i></span></summary>
      <div class="bd-cat-b"><p class="small">${eur(g.got)} von ${eur(g.goal)}, es fehlen ${eur(g.left)}.</p>
        <form class="bd-pay" data-bd-pay="${esc(g.id)}"><label>Zurückgelegt (€)<input type="text" inputmode="decimal" placeholder="${g.need ? fmt(Math.ceil(g.need), 0) : "100"}" required></label><button type="submit" class="btn">Eintragen</button></form>
        <div class="bd-edit" data-bd-gedit="${esc(g.id)}"><label>Ziel (€)<input type="text" inputmode="decimal" data-ed="goal" value="${fmt(g.goal, 0)}"></label><label>Bis<input type="month" data-ed="by" value="${g.by || ""}" min="${B.thisMonth()}"></label><div class="btn-row"><button type="button" class="btn ghost bd-x" data-bd-gdel="${esc(g.id)}">Ziel löschen</button></div></div></div></details>`;
    return `<article class="card" id="bdZiele" data-fold="bdZiele"><div class="card-head"><h2 class="card-title">Sparziele</h2><span class="muted small">${!G.length ? "noch keines" : open.length ? (open.length === 1 ? `${esc(open[0].n)} ${fmt(open[0].pct, 0)} %` : `${open.length} offen`) : "alle geschafft"}</span></div>
      ${G.length ? `<div class="bd-cats">${G.map(row).join("")}</div>` : `<p class="small muted">Ein Ziel mit Betrag und Termin – die App rechnet aus, was dafür im Monat nötig ist, und zieht es bei „noch frei“ gleich ab.</p>`}
      <form class="bd-new" id="bdGoalForm" autocomplete="off"><label>Wofür<input type="text" id="bdGoalN" maxlength="40" placeholder="Urlaub" required></label><label>Wie viel (€)<input type="text" id="bdGoalA" inputmode="decimal" placeholder="2.000" required></label><label>Bis (freiwillig)<input type="month" id="bdGoalBy" min="${B.thisMonth()}"></label><button type="submit" class="btn">Ziel anlegen</button></form></article>`;
  }

  // ---------- Zeichnen ----------
  function render() {
    const host = $("budgetBody");
    if (!host || $("budget").hidden) return;
    const first = !$("bdTopHost");
    if (first) host.innerHTML = `<div id="bdTopHost"></div>${quick()}${window.DTD.budgetList.card()}<div id="bdRest" class="stack"></div>`;
    const an = B.analyze(UI.month), a = document.activeElement, rest = $("bdRest"), key = a && rest.contains(a) ? a.dataset.bdLim || "" : "";
    host.classList.toggle("bd-new-user", !B.list().length && !B.fixed().length);
    redraw($("bdTopHost"), top(an));
    updateQuick();
    window.DTD.budgetList.paint(UI.month, UI.fresh);
    UI.fresh = "";
    redraw(rest, `${flagsCard(an)}${catsCard(an)}${window.DTD.budgetFix.card()}${window.DTD.budgetLook.card()}${goalsCard()}`);
    host.querySelectorAll('input[type="range"]').forEach(rangeFill);
    if (key) { const el = rest.querySelector(`[data-bd-lim="${key}"]`); if (el) el.focus({ preventScroll: true }); }
    if (first) window.dispatchEvent(new Event("dtd:sections"));
    if (UI.want) { const t = UI.want; UI.want = ""; fill(t); }   // von der Startseite: Kategorie noch wählen
  }
  // Eintragen aus der Zeile: gewählt gilt vor erkannt
  function book() {
    const l = lineEntries(), P = UI.pick;
    if (!l.length) { toast("Betrag fehlt", "Zum Beispiel „45 Billa“ oder „Miete 750 jeden Monat“.", 3500); $("bdLine").focus(); return; }
    let done = null;
    for (const x of l) done = B.add(l.length === 1 ? { ...chosen(x, P), learn: !!P.c && !!x.n } : x) || done;
    if (!done) { toast("Nicht gespeichert", "Diese Angabe passt nicht.", 3000); return; }
    UI.pick = {}; UI.fresh = done.id; UI.month = done.planned ? B.thisMonth() : done.d.slice(0, 7);
    $("bdLine").value = ""; $("bdLine").blur(); picks(); render();
    toast(done.planned ? "Vorgemerkt" : done.r ? "Erstattung eingetragen" : "Eingetragen", done.planned ? `${done.n || B.label(done.t, done.c)}: ${eur2(done.a)}, erstes Mal am ${shortDay(done.next)}` : `${B.plus(done) ? "+" : "−"}${eur2(done.a)} · ${B.label(done.t, done.c)}${done.fix ? `, ${B.EVERY[done.fix.every]}` : ""}`, 2600);
  }
  const fill = t => { const i = $("bdLine"); if (!i) return; UI.pick = {}; i.value = t.replace(/ {2}/, " "); picks(); i.focus(); const p = t.indexOf("  "); if (p >= 0) i.setSelectionRange(p + 1, p + 1); };
  const amountOf = s => { const a = B.amounts(/€|euro/i.test(s) ? s : `${s} €`)[0]; return a ? a.v : null; };

  document.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "bdLine") { if (!t.value.trim()) UI.pick = {}; return picks(); }
    if (t.dataset && t.dataset.bdBuf !== undefined) { const o = document.querySelector("[data-bd-bo]"), v = Number(t.value); if (o) o.textContent = v ? eur(v) : "keiner"; t.setAttribute("aria-valuetext", v ? eur(v) : "kein Puffer"); return; }
    if (t.dataset && t.dataset.bdLim) { const o = document.querySelector(`[data-bd-lo="${t.dataset.bdLim}"]`), v = Number(t.value); if (o) o.textContent = v ? eur(v) : "keines"; t.setAttribute("aria-valuetext", v ? eur(v) : "kein Limit"); }
  });
  document.addEventListener("change", e => {
    const t = e.target;
    if (!t.closest || !t.closest("#budgetBody")) return;
    if (t.dataset.pick) {
      const k = t.dataset.pick, v = k === "every" || k === "day" ? Number(t.value) : t.value;
      if (k === "t") delete UI.pick.c;
      if (v === "") delete UI.pick[k]; else UI.pick[k] = v;
      t.blur(); picks(); return;
    }
    if (t.dataset.bdLim) { B.setLimit(t.dataset.bdLim, Number(t.value)); return; }
    if (t.dataset.bdBuf !== undefined) { B.setOpt({ buf: Number(t.value) }); return; }
    if (t.dataset.own) { const id = t.closest("[data-bd-own]").dataset.bdOwn; if (!B.updateOwn(id, { n: t.value })) { toast("Nicht umbenannt", "Diesen Namen gibt es schon oder er ist leer.", 3000); render(); } return; }
    const k = t.dataset.ed, box = t.closest("[data-bd-fedit],[data-bd-gedit]");
    if (!k || !box) return;
    let v = k === "a" || k === "goal" ? amountOf(t.value) : k === "day" ? Number(t.value) : t.value;
    if ((k === "a" || k === "goal") && !v) { toast("Betrag fehlt", "Bitte einen Betrag eintragen, z. B. 45,90.", 3000); return; }
    if (k === "by") v = v || null;
    const ok = box.dataset.bdFedit ? B.updateFix(box.dataset.bdFedit, { [k]: v }) : B.updateGoal(box.dataset.bdGedit, { [k]: v });
    if (!ok) { toast("Nicht gespeichert", "Diese Angabe passt nicht.", 3000); render(); }
  });
  document.addEventListener("submit", e => {
    const f = e.target;
    if (!f.closest || !f.closest("#budgetBody")) return;
    e.preventDefault();
    if (f.id === "bdForm") return book();
    if (f.id === "bdOwnForm") { const n = $("bdOwnN").value, id = B.addOwn(n); toast(id ? "Kategorie angelegt" : "Nicht angelegt", id ? `${B.label("out", id)} steht jetzt überall zur Auswahl.` : "Bitte einen Namen eintragen.", 3000); return; }
    if (f.id === "bdGoalForm") {
      const g = B.addGoal({ n: $("bdGoalN").value, goal: amountOf($("bdGoalA").value), by: $("bdGoalBy").value || null });
      if (g) toast("Sparziel angelegt", g.need ? `${g.n}: ${eur(g.need)} im Monat` : `${g.n}: ${eur(g.goal)}`, 3000); else toast("Ziel nicht angelegt", "Bitte Namen und Betrag eintragen.", 3000);
      return;
    }
    if (f.dataset.bdPay) { const v = amountOf(f.querySelector("input").value), r = v ? B.payGoal(f.dataset.bdPay, v) : null; if (r) toast("Zurückgelegt", `${eur2(r.a)} für ${r.n}`, 2600); }
  });
  document.addEventListener("click", e => {
    const t = e.target.closest("#budgetBody button");
    if (!t) return;
    const d = t.dataset;
    if (d.bdSay !== undefined) { if (window.DTD.mia && window.DTD.mia.talk) window.DTD.mia.talk("budget"); return; }
    if (d.bdFill !== undefined) return fill(d.bdFill);
    if (d.bdMonth) { UI.month = B.shift(UI.month, Number(d.bdMonth)); if (UI.month > B.thisMonth()) UI.month = B.thisMonth(); return render(); }
    if (d.bdPick) { UI.pick.c = d.bdPick; return book(); }
    if (d.bdMove) { const [from, to, v] = d.bdMove.split(":"); if (B.move(from, to, Number(v))) toast("Ausgeglichen", `${eur(Number(v))} von ${B.label("out", from)}, nur für diesen Monat`, 3000); return; }
    if (d.bdUnmove) { B.unmove(d.bdUnmove); return; }
    if (d.bdOwndel) { const n = B.label("out", d.bdOwndel); if (B.removeOwn(d.bdOwndel)) toast("Kategorie gelöscht", `Einträge von „${n}“ zählen jetzt zu „Sonstiges“.`, 4000); return; }
    if (d.bdCat) { const el = $(`bdc-${d.bdCat}`); if (el) { for (let x = el; x; x = x.parentElement.closest("details")) x.open = true; el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }); const r = el.querySelector('input[type="range"]'); if (r) r.focus({ preventScroll: true }); } return; }
    if (d.bdTake) { const [c, v] = d.bdTake.split(":"); if (B.setLimit(c, Number(v))) toast("Limit gesetzt", `${B.label("out", c)}: ${eur(Number(v))} im Monat`, 2600); return; }
    if (d.bdGdel) { B.removeGoal(d.bdGdel); return; }
    if (d.bdFdel) { B.removeFix(d.bdFdel); toast("Aus der Liste genommen", "Schon gebuchte Einträge bleiben.", 2600); return; }
    if (d.bdRec) { B.takeRecurring(d.bdRec, true); return; }
    if (d.bdNorec) B.takeRecurring(d.bdNorec, false);
  });
  window.addEventListener("dtd:budget", e => { if (e.detail && e.detail.added) UI.fresh = e.detail.added.id; render(); });
  window.addEventListener("dtd:budget-draw", () => render());   // nur die Ansicht hat sich geändert (budget-fix.js)
  window.addEventListener("dtd:view", e => { if (e.detail === "budget" && $("bdTopHost")) render(); });   // Einträge von der Startseite oder von Mia
  window.DTD.budgetHome = homeCard;
  window.DTD.budgetFlow = freeFlow;   // auch auf Mias Bühne
  window.DTD.budgetBar = flow;   // und beim Planen (budget-setup.js)
  window.DTD.startBudget = () => { B.runFixed(); render(); };
  // Fixkosten auch buchen, wenn die Seite nicht geöffnet wird (für „noch frei“ bei Mia und auf der Startseite)
  setTimeout(() => B.runFixed(), 1500);
})();

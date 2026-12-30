// ---------- Haushaltsbuch: Karte „Einträge“ ----------
// Alle Buchungen des gewählten Monats, als Liste nach Tagen oder als Kalender, dazu eine Suche über alle Monate („Billa über 50“,
// „November“, „ohne Kategorie“). Ein Tipp auf einen Eintrag öffnet ihn: ändern, aufteilen, löschen. „Rückgängig“ steht genau dort, wo
// etwas passiert ist. Oben stehen Zahlungen ohne Kategorie. Die Excel-Datei entsteht auf dem Gerät und enthält, was gerade zu sehen ist.
// Rechnen und Speichern: budget.js.
(() => {
  const B = window.DTD.budget;
  const UI = { month: B.thisMonth(), q: "", cal: false, day: "", all: false, split: "", undo: null, fresh: "", stale: false };
  let freshT = 0;
  const eur = (v, d = 0) => `${fmt(v, d)}\u00a0€`, eur2 = v => eur(v, 2), words = (n, one, many) => `${n} ${n === 1 ? one : many}`, pad = n => String(n).padStart(2, "0");
  const at = iso => new Date(`${iso}T12:00:00`), WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const yesterday = () => { const d = at(B.today()); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const near = iso => (iso === B.today() ? "Heute" : iso === yesterday() ? "Gestern" : "");
  const short = iso => (iso.slice(0, 4) === B.today().slice(0, 4) ? at(iso).toLocaleDateString("de-AT", { day: "numeric", month: "short" }).replace(/\.$/, "") : `${+iso.slice(8)}.${+iso.slice(5, 7)}.${iso.slice(2, 4)}`);
  const long = iso => at(iso).toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long" });
  const byId = id => B.list().find(e => e.id === id), name = e => e.n || B.label(e.t, e.c);
  const amountOf = s => { const a = B.amounts(/€|euro/i.test(s) ? s : `${s} €`)[0]; return a ? a.v : null; };

  // ---------- Ein Eintrag ----------
  const sub = e => [e.q ? '<span class="warn-t">Kategorie offen</span>' : e.r ? `Geld zurück, ${esc(B.label(e.t, e.c))}` : e.n ? esc(e.x ? B.short(e.c, e.t) : B.label(e.t, e.c)) : "", e.f ? "fix" : "", e.o > e.a ? `von ${eur2(e.o)}` : "", e.x ? "absetzbar" : ""].filter(Boolean).join(" · ");
  const who = e => `<span class="bd-e-n"><b>${esc(name(e))}</b>${sub(e) ? `<small>${sub(e)}</small>` : ""}</span><b class="num${B.plus(e) ? " up" : ""}">${B.plus(e) ? "+" : "−"}${eur2(e.a)}</b>`;
  function edit(e) {
    const out = e.t === "out" && !e.r && e.c !== "save";
    return `<div class="bd-edit" data-bl-edit="${esc(e.id)}"><label>Betrag (€)<input type="text" inputmode="decimal" data-ed="a" value="${fmt(e.a, 2)}"></label><label>Name<input type="text" maxlength="60" data-ed="n" value="${esc(e.n)}"></label>
        <label>Kategorie<select data-ed="c">${B.options(B.plus(e), B.valOf(e), true)}</select></label><label>Datum<input type="date" data-ed="d" value="${e.d}" max="${B.today()}"></label>
        ${out ? `<label class="bd-check wide"><input type="checkbox" data-ed="x"${e.x ? " checked" : ""}>Für die Steuer merken</label>` : ""}
        ${out && UI.split === e.id ? `<form class="bl-split" autocomplete="off"><label>Davon (€)<input type="text" inputmode="decimal" placeholder="${fmt(Math.max(1, Math.round(e.a / 2)), 0)}" required></label><label>Für<select><option value="-">jemand anderen</option>${B.options(false, "-").replace(` value="${e.c}"`, ` value="${e.c}" hidden disabled`)}</select></label><button type="submit" class="btn">Aufteilen</button></form>` : ""}
        <div class="btn-row">${out && UI.split !== e.id ? `<button type="button" class="btn ghost" data-bl="split:${e.id}">Aufteilen</button>` : ""}${e.f || e.r || e.s || e.c === "save" ? "" : `<button type="button" class="btn ghost" data-bl="rep:${e.id}">Kommt jeden Monat</button>`}<button type="button" class="btn ghost bd-x" data-bl="del:${e.id}">Löschen</button></div></div>`;
  }
  const note = u => `<p class="bd-undo" role="status"><span>${esc(u.text)}</span><button type="button" class="link-btn" data-bl="undo">${u.act || "Rückgängig"}</button></p>`;
  // Tag links nur beim ersten Eintrag des Tages, ab zwei Einträgen mit Summe; „Rückgängig“ steht an der Stelle der Änderung
  function rows(l, { how = "month", open = new Set() } = {}) {
    const D = how === "month" ? B.days(UI.month) : {}, U = UI.undo;
    let last = "", put = !U || !!U.top, out = "";
    for (const e of l) {
      const first = e.d !== last, x = D[e.d], day = near(e.d) || (how === "month" ? `${WD[at(e.d).getDay()]} ${+e.d.slice(8)}.` : short(e.d)), key = `bl-${e.id}`;
      last = e.d;
      if (!put && U.next === e.id) { out += note(U); put = true; }
      out += `<details class="bd-e${first ? "" : " same"}${e.id === UI.fresh ? " fresh" : ""}" data-keep="${key}" data-bl-id="${esc(e.id)}"><summary>${how === "day" ? "" : `<span class="bd-e-d">${first ? day : `<span class="sr-only">${day}</span>`}${first && x && x.n > 1 && x.out > 0 ? `<small class="num">${eur(x.out)}</small>` : ""}</span>`}${who(e)}</summary>${open.has(key) ? edit(e) : ""}</details>`;
      if (!put && U.id === e.id) { out += note(U); put = true; }
    }
    return `${put ? "" : note(U)}${out ? `<div class="bd-es${how === "day" ? " nodate" : ""}">${out}</div>` : ""}`;
  }

  // ---------- Liste, Kalender, Suche ----------
  const inMonth = () => B.list().filter(e => e.d.slice(0, 7) === UI.month);
  const foot = (n, total) => `<div class="bl-foot">${total > n || UI.all ? `<button type="button" class="link-btn" data-bl="all">${UI.all ? "Weniger zeigen" : `Alle ${total} zeigen`}</button>` : "<span></span>"}${total ? '<button type="button" class="link-btn" data-bl="xls">Excel-Datei</button>' : ""}</div>`;
  function asList(open) {
    const l = inMonth();
    if (!l.length) return `${UI.undo ? note(UI.undo) : ""}<p class="muted">Keine Einträge im ${esc(B.monthName(UI.month))}.</p>`;
    let n = Math.min(l.length, 8);
    while (n < l.length && n < 14 && l[n].d === l[n - 1].d) n++;   // angefangene Tage zu Ende zeigen
    return `${rows(UI.all ? l : l.slice(0, n), { open })}${foot(n, l.length)}`;
  }
  function calendar(open) {
    const D = B.days(UI.month), now = B.today(), n = new Date(+UI.month.slice(0, 4), +UI.month.slice(5, 7), 0).getDate(), iso = i => `${UI.month}-${pad(i)}`, off = (at(iso(1)).getDay() + 6) % 7;
    const all = B.list(), first = all.length ? all[all.length - 1].d : now, soon = {}, used = Object.keys(D).sort(), max = Math.max(1, ...Object.values(D).map(x => x.out));
    for (const f of B.upcoming(UI.month)) (soon[f.d] = soon[f.d] || []).push(f);
    if (UI.day.slice(0, 7) !== UI.month) UI.day = D[now] ? now : used[used.length - 1] || (UI.month === now.slice(0, 7) ? now : iso(1));
    const cells = Array.from({ length: n }, (_, k) => {
      const d = iso(k + 1), x = D[d] || { out: 0, in: 0, n: 0 }, s = soon[d], say = [long(d), x.out > 0 ? `${eur(x.out)} ausgegeben` : "", x.in ? `${eur(x.in)} eingenommen` : "", s ? `kommt noch: ${s.map(f => name(f)).join(", ")}` : ""].filter(Boolean).join(", ");
      return `<button type="button" class="bl-c${d > now ? " far" : ""}${d === now ? " now" : ""}" data-bl="day:${d}" aria-pressed="${d === UI.day}" aria-label="${esc(say)}"${k ? "" : ` style="grid-column-start:${off + 1}"`}>${x.out > 0 ? `<i style="opacity:${(.07 + .33 * Math.sqrt(x.out / max)).toFixed(3)}"></i>` : ""}<span>${k + 1}</span><small class="num">${x.out > 0 ? fmt(x.out, 0) : ""}</small>${x.in ? '<u class="in"></u>' : s ? '<u class="soon"></u>' : ""}</button>`;
    }).join("");
    // Tage ohne Ausgaben zählen erst, seit das Buch geführt wird
    const from = first > iso(1) ? first : iso(1), past = Array.from({ length: n }, (_, k) => iso(k + 1)).filter(d => d >= from && d <= now), free = past.filter(d => !D[d] || D[d].own <= 0).length, top = used.filter(d => D[d].out > 0).sort((a, b) => D[b].out - D[a].out)[0];
    const keys = [Object.values(D).some(x => x.in) ? '<span><u class="in"></u>Geld kam herein</span>' : "", Object.keys(soon).length ? '<span><u class="soon"></u>Fixkosten kommen noch</span>' : ""].join("");
    const day = all.filter(e => e.d === UI.day), next = soon[UI.day] || [];
    return `<div class="bl-cal" role="group" aria-label="${esc(B.monthName(UI.month))}">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map(w => `<b aria-hidden="true">${w}</b>`).join("")}${cells}</div>
      ${keys ? `<p class="bl-keys">${keys}</p>` : ""}${top ? `<p class="hint">${free ? `${words(free, "Tag", "Tage")} ohne Ausgaben${Object.values(D).some(x => x.out > 0 && x.own <= 0) ? " (Fixkosten nicht gezählt)" : ""}, am` : "Am"} teuersten war ${esc(long(top))} mit ${eur(D[top].out)}.</p>` : ""}
      <div class="bl-day"><h3>${esc(near(UI.day) || long(UI.day))}</h3>${rows(day, { how: "day", open })}${next.length ? `<p class="muted small">Kommt noch: ${next.map(f => `${esc(name(f))} ${eur2(f.a)}`).join(", ")}</p>` : day.length ? "" : `<p class="muted small">Keine Einträge.</p>`}${UI.day <= now ? `<button type="button" class="link-btn small" data-bl="add:${UI.day}">Für diesen Tag eintragen</button>` : ""}</div>${foot(used.length, used.length)}`;
  }
  // Treffer mit Summe, Schnitt und den letzten Monaten; alle auf einmal einer Kategorie zuordnen
  function search(R, open) {
    const l = R.items, n = UI.all ? l.length : Math.min(l.length, 20), M = R.months.slice(0, 6).reverse(), max = Math.max(1, ...M.map(m => m[1])), one = l.length > 1 && l.every(e => e.c !== "save" && B.plus(e) === B.plus(l[0]));
    if (!l.length) return `${UI.undo ? note(UI.undo) : ""}<p class="muted">Nichts gefunden. Suchen Sie nach Name, Kategorie, Betrag oder Zeitraum, zum Beispiel „über 50 November“.</p>`;
    const back = l.reduce((a, e) => a + (e.r ? e.a : 0), 0);
    const main = R.n ? [eur2(R.out), `${words(R.n, "Ausgabe", "Ausgaben")}${R.n > 1 ? `, im Schnitt ${eur2(R.avg)}` : ""}${back ? `, ${eur2(back)} Erstattung abgezogen` : ""}${R.in ? `, dazu ${eur2(R.in)} Einnahmen` : ""}${R.save ? `, ${eur2(R.save)} gespart` : ""}`] : R.in ? [`+${eur2(R.in)}`, words(l.length, "Eintrag", "Einträge")] : [eur2(R.save || Math.abs(R.out)), `${words(l.length, "Eintrag", "Einträge")}${R.out < 0 ? ", Geld zurück" : ""}`];
    return `${UI.undo && UI.undo.top ? note(UI.undo) : ""}<div class="bl-sum"><b class="num">${main[0]}</b><span>${main[1]}</span></div>
      ${M.length > 1 ? `<div class="bd-cols bl-mini" role="img" aria-label="${esc(M.map(([m, v]) => `${B.monthName(m)}: ${eur(v)}`).join(", "))}">${M.map(([m, v]) => `<div class="bd-col on"><span class="bd-colbar"><i style="height:${Math.max(0, v / max * 100).toFixed(1)}%"></i></span><span>${esc(at(`${m}-15`).toLocaleDateString("de-AT", { month: "short" }).replace(/\.$/, ""))}</span><small class="num">${fmt(v, 0)}</small></div>`).join("")}</div>` : ""}
      ${one ? `<label class="bl-set">Alle ${l.length} zuordnen<select id="blSet">${B.options(B.plus(l[0]), "", true)}</select></label>` : ""}
      ${rows(l.slice(0, n), { how: "find", open })}${foot(n, l.length)}`;
  }
  // Zahlungen, bei denen die Kategorie noch fehlt (aus den Mitteilungen von Trade Republic), aus allen Monaten
  function asks() {
    const q = B.list().filter(e => e.q), G = q.length ? window.DTD.budgetImport.groups(q) : [];
    return G.length ? `<div class="bl-open"><h3>${words(q.length, "Zahlung", "Zahlungen")} ohne Kategorie</h3><ul class="bi-list">${G.slice(0, 4).map(g => window.DTD.budgetAuto.row(g)).join("")}</ul></div>` : "";
  }

  // ---------- Karte ----------
  const LENS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
  const card = () => `<article class="card" id="bdListe" hidden><div class="card-head"><h2 class="card-title">Einträge</h2><div class="seg" role="group" aria-label="Ansicht"><button type="button" data-bl="list" aria-pressed="true">Liste</button><button type="button" data-bl="cal" aria-pressed="false">Kalender</button></div></div>
      <div class="bl-find">${LENS}<input type="search" id="blFind" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="z. B. Billa über 50" aria-label="Einträge suchen"></div><div id="blBody"></div></article>`;
  function paint(month = UI.month, fresh = "") {
    const el = $("bdListe"), host = $("blBody");
    if (!el) return;
    if (month !== UI.month) { UI.month = month; UI.all = false; UI.undo = null; }
    if (fresh) { UI.fresh = fresh; UI.undo = null; clearTimeout(freshT); freshT = setTimeout(() => { UI.fresh = ""; }, 2400); }
    el.hidden = !B.list().length && !UI.undo;
    // Wer gerade etwas ändert, behält Feld und Tastatur: nur die Zeile darüber wird erneuert, der Rest beim Verlassen
    const a = document.activeElement, box = a && host.contains(a) && a.matches("input, select") ? a.closest("[data-bl-id]") : editing && host.contains(editing) ? editing : null, e = box ? byId(box.dataset.blId) : null;
    if (e) { UI.stale = true; const s = box.querySelector("summary"); s.querySelector(".bd-e-n + .num").remove(); s.querySelector(".bd-e-n").outerHTML = tie(who(e)); return; }
    UI.stale = false;
    const R = UI.q.trim() ? B.find(UI.q) : null, open = new Set([...host.querySelectorAll("details[open][data-keep]")].map(d => d.dataset.keep));
    el.querySelectorAll(".seg button").forEach(b => b.setAttribute("aria-pressed", String(!R && (b.dataset.bl === "cal") === UI.cal)));
    redraw(host, R ? search(R, open) : `${asks()}${UI.cal ? calendar(open) : asList(open)}`);
  }
  // Beim Sprung ins nächste Feld ist während „change“ kurz gar kein Feld aktiv: Der Eintrag gilt trotzdem als in Arbeit
  let editing = null;
  const keep = (t, f) => { editing = t.value === "-" ? null : t.closest("[data-bl-id]"); try { return f(); } finally { editing = null; } };
  const fill = el => { const e = el.querySelector(":scope > .bd-edit") ? null : byId(el.dataset.blId); if (e) el.insertAdjacentHTML("beforeend", tie(edit(e))); };   // Felder erst beim Öffnen
  function find(q) { UI.q = q; UI.all = false; UI.undo = null; const i = $("blFind"); if (i && i.value !== q) i.value = q; paint(); }
  // Von anderen Seiten aus: Suche öffnen (Mia: „Einträge ansehen“)
  function show(q) { location.hash = "budget"; setTimeout(() => { find(q); const el = $("bdListe"); if (el) el.scrollIntoView({ block: "start" }); }, 60); }
  // Auffälliges aus den Einträgen für die Karte „Das fällt auf“
  const checks = month => B.checks(month).map(c => {
    const [text, tip] = c.kind === "double" ? [`zweimal ${eur2(c.a)}, ${c.d === c.d2 ? `am ${short(c.d)}` : `am ${short(c.d)} und ${short(c.d2)}`}`, "Zwei gleiche Zahlungen kurz hintereinander. War das nur einmal gewollt, beim Geschäft oder bei der Bank nachfragen. Steht dieselbe Zahlung doppelt im Buch, hier eine löschen."]
      : c.kind === "ended" ? [`trotz Kündigung ${eur2(c.a)} abgebucht, am ${short(c.d)}`, `Laut Ihrer Angabe lief der Vertrag bis ${short(c.to)}. Zuerst beim Anbieter nachfragen. Eine Lastschrift können Sie bei der Bank acht Wochen lang ohne Begründung zurückholen; was laut Vertrag offen ist, bleibt aber zu zahlen.`]
      : [`kostet jetzt ${eur2(c.a)} statt ${eur2(c.was)}`, `Das sind ${eur(c.more)} mehr im Jahr. Brauchen Sie es noch? Ein Wechsel oder eine Kündigung dauert meist nur ein paar Minuten.`];
    return `<details class="w-ev acc" data-keep="ck-${c.id}"><summary><span class="w-ev-title">${esc(c.n)}<small class="${c.kind === "ended" ? "down" : "warn-t"}">${text}</small></span></summary><p>${tip}</p><div class="btn-row"><button type="button" class="btn ghost" data-bl="ok:${c.id}">Passt so</button>${c.kind === "double" ? `<button type="button" class="btn ghost bd-x" data-bl="del:${c.id}">Eine löschen</button>` : ""}</div></details>`;
  });
  function excel() {
    const R = UI.q.trim() ? B.find(UI.q) : null, l = R ? R.items : inMonth(), a = document.createElement("a"), year = UI.month.slice(0, 4);
    if (!l.length) return;
    a.href = URL.createObjectURL(new Blob([B.csv(l)], { type: "text/csv;charset=utf-8" }));
    a.download = `haushaltsbuch-${R ? "suche" : UI.month}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    toast("Excel-Datei", `${words(l.length, "Eintrag", "Einträge")}${R ? "" : ` aus dem ${B.monthName(UI.month)}. Für das ganze Jahr „${year}“ suchen`}.`, 5000);
  }
  function drop(id) {
    const l = R => (R ? R.items : B.list()), L = l(UI.q.trim() ? B.find(UI.q) : null), i = L.findIndex(e => e.id === id), e = byId(id);
    if (!e) return;
    UI.undo = { next: i >= 0 && L[i + 1] ? L[i + 1].id : "", text: `${eur2(e.a)} ${name(e)} gelöscht`, run: () => B.put([e]) };
    B.remove(id);
    const u = document.querySelector("#blBody .bd-undo");   // der offene Eintrag war lang: „Rückgängig“ im Bild behalten
    if (u) u.scrollIntoView({ block: "nearest" });
  }

  document.addEventListener("input", e => { if (e.target.id === "blFind") { UI.q = e.target.value; UI.all = false; UI.undo = null; paint(); } });
  document.addEventListener("change", e => {
    const t = e.target;
    if (!t.closest || !t.closest("#bdListe")) return;
    if (t.id === "blSet" && t.value) {
      const l = B.find(UI.q).items, v = t.value, say = t.options[t.selectedIndex].textContent;
      t.blur();
      UI.undo = { top: true, text: v === "-" ? `${words(l.length, "Eintrag", "Einträge")} entfernt` : `${words(l.length, "Eintrag", "Einträge")}: ${say}`, run: () => B.put(old) };
      const old = B.setCat(l.map(x => x.id), v);
      return;
    }
    const k = t.dataset.ed, box = t.closest("[data-bl-edit]"), old = k && box ? byId(box.dataset.blEdit) : null;
    if (!old) return;
    if (k === "c") {
      if (!t.value) return;
      if (t.value === "-") { t.blur(); const l = B.list(), i = l.findIndex(x => x.id === old.id); UI.undo = { next: l[i + 1] ? l[i + 1].id : "", text: `${name(old)} zählt nicht mit, auch beim nächsten Mal`, run: () => B.put(was) }; }
      const was = keep(t, () => B.setCat([old.id], t.value));
      return;
    }
    const v = k === "a" ? amountOf(t.value) : k === "x" ? (t.checked ? 1 : 0) : t.value;
    if (k === "a" && !v) { toast("Betrag fehlt", "Bitte einen Betrag eintragen, z. B. 45,90.", 3000); return; }
    const neu = keep(t, () => B.update(old.id, { [k]: v }));
    if (!neu) { toast("Nicht gespeichert", "Diese Angabe passt nicht.", 3000); return; }
    if (k === "n") sameToo(old, neu);
    if (k === "d" && neu.d.slice(0, 7) !== old.d.slice(0, 7)) toast("Verschoben", `${name(neu)} steht jetzt im ${B.monthName(neu.d.slice(0, 7))}.`, 3500);
  });
  // Umbenannt: dieselben Zahlungen heißen überall so, auch beim nächsten Einlesen – aber nur auf Wunsch
  function sameToo(old, neu) {
    const k = B.ruleKey(old.n), n = B.list().filter(x => x.id !== old.id && B.ruleKey(x.n) === k).length;
    if (k.length < 2 || k === B.ruleKey(neu.n) || !neu.n || B.generic(old.n) || !(n || old.h)) return;
    UI.undo = { id: old.id, act: n ? "Auch umbenennen" : "Merken", text: n ? `${n === 1 ? "Ein weiterer Eintrag heißt" : `${n} weitere heißen`} „${old.n}“` : `„${old.n}“ künftig immer so nennen?`,
      run: () => { const was = B.rename(old.n, neu.n); UI.undo = { id: old.id, text: n ? `${n + 1} Einträge heißen jetzt „${neu.n}“, neue auch` : `Gemerkt: „${neu.n}“`, run: () => B.put(was) }; } };
  }
  const fresh = () => { if (UI.stale) paint(); };
  document.addEventListener("focusout", e => {
    if (!UI.stale || !e.target.closest || !e.target.closest("#blBody")) return;
    setTimeout(() => window.DTD.shared.quiet(fresh), 350);   // erst nach dem Klick, der das Feld verlassen hat
  });
  document.addEventListener("submit", e => {
    const f = e.target;
    if (!f.classList || !f.classList.contains("bl-split")) return;
    e.preventDefault();
    const id = f.closest("[data-bl-edit]").dataset.blEdit, v = amountOf(f.querySelector("input").value), s = f.querySelector("select"), who2 = s.value === "-" ? "jemand anderen, zählt nicht mit" : s.options[s.selectedIndex].textContent, r = v ? B.split(id, v, s.value) : null;
    if (!r) return toast("Nicht aufgeteilt", "Der Teil muss kleiner sein als der ganze Betrag.", 3500);
    if (document.activeElement) document.activeElement.blur();
    UI.split = ""; UI.undo = { id, text: `${eur2(v)} für ${who2}`, run: () => B.put([r.old], r.neu ? [r.neu.id] : []) };
    paint();
  });
  const opened = e => { const el = e.target.closest ? e.target.closest("#bdListe [data-bl-id]") : null; if (el && (e.type === "toggle" ? el.open : e.target.closest("summary"))) fill(el); };
  document.addEventListener("click", opened, true);
  document.addEventListener("toggle", opened, true);
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-bl]");
    if (!b) return;
    const [a, x] = b.dataset.bl.split(":");
    if (a === "list" || a === "cal") { UI.cal = a === "cal"; UI.all = false; UI.undo = null; return find(""); }
    if (a === "day") { UI.day = x; UI.undo = null; return paint(); }
    if (a === "all") { UI.all = !UI.all; paint(); if (!UI.all) $("bdListe").scrollIntoView({ block: "nearest" }); return; }
    if (a === "xls") return excel();
    if (a === "split") { UI.split = x; paint(); const i = document.querySelector("#blBody .bl-split input"); if (i) i.focus(); return; }
    if (a === "del") { drop(x); if (!b.closest("#bdListe")) toast("Gelöscht", "In der Karte „Einträge“ lässt es sich zurückholen.", 4000); return; }
    if (a === "ok") { B.update(x, { y: 1 }); return; }
    if (a === "undo" && UI.undo) { const u = UI.undo; UI.undo = null; u.run(); return paint(); }
    if (a === "add") { const i = $("bdLine"); if (i) { i.value = ` am ${+x.slice(8)}.${+x.slice(5, 7)}.${x.slice(0, 4) === B.today().slice(0, 4) ? "" : x.slice(0, 4)}`; i.focus(); i.setSelectionRange(0, 0); i.scrollIntoView({ block: "center" }); } return; }
    if (a === "rep") {
      const e2 = byId(x), r = e2 && B.addFix({ t: e2.t, a: e2.a, c: e2.c, n: e2.n, day: +e2.d.slice(8, 10), every: 1, from: e2.d.slice(0, 7) });
      if (r) toast("Fixkosten", `${name(e2)}: ${eur2(e2.a)}, das nächste Mal am ${short(r.next)}`, 3000);
    }
  });
  window.DTD.budgetList = { card, paint, find, show, checks };
})();

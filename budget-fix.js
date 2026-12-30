// ---------- Haushaltsbuch: Karte „Fixkosten und Abos“ ----------
// „Was kommt“: alles, was bis zum nächsten Gehalt noch abgeht, der Reihe nach. Mit dem Kontostand dazu steht oben, was davon wirklich frei
// ist, und wie sich das Konto bis dahin bewegt (budget-look.js). „Alle“: jede regelmäßige Zahlung zum Ändern und Kündigen (kuendigen.js).
// Der Kontostand bleibt wie alles andere nur in diesem Browser. Rechnen und Speichern: budget.js.
(() => {
  const B = window.DTD.budget, UI = { all: false, more: false, bal: false };
  const eur = (v, d = 0) => `${fmt(v, d)}\u00a0€`, cent = v => eur(v, v % 1 ? 2 : 0), pad = n => String(n).padStart(2, "0"), words = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const at = iso => new Date(`${iso}T12:00:00`), day = iso => at(iso).toLocaleDateString("de-AT", { day: "numeric", month: "short" }).replace(/\.$/, "");
  const wday = iso => (iso === B.plusDays(B.today(), 1) ? "Morgen" : `${["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][at(iso).getDay()]} ${+iso.slice(8)}.${iso.slice(0, 7) === B.thisMonth() ? "" : `${+iso.slice(5, 7)}.`}`);
  const name = f => f.n || B.label(f.t, f.c);
  // „bis zum Gehalt“, „bis zur Pension“; heißt der Eingang wie der Arbeitgeber, schlicht „nächster Geldeingang“
  const till = P => (/pension/i.test(P.n) ? "bis zur Pension" : /lohn/i.test(P.n) ? "bis zum Lohn" : !P.n || /gehalt/i.test(P.n) ? "bis zum Gehalt" : "bis zum nächsten Geldeingang");

  // ---------- Was kommt ----------
  function next(o) {
    const P = o.pay, until = P ? `${till(P)} am ${day(P.d)}` : `bis ${day(o.end)}`, L = o.list, n = UI.more ? L.length : Math.min(L.length, 6);
    const known = o.bal && !UI.bal, ask = `<form class="bd-pay" id="bdBal" autocomplete="off"><label>Kontostand jetzt (€)<input type="text" inputmode="decimal" id="bdBalV" value="${o.bal ? fmt(o.bal.v, 2) : ""}" placeholder="1.250" required></label><button type="submit" class="btn">Übernehmen</button></form>`;
    // was sich am Konto noch tut – nur, was es auch gibt
    const moves = known ? [o.out >= .5 && `Vom Konto gehen noch <b class="num">${eur(o.out)}</b> ab`, o.inc >= .5 && (o.out >= .5 ? `<b class="num">${eur(o.inc)}</b> kommen dazu` : `Aufs Konto kommen noch <b class="num">${eur(o.inc)}</b>`), o.buf && `${eur(o.buf)} bleiben als Puffer`].filter(Boolean) : [], flow = moves.length ? `${moves.join(", ")}.` : "";
    const head = known ? `<div class="pf-total"><span>${o.free >= 0 ? "Frei" : "Es fehlen"} ${esc(until)}</span><b class="num${o.free < 0 ? " down" : ""}">${eur(Math.abs(o.free))}</b><p>${o.free > 0 ? `Das sind <b class="num">${eur(o.perDay)}</b> am Tag${o.days > 1 ? ` für ${o.days} Tage` : ""}. ` : ""}${flow}${o.short && o.use ? ` <span class="warn-t">Beim üblichen Alltag (${eur(o.use)} am Tag) wäre es am ${day(o.short)} leer.</span>` : ""}</p></div>
        ${window.DTD.budgetLook.forecast(o)}
        <p class="bx-bal"><span>Kontostand <b class="num">${eur(o.bal.v, 2)}</b><small class="${o.bal.old ? "warn-t" : "muted"}">${o.bal.old ? "schon länger nicht erneuert" : `eingetragen am ${day(o.bal.day)}${o.bal.n ? `, ${words(o.bal.n, "Buchung", "Buchungen")} seither` : ""}`}</small></span><button type="button" class="link-btn" data-bf="bal">Ändern</button></p>`
      : `<div class="pf-total"><span>Geht ${esc(until)} noch ab</span><b class="num">${eur(o.out)}</b><p>${o.bal ? "Den neuen Stand eintragen." : "Mit dem Kontostand dazu steht hier, was davon wirklich frei ist. Er läuft dann mit jedem Eintrag mit."}</p></div>${ask}${o.bal ? '<p class="bx-bal"><button type="button" class="link-btn" data-bf="nobal">Kontostand entfernen</button></p>' : ""}`;
    const row = (f, i) => `<li><span class="bx-d">${i && L[i - 1].d === f.d ? `<span class="sr-only">${wday(f.d)}</span>` : wday(f.d)}</span>${B.icon(f.c, f.t)}<span class="bx-n">${esc(name(f))}</span><b class="num${f.t === "in" ? " up" : ""}">${f.t === "in" ? "+" : "−"}${cent(f.a)}</b></li>`;
    // Seltene Zahlungen: gleich nach dem Gehalt fällig, noch Zeit zum Ansparen, oder schon in der Liste oben
    const R = B.reserve(), r0 = R.later[0], soon = R.list.find(f => f.left === 1 && !L.some(x => x.id === f.id)), due = f => `${cent(f.a)} am ${day(f.next)}${f.next.slice(0, 4) === B.today().slice(0, 4) ? "" : ` ${f.next.slice(0, 4)}`}`;
    const rare = [soon && `Kurz danach kommt noch <b>${esc(name(soon))}</b>: ${due(soon)}.`,
      r0 ? `Für ${R.later.length === 1 ? `<b>${esc(name(r0))}</b>` : `${R.later.length} seltene Zahlungen`} ab jetzt <b>${eur(Math.ceil(R.need))}</b> im Monat zurücklegen, dann ist das Geld da, wenn es fällig wird: ${R.later.length === 1 ? "" : `${esc(name(r0))} `}${due(r0)}.`
        : R.list.length && !soon ? `${R.list.length === 1 ? `Ist <b>${esc(name(R.list[0]))}</b> bezahlt` : "Sind die seltenen Zahlungen bezahlt"}, im Monat <b>${eur(Math.ceil(R.v))}</b> zurücklegen. Dann ist das Geld beim nächsten Mal schon da.` : ""].filter(Boolean).join(" ");
    return `${head}${L.length ? `<ul class="bx-list">${L.slice(0, n).map(row).join("")}</ul>` : `<p class="muted">Bis dahin ist nichts mehr fällig.</p>`}
      <div class="bl-foot">${L.length > 6 ? `<button type="button" class="link-btn" data-bf="more">${UI.more ? "Weniger zeigen" : `Alle ${L.length} zeigen`}</button>` : "<span></span>"}<button type="button" class="link-btn" data-bf="ics">In den Kalender</button></div>
      ${rare ? `<p class="bd-tip">${rare}</p>` : ""}`;
  }

  // ---------- Alle ----------
  function every(F, over) {
    const abos = F.filter(f => f.t === "out" && f.c === "abo").reduce((a, f) => a + f.monthly, 0), cats = (t, sel) => Object.entries(t === "in" ? B.INC : B.CATS).map(([v, c]) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(typeof c === "string" ? c : c.n)}</option>`).join("");
    const when = f => (f.to ? `gekündigt, läuft bis ${day(f.to)}` : f.every === 1 ? (f.day > 30 ? "am Monatsletzten" : `monatlich am ${f.day}.`) : `${B.EVERY[f.every]}, wieder ${day(f.next)}`), out = F.filter(f => f.t === "out"), sum = out.reduce((a, f) => a + f.monthly, 0);
    const row = f => `<details class="bd-goal bx-row" data-keep="f-${esc(f.id)}"><summary>${B.icon(f.c, f.t)}<span class="bd-cat-n"><b>${esc(name(f))}</b><small class="${f.to ? "warn-t" : "muted"}">${esc(when(f))}</small></span><b class="num ${f.t === "in" ? "up" : ""}">${f.t === "in" ? "+" : ""}${cent(f.a)}</b></summary>
      <div class="bd-cat-b"><div class="bd-edit" data-bd-fedit="${esc(f.id)}"><label>Betrag (€)<input type="text" inputmode="decimal" data-ed="a" value="${fmt(f.a, 2)}"></label><label>Name<input type="text" maxlength="60" data-ed="n" value="${esc(f.n)}"></label><label>Kategorie<select data-ed="c">${cats(f.t, f.c)}</select></label><label>Tag im Monat<input type="number" inputmode="numeric" min="1" max="31" data-ed="day" value="${f.day}"></label>
        <div class="btn-row">${window.DTD.kuendigen.can(f) ? `<button type="button" class="btn${f.to ? " ghost" : ""}" data-kd="open:${esc(f.id)}">${f.to ? "Kündigung" : "Kündigen …"}</button>` : ""}<button type="button" class="btn ghost bd-x" data-bd-fdel="${esc(f.id)}">Aus der Liste nehmen</button></div></div></div></details>`;
    return `${out.length > 1 ? `<div class="bl-sum"><b class="num">${eur(sum)}</b><span>im Monat für ${out.length} Zahlungen</span></div>` : ""}${F.length ? `<div class="bd-cats">${F.map(row).join("")}</div>${abos ? `<p class="bd-tip">Abos und Handy zusammen: ${eur(abos)} im Monat, das sind <b>${eur(abos * 12)} im Jahr</b>.</p>` : ""}` : ""}
      ${over.length ? `<p class="small muted bx-over">Beendet: ${over.map(f => `${esc(name(f))} (${esc(day(f.to))}) <button type="button" class="link-btn" data-bf="back:${esc(f.id)}">läuft doch weiter</button>`).join(", ")}</p>` : ""}
      <p class="hint">${F.length ? "Neue" : "So geht es:"} oben eintragen und „jeden Monat“ wählen, z. B. „Netflix 13,99 jeden Monat“. Gebucht wird am Fälligkeitstag von selbst.</p>${F.length ? window.DTD.kuendigen.compare() : ""}`;
  }

  // ---------- Karte ----------
  function card() {
    const A = B.fixed(true), F = A.filter(f => !f.over).sort((a, b) => (a.t === "in") - (b.t === "in") || b.monthly - a.monthly), over = A.filter(f => f.over), R = B.findRecurring(), o = B.outlook(), sum = F.filter(f => f.t === "out").reduce((a, f) => a + f.monthly, 0), all = UI.all || (!F.length && !o.bal);
    return `<article class="card" id="bdFix" data-fold="bdFix"><div class="card-head"><h2 class="card-title">Fixkosten und Abos</h2><span class="muted small">${F.length ? (o.out ? `${eur(o.out)} bis ${day(o.pay ? o.pay.d : o.end)}` : `${eur(sum)} im Monat`) : R.length ? `${R.length} erkannt` : "noch keine"}</span></div>
      ${R.length ? `<div class="bd-found">${R.map(r => `<div><span><b>${esc(r.n)}</b><small class="muted">${eur(r.a, 2)}, ${r.months} Monate in Folge erkannt</small></span><button type="button" class="btn" data-bd-rec="${esc(r.key)}">Übernehmen</button><button type="button" class="btn ghost" data-bd-norec="${esc(r.key)}" aria-label="${esc(r.n)} nicht übernehmen">Nein</button></div>`).join("")}</div>` : ""}
      ${F.length || o.bal ? `<div class="seg bk-seg" role="group" aria-label="Ansicht"><button type="button" data-bf="next" aria-pressed="${!all}">Was kommt</button><button type="button" data-bf="all" aria-pressed="${all}">Alle${F.length ? ` ${F.length}` : ""}</button></div>` : ""}
      ${all ? every(F, over) : next(o)}</article>`;
  }

  // ---------- Kalender-Datei ----------
  // Jede regelmäßige Zahlung als wiederkehrender Termin, erinnert am Tag davor um 9 Uhr. Entsteht am Gerät, der Kalender behält sie auch ohne die App
  const text = s => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  function ics(F) {
    const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15), flat = iso => iso.replace(/-/g, "");
    // Am 29. oder 30.: In kürzeren Monaten zählt der letzte Tag, sonst genau dieser Tag
    const on = d => (d > 30 ? "-1" : d > 28 ? `${[28, 29, 30].filter(x => x <= d).join(",")};BYSETPOS=-1` : d);
    const one = f => ["BEGIN:VEVENT", `UID:${f.id}@rojkomoney`, `DTSTAMP:${stamp}Z`, `DTSTART;VALUE=DATE:${flat(f.next)}`, `DTEND;VALUE=DATE:${flat(B.plusDays(f.next, 1))}`, `RRULE:FREQ=MONTHLY;INTERVAL=${f.every};BYMONTHDAY=${on(f.day)}${f.to ? `;UNTIL=${flat(B.plusDays(f.to, -1))}` : ""}`, `SUMMARY:${text(`${name(f)} ${f.t === "in" ? "+" : "−"}${fmt(f.a, 2)} €`)}`, "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(`${name(f)}, morgen`)}`, "TRIGGER:-PT15H", "END:VALARM", "END:VEVENT"].join("\r\n");
    return `${["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RojkoMoney//Fixkosten//DE", ...F.map(one), "END:VCALENDAR"].join("\r\n")}\r\n`;
  }
  function save(name, body, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }

  // ---------- Bedienung ----------
  const again = focus => { window.dispatchEvent(new CustomEvent("dtd:budget-draw")); const el = focus && document.querySelector(focus); if (el) el.focus({ preventScroll: true }); };
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-bf]");
    if (!b) return;
    const [a, x] = b.dataset.bf.split(":");
    if (a === "next" || a === "all") { UI.all = a === "all"; UI.bal = false; return again(`#bdFix [data-bf="${a}"]`); }
    if (a === "more") { UI.more = !UI.more; return again('#bdFix [data-bf="more"]'); }
    if (a === "bal") { UI.bal = true; again("#bdBalV"); const i = $("bdBalV"); if (i) i.select(); return; }
    if (a === "nobal") { UI.bal = false; B.setBalance(null); return; }
    if (a === "back") { if (B.updateFix(x, { to: "" })) toast("Läuft weiter", "Die Zahlung wird wieder am Fälligkeitstag gebucht.", 3000); return; }
    if (a === "ics") { const F = B.fixed(); if (!F.length) return; save("Fixkosten.ics", ics(F), "text/calendar;charset=utf-8"); toast("Kalender-Datei", `${words(F.length, "Termin", "Termine")}, Erinnerung jeweils am Tag davor um 9 Uhr. Datei öffnen und „Alle hinzufügen“ wählen.`, 6000); }
  });
  document.addEventListener("submit", e => {
    if (e.target.id !== "bdBal") return;
    e.preventDefault();
    const s = $("bdBalV").value.trim(), m = /^[-−]/.test(s), a = B.amounts(`${s.replace(/^[-−]\s*/, "")} €`)[0], v = a ? (m ? -a.v : a.v) : /^0+([.,]0+)?$/.test(s) ? 0 : null;
    if (v === null) return toast("Kontostand fehlt", "Bitte einen Betrag eintragen, z. B. 1.250.", 3000);
    UI.bal = false;
    if (document.activeElement) document.activeElement.blur();
    B.setBalance(v);
  });
  window.DTD.budgetFix = { card, ics, save, till, show: all => { UI.all = !!all; } };
})();

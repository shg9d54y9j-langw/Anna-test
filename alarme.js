// ---------- Seite „Watchlist“, unter der Liste: Hinweise, Kursalarme, Erinnerungen ----------
// Kursalarme und Erinnerungen bleiben nur in diesem Browser (dtd-alarms, dtd-reminders). Geprüft werden die Alarme mit jedem
// neuen Kursstand (an Börsentagen meist zweimal, ohne feste Uhrzeit); mit eingerichteten Handy-Meldungen prüft der Server auch
// dazwischen (verschlüsselt). Für Alarme auf die Minute gibt es die App des Brokers – das steht hier ehrlich dabei.
(() => {
  const S = window.DTD.shared, R = () => window.DTD.reminders;
  const SYM = /^[A-Z0-9][A-Z0-9.\-_]{0,19}$/;
  const fin = Number.isFinite;
  const price = x => (!fin(x) ? "–" : x >= 1000 ? fmt(x, 0) : x >= 1 ? fmt(x, 2) : fmt(x, 4));
  const P = () => window.DTD.plan, C = () => window.DTD.pfCur;   // Preise in der Währung der Börse, dazu in Euro; das Feld nimmt beides an

  // ---------- Kursalarme ----------
  const two = (sym, v) => (P() ? P().dual(sym, v) : `<b class="num">${price(v)}</b>`);
  const alarms = () => { const l = store.get("dtd-alarms", []); return Array.isArray(l) ? l.filter(a => a && SYM.test(a.sym) && fin(a.price) && (a.dir === "up" || a.dir === "down")) : []; };
  const save = l => { store.set("dtd-alarms", l); window.dispatchEvent(new Event("dtd:alarms")); };
  const hit = a => { const x = S.item(a.sym); if (!x) return null; return a.dir === "up" ? (x.hi1d ?? x.last) >= a.price : (x.lo1d ?? x.last) <= a.price; };
  const foreign = sym => !!window.DTD.pfCurrency && !["EUR", ""].includes(window.DTD.pfCurrency(sym));
  const needRate = sym => { if (!S.get("fx") && foreign(sym)) S.load("fx").then(d => { if (d) (alarms().length ? render : now)(); }).catch(() => null); };
  window.DTD.addAlarm = (sym, dir, priceV, note = "") => {
    if (!SYM.test(sym) || !fin(priceV)) return false;
    const l = alarms().filter(a => !(a.sym === sym && a.dir === dir && Math.abs(a.price - priceV) < 1e-9));
    l.push({ id: `a${Date.now().toString(36)}`, sym, dir, price: priceV, note: String(note).slice(0, 120), created: new Date().toISOString().slice(0, 10) });
    save(l);
    return true;
  };
  function alarmCard() {
    const l = alarms(), done = l.filter(a => hit(a)).length;
    const rows = l.map(a => {
      const x = S.item(a.sym), h = hit(a), dist = x && fin(x.last) ? (a.price / x.last - 1) * 100 : null;
      return `<div class="al-row" data-id="${esc(a.id)}">${whoBtn(a.sym, x && x.name)}
        <div class="al-text">${a.dir === "up" ? "über" : "unter"} ${two(a.sym, a.price)}
          <div class="muted small">Kurs ${x ? `${price(x.last)}${P() ? P().sign(a.sym) : ""}` : "–"}${fin(dist) && !h ? ` · noch ${pcHtml(dist)}` : ""}${a.note ? ` · ${esc(a.note)}` : ""}</div></div>
        ${h === null ? `<span class="muted small">keine Daten</span>` : h ? `<span class="light green">erreicht</span>` : `<span class="light">wartet</span>`}
        <button type="button" class="icon-btn al-del" data-al-del aria-label="Alarm für ${esc(a.sym)} entfernen">✕</button></div>`;
    }).join("");
    return `<article class="card" data-section="Kursalarme" id="alarme" data-fold="alarme">
      <div class="card-head"><h2 class="card-title">Kursalarme</h2><span class="muted small">${done ? `${done} erreicht` : l.length ? `${l.length} aktiv` : "noch keine"}</span></div>
      ${rows ? `<div class="al-list">${rows}</div>` : ""}
      <form id="alForm" class="al-form" autocomplete="off">
        ${rows ? `<h3 class="row-h">Neuer Alarm</h3>` : ""}
        <div class="calc">
          <label>Aktie<input id="alSym" required placeholder="z. B. Palantir" style="text-transform:uppercase"></label>
          <label>Wunschkurs<span class="with-cur"><input id="alPrice" inputmode="decimal" required placeholder="z. B. 150">${C() ? C().select('id="alCur"', "", C().last()) : ""}</span></label>
        </div>
        <p class="al-now" id="alNow" aria-live="polite"></p>
        <details class="scr-more" data-keep="alMore"><summary>Richtung und Notiz</summary>
          <div class="calc" style="margin-top:10px">
            <label>Melden, wenn der Kurs<select id="alDir"><option value="">automatisch</option><option value="up">darüber steigt</option><option value="down">darunter fällt</option></select></label>
            <label>Notiz<input id="alNote" maxlength="120" placeholder="freiwillig"></label>
          </div>
        </details>
        <div class="btn-row"><button type="submit">Alarm setzen</button></div>
      </form>
      <p class="hint">${S.stand() ? `Zuletzt geprüft mit den Kursen ${S.stand().von}. ` : ""}Neue Kurse kommen an Börsentagen meist zweimal, ohne feste Uhrzeit. Kommt es auf die Minute an, nehmen Sie den Alarm in der App Ihres Brokers, und der Stop gehört immer dorthin. Die Alarme bleiben nur in diesem Browser.</p>
    </article>`;
  }
  const symIn = () => window.DTD.symFrom($("alSym").value);
  const wish = sym => { const el = $("alPrice"), c = $("alCur"); if (C() && c && SYM.test(sym)) return C().read(el, sym, c.value, null); const v = parseNum(el.value); return v > 0 ? { p: v, e: null } : null; };
  // Richtung aus dem heutigen Kurs: Wunschkurs darüber → „steigt“, darunter → „fällt“
  const autoDir = (sym, p) => { const x = S.item(sym); return x && fin(x.last) && p > 0 ? (p >= x.last ? "up" : "down") : ""; };
  // Unter den Feldern: Kurs jetzt, vier Schnellwerte und was der Alarm meldet
  function now() {
    const box = $("alNow");
    if (!box) return;
    const sym = symIn(), x = S.item(sym);
    if (!x || !fin(x.last)) { box.innerHTML = ""; return; }
    needRate(sym);
    const w = wish(sym), p = w && w.p, dir = $("alDir").value || (p > 0 ? autoDir(sym, p) : "");
    box.innerHTML = `<span>${esc(nameOf(sym, x.name))} steht bei ${two(sym, x.last)}.${dir ? ` Meldung, sobald der Kurs ${dir === "up" ? "über" : "unter"} ${two(sym, p)} ${dir === "up" ? "steigt" : "fällt"}.` : ""}</span>`
      + [-10, -5, 5, 10].map(d => `<button type="button" class="btn ghost small-btn" data-al-pct="${d}">${d > 0 ? "+" : "−"}${Math.abs(d)} %</button>`).join("");
  }
  document.addEventListener("input", e => { if (["alSym", "alPrice", "alDir"].includes(e.target.id)) now(); });
  document.addEventListener("change", e => { if (e.target.id === "alCur") now(); });
  document.addEventListener("click", e => {
    const del = e.target.closest("[data-al-del]");
    if (del) { const id = del.closest("[data-id]").dataset.id; return save(alarms().filter(a => a.id !== id)); }
    const b = e.target.closest("[data-al-pct]"), x = b && S.item(symIn());
    if (!x) return;
    const own = x.last * (1 + Number(b.dataset.alPct) / 100), c = $("alCur"), v = (c && c.value === "EUR" && P() && P().inEur(x.sym, own)) || own;
    $("alPrice").value = fmt(v, v >= 1000 ? 0 : v >= 1 ? 2 : 4).replace(/\./g, "");
    now();
  });
  document.addEventListener("submit", async e => {
    if (e.target.id !== "alForm") return;
    e.preventDefault();
    const sym = symIn(), c = $("alCur");
    if (c && SYM.test(sym) && C().needFx(sym, c.value)) await S.load("fx").catch(() => null);
    const w = wish(sym);
    if (w && w.err) return toast("Kursalarm", w.err, 7000);
    if (!SYM.test(sym) || !w) return toast("Kursalarm", "Bitte Aktie und Wunschkurs eintragen.", 5000);
    const p = w.p >= 1 ? Math.round(w.p * 100) / 100 : w.p;
    if (c && !c.disabled) C().save(c.value);
    const dir = $("alDir").value || autoDir(sym, p);
    if (!dir) { const d = $("alDir").closest("details"); if (d) d.open = true; $("alDir").focus(); return toast("Kursalarm", "Zu dieser Aktie gibt es hier keinen Kurs. Bitte wählen, ob der Kurs darüber steigen oder darunter fallen soll.", 7000); }
    const note = $("alNote").value.trim();
    for (const id of ["alSym", "alPrice", "alNote"]) $(id).value = "";
    window.DTD.addAlarm(sym, dir, p, note);
    toast("Kursalarm gesetzt", `${nameOf(sym)}: Meldung, sobald der Kurs ${dir === "up" ? "über" : "unter"} ${price(p)}${P() ? P().sign(sym) : ""}${w.e ? ` (${price(w.e)}\u00a0€)` : ""} ${dir === "up" ? "steigt" : "fällt"}.`, 5000);
  });

  // ---------- Erinnerungen ----------
  // Ein Satz genügt („Freitag um 9 Miete zahlen“): Tag, Uhrzeit und Wiederholung erkennt reminders.js; die Felder darunter gehen vor.
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  function remCard() {
    const l = R().list(), due = l.filter(r => r.d <= today()).length;
    const row = r => `<li class="rem${r.d <= today() ? " due" : ""}"><button type="button" class="rem-ok" data-rem="done:${r.id}" aria-label="Erledigt: ${esc(r.t)}" title="Erledigt"></button>
        <details data-keep="rem-${r.id}"><summary><b>${esc(r.t)}</b><small>${esc(cap(R().when(r)))}${r.every ? ` · ${R().EVERY[r.every]}` : ""}</small></summary>
          <div class="btn-row"><button type="button" class="btn ghost" data-rem="later:${r.id}">Einen Tag später</button><button type="button" class="btn ghost" data-rem="cal:${r.id}">In den Kalender</button><button type="button" class="btn ghost" data-rem="del:${r.id}">Löschen</button></div></details></li>`;
    return `<article class="card" data-section="Erinnerungen" id="erinnerungen" data-fold="erinnerungen">
      <div class="card-head"><h2 class="card-title">Erinnerungen</h2><span class="muted small">${due ? `${due} heute fällig` : l.length ? `nächste ${esc(R().when(l[0]))}` : "noch keine"}</span></div>
      ${l.length ? `<ul class="rem-list">${l.map(row).join("")}</ul>` : ""}
      <form id="remForm" class="al-form" autocomplete="off">
        ${l.length ? `<h3 class="row-h">Neue Erinnerung</h3>` : ""}
        <label class="rem-what">Woran erinnern?<input id="remText" required maxlength="160" placeholder="z. B. Freitag um 9 Miete zahlen"></label>
        <div class="calc rem-when">
          <label>Tag<input id="remDay" type="date"></label>
          <label>Uhrzeit<input id="remTime" type="time"></label>
          <label>Wiederholen<select id="remEvery"><option value="">einmalig</option>${Object.entries(R().EVERY).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
        </div>
        <div class="btn-row"><button type="submit">Erinnern</button><button type="button" class="btn ghost" data-mia-open="talk">Lieber Mia sagen</button></div>
      </form>
      <p class="hint">Fälliges steht auf der Startseite. Für einen Alarm am Handy, auch wenn die App zu ist: „In den Kalender“.</p>
    </article>`;
  }
  // Beim Tippen: erkannte Angaben in die Felder übernehmen – außer der Besucher hat sie selbst gewählt
  const mine = new Set();
  const read = text => R().parse(`Erinnere mich ${text}`);
  document.addEventListener("input", e => {
    if (["remDay", "remTime", "remEvery"].includes(e.target.id)) { if (e.target.value) mine.add(e.target.id); else mine.delete(e.target.id); return; }
    if (e.target.id !== "remText") return;
    const r = read(e.target.value) || {};
    for (const [id, v] of [["remDay", r.d], ["remTime", r.h], ["remEvery", r.every]]) if (!mine.has(id)) $(id).value = v || "";
  });
  document.addEventListener("submit", e => {
    if (e.target.id !== "remForm") return;
    e.preventDefault();
    const raw = $("remText").value.trim(), r = read(raw) || { t: raw };
    const d = $("remDay").value || r.d, every = $("remEvery").value || r.every || "";
    if (!d) { $("remDay").focus(); return toast("Erinnerung", "Bitte noch den Tag wählen.", 4000); }
    const text = r.t || raw;
    mine.clear();
    for (const id of ["remText", "remDay", "remTime", "remEvery"]) $(id).value = "";
    const a = R().add({ t: text, d, h: $("remTime").value || r.h || "", every, day: r.day });
    if (a) toast("Erinnerung gesetzt", `${a.t}: ${R().when(a)}${a.every ? `, ${R().EVERY[a.every]}` : ""}`, 4000);
  });

  // ---------- Anzeige ----------
  const KEEP = ["alSym", "alPrice", "alCur", "alDir", "alNote", "remText", "remDay", "remTime", "remEvery"];
  function render() {
    badge();
    const host = $("watchExtra");
    if (!host || $("watchlist").hidden) return;
    const kept = KEEP.reduce((o, id) => { const el = $(id); if (el && el.value) o[id] = id === "alCur" && C() ? C().wish(el) : el.value; return o; }, {});
    const act = document.activeElement, focusId = act && act.id && host.contains(act) ? act.id : null, pos = caretOf(act);   // Tippen nicht unterbrechen
    redraw(host, `${window.DTD.smartAlertsCard ? window.DTD.smartAlertsCard() : ""}${alarmCard()}${R() ? remCard() : ""}`);
    for (const [id, v] of Object.entries(kept)) if ($(id)) { $(id).value = v; if (id === "alCur") $(id).dataset.want = v; }
    if (C()) C().sync("alSym", "alCur");
    const f = alarms().find(a => foreign(a.sym));
    if (f) needRate(f.sym);
    if (window.DTD.attachSuggest) window.DTD.attachSuggest($("alSym"), { source: text => (S.get("stocks") && text ? window.DTD.matchStocks(S.get("stocks").items, text, 8) : []), onPick: () => { if (C()) C().sync("alSym", "alCur"); now(); $("alPrice").focus(); } });
    if (window.DTD.fillWhy) window.DTD.fillWhy(host);
    now();
    if (focusId) caretBack($(focusId), pos);
    window.dispatchEvent(new Event("dtd:sections"));
  }
  // Erreichte Alarme: Zahl am Menü bei „Watchlist“ und (wenn erlaubt) Browser-Meldung, je Alarm nur einmal
  function badge() {
    const on = S.get("stocks") ? alarms().filter(a => hit(a)) : [];
    window.DTD.badge("watchlist", "alarme", on.length);
    if (!S.get("stocks")) return;
    const seen = new Set(store.get("dtd-alarms-seen", []));
    const fresh = on.filter(a => !seen.has(a.id));
    if (fresh.length && "Notification" in window && Notification.permission === "granted") {
      for (const a of fresh.slice(0, 5)) { try { new Notification(`RojkoMoney: ${a.sym}`, { body: `Kurs ${a.dir === "up" ? "über" : "unter"} ${price(a.price)} – Alarm erreicht.`, icon: "icons/icon-192.png", tag: a.id }); } catch { /* Handy-Browser ohne Meldungen */ } }
    }
    store.set("dtd-alarms-seen", on.map(a => a.id));
  }
  window.DTD.alarmCount = () => alarms().length;
  window.DTD.alarmsHit = () => (S.get("stocks") ? alarms().filter(a => hit(a)) : []);
  let soon = 0;
  const later = () => { clearTimeout(soon); soon = setTimeout(() => S.quiet(render), 60); };
  for (const ev of ["dtd:alarms", "dtd:reminders", "dtd:smart", "dtd:watch", "dtd:shared", "dtd:portfolio"]) window.addEventListener(ev, later);
  window.addEventListener("dtd:view", e => { if (e.detail === "watchlist") render(); });
  // Mit gesetzten Alarmen gleich nach dem Start prüfen
  if (alarms().length) setTimeout(() => S.load("stocks").then(badge), 2000);
})();

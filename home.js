// ---------- Startseite: nur was heute zählt ----------
// Von oben nach unten: „Heute wichtig“ mit Mia (briefing.js), Depot und Watchlist, was im Haushalt noch frei ist (budget-page.js),
// Schnellknöpfe, was sich seit dem letzten Besuch getan hat, Marktlage in einer Zeile (cockpit.js), Termine der Woche und
// Neuerungen (neu.js). Karten ohne Inhalt fehlen. Reihenfolge und Auswahl: Einstellungen → „Startseite und Bereiche“ (layout.js).
(() => {
  const S = window.DTD.shared;
  const fin = v => Number.isFinite(v);
  const SYM = /^[A-Z0-9][A-Z0-9.\-_:]{0,24}$/;
  const pc = pcHtml;
  const dDate = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
  const chip = (x, extra = "") => nameChip(x.sym, x.name, extra.trim());
  const depot = () => { const l = store.get("dtd-portfolio", []); return Array.isArray(l) ? l.filter(h => h && typeof h.sym === "string" && SYM.test(h.sym) && fin(h.buy) && h.buy > 0) : []; };

  // Verlauf seit dem ersten gemerkten Tag (verlauf.js), gestrichelt zum Vergleich der MSCI World; Antippen öffnet den Depot-Verlauf
  function spark() {
    const sr = window.DTD.depotHistorySeries ? window.DTD.depotHistorySeries() : null;
    if (!sr || sr.dates.length < 5) return "";
    const N = sr.dates.length - 1, cmp = sr.world.some(fin) ? ["MSCI World", sr.world] : sr.spx.some(fin) ? ["S&P 500", sr.spx] : null;
    const all = [...sr.dep, ...(cmp ? cmp[1] : [])].filter(fin), lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
    const X = i => (i / N) * 300, Y = v => 4 + (hi - v) / span * 52;
    const path = a => a.map((v, i) => (fin(v) ? `${i && fin(a[i - 1]) ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}` : "")).join("");
    const end = a => a.filter(fin).pop(), since = new Date(`${sr.dates[0]}T12:00:00Z`).toLocaleDateString("de-AT", { day: "numeric", month: "long" });
    return `<a class="spark" href="#pfHist" aria-label="Depot-Verlauf öffnen"><svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><path class="area wipe" d="${path(sr.dep)}L300 60L0 60Z"/>${cmp ? `<path class="w wipe" d="${path(cmp[1])}"/>` : ""}<path class="l wipe" d="${path(sr.dep)}"/></svg>
      <small><span>seit ${since} ${pc(end(sr.dep))}</span>${cmp ? `<span>${esc(cmp[0])} ${pc(end(cmp[1]))}</span>` : ""}</small></a>`;
  }
  function depotCard() {
    const l = depot();
    if (!l.length) return `<article class="card"><h2 class="card-title">Ihr Depot</h2><p class="small">Mit Ihren Aktien steht hier, was sie wert sind, was sich bewegt hat und was zu tun ist.</p>
      <div class="btn-row"><a class="btn" href="#pfForm">Aktie eintragen</a><a class="btn ghost" href="#pfImport">Vom Broker übernehmen</a></div></article>`;
    const byDay = l.map(h => S.item(h.sym)).filter(x => x && fin(x.chg1d)).sort((a, b) => b.chg1d - a.chg1d);
    const first = byDay[0], last = byDay[byDay.length - 1], word = first ? dayWord(first.asOf === last.asOf ? first.asOf : "", true) : "";
    const day = /heute|gestern|zuletzt/.test(word) ? word : `am ${word}`;
    return `<article class="card"><div class="card-head"><h2 class="card-title">Ihr Depot</h2><a class="small" href="#portfolio">Öffnen →</a></div>
      ${window.DTD.pfTotal ? window.DTD.pfTotal() : ""}${spark()}
      ${byDay.length >= 2 ? `<ul class="movers"><li><span class="muted">Stärkste ${day}</span> ${chip(first, ` ${pc(first.chg1d)}`)}</li><li><span class="muted">Schwächste ${day}</span> ${chip(last, ` ${pc(last.chg1d)}`)}</li></ul>` : ""}
    </article>`;
  }
  // Watchlist: was jetzt zu tun ist, steht vorn; ohne gemerkte Aktien fehlt die Karte
  function watchCard() {
    const W = window.DTD.watch, w = W ? W.sorted() : [];
    if (!w.length) return "";
    return `<article class="card"><div class="card-head"><h2 class="card-title">Watchlist</h2><a class="small" href="#watchlist">${w.length > 4 ? `Alle ${w.length}` : "Öffnen"} →</a></div>
      <div class="w-list">${w.slice(0, 4).map(s => W.row(s, true)).join("")}</div></article>`;
  }
  // ---------- Seit Ihrem letzten Besuch: Kurse und Noten von Depot und Watchlist gegenüber dem letzten Besuch ----------
  // Momentaufnahme (Kurse, Noten, Datenstand) nur in diesem Browser (dtd-visit). Sie wird beim Verlassen der Seite gespeichert –
  // aber nur, wenn der bisherige Stand mindestens 3 Stunden alt ist; so wandert der Vergleich bei häufigen Besuchen nicht mit.
  const VISIT = "dtd-visit", GAP = 3 * 3600e3;
  const prevVisit = (() => { const v = store.get(VISIT, null); return v && v.px && Number.isFinite(Date.parse(v.at)) ? v : null; })();
  const mineSyms = () => [...new Set([...depot().map(h => h.sym), ...(window.DTD.watch ? window.DTD.watch.list() : [])])];
  function saveVisit() {
    const st = S.get("stocks");
    if (!st || !Array.isArray(st.items)) return;
    if (prevVisit && Date.now() - Date.parse(prevVisit.at) < GAP) return;   // Vergleichsstand bleibt, bis er alt genug ist
    const px = {}, notes = {};
    for (const sym of mineSyms()) {
      const x = S.item(sym);
      if (x && fin(x.last)) px[sym] = x.last;
      const s = window.DTD.score ? window.DTD.score(sym) : null;
      if (s && fin(s.note)) notes[sym] = s.note;
    }
    store.set(VISIT, { at: new Date().toISOString(), data: st.updated, px, notes });
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) saveVisit(); });
  window.addEventListener("pagehide", saveVisit);
  function sinceCard() {
    const st = S.get("stocks"), v = prevVisit;
    if (!st || !v || Date.now() - Date.parse(v.at) < GAP || v.data === st.updated) return "";   // nichts Neues seit damals
    const depotSet = new Set(depot().map(h => h.sym));
    const rows = mineSyms().map(sym => {
      const x = S.item(sym), s = window.DTD.score ? window.DTD.score(sym) : null;
      const mv = x && fin(x.last) && fin(v.px[sym]) && v.px[sym] > 0 ? (x.last / v.px[sym] - 1) * 100 : null;
      const dn = s && fin(s.note) && fin(v.notes && v.notes[sym]) ? s.note - v.notes[sym] : null;
      return { sym, x, mv, dn, note: s && s.note, was: v.notes && v.notes[sym], mine: depotSet.has(sym) };
    }).filter(r => r.x && (fin(r.mv) || fin(r.dn)));
    if (!rows.length) return "";
    const show = rows.filter(r => (fin(r.mv) && Math.abs(r.mv) >= 1) || (fin(r.dn) && Math.abs(r.dn) >= 5))
      .sort((a, b) => Math.abs(b.mv || 0) + Math.abs(b.dn || 0) / 3 - (Math.abs(a.mv || 0) + Math.abs(a.dn || 0) / 3)).slice(0, 6);
    const dep = rows.filter(r => r.mine && fin(r.mv)).map(r => r.mv);
    const avgDep = dep.length ? dep.reduce((a, b) => a + b, 0) / dep.length : null;
    const when = new Date(v.at), days = Math.round((Date.now() - when) / 864e5);
    const label = `${days >= 2 ? `vor ${days} Tagen` : when.toDateString() === new Date().toDateString() ? "heute" : "gestern"}, ${when.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`;
    return `<article class="card" data-fold="homeSince"><div class="card-head"><h2 class="card-title">Seit Ihrem letzten Besuch</h2><span class="muted small">${fin(avgDep) ? `Depot ${pc(avgDep)}` : label}</span></div>
      <p class="small">Letzter Besuch ${label}.${fin(avgDep) ? ` Ihr Depot im Schnitt <b>${pc(avgDep)}</b> (${dep.length} ${dep.length === 1 ? "Aktie" : "Aktien"}, gleich gewichtet).` : ""}</p>
      ${show.length ? `<div class="al-list">${show.map(r => `<div class="al-row">${whoBtn(r.x.sym, r.x.name)}<div class="al-text">${fin(r.mv) && Math.abs(r.mv) >= 0.1 ? `Kurs ${pc(r.mv)}` : ""}${fin(r.mv) && Math.abs(r.mv) >= 0.1 && fin(r.dn) && Math.abs(r.dn) >= 5 ? " · " : ""}${fin(r.dn) && Math.abs(r.dn) >= 5 ? `Gesamtnote <b>${r.was} → ${r.note}</b> <span class="${r.dn > 0 ? "up" : "down"}">${r.dn > 0 ? "▲" : "▼"}</span>` : ""}</div>${r.mine ? `<span class="light green">Depot</span>` : `<span class="light">Watchlist</span>`}</div>`).join("")}</div>`
        : `<p class="muted small">Keine großen Bewegungen: alle Ihre Aktien unter ±1 % und Noten fast unverändert.</p>`}
    </article>`;
  }
  window.DTD.saveVisit = saveVisit;
  // Quartalszahlen der nächsten 7 Tage bei Depot, Watchlist und Kaufideen; ohne Termine fehlt die Karte
  function dateCard() {
    const st = S.get("stocks"), sw = S.get("swing");
    if (!st) return "";
    const mine = new Set(depot().map(h => h.sym)), watch = new Set(window.DTD.watch ? window.DTD.watch.list() : []);
    const ideas = new Set(sw ? sw.setups.filter(s => s.state === "buy" && !pennyStock(s)).map(s => s.sym) : []);
    const rank = x => (mine.has(x.sym) ? 0 : watch.has(x.sym) ? 1 : 2), now = Date.now();
    const rows = st.items.filter(x => (mine.has(x.sym) || watch.has(x.sym) || ideas.has(x.sym)) && x.earn && x.earn.date)
      .map(x => ({ x, t: Date.parse(`${x.earn.date}T12:00:00Z`) })).filter(r => r.t - now >= -864e5 / 2 && r.t - now <= 7.5 * 864e5).sort((a, b) => a.t - b.t || rank(a.x) - rank(b.x));
    if (!rows.length) return "";
    const tag = x => `<span class="muted small al-where">${["Depot", "Watchlist", "Kaufidee"][rank(x)]}</span>`;
    return `<article class="card" data-fold="homeDates"><div class="card-head"><h2 class="card-title">Termine</h2><span class="muted small">${esc(nameOf(rows[0].x.sym, rows[0].x.name))} am ${dDate(rows[0].x.earn.date)}${rows.length > 1 ? ` +${rows.length - 1}` : ""}</span></div>
      <div class="al-list">${rows.slice(0, 8).map(r => `<div class="al-row">${whoBtn(r.x.sym, r.x.name)}<div class="al-text"><b>${dDate(r.x.earn.date)}</b> Quartalszahlen${r.x.earn.hour === "bmo" ? " vor Börsenbeginn" : r.x.earn.hour === "amc" ? " nach Börsenschluss" : ""}</div>${tag(r.x)}</div>`).join("")}</div>
      <p><a class="btn ghost" href="#kalender">Zum Kalender</a></p>
    </article>`;
  }
  // ---------- Schnellknöpfe: häufige Handgriffe mit einem Tipp ----------
  const I = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  function startCard() {
    const L = window.DTD.layout, off = new Set(L ? L.get().hide : []), entry = window.DTD.budgetHome && !(L && L.get().homeHide.includes("geld")) && window.DTD.budgetHome();   // Ausgaben lassen sich schon oben eintragen
    const tiles = [
      ["suchen", "#suchen", "Aktie prüfen", "stockInput", I('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>')],
      entry ? ["ideen", "#ideen", "Kaufideen", "", I('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z"/>')]
        : ["budget", "#budget", "Ausgabe", "bdLine", I('<path d="M4 7.5V18a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-3M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5A1.5 1.5 0 0 0 5.5 8H19a1 1 0 0 1 1 1v3"/><path d="M21 12h-5a2 2 0 0 0 0 4h5z"/>')],
      ["watchlist", "#alarme", "Kursalarm", "", I('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>')],
      ["watchlist", "#erinnerungen", "Erinnerung", "", I('<circle cx="12" cy="13" r="7.5"/><path d="M12 8.8V13l2.8 1.8M5 4.5 3 6.7M19 4.5l2 2.2"/>')],
    ].filter(([v]) => !off.has(v));
    return tiles.length ? `<nav class="start-tiles" aria-label="Schnellstart">${tiles.map(([, href, t, focus, icon]) => `<a class="start-tile" href="${href}"${focus ? ` data-focus="${focus}"` : ""}>${icon}<b>${t}</b></a>`).join("")}</nav>` : "";
  }
  // ---------- Willkommen: beim ersten Besuch (noch keine eigenen Daten) vier Schritte statt leerer Karten ----------
  const WELCOME = "dtd-welcome-done";
  const welcomeOn = () => !store.get(WELCOME, false) && window.DTD.isNewUser && window.DTD.isNewUser();
  function welcomeCard() {
    return `<article class="card welcome" aria-labelledby="welcomeTitle">
      <h2 class="card-title" id="welcomeTitle">Willkommen bei RojkoMoney</h2>
      <p class="small">Aktien, Haushalt und Vermögen in einer App. Kein Konto nötig, Ihre Daten bleiben in diesem Browser.</p>
      <ol class="welcome-steps">
        <li><a href="#suchen" data-focus="stockInput"><b>Eine Aktie prüfen</b><small>Namen eintippen, z. B. Apple oder OMV: kaufen oder warten, mit Begründung.</small></a></li>
        <li><a href="#portfolio"><b>Depot eintragen</b><small>Von Hand oder als Umsatzliste aus Trade Republic oder Scalable.</small></a></li>
        <li><a href="#budget" data-focus="bdLine"><b>Haushaltsbuch beginnen</b><small>„45 Billa“ genügt. Sie sehen, was bis Monatsende noch frei ist.</small></a></li>
        <li><button type="button" data-install><b>Als App aufs Handy</b><small>Dann startet RojkoMoney wie jede andere App vom Home-Bildschirm.</small></button></li>
      </ol>
      <div class="btn-row"><button type="button" class="btn ghost" data-welcome-done>Alles klar, ausblenden</button><button type="button" class="btn ghost" data-guide>Kurze Anleitung</button></div>
    </article>`;
  }
  document.addEventListener("click", e => {
    if (e.target.closest("[data-welcome-done]")) { store.set(WELCOME, true); return render(); }
    if (e.target.closest("[data-install]")) return window.DTD.installApp && window.DTD.installApp();
    if (e.target.closest("[data-guide]")) return window.DTD.showGuide && window.DTD.showGuide();
    // Schnellknopf mit Eingabefeld: Seite öffnen und gleich lostippen
    const f = e.target.closest("[data-focus]");
    if (f) setTimeout(() => { const i = $(f.dataset.focus); if (i && i.offsetParent) i.focus(); }, 350);
  });

  // ---------- Zeichnen: Jede Karte wird nur ersetzt, wenn sich ihr Inhalt geändert hat – so flackert nichts, und nichts klappt zu ----------
  const drawn = new Map();
  const same = html => html.replace(/(["#(])m\d+/g, "$1m");   // Mias Zeichnung bekommt jedes Mal neue Kennungen
  function paint(host, cards) {
    if (host.classList.contains("wait")) { host.classList.remove("wait"); host.innerHTML = ""; drawn.clear(); }
    const have = new Map([...host.children].map(el => [el.dataset.home, el]));
    let prev = null;
    for (const [key, html] of cards) {
      let el = have.get(key);
      have.delete(key);
      if (!el) { el = document.createElement("div"); el.dataset.home = key; drawn.delete(key); }
      if (drawn.get(key) !== same(html)) { redraw(el, html); drawn.set(key, same(html)); if (window.DTD.fillWhy) window.DTD.fillWhy(el); }
      const at = prev ? prev.nextSibling : host.firstChild;
      if (at !== el) host.insertBefore(el, at);
      prev = el;
    }
    for (const el of have.values()) el.remove();
  }
  let busy = false, tried = 0, waiting = false;
  function render() {
    const host = $("ovSmart");
    if (!host || $("home").hidden) return;
    const ready = !!S.get("stocks");
    // höchstens alle 30 Sekunden neu laden – ohne Netz sonst eine Endlosschleife, die die Seite einfriert
    if (!ready && !busy && Date.now() - tried > 30000) {
      busy = true; tried = Date.now();
      S.all().then(() => window.DTD.scoreReady && window.DTD.scoreReady()).catch(() => null).then(() => { busy = false; render(); });
    }
    if (!ready && busy) {
      // Platzhalter in voller Bildschirmhöhe: Was darunter liegt, springt nicht, wenn der Inhalt kommt
      if (!host.firstChild) { host.classList.add("wait"); host.innerHTML = `<article class="card">${skel("Lade Ihre Übersicht …", 6)}</article><article class="card">${skel("", 4)}</article><article class="card">${skel("", 5)}</article>`; }
      return;
    }
    // gerade beim Eintragen einer Ausgabe: erst danach neu zeichnen
    const line = $("hgLine");
    if (line && line.value && document.activeElement === line) {
      if (!waiting) { waiting = true; line.addEventListener("blur", () => { waiting = false; setTimeout(() => S.quiet(render), 200); }, { once: true }); }
      return;
    }
    const D = window.DTD, parts = {
      brief: () => (D.briefingCard ? D.briefingCard() : ""),
      depot: () => { const a = depotCard(), b = watchCard(); return b ? `<div class="grid-2">${a}${b}</div>` : a; },
      geld: () => (D.budgetHome ? D.budgetHome() : ""),
      start: startCard,
      since: sinceCard,
      market: () => (D.marketCard ? D.marketCard() : ""),
      dates: dateCard,
      neu: () => (D.whatsNewCard ? D.whatsNewCard() : ""),
    };
    // Reihenfolge und Auswahl aus „Startseite und Bereiche“; beim ersten Besuch erklärt „Willkommen“ die noch leeren Karten
    const L = D.layout ? D.layout.get() : null, hidden = new Set(L ? L.homeHide : []), welcome = welcomeOn();
    let keys = (L ? L.top : Object.keys(parts)).filter(k => parts[k] && !hidden.has(k));
    if (welcome) keys = keys.filter(k => !["depot", "geld", "start", "since", "neu"].includes(k));
    if (!ready) keys = keys.filter(k => ["geld", "start", "market"].includes(k));   // ohne Aktien-Daten: was auch so geht
    const cards = keys.map(k => [k, parts[k]()]).filter(c => c[1]);
    if (!ready) cards.unshift(["offline", `<article class="card"><p class="small">Die Aktien-Daten sind gerade nicht erreichbar. Sobald wieder Netz da ist, erscheinen Depot und Hinweise von selbst.</p></article>`]);
    if (welcome) cards.unshift(["welcome", welcomeCard()]);
    paint(host, cards);
    window.dispatchEvent(new Event("dtd:sections"));
  }
  window.DTD.renderHome = render;
  let soon = 0;
  for (const ev of ["dtd:shared", "dtd:watch", "dtd:smart", "dtd:backup", "dtd:layout", "dtd:market", "dtd:alarms", "dtd:reminders", "dtd:budget", "dtd:portfolio", "dtd:plan", "dtd:mia"]) window.addEventListener(ev, () => { clearTimeout(soon); soon = setTimeout(() => S.quiet(render), 30); });
  window.addEventListener("online", () => { tried = 0; render(); });
  window.addEventListener("dtd:view", e => { if (e.detail === "home") render(); });
  document.addEventListener("DOMContentLoaded", render);
  setTimeout(render, 0);
})();

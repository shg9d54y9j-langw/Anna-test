// ---------- Persönliche Startseite: Mia mit dem Wichtigsten, Depot und Watchlist, Schnellknöpfe – der Rest als Liste zum Aufklappen ----------
// Darunter in derselben Liste Marktlage, Börsen, Handelstag und Regeln (overview.js, cockpit.js); Auf- und Zuklappen: fold.js.
(() => {
  const S = window.DTD.shared;
  const fin = v => Number.isFinite(v);
  const SYM = /^[A-Z0-9][A-Z0-9.\-_:]{0,24}$/;
  const sign = (x, d = 1) => (fin(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const pc = pcHtml;
  const dDate = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
  const chip = (x, extra = "") => nameChip(x.sym, x.name, extra.trim());
  const depot = () => { const l = store.get("dtd-portfolio", []); return Array.isArray(l) ? l.filter(h => h && typeof h.sym === "string" && SYM.test(h.sym) && fin(h.buy) && h.buy > 0) : []; };
  const total = r => (r ? r.sb + r.b + r.h + r.s + r.ss : 0);
  const buy = r => (total(r) >= 5 ? (r.sb + r.b) / total(r) : null);

  // Verlauf seit dem ersten gemerkten Tag (verlauf.js), gestrichelt zum Vergleich der MSCI World; Antippen öffnet den Depot-Verlauf
  function spark() {
    const sr = window.DTD.depotHistorySeries ? window.DTD.depotHistorySeries() : null;
    if (!sr || sr.dates.length < 5) return "";
    const N = sr.dates.length - 1, cmp = sr.world.some(fin) ? ["MSCI World", sr.world] : sr.spx.some(fin) ? ["S&P 500", sr.spx] : null;
    const all = [...sr.dep, ...(cmp ? cmp[1] : [])].filter(fin), lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
    const X = i => (i / N) * 300, Y = v => 4 + (hi - v) / span * 52;
    const path = a => a.map((v, i) => (fin(v) ? `${i && fin(a[i - 1]) ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}` : "")).join("");
    const end = a => a.filter(fin).pop(), since = new Date(`${sr.dates[0]}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "long" });
    return `<a class="spark" href="#pfHist" aria-label="Depot-Verlauf öffnen"><svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><path class="area wipe" d="${path(sr.dep)}L300 60L0 60Z"/>${cmp ? `<path class="w wipe" d="${path(cmp[1])}"/>` : ""}<path class="l wipe" d="${path(sr.dep)}"/></svg>
      <small><span>seit ${since} ${pc(end(sr.dep))}</span>${cmp ? `<span>${esc(cmp[0])} ${pc(end(cmp[1]))}</span>` : ""}</small></a>`;
  }
  function depotCard() {
    const l = depot();
    if (!l.length) return `<article class="card"><h2 class="card-title">Ihr Depot</h2><p class="small">Noch keine Aktien eingetragen. Im <a href="#portfolio">Portfolio</a> mit Kaufpreis eintragen – dann sehen Sie hier Ergebnis, Tagesbewegung und Hinweise.</p></article>`;
    const byDay = l.map(h => S.item(h.sym)).filter(x => x && fin(x.chg1d)).sort((a, b) => b.chg1d - a.chg1d);
    const first = byDay[0], last = byDay[byDay.length - 1], word = first ? dayWord(first.asOf === last.asOf ? first.asOf : "", true) : "";
    const day = /heute|gestern|zuletzt/.test(word) ? word : `am ${word}`;
    return `<article class="card" data-section="Ihr Depot"><div class="card-head"><h2 class="card-title">Ihr Depot</h2><a class="small" href="#portfolio">Öffnen →</a></div>
      ${window.DTD.pfTotal ? window.DTD.pfTotal() : ""}${spark()}
      ${byDay.length >= 2 ? `<ul class="movers"><li><span class="muted">Stärkste ${day}</span> ${chip(first, ` ${pc(first.chg1d)}`)}</li><li><span class="muted">Schwächste ${day}</span> ${chip(last, ` ${pc(last.chg1d)}`)}</li></ul>` : ""}
    </article>`;
  }
  function watchCard() {
    const w = window.DTD.watch ? window.DTD.watch.list() : [];
    return `<article class="card"><div class="card-head"><h2 class="card-title">Watchlist</h2>${w.length ? `<a class="small" href="#merkliste">Alle ${w.length} →</a>` : ""}</div>
      ${w.length ? `<div class="w-list">${w.slice(0, 5).map(s => window.DTD.watch.row(s, true)).join("")}</div>` : `<p class="small">Noch nichts gemerkt. Tippen Sie bei einer Aktie auf den Stern ☆ – im Aktien-Check, Screener, bei HotStuff oder im Swing-Planer.</p>`}
    </article>`;
  }
  // Neu heute: was die Daten seit dem letzten Lauf Neues zeigen
  function newCard() {
    const st = S.get("stocks"), fu = S.get("fund"), sw = S.get("swing");
    if (!st) return "";
    const items = st.items, F = sym => (fu && fu.items && fu.items[sym]) || {};
    const lines = [];
    const day = sw ? String(sw.dataUpdated || sw.updated || "").slice(0, 10) : "";
    const zone = sw ? sw.setups.filter(s => s.state === "buy" && s.since === day) : [];
    if (zone.length) lines.push(["Neu in der Kaufzone", zone.slice(0, 6).map(s => chip(s)).join(" "), "#swing"]);
    const up = items.filter(x => buy(x.rec) !== null && buy(x.recPrev) !== null && buy(x.rec) - buy(x.recPrev) >= 0.1).sort((a, b) => (buy(b.rec) - buy(b.recPrev)) - (buy(a.rec) - buy(a.recPrev))).slice(0, 5);
    if (up.length) lines.push(["Hochgestuft", up.map(x => chip(x, ` <span class="up">${sign((buy(x.rec) - buy(x.recPrev)) * 100, 0)}</span>`)).join(" "), "#hot"]);
    const ins = items.filter(x => { const f = F(x.sym); return f.ins && f.ins.buyers >= 2 && !(f.cty && f.cty !== "US") && f.ins.lastBuy && (Date.now() - Date.parse(`${f.ins.lastBuy}T12:00:00Z`)) / 864e5 <= 21; }).sort((a, b) => F(b.sym).ins.buyers - F(a.sym).ins.buyers).slice(0, 5);
    if (ins.length) lines.push(["Insider kaufen", ins.map(x => chip(x, ` <span class="muted">${F(x.sym).ins.buyers}×</span>`)).join(" "), "#tools"]);
    const earn = items.filter(x => x.lastEarn && fin(x.lastEarn.surprisePct) && x.lastEarn.surprisePct >= 10 && (Date.now() - Date.parse(`${x.lastEarn.date}T12:00:00Z`)) / 864e5 <= 7).sort((a, b) => b.lastEarn.surprisePct - a.lastEarn.surprisePct).slice(0, 5);
    if (earn.length) lines.push(["Starke Zahlen (7 Tage)", earn.map(x => chip(x, ` <span class="up">${sign(x.lastEarn.surprisePct, 0)} %</span>`)).join(" "), "#screener"]);
    const highs = items.slice(0, 250).filter(x => fin(x.hi1d) && fin(x.hi52) && x.hi1d >= x.hi52).map(x => ({ x, s: window.DTD.score ? window.DTD.score(x.sym) : null })).sort((a, b) => ((b.s && b.s.note) || 0) - ((a.s && a.s.note) || 0)).slice(0, 6);
    if (highs.length) lines.push(["Neues Jahreshoch", highs.map(o => chip(o.x)).join(" "), "#screener"]);
    return `<article class="card" data-fold="homeNew"><div class="card-head"><h2 class="card-title">Neu heute</h2><span class="muted small">${lines.length ? `${lines[0][0]}${lines.length > 1 ? ` +${lines.length - 1}` : ""}` : "nichts Auffälliges"}</span></div>
      ${lines.length ? `<div class="nh-list">${lines.map(([l, c, href]) => `<div class="nh-row"><a class="nh-l" href="${href}">${l}</a><div class="nh-c">${c}</div></div>`).join("")}</div>` : `<p class="muted small">Heute nichts Auffälliges in den Daten.</p>`}
      <p class="hint">Aus den Aktien-Daten (2× pro Börsentag), dem Swing-Planer und den nächtlichen Insider-Daten. Antippen öffnet den Aktien-Check.</p></article>`;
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
    return `<article class="card" data-section="Seit dem letzten Besuch" data-fold="homeSince"><div class="card-head"><h2 class="card-title">Seit Ihrem letzten Besuch</h2><span class="muted small">${fin(avgDep) ? `Depot ${pc(avgDep)}` : label}</span></div>
      <p class="small">Letzter Besuch ${label}.${fin(avgDep) ? ` Ihr Depot im Schnitt <b>${pc(avgDep)}</b> (${dep.length} ${dep.length === 1 ? "Aktie" : "Aktien"}, gleich gewichtet).` : ""}</p>
      ${show.length ? `<div class="al-list">${show.map(r => `<div class="al-row">${whoBtn(r.x.sym, r.x.name)}<div class="al-text">${fin(r.mv) && Math.abs(r.mv) >= 0.1 ? `Kurs ${pc(r.mv)}` : ""}${fin(r.mv) && Math.abs(r.mv) >= 0.1 && fin(r.dn) && Math.abs(r.dn) >= 5 ? " · " : ""}${fin(r.dn) && Math.abs(r.dn) >= 5 ? `Gesamtnote <b>${r.was} → ${r.note}</b> <span class="${r.dn > 0 ? "up" : "down"}">${r.dn > 0 ? "▲" : "▼"}</span>` : ""}</div>${r.mine ? `<span class="light green">Depot</span>` : `<span class="light">Watchlist</span>`}</div>`).join("")}</div>`
        : `<p class="muted small">Keine großen Bewegungen: alle Ihre Aktien unter ±1 % und Noten fast unverändert.</p>`}
    </article>`;
  }
  window.DTD.saveVisit = saveVisit;
  // Termine der nächsten 7 Tage für Depot, Watchlist und Swing-Ideen
  function dateCard() {
    const st = S.get("stocks"), sw = S.get("swing");
    if (!st) return "";
    const mine = new Set(depot().map(h => h.sym)), watch = new Set(window.DTD.watch ? window.DTD.watch.list() : []);
    const ideas = new Set(sw ? sw.setups.filter(s => ["buy", "wait", "alert"].includes(s.state)).map(s => s.sym) : []);
    const now = Date.now();
    const rows = st.items.filter(x => (mine.has(x.sym) || watch.has(x.sym) || ideas.has(x.sym)) && x.earn && x.earn.date)
      .map(x => ({ x, t: Date.parse(`${x.earn.date}T12:00:00Z`) })).filter(r => r.t - now >= -864e5 / 2 && r.t - now <= 7.5 * 864e5).sort((a, b) => a.t - b.t);
    const tag = x => (mine.has(x.sym) ? `<span class="light green">Depot</span>` : watch.has(x.sym) ? `<span class="light">Watchlist</span>` : `<span class="light yellow">Swing-Idee</span>`);
    return `<article class="card" data-fold="homeDates"><div class="card-head"><h2 class="card-title">Termine</h2><span class="muted small">${rows.length ? `${esc(nameOf(rows[0].x.sym, rows[0].x.name))} am ${dDate(rows[0].x.earn.date)}${rows.length > 1 ? ` +${rows.length - 1}` : ""}` : "diese Woche keine"}</span></div>
      ${rows.length ? `<div class="al-list">${rows.slice(0, 8).map(r => `<div class="al-row">${whoBtn(r.x.sym, r.x.name)}<div class="al-text"><b>${dDate(r.x.earn.date)}</b> Quartalszahlen${r.x.earn.hour === "bmo" ? " vor Börsenbeginn" : r.x.earn.hour === "amc" ? " nach Börsenschluss" : ""}</div>${tag(r.x)}</div>`).join("")}</div>`
        : `<p class="muted small">Keine Quartalszahlen Ihrer Aktien, der Watchlist oder der Swing-Ideen in den nächsten 7 Tagen.</p>`}
      <p><a class="btn ghost" href="#kalender">Zum Kalender</a></p>
    </article>`;
  }
  // ---------- Schnellknöpfe: häufige Handgriffe mit einem Tipp (Depot und Markt stehen schon in der Karte darüber und in der Leiste) ----------
  const I = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  function startCard() {
    const off = new Set(window.DTD.layout ? window.DTD.layout.get().hide : []);
    const tiles = [
      ["aktie", "#aktie", "Aktie prüfen", "Note, Trend und Nachrichten", I('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'), true],
      ["vermoegen", "#budget", "Ausgabe", "Ins Haushaltsbuch eintragen", I('<path d="M4 7.5V18a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-3M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5A1.5 1.5 0 0 0 5.5 8H19a1 1 0 0 1 1 1v3"/><path d="M21 12h-5a2 2 0 0 0 0 4h5z"/>')],
      ["tools", "#alarme", "Kursalarm", "Meldung beim Wunschkurs", I('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>')],
      ["ideas", "#hot", "Ideen", "Was Experten gerade favorisieren", I('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z"/>')],
    ].filter(([g]) => !off.has(g));
    return tiles.length ? `<nav class="start-tiles" aria-label="Schnellstart">${tiles.map(([, href, t, sub, icon, search]) => `<a class="start-tile" href="${href}"${search ? " data-start-search" : ""}>${icon}<span><b>${t}</b><small>${esc(sub)}</small></span></a>`).join("")}</nav>` : "";
  }
  // ---------- Willkommen: beim ersten Besuch (noch keine eigenen Daten) drei Schritte statt leerer Karten ----------
  const WELCOME = "dtd-welcome-done";
  const welcomeOn = () => !store.get(WELCOME, false) && window.DTD.isNewUser && window.DTD.isNewUser();
  function welcomeCard() {
    return `<article class="card welcome" aria-labelledby="welcomeTitle">
      <h2 class="card-title" id="welcomeTitle">Willkommen bei RojkoMoney</h2>
      <p class="small">Ihr Börsen-Cockpit: Aktien prüfen, das eigene Depot im Blick, die Marktlage auf einen Blick. Kein Konto nötig – Ihre Daten bleiben in diesem Browser.</p>
      <ol class="welcome-steps">
        <li><a href="#aktie" data-start-search><b>Eine Aktie prüfen</b><small>Namen eintippen, z. B. Apple oder OMV – Note, Trend, Termine und Nachrichten.</small></a></li>
        <li><a href="#portfolio"><b>Depot eintragen</b><small>Von Hand oder als Umsatzliste aus Trade Republic oder Scalable.</small></a></li>
        <li><a href="#markt"><b>Marktlage ansehen</b><small>Die Ampel zeigt, ob gerade Rückenwind oder Gegenwind für neue Käufe herrscht.</small></a></li>
        <li><button type="button" data-install><b>Als App aufs Handy</b><small>Dann startet RojkoMoney wie jede andere App vom Home-Bildschirm.</small></button></li>
      </ol>
      <div class="btn-row"><button type="button" class="btn ghost" data-welcome-done>Alles klar, ausblenden</button><button type="button" class="btn ghost" data-guide>Kurze Anleitung</button></div>
    </article>`;
  }
  document.addEventListener("click", e => {
    if (e.target.closest("[data-welcome-done]")) { store.set(WELCOME, true); return render(); }
    if (e.target.closest("[data-install]")) return window.DTD.installApp && window.DTD.installApp();
    if (e.target.closest("[data-guide]")) return window.DTD.showGuide && window.DTD.showGuide();
    // „Aktie prüfen“: zum Aktien-Check und gleich ins Suchfeld
    if (e.target.closest("[data-start-search]")) setTimeout(() => { const i = document.getElementById("stockInput"); if (i && !document.getElementById("aktie").hidden) i.focus(); }, 350);
  });

  let busy = false, tried = 0;
  function render() {
    const host = $("ovSmart");
    if (!host || $("home").hidden) return;
    if (!S.get("stocks")) {
      // höchstens alle 30 Sekunden neu laden – ohne Netz sonst eine Endlosschleife, die die Seite einfriert
      if (!busy && Date.now() - tried > 30000) {
        busy = true; tried = Date.now();
        S.all().then(() => window.DTD.scoreReady && window.DTD.scoreReady()).catch(() => null).then(() => { busy = false; if (S.get("stocks")) render(); else if ($("ovSmart")) $("ovSmart").classList.remove("wait"), $("ovSmart").innerHTML = `<article class="card"><p class="muted small">Die Aktien-Daten sind gerade nicht erreichbar – ohne Netz oder bei Störungen. Die Seite versucht es beim nächsten Öffnen erneut.</p></article>`; });
      }
      // Platzhalter in voller Bildschirmhöhe: Was darunter liegt, springt nicht, wenn der Inhalt kommt
      if (busy && !host.classList.contains("wait")) { host.classList.add("wait"); host.innerHTML = `<article class="card">${skel("Lade Ihre Übersicht …", 6)}</article><article class="card">${skel("", 4)}</article><article class="card">${skel("", 5)}</article>`; }
      return;
    }
    // eigene Karten in der Reihenfolge aus „Seite anpassen“ (layout.js); ausgeblendete fehlen
    const parts = {
      brief: () => (window.DTD.briefingCard ? window.DTD.briefingCard() : ""),
      neu: () => (window.DTD.whatsNewCard ? window.DTD.whatsNewCard() : ""),
      since: sinceCard,
      alerts: () => (window.DTD.smartAlertsCard ? window.DTD.smartAlertsCard() : ""),
      depot: () => `<div class="grid-2">${depotCard()}${watchCard()}</div>`,
      today: () => newCard() + dateCard(),
      start: startCard,
    };
    const L = window.DTD.layout ? window.DTD.layout.get() : null;
    const order = L ? L.top : Object.keys(parts), hidden = new Set(L ? L.homeHide : []);
    // erster Besuch: Willkommen oben; die leeren Karten zu Depot, Watchlist und Hinweisen erklärt sie mit
    const welcome = welcomeOn();
    if (welcome) ["alerts", "depot", "neu", "since"].forEach(k => hidden.add(k));
    host.classList.remove("wait");
    host.innerHTML = (welcome ? `<div data-home="welcome">${welcomeCard()}</div>` : "") + order.filter(k => parts[k] && !hidden.has(k)).map(k => { const h = parts[k](); return h ? `<div data-home="${k}">${h}</div>` : ""; }).join("");
    if (window.DTD.smartBadge) window.DTD.smartBadge();
    if (window.DTD.fillWhy) window.DTD.fillWhy(host);
    window.dispatchEvent(new Event("dtd:sections"));
  }
  window.DTD.renderHome = render;
  for (const ev of ["dtd:shared", "dtd:watch", "dtd:smart", "dtd:backup", "dtd:layout", "dtd:market", "dtd:alarms", "dtd:reminders", "dtd:budget"]) window.addEventListener(ev, () => render());
  window.addEventListener("dtd:view", e => { if (e.detail === "home") render(); });
  document.addEventListener("DOMContentLoaded", render);
  setTimeout(render, 0);
})();

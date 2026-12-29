// ---------- Smarte Alarme: Hinweise zu Ihren Aktien im Depot und auf der Watchlist ----------
// Geprüft mit jedem neuen Kursstand (an Börsentagen meist zweimal) und den nächtlichen Kennzahlen: Kreuzung des 50- und 200-Tage-Schnitts,
// Quartalszahlen in den nächsten Tagen, Hoch- und Herabstufungen der Analysten, Käufe mehrerer Insider, neu in der Kaufzone,
// große Tagesbewegung, neues Jahreshoch oder -tief. Neue Hinweise kommen als Browser-Meldung, wenn erlaubt; die Zahl am Menü
// zählt nur ungelesene – wer die Seite „Watchlist“ öffnet, hat sie gelesen.
// Alles bleibt in diesem Browser – Depot und Watchlist werden nirgends hochgeladen.
(() => {
  const S = window.DTD.shared;
  const fin = v => Number.isFinite(v);
  const TYPES = {
    ma200: "Kreuzt den 200-Tage-Schnitt", ma50: "Kreuzt den 50-Tage-Schnitt", earn: "Quartalszahlen in den nächsten 3 Tagen",
    rating: "Hoch- oder Herabstufung der Analysten", insider: "Käufe mehrerer Insider", swing: "Neu in der Kaufzone",
    move: "Tagesbewegung ab ±5 %", high: "Neues Jahreshoch oder -tief", note: "Gesamtnote fällt unter 40 oder steigt über 80",
  };
  const cfg = () => { const c = store.get("dtd-smart", {}) || {}; return { off: Array.isArray(c.off) ? c.off.filter(k => TYPES[k]) : [] }; };
  const SYM = /^[A-Z0-9][A-Z0-9.\-_:]{0,24}$/;
  const depot = () => { const l = store.get("dtd-portfolio", []); return Array.isArray(l) ? [...new Set(l.filter(h => h && typeof h.sym === "string" && SYM.test(h.sym)).map(h => h.sym))] : []; };
  const watched = () => (window.DTD.watch ? window.DTD.watch.list() : []);
  const sign = (x, d = 1) => (fin(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const dDate = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
  const total = r => (r ? r.sb + r.b + r.h + r.s + r.ss : 0);
  const buy = r => (total(r) >= 5 ? (r.sb + r.b) / total(r) : null);
  const avgOf = (x, d) => (fin(x.last) && fin(d) ? x.last / (1 + d / 100) : null);

  function forSym(sym, where) {
    const x = S.item(sym);
    if (!x) return [];
    const f = S.fund(sym) || {}, plan = S.setup(sym), out = [];
    // Schlüssel für „schon gelesen“: gilt je Handelstag; was länger ansteht (Analysten, Insider, Quartalszahlen), meldet sich nur einmal
    const add = (type, level, text, id) => out.push({ sym, name: x.name, type, level, text: text.replace(/(\d) (?=[%€$])/g, "$1\u00a0"), where, key: `${sym}:${type}:${id || `${x.asOf}:${text.slice(0, 24)}`}` });
    const prev = fin(x.chg1d) ? x.last / (1 + x.chg1d / 100) : null;
    for (const [type, d, label] of [["ma200", x.d200, "200"], ["ma50", x.d50, "50"]]) {
      const avg = avgOf(x, d);
      if (prev === null || avg === null) continue;
      if (prev < avg && x.last >= avg) add(type, "good", `steigt über den ${label}-Tage-Schnitt (${fmt(avg, 2)})${label === "200" ? " – der langfristige Trend dreht nach oben" : ""}.`);
      if (prev > avg && x.last <= avg) {
        // Verkaufslinie wie im Depot: erst mehr als 1 % darunter verkaufen; breite ETFs, Anleihen und Gold hält man trotzdem
        const far = d < -1, mine = where === "Depot" && !S.holds(x), what = !mine ? "der langfristige Trend ist gebrochen" : far ? "unter der Verkaufslinie, Verkauf prüfen" : "das ist die Verkaufslinie: mehr als 1 % darunter heißt verkaufen";
        add(type, label === "200" && mine && far ? "high" : "warn", `fällt unter den ${label}-Tage-Schnitt (${fmt(avg, 2)})${label === "200" ? ` – ${what}` : ""}.`);
      }
    }
    const days = x.earn && x.earn.date ? Math.round((Date.parse(`${x.earn.date}T12:00:00Z`) - Date.now()) / 864e5) : null;
    if (days !== null && days >= 0 && days <= 3) add("earn", "info", `meldet ${days === 0 ? "heute" : days === 1 ? "morgen" : `am ${dDate(x.earn.date)}`} Quartalszahlen${x.earn.hour === "bmo" ? " (vor Börsenbeginn)" : x.earn.hour === "amc" ? " (nach Börsenschluss)" : ""} – der Kurs kann stark springen.`, x.earn.date);
    const b = buy(x.rec), bp = buy(x.recPrev);
    if (b !== null && bp !== null && b - bp >= 0.08) add("rating", "good", `Analysten sind optimistischer: jetzt sagen ${fmt(b * 100, 0)} % Kauf, vor einem Monat ${fmt(bp * 100, 0)} %.`, `up${x.rec.period || Math.round(b * 100)}`);
    if (b !== null && bp !== null && b - bp <= -0.08) add("rating", "warn", `Analysten sind skeptischer: nur noch ${fmt(b * 100, 0)} % sagen Kauf, vor einem Monat waren es ${fmt(bp * 100, 0)} %.`, `down${x.rec.period || Math.round(b * 100)}`);
    if (f.ins && f.ins.buyers >= 2 && !(f.cty && f.cty !== "US") && f.ins.lastBuy && (Date.now() - Date.parse(`${f.ins.lastBuy}T12:00:00Z`)) / 864e5 <= 21) add("insider", "good", `${f.ins.buyers} Insider kauften in den letzten 90 Tagen eigene Aktien, zuletzt am ${dDate(f.ins.lastBuy)}.`, f.ins.lastBuy);
    const st = S.get("swing");
    if (plan && plan.state === "buy" && st && plan.since && plan.since === String(st.dataUpdated || st.updated || "").slice(0, 10)) add("swing", "good", "ist neu in der Kaufzone – Kauf, Stop und Betrag stehen auf der Seite der Aktie.");
    if (fin(x.chg1d) && Math.abs(x.chg1d) >= 5) add("move", x.chg1d < 0 ? "warn" : "info", `bewegte sich am letzten Handelstag um ${sign(x.chg1d)} % – Nachrichten prüfen.`);
    // Notenwechsel zwischen den letzten zwei täglichen Momentaufnahmen des Servers (note-recent.json)
    const nh = window.DTD.noteHistory && window.DTD.noteHistory(sym);
    if (nh && fin(nh.now) && fin(nh.d1)) {
      if (nh.d1 >= 40 && nh.now < 40) add("note", "warn", `Gesamtnote fiel unter 40 (vorher ${nh.d1}, jetzt ${nh.now}) – Trend, Zahlen oder Analysten haben sich verschlechtert; Verkauf prüfen.`);
      if (nh.d1 < 80 && nh.now >= 80) add("note", "good", `Gesamtnote stieg über 80 (vorher ${nh.d1}, jetzt ${nh.now}) – jetzt unter den besten 20 % aller Werte.`);
    }
    if (fin(x.hi1d) && fin(x.hi52) && x.hi1d >= x.hi52) add("high", "good", "erreichte ein neues 52-Wochen-Hoch.");
    else if (fin(x.lo1d) && fin(x.lo52) && x.lo1d <= x.lo52) add("high", "warn", "fiel auf ein neues 52-Wochen-Tief.");
    return out;
  }
  // als ganzer Satz mit Firmenname: „NVIDIA fällt unter …“, „NVIDIA: Analysten sind skeptischer …“
  const line = a => `${nameOf(a.sym, a.name)}${/^[A-ZÄÖÜ]/.test(a.text) ? ":" : ""} ${a.text}`;
  const ORDER = { high: 0, warn: 1, good: 2, info: 3 };
  function list() {
    if (!S.get("stocks")) return [];
    const off = new Set(cfg().off), d = depot(), w = watched().filter(s => !d.includes(s));
    return [...d.flatMap(s => forSym(s, "Depot")), ...w.flatMap(s => forSym(s, "Watchlist"))].filter(a => !off.has(a.type))
      .sort((a, b) => ORDER[a.level] - ORDER[b.level] || (a.where === b.where ? 0 : a.where === "Depot" ? -1 : 1));
  }
  // Gelesen: die Schlüssel der Hinweise, die beim letzten Besuch der Seite „Watchlist“ dort standen
  const READ = "dtd-smart-read";
  const read = () => { const l = store.get(READ, []); return new Set(Array.isArray(l) ? l : []); };
  const unread = A => { const r = read(); return A.filter(a => a.level !== "info" && !r.has(a.key)); };
  // Zahl am Menü und Browser-Meldungen für neue Hinweise
  function badge() {
    if (!S.get("stocks")) return;
    const A = list();
    window.DTD.badge("watchlist", "hinweise", unread(A).length);
    const seen = new Set(store.get("dtd-smart-seen", []));
    const fresh = A.filter(a => a.level !== "info" && !seen.has(a.key));
    if (fresh.length && "Notification" in window && Notification.permission === "granted") {
      for (const a of fresh.slice(0, 4)) { try { new Notification(`RojkoMoney: ${a.sym}`, { body: line(a), icon: "icons/icon-192.png", tag: a.key }); } catch { /* Handy-Browser ohne Meldungen */ } }
    }
    store.set("dtd-smart-seen", A.map(a => a.key).slice(0, 300));
  }
  const ICON = { high: ["▼", "down"], warn: ["!", "warn-t"], good: ["▲", "up"], info: ["i", "muted"] };
  let setOpen = false;   // Einstellungen bleiben beim Neuzeichnen aufgeklappt
  document.addEventListener("toggle", e => { if (e.target.classList && e.target.classList.contains("sa-set")) setOpen = e.target.open; }, true);
  function card() {
    const A = list(), c = cfg(), has = depot().length + watched().length, fresh = new Set(unread(A).map(a => a.key));
    const row = a => `<div class="al-row${fresh.has(a.key) ? " is-new" : ""}">${whoBtn(a.sym, a.name)}
        <div class="al-text"><span class="sa-icon ${ICON[a.level][1]}" aria-hidden="true">${ICON[a.level][0]}</span> ${esc(a.text)}${a.type === "move" ? `<div class="why" data-why="${esc(a.sym)}"></div>` : ""}</div><span class="muted small al-where">${a.where}</span></div>`;
    const settings = `<details class="sa-set"${setOpen ? " open" : ""}><summary>Welche Hinweise? (${Object.keys(TYPES).length - c.off.length} von ${Object.keys(TYPES).length})</summary>
        <div class="tchips">${Object.entries(TYPES).map(([k, l]) => `<button type="button" class="tchip" data-smart="${k}" aria-pressed="${!c.off.includes(k)}">${l}</button>`).join("")}</div>
        <p class="muted small">${"Notification" in window ? (Notification.permission === "granted" ? "Browser-Meldungen sind eingeschaltet – neue Hinweise melden sich, solange die Seite offen ist." : Notification.permission === "denied" ? "Browser-Meldungen sind blockiert – in den Website-Einstellungen erlauben." : `<button type="button" class="btn ghost small-btn" data-smart-notify>Als Browser-Meldung erlauben</button>`) : "Dieser Browser kann keine Meldungen anzeigen."}</p></details>`;
    return `<article class="card" data-section="Hinweise" id="hinweise" data-fold="hinweise">
      <div class="card-head"><h2 class="card-title">Hinweise zu Ihren Aktien</h2><span class="muted small">${fresh.size ? `${fresh.size} neu` : A.length ? `${A.length} aktuell` : has ? "gerade ruhig" : "noch keine"}</span></div>
      ${!has ? `<p class="small">Merken Sie Aktien mit dem Stern ☆ oder tragen Sie Ihre Aktien im <a href="#portfolio">Depot</a> ein – dann erscheinen hier Hinweise: Trendwechsel, Quartalszahlen, Analysten, Insider, Kaufzone.</p>`
        : A.length ? `<div class="al-list">${A.slice(0, 8).map(row).join("")}</div>${A.length > 8 ? `<details class="sa-more"><summary>${A.length - 8} weitere</summary><div class="al-list">${A.slice(8).map(row).join("")}</div></details>` : ""}`
        : `<p class="muted small">Gerade keine Hinweise – Ihre ${depot().length ? "Depot-Aktien und " : ""}gemerkten Aktien sind ruhig.</p>`}
      ${has ? settings : ""}
    </article>`;
  }
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-smart]");
    if (t) {
      const c = cfg(), k = t.dataset.smart;
      c.off = c.off.includes(k) ? c.off.filter(v => v !== k) : [...c.off, k];
      store.set("dtd-smart", c);
      window.dispatchEvent(new CustomEvent("dtd:smart"));
      badge();
      return;
    }
    if (e.target.closest("[data-smart-notify]") && "Notification" in window) Notification.requestPermission().then(() => window.dispatchEvent(new CustomEvent("dtd:smart")));
  });
  // Seite „Watchlist“ geöffnet: nach zwei Sekunden gelten die Hinweise als gelesen (die Markierung bleibt bis zum nächsten Zeichnen)
  let seenT = 0;
  function markRead() {
    if ($("watchlist").hidden) { clearTimeout(seenT); seenT = 0; return; }
    if (seenT) return;   // nachladende Daten starten die zwei Sekunden nicht von vorn
    seenT = setTimeout(() => { seenT = 0; if ($("watchlist").hidden || document.hidden || !S.get("stocks")) return; store.set(READ, list().map(a => a.key).slice(0, 300)); badge(); }, 2000);
  }
  window.addEventListener("dtd:view", markRead);
  window.DTD.smartAlerts = list;
  window.DTD.smartLine = line;
  window.DTD.smartAlertsCard = card;
  window.addEventListener("dtd:shared", () => { badge(); markRead(); });
  for (const ev of ["dtd:watch", "dtd:portfolio"]) window.addEventListener(ev, badge);
  // Mit Depot oder Watchlist gleich beim Öffnen der Seite prüfen (Zahl am Reiter, Meldungen)
  if (depot().length || watched().length) setTimeout(() => S.all().then(badge), 1800);
})();

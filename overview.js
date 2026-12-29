// ---------- Kopf der Startseite, Börsenzeiten und gemeinsamer Kontostand ----------
// Begrüßung mit Startbild (Start), Börsenzeiten (Markt) und Tagesstand des Journals (Day-Trade-Planer). Nutzt Hilfsfunktionen aus app.js.
(() => {
  // Ein Kontostand für alle Rechner: Änderung an einer Stelle gilt überall
  const ACC = "dtd-account";
  const fields = [...document.querySelectorAll("[data-account]")];
  let syncing = false;
  function setAll(val, src) {
    syncing = true;
    for (const el of fields) if (el !== src && el.value !== val) { el.value = val; el.dispatchEvent(new Event("input", { bubbles: true })); }
    syncing = false;
  }
  for (const el of fields) el.addEventListener("input", () => { if (syncing) return; store.set(ACC, el.value); setAll(el.value, el); });
  const saved = store.get(ACC);
  if (saved !== null && saved !== "") setAll(String(saved), null);
  else store.set(ACC, $("cAccount").value);

  // Formatierer einmal anlegen – sie laufen im Sekundentakt
  const F_TIME = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const F_HOUR = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "numeric", hour12: false });
  const F_DATE = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });
  const F_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });
  const F_WD = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short" });
  const berlin = d => F_TIME.format(d);
  const setText = (id, t) => { const el = $(id); if (el && el.textContent !== t) el.textContent = t; };
  const goto = (id, text) => `<a class="btn ghost" href="#${id}">${text} →</a>`;

  function renderHead() {
    const now = new Date(), h = parseInt(F_HOUR.format(now), 10);   // „14 Uhr“ – Number() ergab NaN, die Begrüßung war immer „Guten Abend“
    const addr = window.DTD.mia ? window.DTD.mia.addr() : "";   // „, mein Herr“, wenn in Mias Einstellungen so gewählt
    setText("ovGreeting", (h >= 5 && h < 11 ? "Guten Morgen" : h >= 11 && h < 18 ? "Guten Tag" : "Guten Abend") + addr);
    setText("ovDate", F_DATE.format(now));
    const sc = $("ovScene"), tod = h >= 5 && h < 10 ? "morgen" : h >= 10 && h < 17 ? "tag" : h >= 17 && h < 21 ? "abend" : "nacht";
    if (sc) { if (!sc.firstChild) sc.innerHTML = SCENE; if (sc.dataset.tod !== tod) sc.dataset.tod = tod; }
    // „Xetra offen bis 17:30 · NYSE ab 15:30“
    const t = now.getTime(), L = marketsNow().map(mk => {
      if (!Number.isFinite(mk.ms)) return `${mk.name} zu`;
      const at = new Date(t + mk.ms), other = F_DAY.format(at) !== F_DAY.format(now);
      return mk.open ? `${mk.name} offen bis ${berlin(at)}` : `${mk.name}${mk.free ? " heute zu," : ""} ab ${other ? `${F_WD.format(at)} ` : ""}${berlin(at)}`;
    });
    setText("ovOpen", L.join(" · "));
  }
  // Startbild: Morgenlicht, Horizont und ein Segelboot, nur mit feinen Linien gezeichnet (Farben und Bewegung in style.css)
  const WAVE = (y, w, a) => `M0 ${y}q${w / 4} ${-a} ${w / 2} 0` + `t${w / 2} 0`.repeat(Math.ceil(5200 / w));
  const SCENE = `<svg class="sc-sun" viewBox="0 0 120 120"><circle cx="60" cy="60" r="59"/><circle cx="60" cy="60" r="38"/></svg>
    <svg class="sc-sea a" width="2600" height="24"><path d="${WAVE(12, 64, 5)}"/></svg>
    <svg class="sc-boat" viewBox="0 0 64 64"><path class="sail" d="M33 8c9 9 13 20 14 33H33z"/><path class="sail b" d="M29 14c-1 11-5 20-12 27h12z"/><path d="M31 4v41M12 46h42c-3 7-8 10-14 10H25c-7 0-11-4-13-10z"/><path class="flag" d="M31 4c4-2 7 2 11 0v5c-4 2-7-2-11 0z"/></svg>
    <svg class="sc-sea b" width="2600" height="24"><path d="${WAVE(12, 88, 6)}"/></svg><svg class="sc-sea c" width="2600" height="24"><path d="${WAVE(12, 120, 6)}"/></svg>`;

  let sessHtml = "";
  function renderSessions() {
    const now = Date.now();
    const html = marketsNow().map(mk => {
      const at = Number.isFinite(mk.ms) ? berlin(new Date(now + mk.ms)) : "–";
      return `<div class="session">
        <div class="name"><span class="status-dot ${mk.open ? "open" : ""}"></span>${mk.name}<span class="chip ${mk.open ? "open" : ""}">${mk.open ? "offen" : mk.free ? "Feiertag" : "geschlossen"}</span></div>
        <div class="when">${mk.open ? "schließt" : "öffnet"} um ${at} Uhr · in <b>${duration(mk.ms)}</b>${mk.short ? " · kurzer Tag" : ""}</div>
      </div>`;
    }).join("");
    if (html === sessHtml) return;   // ändert sich nur jede Minute
    $("ovSessions").innerHTML = html; sessHtml = html;
    const open = marketsNow().filter(m => m.open).map(m => m.name);
    setText("ovSessSum", open.length ? `offen: ${open.join(", ")}` : "alle geschlossen");
  }

  function renderJournal() {
    const s = window.DTD.journalSummary(), cur = $("cCur").value || "$";
    setText("ovJourSum", s.stop ? "Tageslimit erreicht" : s.trades ? `${s.trades} ${s.trades === 1 ? "Trade" : "Trades"} heute` : "heute kein Trade");
    const pctUse = Math.min(100, Math.round(s.usage * 100));
    $("ovJournal").innerHTML = `
      <p class="big-number ${s.todayPl < 0 ? "down" : s.todayPl > 0 ? "up" : ""}">${s.todayPl > 0 ? "+" : ""}${fmt(s.todayPl)} ${cur}</p>
      <p class="muted">${s.trades} ${s.trades === 1 ? "Trade" : "Trades"} heute · ${s.losses} ${s.losses === 1 ? "Verlusttrade" : "Verlusttrades"}</p>
      <div class="meter ${s.stop ? "stop" : s.usage >= 0.66 ? "warn-bar" : ""}"><span style="width:${pctUse}%"></span></div>
      <p class="small ${s.stop ? "down" : "muted"}">${s.stop ? "Tageslimit erreicht – heute nicht mehr handeln." : `Tageslimit zu ${pctUse} % ausgeschöpft (3 Verlusttrades oder −3\u00a0% des Kontos).`}</p>
      ${goto("journal", "Trade eintragen")}`;
  }

  renderHead();
  renderSessions();
  renderJournal();
  const HEAD = { home: renderHead, markt: renderSessions };
  window.addEventListener("dtd:clock", () => { const f = HEAD[window.DTD.here().view]; if (f) f(); });
  window.addEventListener("dtd:view", e => { if (HEAD[e.detail]) HEAD[e.detail](); });
  window.addEventListener("dtd:journal", renderJournal);
})();

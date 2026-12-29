// ---------- „Neu in RojkoMoney“: neue Funktionen auf der Startseite, jede mit einem Tipp erreichbar ----------
// Erscheint, solange es Einträge gibt, die noch nicht als gelesen markiert sind (localStorage dtd-wn-seen = neuester Eintrag).
(() => {
  const SEEN = "dtd-wn-seen";
  const NEW_USER = !store.get(SEEN, "") && window.DTD.isNewUser && window.DTD.isNewUser();   // erster Besuch: Liste gilt als gelesen
  // neueste zuerst; href = Sprungziel (Bereich oder Abschnitt), act = besondere Aktion
  const NEW = [
    { id: "2026-12-29-verkaufslinie", t: "Neue Verkaufsregel: die Verkaufslinie", d: "Der Stop bleibt, wo er beim Kauf lag. Verkauft wird, wenn der Kurs unter dem 200-Tage-Schnitt schließt. Im Test brachte das deutlich mehr als ein nachgezogener Stop.", href: "#portfolio" },
    { id: "2026-12-29-rechner", t: "Rechner: Was gehört mir, was bleibt mir?", d: "Nettovermögen auf einen Blick. Dazu Verkauf nach Steuer, Nachkauf, Dividenden, Kredit, Währung und „Kann ich mir das leisten?“.", href: "#rechner" },
    { id: "2026-12-29-schwankung", t: "Wie stark schwankt mein Depot?", d: "Ein schlechter Monat in Euro, welche Aktie am meisten Unruhe bringt und was ein Welt-ETF daran ändert.", href: "#pfVol" },
    { id: "2026-12-29-zeitmaschine", t: "Zeitmaschine", d: "Ihr Sparplan mit echten Börsenjahren seit 1871: der schlechteste, der mittlere und der beste Start.", href: "#zeitmaschine" },
    { id: "2026-12-29-mia-rechnet", t: "Mia rechnet mit", d: "„Wie viel sind 100 Dollar?“, „Was bleibt, wenn ich NVIDIA verkaufe?“ oder „Kredit 10.000 Euro, 5 Jahre“ – einfach fragen.", act: "mia" },
    { id: "2026-12-29-design", t: "Neues Design: hell, edel, übersichtlich", d: "Jede Seite zeigt zuerst das Wichtigste, alles Weitere klappt beim Antippen auf. Dunkel oder alles offen stellen Sie unter „Seite anpassen“ ein.", act: "layout" },
    { id: "2026-12-29-mia", t: "Mia spricht mit Ihnen", d: "Sie sitzt in der Mitte der Leiste. Kurz tippen öffnet das Gespräch, lange drücken hört sofort zu: „45 Euro bei Billa“ oder „Alarm für Apple unter 180“.", act: "mia" },
    { id: "2026-12-29-einstieg", t: "Wann und mit wie viel einsteigen", d: "Bei jeder Aktie auf der Watchlist steht, ob Kauf, Limit oder Abwarten – mit Betrag. Sie riskieren höchstens 1 % des Depots je Kauf, änderbar bei Mia.", href: "#merkliste" },
    { id: "2026-12-29-haushalt", t: "Haushaltsbuch", d: "Einnahmen und Ausgaben eintragen oder Mia sagen. Sie sehen, wo mehr als üblich ausgegeben wird, dazu Limits, Sparziele und Fixkosten. Alles bleibt in Ihrem Browser.", href: "#budget" },
    { id: "2026-12-29-konto-csv", t: "Kontoauszug einlesen", d: "Die CSV-Datei Ihrer Bank wählen, die Buchungen werden nach Kategorien sortiert. Die Datei verlässt Ihr Gerät nicht.", href: "#bdImport" },
    { id: "2026-12-29-aktie", t: "Aktien-Check mit klarem Plan", d: "Oben steht, was zu tun ist, in Euro und passend für Trade Republic und Scalable. Darunter: wie weit der Kurs in 1 bis 12 Monaten meist läuft.", href: "#aktie" },
    { id: "2026-12-29-belege", t: "Mia belegt, was sie sagt", d: "Unter ihren Aussagen steht „Beleg“. Antippen zeigt Studie, Jahr und wie sicher das Ergebnis ist.", act: "mia" },
    { id: "2026-12-29-erinnerungen", t: "Erinnerungen", d: "„Erinnere mich am Freitag an die Miete“ genügt. Für einen Alarm am iPhone gibt es die Kalender-Datei dazu.", act: "mia" },
    { id: "2026-12-29-bots", t: "Bots ausgeblendet", d: "Trend-Bot und Copy-Trading laufen im Demokonto weiter, stehen aber nicht mehr in der App. Einblenden: „Seite anpassen“.", act: "layout" },
    { id: "2026-11-16-einfacher", t: "Einfacher bedienen", d: "Vier Schnellknöpfe auf der Startseite, am Handy eine kurze Leiste unten mit „Mehr“ und eine kurze Anleitung.", act: "guide" },
    { id: "2026-11-11-tr-import", t: "Import aus Trade Republic und Scalable", d: "Umsatzliste wählen, prüfen, übernehmen – beide Depots werden zusammengeführt. Die Datei bleibt auf dem Gerät.", href: "#pfBackup" },
    { id: "2026-11-11-ohne-etoro", t: "Österreichische und europäische Aktien", d: "OMV, Post, Porr, Erste, Münchener Rück und viele mehr – mit deutschen Namen und Wiener Kürzeln zu finden.", href: "#aktie" },
    { id: "2026-11-11-konto", t: "Konto und App teilen", d: "App per Link teilen und mit Einladung anmelden; Ihre Daten sind dann auf allen Geräten gleich, Ende-zu-Ende verschlüsselt.", act: "account" },
    { id: "2026-11-11-datenstand", t: "Datenstand", d: "Der Punkt oben zeigt, ob alle Auswertungen aktuell sind. Antippen zeigt, wann jede zuletzt kam.", act: "status" },
    { id: "2026-11-11-alarme15", t: "Kursalarme und Stops alle 15 Minuten", d: "Mit Handy-Meldungen (ntfy) an Börsentagen; Ihre Kürzel bleiben dabei verschlüsselt.", href: "#pfPush" },
    { id: "2026-11-11-vermoegen", t: "Vermögen: langfristig anlegen", d: "Anlegerprofil, Musterportfolio aus breit gestreuten ETFs, Steuern in Österreich und die Forschung dazu – jeden Monat geprüft.", href: "#wProfil" },
    { id: "2026-11-11-sparplan", t: "Sparplan-Rechner", d: "Was aus einer monatlichen ETF-Rate wird – mit Kosten, 27,5 % KESt und Inflation.", href: "#sparplan" },
    { id: "2026-11-10-risk", t: "Verlust bis zum Ausstieg", d: "Wie viel Sie verlieren, wenn alle Stops und Verkaufslinien greifen, und welche Position zu groß ist.", href: "#pfRisk" },
    { id: "2026-11-10-search", t: "Schnellsuche", d: "Oben die Lupe (am Computer Strg+K): auf jeder Seite eine Aktie suchen.", act: "search" },
  ];
  if (NEW_USER) store.set(SEEN, NEW[0].id);
  const unseen = () => { const s = store.get(SEEN, ""); const i = NEW.findIndex(n => n.id === s); return i < 0 ? NEW : NEW.slice(0, i); };
  const item = n => `<li>${n.href ? `<a href="${n.href}">` : n.act ? `<button type="button" class="link-btn" data-wn-act="${n.act}">` : "<span>"}<b>${esc(n.t)}</b>${n.href ? " →" : ""}${n.href ? "</a>" : n.act ? "</button>" : "</span>"}<span class="wn-d">${esc(n.d)}</span></li>`;
  function card() {
    const fresh = unseen().slice(0, 10);   // wer lange nicht „Gelesen“ getippt hat, sieht nur das Neueste; der Rest steht unter „Früher neu“
    if (!fresh.length) return "";
    // die vier neuesten offen, der Rest aufklappbar – sonst schiebt die Karte das Depot weit nach unten
    const top = fresh.slice(0, 4), more = fresh.slice(4), older = NEW.slice(fresh.length);
    return `<article class="card whatsnew" data-section="Neu" data-fold="neu"><div class="card-head"><h2 class="card-title">Neu in RojkoMoney</h2><span class="muted small">${fresh.length} ${fresh.length === 1 ? "Neuerung" : "Neuerungen"}</span><button type="button" class="btn ghost small-btn" data-wn-done>Gelesen</button></div>
      <ul class="wn-list">${top.map(item).join("")}</ul>
      ${more.length ? `<details class="more"><summary>${more.length} weitere neue Funktionen</summary><ul class="wn-list">${more.map(item).join("")}</ul></details>` : ""}
      ${older.length ? `<details class="more"><summary>Früher neu</summary><ul class="wn-list">${older.map(item).join("")}</ul></details>` : ""}
    </article>`;
  }
  document.addEventListener("click", e => {
    if (e.target.closest("[data-wn-done]")) {
      store.set(SEEN, NEW[0].id);
      const c = e.target.closest(".whatsnew");
      if (c) c.remove();
      toast("Neu in RojkoMoney", "Als gelesen markiert – neue Funktionen erscheinen hier wieder.", 3500);
      return;
    }
    const a = e.target.closest("[data-wn-act]");
    if (a && a.dataset.wnAct === "layout" && window.DTD.layout) return window.DTD.layout.open();
    if (a && a.dataset.wnAct === "status" && window.DTD.openDataStatus) return window.DTD.openDataStatus();
    if (a && a.dataset.wnAct === "account" && window.DTD.openAccount) return window.DTD.openAccount();
    if (a && a.dataset.wnAct === "guide" && window.DTD.showGuide) return window.DTD.showGuide();
    if (a && a.dataset.wnAct === "mia" && window.DTD.openMia) return window.DTD.openMia();
    if (a && a.dataset.wnAct === "search") {
      const box = document.querySelector(".qs"), input = document.getElementById("qsInput");
      if (box) box.classList.add("open");
      if (input) setTimeout(() => input.focus(), 30);
    }
  });
  window.DTD.whatsNewCard = card;
})();

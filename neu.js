// ---------- „Neu in RojkoMoney“: neue Funktionen, jede mit einem Tipp erreichbar ----------
// Auf der Startseite, solange es Einträge gibt, die noch nicht als gelesen markiert sind (localStorage dtd-wn-seen = neuester
// Eintrag); die ganze Liste steht in den Einstellungen.
(() => {
  const SEEN = "dtd-wn-seen";
  const NEW_USER = !store.get(SEEN, "") && window.DTD.isNewUser && window.DTD.isNewUser();   // erster Besuch: Liste gilt als gelesen
  // neueste zuerst; href = Sprungziel (Bereich oder Abschnitt), act = besondere Aktion
  const NEW = [
    { id: "2026-12-30-planen", t: "Monat planen in drei Schritten", d: "Einkommen, feste Zahlungen, Limits. Vorschläge kommen aus Ihren letzten Monaten, und Sie sehen laufend, was übrig bleibt.", act: "plan" },
    { id: "2026-12-30-waskommt", t: "Was kommt bis zum Gehalt?", d: "Alle festen Zahlungen der Reihe nach. Mit dem Kontostand dazu steht dort, was davon wirklich frei ist und ob das Geld reicht.", href: "#bdFix" },
    { id: "2026-12-30-kuendigen", t: "Abos kündigen", d: "Zu jedem Abo der offizielle Weg und ein Brief zum Kopieren. Wird trotz Kündigung abgebucht, meldet es die App. Oder Mia fragen: „Wie kündige ich Netflix?“", href: "#bdFix" },
    { id: "2026-12-30-rueckblick", t: "Rückblick: Woche, Monat, Quartal, Jahr", d: "Wohin das Geld geflossen ist, Ihre Geschäfte und die größten Ausgaben. Monat und Jahr gibt es auch zum Durchblättern.", act: "review" },
    { id: "2026-12-30-kacheln", t: "Depot als Kacheln", d: "Je größer die Kachel, desto mehr Geld steckt darin. Die Farbe zeigt den letzten Tag oder das Ergebnis seit dem Kauf.", href: "#portfolio" },
    { id: "2026-12-30-kategorien", t: "Eigene Kategorien, Namen und Steuer-Merker", d: "Kategorien selbst anlegen, Geschäfte umbenennen (gilt dann auch für neue Einträge) und Ausgaben für die Steuer markieren.", href: "#bdListe" },
    { id: "2026-12-30-kurszeit", t: "Oben steht, von wann die Kurse sind", d: "Statt „Live“ steht dort jetzt die Uhrzeit. Neue Kurse kommen an Börsentagen meist zweimal. Für Alarme auf die Minute nehmen Sie die App Ihres Brokers.", act: "status" },
    { id: "2026-12-30-fonds", t: "Fonds richtig einordnen", d: "Ein Welt-ETF ist langfristig jederzeit kaufbar, ein gehebelter Fonds ist nichts zum Halten. Das steht jetzt bei jedem Fonds, im Depot und bei Mia. Aktien, die nicht mehr gehandelt werden, sind aus Suche und Rangliste verschwunden.", href: "#aktie/SXR8.DE" },
    { id: "2026-12-30-traderepublic", t: "Trade Republic trägt sich selbst ein", d: "Ab 1. Jänner: Das iPhone sammelt die Mitteilungen, ein Tipp auf „Einlesen“ oder auf ein eigenes Symbol bucht alle Zahlungen nach Kategorien. Keine Anmeldung, kein Zugriff auf Ihr Konto.", act: "traderepublic" },
    { id: "2026-12-30-eintraege", t: "Einträge suchen, aufteilen, im Kalender sehen", d: "Suche über alle Monate mit Summe, Tage mit und ohne Ausgaben, Erstattungen, geteilte Rechnungen, Hinweise auf doppelte Abbuchungen und teurere Abos, dazu eine Excel-Datei.", href: "#bdListe" },
    { id: "2026-12-30-gruende", t: "Journal: Warum verkauft, und war es richtig?", d: "Trades stehen nach Monaten mit Firma, Haltedauer und Ergebnis. Grund antippen, Notiz schreiben, Zahlen berichtigen. Dazu sehen Sie, was der Kurs seit dem Verkauf gemacht hat.", href: "#journal" },
    { id: "2026-12-29-mitteilungen", t: "Einlesen statt tippen", d: "Mitteilungen Ihrer Bank oder der Kontoauszug werden zu fertigen Einträgen mit Geschäft und Kategorie. Gelesen wird nur auf Ihrem Gerät.", act: "import" },
    { id: "2026-12-29-ordnung", t: "Neue Ordnung: Start, Depot, Ideen, Geld", d: "Vier Bereiche statt sieben, „Mehr“ ist weg. Jede Aktie öffnet sich als eigene Seite, und „Zurück“ bringt Sie genau dorthin, wo Sie waren.", act: "guide" },
    { id: "2026-12-29-kaufideen", t: "Kaufideen: eine Liste statt zwei", d: "HotStuff und Swing-Planer sind zusammengelegt. Zu jeder Aktie steht dort, warum sie eine Idee ist, wie viel Geld passt und wo der Stop liegt.", href: "#ideen" },
    { id: "2026-12-29-frei", t: "Noch frei in diesem Monat", d: "Die Startseite zeigt, was im Haushalt übrig ist. Eine Ausgabe tippen Sie gleich dort ein: „45 Billa“.", href: "#budget" },
    { id: "2026-12-29-journal", t: "Journal und Steuer richtig in Euro", d: "Gewinne aus Dollar-Aktien zählen jetzt mit dem Wechselkurs vom Kauf- und vom Verkaufstag. Bisher wurden Dollar und Euro einfach zusammengezählt – Ihre Summen können sich deshalb ändern.", href: "#journal" },
    { id: "2026-12-29-lexikon", t: "Mia erklärt Begriffe und Steuern", d: "„Was ist ein ETF?“, „Wie hoch ist das KGV von Apple?“ oder „Was zahle ich an Steuern?“ – fragen genügt. Alle Begriffe stehen auch unter Wissen.", act: "mia" },
    { id: "2026-12-29-verkaufslinie", t: "Neue Verkaufsregel: die Verkaufslinie", d: "Der Stop bleibt, wo er beim Kauf lag. Verkauft wird, wenn der Kurs unter dem 200-Tage-Schnitt schließt. Im Test brachte das deutlich mehr als ein nachgezogener Stop.", href: "#portfolio" },
    { id: "2026-12-29-rechner", t: "Rechner: Was gehört mir, was bleibt mir?", d: "Nettovermögen auf einen Blick. Dazu Verkauf nach Steuer, Nachkauf, Dividenden, Kredit, Währung und „Kann ich mir das leisten?“.", href: "#rechner" },
    { id: "2026-12-29-schwankung", t: "Wie stark schwankt mein Depot?", d: "Ein schlechter Monat in Euro, welche Aktie am meisten Unruhe bringt und was ein Welt-ETF daran ändert.", href: "#pfVol" },
    { id: "2026-12-29-zeitmaschine", t: "Zeitmaschine", d: "Ihr Sparplan mit echten Börsenjahren seit 1871: der schlechteste, der mittlere und der beste Start.", href: "#zeitmaschine" },
    { id: "2026-12-29-mia-rechnet", t: "Mia rechnet mit", d: "„Wie viel sind 100 Dollar?“, „Was bleibt, wenn ich NVIDIA verkaufe?“ oder „Kredit 10.000 Euro, 5 Jahre“ – einfach fragen.", act: "mia" },
    { id: "2026-12-29-design", t: "Neues Design: hell, edel, übersichtlich", d: "Jede Seite zeigt zuerst das Wichtigste, alles Weitere klappt beim Antippen auf. Dunkle Farben oder alles offen: oben rechts in den Einstellungen.", href: "#einstellungen" },
    { id: "2026-12-29-mia", t: "Mia spricht mit Ihnen", d: "Sie sitzt in der Mitte der Leiste. Kurz tippen öffnet das Gespräch, lange drücken hört sofort zu: „45 Euro bei Billa“ oder „Alarm für Apple unter 180“.", act: "mia" },
    { id: "2026-12-29-einstieg", t: "Wann und mit wie viel einsteigen", d: "Bei jeder Aktie auf der Watchlist steht, ob Kauf, Limit oder Abwarten – mit Betrag. Sie riskieren höchstens 1 % des Depots je Kauf, änderbar bei Mia.", href: "#watchlist" },
    { id: "2026-12-29-haushalt", t: "Haushaltsbuch", d: "Einnahmen und Ausgaben eintragen oder Mia sagen. Sie sehen, wo mehr als üblich ausgegeben wird, dazu Limits, Sparziele und Fixkosten. Alles bleibt in Ihrem Browser.", href: "#budget" },
    { id: "2026-12-29-aktie", t: "Jede Aktie mit klarem Plan", d: "Oben steht, was zu tun ist, in Euro und passend für Trade Republic und Scalable. Darunter: wie weit der Kurs in 1 bis 12 Monaten meist läuft.", href: "#suchen" },
    { id: "2026-12-29-belege", t: "Mia belegt, was sie sagt", d: "Unter ihren Aussagen steht „Beleg“. Antippen zeigt Studie, Jahr und wie sicher das Ergebnis ist.", act: "mia" },
    { id: "2026-12-29-erinnerungen", t: "Erinnerungen", d: "„Freitag um 9 Miete zahlen“ genügt, getippt oder Mia gesagt. Für einen Alarm am iPhone gibt es die Kalender-Datei dazu.", href: "#erinnerungen" },
    { id: "2026-12-29-bots", t: "Bots ausgeblendet", d: "Trend-Bot und Copy-Trading laufen im Demokonto weiter, stehen aber nicht mehr in der App. Einblenden: Einstellungen → „Startseite und Bereiche“.", act: "layout" },
    { id: "2026-11-11-tr-import", t: "Import aus Trade Republic und Scalable", d: "Umsatzliste wählen, prüfen, übernehmen – beide Depots werden zusammengeführt. Die Datei bleibt auf dem Gerät.", href: "#pfImport" },
    { id: "2026-11-11-ohne-etoro", t: "Österreichische und europäische Aktien", d: "OMV, Post, Porr, Erste, Münchener Rück und viele mehr – mit deutschen Namen und Wiener Kürzeln zu finden.", href: "#suchen" },
    { id: "2026-11-11-konto", t: "Konto und App teilen", d: "App per Link teilen und mit Einladung anmelden; Ihre Daten sind dann auf allen Geräten gleich, Ende-zu-Ende verschlüsselt.", act: "account" },
    { id: "2026-11-11-datenstand", t: "Datenstand", d: "Der Punkt oben zeigt, ob alle Auswertungen aktuell sind. Antippen zeigt, wann jede zuletzt kam.", act: "status" },
    { id: "2026-11-11-alarme15", t: "Kursalarme und Stops aufs Handy", d: "Mit Handy-Meldungen (ntfy) an Börsentagen, ohne feste Uhrzeit; Ihre Kürzel bleiben dabei verschlüsselt.", href: "#pfPush" },
    { id: "2026-11-11-vermoegen", t: "Vermögen: langfristig anlegen", d: "Anlegerprofil, Musterportfolio aus breit gestreuten ETFs, Steuern in Österreich und die Forschung dazu – jeden Monat geprüft.", href: "#wProfil" },
    { id: "2026-11-11-sparplan", t: "Sparplan-Rechner", d: "Was aus einer monatlichen ETF-Rate wird – mit Kosten, 27,5 % KESt und Inflation.", href: "#sparplan" },
    { id: "2026-11-10-risk", t: "Verlust bis zum Ausstieg", d: "Wie viel Sie verlieren, wenn alle Stops und Verkaufslinien greifen, und welche Position zu groß ist.", href: "#pfRisk" },
    { id: "2026-11-10-search", t: "Schnellsuche", d: "Oben die Lupe (am Computer Strg+K): auf jeder Seite eine Aktie suchen.", act: "search" },
  ];
  if (NEW_USER) store.set(SEEN, NEW[0].id);
  const unseen = () => { const s = store.get(SEEN, ""); const i = NEW.findIndex(n => n.id === s); return i < 0 ? NEW : NEW.slice(0, i); };
  const item = n => `<li>${n.href ? `<a href="${n.href}">` : n.act ? `<button type="button" class="link-btn" data-wn-act="${n.act}">` : "<span>"}<b>${esc(n.t)}</b>${n.href ? " →" : ""}${n.href ? "</a>" : n.act ? "</button>" : "</span>"}<span class="wn-d">${esc(n.d)}</span></li>`;
  function card() {
    const fresh = unseen().slice(0, 10);   // wer lange nicht „Gelesen“ getippt hat, sieht nur das Neueste
    if (!fresh.length) return "";
    // die drei neuesten offen, der Rest aufklappbar
    const top = fresh.slice(0, 3), more = fresh.slice(3);
    return `<article class="card whatsnew" data-section="Neu" data-fold="neu"><div class="card-head"><h2 class="card-title">Neu in RojkoMoney</h2><span class="muted small">${fresh.length} ${fresh.length === 1 ? "Neuerung" : "Neuerungen"}</span><button type="button" class="btn ghost small-btn" data-wn-done>Gelesen</button></div>
      <ul class="wn-list">${top.map(item).join("")}</ul>
      ${more.length ? `<details class="more" data-keep="neuMore"><summary>${more.length} weitere neue Funktionen</summary><ul class="wn-list">${more.map(item).join("")}</ul></details>` : ""}
    </article>`;
  }
  // Einstellungen: alle Einträge
  const all = () => `<article class="card whatsnew" id="neues" data-section="Neuerungen" data-fold="neues"><div class="card-head"><h2 class="card-title">Neu in RojkoMoney</h2><span class="muted small">alle Neuerungen</span></div><ul class="wn-list">${NEW.map(item).join("")}</ul></article>`;
  document.addEventListener("click", e => {
    if (e.target.closest("[data-wn-done]")) {
      store.set(SEEN, NEW[0].id);
      const c = e.target.closest(".whatsnew");
      if (c) c.remove();
      toast("Neu in RojkoMoney", "Gelesen. Die ganze Liste steht in den Einstellungen.", 3500);
      return;
    }
    const a = e.target.closest("[data-wn-act]");
    if (a && a.dataset.wnAct === "layout" && window.DTD.layout) return window.DTD.layout.open();
    if (a && a.dataset.wnAct === "status" && window.DTD.openDataStatus) return window.DTD.openDataStatus();
    if (a && a.dataset.wnAct === "account" && window.DTD.openAccount) return window.DTD.openAccount();
    if (a && a.dataset.wnAct === "guide" && window.DTD.showGuide) return window.DTD.showGuide();
    if (a && a.dataset.wnAct === "plan" && window.DTD.budgetSetup) return window.DTD.budgetSetup.open();
    if (a && a.dataset.wnAct === "review" && window.DTD.budget) {   // die Karte gibt es erst ab drei Einträgen
      const few = window.DTD.budget.list().length < 3;
      location.hash = few ? "budget" : "bdMonate";
      return few ? toast("Noch zu wenig Einträge", "Den Rückblick gibt es ab drei Einträgen im Haushaltsbuch.", 4000) : undefined;
    }
    if (a && a.dataset.wnAct === "import" && window.DTD.budgetImport) return window.DTD.budgetImport.open();
    if (a && a.dataset.wnAct === "traderepublic") return window.DTD.budgetAuto.setup();
    if (a && a.dataset.wnAct === "mia" && window.DTD.openMia) return window.DTD.openMia();
    if (a && a.dataset.wnAct === "search") {
      const box = document.querySelector(".qs"), input = document.getElementById("qsInput");
      if (box) box.classList.add("open");
      if (input) setTimeout(() => input.focus(), 30);
    }
  });
  window.DTD.whatsNewCard = card;
  window.DTD.whatsNewAll = all;
})();

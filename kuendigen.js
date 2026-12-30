// ---------- Haushaltsbuch: Abo oder Vertrag kündigen ----------
// Zu jeder regelmäßigen Zahlung der kürzeste offizielle Weg, ein Brief zum Kopieren und das Vertragsende zum Merken. Ab diesem Tag bucht
// die App nichts mehr und meldet unter „Das fällt auf“, wenn trotzdem abgebucht wurde (budget.js, checks). Die App kündigt nicht selbst und
// schickt nichts ab: Was im Brief ergänzt wird, bleibt im Fenster und wird nirgends gespeichert. Wege und Fristen: Stand Dezember 2026,
// Quellen sind die verlinkten Seiten. Allgemeine Information, keine Rechtsberatung.
(() => {
  const B = window.DTD.budget;
  const eur = (v, d = 0) => `${fmt(v, d)}\u00a0€`, cent = v => eur(v, v % 1 ? 2 : 0), day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("de-AT", { day: "numeric", month: "long", ...(iso.slice(0, 4) === B.today().slice(0, 4) ? {} : { year: "numeric" }) });
  const link = (u, t, cls = "") => `<a${cls ? ` class="${cls}"` : ""} href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`;
  const STORE = "Über den App Store gebucht? Dann am iPhone: „Einstellungen“, oben Ihr Name, „Abonnements“.";
  const MONTH = "Kündigungsfrist: ein Monat. Innerhalb der Mindestlaufzeit zahlen Sie meist bis zu deren Ende.";
  // re = Name in den Fixkosten (ohne Umlaute, klein), u = offizielle Seite, how = Schritte, w = Frist oder Hinweis
  const P = [
    { re: /netflix/, n: "Netflix", u: "https://help.netflix.com/de/node/407", how: ["Konto öffnen und „Mitgliedschaft verwalten“ wählen", "„Kündigen“, dann „Kündigung abschließen“"], w: "Pausieren geht auch. Über Sky oder Telekom gebucht? Dann dort kündigen." },
    { re: /spotify/, n: "Spotify", u: "https://support.spotify.com/at/article/how-to-cancel-your-subscription/", how: ["Im Browser spotify.com/account öffnen", "Bei „Dein Abo“ auf „Abo ändern“, dann Premium kündigen"], w: "Premium läuft bis zum nächsten Abrechnungstag." },
    { re: /disney/, n: "Disney+", u: "https://help.disneyplus.com/de/article/disneyplus-de-at-manage-subscription", how: ["Im Browser anmelden und das Konto öffnen", "Abo auswählen, „Kündigen“ und bestätigen"], w: "Gilt bis zum Ende des bezahlten Zeitraums. Über einen Partner gebucht? Dann dort kündigen." },
    { re: /amazon prime|prime video|amzn prime/, n: "Amazon Prime", u: "https://www.amazon.de/gp/help/customer/display.html?nodeId=GTJQ7QZY7QL2HK4Y", how: ["Im Konto „Prime-Mitgliedschaft verwalten“ öffnen", "„Aktualisieren, kündigen und mehr“, dann beenden"], w: "Pausieren geht auch." },
    { re: /youtube/, n: "YouTube Premium", u: "https://support.google.com/youtube/answer/6308278?hl=de", how: ["Die Hilfeseite öffnen, sie führt zu Ihren Mitgliedschaften", "Mitgliedschaft beenden und bestätigen"], w: STORE },
    { re: /google one/, n: "Google One", u: "https://support.google.com/googleone/answer/9056360?hl=de", how: ["Die Hilfeseite öffnen, sie führt zu den Einstellungen", "Mitgliedschaft kündigen und bestätigen"], w: STORE },
    { re: /google( play)?( |$)/, n: "Google Play", u: "https://support.google.com/googleplay/answer/7018481?hl=de", how: ["Google Play öffnen und die eigenen Abos aufrufen", "Abo auswählen und kündigen"], w: "Die App zu löschen beendet das Abo nicht." },
    { re: /apple|icloud|itunes/, n: "Apple", u: "https://support.apple.com/en-us/118428", how: ["iPhone „Einstellungen“ öffnen, oben auf Ihren Namen", "„Abonnements“, Abo auswählen, „Abo kündigen“"], w: "Probezeiten mindestens 24 Stunden vor dem Ende kündigen." },
    { re: /dazn/, n: "DAZN", u: "https://www.dazn.com/help/articles/how-do-i-cancel-my-subscription", how: ["„Mein Account“ öffnen", "Abo kündigen und bestätigen"], w: "Monatsabo: 30 Tage Frist. Jahresabo: zum Ende der Laufzeit." },
    { re: /sky x/, n: "Sky X", u: "https://skyx.sky.at/agb", how: ["Im Kundenbereich anmelden", "Abo kündigen"], w: "Gilt bis zum Ende des Abrechnungszeitraums." },
    { re: /(^| )sky( |$)/, n: "Sky", u: "https://www.sky.at/hilfecenter/vertrag/sky-abo-kuendigen-1000118", how: ["Anrufen: 01 49 166 200, Montag bis Samstag 8 bis 20 Uhr", "Oder im Chat auf sky.at kündigen"], w: "Zum Ende der Vertragslaufzeit." },
    { re: /hbo|^max$|max\.com/, n: "HBO Max", u: "https://help.hbomax.com/cancel", how: ["Im Browser hbomax.com/subscription öffnen", "„Dein Abonnement kündigen“"], w: "Mindestens 24 Stunden vor der nächsten Abbuchung." },
    { re: /chatgpt|openai/, n: "ChatGPT", u: "https://help.openai.com/en/articles/7232927-canceling-your-chatgpt-subscription", how: ["Einstellungen öffnen, dann „Billing“", "„Cancel plan“"], w: `Mindestens 24 Stunden vor der nächsten Abbuchung. ${STORE}` },
    { re: /claude|anthropic/, n: "Claude", u: "https://support.claude.com/en/articles/8325617-cancel-your-pro-max-or-ultra-subscription", how: ["Einstellungen öffnen, dann „Billing“", "„Cancel“ und bestätigen"], w: STORE },
    { re: /adobe/, n: "Adobe", u: "https://helpx.adobe.com/account/individual/subscriptions-and-plans/renewals-and-cancellations/cancel-adobe-subscription.html", how: ["account.adobe.com/plans öffnen", "„Abo verwalten“, dann „Abo kündigen“"], w: "Beim Jahresabo können bei vorzeitigem Ende Kosten anfallen, sie stehen vor dem Bestätigen da." },
    { re: /game pass|xbox/, n: "Xbox Game Pass", u: "https://support.xbox.com/en-US/help/subscriptions-billing/manage-subscriptions/cancel-recurring-billing-or-subscription", how: ["account.microsoft.com/services öffnen", "„Verwalten“, dann kündigen"], w: "" },
    { re: /microsoft|office 365/, n: "Microsoft 365", u: "https://support.microsoft.com/de-de/accounts-billing/subscriptions/turn-recurring-billing-on-or-off-for-a-microsoft-subscription", how: ["account.microsoft.com/services öffnen", "„Verwalten“, dann „Wiederkehrende Abrechnung deaktivieren“"], w: "Das Abo läuft bis zum Ende des bezahlten Zeitraums." },
    { re: /playstation|ps plus/, n: "PlayStation Plus", u: "https://www.playstation.com/en-us/support/subscriptions/cancel-playstation-plus/", how: ["„Kontoverwaltung“, dann „Abonnement“", "„Abonnement kündigen“"], w: "Vorteile bleiben bis zum Ende des bezahlten Zeitraums." },
    { re: /nintendo/, n: "Nintendo Switch Online", u: "https://www.nintendo.com/de-de/Support/Fehlersuche/Anpassen-oder-Deaktivieren-der-automatischen-Verlangerung-von-Nintendo-Switch-Online-1434298.html", how: ["Im Nintendo eShop auf das eigene Symbol, „Nintendo Switch Online“", "„Automatische Verlängerungen deaktivieren“"], w: "Mindestens 48 Stunden vor der Verlängerung." },
    { re: /audible/, n: "Audible", u: "https://www.audible.de/help/article/cancel-membership", how: ["Guthaben vorher einlösen", "Im Konto die Mitgliedschaft kündigen"], w: "Pausieren geht bis zu 90 Tage." },
    { re: /magenta|t-?mobile/, n: "Magenta", k: "tel", u: "https://www.magenta.at/hilfe-service/services/kontaktformular/onlinekuendigen", how: ["Online-Formular öffnen und ausfüllen", "Bestätigung mit dem Enddatum aufheben"], w: MONTH },
    { re: /(^| )a1( |$)|a1 telekom/, n: "A1", k: "tel", u: "https://www.a1.net/kuendigen", how: ["Seite öffnen, im Chat „Kündigung online eintragen“", "Oder anrufen, Bestätigung aufheben"], w: MONTH },
    { re: /(^| )drei( |$)|hutchison/, n: "Drei", k: "tel", u: "https://www.drei.at/de/hilfe/vertrag/kuendigung/wie-lange-ist-kuendigungsfrist.html", how: ["Die Hilfeseite öffnen, dort steht der Weg für Ihren Tarif", "Bestätigung mit dem Enddatum aufheben"], w: MONTH },
    { re: /spusu/, n: "spusu", k: "tel", u: "https://www.spusu.at/files?f=K%C3%BCndigungsformular.pdf", how: ["Formular herunterladen, ausfüllen und schicken", "Bestätigung aufheben"], w: "Zum Ende der Abrechnungsperiode." },
    { re: /yesss/, n: "yesss!", k: "tel", u: "https://www.yesss.at/fragen/tarif-verwalten", how: ["Brief kopieren, unterschreiben und schicken", "Bestätigung aufheben"], w: "Kündigungsfrist: ein Monat." },
    { re: /(^| )hot( |$)|hofer telekom/, n: "HoT", k: "tel", u: "https://www.hot.at/fragen-antworten/", how: ["In der HoT App das Tarifpaket deaktivieren", "Automatisches Aufladen ausschalten"], w: "Ein Brief ist nicht nötig." },
    { re: /fitinn/, n: "FITINN", k: "fit", u: "https://fitinn.at/faq/", how: ["Im Studio oder unter myFITINN kündigen", "Bestätigung aufheben"], w: "Mindestens zwölf Monate, danach mit einem Monat Frist zum Monatsende." },
    { re: /mcfit/, n: "McFIT", k: "fit", u: "https://www.mcfit.com/at/mitgliedschaft", how: ["Mitgliedschaft im Kundenbereich oder im Studio kündigen", "Bestätigung aufheben"], w: "52 Wochen Laufzeit mit vier Wochen Frist, der Flex-Tarif monatlich." },
    { re: /klimaticket/, n: "KlimaTicket Ö", u: "https://www.klimaticket.at/wp-content/uploads/2024/01/formular-kuendigung-klimaticket.pdf", how: ["Formular ausfüllen und schicken", "Karte zurückgeben"], w: "Vorzeitig ab dem siebten Monat, dann wird ein Monatsbetrag als Gebühr verrechnet." },
    { re: /(^| )(orf|obs|gis)( |$)|orf-?beitrag/, n: "ORF-Beitrag", k: "orf", u: "https://www.oesterreich.gv.at/de/themen/hilfe_und_finanzielle_unterstuetzung_erhalten/3/Seite.1693900", how: ["Prüfen, ob eine Befreiung möglich ist", "Antrag stellen"], w: "Möglich zum Beispiel bei Arbeitslosengeld, Pflegegeld, Studienbeihilfe oder Lehre, wenn das Haushaltseinkommen netto höchstens 1.465,40 € beträgt (zu zweit 2.311,81 €, Stand 2026)." },
    { re: /versicher|uniqa|allianz|generali|helvetia|wiener stadt|donau vers|grawe|merkur vers|ergo( |$)/, n: "", k: "ins", u: "https://www.konsumentenfragen.at/konsumentenfragen/Versicherung/Versicherung_Allgemeines/Beendigung_des_Versicherungsvertrags.html", how: ["In der Polizze nachsehen, wann der Vertrag endet", "Brief kopieren, unterschreiben und schicken"], w: "Verträge über mehr als drei Jahre können Sie zum Ende des dritten und jedes weiteren Jahres kündigen, schriftlich und mit einem Monat Frist. Bei Lebensversicherungen gilt das nicht." },
    { re: /strom|(^| )gas( |$)|energie|verbund|(^| )evn( |$)|kelag|tiwag|linz ag|salzburg ag/, n: "", k: "kwh", u: "https://www.e-control.at/marktteilnehmer/gas/lieferantenwechsel/ablauf", how: ["Neuen Tarif suchen und dort anmelden", "Nicht selbst kündigen: Das erledigt der neue Lieferant mit Ihrer Vollmacht"], w: "Strom und Gas fließen beim Wechsel ohne Unterbrechung weiter." },
  ];
  const FIT = /fitness|gym|clever ?fit|john harris|studio/, TEL = /handy|mobilfunk|internet|telekom|festnetz/, NO = /miete|kredit|leasing|unterhalt|alimente|kindergarten|schule|steuer|finanzamt|betriebskosten|taschengeld/;
  // Neutrale Rechner, keine Vermittler
  const TARIF = { kwh: ["Strom und Gas", "https://www.e-control.at/en/tarifkalkulator", "E-Control"], tel: ["Handytarif", "https://www.arbeiterkammer.at/service/rechner/AK-Handytarif-Rechner_Finden_Sie_den_guenstigsten_Handy.html", "Arbeiterkammer"], net: ["Internet", "https://www.arbeiterkammer.at/service/rechner/AK_Internettarif-Rechner.html", "Arbeiterkammer"], bank: ["Girokonto", "https://www.bankenrechner.at/", "Arbeiterkammer"] };
  function find(name) {
    const low = B.fold(name), p = P.find(x => x.re.test(low));
    return p ? { ...p, n: p.n || name } : { n: name, k: FIT.test(low) ? "fit" : TEL.test(low) ? "tel" : "", u: "", how: ["Im Kundenkonto nach „Abo“, „Vertrag“ oder „Kündigen“ suchen", "Nichts gefunden? Den Brief kopieren und schicken", "Bestätigung mit dem Enddatum aufheben"], w: FIT.test(low) || TEL.test(low) ? "" : STORE };
  }
  const known = name => P.some(x => x.re.test(B.fold(name))), can = f => f.t === "out" && f.c !== "save" && !NO.test(B.fold(f.n));
  const letter = n => `[Vor- und Nachname]\n[Adresse]\n\n[Ort], ${new Date().toLocaleDateString("de-AT", { day: "numeric", month: "long", year: "numeric" })}\n\nKündigung: ${n}, Kundennummer [Nummer]\n\nSehr geehrte Damen und Herren,\n\nich kündige meinen Vertrag zum nächstmöglichen Zeitpunkt. Bitte bestätigen Sie mir die Kündigung und das genaue Ende des Vertrags schriftlich.\n\nMit dem Ende des Vertrags widerrufe ich auch den Einzug von meinem Konto.\n\nMit freundlichen Grüßen\n[Vor- und Nachname]`;

  // ---------- Fenster ----------
  function rights(p) {
    const l = [];
    if (p.k === "fit") l.push(`Verträge ohne Ende oder über mehr als ein Jahr lassen sich oft mit zwei Monaten Frist zum Ende des ersten Jahres kündigen, danach zum Ende jedes halben Jahres (${link("https://ris.bka.gv.at/NormDokument.wxe?Abfrage=Bundesnormen&Anlage=&Artikel=&Gesetzesnummer=10002462&Paragraf=15&Uebergangsrecht=", "§ 15 Konsumentenschutzgesetz")}). Ob das auf Ihren Vertrag zutrifft, sagt die Arbeiterkammer.`);
    if (p.k === "tel") l.push(`Die Mindestlaufzeit darf höchstens 24 Monate betragen, danach gilt ein Monat Frist (${link("https://www.rtr.at/TKP/was_wir_tun/telekommunikation/konsumentenservice/information/informationen_fuer_konsumenten/TKKS_Vertraege.de.html", "RTR")}).`);
    l.push(`Gerade erst online abgeschlossen? In den ersten 14 Tagen können Sie meist widerrufen. Seit 1. Oktober 2026 muss es dafür einen Knopf „Vertrag widerrufen“ geben (${link("https://www.wko.at/internetrecht/e-commerce-widerrufsbutton-webshop", "WKO")}).`);
    l.push(`Trotz Kündigung abgebucht? Eine Lastschrift lässt sich bei der Bank acht Wochen lang ohne Begründung zurückholen (${link("https://www.oenb.at/themen/ueberweisungen-und-zahlungen/wiederkehrende-zahlungen.html", "OeNB")}). Was laut Vertrag offen ist, bleibt aber zu zahlen.`);
    return `<ul class="kd-ul">${l.map(x => `<li>${x}</li>`).join("")}</ul><p class="hint">Allgemeine Information, keine Rechtsberatung. Musterbriefe und Hilfe: ${link("https://wien.arbeiterkammer.at/service/musterbriefe/index.html", "Arbeiterkammer")}.</p>`;
  }
  const tarif = p => { const l = p.k === "tel" ? [TARIF.tel, TARIF.net] : p.k === "kwh" ? [TARIF.kwh] : []; return l.length ? `<p>Vorher vergleichen, neutral und kostenlos: ${l.map(([n, u, w]) => `${link(u, n)} (${w})`).join(", ")}.</p>` : ""; };
  // f = Eintrag in den Fixkosten; ohne ihn (Mia, „Wie kündige ich …?“) nur Weg, Erinnerung, Brief und Rechte
  function html(f, n = "") {
    const name = f ? f.n || B.label(f.t, f.c) : n, p = find(name), first = p.k === "kwh" ? "Tarif wechseln" : "So geht es", soon = B.plusDays(B.today(), 1), ask = f ? B.plusDays(f.next, -7) : B.plusDays(B.today(), 7);
    return `<div class="kd">${f ? `<p class="kd-sum"><b class="num">${cent(f.a)}</b> ${esc(B.EVERY[f.every])}, das sind <b class="num">${eur((f.monthly || f.a / f.every) * 12)}</b> im Jahr.</p>` : ""}
      ${tarif(p)}<h3>${first}</h3><ol class="steps">${p.how.map(s => `<li>${s}</li>`).join("")}</ol>
      ${p.u ? `<div class="btn-row">${link(p.u, p.k === "orf" ? "Voraussetzungen ansehen" : "Offizielle Seite öffnen", "btn")}</div>` : ""}
      <p class="hint">${p.w ? `${p.w} ` : ""}${p.u ? "Der Weg kann sich ändern, es gilt, was dort steht." : ""}</p>
      ${p.k === "orf" ? "" : `${f ? `<form class="kd-to" data-kd-to="${esc(f.id)}"><h3>${f.to ? "Gekündigt" : "Schon gekündigt?"}</h3><p class="small muted">Vertragsende merken: Ab diesem Tag wird nichts mehr eingeplant. Kommt trotzdem eine Abbuchung, meldet es die App.</p><div class="bd-pay"><label>Läuft bis<input type="date" value="${f.to || f.next}" min="${B.plusDays(B.today(), -60)}" required></label><button type="submit" class="btn">Merken</button></div>${f.to ? `<button type="button" class="link-btn" data-kd="back:${esc(f.id)}">Doch nicht gekündigt</button>` : ""}</form>` : ""}
      ${f && f.to ? "" : `<form class="kd-rem" data-kd-rem="${esc(name)}"><div class="bd-pay"><label>Erst später? Erinnern am<input type="date" value="${ask > B.today() ? ask : soon}" min="${B.today()}" required></label><button type="submit" class="btn ghost">Erinnern</button></div></form>`}`}
      <details class="w-ev acc"${!p.u ? " open" : ""}><summary><span class="w-ev-title">Brief zum Kopieren<small class="muted">Name, Adresse und Kundennummer selbst ergänzen</small></span></summary><textarea class="kd-letter" rows="13" aria-label="Kündigungsschreiben">${esc(letter(name))}</textarea><div class="btn-row"><button type="button" class="btn ghost" data-kd="copy">Kopieren</button></div></details>
      <details class="w-ev acc"><summary><span class="w-ev-title">Ihre Rechte<small class="muted">Fristen, Widerruf, Geld zurückholen</small></span></summary>${rights(p)}</details></div>`;
  }
  function open(id) {
    const f = B.fixed(true).find(x => x.id === id);
    if (f) openDrawer(`${f.n || B.label(f.t, f.c)} ${find(f.n).k === "kwh" ? "wechseln" : "kündigen"}`, html(f));
  }
  const openName = n => openDrawer(`${find(n).n} ${find(n).k === "kwh" ? "wechseln" : "kündigen"}`, html(null, find(n).n));
  // Unten in der Liste aller Fixkosten: neutrale Rechner
  const compare = () => `<details class="scr-more" data-keep="kdTarif"><summary>Tarife vergleichen</summary><p>Diese Rechner sind kostenlos und verdienen nichts am Abschluss:</p><ul class="kd-ul">${Object.values(TARIF).map(([n, u, w]) => `<li>${link(u, n)}, ${w}</li>`).join("")}</ul></details>`;

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-kd]");
    if (!b) return;
    const [a, x] = b.dataset.kd.split(":");
    if (a === "open") return open(x);
    if (a === "name") return openName(b.dataset.kd.slice(5));
    if (a === "back") { if (B.updateFix(x, { to: "" })) { closeDrawer(); toast("Läuft weiter", "Die Zahlung wird wieder am Fälligkeitstag gebucht.", 3000); } return; }
    if (a === "copy") {
      const t = document.querySelector("#drawerBody .kd-letter"), done = () => toast("Kopiert", "In eine E-Mail oder einen Brief einfügen und die Klammern ausfüllen.", 4000);
      const hand = () => { t.focus(); t.select(); try { if (document.execCommand("copy")) done(); } catch { /* der Text ist markiert und lässt sich von Hand kopieren */ } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(done, hand); else hand();
    }
  });
  document.addEventListener("submit", e => {
    const f = e.target, id = f.dataset && f.dataset.kdTo, r = f.dataset && f.dataset.kdRem;
    if (!id && r === undefined) return;
    e.preventDefault();
    const v = f.querySelector("input").value;
    if (!v) return;
    if (id) { const n = B.updateFix(id, { to: v }); if (!n) return toast("Nicht gespeichert", "Dieses Datum passt nicht.", 3000); closeDrawer(); toast("Gekündigt vermerkt", `${n.n || B.label(n.t, n.c)} läuft bis ${day(v)}. Danach wird nichts mehr eingeplant.`, 4500); return; }
    if (window.DTD.reminders.add({ t: `${r} kündigen`, d: v })) { closeDrawer(); toast("Erinnerung gemerkt", `${r} kündigen, am ${day(v)}`, 3500); }
  });
  window.DTD.kuendigen = { find, known, can, open, compare };
})();

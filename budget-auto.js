// ---------- Trade Republic: Mitteilungen ohne Nachfrage ins Haushaltsbuch ----------
// Das iPhone schreibt die Mitteilungen von Trade Republic selbst in die Datei TradeRepublic.txt (App „Kurzbefehle“, Anleitung unten). Heißt
// eine gewählte Datei so, trägt die App alle neuen Zahlungen sofort ein und zeigt danach, was sie eingetragen hat. Gelesen wird nur diese
// Datei und nur auf diesem Gerät: keine Anmeldung, kein Zugriff auf Konto oder Depot, nichts wird hochgeladen. Eine Webseite darf fremde
// Mitteilungen und Dateien nicht ohne einen Tipp lesen, das sperrt Apple – darum der Knopf „Einlesen“. Bequemer geht es im Browser mit einem
// Symbol: Ein zweiter Kurzbefehl öffnet die App und gibt ihr den Text gleich mit (Adresse #einlesen=…). Nie von selbst übernommen werden
// ausgeführte Orders und Texte, die vielleicht keine Zahlung sind; Umbuchungen zwischen eigenen Konten zählen nicht. Vor dem Starttag (dtd-notice,
// auto.from) wird nichts eingetragen. Die Datei darf beliebig oft gelesen werden, jede Zahlung zählt einmal, und alles lässt sich zurücknehmen.
(() => {
  const B = window.DTD.budget, N = window.DTD.notices, I = window.DTD.budgetImport, APP = "trade republic", FILE = "TradeRepublic.txt", FIRST = "2027-01-01";
  const { eur, words, day, total, price } = I, KEEP = 400;   // älter als rund 13 Monate: So weit zurück reicht auch das Gedächtnis der Prüfwerte
  const mine = name => /^trade[\s_-]*republic/i.test(String(name || ""));
  const start = () => N.info().auto.from || (B.today() < FIRST ? FIRST : `${B.thisMonth()}-01`);
  const long = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("de-AT", { day: "numeric", month: "long", ...(iso.slice(0, 4) === B.today().slice(0, 4) || iso === FIRST ? {} : { year: "numeric" }) });
  const live = () => { const a = N.info().auto; return a.on && B.today() >= a.from; };
  const since = () => N.daysSince(N.info().auto.at);
  // Stand in ein paar Worten
  function state() {
    const a = N.info().auto, d = since();
    if (!a.on) return "";
    if (!live()) return `startet am ${long(a.from)}`;
    return d === null ? "bereit, noch nichts eingelesen" : d === 0 ? `heute eingelesen${a.n ? `, ${words(a.n, "Zahlung", "Zahlungen")}` : ""}` : d === 1 ? "gestern eingelesen" : `vor ${d} Tagen eingelesen`;
  }
  // Eine Zeile in der Karte „Eintragen“; auf der Startseite nur, wenn etwas zu tun ist
  function line() {
    const on = N.info().auto.on, go = live();
    return `<div class="ba-line"><button type="button" class="ba-name" data-ba="setup"><b>Trade Republic</b><small>${on ? esc(state()) : "Zahlungen von selbst eintragen lassen"}</small></button><button type="button" class="btn ghost" data-ba="${go ? "file" : "setup"}">${go ? "Einlesen" : on ? "Ansehen" : "Einrichten"}</button></div>`;
  }
  const due = () => live() && since() !== 0;

  // ---------- Symbol am Home-Bildschirm: Der Kurzbefehl öffnet …/#einlesen=Schlüssel;Text ----------
  // Was hinter dem # steht, schickt kein Browser an einen Server, und hier verschwindet es sofort aus der Adresse. Den Schlüssel kennen nur
  // dieser Browser und der Kurzbefehl: Ohne ihn könnte jede fremde Seite mit einem Link Zahlungen eintragen.
  const LONG = 60000;   // Adressen mit mehr als etwa 80.000 Zeichen gelten in Safari als unsicher; vorher kommt ein Hinweis
  function secret() {
    let k = N.info().auto.key;
    if (!k) N.setAuto({ key: k = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("") });
    return k;
  }
  const address = () => `${location.origin}${location.pathname}#einlesen=${secret()};`;
  function fromAddress(hash) {
    const m = /^#einlesen=([a-z0-9]*)(?:;|%3B)?([\s\S]*)$/i.exec(hash || "");
    if (!m) return null;
    let text = m[2];
    for (let i = 0; i < 2 && /%[0-9a-f]{2}/i.test(text); i++) { try { text = decodeURIComponent(text); } catch { break; } }   // auch doppelt codiert
    return { key: m[1], text: text.trim(), long: hash.length > LONG };
  }
  async function arrive(P) {
    const key = N.info().auto.key, say = html => openDrawer("Trade Republic", `${html}<div class="btn-row"><button type="button" class="btn" data-ba="setup">Einrichten</button><button type="button" class="btn ghost" data-ba="close">Schließen</button></div>`);
    if (!key || P.key !== key) return say("<p><b>Nichts eingetragen.</b> Dieser Kurzbefehl passt nicht zu diesem Browser. Safari und die App vom Home-Bildschirm speichern getrennt, vielleicht liegt Ihr Haushaltsbuch dort.</p><p>Liegt es hier, holen Sie unter „Einrichten“ die passende Adresse für den Kurzbefehl.</p>");
    if (!P.text) return toast("Trade Republic", "Noch keine Mitteilung in der Datei.", 4000);
    if (mine(P.text) && !/[;\n]/.test(P.text)) return say("<p><b>Nichts eingetragen.</b> Angekommen ist nur der Name der Datei, nicht ihr Text. Im Kurzbefehl vor „URL codieren“ eine Aktion einsetzen, die den Text aus der Datei holt (nach „Text aus“ suchen).</p>");
    await take(P.text, { link: true, long: P.long });
  }

  // ---------- Eintragen ----------
  // job: der letzte Lauf, solange sein Fenster offen ist
  let job = null;
  async function take(text, { link = false, long = false } = {}) {
    await I.needs(text, APP);
    const from = start(), last = N.info().auto.at.slice(0, 10), limit = new Date(Date.now() - KEEP * 864e5).toISOString().slice(0, 10);
    const R = I.notes(text, B.list(), { app: APP, from: from > limit ? from : limit }), put = R.list.filter(e => !e.own && !e.mine && !e.vague), fresh = x => !last || x.d >= last || !!x.loose;
    const E = I.enter(put.map(e => B.withCat(e, B.valOf(e)))), hs = [...R.hit, ...put.map(e => e.h)], ids = new Set(E.ids);
    N.setAuto({ on: true, from, n: E.n });
    N.remember(hs, true);
    job = { from, link, long, first: !last, ids: E.ids, taken: E.taken, hs, back: [E.undo], known: R.skip.known, orders: R.orders, entry: null, asked: new Set(B.list().filter(e => ids.has(e.id) && e.q).map(e => e.id)), say: new Map(put.map(e => [e.h, e.text])),
      unsure: R.list.filter(e => e.vague && !e.own && !e.mine), left: [...R.list.filter(e => e.own || e.mine).map(e => ({ ...e, skip: e.mine ? "mine" : "own" })), ...R.left].filter(fresh).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)).slice(0, 60) };
    if (E.n) stack(E.n);
    window.dispatchEvent(new CustomEvent("dtd:budget", { detail: { imported: E.n } }));
    if (E.n || job.unsure.length || job.orders.length || has("early") || has("empty") || (job.first && !job.known) || long) return show();
    job = null;
    toast("Trade Republic", "Nichts Neues seit dem letzten Einlesen.", 4000);
  }
  const has = k => job.left.filter(x => x.skip === k).length;
  // Rückgängig nimmt den ganzen Lauf zurück, auch was im Fenster noch dazukam. Beim Symbol bleibt Zurückgenommenes draußen, sonst stünde
  // es beim nächsten Öffnen von selbst wieder da; wer eine Datei wählt, will sie noch einmal lesen.
  function stack(n) {
    if (job.entry) { job.entry.n += n; return; }
    const j = job;
    I.push(j.entry = { n, o: 0, undo() { j.back.slice().reverse().forEach(f => f()); if (!j.link) N.forget(j.hs); N.setAuto({ n: 0 }); } });
  }
  // „Eintragen“ bei Unsicherem oder „Doch eintragen“ bei Ausgelassenem: ohne Kategorie, sie wird gleich darunter gewählt
  function yes(h) {
    const x = job.unsure.find(e => e.h === h) || job.left.find(e => e.h === h);
    if (!x) return;
    const E = I.enter([B.withCat(x, x.skip ? "" : B.valOf(x))]);
    job.unsure = job.unsure.filter(e => e !== x); job.left = job.left.filter(e => e !== x);
    job.ids.push(...E.ids); job.back.push(E.undo); job.hs.push(h); job.say.set(h, x.text);
    B.list().filter(e => E.ids.includes(e.id) && e.q).forEach(e => job.asked.add(e.id));
    N.remember([h], true);
    stack(E.n);
    window.dispatchEvent(new CustomEvent("dtd:budget", { detail: { imported: E.n } }));
    paint();
  }
  const drop = l => { N.remember(l.map(e => e.h), true); job.hs.push(...l.map(e => e.h)); };

  // ---------- Fenster: was eingetragen wurde ----------
  const pick = (g, open) => `<select data-ba-cat="${g.l.map(e => e.id).join(",")}" aria-label="Kategorie für ${esc(g.n)}"${open && !g.v ? ' class="ask"' : ""}>${B.options(g.plus, g.v, true)}</select>`;
  function row(g, open) {
    const say = open && job && g.l.length === 1 ? job.say.get(g.l[0].h) : "";
    return `<li><span class="bi-w"><b>${esc(g.n)}</b><small class="muted">${g.l.length > 1 ? `${words(g.l.length, "Buchung", "Buchungen")}, ` : `${esc(day(g.l[0].d))}, `}${total(g)}</small>${say ? `<small class="muted bi-src">${esc(say.slice(0, 110))}</small>` : ""}</span>${pick(g, open)}</li>`;
  }
  const maybe = x => `<li><span class="bi-w"><b>${esc(day(x.d))}, ${x.t === "in" || x.r ? "+" : "−"}${eur(x.a, 2)}</b><small class="muted bi-src">${esc(x.text.slice(0, 140))}</small></span><span class="btn-row"><button type="button" class="btn ghost" data-ba="yes:${x.h}">Eintragen</button><button type="button" class="link-btn" data-ba="no:${x.h}">Weglassen</button></span></li>`;
  const gone = x => `<li><b>${esc(N.WHY[x.skip])}</b><span class="muted small">${esc(day(x.d))}: ${esc((x.text || "").slice(0, 120)) || "leer"}</span>${x.h && (x.skip === "own" || x.skip === "mine") ? `<button type="button" class="link-btn" data-ba="yes:${x.h}">Doch eintragen</button>` : ""}</li>`;
  function body() {
    const S = new Set(job.ids), L = B.list().filter(e => S.has(e.id)), G = I.groups(L), open = G.filter(g => g.l.some(e => job.asked.has(e.id))), known = G.filter(g => !open.includes(g)), sum = f => L.filter(f).reduce((a, e) => a + e.a, 0);
    const money = [[sum(e => e.t === "out" && !e.r && e.c !== "save"), "ausgegeben"], [sum(e => !!e.r), "zurückbekommen"], [sum(e => e.t === "in"), "eingenommen"], [sum(e => e.c === "save"), "gespart"]].filter(x => x[0]).map(([v, w]) => `${eur(v, 2)} ${w}`).join(", ");
    const free = B.analyze().free, early = has("early"), empty = has("empty"), O = job.orders;
    const top = L.length ? `<div class="pf-total"><span>Eingetragen</span><b class="num">${words(L.length, "Zahlung", "Zahlungen")}</b><p>${money}.${free ? ` Noch frei bis Monatsende: ${eur(free.v)}.` : ""}</p></div>`
      : early ? `<div class="pf-total"><span>Das Einlesen klappt</span><b class="num">${words(early, "Zahlung", "Zahlungen")} erkannt</b><p>Eingetragen wird ab ${esc(long(job.from))}. <button type="button" class="link-btn" data-ba="setup">Starttag ändern</button></p></div>`
        : `<p role="status">${empty && !job.known ? "Die Datei ist da, aber die Texte fehlen." : job.unsure.length || O.length ? "Keine neue Zahlung zum Eintragen." : job.known ? "Nichts Neues seit dem letzten Einlesen." : "In dieser Datei steht noch keine Zahlung."}</p>`;
    return `${top}
      ${empty ? `<p class="bd-tip"><b>${words(empty, "Mitteilung kam", "Mitteilungen kamen")} ohne Text an.</b> Am iPhone „Einstellungen“, „Mitteilungen“, „Trade Republic“ öffnen und „Vorschauen zeigen“ auf „Immer“ stellen.</p>` : ""}
      ${job.taken.length ? `<p class="bd-tip">${job.taken.map(t => `<b>${esc(t.n)}</b> kostet jetzt ${eur(t.a, 2)} statt ${eur(t.was, 2)}.`).join(" ")} Die Fixkosten sind angepasst.</p>` : ""}
      ${open.length ? `<h3>Wofür war das?</h3><ul class="bi-list">${open.map(g => row(g, true)).join("")}</ul>` : ""}
      ${job.unsure.length ? `<h3>Nicht sicher eine Zahlung</h3><ul class="bi-list ba-ask">${job.unsure.map(maybe).join("")}</ul>` : ""}
      ${known.length ? `<details class="scr-more" data-keep="baKnown"${open.length || job.unsure.length ? "" : " open"}><summary>Erkannt: ${words(known.length, "Geschäft oder Name", "Geschäfte und Namen")}</summary><ul class="bi-list">${known.map(g => row(g)).join("")}</ul></details>` : ""}
      ${O.length ? `<h3>Für Ihr Depot</h3><p>${O.slice(0, 4).map(o => `${o.side === "sell" ? "Verkauf" : "Kauf"}: ${fmt(o.q, o.q % 1 ? Math.min(6, (String(o.q).split(".")[1] || "").length) : 0)} Stück ${esc(o.name)}`).join("; ")}${O.length > 4 ? ` und ${O.length - 4} weitere` : ""}.</p><div class="btn-row"><button type="button" class="btn ghost" data-ba="orders">Prüfen und übernehmen</button><button type="button" class="link-btn" data-ba="noorders">Weglassen</button></div>` : ""}
      ${job.long ? `<p class="bd-tip"><b>Die Datei ist schon sehr lang.</b> Bitte in beiden Kurzbefehlen einen neuen Dateinamen eintragen, zum Beispiel „TradeRepublic2.txt“. Alles Bisherige bleibt im Haushaltsbuch.</p>` : ""}
      ${job.left.length ? `<details class="scr-more" data-keep="baLeft"><summary>Ausgelassen: ${job.left.length}</summary><ul class="bi-left">${job.left.map(gone).join("")}</ul></details>` : ""}
      <div class="btn-row bi-go"><button type="button" class="btn" data-ba="close">Fertig</button>${job.entry ? '<button type="button" class="btn ghost" data-ba="undo">Rückgängig</button>' : ""}</div>`;
  }
  const show = () => openDrawer("Trade Republic", body());
  const paint = () => { const host = $("drawerBody"), y = host.scrollTop; redraw(host, body()); host.scrollTop = y; };

  // ---------- Fenster: einrichten ----------
  const inApp = () => navigator.standalone === true || !!(window.matchMedia && matchMedia("(display-mode: standalone)").matches);
  // Die App vom Home-Bildschirm hat ihren eigenen Speicher, ein Kurzbefehl öffnet aber den Browser: Dort hilft das Symbol nicht
  const icon = () => `<details class="scr-more" data-keep="baIcon"><summary>Bequemer: ein Symbol, das alles einträgt</summary>${inApp()
    ? "<p>Das geht nur, wenn Sie RojkoMoney in Safari benutzen. Ein Kurzbefehl öffnet nämlich Safari, und Safari speichert getrennt von dieser App. Hier bleibt „Einlesen“ der richtige Weg.</p>"
    : `<p>Ein Tipp auf das Symbol öffnet die App, und alle neuen Zahlungen sind eingetragen. Die Datei müssen Sie dann nicht mehr suchen.</p>
      <ol class="steps">
        <li>In <b>Kurzbefehle</b> einen neuen Kurzbefehl anlegen (oben „+“) und <b>Haushaltsbuch</b> nennen.</li>
        <li>Die Aktion <b>Datei abrufen</b> hinzufügen (nach „Datei“ suchen): derselbe Ordner, Dateiname <b>${FILE}</b>.</li>
        <li>Die Aktion <b>URL codieren</b> hinzufügen (nach „codieren“ suchen).</li>
        <li>Die Aktion <b>URLs öffnen</b> hinzufügen. Zuerst diese Adresse einsetzen, direkt dahinter das Ergebnis von Schritt 3. <button type="button" class="link-btn" data-bn-copy="${esc(address())}" data-bn-say="Jetzt bei „URLs öffnen“ einsetzen.">Adresse kopieren</button></li>
        <li>In den Details des Kurzbefehls <b>Zum Home-Bildschirm</b> wählen. Beim ersten Mal das Öffnen erlauben.</li>
      </ol><p>Der Text steht nur hinter dem # der Adresse, und diesen Teil schickt Ihr Browser an keinen Server. Die Adresse enthält Ihren eigenen Schlüssel. Bitte nicht weitergeben.</p>`}</details>`;
  function setup() {
    const on = N.info().auto.on, link = (u, t) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`;
    job = null;
    openDrawer("Trade Republic automatisch", `<p>Ihr iPhone schreibt die Mitteilungen von Trade Republic in eine Datei. Ein Tipp auf „Einlesen“, und alle neuen Zahlungen stehen im Haushaltsbuch, ohne Nachfrage und nach Kategorien.</p>
      <label class="ba-from">Eintragen ab<input type="date" id="baFrom" value="${start()}" min="2020-01-01" max="2099-12-31"></label>
      <h3>Einmal einrichten (ab iOS 27)</h3>${N.guide("Trade Republic, sonst keine", FILE, "Fertig. Ab dem Starttag genügt hier „Einlesen“.", "Trade Republic")}
      <div class="btn-row"><button type="button" class="btn" data-ba="${on ? "file" : "on"}">${on ? live() ? "Einlesen" : "Datei testen" : "Fertig eingerichtet"}</button>${on ? "" : '<button type="button" class="btn ghost" data-ba="file">Datei testen</button>'}</div>
      ${icon()}
      <details class="scr-more" data-keep="baSee"><summary>Was die App sieht und was nicht</summary><p>Nur den Text der Mitteilungen, die das iPhone in diese Datei schreibt. Keine Anmeldung bei Trade Republic, kein Zugriff auf Konto oder Depot, keine Order. Gelesen wird auf diesem Gerät, nichts wird hochgeladen.</p><p>Ganz ohne Tipp geht es nicht: Apple lässt keine Webseite fremde Mitteilungen oder Dateien von selbst lesen. Mit dem Symbol genügt es, die App zu öffnen.</p></details>
      <details class="scr-more" data-keep="baGap"><summary>Damit nichts fehlt</summary><p>Kommen zwei Mitteilungen fast gleichzeitig, kann iOS eine auslassen. Einmal im Monat schließt der Transaktionsexport solche Lücken: in Trade Republic unter „Profil“ und „Kontoauszüge“ speichern, hier über „Datei testen“ oder „Einlesen“ wählen. Doppelt wird dabei nichts.</p></details>
      <details class="scr-more" data-keep="baOld"><summary>Noch kein iOS 27?</summary><p>Dann gehen nur Zahlungen mit Apple Pay (ab iOS 17): als Auslöser „Transaktion“ und die Karte von Trade Republic wählen, als Text Datum; Händler; Betrag, dieselbe Datei.</p><p class="small muted">Quelle: ${link("https://support.apple.com/en-ca/guide/shortcuts/apd932ff833f/ios", "Apple, Auslöser")}, ${link("https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios", "Automationen")}.</p></details>
      <p class="btn-row"><button type="button" class="link-btn" data-ba="remind">Jeden Sonntag erinnern</button>${on ? '<button type="button" class="link-btn" data-ba="off">Abschalten</button>' : ""}</p>`);
  }
  const fromField = () => { const i = $("baFrom"), v = i ? i.value : ""; return /^20\d\d-\d\d-\d\d$/.test(v) ? v : start(); };
  const again = () => window.dispatchEvent(new CustomEvent("dtd:budget", { detail: null }));
  function remind() {
    const R = window.DTD.reminders, T = "Trade Republic einlesen";
    if (!R) return;
    let r = R.list().find(x => x.t === T && !x.done);
    if (!r) { const d = new Date(`${B.today()}T12:00:00`); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7)); r = R.add({ t: T, d: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, h: "18:00", every: "w" }); }
    if (r) { R.toCalendar(r.id); toast("Erinnerung", "Jeden Sonntag um 18 Uhr. Die Kalenderdatei öffnen, dann meldet sich auch das iPhone.", 7000); }
  }

  document.addEventListener("change", e => {
    const t = e.target, d = t.dataset || {};
    if (t.id === "baFrom") { if (N.info().auto.on) { N.setAuto({ from: fromField() }); again(); } return; }
    if (!d.baCat || !t.value) return;
    const name = (B.list().find(x => d.baCat.split(",").includes(x.id)) || {}).n || "", say = t.options[t.selectedIndex].textContent, old = B.setCat(d.baCat.split(","), t.value);
    if (!old.length) return;
    if (t.value === "-") {
      if (job) job.left.unshift(...old.filter(x => x.h).map(x => ({ ...x, skip: "mine", text: job.say.get(x.h) || x.n })));
      toast("Zählt nicht mit", `${name || "Der Eintrag"} bleibt draußen, auch beim nächsten Mal.`, 4500);
    } else if (!job) toast("Zugeordnet", `${name}: ${say}`, 2500);
    if (job && !$("drawer").hidden) paint();
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-ba]"), a = b ? b.dataset.ba : "";
    if (!b) return;
    if (a === "setup") return setup();
    if (a === "file") { const f = $("bdFile"); if (f) f.click(); return; }
    if (a === "on") { N.setAuto({ on: true, from: fromField() }); closeDrawer(); again(); toast("Eingerichtet", live() ? "Ab jetzt genügt „Einlesen“." : `Trade Republic startet am ${long(start())}.`, 5000); return; }
    if (a === "off") { N.setAuto({ on: false, key: "" }); closeDrawer(); again(); toast("Abgeschaltet", "Was eingetragen ist, bleibt. Die Automation am iPhone bitte in „Kurzbefehle“ löschen.", 6000); return; }
    if (a === "remind") return remind();
    if (!job) { if (a === "close") closeDrawer(); return; }
    const [act, h] = a.split(":");
    if (act === "yes") return yes(h);
    if (act === "no") { drop(job.unsure.filter(x => x.h === h)); job.unsure = job.unsure.filter(x => x.h !== h); return paint(); }
    if (a === "orders") { const O = job.orders; job = null; return I.reviewOrders(O); }
    if (a === "noorders") { drop(job.orders); job.orders = []; return paint(); }
    if (a === "undo") { job = null; closeDrawer(); return I.undo(); }
    if (a === "close") { if (job.unsure.length) drop(job.unsure); job = null; closeDrawer(); again(); }
  });
  window.DTD.budgetAuto = { mine, take, line, due, live, state, setup, start, row, fromAddress, FILE };

  // Beim Öffnen gleich lesen und aus der Adresse nehmen; ist die Seite schon offen, ändert sich nur der Teil hinter dem #
  const P0 = fromAddress(location.hash);
  if (P0) { window.DTD.readdress("budget"); document.addEventListener("DOMContentLoaded", () => setTimeout(() => arrive(P0), 0)); }
  window.addEventListener("hashchange", () => { const P = fromAddress(location.hash); if (P) { window.DTD.readdress("budget"); setTimeout(() => arrive(P), 0); } });
})();

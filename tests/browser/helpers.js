// Gemeinsame Helfer der Browser-Tests. Die Seite zeigt Karten zugeklappt und Aktien als Zeilen – wer den Inhalt prüft, klappt ihn hier auf.
/** „Alles offen“ (Seite anpassen): keine Karte ist zugeklappt. Für eine Seite oder einen ganzen Browser-Kontext. */
const allOpen = target => target.addInitScript(() => { try { if (!localStorage.getItem('dtd-folds')) localStorage.setItem('dtd-folds', '{"all":true}'); } catch { /* kein Speicher */ } });
/** Bots und Copy-Trading einblenden (von Haus aus verborgen). */
const showBots = target => target.addInitScript(() => { try { const l = JSON.parse(localStorage.getItem('dtd-layout') || '{}'); if (l.bots === undefined) localStorage.setItem('dtd-layout', JSON.stringify({ ...l, bots: true })); } catch { /* kein Speicher */ } });
/** Alle Zeilen und kleinen Klappen in einem Bereich öffnen. */
const openRows = (p, sel) => p.evaluate(s => document.querySelectorAll(s).forEach(r => { if (r.tagName === 'DETAILS') r.open = true; r.querySelectorAll('details').forEach(d => { d.open = true; }); }), sel);
/** Sichtbarer Text ohne Umbrüche – leer, wenn es das Element nicht (mehr) gibt. */
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
/**
 * Netz für einen ganzen Browser-Kontext: nur die Testseite und die übergebenen Dateien ({ 'stock-data/stocks.json': Text }).
 * Alles andere nach draußen wird abgewiesen. Zurück kommt die Liste aller Anfragen nach draußen (für „es geht nichts hinaus“).
 */
async function offline(ctx, files = {}) {
  const sent = [];
  await ctx.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => {
    const q = r.request(), url = q.url().split('?')[0], hit = Object.keys(files).find(k => url.endsWith(`/${k}`));
    sent.push({ method: q.method(), url: q.url(), body: q.postData() || '' });
    if (hit) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: files[hit] });
    return /raw\.githubusercontent\.com$/.test(new URL(url).hostname) ? r.fulfill({ status: 404, body: '' }) : r.abort();
  });
  return sent;
}
/** Sprachausgabe und Spracherkennung nachbilden: Gesprochenes landet in window.__said, die Erkennung steuert der Test (window.__rec). */
const speech = target => target.addInitScript(() => {
  window.__said = []; window.__rec = null;
  class U { constructor(t) { this.text = t; this.lang = ''; this.voice = null; this.rate = 1; this.pitch = 1; this.volume = 1; } }
  const synth = { speaking: false, pending: false, _q: [], getVoices: () => [{ name: 'Anna', lang: 'de-DE', voiceURI: 'anna' }],
    speak(u) { if (u.volume !== 0) window.__said.push(u.text); this.speaking = true; this._q.push(u); setTimeout(() => { if (u.onstart) u.onstart(); setTimeout(() => { this._q = this._q.filter(x => x !== u); if (!this._q.length) this.speaking = false; if (u.onend) u.onend(); }, 5); }, 0); },
    cancel() { this._q = []; this.speaking = false; }, addEventListener() {} };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = U;
  class R { constructor() { window.__rec = this; this.started = false; } start() { this.started = true; } stop() { if (this.onend) this.onend(); } abort() { if (this.onend) this.onend(); } }
  window.SpeechRecognition = R; window.webkitSpeechRecognition = R;
});
/** Mia etwas schreiben; zurück kommt der ganze Text ihrer Antwort (alle Schritte der Bühne). */
async function tellMia(p, t) {
  const n = await p.evaluate(() => document.querySelectorAll('#mia .mia-msg').length);
  await p.fill('#miaText', t); await p.press('#miaText', 'Enter');
  for (let i = 0; i < 60 && (await p.evaluate(() => document.querySelectorAll('#mia .mia-msg').length)) < n + 2; i++) await p.waitForTimeout(80);
  return p.evaluate(() => { const l = [...document.querySelectorAll('#mia .mia-msg.mia')].pop(); return l ? l.textContent.replace(/\s+/g, ' ').trim() : ''; });
}
/**
 * Antippen wie ein Mensch: das Element in die Mitte holen, warten, bis nichts mehr rutscht, dann klicken. Laden währenddessen Karten
 * nach und schieben es hinter die Leiste unten, geht es von vorn los (höchstens fünfmal).
 */
async function tap(p, sel) {
  for (let i = 0; ; i++) {
    try {
      await p.$eval(sel, e => new Promise(done => {
        e.scrollIntoView({ block: 'center' });
        let y = null, calm = 0, n = 0;
        const look = () => { const top = e.getBoundingClientRect().top; calm = top === y ? calm + 1 : 0; y = top; if (calm >= 5 || ++n > 90) return done(); requestAnimationFrame(look); };
        look();
      }));
      return await p.click(sel, { timeout: 1500 });
    } catch (e) { if (i >= 4) throw e; await p.waitForTimeout(250); }
  }
}
module.exports = { allOpen, showBots, openRows, text, offline, speech, tellMia, tap };

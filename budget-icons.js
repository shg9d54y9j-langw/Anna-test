// ---------- Haushaltsbuch: Zeichen für die Kategorien ----------
// Eigene Strichzeichnungen im Stil der Leiste unten (24er-Raster). Eigene Kategorien bekommen ihren Anfangsbuchstaben.
(() => {
  const B = window.DTD.budget;
  const P = {
    wohnen: "M4 11.3 12 4.6l8 6.7M6.2 9.6v9.8h11.6V9.6M10 19.4v-5h4v5",
    food: "M4 10.2h16l-1.5 7.9a1.7 1.7 0 0 1-1.7 1.4H7.2a1.7 1.7 0 0 1-1.7-1.4zM8 10.2l3-5.4M16 10.2l-3-5.4M10 13.6v2.6M14 13.6v2.6",
    out: "M7 4.5v5a2.5 2.5 0 0 0 5 0v-5M9.5 4.5v15M17 19.5v-6.3c-1.7-.5-2.5-2.2-2.5-4.4 0-2.3 1-4 2.5-4.3z",
    mobil: "M7 4.6h10a2 2 0 0 1 2 2v10H5v-10a2 2 0 0 1 2-2zM5 11.4h14M7.6 16.6v2.6M16.4 16.6v2.6M8.2 14h.01M15.8 14h.01",
    abo: "M5.2 5.8h13.6a1.6 1.6 0 0 1 1.6 1.6v9.2a1.6 1.6 0 0 1-1.6 1.6H5.2a1.6 1.6 0 0 1-1.6-1.6V7.4a1.6 1.6 0 0 1 1.6-1.6zM10.4 9.4v5.2l4.4-2.6z",
    shop: "M6.2 8.6h11.6l1 10.8H5.2zM9 11V7.4a3 3 0 0 1 6 0V11",
    fun: "M4 8.2a1.6 1.6 0 0 1 1.6-1.6h12.8A1.6 1.6 0 0 1 20 8.2v1.9a1.9 1.9 0 0 0 0 3.8v1.9a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 15.8v-1.9a1.9 1.9 0 0 0 0-3.8zM14.4 9.4v.01M14.4 12v.01M14.4 14.6v.01",
    health: "M12 19.4S4.6 15 4.6 9.6A3.9 3.9 0 0 1 12 7.8a3.9 3.9 0 0 1 7.4 1.8c0 5.4-7.4 9.8-7.4 9.8zM12 10.4v4.2M9.9 12.5h4.2",
    other: "M12 4.6a7.4 7.4 0 1 1 0 14.8 7.4 7.4 0 0 1 0-14.8zM8.6 12h.01M12 12h.01M15.4 12h.01",
    save: "M12 19.6v-8M12 12.4c0-3.9-2.5-6.3-7-6.3 0 4.2 2.5 6.3 7 6.3zM12 15c0-3.1 2.2-5.2 6.6-5.2 0 3.4-2.2 5.2-6.6 5.2z",
    gehalt: "M12 4.4v9.4M8.2 10.4l3.8 3.8 3.8-3.8M5 16.4v1.4a1.6 1.6 0 0 0 1.6 1.6h10.8a1.6 1.6 0 0 0 1.6-1.6v-1.4",
    neben: "M12.6 4.6H19.4v6.8l-8 8-6.8-6.8zM15.8 8.2h.01",
    kapital: "M4.4 17.2 9.6 12l3.4 3.4 6.6-6.9M15.2 8.5h4.4v4.4",
    sonst: "M4.6 9.8h14.8V13H4.6zM6 13v6.4h12V13M12 9.8v9.6M12 9.8c-.8-3-5-4.4-5-2 0 1.4 2.2 2 5 2zM12 9.8c.8-3 5-4.4 5-2 0 1.4-2.2 2-5 2z",
  };
  // Kurze Namen für enge Stellen (unter den Zeichen beim Eintragen)
  const SHORT = { wohnen: "Wohnen", food: "Einkauf", out: "Lokal", mobil: "Mobil", abo: "Abos", shop: "Shopping", fun: "Freizeit", health: "Gesund", other: "Sonstiges", save: "Sparen", gehalt: "Gehalt", neben: "Verkauf", kapital: "Zinsen", sonst: "Sonstiges" };
  B.short = (c, t = "out") => SHORT[c] || (t !== "in" && B.CATS[c] ? B.CATS[c].n : "Sonstiges");
  /** Zeichen einer Kategorie als SVG; t = "in" für Einnahmen */
  B.icon = (c, t = "out") => {
    const own = t !== "in" && B.CATS[c] && B.CATS[c].own, d = P[c] || P[t === "in" ? "sonst" : "other"];
    return `<svg class="ci" viewBox="0 0 24 24" aria-hidden="true">${own ? `<rect x="4.6" y="4.6" width="14.8" height="14.8" rx="4.4"/><text x="12" y="15.7">${esc(B.CATS[c].n.charAt(0).toUpperCase())}</text>` : `<path d="${d}"/>`}</svg>`;
  };
})();

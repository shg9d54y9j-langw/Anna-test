// ---------- Mias Gesicht: gezeichnete Figur, Bewegung und Lippensynchronität ----------
// Eigene Figur im Manga-Stil als SVG (selbst entworfen, kein Video, kein Netz). Eine kleine Bewegungs-Schleife lässt Mia atmen, blinzeln,
// umherschauen und den Kopf bewegen; beim Zuhören neigt sie den Kopf, beim Nachdenken schaut sie nach oben, zur Begrüßung winkt sie.
// Lippensynchron: Der gesprochene Text wird in Mundbilder (Viseme) zerlegt – deutsche Laute wie „sch“, „ei“, „au“, „ie“ eingeschlossen.
// Die Sprachausgabe des Geräts meldet bei jedem Wort, wo sie gerade ist (onboundary, z. B. auf dem iPhone); daran richtet sich der
// Mund neu aus. Fehlt diese Meldung, schätzt Mia das Tempo und lernt es nach jedem Satz nach. Die Bühne hebt das aktuelle Wort hervor.
// Bei „Bewegung reduzieren“ bleibt die Figur ruhig; nur der Mund spricht mit.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const mq = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  const still = () => !!(mq && mq.matches);
  let uid = 0;

  // ---------- Die Figur (viewBox 0 0 200 232) ----------
  // Mia ist ein eigener Entwurf im Anime-Stil: Kapitänin mit tiefblauem, gestuftem Kurzhaar, silberner Strähne, bernsteinfarbenen
  // Augen und dunkelblauem Mantel mit Goldrand und Kompass-Brosche – in den Farben der App (Tinte, Papier, Gold).
  const SKIN = "#ffeade", SKIN2 = "#f7c5ad", SKIN3 = "#e9a68c", INK = "#0b1526", LINE = "#8a4a3c", GOLD = "#d2ad63", GOLD2 = "#94702f";
  const EYE = "M70.6 96C71.4 87.6 77 83 83.6 83 89.8 83 93.4 87.6 94 93.6 94.4 101.4 91.6 108 83.8 108.2 75.4 108.2 70.4 103.2 70.6 96Z";
  const mirror = l => (l ? "" : ' transform="matrix(-1 0 0 1 200 0)"');
  const eye = (u, side) => {
    const l = side === "l", m = mirror(l), hx = l ? 0 : 33.4;   // rechtes Auge gespiegelt; das Licht kommt bei beiden von links oben
    return `<g class="mia-eye"><g${m}><path fill="#fff" d="${EYE}"/></g><g clip-path="url(#${u}-e${side})"><path fill="#b9c6e4" opacity=".6" d="M66 78h68v11.4q-12-6.4-24-1.4-10 4-20 0-12-5-24 1.4z"/>
        <g class="mia-iris"><g${m}><ellipse cx="83.3" cy="96.6" rx="8.9" ry="11.3" fill="#40200a"/><ellipse cx="83.3" cy="97" rx="7.9" ry="10.4" fill="url(#${u}-iris)"/>
            <path fill="#ffe7a8" opacity=".85" d="M76.4 100.4a7.6 10 0 0 0 13.8 0q-6.9 4.2-13.8 0z"/><ellipse cx="83.3" cy="95.6" rx="3.5" ry="5.5" fill="#1a0c04"/><path fill="none" stroke="#5f320d" stroke-opacity=".55" stroke-width=".7" d="M77 97.5l2.6.3M89.6 97.5l-2.6.3M78.6 103l1.9-1.9M88 103l-1.9-1.9M83.3 105.4v-2.4"/></g>
          <path fill="#9fc1f2" opacity=".5" d="M${76.2 + hx} 91.5q7-7.5 14.4 0-7.2-3.2-14.4 0z"/><ellipse cx="${79.9 + hx}" cy="91.4" rx="3" ry="3.9" fill="#fff" transform="rotate(-14 ${79.9 + hx} 91.4)"/><circle cx="${87.7 + hx}" cy="102.3" r="1.7" fill="#fff" opacity=".95"/><circle cx="${84.7 + hx}" cy="105" r=".7" fill="#fff" opacity=".8"/></g>
        <path class="mia-lid" data-side="${side}" fill="${SKIN2}" d=""/></g></g>
      <path class="mia-lash" data-side="${side}" fill="${INK}" d=""/>
      <g class="mia-low"${m}><path fill="none" stroke="${LINE}" stroke-width=".9" stroke-linecap="round" d="M75.4 107q7.6 3.4 15.2-.4"/><path fill="none" stroke="${INK}" stroke-width=".9" stroke-linecap="round" d="M72.3 103.4q-1 1.3-2.4 1.6"/></g>
      <path${m} fill="none" stroke="${LINE}" stroke-opacity=".6" stroke-width=".8" stroke-linecap="round" d="M73.6 81.6q9.2-7.2 18.8-.8"/>`;
  };
  // Haarsträhnen: von hinten nach vorn; tip = Spitze über Stirn und Schläfe
  const HAIR = {
    crown: "M53 86C49 48 72 21 103 21 135 21 153 47 148.5 86 143 66 130 50 114 42 92 44 66 60 53 86Z",
    l1: "M114 32C84 22 55 42 51 78 48.6 101 51.5 125 58 146 62.5 138.5 66.5 129.5 68 118.5 64.6 107 64.2 95 67.5 84 73.5 66 90 50 114 40Z",
    l2: "M115 33C92 33 70 49 63 73 60.400 83 61 93.5 64 103.5 67 95.5 71.5 88 78 80.5 88.5 69 104 54 115 33Z",
    l3: "M115 33C98 38 82 53 77 70 75.6 76 76.2 81.5 78.2 87 84 80.5 91 74.5 97 67 104.5 57.5 111 47 115 33Z",
    l4: "M115 33C105 44 94.5 58 92.5 72 91.9 79 93.6 85.5 97 91.5 101.5 83.5 107 75 110.5 65 113.5 55.5 115 45 115 33Z",
    r1: "M110 32C137 25 151 49 150.5 79 152 101 149.5 127 141.5 148 137.5 139.5 133.8 130 132.5 118 135.8 107 136 95 133.2 84 129 67 122 50 110 40Z",
    r2: "M114 33C128 41 137.5 57 139 75 139.5 86 137.5 95.5 134.5 104 131.5 95.5 126.5 87.5 121.5 78 116 65 113 49 114 33Z",
    r3: "M114 33C121 45 126.5 58 125.8 71 125 78 122.5 83 119.5 87.5 115 80 111.5 71.5 110.8 60Z",
    r4: "M114.5 34C117 45 117.5 57 115.2 67 113 74 109.5 79.5 106 84 104.5 74 106.5 58 114.5 34Z",
  };
  function svg(vb = "0 0 200 232", cls = "") {
    const u = `m${++uid}`, H = (d, fill, sw = .95) => `<path fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" d="${d}"/>`, hair = `url(#${u}-hair)`;
    return `<svg class="mia-av ${cls}" viewBox="${vb}" aria-hidden="true" focusable="false" xmlns="${NS}">
      <defs>
        <linearGradient id="${u}-hair" gradientUnits="userSpaceOnUse" x1="0" y1="26" x2="0" y2="142"><stop offset="0" stop-color="#3c63a6"/><stop offset=".42" stop-color="#294a80"/><stop offset=".8" stop-color="#1b335d"/><stop offset="1" stop-color="#3d6bb0"/></linearGradient>
        <linearGradient id="${u}-hairb" gradientUnits="userSpaceOnUse" x1="0" y1="80" x2="0" y2="158"><stop offset="0" stop-color="#14264a"/><stop offset="1" stop-color="#22406f"/></linearGradient>
        <linearGradient id="${u}-silver" gradientUnits="userSpaceOnUse" x1="0" y1="32" x2="0" y2="102"><stop offset="0" stop-color="#b9cbe2"/><stop offset=".5" stop-color="#f3f8ff"/><stop offset="1" stop-color="#a9bfdd"/></linearGradient>
        <linearGradient id="${u}-iris" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a2a08"/><stop offset=".4" stop-color="#b56a17"/><stop offset=".78" stop-color="#f0ae3c"/><stop offset="1" stop-color="#ffdf8c"/></linearGradient>
        <linearGradient id="${u}-coat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f5186"/><stop offset="1" stop-color="#14253f"/></linearGradient>
        <linearGradient id="${u}-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fae9b8"/><stop offset=".5" stop-color="${GOLD}"/><stop offset="1" stop-color="${GOLD2}"/></linearGradient>
        <radialGradient id="${u}-blush"><stop offset="0" stop-color="#ff7f7a" stop-opacity=".5"/><stop offset="1" stop-color="#ff7f7a" stop-opacity="0"/></radialGradient>
        <clipPath id="${u}-face"><path d="M67 84C66.5 66 80 54 100 54s33.5 12 33 30c.1 11.5-2.2 20.5-7.2 28-5.6 8-14.8 15.4-22.6 19.6q-3.2 1.6-6.4 0C89 127.4 79.8 120 74.2 112 69.2 104.5 66.9 95.5 67 84Z"/></clipPath>
        <clipPath id="${u}-el"><path d="${EYE}"/></clipPath><clipPath id="${u}-er"><path transform="matrix(-1 0 0 1 200 0)" d="${EYE}"/></clipPath>
        <clipPath id="${u}-mc"><path class="mia-mclip" d=""/></clipPath>
      </defs>
      <g class="mia-hair-b">${H("M59 74C51 100 50 127 57 151 61.5 149 65 145.5 67 141 68.5 150 74 156.5 82 160 83 153 85 148.5 88 145L113 145C115.5 149 117 153.5 117.5 160.5 126 156.5 131.5 150 133.5 141.5 136.5 146.5 140 150 145 152 151.5 127 150.5 100 142 74Z", `url(#${u}-hairb)`)}<path fill="none" stroke="#3f6cb2" stroke-opacity=".5" stroke-width="1.2" stroke-linecap="round" d="M60 112q0 16 3 28M141 112q0 16-3 28M76 140q1 8 4 13"/></g>
      <g class="mia-body">
        <path fill="${SKIN}" stroke="${LINE}" stroke-width=".9" d="M92.4 120l-1.6 30.5q9.2 10.5 18.4 0l-1.6-30.5z"/><path fill="${SKIN2}" d="M92.3 124c4.5 7.5 11 8 15.4 0l.5 10.5q-8.4 9.5-16.5 1.5z"/>
        <path fill="#fffdf8" stroke="#aab7ca" stroke-width=".8" stroke-linejoin="round" d="M84 152c4 8 10 13 16 14 6-1 12-6 16-14l8 12-24 70-24-70z"/>
        <path fill="#dfe6f1" d="M100 168l-13 12 13 40 13-40z"/><path fill="#fff" stroke="#aab7ca" stroke-width=".8" stroke-linejoin="round" d="M99.5 166c-8 3-12.5 9-12 17 4-1 6-2 8 0-3 5-3.5 10-1.5 16 3-3 5-3.5 6-3s3 0 6 3c2-6 1.5-11-1.5-16 2-2 4-1 8 0 .5-8-5-14-13-17z"/><path fill="none" stroke="#c6d0df" stroke-width=".8" stroke-linecap="round" d="M97 171q-4 5-5 10M103 171q4 5 5 10M100 172v20"/>
        <path fill="url(#${u}-coat)" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round" d="M28 234C29 202 41 183 66 173 78 168 85 161 88 150L74 164 80 188 91 184 99 234ZM172 234C171 202 159 183 134 173 122 168 115 161 112 150L126 164 120 188 109 184 101 234Z"/>
        <path fill="#0f1e36" opacity=".45" d="M46 234q2-26 13-44-5 24-4 44zM154 234q-2-26-13-44 5 24 4 44z"/>
        <path fill="#1a3157" stroke="${INK}" stroke-width="1" stroke-linejoin="round" d="M88.5 147C79 150 70.5 156 65 165L73.5 192 84.5 187.5 97.5 232 91 186 80 170C82 162 86 155 88.5 147ZM111.5 147C121 150 129.5 156 135 165L126.5 192 115.5 187.5 102.5 232 109 186 120 170C118 162 114 155 111.5 147Z"/>
        <path fill="none" stroke="url(#${u}-gold)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M86.5 149.8C78.5 153 71.6 158.4 67.2 165.4L74.7 189.2 85.8 184.8 95.5 219M113.5 149.8C121.5 153 128.4 158.4 132.8 165.4L125.3 189.2 114.2 184.8 104.5 219"/>
        <path fill="url(#${u}-coat)" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round" d="M24 234C23 204 36 183 62 172L73 177C60 190 53 210 54 234Z"/><path fill="none" stroke="url(#${u}-gold)" stroke-width="1.8" stroke-linecap="round" d="M71.5 177.5C59 191 52 210 52.3 233"/><path fill="none" stroke="#5f8ac9" stroke-opacity=".45" stroke-width="1.4" stroke-linecap="round" d="M33 222q3-26 22-39"/>
        <path fill="none" stroke="url(#${u}-gold)" stroke-width="1.7" stroke-linecap="round" d="M71 176q14 14 14 34M68 178q13 16 11 38"/>
        <path fill="url(#${u}-gold)" stroke="${GOLD2}" stroke-width=".7" d="M137 172.5q17 4.5 24.5 18l-5.5 3.5q-8-11-22-14.5z"/><path fill="none" stroke="url(#${u}-gold)" stroke-width="1.8" stroke-linecap="round" d="M139 181l-.5 8M144.5 183.5l0 8.5M150 187l.5 8.5M155 191.5l1.5 8"/>
        <g fill="url(#${u}-gold)" stroke="${GOLD2}" stroke-width=".6"><circle cx="122" cy="203" r="3"/><circle cx="117.5" cy="220" r="3"/></g>
        <circle cx="100" cy="164.5" r="6.6" fill="url(#${u}-gold)" stroke="${GOLD2}" stroke-width=".8"/><circle cx="100" cy="164.5" r="4.7" fill="#10203c"/><path fill="#ffeec4" d="M100 159.3l1.3 3.9 3.9 1.3-3.9 1.3-1.3 3.9-1.3-3.9-3.9-1.3 3.9-1.3z"/>
      </g>
      <g class="mia-head">
        <path fill="${SKIN}" stroke="${LINE}" stroke-width="1" d="M67 84C66.5 66 80 54 100 54s33.5 12 33 30c.1 11.5-2.2 20.5-7.2 28-5.6 8-14.8 15.4-22.6 19.6q-3.2 1.6-6.4 0C89 127.4 79.8 120 74.2 112 69.2 104.5 66.9 95.5 67 84Z"/>
        <g clip-path="url(#${u}-face)"><g fill="${SKIN2}" opacity=".85" transform="translate(1.5 5.5)"><path d="${HAIR.l2}"/><path d="${HAIR.l3}"/><path d="${HAIR.l4}"/><path d="${HAIR.r2}"/><path d="${HAIR.r3}"/><path d="${HAIR.r4}"/><path d="M60 50h80v14H60z"/></g><path fill="${SKIN2}" opacity=".55" d="M134 84c0 24-12 38-31 48l6 6 30-20z"/></g>
        <ellipse cx="76" cy="112.5" rx="8" ry="4.6" fill="url(#${u}-blush)"/><ellipse cx="124" cy="112.5" rx="8" ry="4.6" fill="url(#${u}-blush)"/><path fill="none" stroke="#ef8078" stroke-opacity=".7" stroke-width=".8" stroke-linecap="round" d="M73 113.6l1.6-2.6M76 114l1.6-2.6M79 113.6l1.6-2.6M119.4 113.6l1.6-2.6M122.4 114l1.6-2.6M125.4 113.6l1.6-2.6"/>
        ${eye(u, "l")}${eye(u, "r")}
        <path fill="${SKIN3}" d="M100.2 108.6l2.3 3.6-2.9.3z"/><path fill="none" stroke="${LINE}" stroke-width=".7" stroke-linecap="round" d="M102.5 112.2l-2.2.5"/>
        <g class="mia-mouth"><path class="mia-inner" fill="#8a2c36" d=""/><g clip-path="url(#${u}-mc)"><path class="mia-teeth" fill="#fff" d=""/><ellipse class="mia-tongue" cx="100" cy="124" rx="0" ry="0" fill="#f28f90"/></g><path class="mia-lips" fill="none" stroke="#7d352f" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" d=""/><path class="mia-under" fill="none" stroke="${SKIN3}" stroke-width=".9" stroke-linecap="round" d="M97.4 125.6q2.6.9 5.2 0"/></g>
        <path fill="${hair}" stroke="${INK}" stroke-width=".95" stroke-linejoin="round" d="M99 27C97 15 105 5.5 119 6.5 111.5 10.5 109.5 17 113.5 27Z"/>
        ${H(HAIR.crown, hair)}${H(HAIR.r1, hair)}${H(HAIR.l1, hair)}${H(HAIR.l2, hair)}${H(HAIR.r2, hair)}${H(HAIR.r3, hair)}${H(HAIR.l4, hair)}<path fill="#a9c9f7" opacity=".6" d="M60.5 63q4-10 12-17.5l2 5 5.5-9 3 3.5 8-7.5q-3 9-14 20l-2.5-3-4.5 9-2.5-4.5-5 7.5zM122 40l5 1.5 1 5.5 5.5 1 2 6.5 4.5 2.5q1 5 .5 9-5.5-16.5-18.5-26zM58 92q-1.5 9-.5 18 2-8 2.5-17z"/>${H(HAIR.l3, `url(#${u}-silver)`)}${H(HAIR.r4, hair)}
        <path fill="none" stroke="${INK}" stroke-opacity=".5" stroke-width=".8" stroke-linecap="round" d="M60 86q-3 22 1 42M64 78q-3 14-1.5 30M141 86q3 22-1 42M137.5 80q3 14 1.5 28M120 50q7 11 10 26M109 52q-4.5 9-7 19"/><path fill="none" stroke="#7f98bd" stroke-opacity=".8" stroke-width=".8" stroke-linecap="round" d="M105 48q-14 12-21.5 27M109 44q-10 11-16.5 24"/>
        <g fill="#0a1424" stroke="#6f97d6" stroke-width=".9" stroke-linejoin="round" paint-order="stroke"><path class="mia-brow" data-side="l" d="M72.8 77.6C78 71.8 86 70.4 94 73.6 86.5 74 79.5 75.8 73.8 79.8Z"/><path class="mia-brow" data-side="r" d="M127.2 77.6C122 71.8 114 70.4 106 73.6 113.5 74 120.5 75.8 126.2 79.8Z"/></g>
        <path fill="url(#${u}-gold)" stroke="${GOLD2}" stroke-width=".7" stroke-linejoin="round" d="M134.5 58.5l2 5.7 5.7 2-5.7 2-2 5.7-2-5.7-5.7-2 5.7-2z"/>
        <g class="mia-ear"><circle cx="138.5" cy="120" r="1.5" fill="url(#${u}-gold)"/><path fill="url(#${u}-gold)" stroke="${GOLD2}" stroke-width=".5" d="M138.5 121.4c2.6 3.6 3.2 5.4 3.2 6.8a3.2 3.2 0 0 1-6.4 0c0-1.4.6-3.2 3.2-6.8z"/></g>
        <g class="mia-fx" aria-hidden="true"><path class="fx-sweat" opacity="0" fill="#bfe0ff" stroke="#5b8fc7" stroke-width=".9" d="M145 58c4.5 6 6 9 6 12a6 6 0 0 1-12 0c0-3 1.5-6 6-12z"/><path class="fx-angry" opacity="0" fill="none" stroke="#c8303f" stroke-width="2.2" stroke-linecap="round" d="M142 40q5 0 5-5M152 35q0 5 5 5M157 45q-5 0-5 5M147 50q0-5-5-5"/>
          <g class="fx-spark" opacity="0" fill="#ffd977" stroke="#c99a35" stroke-width=".5"><path d="M42 52l2.4 7.6 7.6 2.4-7.6 2.4-2.4 7.6-2.4-7.6-7.6-2.4 7.6-2.4z"/><path d="M160 74l1.8 5.2 5.2 1.8-5.2 1.8-1.8 5.2-1.8-5.2-5.2-1.8 5.2-1.8z"/><path d="M50 30l1.2 3.8 3.8 1.2-3.8 1.2-1.2 3.8-1.2-3.8-3.8-1.2 3.8-1.2z"/></g><path class="fx-wow" opacity="0" fill="none" stroke="#d2ad63" stroke-width="2.6" stroke-linecap="round" d="M40 44l-9-7M34 60l-12-3M160 44l9-7M166 60l12-3"/></g>
      </g>
      <g class="mia-hand" opacity="0"><path fill="url(#${u}-coat)" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round" d="M141 236C146 210 149 188 151 168L175 168C176 192 174 214 170 236Z"/><path fill="#fffdf8" stroke="#aab7ca" stroke-width=".8" d="M152 160h22l1 9h-24z"/><path fill="none" stroke="url(#${u}-gold)" stroke-width="2.4" d="M150.5 173.5h25"/>
        <path fill="${SKIN}" stroke="${LINE}" stroke-width="1" stroke-linejoin="round" d="M154 162C149 156 145.5 149 143.5 143.5 142.5 140 146.6 138.2 148.8 141L154.2 148 152.4 128.5C152.3 124.6 157 124.3 157.6 128L159.6 142 160.3 124.5C160.6 120.6 165.5 120.9 165.6 124.8L165.4 142 168.7 127C169.6 123.4 174 124.5 173.6 128.2L171.5 144.5 175.6 135.5C177.2 132.4 181 134 180 137.5 178 146 175 154.5 172.5 162Z"/><path fill="none" stroke="${SKIN3}" stroke-width=".9" stroke-linecap="round" d="M157 152q7 3.5 13-1M156 147q2 4 1 9"/></g>
      <g class="mia-dots" fill="${GOLD}"><circle cx="157" cy="42" r="3" opacity="0"/><circle cx="167" cy="31" r="3.8" opacity="0"/><circle cx="179" cy="20" r="4.5" opacity="0"/></g>
    </svg>`;
  }

  // ---------- Mundbilder ----------
  // [Öffnung, Breite, Rundung, Zähne] – Ruhe, m/b/p, a, e/ä, i, o/ö, u/ü, f/v/w, d/t/n/l/s/z, g/k/h/r/ch, sch
  const V = { X: [0, .36, .06, 0], M: [0, .3, .16, 0], A: [.95, .56, 0, .9], E: [.56, .86, 0, 1], I: [.33, 1, 0, 1], O: [.72, .26, .86, .2], U: [.4, .1, 1, 0],
    F: [.13, .56, 0, 1], L: [.3, .6, 0, .9], K: [.44, .5, .1, .4], S: [.32, .24, .72, 1] };
  const VOWEL = new Set(["A", "E", "I", "O", "U"]);
  const DUR = { vowel: 88, long: 72, M: 66, F: 60, cons: 55, space: 22, comma: 170, stop: 260 };
  const NUM_SYL = ["A", "L", "E", "K", "I", "M", "O", "L"];
  // Text → Folge von { c: Stelle im Text, v: Mundbild, d: Dauer in ms bei Tempo 1 }
  function toVisemes(text) {
    const s = String(text || "").toLowerCase(), out = [];
    const push = (c, v, d) => out.push({ c, v, d });
    for (let i = 0; i < s.length;) {
      const c = s[i], two = s.slice(i, i + 2), three = s.slice(i, i + 3), prev = i ? s[i - 1] : " ";
      if (three === "sch") { push(i, "S", DUR.cons + 25); i += 3; continue; }
      if (/^(ei|ai|ey|ay)$/.test(two)) { push(i, "A", DUR.long); push(i + 1, "I", DUR.long); i += 2; continue; }
      if (two === "au") { push(i, "A", DUR.long); push(i + 1, "U", DUR.long); i += 2; continue; }
      if (two === "eu" || two === "äu") { push(i, "O", DUR.long); push(i + 1, "I", DUR.long); i += 2; continue; }
      if (two === "ie") { push(i, "I", DUR.vowel + 40); i += 2; continue; }
      if (two === "ch" || two === "ck" || two === "ng" || two === "nk") { push(i, "K", DUR.cons + 10); i += 2; continue; }
      if (two === "ph") { push(i, "F", DUR.F); i += 2; continue; }
      if (two === "pf") { push(i, "M", 40); push(i + 1, "F", DUR.F); i += 2; continue; }
      if (two === "qu") { push(i, "K", DUR.cons); push(i + 1, "U", DUR.long); i += 2; continue; }
      if (two === "th" || two === "tz") { push(i, "L", DUR.cons); i += 2; continue; }
      if (/[aeiouäöüy]/.test(c) && two[1] === c) { push(i, vowelOf(c), DUR.vowel + 45); i += 2; continue; }
      if (c === "h" && /[aeiouäöü]/.test(prev)) { if (out.length) out[out.length - 1].d += 40; i++; continue; }   // Dehnungs-h
      if (/[aeiouäöüy]/.test(c)) { push(i, vowelOf(c), DUR.vowel); i++; continue; }
      if (/[bmp]/.test(c)) { push(i, "M", DUR.M); i++; continue; }
      if (/[fvw]/.test(c)) { push(i, "F", DUR.F); i++; continue; }
      if (/[dtnlszcxß]/.test(c)) { push(i, "L", DUR.cons); i++; continue; }
      if (/[gkhrqj]/.test(c)) { push(i, "K", DUR.cons); i++; continue; }
      if (/\d/.test(c)) {   // Zahlen werden lang gesprochen („dreitausendeinhundert…“): je Ziffer etwa 2,5 Silben
        let j = i; while (j < s.length && /[\d.,]/.test(s[j])) j++;
        const digits = s.slice(i, j).replace(/\D/g, "").length;
        for (let k = 0; k < Math.round(digits * 2.5) * 2; k++) push(i, NUM_SYL[k % NUM_SYL.length], k % 2 ? DUR.cons : DUR.vowel);
        i = j; continue;
      }
      if (c === "€") { ["O", "I", "K", "O"].forEach(v => push(i, v, DUR.long)); i++; continue; }
      if (c === "%") { ["M", "K", "O", "L", "E", "L"].forEach(v => push(i, v, DUR.cons + 10)); i++; continue; }
      if (/[,;:–—]/.test(c)) { push(i, "X", DUR.comma); i++; continue; }
      if (/[.!?]/.test(c)) { push(i, "X", DUR.stop); i++; continue; }
      if (/\s/.test(c)) { if (out.length && out[out.length - 1].v !== "X") push(i, "X", DUR.space); i++; continue; }
      i++;
    }
    return out;
  }
  function vowelOf(c) { return c === "a" ? "A" : c === "e" || c === "ä" ? "E" : c === "i" || c === "y" ? "I" : c === "o" || c === "ö" ? "O" : "U"; }

  // ---------- Sprech-Ablauf ----------
  let seq = null, learned = 1, lastSpeechEnd = 0;
  const now = () => performance.now();
  function plan(text, rate) {
    const items = toVisemes(text);
    let t = 0;
    for (const it of items) { it.t = t; t += it.d; }
    return { text, items, total: t, rate: Math.min(1.6, Math.max(.6, Number(rate) || 1)), t0: now(), start: now(), bounds: 0, words: wordsOf(text), wIdx: -1 };
  }
  const scale = q => learned / q.rate;
  function wordsOf(text) { const w = []; const re = /\S+/g; let m; while ((m = re.exec(text))) w.push({ a: m.index, b: m.index + m[0].length, t: m[0] }); return w; }
  function speakStart(text, rate, base = 0) { seq = plan(text, rate); seq.live = true; seq.base = base; wake(); }   // base: so viele Wörter kamen schon davor
  function speakBoundary(ci) {
    if (!seq || !seq.live || !Number.isFinite(ci)) return;
    const j = seq.items.findIndex(it => it.c >= ci);
    if (j < 0) return;
    const t = now(), sc = scale(seq), want = seq.items[j].t * sc, have = t - seq.start;
    if (j > 3 && have > 250 && want > 0) learned = Math.min(1.8, Math.max(.6, learned * Math.pow(have / want, .3)));
    seq.t0 = t - seq.items[j].t * scale(seq);
    seq.bounds++;
  }
  function speakEnd() {
    if (seq && seq.live && !seq.bounds) {
      const have = now() - seq.start, est = seq.total * scale(seq);
      if (have > 300 && est > 0) learned = Math.min(1.8, Math.max(.6, learned * Math.pow(have / est, .5)));
    }
    seq = null;
    lastSpeechEnd = now();
  }
  let silentTimer = null;
  function silent(text, rate, done) {
    stop();
    const t = String(text || "").slice(0, 220);
    seq = plan(t, rate);
    wake();
    silentTimer = setTimeout(() => { seq = null; lastSpeechEnd = now(); if (done) done(); }, Math.min(7000, seq.total * scale(seq) + 120));
  }
  function stop() { clearTimeout(silentTimer); seq = null; }
  // aktuelles Mundbild aus dem Ablauf; läuft die Stimme länger als geschätzt, plappert der Mund weiter, bis sie fertig ist
  function sample(t) {
    if (!seq) return null;
    const el = (t - seq.t0) / scale(seq);
    if (el < 0) return { v: "X", c: 0 };
    let lo = 0, hi = seq.items.length - 1, k = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (seq.items[mid].t <= el) { k = mid; lo = mid + 1; } else hi = mid - 1; }
    if (k < 0) return { v: "X", c: 0 };
    const it = seq.items[k];
    if (el > seq.total) return seq.live ? { v: NUM_SYL[Math.floor(el / 90) % NUM_SYL.length], c: seq.text.length } : { v: "X", c: seq.text.length };
    return { v: it.v, c: it.c, fresh: k };
  }

  // ---------- Wort für Wort ----------
  // Meldet, welches Wort gerade gesprochen wird – die Bühne (mia-stage.js) hebt es im Text hervor
  let wordCb = null;
  function words(fn) { wordCb = typeof fn === "function" ? fn : null; }
  function wordAt(c) {
    if (!seq) return;
    let i = seq.words.findIndex(w => c < w.b);
    if (i < 0) i = seq.words.length - 1;
    if (i === seq.wIdx) return;
    seq.wIdx = i;
    if (wordCb) wordCb((seq.base || 0) + i);
  }

  // ---------- Bewegung ----------
  let moodName = "neutral", moodUntil = 0;
  function mood(m, ms = 8000) { moodName = m || "neutral"; moodUntil = now() + ms; wake(); }
  const cur = { open: 0, wide: .36, round: .06, teeth: 0, smile: .55, lid: 0, gx: 0, gy: 0, raise: 0, concern: 0, tilt: 0, nod: 0, hand: 0, joy: 0 };
  let nextBlink = now() + 1800, blinkAt = -1, doubleBlink = false, nextSacc = now() + 900, gaze = [0, 0], nod = 0, lag = 0, lastFresh = -1, waveAt = -1, waveSeen = new WeakSet();
  const refs = new WeakMap();
  function refsOf(svgEl) {
    let r = refs.get(svgEl);
    if (r) return r;
    const q = s => svgEl.querySelector(s), qa = s => [...svgEl.querySelectorAll(s)];
    r = { body: q(".mia-body"), head: q(".mia-head"), hair: q(".mia-hair-b"), ear: q(".mia-ear"), eyes: qa(".mia-eye"), low: qa(".mia-low"), iris: qa(".mia-iris"), lids: qa(".mia-lid"), lashes: qa(".mia-lash"), brows: qa(".mia-brow"),
      lips: q(".mia-lips"), inner: q(".mia-inner"), teeth: q(".mia-teeth"), tongue: q(".mia-tongue"), mclip: q(".mia-mclip"), hand: q(".mia-hand") };
    refs.set(svgEl, r);
    return r;
  }
  const f1 = x => Math.round(x * 100) / 100;
  // Mund aus Öffnung, Breite, Rundung, Zähnen und Lächeln
  function mouthPaths(p) {
    const cx = 100, cy = 118.4, w = 5.4 + 3.4 * p.wide - 3 * p.round, h = 11 * p.open, s = 2.2 * p.smile;
    if (h < 1.1) { const d = `M${f1(cx - w)} ${f1(cy - s * .8)}Q${cx} ${f1(cy + s * 1.3)} ${f1(cx + w)} ${f1(cy - s * .8)}`; return { lips: d, inner: "", teeth: "", clip: "", tongue: [0, 0, cy] }; }
    const yT = cy - 1.6 - s * .5, r = p.round, bow = .9 * (1 - r);   // oben fast gerade, unten rund – so öffnet sich ein Anime-Mund
    const shape = `M${f1(cx - w)} ${f1(yT)}C${f1(cx - w * .5)} ${f1(yT - bow - 2 * r)} ${f1(cx + w * .5)} ${f1(yT - bow - 2 * r)} ${f1(cx + w)} ${f1(yT)}C${f1(cx + w * (.86 + .2 * r))} ${f1(yT + h * 1.24)} ${f1(cx - w * (.86 + .2 * r))} ${f1(yT + h * 1.24)} ${f1(cx - w)} ${f1(yT)}Z`;
    const th = Math.min(3, h * .3) * p.teeth;
    return { lips: shape, inner: shape, clip: shape, teeth: th < .4 ? "" : `M${f1(cx - w)} ${f1(yT - 3)}H${f1(cx + w)}V${f1(yT + th)}Q${cx} ${f1(yT + th + .6)} ${f1(cx - w)} ${f1(yT + th)}Z`,
      tongue: h < 3 ? [0, 0, cy] : [f1(w * .62), f1(h * .3), f1(yT + h * .86)] };
  }
  // Wimpernbogen als Fläche (außen kräftig, innen fein) in drei Formen: offen, geschlossen und fröhlich zugekniffen (^ ^)
  const OPEN = [67.6, 96.4, 69.6, 86.6, 76, 80.4, 83.6, 80.4, 90, 80.4, 93.8, 85, 95, 92.4, 92.8, 87.4, 89.4, 84.2, 83.8, 84.4, 77.8, 84.6, 73.6, 89.4, 71.8, 97.6];
  const SHUT = [68, 98.4, 72.6, 105.4, 78, 108, 83.6, 108, 89, 108, 93, 105, 95.2, 100, 92, 103.4, 88.6, 105, 83.6, 105, 78.4, 105, 74.4, 102.8, 71.4, 98.6];
  const JOY = [68.4, 103.6, 72.6, 94.6, 78, 90.6, 83.6, 90.6, 89.4, 90.6, 93.6, 94.4, 96.2, 102.6, 92.6, 97.6, 88.8, 94.4, 83.6, 94.4, 78.6, 94.4, 74.8, 97.8, 71.6, 104.6];
  function lidPaths(side, lid, joy = 0) {
    const m = side === "l" ? x => x : x => 200 - x;
    const k = OPEN.map((v, i) => { const c = v + (SHUT[i] - v) * lid; return c + (JOY[i] - c) * joy; }), q = k.map((v, i) => f1(i % 2 ? v : m(v)));
    const wing = lid < .6 && joy < .5 ? `M${q[0]} ${q[1]}L${f1(m(k[0] - 3.4))} ${f1(k[1] - 3.2)}L${f1(m(k[0] + 1.6))} ${f1(k[1] - 5)}ZM${f1(m(k[0] + 1))} ${f1(k[1] + 1.4)}L${f1(m(k[0] - 3))} ${f1(k[1] + .8)}L${f1(m(k[0] + .8))} ${f1(k[1] - 2.2)}Z` : "";
    return { lash: `M${q[0]} ${q[1]}C${q[2]} ${q[3]} ${q[4]} ${q[5]} ${q[6]} ${q[7]}C${q[8]} ${q[9]} ${q[10]} ${q[11]} ${q[12]} ${q[13]}C${q[14]} ${q[15]} ${q[16]} ${q[17]} ${q[18]} ${q[19]}C${q[20]} ${q[21]} ${q[22]} ${q[23]} ${q[24]} ${q[25]}Z${wing}`,
      lid: lid < .03 ? "" : `M${f1(m(64))} 76H${f1(m(100))}V${q[13]}L${q[12]} ${q[13]}C${q[14]} ${q[15]} ${q[16]} ${q[17]} ${q[18]} ${q[19]}C${q[20]} ${q[21]} ${q[22]} ${q[23]} ${q[24]} ${q[25]}L${f1(m(64))} ${q[25]}Z` };
  }
  const ease = (c, t, dt, tau) => c + (t - c) * (1 - Math.exp(-dt / tau));
  let last = now(), running = false, timer = null;
  function tick() {
    running = false;
    const t = now(), dt = Math.min(64, t - last);
    last = t;
    const svgs = [...document.querySelectorAll("svg.mia-av")].filter(s => s.getClientRects().length);
    if (document.visibilityState === "hidden" || !svgs.length) return;
    const calm = still(), main = svgs[0], cls = main.classList;
    const talking = !!seq, listening = cls.contains("is-listening"), thinking = cls.contains("is-thinking");
    for (const s of svgs) if (s.classList.contains("is-wave") && !waveSeen.has(s)) { waveSeen.add(s); waveAt = t; }
    for (const s of svgs) if (!s.classList.contains("is-wave")) waveSeen.delete(s);
    const waving = waveAt > 0 && t - waveAt < 3000 && !calm;
    if (moodName !== "neutral" && t > moodUntil) moodName = "neutral";
    // Ziele
    const sm = sample(t), vis = V[sm ? sm.v : "X"];
    if (sm && sm.fresh !== undefined && sm.fresh !== lastFresh) { lastFresh = sm.fresh; if (VOWEL.has(sm.v) && vis[0] > .6 && !calm && Math.random() < .35) nod = .9 + Math.random() * .8; }
    if (sm) wordAt(sm.c);
    const wink = moodName === "wink" && t < moodUntil, strict = moodName === "strict", surprise = moodName === "surprise";
    const happy = moodName === "happy" || moodName === "wink" || waving, concern = moodName === "concern";
    const oh = surprise && !talking, tg = { open: oh ? .42 : vis[0], wide: oh ? .1 : vis[1] + (sm ? 0 : strict ? -.1 : .12), round: oh ? .95 : vis[2], teeth: oh ? 0 : vis[3],
      smile: talking ? (happy ? .55 : concern || strict ? 0 : .3) : thinking ? .25 : happy ? 1 : concern ? -.3 : strict ? -.75 : listening ? .7 : .6,
      raise: surprise ? 1.7 : waving ? .9 : listening ? .55 : thinking ? .7 : happy ? .45 : strict ? -.9 : 0, concern: concern ? 1.25 : strict ? -1.6 : 0, tilt: listening ? 5.5 : thinking ? -4 : 0 };
    // Blinzeln (auch doppelt), Blickwechsel
    const joyful = !calm && !talking && (moodName === "happy" || waving) ? 1 : 0;   // ^ ^ nur, wenn sie gerade nicht spricht
    let lid = strict ? .26 : concern ? .1 : 0;
    if (!calm) {
      if (t > nextBlink && blinkAt < 0) { blinkAt = t; doubleBlink = Math.random() < .2; }
      if (blinkAt >= 0) {
        const b = t - blinkAt;
        lid = Math.max(lid, b < 70 ? b / 70 : b < 180 ? 1 - (b - 70) / 110 : 0);
        if (b >= 180) { if (doubleBlink) { doubleBlink = false; blinkAt = t + 60; } else { blinkAt = -1; nextBlink = t + 2200 + Math.random() * 3800; } }
      }
      if (t > nextSacc) {
        nextSacc = t + (talking ? 1200 : 800) + Math.random() * (talking ? 2600 : 2400);
        const far = !talking && Math.random() < .25;
        gaze = thinking ? [-1.3, -1.7] : listening ? [0, .2] : [(Math.random() - .5) * (far ? 3.2 : 1.4), (Math.random() - .5) * (far ? 1.8 : .9)];
      }
      if (thinking) gaze = [-1.3, -1.7];
    } else gaze = [0, 0];
    cur.open = ease(cur.open, tg.open, dt, 38); cur.wide = ease(cur.wide, tg.wide, dt, 50); cur.round = ease(cur.round, tg.round, dt, 50); cur.teeth = ease(cur.teeth, tg.teeth, dt, 45);
    cur.smile = ease(cur.smile, tg.smile, dt, 160); cur.raise = ease(cur.raise, tg.raise, dt, 140); cur.concern = ease(cur.concern, tg.concern, dt, 200);
    cur.tilt = ease(cur.tilt, calm ? 0 : tg.tilt, dt, 260); cur.joy = ease(cur.joy, joyful, dt, 45); cur.gx = ease(cur.gx, gaze[0], dt, 28); cur.gy = ease(cur.gy, gaze[1], dt, 28);
    nod = ease(nod, 0, dt, 180); cur.hand = ease(cur.hand, waving ? 1 : 0, dt, 120);
    const breath = calm ? 0 : Math.sin(t / 4200 * Math.PI * 2) * .8;
    const sway = calm ? 0 : Math.sin(t * .0011) * 1.1 + Math.sin(t * .0027 + 1.3) * .5;
    const rot = sway + cur.tilt + (calm ? 0 : nod * (Math.sin(t * .01) > 0 ? .6 : -.6)), hy = breath * .6 + (calm ? 0 : nod * .7);
    lag = ease(lag, rot, dt, 150);   // Haare und Ohrring folgen dem Kopf etwas später
    const mp = mouthPaths(cur), winkNow = wink && moodUntil - t > 300, lp = { l: lidPaths("l", lid, cur.joy), r: lidPaths("r", lid, winkNow ? 1 : cur.joy) }, shut = { l: cur.joy > .5, r: winkNow || cur.joy > .5 };
    const bt = `translate(0 ${f1(-cur.raise * 2.2)})`;
    for (const s of svgs) {
      const r = refsOf(s);
      if (r.body) r.body.setAttribute("transform", `translate(0 ${f1(breath)})`);
      if (r.head) r.head.setAttribute("transform", `translate(0 ${f1(hy)}) rotate(${f1(rot)} 100 128)`);
      if (r.hair) r.hair.setAttribute("transform", `translate(0 ${f1(hy)}) rotate(${f1(lag)} 100 128)`);
      if (r.ear) r.ear.setAttribute("transform", `rotate(${f1((lag - rot) * 5 - rot)} 136.4 112)`);
      for (const i of r.iris) i.setAttribute("transform", `translate(${f1(cur.gx)} ${f1(cur.gy)})`);
      for (const e of r.lids) e.setAttribute("d", lp[e.dataset.side].lid);
      for (const e of r.lashes) e.setAttribute("d", lp[e.dataset.side].lash);
      for (const e of r.brows) e.setAttribute("transform", `${bt} rotate(${f1((e.dataset.side === "l" ? -8 : 8) * cur.concern)} ${e.dataset.side === "l" ? "77 81" : "123 81"})`);
      r.eyes.forEach((e, i) => e.setAttribute("opacity", shut[i ? "r" : "l"] ? 0 : 1)); r.low.forEach((e, i) => e.setAttribute("opacity", shut[i ? "r" : "l"] ? 0 : 1));
      if (s.dataset.mood !== moodName) s.dataset.mood = moodName;
      if (r.lips) { r.lips.setAttribute("d", mp.lips); r.inner.setAttribute("d", mp.inner); r.teeth.setAttribute("d", mp.teeth); r.mclip.setAttribute("d", mp.clip || "M0 0"); }
      if (r.tongue) { r.tongue.setAttribute("rx", mp.tongue[0]); r.tongue.setAttribute("ry", mp.tongue[1]); r.tongue.setAttribute("cy", mp.tongue[2]); }
      if (r.hand) { r.hand.setAttribute("opacity", f1(cur.hand)); r.hand.setAttribute("transform", `rotate(${f1(waving ? Math.sin((t - waveAt) / 420 * Math.PI * 2) * 16 : 0)} 146 232)`); }
    }
    schedule(talking || listening || thinking || waving || blinkAt >= 0 || t - lastSpeechEnd < 600 || Math.abs(cur.open) > .02 || cur.hand > .02);
  }
  // schnell (Bildwiederholung) beim Sprechen, Zuhören, Winken und Blinzeln, sonst ruhig alle 120 ms
  function schedule(fast) {
    if (running) return;
    running = true;
    clearTimeout(timer);
    if (fast) requestAnimationFrame(tick); else timer = setTimeout(() => requestAnimationFrame(tick), 120);
  }
  function wake() { if (!running) schedule(true); else { clearTimeout(timer); running = false; schedule(true); } }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wake(); });
  if (mq && mq.addEventListener) mq.addEventListener("change", wake);
  // erste Zeichnung, sobald eine Figur im Dokument steht
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wake); else setTimeout(wake, 0);

  window.DTD.miaFace = { svg, speakStart, speakBoundary, speakEnd, silent, stop, mood, words, wake, toVisemes, mouthPaths };
})();

/* Lapbook-PWA – Rechenkern (ohne Oberfläche).
   Läuft im Browser (global LBCore) und in Node (require) für Tests. */
(function (root) {
  'use strict';

  // ---------- Kriterien ----------
  const LEVELS = [
    { p: 0, kurz: 'fehlt', text: 'fehlt oder ist nicht erkennbar' },
    { p: 1, kurz: 'teilweise', text: 'teilweise vorhanden, unvollständig, unklar oder nur teilweise passend' },
    { p: 2, kurz: 'klar', text: 'klar vorhanden, passend und verständlich' },
  ];
  const WERBUNG = ['Einfallsreiche Überschrift', 'Werbeslogan', 'Appell an mögliche Bewohner:innen'];
  const GESTALTUNG = [
    'Das Lapbook ist gut lesbar.',
    'Das Lapbook ist übersichtlich und sinnvoll aufgebaut.',
    'Die Gestaltung ist ansprechend, zum Beispiel durch Farben.',
    'Bilder, Symbole oder Zeichnungen passen zum Inselthema.',
    'Mindestens eine selbst angefertigte Zeichnung ist vorhanden und passt zum Thema (z. B. Inselkarte).',
    'Kreative Lapbook-Elemente sind vorhanden (z. B. Klappen, Taschen, Drehscheiben, Mini-Hefte).',
  ];
  const N_INSEL = 6, N_WERBUNG = 3, N_GESTALTUNG = 6;
  const N_GESAMT = N_INSEL + N_WERBUNG + N_GESTALTUNG; // 15 Werte pro Lapbook
  const MAX_ROH = 30; // reine Summe 0/1/2 (so sehen es die Schüler:innen)
  // Gewichtung (18.12.2026): Insel-Kriterien (Inhalt) zählen doppelt → max. 24 + 6 + 12 = 42
  const GEWICHT = { insel: 2, werbung: 1, gestaltung: 1 };
  const MAX_REGULAER = N_INSEL * 2 * GEWICHT.insel + N_WERBUNG * 2 * GEWICHT.werbung + N_GESTALTUNG * 2 * GEWICHT.gestaltung;
  const KUERZEN_AB = 5; // ab so vielen Schülerwertungen: höchste und niedrigste streichen (18.12.2026)

  // Notengrenzen = Untergrenzen in ganzen Prozent (Tabelle der Lehrkraft, 18.12.2026).
  // Vorher wird kaufmännisch auf ganze Prozent gerundet (ab ,5 auf), bestätigt 18.12.2026.
  const NOTEN = [
    { note: 1, name: 'sehr gut', ab: 95 },
    { note: 2, name: 'gut', ab: 80 },
    { note: 3, name: 'befriedigend', ab: 65 },
    { note: 4, name: 'ausreichend', ab: 50 },
    { note: 5, name: 'mangelhaft', ab: 25 },
    { note: 6, name: 'ungenügend', ab: 0 },
  ];

  // ---------- Base64url mit UTF-8 ----------
  function b64urlEncode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  // ---------- Zettel (Lehrkraft → Schüler-iPad) ----------
  // slip = { v:1, r:'R1', t:'T7K2', l:[{ i:'L2', n:'DVSLI', k:['Wasser','',...6] }, ...3] }
  // Enthält KEINE Namen von Schüler:innen.
  function encodeSlip(slip) { return b64urlEncode(JSON.stringify(slip)); }

  function decodeSlip(code) {
    let s;
    try { s = JSON.parse(b64urlDecode(code)); } catch (e) { throw new Error('Zettel-Code nicht lesbar'); }
    if (!s || s.v !== 1 || typeof s.t !== 'string' || !Array.isArray(s.l) || s.l.length !== 3)
      throw new Error('Zettel-Code unvollständig');
    s.l.forEach(lb => {
      if (!lb.i || !Array.isArray(lb.k) || lb.k.length !== N_INSEL) throw new Error('Lapbook-Daten fehlerhaft');
      lb.k = lb.k.map(x => String(x || '').trim());
    });
    return s;
  }

  // ---------- Ergebnis (Schüler-iPad → Lehrkraft, per QR) ----------
  // rating = { lapbook:'L2', island:[0|1|2|null x6], advertising:[x3], design:[x6] }
  // null bei island = Feld "nicht angegeben" (zählt 0, wird als '-' übertragen)
  // Format: LB1|R1|T7K2|L2:21-012212212221|L4:...|L6:...
  function ratingToDigits(r) {
    const all = [...r.island, ...r.advertising, ...r.design];
    return all.map(v => (v === null ? '-' : String(v))).join('');
  }
  function encodeResult(round, token, ratings) {
    return ['LB1', round, token, ...ratings.map(r => r.lapbook + ':' + ratingToDigits(r))].join('|');
  }
  function decodeResult(text) {
    const parts = String(text).trim().split('|');
    if (parts[0] !== 'LB1') throw new Error('Kein Lapbook-Abgabecode');
    if (parts.length < 4) throw new Error('Abgabe unvollständig');
    const [, round, token, ...rest] = parts;
    const ratings = rest.map(p => {
      const m = /^([A-Za-z0-9]+):([012-]{15})$/.exec(p);
      if (!m) throw new Error('Bewertung fehlerhaft: ' + p);
      const d = m[2].split('').map(c => (c === '-' ? null : Number(c)));
      if (d.slice(N_INSEL).some(v => v === null)) throw new Error('Leere Werbe-/Gestaltungswertung');
      return {
        lapbook: m[1],
        island: d.slice(0, N_INSEL),
        advertising: d.slice(N_INSEL, N_INSEL + N_WERBUNG),
        design: d.slice(N_INSEL + N_WERBUNG),
      };
    });
    return { round, token, ratings };
  }

  // ---------- Punkte & Noten ----------
  function ratingPoints(r) {
    const sum = a => a.reduce((s, v) => s + (v || 0), 0);
    const insel = sum(r.island), werbung = sum(r.advertising), gestaltung = sum(r.design);
    const gewertet = GEWICHT.insel * insel + GEWICHT.werbung * werbung + GEWICHT.gestaltung * gestaltung;
    return { insel, werbung, gestaltung, gesamt: insel + werbung + gestaltung, gewertet };
  }

  // Gekürzter Mittelwert: ab KUERZEN_AB Wertungen die höchste und die niedrigste weglassen.
  // Gibt die gezählten Wertungen zurück (für Durchschnitt und Rückmeldebogen) und die gestrichenen.
  function kuerze(studentRatings) {
    const mit = studentRatings.map(r => ({ r, p: ratingPoints(r).gewertet })).sort((a, b) => a.p - b.p);
    if (mit.length < KUERZEN_AB) return { gezaehlt: mit.map(x => x.r), gestrichen: [] };
    return { gezaehlt: mit.slice(1, -1).map(x => x.r), gestrichen: [mit[0].p, mit[mit.length - 1].p] };
  }

  // Durchschnitt je Kriterium (leere Insel-Felder = 0). Für den Rückmeldebogen.
  function kriterienSchnitt(ratings) {
    const n = ratings.length;
    const avg = f => (n ? ratings[0][f].map((_, i) => ratings.reduce((s, r) => s + (r[f][i] || 0), 0) / n) : null);
    return { island: avg('island'), advertising: avg('advertising'), design: avg('design') };
  }

  // Ganze Prozent, ab ,5 aufrunden. Die Vorrundung fängt Rechenrauschen ab (94,49999… → 94,5 → 95).
  function roundPercent(percent) { return Math.round(Math.round(percent * 1e4) / 1e4); }

  function gradeFor(percent, table) {
    const t = table || NOTEN;
    const p = roundPercent(percent);
    for (const g of t) if (p >= g.ab) return g;
    return t[t.length - 1];
  }

  // teacherRating: rating oder null; studentRatings: Liste; bonus: bool
  // Punkte sind gewichtet (max. MAX_REGULAER). Schüler-Ø als gekürzter Mittelwert.
  function evaluate(teacherRating, studentRatings, bonus) {
    const n = studentRatings.length;
    const { gezaehlt, gestrichen } = kuerze(studentRatings);
    const sAvg = gezaehlt.length ? gezaehlt.reduce((s, r) => s + ratingPoints(r).gewertet, 0) / gezaehlt.length : null;
    const teacher = teacherRating ? ratingPoints(teacherRating).gewertet : null;
    const basis = { n, nGezaehlt: gezaehlt.length, gestrichen, gezaehlt, sAvg, teacher };
    if (teacher === null) return Object.assign(basis, { vollstaendig: false });
    const nurLehrkraft = n === 0; // Entscheidung 18.12.: ohne Rückläufe zählt Lehrkraft 100 %
    const gewichtet = nurLehrkraft ? teacher : 0.7 * teacher + 0.3 * sAvg;
    const b = bonus ? 1 : 0;
    const gesamt = gewichtet + b;
    const prozent = gesamt / MAX_REGULAER * 100;
    return Object.assign(basis, { nurLehrkraft, gewichtet, bonus: b, gesamt, prozent,
      prozentGerundet: roundPercent(prozent), note: gradeFor(prozent), vollstaendig: true });
  }

  // ---------- Kennungen ----------
  // Zufälliger Kurzcode, nur gut unterscheidbare Zeichen (kein 0/O, 1/I/L, 2/Z, 5/S, 6/G, 8/B, Q).
  const TOKEN_ZEICHEN = 'ACDEFHJKMNPRTUVWXY3479';
  function makeToken(vorhanden, rnd, laenge) {
    rnd = rnd || Math.random; laenge = laenge || 4;
    const belegt = new Set(vorhanden || []);
    for (let i = 0; i < 10000; i++) {
      let t = '';
      for (let k = 0; k < laenge; k++) t += TOKEN_ZEICHEN[Math.floor(rnd() * TOKEN_ZEICHEN.length)];
      if (!belegt.has(t)) return t;
    }
    throw new Error('Keine freie Kennung gefunden');
  }

  // ---------- Zuteilung ----------
  // students: [{ id, group }], lapbooks: [{ id, group }]
  // Jede:r bekommt `per` Lapbooks, nie das der eigenen Gruppe; Rücklauf möglichst gleich.
  function assign(students, lapbooks, per, seed) {
    per = per || 3;
    let rnd = mulberry32(seed == null ? Date.now() : seed);
    let best = null;
    for (let versuch = 0; versuch < 200; versuch++) {
      const count = Object.fromEntries(lapbooks.map(l => [l.id, 0]));
      const result = {};
      // Schüler mit den wenigsten Optionen zuerst (große Gruppen), sonst zufällig
      const order = shuffle(students.slice(), rnd).sort((a, b) =>
        lapbooks.filter(l => l.group !== b.group).length - lapbooks.filter(l => l.group !== a.group).length);
      for (const s of order) {
        const opts = shuffle(lapbooks.filter(l => l.group !== s.group), rnd)
          .sort((a, b) => count[a.id] - count[b.id]);
        const pick = opts.slice(0, per).map(l => l.id);
        pick.forEach(id => count[id]++);
        result[s.id] = pick;
      }
      const vals = Object.values(count);
      const spread = Math.max(...vals) - Math.min(...vals);
      if (!best || spread < best.spread) best = { result, count, spread };
      if (spread <= 1) break;
    }
    return best;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, rnd) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  const API = { LEVELS, WERBUNG, GESTALTUNG, NOTEN, N_INSEL, N_WERBUNG, N_GESTALTUNG, N_GESAMT, MAX_REGULAER, MAX_ROH, GEWICHT, KUERZEN_AB,
    kuerze, kriterienSchnitt,
    encodeSlip, decodeSlip, encodeResult, decodeResult, ratingPoints, roundPercent, gradeFor, evaluate,
    makeToken, TOKEN_ZEICHEN, assign, mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.LBCore = API;
})(typeof self !== 'undefined' ? self : this);

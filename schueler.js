/* Lapbook-PWA – Schüleransicht.
   Wird über den persönlichen Zettel-QR geöffnet: index.html#z=<Code>.
   Der Teil nach # wird nicht an den Server (GitHub Pages) geschickt. */
(function () {
  'use strict';
  const C = window.LBCore;
  const app = document.getElementById('app');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let slip = null, state = null, key = null;

  // ---------- Laden ----------
  function start() {
    const m = /[#&]z=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) {
      // Ohne Zettel und nicht vom Home-Bildschirm: zuerst die Installations-Anleitung
      let ohne = false; try { ohne = sessionStorage.getItem('lb_ohne_install') === '1'; } catch (e) {}
      if (!window.LBPwa.istInstalliert() && !ohne)
        return window.LBPwa.installAnleitung(app, { weiter: () => { try { sessionStorage.setItem('lb_ohne_install', '1'); } catch (e) {} screenOhneZettel(); } });
      return screenOhneZettel();
    }
    try { slip = C.decodeSlip(m[1]); } catch (e) { return screenFehler(e.message); }
    key = 'lb_' + slip.r + '_' + slip.t;
    state = load() || neu();
    if (state.abgegeben) return screenQR();
    screenUebersicht();
  }
  function neu() {
    const ratings = {};
    slip.l.forEach(lb => {
      ratings[lb.i] = {
        island: lb.k.map(name => (name ? undefined : null)), // null = nicht angegeben
        advertising: Array(C.N_WERBUNG).fill(undefined),
        design: Array(C.N_GESTALTUNG).fill(undefined),
      };
    });
    return { ratings, abgegeben: false };
  }
  // Zwischenspeichern, damit ein Neuladen von Safari nichts verliert
  function save() { try { localStorage.setItem(key, JSON.stringify(state, (k, v) => v === undefined ? -1 : v)); } catch (e) {} }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(key));
      if (!s) return null;
      Object.values(s.ratings).forEach(r => ['island', 'advertising', 'design'].forEach(f => {
        r[f] = r[f].map(v => (v === -1 ? undefined : v));
      }));
      return s;
    } catch (e) { return null; }
  }

  // ---------- Hilfen ----------
  const offen = r => [...r.island, ...r.advertising, ...r.design].filter(v => v === undefined).length;
  const fertig = id => offen(state.ratings[id]) === 0;
  const anzahlFertig = () => slip.l.filter(lb => fertig(lb.i)).length;
  const progress = () => '<div class="progress">' + slip.l.map(lb => `<span class="${fertig(lb.i) ? 'done' : ''}"></span>`).join('') + '</div>';

  // ---------- Bildschirme ----------
  // Kamera-Bereich zum Scannen des persönlichen Zettels (in der App selbst)
  const kameraBox = () => `<div class="card scanbox">
      <video id="video" playsinline muted hidden></video>
      <div id="meldung" class="meldung" hidden></div>
      <button class="btn wide" id="kamera">Kamera öffnen</button></div>`;
  function kameraAn() {
    const video = document.getElementById('video'), meld = document.getElementById('meldung'), knopf = document.getElementById('kamera');
    const zeige = (txt, gut) => { meld.hidden = false; meld.textContent = txt; meld.className = 'meldung' + (gut === false ? ' schlecht' : ''); };
    const sc = window.LBPwa.scanner(video, text => {
      const m = /#.*\bz=([A-Za-z0-9_-]+)/.exec(text);
      if (!m) return zeige('Das ist kein Bewertungs-Zettel. Halte deinen persönlichen Zettel in die Kamera.', false);
      sc.stop(); location.hash = 'z=' + m[1];   // löst Neuladen mit dem Zettel aus
    });
    knopf.onclick = async () => {
      if (sc.laeuft()) { sc.stop(); video.hidden = true; knopf.textContent = 'Kamera öffnen'; meld.hidden = true; return; }
      try { await sc.start(); video.hidden = false; knopf.textContent = 'Kamera schließen'; zeige('Halte deinen Zettel mit dem QR-Code in die Kamera.'); }
      catch (e) { zeige('Kein Kamerazugriff: ' + e.message + '. Du kannst den Zettel auch mit der Kamera-App scannen.', false); }
    };
  }
  function screenOhneZettel() {
    app.innerHTML = `<h1>Lapbook-Bewertung</h1>
      <p>Scanne deinen <b>persönlichen Zettel</b>. Dann öffnet sich hier deine Bewertung.</p>
      ${kameraBox()}`;
    kameraAn();
  }
  function screenFehler(msg) {
    app.innerHTML = `<h1>Das hat nicht geklappt</h1>
      <div class="hinweis">${esc(msg)}. Bitte scanne deinen Zettel noch einmal oder frag deine Lehrkraft.</div>
      ${kameraBox()}`;
    kameraAn();
  }

  function screenUebersicht() {
    const n = anzahlFertig();
    app.innerHTML = `<h1>Deine Lapbooks</h1>
      <p class="mute">Du bewertest drei Lapbooks. ${n === 3 ? 'Alle fertig!' : `Noch ${3 - n} von 3 offen.`}</p>
      ${progress()}
      ${slip.l.map(lb => {
        const o = offen(state.ratings[lb.i]);
        const badge = o === 0 ? '<span class="badge done">fertig ✓</span>'
          : (o < C.N_GESAMT ? `<span class="badge part">noch ${o} offen</span>` : '<span class="badge">noch nicht begonnen</span>');
        return `<button class="lb" data-id="${esc(lb.i)}"><b>${esc(lb.n)}</b>${badge}</button>`;
      }).join('')}
      <div class="bar"><div class="inner">
        <button class="btn" id="weiter" ${n === 3 ? '' : 'disabled'}>Zur Kontrolle</button>
      </div></div>`;
    app.querySelectorAll('.lb').forEach(b => b.onclick = () => screenBewerten(b.dataset.id));
    document.getElementById('weiter').onclick = screenKontrolle;
    scrollTo(0, 0);
  }

  function stufenButtons(bereich, idx, wert) {
    return '<div class="stufen">' + C.LEVELS.map(l =>
      `<button data-b="${bereich}" data-i="${idx}" data-p="${l.p}" class="${wert === l.p ? 'sel' : ''}">
        <b>${l.p}</b><small>${esc(l.kurz)}</small></button>`).join('') + '</div>';
  }

  function screenBewerten(id) {
    const lb = slip.l.find(x => x.i === id);
    const r = state.ratings[id];
    const krit = (bereich, idx, name, wert) =>
      `<div class="krit" id="k-${bereich}-${idx}"><div class="name">${esc(name)}</div>${stufenButtons(bereich, idx, wert)}</div>`;

    app.innerHTML = `<h1>${esc(lb.n)}</h1>
      <div class="card legende">
        ${C.LEVELS.map(l => `<div><b>${l.p} ${l.p === 1 ? "Punkt" : "Punkte"}:</b> ${esc(l.text)}</div>`).join('')}
      </div>
      <h2>A. Insel-Kriterien</h2>
      <p class="mute">Die Kriterien, die die Gruppe in ihrem Lapbook erklärt.</p>
      ${lb.k.map((name, i) => name ? krit('island', i, name, r.island[i])
        : `<div class="krit leer"><div class="name">Kriterium ${i + 1}: nicht angegeben</div>zählt automatisch 0 Punkte</div>`).join('')}
      <h2>B. Werbung</h2>
      ${C.WERBUNG.map((name, i) => krit('advertising', i, name, r.advertising[i])).join('')}
      <h2>C. Gestaltung</h2>
      ${C.GESTALTUNG.map((name, i) => krit('design', i, name, r.design[i])).join('')}
      <div class="bar"><div class="inner">
        <button class="btn ghost" id="zurueck">Zurück</button>
        <button class="btn" id="fertig">Fertig</button>
      </div></div>`;

    app.querySelectorAll('.stufen button').forEach(b => b.onclick = () => {
      r[b.dataset.b][+b.dataset.i] = +b.dataset.p;
      save();
      b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
      b.closest('.krit').classList.remove('missing');
    });
    document.getElementById('zurueck').onclick = screenUebersicht;
    document.getElementById('fertig').onclick = () => {
      const fehlt = [];
      ['island', 'advertising', 'design'].forEach(f => r[f].forEach((v, i) => { if (v === undefined) fehlt.push(`k-${f}-${i}`); }));
      if (!fehlt.length) return screenUebersicht();
      fehlt.forEach(k => document.getElementById(k).classList.add('missing'));
      document.getElementById(fehlt[0]).scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    scrollTo(0, 0);
  }

  function screenKontrolle() {
    const rows = slip.l.map(lb => {
      const p = C.ratingPoints(state.ratings[lb.i]);
      return `<tr><td>${esc(lb.n)}</td><td class="n">${p.insel}/12</td><td class="n">${p.werbung}/6</td>
        <td class="n">${p.gestaltung}/12</td><td class="n"><b>${p.gesamt}/30</b></td></tr>`;
    }).join('');
    app.innerHTML = `<h1>Kontrolle</h1>
      <p class="mute">Schau noch einmal drüber. Tippe auf ein Lapbook, wenn du etwas ändern willst.</p>
      <div class="card"><table class="sum">
        <tr><th>Lapbook</th><th class="n">Insel</th><th class="n">Werbung</th><th class="n">Gestaltung</th><th class="n">Gesamt</th></tr>
        ${rows}</table></div>
      ${slip.l.map(lb => `<button class="lb" data-id="${esc(lb.i)}"><b>${esc(lb.n)}</b><span class="badge">ändern</span></button>`).join('')}
      <div class="bar"><div class="inner">
        <button class="btn ghost" id="zurueck">Zurück</button>
        <button class="btn" id="abgeben">Abgeben</button>
      </div></div>`;
    app.querySelectorAll('.lb').forEach(b => b.onclick = () => screenBewerten(b.dataset.id));
    document.getElementById('zurueck').onclick = screenUebersicht;
    document.getElementById('abgeben').onclick = () => { state.abgegeben = true; save(); screenQR(); };
    scrollTo(0, 0);
  }

  function ergebnisCode() {
    return C.encodeResult(slip.r, slip.t, slip.l.map(lb => Object.assign({ lapbook: lb.i }, state.ratings[lb.i])));
  }

  function screenQR() {
    const qr = qrcode(0, 'M');
    qr.addData(ergebnisCode());
    qr.make();
    app.innerHTML = `<h1>Geschafft! 🎉</h1>
      <p>Dein Abgabe-Code ist bereit. <b>Zeig ihn deiner Lehrkraft</b> zum Scannen.</p>
      <div class="qr">${qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true })}</div>
      <p class="mute">Deine Bewertung ist übertragen, sobald die Lehrkraft den Code gescannt hat.</p>
      <button class="link" id="aendern">Doch noch etwas ändern</button>`;
    document.getElementById('aendern').onclick = () => {
      if (!confirm('Wenn du etwas änderst, musst du danach den neuen Code noch einmal zeigen. Ändern?')) return;
      state.abgegeben = false; save(); screenKontrolle();
    };
  }

  window.addEventListener('hashchange', () => location.reload());
  start();
})();

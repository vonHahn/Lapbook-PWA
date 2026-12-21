/* Lapbook-PWA – Lehreransicht (Etappe 4).
   Alles bleibt im Speicher dieses Geräts (localStorage) und im JSON-Export.
   Echte Namen sind ausdrücklich erwünscht (Entscheidung 20.12.2026). */
(function () {
  'use strict';
  const C = window.LBCore;
  const app = document.getElementById('app');
  const tabsEl = document.getElementById('tabs');
  const printEl = document.getElementById('print');
  const KEY = 'lb_lehrer_v1';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id);

  // ---------- Daten ----------
  // lapbooks: [{ id:'L1', name, k:[6 Insel-Kriterien] }]
  // students: [{ t:'K7MX', name, lb:'L1' }]        lb = eigene Gruppe (= eigenes Lapbook)
  // zuteilung: { erstellt, sig, map:{ K7MX:['L2','L4','L6'] } } | null
  // abgaben: { K7MX: { code, zeit } }
  // lehrer: { L1: { island:[0|1|2|null x6], advertising:[x3], design:[x6] } }   null = noch nicht bewertet
  // bonus: { L1: true }
  function leer() {
    return {
      v: 1, runde: 'R1',
      lapbooks: [1, 2, 3, 4, 5, 6].map(i => ({ id: 'L' + i, name: '', k: Array(C.N_INSEL).fill('') })),
      students: [], zuteilung: null, abgaben: {}, lehrer: {}, bonus: {}, gedruckt: null, exportiert: null,
    };
  }
  let S = load() || leer();
  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { alert('Speichern auf diesem Gerät fehlgeschlagen. Bitte sofort exportieren!'); }
  }

  const lbById = id => S.lapbooks.find(l => l.id === id);
  const lbNr = id => 'Lapbook ' + String(id).replace(/^L/, '');
  const lbName = id => { const l = lbById(id); return l && l.name ? l.name : lbNr(id); };
  const studByT = t => S.students.find(s => s.t === t);
  // Signatur für "Zuteilung noch gültig?"
  const strukturSig = () => JSON.stringify([S.lapbooks.map(l => l.id), S.students.map(s => [s.t, s.lb])]);
  // Signatur für "Gedruckte Zettel noch aktuell?"
  const zettelSig = () => JSON.stringify([S.runde, S.zuteilung && S.zuteilung.map, S.lapbooks.map(l => [l.id, l.name, l.k])]);
  const zuteilungOk = () => S.zuteilung && S.zuteilung.sig === strukturSig();
  const anzahlAbgaben = () => Object.keys(S.abgaben).length;

  // Strukturänderung (Lapbook/Schüler hinzufügen, entfernen, Gruppe ändern)
  function aendereStruktur(fn) {
    if (anzahlAbgaben()) {
      alert('Es sind schon Abgaben eingescannt. Gruppen und Lapbooks können jetzt nicht mehr geändert werden.');
      return false;
    }
    if (S.zuteilung && !confirm('Die Zuteilung (und schon gedruckte Zettel) werden dadurch ungültig und müssen neu erzeugt werden. Fortfahren?')) return false;
    fn();
    S.zuteilung = null; S.gedruckt = null;
    save();
    return true;
  }

  // ---------- Reiter ----------
  const TABS = [
    ['anleitung', 'Anleitung'], ['lapbooks', 'Lapbooks'], ['schueler', 'Schüler:innen'], ['zuteilung', 'Zuteilung & Zettel'],
    ['scan', 'Abgaben scannen'], ['lehrkraft', 'Lehrkraft bewertet'], ['auswertung', 'Auswertung'], ['sichern', 'Sichern'],
  ];
  let tab = 'lapbooks';
  function show(t) {
    if (tab === 'scan' && t !== 'scan') stopScan();
    tab = t;
    tabsEl.innerHTML = '<div class="inner">' + TABS.map(([id, name]) =>
      `<button data-t="${id}" class="${id === tab ? 'sel' : ''}">${name}</button>`).join('') + '</div>';
    tabsEl.querySelectorAll('button').forEach(b => b.onclick = () => show(b.dataset.t));
    if (t !== 'lehrkraft') lkOffen = null;
    ({ anleitung: tAnleitung, lapbooks: tLapbooks, schueler: tSchueler, zuteilung: tZuteilung, scan: tScan,
      lehrkraft: tLehrkraft, auswertung: tAuswertung, sichern: tSichern })[t]();
    scrollTo(0, 0);
  }
  // ---------- Reiter: Anleitung ----------
  function tAnleitung() {
    const r = n => `<b>„${n}“</b>`;
    app.innerHTML = `<h1>Anleitung</h1>
      <p class="mute">So läuft die Lapbook-Bewertung ab. Die Reiter oben gehen von links nach rechts.</p>
      <h2>Vorher (am Schreibtisch)</h2>
      <ol class="card anleitung">
        <li>Die App über das Symbol auf dem <b>Home-Bildschirm</b> starten, nicht im Safari-Tab (getrennter Speicher).</li>
        <li><b>Die Gruppen nennen dir vorher ihre 6 Insel-Kriterien</b> (z. B. auf einem Zettel), also die Werte und Normen bzw. Regeln
          ihrer Insel. Nur so bewerten alle Schüler:innen dieselben Kriterien.</li>
        <li>${r('Lapbooks')}: Für jede Gruppe den Namen des Lapbooks und diese 6 Kriterien eintragen. Sie müssen <b>vor dem Zettel-Druck</b>
          drinstehen, weil sie im QR-Code des Zettels stecken. Ein leeres Feld zählt 0 Punkte.</li>
        <li>${r('Schüler:innen')}: Namen eintragen (einer pro Zeile) und jeweils der eigenen Gruppe zuordnen.</li>
        <li>${r('Zuteilung & Zettel')}: Zuteilung erzeugen. Jede:r bewertet 3 fremde Lapbooks. Dann die Zettel drucken und ausschneiden.</li>
        <li>${r('Sichern')}: Einmal exportieren.</li>
      </ol>
      <h2>Am Tag des Rundgangs</h2>
      <ol class="card anleitung">
        <li>Zettel austeilen. Die Schüler:innen öffnen die Lapbook-App auf ihrem iPad und tippen auf <b>„Kamera öffnen“</b>
          (oder scannen den Zettel mit der Kamera-App). Die Bewertung öffnet sich fertig eingerichtet.</li>
        <li>Museumsrundgang: Die Schüler:innen bewerten ihre 3 Lapbooks. <b>Du gehst einfach mit</b> und bewertest gleichzeitig unter
          ${r('Lehrkraft bewertet')} (dort auch der Bonus).</li>
        <li>Am Ende zeigt jede:r den Abgabe-Code. Unter ${r('Abgaben scannen')} auf „Kamera öffnen“ tippen und nacheinander scannen.
          Die Liste zeigt, wer noch fehlt.</li>
        <li>Danach sofort unter ${r('Sichern')} exportieren.</li>
      </ol>
      <h2>Danach</h2>
      <ol class="card anleitung">
        <li>${r('Auswertung')}: Punkte, Rechenweg und Note pro Lapbook. Drucken oder als PDF sichern.</li>
        <li>Rückmeldebögen für die Gruppen drucken.</li>
        <li>Exportdatei dienstlich ablegen. Safari kann Daten nach einiger Zeit ohne Nutzung löschen.</li>
      </ol>
      <h2>So wird gerechnet</h2>
      <div class="card anleitung">
        <p><b>Kriterien:</b> Jedes Kriterium bekommt 0, 1 oder 2 Punkte (0 = fehlt / nicht erkennbar, 1 = teilweise / unklar,
          2 = klar vorhanden, passend, verständlich).</p>
        <ul>
          <li>A. Insel: 6 Kriterien der Gruppe, max. 12 Punkte, <b>zählen doppelt</b> → max. 24</li>
          <li>B. Werbung: Überschrift, Slogan, Appell → max. 6</li>
          <li>C. Gestaltung: 6 feste Kriterien → max. 12</li>
        </ul>
        <p>Zusammen <b>max. 42 Punkte</b>. Die Schüler:innen sehen in ihrer Ansicht die einfachen Rohpunkte (max. 30).</p>
        <p><b>Schülerwertungen:</b> Jedes Lapbook wird von 12–13 Schüler:innen bewertet, nie von der eigenen Gruppe.
          Ab 5 Wertungen fallen die <b>höchste und die niedrigste weg</b> (gegen Freundschafts- und Racheausreißer),
          vom Rest wird der Durchschnitt genommen.</p>
        <p><b>Gewichtung:</b> 70 % Lehrkraft + 30 % Durchschnitt der Schüler:innen.
          Gibt es für ein Lapbook gar keine Schülerwertung, zählt die Lehrkraft zu 100 % (die App weist darauf hin).</p>
        <p><b>Bonus:</b> +1 Punkt für das Dilemma, nach Entscheidung der Lehrkraft. Er wird zum Ergebnis addiert (also bis 43 Punkte, über 100 % möglich).</p>
        <p><b>Note:</b> Prozent = Punkte ÷ 42, kaufmännisch auf ganze Prozent gerundet (94,5 % → 95 %).
          1 ab 95 % · 2 ab 80 % · 3 ab 65 % · 4 ab 50 % · 5 ab 25 % · 6 darunter.</p>
        <p class="mute klein">Unter „Auswertung“ steht für jedes Lapbook der vollständige Rechenweg.</p>
      </div>
      <div class="card"><p class="mute klein">Die App läuft ohne Internet, wenn sie einmal mit Internet geöffnet wurde.
      Das gilt auch für die Schüler-iPads: vor dem Rundgang einmal öffnen.</p>
      <button class="btn ghost" id="installHilfe">Wie lege ich die App auf den Home-Bildschirm?</button></div>`;
    $('installHilfe').onclick = () => window.LBPwa.installAnleitung(app, { lehrer: true, weiterText: 'Zurück zur Anleitung', weiter: () => show('anleitung') });
  }

  function exportHinweis() {
    if (!S.students.length) return '';
    const tage = S.exportiert ? (Date.now() - Date.parse(S.exportiert)) / 864e5 : null;
    if (tage === null) return '<div class="hinweis">Noch nie exportiert. Safari kann Daten löschen – bitte unter „Sichern“ exportieren.</div>';
    if (tage > 3) return `<div class="hinweis">Letzter Export vor ${Math.floor(tage)} Tagen. Bitte unter „Sichern“ neu exportieren.</div>`;
    return '';
  }

  // ---------- Reiter: Lapbooks ----------
  function tLapbooks() {
    app.innerHTML = `<h1>Lapbooks</h1>${exportHinweis()}
      <div class="card"><label class="feld">Durchgang <input id="runde" value="${esc(S.runde)}" maxlength="8"></label>
      <p class="mute klein">Kurzes Kürzel, z. B. „R1“. Steht in Zettel und Abgabe-Code.</p></div>
      <p class="mute">Pro Gruppe ein Lapbook: Namen eintragen und die 6 Insel-Kriterien, die die Gruppe sich überlegt hat.
      Genau diese Kriterien bewerten die Schüler:innen später. Ein leeres Feld zeigt „nicht angegeben“ und zählt 0 Punkte.</p>
      ${S.lapbooks.map(l => {
        const mitglieder = S.students.filter(s => s.lb === l.id);
        return `<div class="card lbedit" data-id="${l.id}">
          <div class="row"><b class="lbtitel">${lbNr(l.id)}</b>
            <button class="btn ghost klein" data-del="${l.id}">Entfernen</button></div>
          <label class="feld">Name des Lapbooks <input data-f="name" value="${esc(l.name)}" placeholder="z. B. Sonneninsel"></label>
          <p class="feldtitel">Welche 6 Kriterien hat sich die Gruppe für ihre Insel überlegt?</p>
          <div class="insel">${l.k.map((k, i) =>
            `<label class="feld">Kriterium ${i + 1} <input data-f="k" data-i="${i}" value="${esc(k)}" placeholder="${i ? 'nicht angegeben' : 'z. B. Werte der Inselbewohner'}"></label>`).join('')}</div>
          <p class="mute klein">Gruppe (${mitglieder.length}): ${mitglieder.length ? mitglieder.map(s => esc(s.name || s.t)).join(', ') : '– noch niemand, unter „Schüler:innen“ zuordnen'}</p>
        </div>`;
      }).join('')}
      <button class="btn ghost" id="neuLb">+ Lapbook hinzufügen</button>`;

    $('runde').onchange = e => {
      const v = e.target.value.trim().replace(/[^A-Za-z0-9]/g, '') || 'R1';
      if (v === S.runde) return;
      if (anzahlAbgaben() && !confirm('Es gibt schon Abgaben mit dem alten Durchgang. Trotzdem ändern?')) { e.target.value = S.runde; return; }
      S.runde = v; e.target.value = v; save();
    };
    app.querySelectorAll('.lbedit input').forEach(inp => inp.oninput = () => {
      const l = lbById(inp.closest('.lbedit').dataset.id);
      // "|" und ":" würden nichts kaputt machen (Zettel ist JSON), aber kurz halten
      if (inp.dataset.f === 'name') l.name = inp.value; else l.k[+inp.dataset.i] = inp.value.trim() ? inp.value : '';
      save();
    });
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const id = b.dataset.del;
      if (!confirm(`Lapbook „${lbName(id)}“ entfernen? Gruppenmitglieder werden keinem Lapbook mehr zugeordnet.`)) return;
      if (aendereStruktur(() => {
        S.lapbooks = S.lapbooks.filter(l => l.id !== id);
        delete S.lehrer[id]; delete S.bonus[id];
        S.students.forEach(s => { if (s.lb === id) s.lb = ''; });
      })) tLapbooks();
    });
    $('neuLb').onclick = () => {
      if (aendereStruktur(() => {
        let n = 1; while (lbById('L' + n)) n++;
        S.lapbooks.push({ id: 'L' + n, name: '', k: Array(C.N_INSEL).fill('') });
      })) tLapbooks();
    };
  }

  // ---------- Reiter: Schüler:innen ----------
  function lbSelect(wert, attr) {
    return `<select ${attr}><option value="">– Gruppe –</option>${S.lapbooks.map(l =>
      `<option value="${l.id}" ${l.id === wert ? 'selected' : ''}>${esc(lbName(l.id))}</option>`).join('')}</select>`;
  }
  function tSchueler() {
    const ohne = S.students.filter(s => !lbById(s.lb)).length;
    app.innerHTML = `<h1>Schüler:innen</h1>${exportHinweis()}
      <p class="mute">Echte Namen eintragen. Jede:r bekommt automatisch eine Kennung (4 Zeichen) für den Zettel.</p>
      <div class="card">
        <b>Mehrere hinzufügen</b>
        <textarea id="liste" rows="5" placeholder="Ein Name pro Zeile"></textarea>
        <div class="row">${lbSelect('', 'id="listeLb"')}<button class="btn" id="hinzu">Hinzufügen</button></div>
      </div>
      ${ohne ? `<div class="hinweis">${ohne} ohne Gruppe. Ohne Gruppe kann die Zuteilung auch das eigene Lapbook treffen.</div>` : ''}
      <div class="card"><table class="sum">
        <tr><th>Kennung</th><th>Name</th><th>Gruppe</th><th></th></tr>
        ${S.students.map(s => `<tr data-t="${s.t}">
          <td><code>${s.t}</code></td>
          <td><input data-f="name" value="${esc(s.name)}"></td>
          <td>${lbSelect(s.lb, 'data-f="lb"')}</td>
          <td><button class="link" data-del="${s.t}">entfernen</button></td></tr>`).join('')}
      </table>
      <p class="mute klein">${S.students.length} Schüler:innen</p></div>`;

    $('hinzu').onclick = () => {
      const namen = $('liste').value.split('\n').map(x => x.trim()).filter(Boolean);
      if (!namen.length) return;
      const lb = $('listeLb').value;
      if (aendereStruktur(() => namen.forEach(name =>
        S.students.push({ t: C.makeToken(S.students.map(s => s.t)), name, lb })))) tSchueler();
    };
    app.querySelectorAll('tr[data-t] input').forEach(inp => inp.oninput = () => {
      studByT(inp.closest('tr').dataset.t).name = inp.value; save();
    });
    app.querySelectorAll('tr[data-t] select').forEach(sel => sel.onchange = () => {
      const s = studByT(sel.closest('tr').dataset.t), alt = s.lb;
      if (!aendereStruktur(() => { s.lb = sel.value; })) sel.value = alt;
    });
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const s = studByT(b.dataset.del);
      if (!confirm(`${s.name || s.t} entfernen?`)) return;
      if (aendereStruktur(() => { S.students = S.students.filter(x => x !== s); })) tSchueler();
    });
  }

  // ---------- Reiter: Zuteilung & Zettel ----------
  function ruecklauf() {
    const r = Object.fromEntries(S.lapbooks.map(l => [l.id, { zu: 0, ein: 0 }]));
    if (!S.zuteilung) return r;
    Object.entries(S.zuteilung.map).forEach(([t, ids]) => ids.forEach(id => {
      if (!r[id]) return;
      r[id].zu++;
      if (S.abgaben[t]) r[id].ein++;
    }));
    return r;
  }
  function ruecklaufTabelle() {
    const r = ruecklauf();
    return `<table class="sum"><tr><th>Lapbook</th><th class="n">zugeteilt</th><th class="n">eingegangen</th></tr>
      ${S.lapbooks.map(l => `<tr><td>${esc(lbName(l.id))}</td><td class="n">${r[l.id].zu}</td>
        <td class="n">${r[l.id].ein}${r[l.id].zu && !r[l.id].ein ? ' <span class="badge part">nur Lehrkraft</span>' : ''}</td></tr>`).join('')}
      </table>`;
  }
  function tZuteilung() {
    const per = 3;
    const probleme = [];
    if (S.students.length === 0) probleme.push('Noch keine Schüler:innen eingetragen.');
    if (S.lapbooks.length <= per) probleme.push(`Es braucht mehr als ${per} Lapbooks.`);
    const ohneKrit = S.lapbooks.filter(l => l.k.every(k => !k));
    const ohneName = S.lapbooks.filter(l => !l.name.trim());
    const veraltet = S.zuteilung && !zuteilungOk();
    const zettelAlt = S.gedruckt && S.gedruckt.sig !== zettelSig();

    let html = `<h1>Zuteilung & Zettel</h1>${exportHinweis()}`;
    if (probleme.length) html += `<div class="hinweis">${probleme.join('<br>')}</div>`;
    if (veraltet) html += '<div class="hinweis">Die Zuteilung passt nicht mehr zu den Gruppen. Bitte neu erzeugen.</div>';

    html += `<div class="card"><p>Jede:r bekommt ${per} Lapbooks, nie das der eigenen Gruppe. Der Rücklauf wird möglichst gleich verteilt.</p>
      <button class="btn" id="erzeugen" ${probleme.length ? 'disabled' : ''}>${S.zuteilung ? 'Neu erzeugen' : 'Zuteilung erzeugen'}</button></div>`;

    if (S.zuteilung && !veraltet) {
      html += `<h2>Rücklauf</h2><div class="card">${ruecklaufTabelle()}</div>
        <h2>Wer bewertet was</h2><div class="card"><table class="sum">
        <tr><th>Kennung</th><th>Name</th><th>Bewertet</th></tr>
        ${S.students.map(s => `<tr><td><code>${s.t}</code></td><td>${esc(s.name)}</td>
          <td>${(S.zuteilung.map[s.t] || []).map(lbName).map(esc).join(', ')}</td></tr>`).join('')}
        </table></div>
        <h2>Zettel drucken</h2><div class="card">
        ${ohneKrit.length ? `<div class="hinweis">Ohne Insel-Kriterien: ${ohneKrit.map(l => esc(lbName(l.id))).join(', ')}. Erst unter „Lapbooks“ eintragen.</div>` : ''}
        ${ohneName.length ? `<div class="hinweis">Ohne Namen: ${ohneName.map(l => lbNr(l.id)).join(', ')}. Die Schüler:innen sehen dann nur „${lbNr(ohneName[0].id)}“.</div>` : ''}
        ${zettelAlt ? '<div class="hinweis">Seit dem letzten Druck wurde etwas geändert. Die alten Zettel zeigen den alten Stand – bitte neu drucken.</div>' : ''}
        ${S.gedruckt && !zettelAlt ? `<p class="mute klein">Zuletzt gedruckt: ${new Date(S.gedruckt.zeit).toLocaleString('de-DE')}</p>` : ''}
        <label class="check"><input type="checkbox" id="mitName" checked> Namen auf den Zettel drucken (zum Austeilen)</label>
        <button class="btn" id="drucken">Druckansicht öffnen</button>
        <p class="mute klein">Auf dem iPad: Teilen → Drucken (oder als PDF sichern).</p></div>`;
    }
    app.innerHTML = html;

    $('erzeugen').onclick = () => {
      if (anzahlAbgaben()) return alert('Es sind schon Abgaben eingescannt. Die Zuteilung kann nicht mehr geändert werden.');
      if (S.zuteilung && !veraltet && !confirm('Neue Zuteilung erzeugen? Schon gedruckte Zettel werden ungültig.')) return;
      const a = C.assign(S.students.map(s => ({ id: s.t, group: s.lb || null })),
        S.lapbooks.map(l => ({ id: l.id, group: l.id })), per);
      S.zuteilung = { erstellt: new Date().toISOString(), sig: strukturSig(), map: a.result };
      S.gedruckt = null;
      save(); tZuteilung();
    };
    if ($('drucken')) $('drucken').onclick = () => {
      if (ohneKrit.length && !confirm('Einige Lapbooks haben keine Insel-Kriterien. Trotzdem drucken?')) return;
      druckeZettel($('mitName').checked);
    };
  }

  function zettelLink(s) {
    const base = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '') + 'index.html';
    const slip = { v: 1, r: S.runde, t: s.t, l: S.zuteilung.map[s.t].map(id => {
      const l = lbById(id); return { i: l.id, n: l.name || lbNr(l.id), k: l.k.map(x => x.trim()) };
    }) };
    return base + '#z=' + C.encodeSlip(slip);
  }
  function druckeZettel(mitName) {
    printEl.className = 'zettelbogen';
    printEl.innerHTML = S.students.map(s => {
      const qr = qrcode(0, 'M'); qr.addData(zettelLink(s)); qr.make();
      return `<div class="zettel">
        ${mitName ? `<div class="zname">${esc(s.name)}</div>` : '<div class="zname leerzeile">Name: ______________</div>'}
        ${qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}
        <div class="zcode">Kennung: <b>${s.t}</b> · ${esc(S.runde)}</div>
        <div class="zinfo">Mit der Kamera-App scannen. Dann bewerten und am Ende den Abgabe-Code der Lehrkraft zeigen.</div>
      </div>`;
    }).join('');
    S.gedruckt = { zeit: new Date().toISOString(), sig: zettelSig() };
    save();
    setTimeout(() => { window.print(); tZuteilung(); }, 50);
  }

  // ---------- Reiter: Abgaben scannen ----------
  let stream = null, raf = 0, letzter = { text: '', zeit: 0 }, pause = false;

  // Prüft und speichert einen gescannten Abgabe-Code. Gibt { ok, msg } zurück.
  function verarbeite(text) {
    let d;
    try { d = C.decodeResult(text); } catch (e) { return { ok: false, msg: e.message }; }
    if (d.round !== S.runde) return { ok: false, msg: `Anderer Durchgang (${d.round}, hier ${S.runde})` };
    const s = studByT(d.token);
    if (!s) return { ok: false, msg: `Unbekannte Kennung ${d.token}` };
    const soll = (S.zuteilung && S.zuteilung.map[s.t]) || [];
    const ist = d.ratings.map(r => r.lapbook);
    if (soll.slice().sort().join() !== ist.slice().sort().join())
      return { ok: false, msg: `${s.name || s.t}: Die Lapbooks passen nicht zur Zuteilung (alter Zettel?)` };
    const wer = s.name || s.t;
    const alt = S.abgaben[s.t];
    if (alt && alt.code === text) return { ok: true, msg: `${wer}: schon erfasst, unverändert` };
    if (alt && !confirm(`Von ${wer} gibt es schon eine Abgabe (${new Date(alt.zeit).toLocaleTimeString('de-DE')}). Durch die neue ersetzen?`))
      return { ok: false, msg: `${wer}: alte Abgabe behalten` };
    S.abgaben[s.t] = { code: text, zeit: new Date().toISOString() };
    save();
    return { ok: true, msg: `${wer}: ${alt ? 'ersetzt' : 'erfasst'} ✓` };
  }

  function standHtml() {
    const fehlt = S.students.filter(s => !S.abgaben[s.t]);
    return `<h2>Stand: ${anzahlAbgaben()} von ${S.students.length}</h2>
      <div class="card">${ruecklaufTabelle()}</div>
      ${fehlt.length ? `<div class="card"><b>Fehlen noch:</b> ${fehlt.map(s => esc(s.name || s.t)).join(', ')}</div>`
        : '<div class="card"><b>Alle Abgaben sind da.</b></div>'}
      ${anzahlAbgaben() ? `<details class="card"><summary>Einzelne Abgabe löschen</summary><table class="sum">
        ${Object.keys(S.abgaben).map(t => { const s = studByT(t);
          return `<tr><td>${esc(s ? (s.name || t) : t)} <span class="mute klein">${t}</span></td>
          <td class="n"><button class="btn ghost klein" data-delab="${t}">Löschen</button></td></tr>`; }).join('')}
        </table></details>` : ''}`;
  }
  function tScan() {
    if (!zuteilungOk()) {
      app.innerHTML = `<h1>Abgaben scannen</h1><div class="hinweis">Hier erscheint der Knopf „Kamera öffnen“, sobald unter
        „Zuteilung & Zettel“ eine Zuteilung erzeugt ist.</div>`;
      return;
    }
    app.innerHTML = `<h1>Abgaben scannen</h1>${exportHinweis()}
      <div class="card scanbox">
        <video id="video" playsinline muted></video>
        <div id="meldung" class="meldung">Kamera ist aus.</div>
        <button class="btn" id="kamera">Kamera öffnen</button>
      </div>
      <details class="card"><summary>Code von Hand einfügen</summary>
        <textarea id="manuell" rows="2" placeholder="LB1|R1|…"></textarea>
        <button class="btn ghost" id="manuellOk">Übernehmen</button></details>
      <div id="stand">${standHtml()}</div>`;
    $('stand').onclick = e => {
      const t = e.target.dataset && e.target.dataset.delab; if (!t) return;
      const s = studByT(t);
      if (!confirm(`Abgabe von ${s ? (s.name || t) : t} löschen? Sie fehlt dann in der Auswertung, bis sie neu gescannt wird.`)) return;
      delete S.abgaben[t]; save(); $('stand').innerHTML = standHtml();
    };
    $('kamera').onclick = () => (stream ? stopScan() : startScan());
    $('manuellOk').onclick = () => {
      const v = $('manuell').value.trim(); if (!v) return;
      const res = verarbeite(v); melde(res); if (res.ok) $('manuell').value = '';
    };
  }
  function melde(res) {
    const m = $('meldung');
    if (m) { m.textContent = res.msg; m.className = 'meldung ' + (res.ok ? 'gut' : 'schlecht'); }
    if ($('stand')) $('stand').innerHTML = standHtml();
    if (res.ok && navigator.vibrate) navigator.vibrate(80);
  }
  async function startScan() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      return melde({ ok: false, msg: 'Kamera nicht verfügbar (nur über https oder diesem Gerät erlaubt).' });
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch (e) { stream = null; return melde({ ok: false, msg: 'Kein Kamerazugriff: ' + e.message }); }
    const v = $('video'); v.srcObject = stream; await v.play();
    $('kamera').textContent = 'Kamera schließen';
    melde({ ok: true, msg: 'Halte den Abgabe-Code in die Kamera.' });
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const video = $('video');
      if (pause || !video || video.readyState < 2) return;
      const scale = Math.min(1, 800 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
      if (!code || !code.data) return;
      const now = Date.now();
      if (code.data === letzter.text && now - letzter.zeit < 4000) return; // gleicher Code noch im Bild
      letzter = { text: code.data, zeit: now };
      pause = true;
      melde(verarbeite(code.data));
      setTimeout(() => { pause = false; }, 1200);
    };
    loop();
  }
  function stopScan() {
    cancelAnimationFrame(raf); raf = 0;
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    if ($('kamera')) { $('kamera').textContent = 'Kamera öffnen'; melde({ ok: true, msg: 'Kamera ist aus.' }); }
  }

  // ---------- Reiter: Lehrkraft bewertet ----------
  let lkOffen = null; // Lapbook, das gerade bewertet wird
  const leereWertung = () => ({ island: Array(C.N_INSEL).fill(null),
    advertising: Array(C.N_WERBUNG).fill(null), design: Array(C.N_GESTALTUNG).fill(null) });
  // Wie weit ist die Lehrkraftbewertung? rating nur, wenn vollständig (leere Insel-Felder = null → 0 Punkte)
  function lehrerStand(l) {
    const r = S.lehrer[l.id] || leereWertung();
    const island = r.island.map((v, i) => (l.k[i] && l.k[i].trim() ? v : null));
    const offen = r.island.filter((v, i) => l.k[i] && l.k[i].trim() && v === null).length
      + r.advertising.filter(v => v === null).length + r.design.filter(v => v === null).length;
    return { offen, begonnen: !!S.lehrer[l.id],
      rating: offen ? null : { lapbook: l.id, island, advertising: r.advertising, design: r.design } };
  }
  function stufenButtons(bereich, idx, wert) {
    return '<div class="stufen">' + C.LEVELS.map(lv =>
      `<button data-b="${bereich}" data-i="${idx}" data-p="${lv.p}" class="${wert === lv.p ? 'sel' : ''}">
        <b>${lv.p}</b><small>${esc(lv.kurz)}</small></button>`).join('') + '</div>';
  }
  function tLehrkraft() {
    if (lkOffen && lbById(lkOffen)) return lkBewerten(lkOffen);
    app.innerHTML = `<h1>Lehrkraft bewertet</h1>${exportHinweis()}
      <p class="mute">Dieselben Kriterien wie bei den Schüler:innen. Leere Insel-Felder zählen 0.
      Insel-Kriterien zählen in der Auswertung doppelt.</p>
      ${S.lapbooks.map(l => { const st = lehrerStand(l);
        return `<div class="lkzeile">
          <button class="lb" data-lb="${l.id}"><b>${esc(lbName(l.id))}</b>
            <span class="badge ${st.offen ? (st.begonnen ? 'part' : '') : 'done'}">${st.offen ? `noch ${st.offen} offen` : 'fertig'}</span></button>
          <label class="check"><input type="checkbox" data-bonus="${l.id}" ${S.bonus[l.id] ? 'checked' : ''}> Bonus +1 Punkt (Dilemma)</label>
        </div>`; }).join('')}`;
    app.querySelectorAll('[data-lb]').forEach(b => b.onclick = () => { lkOffen = b.dataset.lb; tLehrkraft(); scrollTo(0, 0); });
    app.querySelectorAll('[data-bonus]').forEach(c => c.onchange = () => {
      if (c.checked) S.bonus[c.dataset.bonus] = true; else delete S.bonus[c.dataset.bonus];
      save();
    });
  }
  function lkBewerten(id) {
    const l = lbById(id);
    if (!S.lehrer[id]) S.lehrer[id] = leereWertung();
    const r = S.lehrer[id];
    const krit = (bereich, idx, name, wert) =>
      `<div class="krit" id="k-${bereich}-${idx}"><div class="name">${esc(name)}</div>${stufenButtons(bereich, idx, wert)}</div>`;
    app.innerHTML = `<h1>${esc(lbName(id))}</h1>
      <div class="card legende">${C.LEVELS.map(lv => `<div><b>${lv.p}:</b> ${esc(lv.text)}</div>`).join('')}</div>
      <h2>A. Insel-Kriterien der Gruppe <span class="mute klein">(zählen doppelt)</span></h2>
      ${l.k.map((name, i) => name && name.trim() ? krit('island', i, name, r.island[i])
        : `<div class="krit leer"><div class="name">Kriterium ${i + 1}: nicht angegeben</div>zählt automatisch 0 Punkte</div>`).join('')}
      <h2>B. Werbung</h2>
      ${C.WERBUNG.map((name, i) => krit('advertising', i, name, r.advertising[i])).join('')}
      <h2>C. Gestaltung</h2>
      ${C.GESTALTUNG.map((name, i) => krit('design', i, name, r.design[i])).join('')}
      <label class="check card"><input type="checkbox" id="bonus" ${S.bonus[id] ? 'checked' : ''}> Bonus +1 Punkt (Dilemma)</label>
      <div class="bar"><div class="inner">
        <button class="btn ghost" id="zurueck">Zur Liste</button>
        <button class="btn" id="fertig">Fertig</button>
      </div></div>`;
    app.querySelectorAll('.stufen button').forEach(b => b.onclick = () => {
      r[b.dataset.b][+b.dataset.i] = +b.dataset.p; save();
      b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
      b.closest('.krit').classList.remove('missing');
    });
    $('bonus').onchange = e => { if (e.target.checked) S.bonus[id] = true; else delete S.bonus[id]; save(); };
    const zurListe = () => { lkOffen = null; tLehrkraft(); scrollTo(0, 0); };
    $('zurueck').onclick = zurListe;
    $('fertig').onclick = () => {
      const fehlt = [];
      r.island.forEach((v, i) => { if (v === null && l.k[i] && l.k[i].trim()) fehlt.push('k-island-' + i); });
      ['advertising', 'design'].forEach(f => r[f].forEach((v, i) => { if (v === null) fehlt.push(`k-${f}-${i}`); }));
      if (!fehlt.length) return zurListe();
      fehlt.forEach(k => $(k).classList.add('missing'));
      $(fehlt[0]).scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
  }

  // ---------- Reiter: Auswertung ----------
  const zahl = (x, st) => (x == null ? '–' : x.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: st == null ? 1 : st }));
  function berechneAlle() {
    const proLb = Object.fromEntries(S.lapbooks.map(l => [l.id, []]));
    const kaputt = [];
    Object.entries(S.abgaben).forEach(([t, a]) => {
      try { C.decodeResult(a.code).ratings.forEach(r => { if (proLb[r.lapbook]) proLb[r.lapbook].push(r); }); }
      catch (e) { kaputt.push(t); }
    });
    return { kaputt, zeilen: S.lapbooks.map(l => {
      const st = lehrerStand(l);
      return { l, st, e: C.evaluate(st.rating, proLb[l.id], !!S.bonus[l.id]) };
    }) };
  }
  function rechenweg(z) {
    const { e, st } = z, M = C.MAX_REGULAER, w = [];
    if (!e.vollstaendig) return `Lehrkraftbewertung fehlt noch (${st.offen} offen).`;
    w.push(`Lehrkraft: ${zahl(e.teacher)} von ${M}`);
    if (e.nurLehrkraft) w.push('Keine Schülerwertung eingegangen → <b>nur Lehrkraft</b> zählt (100 %)');
    else {
      w.push(e.gestrichen.length
        ? `Schüler:innen: ${e.n} Wertungen, höchste (${zahl(e.gestrichen[1])}) und niedrigste (${zahl(e.gestrichen[0])}) gestrichen → Ø aus ${e.nGezaehlt} = ${zahl(e.sAvg, 2)}`
        : `Schüler:innen: ${e.n} Wertung${e.n === 1 ? '' : 'en'} (unter ${C.KUERZEN_AB}, nicht gekürzt) → Ø = ${zahl(e.sAvg, 2)}`);
      w.push(`0,7 × ${zahl(e.teacher)} + 0,3 × ${zahl(e.sAvg, 2)} = ${zahl(e.gewichtet, 2)}`);
    }
    if (e.bonus) w.push(`+ 1 Bonus = ${zahl(e.gesamt, 2)}`);
    w.push(`${zahl(e.gesamt, 2)} / ${M} = ${zahl(e.prozent, 2)} % → gerundet ${e.prozentGerundet} % → <b>Note ${e.note.note}</b> (${e.note.name})`);
    return w.join('<br>');
  }
  function auswertungTabelle(mitGruppe) {
    const { zeilen } = berechneAlle();
    return `<table class="sum aus"><tr><th>Lapbook</th>${mitGruppe ? '<th>Gruppe</th>' : ''}<th class="n">Lehrkraft</th><th class="n">Ø Schüler (n)</th>
      <th class="n">gewichtet</th><th class="n">Bonus</th><th class="n">%</th><th class="n">Note</th></tr>
      ${zeilen.map(z => { const e = z.e;
        return `<tr><td>${esc(lbName(z.l.id))}</td>
        ${mitGruppe ? `<td>${S.students.filter(s => s.lb === z.l.id).map(s => esc(s.name || s.t)).join(', ')}</td>` : ''}
        <td class="n">${e.vollstaendig ? zahl(e.teacher) : `<span class="mute">offen</span>`}</td>
        <td class="n">${e.n ? `${zahl(e.sAvg)} (${e.n})` : '<span class="mute">nur Lehrkraft</span>'}</td>
        <td class="n">${e.vollstaendig ? zahl(e.gewichtet) : '–'}</td>
        <td class="n">${S.bonus[z.l.id] ? '+1' : ''}</td>
        <td class="n">${e.vollstaendig ? e.prozentGerundet : '–'}</td>
        <td class="n"><b>${e.vollstaendig ? e.note.note : '–'}</b></td></tr>`; }).join('')}
      </table>`;
  }
  function tAuswertung() {
    const { zeilen, kaputt } = berechneAlle();
    const offen = zeilen.filter(z => !z.e.vollstaendig).length;
    const fehlend = S.students.length - anzahlAbgaben();
    app.innerHTML = `<h1>Auswertung</h1>${exportHinweis()}
      ${offen ? `<div class="hinweis">${offen} Lapbook${offen === 1 ? ' ist' : 's sind'} von der Lehrkraft noch nicht fertig bewertet.</div>` : ''}
      ${fehlend > 0 && anzahlAbgaben() ? `<div class="hinweis">Es fehlen noch ${fehlend} Schülerabgaben.</div>` : ''}
      ${kaputt.length ? `<div class="hinweis">Nicht lesbare Abgaben: ${kaputt.join(', ')}</div>` : ''}
      <div class="card">${auswertungTabelle(false)}
      <p class="mute klein">Punkte gewichtet: Insel ×2, max. ${C.MAX_REGULAER} (+1 Bonus). Gewichtet = 0,7 × Lehrkraft + 0,3 × Ø Schüler:innen.
      Ab ${C.KUERZEN_AB} Schülerwertungen werden höchste und niedrigste gestrichen.</p></div>
      <h2>Rechenweg</h2>
      ${zeilen.map(z => `<div class="card"><b>${esc(lbName(z.l.id))}</b><p class="klein">${rechenweg(z)}</p></div>`).join('')}
      <div class="row">
        <button class="btn" id="druckAus">Auswertung drucken / PDF</button>
        <button class="btn ghost" id="druckRm">Rückmeldebögen drucken</button>
      </div>
      <p class="mute klein">Drucken: „Teilen → Drucken“, dort mit zwei Fingern auf die Vorschau auseinanderziehen → „als PDF sichern“.
</p>`;
    $('druckAus').onclick = druckeAuswertung;
    $('druckRm').onclick = druckeRueckmeldung;
  }
  function notenText() { return C.NOTEN.map(g => `${g.note} ab ${g.ab} %`).join(' · '); }
  function druckeAuswertung() {
    const { zeilen } = berechneAlle();
    printEl.className = 'druck';
    printEl.innerHTML = `<div class="seite"><h1>Auswertung Lapbooks – Durchgang ${esc(S.runde)}</h1>
      <p class="klein">Stand: ${new Date().toLocaleString('de-DE')} · Abgaben: ${anzahlAbgaben()} von ${S.students.length}</p>
      ${auswertungTabelle(true)}
      <p class="klein">Gewichtung: Insel-Kriterien ×2 (max. 24), Werbung (max. 6), Gestaltung (max. 12) → max. ${C.MAX_REGULAER}, Bonus +1.
      Gewichtet = 0,7 × Lehrkraft + 0,3 × Ø Schüler:innen (ab ${C.KUERZEN_AB} Wertungen ohne höchste und niedrigste); ohne Schülerwertung nur Lehrkraft.
      Prozent kaufmännisch auf ganze Zahl gerundet. Noten: ${notenText()}.</p>
      <h2>Rechenweg</h2>
      ${zeilen.map(z => `<div class="rw"><b>${esc(lbName(z.l.id))}</b><br>${rechenweg(z)}</div>`).join('')}</div>`;
    setTimeout(() => window.print(), 50);
  }
  function druckeRueckmeldung() {
    const { zeilen } = berechneAlle();
    const ohne = zeilen.filter(z => !z.e.vollstaendig).length;
    if (ohne && !confirm(`${ohne} Lapbook(s) sind von der Lehrkraft noch nicht fertig bewertet. Trotzdem drucken?`)) return;
    const pkt = v => (v == null ? '–' : zahl(v));
    printEl.className = 'druck';
    printEl.innerHTML = zeilen.map(z => {
      const { l, e } = z, lk = S.lehrer[l.id] || leereWertung(), sch = C.kriterienSchnitt(e.gezaehlt);
      const zeile = (name, f, i, leer) => `<tr${leer ? ' class="mute"' : ''}><td>${esc(name)}</td>
        <td class="n">${leer ? '0' : pkt(lk[f][i])}</td><td class="n">${sch[f] ? (leer ? '0' : zahl(sch[f][i])) : '–'}</td></tr>`;
      const summe = (f, faktor) => {
        const a = lk[f].reduce((s, v) => s + (v || 0), 0), b = sch[f] ? sch[f].reduce((s, v) => s + v, 0) : null;
        return `<tr class="summe"><td>Summe${faktor > 1 ? ` (×${faktor})` : ''}</td><td class="n">${zahl(a * faktor)}</td><td class="n">${b == null ? '–' : zahl(b * faktor)}</td></tr>`;
      };
      const kopf = t => `<tr><th>${t}</th><th class="n">Lehrkraft</th><th class="n">Ø Klasse</th></tr>`;
      const gruppe = S.students.filter(s => s.lb === l.id).map(s => esc(s.name || s.t)).join(', ');
      return `<div class="seite"><h1>Rückmeldung: ${esc(lbName(l.id))}</h1>
        ${gruppe ? `<p>Gruppe: ${gruppe}</p>` : ''}
        <p class="klein">0 = fehlt · 1 = teilweise · 2 = klar vorhanden. „Ø Klasse“ = Durchschnitt aus ${e.nGezaehlt} Schülerbewertung${e.nGezaehlt === 1 ? '' : 'en'}${e.gestrichen.length ? ' (höchste und niedrigste weggelassen)' : ''}.</p>
        <table class="sum rm">${kopf('A. Insel (zählt doppelt)')}
          ${l.k.map((k, i) => zeile(k && k.trim() ? k : `Feld ${i + 1}: nicht angegeben`, 'island', i, !(k && k.trim()))).join('')}${summe('island', C.GEWICHT.insel)}
          ${kopf('B. Werbung')}${C.WERBUNG.map((k, i) => zeile(k, 'advertising', i)).join('')}${summe('advertising', 1)}
          ${kopf('C. Gestaltung')}${C.GESTALTUNG.map((k, i) => zeile(k, 'design', i)).join('')}${summe('design', 1)}
        </table>
        <p class="ergebnis">${e.vollstaendig
          ? `Gesamt: ${zahl(e.gewichtet)} von ${C.MAX_REGULAER} Punkten${e.bonus ? ' + 1 Bonus (Dilemma)' : ''} = ${e.prozentGerundet} % → <b>Note ${e.note.note}</b>`
          : 'Ergebnis folgt.'}</p>
        <p class="klein">Berechnung: 70 % Lehrkraft, 30 % Klasse${e.nurLehrkraft ? ' – hier gab es keine Schülerbewertung, daher nur Lehrkraft' : ''}.</p></div>`;
    }).join('');
    setTimeout(() => window.print(), 50);
  }

  // ---------- Reiter: Sichern ----------
  function tSichern() {
    app.innerHTML = `<h1>Sichern</h1>
      <div class="card"><p>Safari kann gespeicherte Daten nach 7 Tagen ohne Nutzung löschen.
      Exportiere nach jedem Arbeitsschritt (besonders nach dem Scannen).</p>
      <p class="mute klein">Die Datei im dienstlichen Speicher ablegen (z. B. IServ).</p>
      <button class="btn" id="export">Als Datei exportieren (JSON)</button>
      ${S.exportiert ? `<p class="mute klein">Letzter Export: ${new Date(S.exportiert).toLocaleString('de-DE')}</p>` : ''}</div>
      <div class="card"><p>Datei wieder einlesen (ersetzt alles auf diesem Gerät):</p>
      <input type="file" id="import" accept=".json,application/json"></div>
      <div class="card"><p class="mute klein">Wichtig: Safari-Tab und Home-Bildschirm-App haben getrennten Speicher.
      Immer denselben Weg benutzen.</p></div>
      <div class="card"><p><b>Alles zurücksetzen</b> – löscht Lapbooks, Schüler:innen, Abgaben und Lehrkraftbewertungen auf diesem Gerät.</p>
      <button class="btn ghost" id="reset">Alles zurücksetzen …</button></div>`;
    $('reset').onclick = () => {
      const tage = S.exportiert ? (Date.now() - Date.parse(S.exportiert)) / 864e5 : null;
      const warn = tage === null ? 'Es wurde noch NIE exportiert!\n\n' : '';
      if (!confirm(warn + 'Wirklich alles auf diesem Gerät löschen? Das lässt sich nur mit einer Exportdatei rückgängig machen.')) return;
      if ((prompt('Zur Sicherheit bitte LÖSCHEN eintippen:') || '').trim().toUpperCase() !== 'LÖSCHEN') return alert('Nicht gelöscht.');
      S = leer(); save(); show('lapbooks');
    };
    $('export').onclick = () => {
      S.exportiert = new Date().toISOString(); save();
      const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `lapbook_${S.runde}_${S.exportiert.slice(0, 16).replace(/[:T]/g, '-')}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      tSichern();
    };
    $('import').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        let d;
        try { d = JSON.parse(r.result); } catch (err) { return alert('Die Datei ist kein gültiger Export.'); }
        if (!d || d.v !== 1 || !Array.isArray(d.lapbooks) || !Array.isArray(d.students)) return alert('Die Datei ist kein Lapbook-Export.');
        if (!confirm(`Import: ${d.students.length} Schüler:innen, ${Object.keys(d.abgaben || {}).length} Abgaben. Alles auf diesem Gerät wird ersetzt. Fortfahren?`)) return;
        S = Object.assign(leer(), d); save(); show('lapbooks');
      };
      r.readAsText(f);
    };
  }

  // Start: im Safari-Tab zuerst die Installations-Anleitung (abwählbar)
  const startTab = S.students.length ? 'zuteilung' : 'anleitung';
  let ohneInstall = false; try { ohneInstall = localStorage.getItem('lb_lehrer_ohne_install') === '1'; } catch (e) {}
  if (!window.LBPwa.istInstalliert() && !ohneInstall) {
    window.LBPwa.installAnleitung(app, { lehrer: true, weiter: () => {
      try { localStorage.setItem('lb_lehrer_ohne_install', '1'); } catch (e) {}
      show(startTab);
    } });
  } else show(startTab);
})();

/* Lapbook-PWA – gemeinsame Bausteine für Schüler- und Lehreransicht (Etappe 4):
   Offline-Betrieb (Service Worker), Erkennung „vom Home-Bildschirm gestartet“,
   bebilderte Installations-Anleitung und ein kleiner QR-Scanner. */
(function () {
  'use strict';

  // Offline: Service Worker anmelden (nur über https bzw. localhost möglich)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  const istInstalliert = () => window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

  // ---------- Bilder (selbst gezeichnet, an iPadOS-Safari angelehnt) ----------
  const BLAU = '#007aff';
  const teilen = (x, y, farbe) => `<g transform="translate(${x},${y})" fill="none" stroke="${farbe}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M-8 -2 v14 h16 v-14"/><path d="M0 -14 v16"/><path d="M-5 -9 l5 -5 l5 5"/></g>`;
  const rahmen = inhalt => `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg" role="img">
      <rect x="1" y="1" width="318" height="178" rx="16" fill="#f2f2f7" stroke="#d1d1d6"/>${inhalt}</svg>`;
  const BILDER = [
    // 1: Safari-Leiste, Teilen-Symbol hervorgehoben
    rahmen(`<rect x="1" y="1" width="318" height="52" rx="16" fill="#fff"/><rect x="1" y="36" width="318" height="17" fill="#fff"/>
      <rect x="70" y="14" width="170" height="26" rx="9" fill="#e5e5ea"/>
      <text x="155" y="32" font-size="12" text-anchor="middle" fill="#3c3c43" font-family="-apple-system,sans-serif">github.io</text>
      <circle cx="283" cy="27" r="20" fill="none" stroke="#ff3b30" stroke-width="3"/>${teilen(283, 29, BLAU)}
      <text x="160" y="110" font-size="15" text-anchor="middle" fill="#3c3c43" font-family="-apple-system,sans-serif">iPad: oben rechts</text>
      <text x="160" y="132" font-size="15" text-anchor="middle" fill="#3c3c43" font-family="-apple-system,sans-serif">iPhone: unten in der Mitte</text>`),
    // 2: Teilen-Menü mit „Zum Home-Bildschirm“
    rahmen(`<rect x="40" y="16" width="240" height="148" rx="14" fill="#fff"/>
      <text x="60" y="46" font-size="14" fill="#3c3c43" font-family="-apple-system,sans-serif">Kopieren</text><line x1="56" y1="58" x2="264" y2="58" stroke="#e5e5ea"/>
      <text x="60" y="80" font-size="14" fill="#3c3c43" font-family="-apple-system,sans-serif">Zur Leseliste</text><line x1="56" y1="92" x2="264" y2="92" stroke="#e5e5ea"/>
      <rect x="46" y="98" width="228" height="34" rx="9" fill="#e8f1ff" stroke="#ff3b30" stroke-width="3"/>
      <text x="60" y="120" font-size="14" font-weight="600" fill="#000" font-family="-apple-system,sans-serif">Zum Home-Bildschirm</text>
      <rect x="244" y="105" width="20" height="20" rx="5" fill="none" stroke="#000" stroke-width="2"/><path d="M254 110 v10 M249 115 h10" stroke="#000" stroke-width="2"/>
      <text x="60" y="154" font-size="14" fill="#8e8e93" font-family="-apple-system,sans-serif">Weitere …</text>`),
    // 3: Dialog „Hinzufügen“
    rahmen(`<rect x="30" y="16" width="260" height="148" rx="14" fill="#fff"/>
      <text x="48" y="44" font-size="14" fill="${BLAU}" font-family="-apple-system,sans-serif">Abbrechen</text>
      <rect x="212" y="26" width="66" height="28" rx="9" fill="none" stroke="#ff3b30" stroke-width="3"/>
      <text x="245" y="45" font-size="14" font-weight="600" text-anchor="middle" fill="${BLAU}" font-family="-apple-system,sans-serif">Hinzufügen</text>
      <rect x="48" y="72" width="52" height="52" rx="12" fill="${BLAU}"/>
      <text x="74" y="106" font-size="24" text-anchor="middle" fill="#fff" font-family="-apple-system,sans-serif">LB</text>
      <rect x="112" y="84" width="160" height="28" rx="8" fill="#f2f2f7"/>
      <text x="122" y="103" font-size="13" fill="#000" font-family="-apple-system,sans-serif">Lapbook</text>`),
    // 4: Home-Bildschirm mit App-Symbol
    rahmen(`<rect x="1" y="1" width="318" height="178" rx="16" fill="#9db7d8"/>
      ${[0, 1, 2, 3].map(i => `<rect x="${48 + i * 62}" y="28" width="44" height="44" rx="11" fill="rgba(255,255,255,.55)"/>`).join('')}
      <rect x="48" y="92" width="44" height="44" rx="11" fill="${BLAU}" stroke="#ff3b30" stroke-width="3"/>
      <text x="70" y="121" font-size="18" text-anchor="middle" fill="#fff" font-family="-apple-system,sans-serif">LB</text>
      <text x="70" y="154" font-size="12" text-anchor="middle" fill="#fff" font-family="-apple-system,sans-serif">Lapbook</text>`),
  ];
  const SCHRITTE = [
    ['Teilen antippen', 'Tippe in Safari auf das Teilen-Symbol (Quadrat mit Pfeil nach oben).'],
    ['„Zum Home-Bildschirm“', 'Im Menü nach unten wischen und „Zum Home-Bildschirm“ wählen. Steht es nicht da: „Weitere …“ antippen.'],
    ['„Hinzufügen“', 'Den Namen so lassen und oben rechts auf „Hinzufügen“ tippen.'],
    ['Ab jetzt über das Symbol öffnen', 'Safari schließen und die App über das neue Symbol auf dem Home-Bildschirm starten.'],
  ];

  // Anleitung in ein Element schreiben. weiter(): „Ohne Installation weiter“
  function installAnleitung(el, opt) {
    const lehrer = opt && opt.lehrer;
    el.innerHTML = `<h1>Erst auf den Home-Bildschirm legen</h1>
      <p>So funktioniert die App auch <b>ohne Internet</b> und ${lehrer ? 'deine Daten bleiben zuverlässig gespeichert' : 'startet mit einem Tipp'}.
      Das dauert 20 Sekunden.</p>
      <ol class="schritte">${SCHRITTE.map(([t, d], i) =>
        `<li class="card"><div class="bild">${BILDER[i]}</div><div><b>${i + 1}. ${t}</b><p class="mute">${d}</p></div></li>`).join('')}</ol>
      <div class="card"><p class="mute klein">${lehrer
        ? 'Wichtig: Die App auf dem Home-Bildschirm und Safari speichern getrennt. Arbeite immer nur über das Symbol. Einmal mit Internet öffnen, danach geht es auch offline.'
        : 'Einmal mit Internet öffnen, danach geht es auch offline.'}</p>
      <button class="btn ghost" id="ohneInstall">${(opt && opt.weiterText) || 'Ohne Installation im Browser weiter'}</button></div>`;
    el.querySelector('#ohneInstall').onclick = () => opt && opt.weiter && opt.weiter();
  }

  // ---------- QR-Scanner (Rückkamera, jsQR) ----------
  function scanner(video, onCode) {
    let stream = null, raf = 0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    async function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Kamera ist hier nicht verfügbar');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video.srcObject = stream; await video.play();
      const loop = () => {
        raf = requestAnimationFrame(loop);
        if (video.readyState < 2) return;
        const scale = Math.min(1, 800 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const code = window.jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
        if (code && code.data) onCode(code.data);
      };
      loop();
    }
    function stop() {
      cancelAnimationFrame(raf); raf = 0;
      if (stream) stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    return { start, stop, laeuft: () => !!stream };
  }

  window.LBPwa = { istInstalliert, installAnleitung, scanner };
})();

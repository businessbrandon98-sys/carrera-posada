// Música y efectos originales, generados en el navegador (sin archivos de audio ni canciones con derechos).
// Solo suena en la pantalla del anfitrión; por Zoom se escucha si se comparte pantalla con audio.
window.Sonido = (function () {
  let ctx = null, master = null, musica = null, modo = "", paso = 0, siguiente = 0, timer = null;
  let activo = false, volumen = 0.6;
  try { const g = JSON.parse(localStorage.getItem("carrera-sonido") || "{}"); volumen = g.v ?? 0.6; } catch (e) {}
  const N = n => 440 * Math.pow(2, (n - 69) / 12);  // nota MIDI → Hz
  function init() {
    if (ctx) return true;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = volumen; master.connect(ctx.destination);
    musica = ctx.createGain(); musica.gain.value = 0.5; musica.connect(master);
    return true;
  }
  function tono(f, t, dur, { tipo = "sine", vol = 0.2, destino, ataque = 0.005 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(destino || master); o.start(t); o.stop(t + dur + 0.05);
  }
  function campana(n, t, vol = 0.18, destino) {   // sonido de campanita: fundamental + armónicos que se apagan rápido
    tono(N(n), t, 1.2, { vol, destino });
    tono(N(n) * 2.01, t, 0.6, { vol: vol * 0.35, destino });
    tono(N(n) * 3.02, t, 0.3, { vol: vol * 0.15, destino, tipo: "triangle" });
  }
  function ruido(t, dur, vol = 0.15, filtro = 3000, tipoFiltro = "bandpass", destino) {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = tipoFiltro; f.frequency.value = filtro; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(destino || master); s.start(t);
  }
  // Tambor grave: tono que cae rápido + golpe de ruido
  function tambor(t, vol = 0.5, f0 = 140) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.45, t + 0.25);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.4);
    ruido(t, 0.08, vol * 0.4, 1200);
  }
  // Villancicos de dominio público: [nota MIDI, duración en tiempos]
  const MELODIAS = {
    jinglebells: { pulso: 0.3, notas: [[76,1],[76,1],[76,2],[76,1],[76,1],[76,2],[76,1],[79,1],[72,1.5],[74,.5],[76,4],[77,1],[77,1],[77,1.5],[77,.5],[77,1],[76,1],[76,1],[76,.5],[76,.5],[76,1],[74,1],[74,1],[76,1],[74,2],[79,2],
      [76,1],[76,1],[76,2],[76,1],[76,1],[76,2],[76,1],[79,1],[72,1.5],[74,.5],[76,4],[77,1],[77,1],[77,1.5],[77,.5],[77,1],[76,1],[76,1],[76,.5],[76,.5],[79,1],[79,1],[77,1],[74,1],[72,4]] },
    nochedepaz: { pulso: 0.36, notas: [[67,1.5],[69,.5],[67,1],[64,3],[67,1.5],[69,.5],[67,1],[64,3],[74,2],[74,1],[71,3],[72,2],[72,1],[67,3],[69,2],[69,1],[72,1.5],[71,.5],[69,1],[67,1.5],[69,.5],[67,1],[64,3],
      [69,2],[69,1],[72,1.5],[71,.5],[69,1],[67,1.5],[69,.5],[67,1],[64,3],[74,2],[74,1],[77,1.5],[74,.5],[71,1],[72,3],[76,3],[72,1.5],[67,.5],[64,1],[67,1.5],[65,.5],[62,1],[60,6]] }
  };
  let canal = null;
  // Patrones originales (corcheas). Sala: campanitas sobre I–vi–IV–V en Do. Pregunta: pulso suave.
  const ACORDES = [[60, 64, 67, 72], [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67]];
  const SALA_MELODIA = [0, 2, 1, 3, 2, 1, 3, 2];
  function programar() {
    const ahora = ctx.currentTime;
    while (siguiente < ahora + 0.25) {
      const t = siguiente;
      if (modo === "sala") {
        const tiempo = 0.3, acorde = ACORDES[Math.floor(paso / 8) % 4];
        campana(acorde[SALA_MELODIA[paso % 8]] + 12, t, 0.09, musica);
        if (paso % 8 === 0) tono(N(acorde[0] - 24), t, 1.6, { tipo: "triangle", vol: 0.08, destino: musica, ataque: 0.05 });
        if (paso % 2 === 1) ruido(t, 0.05, 0.03, 8000);
        siguiente += tiempo;
      } else if (modo === "pregunta") {
        const tiempo = 0.25;
        if (paso % 4 === 0) tono(N(43 + [0, 0, 3, 5][Math.floor(paso / 16) % 4]), t, 0.22, { tipo: "triangle", vol: 0.12, destino: musica });
        if (paso % 2 === 1) ruido(t, 0.04, 0.035, 9000);
        if (paso % 8 === 6) campana(79, t, 0.04, musica);
        siguiente += tiempo;
      } else { siguiente = ahora + 0.25; }
      paso++;
    }
  }
  function ponerMusica(m) {
    if (m === modo) return; modo = m; paso = 0;
    if (!activo || !ctx) return;
    siguiente = ctx.currentTime + 0.05;
  }
  const api = {
    get activo() { return activo; },
    get volumen() { return volumen; },
    activar() {
      if (!init()) return false;
      ctx.resume && ctx.resume(); activo = true; siguiente = ctx.currentTime + 0.05;
      clearInterval(timer); timer = setInterval(() => activo && programar(), 80);
      return true;
    },
    apagar() { activo = false; clearInterval(timer); if (ctx) ctx.suspend && ctx.suspend(); },
    alternar() { return activo ? (api.apagar(), false) : api.activar(); },
    setVolumen(v) { volumen = Math.max(0, Math.min(1, v)); if (master) master.gain.value = volumen; try { localStorage.setItem("carrera-sonido", JSON.stringify({ v: volumen })); } catch (e) {} },
    musica: ponerMusica,
    // Efectos
    tic(urgente) { if (!activo) return; tono(urgente ? 1320 : 990, ctx.currentTime, 0.08, { tipo: "square", vol: urgente ? 0.07 : 0.04 }); },
    cuenta(n) { if (!activo) return; campana(n > 0 ? 76 : 84, ctx.currentTime, 0.2); },
    revelar() { if (!activo) return; const t = ctx.currentTime; [72, 76, 79, 84].forEach((n, k) => campana(n, t + k * 0.09, 0.16)); },
    entrada() { if (!activo) return; const t = ctx.currentTime; campana(84, t, 0.1); campana(88, t + 0.08, 0.08); },
    reaccion() { if (!activo) return; campana(91, ctx.currentTime, 0.04); },
    redoble(seg) { if (!activo) return; const t = ctx.currentTime; for (let k = 0; k < seg * 16; k++) ruido(t + k / 16, 0.06, 0.04 + 0.1 * k / (seg * 16), 1800); },
    fanfarria() { if (!activo) return; const t = ctx.currentTime; [[67, 0], [72, .15], [76, .3], [79, .45], [84, .7]].forEach(([n, d]) => { tono(N(n), t + d, 0.5, { tipo: "sawtooth", vol: 0.05 }); campana(n, t + d, 0.12); }); [72, 76, 79, 84].forEach(n => tono(N(n), t + 0.95, 1.6, { tipo: "triangle", vol: 0.06, ataque: 0.02 })); },
    zas() { if (!activo) return; const t = ctx.currentTime; ruido(t, 0.18, 0.08, 5000); tono(N(88), t + 0.02, 0.12, { tipo: "triangle", vol: 0.05 }); },
    golpe() { if (!activo) return; ruido(ctx.currentTime, 0.07, 0.1, 900); },
    rompe() { if (!activo) return; const t = ctx.currentTime; ruido(t, 0.35, 0.2, 2500); [84, 88, 91, 96].forEach((n, k) => campana(n, t + 0.1 + k * 0.06, 0.1)); },
    camara() { if (!activo) return; const t = ctx.currentTime; ruido(t, 0.05, 0.15, 6000); ruido(t + 0.09, 0.05, 0.12, 6000); },
    // Melodía de caja musical con un bajo suave; se puede detener en cualquier momento
    melodia(nombre) {
      if (!activo || !MELODIAS[nombre]) return false;
      api.parar(); ponerMusica("");
      const m = MELODIAS[nombre]; canal = ctx.createGain(); canal.gain.value = 1; canal.connect(master);
      let t = ctx.currentTime + 0.1;
      m.notas.forEach(([n, d], k) => { campana(n, t, 0.22, canal); tono(N(n - 24), t, Math.min(1.2, d * m.pulso * 1.6), { tipo: "triangle", vol: 0.05, destino: canal }); t += d * m.pulso; });
      return true;
    },
    parar() { if (canal && ctx) { const c = canal; c.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08); setTimeout(() => { try { c.disconnect(); } catch (e) {} }, 400); canal = null; } },
    // Redoble de tambores que crece, para los momentos de suspenso
    tambores(seg) {
      if (!activo) return; const t = ctx.currentTime;
      const n = Math.round(seg * 14);
      for (let k = 0; k < n; k++) ruido(t + k / 14, 0.07, 0.05 + 0.16 * k / n, 1800);
      for (let k = 0; k < seg * 2; k++) tambor(t + k * 0.5, 0.25 + 0.3 * k / (seg * 2));
    },
    platillo() { if (!activo) return; const t = ctx.currentTime; ruido(t, 1.8, 0.22, 7000, "highpass"); tambor(t, 0.7, 110); },
    fuego() { if (!activo) return; const t = ctx.currentTime; tambor(t, 0.35, 90); for (let k = 0; k < 7; k++) ruido(t + 0.25 + Math.random() * 0.5, 0.04, 0.06, 4000 + Math.random() * 3000); },
    ding() { if (!activo) return; campana(88 + Math.floor(Math.random() * 5), ctx.currentTime, 0.06); },
    lugar() { if (!activo) return; const t = ctx.currentTime; campana(79, t, 0.16); campana(86, t + 0.12, 0.12); }
  };
  return api;
})();

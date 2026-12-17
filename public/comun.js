// Conexión con el servidor: intenta WebSocket y, si la red lo bloquea, cambia sola a consultas HTTP.
window.Conexion = function (alAbrir, alMensaje, alEstado) {
  let modo = "ws", ws = null, abierto = false, intentos = 0, fallosWs = 0, cerrado = false;
  let sid = null, cadena = Promise.resolve();
  const estado = e => alEstado && alEstado(e);
  const entregar = txt => { let m; try { m = JSON.parse(txt); } catch (x) { return; } alMensaje(m); };

  /* --- WebSocket --- */
  function abrirWs() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    let listo = false;
    try { ws = new WebSocket(`${proto}://${location.host}/ws`); } catch (e) { return pasarAHttp(); }
    estado("conectando");
    const limite = setTimeout(() => { if (!listo) { try { ws.close(); } catch (e) {} } }, 5000);
    ws.onopen = () => { listo = true; clearTimeout(limite); intentos = 0; fallosWs = 0; abierto = true; estado("ok"); alAbrir(); };
    ws.onmessage = e => entregar(e.data);
    ws.onclose = () => {
      clearTimeout(limite); abierto = false; if (cerrado) return;
      if (!listo && ++fallosWs >= 2) return pasarAHttp();   // nunca se pudo abrir: la red bloquea WebSocket
      estado("caida"); setTimeout(abrirWs, Math.min(5000, 600 * ++intentos));
    };
    ws.onerror = () => { try { ws.close(); } catch (x) {} };
  }

  /* --- Respaldo HTTP (long polling) --- */
  function pasarAHttp() { modo = "http"; ws = null; abrirHttp(); }
  async function abrirHttp() {
    estado("conectando");
    try {
      const r = await fetch("/api/abrir", { method: "POST" });
      if (!r.ok) throw 0;
      sid = (await r.json()).sid; abierto = true; intentos = 0; estado("ok"); alAbrir(); escuchar(sid);
    } catch (e) { abierto = false; estado("caida"); setTimeout(abrirHttp, Math.min(5000, 800 * ++intentos)); }
  }
  async function escuchar(mio) {
    while (!cerrado && sid === mio) {
      try {
        const r = await fetch(`/api/recibir?sid=${mio}`, { cache: "no-store" });
        if (r.status === 410) { if (sid === mio) { sid = null; abierto = false; abrirHttp(); } return; }
        if (!r.ok) throw 0;
        const lista = await r.json(); estado("ok");
        lista.forEach(m => alMensaje(m));
      } catch (e) { estado("caida"); await new Promise(z => setTimeout(z, 1500)); }
    }
  }
  function enviarHttp(txt) {
    const mio = sid;
    cadena = cadena.then(() => fetch(`/api/enviar?sid=${mio}`, { method: "POST", body: txt, headers: { "content-type": "text/plain" } })
      .then(r => { if (r.status === 410 && sid === mio) { sid = null; abierto = false; abrirHttp(); } })).catch(() => {});
  }

  abrirWs();
  // Latido cada 4 minutos para que el hosting gratuito no apague el servidor mientras se juega
  setInterval(() => { enviar('{"t":"latido"}'); }, 240000);
  function enviar(txt) {
    if (modo === "ws") { if (ws && ws.readyState === 1) { ws.send(txt); return true; } return false; }
    if (sid && abierto) { enviarHttp(txt); return true; }
    return false;
  }
  return {
    enviar: m => enviar(JSON.stringify(m)),
    modo: () => modo,
    cerrar() { cerrado = true; try { ws && ws.close(); } catch (x) {} if (sid) fetch(`/api/cerrar?sid=${sid}`, { method: "POST" }).catch(() => {}); }
  };
};
window.esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
window.guardar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
window.leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
window.LETRAS = "ABCD";
// Figuras de las opciones: triángulo, rombo, círculo, cuadrado
window.FIGURAS = ["Triángulo", "Rombo", "Círculo", "Cuadrado"];
window.figura = (k, color) => {
  const c = color || "currentColor";
  const d = ['<path d="M12 3 22 20H2z"/>', '<path d="M12 2l10 10-10 10L2 12z"/>', '<circle cx="12" cy="12" r="10"/>', '<rect x="3" y="3" width="18" height="18" rx="2"/>'][k] || "";
  return `<svg class="fig" viewBox="0 0 24 24" fill="${c}" aria-hidden="true">${d}</svg>`;
};
window.REACCIONES = ["👏", "😂", "🎄", "🔥", "😮", "❤️"];
// Cara de un jugador: su selfie si la tiene, si no su personaje
window.caraHtml = (j, px) => j && j.foto ? `<span class="av" style="width:${px}px;height:${px}px"><img src="${esc(j.foto)}" alt="" loading="lazy"></span>` : avatarHtml(j && j.av, px);
window.avatarHtml = (ref, px) => `<span class="av" style="width:${px}px;height:${px}px">${window.Imagenes ? Imagenes.svg(ref || "svg:esfera") : ""}</span>`;

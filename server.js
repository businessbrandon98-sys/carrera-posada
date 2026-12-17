// La Carrera de la Posada — servidor de tiempo real (HTTP + WebSocket).
// Ejecutar: npm install && npm start   (usa la variable PORT si existe; si no, 3000)
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { WebSocketServer } = require("ws");
const Rondas = require("./public/rondas.js");
const AVATARES = require("./public/imagenes.js").Imagenes.lista.map(x => x.id);
const REACCIONES = 6;

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, "public");
const MAX_JUGADORES = 150;
const TAPS_POR_SEG = 15;              // límite de toques por segundo (anti autoclic)
const MAX_IMG = 700 * 1024;           // tamaño máximo por imagen subida (en base64)
const MAX_IMGS_TOTAL = 10 * 1024 * 1024;

/* ---------- HTTP: archivos e imágenes ---------- */
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
const RUTAS = { "/": "index.html", "/anfitrion": "anfitrion.html", "/jugar": "jugar.html" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname.startsWith("/api/")) return api(req, res, u);
  if (u.pathname === "/salud") { res.writeHead(200, { "content-type": "text/plain" }); return res.end("ok"); }
  const mi = u.pathname.match(/^\/img\/([A-Z0-9]{4})\/([a-f0-9]{16})$/);
  if (mi) {
    const p = partidas.get(mi[1]), im = p && p.imgs.get(mi[2]);
    if (!im) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": im.tipo, "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" });
    return res.end(im.buf);
  }
  const rel = RUTAS[u.pathname] || u.pathname.replace(/^\/+/, "");
  const file = path.normalize(path.join(PUB, rel));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); return res.end("No encontrado"); }
    res.writeHead(200, { "content-type": TIPOS[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache", "x-content-type-options": "nosniff" });
    res.end(data);
  });
});

/* ---------- partidas ---------- */
const partidas = new Map();
const hex = n => crypto.randomBytes(n).toString("hex");
function nuevoCodigo() {
  const L = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c; do { c = Array.from(crypto.randomBytes(4), b => L[b % L.length]).join(""); } while (partidas.has(c));
  return c;
}
// Pasa las imágenes subidas (data:...) a memoria y las cambia por una URL /img/...
function guardarImagenes(p, cfg) {
  let total = 0; const nuevas = new Map();
  const conv = ref => {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(ref || "");
    if (!m) return ref;
    if (m[2].length > MAX_IMG) throw new Error("Una imagen es demasiado grande. Usa fotos más ligeras.");
    total += m[2].length; if (total > MAX_IMGS_TOTAL) throw new Error("Las imágenes suman demasiado peso. Quita algunas.");
    const buf = Buffer.from(m[2], "base64"), h = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);
    nuevas.set(h, { buf, tipo: m[1] });
    return `/img/${p.codigo}/${h}`;
  };
  for (const r of cfg.rondas) {
    if (r.tipo === "img") r.o = r.o.map(conv);
    if (r.tipo === "zoom") r.img = conv(r.img);
  }
  for (const [h, v] of p.imgs) if (!nuevas.has(h) && JSON.stringify(cfg).includes(h)) nuevas.set(h, v);
  p.imgs = nuevas;
}
function aplicarConfig(p, entrada) {
  const v = Rondas.validar(entrada || Rondas.porDefecto());
  if (!v.ok) return v.errores;
  try { guardarImagenes(p, v.cfg); } catch (e) { return [e.message]; }
  p.cfg = v.cfg; p.maxPuntos = Rondas.maxPuntos(v.cfg);
  return null;
}
function crearPartida(cfg) {
  const p = { codigo: nuevoCodigo(), token: hex(16), fase: "sala", i: -1, jugadores: new Map(), rs: null,
    pausada: false, restante: 0, fin: 0, anfitriones: new Set(), tocado: Date.now(), timer: null, timerYa: null, envio: null, imgs: new Map(), cfg: null, maxPuntos: 0 };
  const err = aplicarConfig(p, cfg);
  if (err) { aplicarConfig(p, null); p.avisoConfig = err; }
  partidas.set(p.codigo, p);
  return p;
}
const R = p => p.cfg.rondas[p.i];
const G = p => p.cfg.general;
const conectados = p => [...p.jugadores.values()].filter(j => j.ws && j.ws.readyState === 1);
const datos = (p, j) => p.rs && p.rs.resp.get(j.id);
const enRonda = p => p.fase === "pregunta" || p.fase === "cerrada";
// Puntos visibles: lo confirmado + lo de la ronda actual si la carrera se mueve en vivo
function visibles(p, j) {
  const d = datos(p, j);
  return j.puntos + (d && enRonda(p) && G(p).movimiento === "vivo" && R(p).tipo !== "grupo" ? d.pts : 0);
}
function ranking(p) {
  return [...p.jugadores.values()].map(j => ({ j, v: visibles(p, j) }))
    .sort((a, b) => b.v - a.v || b.j.aciertos - a.j.aciertos || a.j.alta - b.j.alta);
}
function segundosRestantes(p) {
  if (p.fase !== "pregunta") return 0;
  if (p.pausada) return p.restante;
  return Math.max(0, Math.ceil((p.fin - Date.now()) / 1000));
}
function enviar(ws, m) { if (ws && ws.readyState === 1) { try { ws.send(typeof m === "string" ? m : JSON.stringify(m)); } catch (e) {} } }

/* ---------- lo que ve cada pantalla de la ronda ---------- */
function rondaPublica(p, paraAnfitrion) {
  const r = R(p); if (!r) return null;
  const rev = p.fase === "revelada";
  const o = { tipo: r.tipo, t: r.t };
  if (p.fase === "previa") { if (r.tipo === "zoom" && paraAnfitrion) Object.assign(o, { img: r.img, fx: r.fx, fy: r.fy, z: r.z, r: r.r }); if (r.tipo === "cerca") o.unidad = r.unidad; return o; }
  if (["q", "poll", "img", "zoom"].includes(r.tipo)) o.o = r.o;
  if (r.tipo === "ordena") o.o = p.rs.mezcla.map(k => r.o[k]);
  if (r.tipo === "zoom" && paraAnfitrion) Object.assign(o, { img: r.img, fx: r.fx, fy: r.fy, z: r.z, r: r.r });
  if (r.tipo === "cerca") o.unidad = r.unidad;
  if (r.tipo === "reflejos") o.ya = enRonda(p) && !p.pausada && Date.now() >= p.rs.goAt;
  if (r.tipo === "grupo") { o.total = p.rs.total; o.meta = p.rs.meta; o.exito = p.rs.total >= p.rs.meta; }
  if (rev) {
    if (r.c != null) o.c = r.c;
    if (r.e) o.e = r.e;
    if (r.tipo === "ordena") o.correcto = r.o;
    if (r.tipo === "cerca") o.valor = r.valor;
  }
  return o;
}
function resumenAnfitrion(p) {
  const r = R(p); if (!r || !p.rs) return null;
  const resp = [...p.rs.resp.entries()].map(([id, d]) => ({ d, j: p.jugadores.get(id) })).filter(x => x.j);
  const out = {};
  if (["q", "poll", "img", "zoom"].includes(r.tipo)) {
    out.conteo = r.o.map((_, k) => resp.filter(x => x.d.o === k).length);
  }
  if (r.tipo === "tap") { out.totalTaps = resp.reduce((a, x) => a + x.d.taps, 0); out.top = resp.sort((a, b) => b.d.taps - a.d.taps).slice(0, 5).map(x => ({ n: x.j.nick, v: x.d.taps })); }
  if (r.tipo === "reflejos") { out.tempranos = resp.filter(x => x.d.early).length; out.top = resp.filter(x => x.d.ms != null).sort((a, b) => a.d.ms - b.d.ms).slice(0, 5).map(x => ({ n: x.j.nick, v: x.d.ms })); }
  if (r.tipo === "ordena") out.perfectos = resp.filter(x => x.d.k === 4).length;
  if (r.tipo === "cerca") out.top = resp.filter(x => x.d.valor != null).sort((a, b) => Math.abs(a.d.valor - r.valor) - Math.abs(b.d.valor - r.valor)).slice(0, 5).map(x => ({ n: x.j.nick, v: x.d.valor }));
  if (r.tipo === "grupo") out.participantes = resp.filter(x => x.d.taps > 0).length;
  // En rondas de puntos con respuesta oculta, el conteo y los mejores solo se muestran al revelar (salvo tap y grupo, que son en vivo)
  if (p.fase !== "revelada" && !["poll", "tap", "grupo"].includes(r.tipo)) { delete out.conteo; delete out.top; delete out.perfectos; }
  if (p.fase !== "revelada" && r.tipo === "poll") delete out.conteo;
  return out;
}
function base(p) {
  return { t: "estado", codigo: p.codigo, fase: p.fase, pausada: p.pausada, i: p.i, total: p.cfg.rondas.length,
    restante: segundosRestantes(p), duracion: R(p) ? Rondas.tiempoDe(R(p), G(p)) : 0, maxPuntos: p.maxPuntos || 1, movimiento: G(p).movimiento,
    previa: p.fase === "previa" ? Math.max(1, Math.ceil((p.previaFin - Date.now()) / 1000)) : 0 };
}
function estadoAnfitrion(p) {
  const r = ranking(p);
  return Object.assign(base(p), {
    rol: "anfitrion", ronda: rondaPublica(p, true), res: resumenAnfitrion(p),
    respondieron: p.rs ? [...p.rs.resp.values()].filter(d => d.listo).length : 0, conectados: conectados(p).length,
    resumenConfig: { rondas: p.cfg.rondas.length, tiempo: G(p).tiempo, movimiento: G(p).movimiento, tipos: p.cfg.rondas.map(x => x.tipo) },
    avisoConfig: p.avisoConfig,
    jugadores: r.map(({ j, v }, k) => { const d = datos(p, j); return { n: j.nick, av: j.av, p: v, a: j.aciertos, racha: j.racha || 0, on: !!(j.ws && j.ws.readyState === 1), pos: k + 1, ult: d && p.fase === "revelada" ? d.pts : 0 }; })
  });
}
function estadoJugador(p, j, r, ronda) {
  const d = datos(p, j), pos = r.findIndex(x => x.j === j) + 1;
  const yo = { n: j.nick, av: j.av, p: visibles(p, j), a: j.aciertos, racha: j.racha || 0, pos, de: r.length, listo: !!(d && d.listo), d: null };
  if (d) yo.d = { o: d.o, taps: d.taps, early: d.early, ms: d.ms, orden: d.orden, valor: d.valor, k: d.k,
    pts: (p.fase === "revelada" || (G(p).movimiento === "vivo" && R(p).tipo !== "grupo")) ? d.pts : null, acierto: p.fase === "revelada" ? !!d.acierto : null, bonoRacha: p.fase === "revelada" ? d.bonoRacha || 0 : 0 };
  return Object.assign(base(p), { rol: "jugador", ronda, yo });
}
function difundir(p, inmediato) {
  p.tocado = Date.now(); sucio = true;
  if (inmediato) { clearTimeout(p.envio); p.envio = null; return enviarTodo(p); }
  if (p.envio) return;
  p.envio = setTimeout(() => { p.envio = null; enviarTodo(p); }, 150);
}
function enviarTodo(p) {
  const a = JSON.stringify(estadoAnfitrion(p));
  for (const ws of p.anfitriones) enviar(ws, a);
  const r = ranking(p), ronda = p.fase === "sala" ? null : rondaPublica(p, false);
  for (const j of p.jugadores.values()) if (j.ws) enviar(j.ws, estadoJugador(p, j, r, ronda));
}

/* ---------- flujo de la partida ---------- */
function abrirRonda(p, i) {
  clearTimeout(p.timer); clearTimeout(p.timerYa);
  p.i = i; p.pausada = false;
  const r = R(p);
  p.rs = { inicio: Date.now(), resp: new Map(), total: 0, meta: 0, mezcla: null, goAt: 0 };
  if (r.tipo === "ordena") { do { p.rs.mezcla = [0, 1, 2, 3].sort(() => Math.random() - .5); } while (p.rs.mezcla.every((v, k) => v === k)); }
  if (r.tipo === "grupo") p.rs.meta = Math.max(20, r.meta * Math.max(1, conectados(p).length));
  const lectura = G(p).lectura || 0;
  if (lectura > 0) {
    // Cuenta 3-2-1: la pregunta se ve, pero todavía no se puede responder
    p.fase = "previa"; p.previaFin = Date.now() + lectura * 1000;
    p.timer = setTimeout(() => { if (p.fase === "previa") { iniciarRonda(p); difundir(p, true); } }, lectura * 1000);
  } else iniciarRonda(p);
}
function iniciarRonda(p) {
  clearTimeout(p.timer);
  const r = R(p), dur = Rondas.tiempoDe(r, G(p));
  p.fase = "pregunta"; p.pausada = false;
  p.fin = Date.now() + dur * 1000; p.restante = dur; p.rs.inicio = Date.now();
  if (r.tipo === "reflejos") { const max = Math.max(2500, Math.min(7000, dur * 1000 - 3500)); p.rs.goAt = Date.now() + 2000 + Math.random() * (max - 2000); programarYa(p); }
  programarCierre(p);
}
function programarYa(p) {
  clearTimeout(p.timerYa);
  p.timerYa = setTimeout(() => { if (p.fase === "pregunta" && !p.pausada) difundir(p, true); }, Math.max(0, p.rs.goAt - Date.now()) + 5);
}
function programarCierre(p) {
  clearTimeout(p.timer);
  p.timer = setTimeout(() => { if (p.fase === "pregunta" && !p.pausada) { cerrar(p); difundir(p, true); } }, Math.max(0, p.fin - Date.now()) + 50);
}
function cerrar(p) { clearTimeout(p.timer); clearTimeout(p.timerYa); p.pausada = false; p.fase = "cerrada"; calcularGrupo(p); }
function calcularGrupo(p) {
  const r = R(p); if (!r || r.tipo !== "grupo") return;
  const ok = p.rs.total >= p.rs.meta;
  for (const d of p.rs.resp.values()) { d.pts = ok && d.taps > 0 ? r.pts : 0; d.acierto = ok && d.taps > 0; }
}
function revelar(p) {
  if (!enRonda(p)) return;
  if (p.fase === "pregunta") cerrar(p);
  // Rachas: en preguntas con respuesta correcta, desde la tercera seguida se gana un bono
  const r = R(p);
  if (["q", "img", "zoom"].includes(r.tipo)) {
    for (const j of p.jugadores.values()) {
      const d = p.rs.resp.get(j.id);
      if (d && d.acierto) { j.racha = (j.racha || 0) + 1; if (G(p).racha && j.racha >= 3) { d.pts += Rondas.BONO_RACHA; d.bonoRacha = Rondas.BONO_RACHA; } }
      else j.racha = 0;
    }
  }
  // Confirmar puntos de la ronda
  for (const [id, d] of p.rs.resp) {
    const j = p.jugadores.get(id); if (!j) continue;
    j.puntos = Math.max(0, j.puntos + d.pts);
    if (d.acierto) j.aciertos++;
  }
  p.fase = "revelada";
}
const ACCIONES = {
  iniciar(p) { if (p.fase !== "sala") return; for (const j of p.jugadores.values()) { j.puntos = 0; j.aciertos = 0; j.racha = 0; } abrirRonda(p, 0); },
  pausar(p) { if (p.fase !== "pregunta" || p.pausada) return; p.restante = segundosRestantes(p); p.pausada = true; p.rs.faltaYa = Math.max(0, p.rs.goAt - Date.now()); clearTimeout(p.timer); clearTimeout(p.timerYa); },
  reanudar(p) {
    if (p.fase !== "pregunta" || !p.pausada) return;
    p.pausada = false; p.fin = Date.now() + p.restante * 1000;
    p.rs.inicio = Date.now() - (Rondas.tiempoDe(R(p), G(p)) - p.restante) * 1000;
    if (R(p).tipo === "reflejos" && p.rs.faltaYa > 0) { p.rs.goAt = Date.now() + p.rs.faltaYa; programarYa(p); }
    programarCierre(p);
  },
  revelar,
  siguiente(p) {
    if (enRonda(p)) return revelar(p);
    if (p.fase !== "revelada") return;
    if (p.i + 1 >= p.cfg.rondas.length) { p.fase = "final"; return; }
    abrirRonda(p, p.i + 1);
  },
  terminar(p) { if (p.fase === "previa") p.fase = "cerrada"; if (enRonda(p)) revelar(p); clearTimeout(p.timer); clearTimeout(p.timerYa); p.pausada = false; p.fase = "final"; },
  reiniciar(p) { clearTimeout(p.timer); clearTimeout(p.timerYa); p.fase = "sala"; p.i = -1; p.pausada = false; p.rs = null; for (const j of p.jugadores.values()) { j.puntos = 0; j.aciertos = 0; j.racha = 0; } }
};

/* ---------- respuestas de los jugadores ---------- */
function nuevoDato(p, j) { let d = p.rs.resp.get(j.id); if (!d) { d = { pts: 0, taps: 0, listo: false, acierto: false, ult: 0 }; p.rs.resp.set(j.id, d); } return d; }
function rapidez(p) { const dur = Rondas.tiempoDe(R(p), G(p)) * 1000; return Math.max(0, 1 - (Date.now() - p.rs.inicio) / dur); }
function responder(p, j, m) {
  const r = R(p);
  if (!r || p.fase !== "pregunta" || p.pausada) return "La ronda no está abierta.";
  if (Date.now() > p.fin + 300) return "Se acabó el tiempo.";
  const g = G(p);
  // Rondas de toques: se acumulan (con límite de velocidad)
  if (r.tipo === "tap" || r.tipo === "grupo") {
    if (m.t !== "taps") return null;
    const d = nuevoDato(p, j), ahora = Date.now();
    const desde = d.ult ? ahora - d.ult : ahora - p.rs.inicio;
    const permitido = Math.ceil(desde / 1000 * TAPS_POR_SEG) + 2;
    const n = Math.max(0, Math.min(Math.floor(Number(m.n) || 0), permitido, 60));
    d.ult = ahora; d.taps += n; d.listo = d.taps > 0;
    if (r.tipo === "tap") { d.pts = Math.round(r.tope * Math.min(1, d.taps / r.meta)); d.acierto = d.taps >= r.meta; }
    else p.rs.total += n;
    return null;
  }
  const ya = p.rs.resp.get(j.id);
  if (ya && ya.listo) return "Ya respondiste esta ronda.";
  const d = nuevoDato(p, j);
  if (["q", "poll", "img", "zoom"].includes(r.tipo)) {
    const o = Number(m.o); if (!Number.isInteger(o) || o < 0 || o >= r.o.length) return "Opción no válida.";
    d.o = o;
    if (r.tipo !== "poll" && o === r.c) { d.pts = g.base + Math.round(g.bono * rapidez(p)); d.acierto = true; }
  } else if (r.tipo === "reflejos") {
    if (m.early || Date.now() < p.rs.goAt) { d.early = true; d.pts = -r.castigo; }
    else {
      const ms = Math.min(5000, Math.max(100, Math.round(Number(m.ms) || 5000)));
      d.ms = ms; d.pts = Math.round(g.base * Math.min(1, Math.max(0.15, (1500 - ms) / 1200))); d.acierto = ms < 700;
    }
  } else if (r.tipo === "ordena") {
    const ord = Array.isArray(m.orden) ? m.orden.map(Number) : [];
    if (ord.length !== 4 || new Set(ord).size !== 4 || ord.some(x => !(x >= 0 && x < 4))) return "Orden no válido.";
    const real = ord.map(x => p.rs.mezcla[x]);
    d.orden = ord; d.k = real.filter((v, k) => v === k).length;
    d.pts = Math.round(g.base * d.k / 4) + (d.k === 4 ? Math.round(g.bono * rapidez(p)) : 0); d.acierto = d.k === 4;
  } else if (r.tipo === "cerca") {
    const v = Number(m.valor); if (!Number.isFinite(v)) return "Escribe un número.";
    d.valor = v; const dist = Math.abs(v - r.valor);
    d.pts = Math.round(g.base * Math.max(0, 1 - dist / r.rango)); d.acierto = dist <= r.rango * 0.1;
  }
  d.listo = true;
  return null;
}

/* ---------- WebSocket ---------- */
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 12 * 1024 * 1024 });
let conexiones = 0;
function manejar(ws, raw) {
    // Los mensajes grandes solo se aceptan del anfitrión (configuración con imágenes)
    if (raw.length > 4096 && ws.rol !== "anfitrion" && !/"t":"crear"/.test(raw.subarray(0, 40).toString())) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== "object") return;
    if (m.t === "latido") return;

    if (m.t === "crear") {
      const p = crearPartida(m.cfg); ws.rol = "anfitrion"; ws.partida = p; p.anfitriones.add(ws);
      enviar(ws, { t: "creada", codigo: p.codigo, token: p.token, errores: p.avisoConfig || null });
      return difundir(p, true);
    }
    if (m.t === "anfitrion") {
      const p = partidas.get(String(m.codigo || "").toUpperCase());
      if (!p || m.token !== p.token) return enviar(ws, { t: "error", motivo: "sin_partida", msg: "Esa partida ya no existe. Crea una nueva." });
      ws.rol = "anfitrion"; ws.partida = p; p.anfitriones.add(ws); return difundir(p, true);
    }
    if (m.t === "config" && ws.rol === "anfitrion") {
      const p = ws.partida;
      if (p.fase !== "sala") return enviar(ws, { t: "config_error", errores: ["La configuración solo se puede cambiar antes de iniciar o después de reiniciar."] });
      const err = aplicarConfig(p, m.cfg);
      if (err) return enviar(ws, { t: "config_error", errores: err });
      p.avisoConfig = null; enviar(ws, { t: "config_ok" }); return difundir(p, true);
    }
    if (m.t === "accion" && ws.rol === "anfitrion" && ACCIONES[m.a]) { const p = ws.partida; ACCIONES[m.a](p); return difundir(p, true); }

    if (m.t === "unirse") {
      const p = partidas.get(String(m.codigo || "").trim().toUpperCase());
      if (!p) return enviar(ws, { t: "error", motivo: "codigo", msg: "No encontramos una partida con ese código." });
      let j = m.id && m.clave ? p.jugadores.get(String(m.id)) : null;
      if (j && j.clave !== m.clave) j = null;
      if (!j) {
        let nick = String(m.nick || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 18);
        if (!nick) return enviar(ws, { t: "error", motivo: "nick", msg: "Escribe un apodo." });
        if (p.jugadores.size >= MAX_JUGADORES) return enviar(ws, { t: "error", motivo: "lleno", msg: "La partida está llena." });
        const usados = new Set([...p.jugadores.values()].map(x => x.nick.toLowerCase()));
        let b = nick, k = 2; while (usados.has(nick.toLowerCase())) nick = b.slice(0, 15) + " " + k++;
        j = { id: hex(8), clave: hex(12), nick, puntos: 0, aciertos: 0, racha: 0, alta: Date.now(), ws: null, av: AVATARES[Math.floor(Math.random() * AVATARES.length)] };
        p.jugadores.set(j.id, j);
      }
      if (AVATARES.includes(m.av)) j.av = m.av;
      if (j.ws && j.ws !== ws) { try { j.ws.close(4000, "otra sesión"); } catch (e) {} }
      j.ws = ws; ws.rol = "jugador"; ws.partida = p; ws.jugador = j;
      enviar(ws, { t: "unido", id: j.id, clave: j.clave, nick: j.nick, av: j.av, codigo: p.codigo });
      return difundir(p, true);
    }
    if (m.t === "reaccion" && ws.rol === "jugador") {
      const p = ws.partida, j = ws.jugador, e = Number(m.e), ahora = Date.now();
      if (!Number.isInteger(e) || e < 0 || e >= REACCIONES || ahora - (j.ultReac || 0) < 1200) return;
      j.ultReac = ahora; p.tocado = ahora;
      const txt = JSON.stringify({ t: "reaccion", e, n: j.nick, av: j.av });
      for (const h of p.anfitriones) enviar(h, txt);
      return;
    }
    if ((m.t === "responder" || m.t === "taps") && ws.rol === "jugador") {
      const p = ws.partida, j = ws.jugador;
      if (Number(m.i) !== p.i) return enviar(ws, { t: "aviso", msg: "Esa ronda ya cambió." });
      const err = responder(p, j, m);
      if (err) return enviar(ws, { t: "aviso", msg: err });
      if (m.t === "responder") enviar(ws, estadoJugador(p, j, ranking(p), rondaPublica(p, false)));
      return difundir(p);
    }
}
function cierre(ws) {
    const p = ws.partida; if (!p) return;
    if (ws.rol === "anfitrion") p.anfitriones.delete(ws);
    if (ws.rol === "jugador" && ws.jugador && ws.jugador.ws === ws) ws.jugador.ws = null;
    difundir(p);
}
wss.on("connection", ws => {
  conexiones++; if (conexiones <= 5 || conexiones % 50 === 0) console.log("[ws] conexión abierta #" + conexiones);
  ws.vivo = true;
  ws.on("pong", () => { ws.vivo = true; });
  ws.on("message", raw => manejar(ws, raw));
  ws.on("close", () => cierre(ws));
});

/* ---------- Respaldo por HTTP (para redes que bloquean WebSocket) ---------- */
// Un "socket" que se comporta como WebSocket pero entrega los mensajes por consultas largas (long polling)
const sockets = new Map();
class SocketHttp {
  constructor() { this.sid = hex(16); this.readyState = 1; this.cola = []; this.espera = null; this.visto = Date.now(); this.http = true; sockets.set(this.sid, this); }
  send(txt) {
    if (this.readyState !== 1) return;
    // De los estados solo importa el más reciente: se reemplaza el anterior en la cola
    if (txt.startsWith('{"t":"estado"')) { const k = this.cola.findIndex(x => x.startsWith('{"t":"estado"')); if (k >= 0) this.cola.splice(k, 1); }
    this.cola.push(txt); if (this.cola.length > 200) this.cola.splice(0, this.cola.length - 200);
    this.vaciar();
  }
  vaciar() { if (this.espera && this.cola.length) { const res = this.espera; this.espera = null; clearTimeout(res.t); responder200(res, "[" + this.cola.join(",") + "]"); this.cola = []; } }
  close() { if (this.readyState !== 1) return; this.readyState = 3; sockets.delete(this.sid); if (this.espera) { clearTimeout(this.espera.t); responder200(this.espera, "[]"); this.espera = null; } cierre(this); }
  terminate() { this.close(); }
  ping() {}
}
function responder200(res, cuerpo) { try { res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(cuerpo); } catch (e) {} }
function api(req, res, u) {
  const ruta = u.pathname.slice(5), sid = u.searchParams.get("sid") || "";
  if (ruta === "abrir" && req.method === "POST") { const s = new SocketHttp(); return responder200(res, JSON.stringify({ sid: s.sid })); }
  const s = sockets.get(sid);
  if (!s) { res.writeHead(410, { "content-type": "text/plain" }); return res.end("sesion"); }
  s.visto = Date.now();
  if (ruta === "recibir" && req.method === "GET") {
    if (s.espera) { clearTimeout(s.espera.t); responder200(s.espera, "[]"); }
    s.espera = res; res.t = setTimeout(() => { if (s.espera === res) { s.espera = null; responder200(res, "[]"); } }, 20000);
    req.on("close", () => { if (s.espera === res) { clearTimeout(res.t); s.espera = null; } });
    return s.vaciar();
  }
  if (ruta === "enviar" && req.method === "POST") {
    const partes = []; let n = 0;
    req.on("data", d => { n += d.length; if (n > 12 * 1024 * 1024) { req.destroy(); return; } partes.push(d); });
    req.on("end", () => { res.writeHead(204, { "cache-control": "no-store" }); res.end(); try { manejar(s, Buffer.concat(partes)); } catch (e) { console.error(e); } });
    return;
  }
  if (ruta === "cerrar" && req.method === "POST") { s.close(); res.writeHead(204); return res.end(); }
  res.writeHead(404); res.end();
}
setInterval(() => { for (const s of sockets.values()) if (!s.espera && Date.now() - s.visto > 45000) s.close(); }, 10000);

setInterval(() => {
  for (const ws of wss.clients) { if (!ws.vivo) { ws.terminate(); continue; } ws.vivo = false; try { ws.ping(); } catch (e) {} }
  for (const [c, p] of partidas) if (Date.now() - p.tocado > 6 * 3600e3) { clearTimeout(p.timer); clearTimeout(p.timerYa); partidas.delete(c); }
}, 25000);
// Cuenta regresiva para todos cada segundo mientras hay ronda abierta
setInterval(() => { for (const p of partidas.values()) if ((p.fase === "pregunta" && !p.pausada) || p.fase === "previa") difundir(p, true); }, 1000);

/* ---------- Guardado de partidas (sobreviven a un reinicio del servidor) ---------- */
// Si existe REDIS_URL (Render Key Value), el estado se guarda cada 3 segundos y se recupera al arrancar.
let sucio = false, redis = null;
const CLAVE = "carrera-posada:partidas";
function volcar() {
  return [...partidas.values()].filter(p => p.fase !== "final" || Date.now() - p.tocado < 3600e3).map(p => ({
    codigo: p.codigo, token: p.token, fase: p.fase, i: p.i, cfg: p.cfg, maxPuntos: p.maxPuntos, avisoConfig: p.avisoConfig || null,
    restante: p.fase === "previa" ? Rondas.tiempoDe(R(p), G(p)) : segundosRestantes(p), tocado: p.tocado,
    rs: p.rs ? { total: p.rs.total, meta: p.rs.meta, mezcla: p.rs.mezcla, goPasado: p.rs.goAt && Date.now() >= p.rs.goAt, resp: [...p.rs.resp.entries()] } : null,
    jugadores: [...p.jugadores.values()].map(j => ({ id: j.id, clave: j.clave, nick: j.nick, puntos: j.puntos, aciertos: j.aciertos, racha: j.racha || 0, alta: j.alta, av: j.av })),
    imgs: [...p.imgs.entries()].map(([h, v]) => [h, v.tipo, v.buf.toString("base64")])
  }));
}
function restaurar(lista) {
  for (const x of lista || []) {
    const p = { codigo: x.codigo, token: x.token, fase: x.fase, i: x.i, cfg: x.cfg, maxPuntos: x.maxPuntos, avisoConfig: x.avisoConfig,
      pausada: false, restante: x.restante, fin: 0, anfitriones: new Set(), tocado: x.tocado || Date.now(), timer: null, timerYa: null, envio: null,
      jugadores: new Map(x.jugadores.map(j => [j.id, Object.assign(j, { ws: null })])),
      imgs: new Map((x.imgs || []).map(([h, tipo, b]) => [h, { tipo, buf: Buffer.from(b, "base64") }])), rs: null };
    if (x.rs) p.rs = { inicio: Date.now(), total: x.rs.total, meta: x.rs.meta, mezcla: x.rs.mezcla, goAt: 0, faltaYa: x.rs.goPasado ? 0 : 2000, resp: new Map(x.rs.resp) };
    // Una ronda que estaba abierta queda en pausa: el anfitrión decide cuándo continuar
    if (p.fase === "previa" || p.fase === "pregunta") { p.fase = "pregunta"; p.pausada = true; p.restante = Math.max(3, x.restante || 10); }
    partidas.set(p.codigo, p);
  }
}
async function guardarAhora() {
  if (!redis || !sucio) return; sucio = false;
  try { await redis.set(CLAVE, JSON.stringify(volcar()), { EX: 12 * 3600 }); } catch (e) { sucio = true; console.error("No se pudo guardar:", e.message); }
}
async function arrancar() {
  if (process.env.REDIS_URL) {
    try {
      const { createClient } = require("redis");
      redis = createClient({ url: process.env.REDIS_URL, socket: { reconnectStrategy: n => Math.min(n * 500, 5000) } });
      redis.on("error", e => console.error("Redis:", e.message));
      await redis.connect();
      const txt = await redis.get(CLAVE);
      if (txt) { restaurar(JSON.parse(txt)); console.log(`Partidas recuperadas: ${partidas.size}`); }
      setInterval(guardarAhora, 3000);
    } catch (e) { console.error("Sin guardado de partidas:", e.message); redis = null; }
  }
  server.listen(PORT, () => console.log(`La Carrera de la Posada lista en http://localhost:${PORT}${redis ? " (con guardado)" : ""}`));
}
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, async () => { sucio = true; await guardarAhora(); process.exit(0); });
arrancar();
module.exports = { server };

// La Carrera de la Posada — servidor de tiempo real (HTTP + WebSocket).
// Ejecutar: npm install && npm start   (usa la variable PORT si existe; si no, 3000)
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { WebSocketServer } = require("ws");
const Rondas = require("./public/rondas.js");
const Licencias = require("./licencias.js");
const AVATARES = require("./public/imagenes.js").Imagenes.lista.map(x => x.id);
const REACCIONES = 6;

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, "public");
const MAX_JUGADORES = 150;
const TAPS_POR_SEG = 15;
const FUGA_ARBOL = 0.015;             // el árbol pierde 1.5% de la meta por segundo si no tocan              // límite de toques por segundo (anti autoclic)
const MAX_IMG = 700 * 1024;           // tamaño máximo por imagen subida (en base64)
const MAX_IMGS_TOTAL = 10 * 1024 * 1024;
const MAX_SELFIE = 260 * 1024;          // selfie ya reducida en el celular (base64)

/* ---------- Venta: códigos de acceso ---------- */
// Si LICENCIA_SECRETO existe, crear una partida pide un código de acceso válido (o la clave de administrador).
// Sin LICENCIA_SECRETO (por ejemplo, en tu computadora) cualquiera puede crear partidas.
const SECRETO = process.env.LICENCIA_SECRETO || "";
const MAX_DEMO = 5;     // la demo gratis deja jugar a 5 personas
const RONDAS_DEMO = 3;  // y juega solo 3 rondas, sin carrera ni cierre (repetición, podio, premios, árbol)
const ADMIN = process.env.ADMIN_CLAVE || "";
const VENTA = {
  instagram: (process.env.VENTA_INSTAGRAM || "braandon_espinoza").replace(/^@/, ""),
  whatsapp: (process.env.VENTA_WHATSAPP || "").replace(/\D/g, ""),
  pago: /^https:\/\//.test(process.env.VENTA_PAGO_LINK || "") ? process.env.VENTA_PAGO_LINK : "",
  precio: (process.env.VENTA_PRECIO || "").trim(),   // vacío = no se muestra; se pregunta por mensaje
  antes: (process.env.VENTA_PRECIO_ANTES || "").trim(),   // precio regular tachado (vacío = sin descuento)
  promoHasta: process.env.VENTA_PROMO_HASTA || "",
  dias: Licencias.DIAS_VIGENCIA, jugadores: Licencias.MAX_JUGADORES
};
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const esAdmin = c => !!ADMIN && ADMIN.length >= 12 && igual(c, ADMIN);
function revisarAcceso(codigo) {
  if (!SECRETO) return { ok: true, libre: true };
  if (/^\s*demo\s*$/i.test(codigo)) return { ok: true, demo: true, max: MAX_DEMO };
  if (esAdmin(codigo)) return { ok: true, dueno: true };
  return Licencias.revisar(SECRETO, codigo);
}
// Freno a quien prueba claves o códigos al azar
const intentos = new Map();
function frenado(ip, max) {
  const a = Date.now(), x = intentos.get(ip);
  if (!x || a - x.t > 15 * 60e3) { intentos.set(ip, { n: 1, t: a }); return false; }
  return ++x.n > max;
}
setInterval(() => { const a = Date.now(); for (const [k, x] of intentos) if (a - x.t > 15 * 60e3) intentos.delete(k); }, 60e3);
const ipDe = req => String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();

/* ---------- HTTP: archivos e imágenes ---------- */
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon" };
const RUTAS = { "/": "index.html", "/anfitrion": "anfitrion.html", "/jugar": "jugar.html", "/comprar": "comprar.html", "/guia": "guia.html", "/privacidad": "privacidad.html", "/admin": "admin.html" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname.startsWith("/api/")) return api(req, res, u);
  if (u.pathname === "/salud") { res.writeHead(200, { "content-type": "text/plain" }); return res.end("ok"); }
  const ms = u.pathname.match(/^\/selfie\/([A-Z0-9]{4})\/([a-f0-9]{16})\/([a-f0-9]{12})$/);
  if (ms) {
    const p = partidas.get(ms[1]), f = p && p.selfies.get(ms[2]);
    if (!f || f.h !== ms[3]) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": f.tipo, "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" });
    return res.end(f.buf);
  }
  const mc = u.pathname.match(/^\/collage\/([A-Z0-9]{4})\/([a-f0-9]{12})$/);
  if (mc) {
    const p = partidas.get(mc[1]), f = p && p.collage;
    if (!f || f.h !== mc[2]) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": f.tipo, "cache-control": "private, max-age=86400", "content-disposition": `inline; filename="collage-posada-${new Date().getFullYear()}.jpg"`, "x-content-type-options": "nosniff" });
    return res.end(f.buf);
  }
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
    if (r.tipo === "zoom" || r.tipo === "puzzle") r.img = conv(r.img);
  }
  for (const [h, v] of p.imgs) if (!nuevas.has(h) && JSON.stringify(cfg).includes(h)) nuevas.set(h, v);
  p.imgs = nuevas;
}
function aplicarConfig(p, entrada) {
  const v = Rondas.validar(entrada || Rondas.porDefecto());
  if (!v.ok) return v.errores;
  try { guardarImagenes(p, v.cfg); } catch (e) { return [e.message]; }
  // La demo gratis juega solo las primeras rondas y luego invita a comprar
  if (p.lic && p.lic.demo && v.cfg.rondas.length > RONDAS_DEMO) v.cfg.rondas = v.cfg.rondas.slice(0, RONDAS_DEMO);
  p.cfg = v.cfg; p.maxPuntos = Rondas.maxPuntos(v.cfg);
  return null;
}
function crearPartida(cfg, lic) {
  const p = { codigo: nuevoCodigo(), token: hex(16), fase: "sala", i: -1, jugadores: new Map(), rs: null,
    pausada: false, restante: 0, fin: 0, anfitriones: new Set(), tocado: Date.now(), timer: null, timerYa: null, envio: null, imgs: new Map(), cfg: null, maxPuntos: 0, selfies: new Map(), hist: [], posPrev: new Map(), etapa: 0, collage: null, collagePos: {}, lic };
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
const mult = r => (r && r.doble ? 2 : 1);
const fotoDe = (p, j, aunOculta) => { const f = p.selfies.get(j.id); return f && (aunOculta || !f.oculta) ? `/selfie/${p.codigo}/${j.id}/${f.h}` : null; };
const revolver = a => { for (let k = a.length - 1; k > 0; k--) { const x = crypto.randomInt(k + 1); [a[k], a[x]] = [a[x], a[k]]; } return a; };
// Fotos que le tocan a cada jugador para votar: 4 al azar, repartidas para que todas reciban vistas parecidas
function fotosPara(p, j) {
  let f = p.rs.fotosDe.get(j.id); if (f) return f;
  const vistas = p.rs.vistas || (p.rs.vistas = new Map());
  const cand = revolver([...p.jugadores.values()].filter(x => x !== j && fotoDe(p, x)));
  cand.sort((a, b) => (vistas.get(a.id) || 0) - (vistas.get(b.id) || 0));
  f = cand.slice(0, 4).map(x => x.id); f.forEach(id => vistas.set(id, (vistas.get(id) || 0) + 1));
  p.rs.fotosDe.set(j.id, f); return f;
}
// Puntos visibles: lo confirmado + lo de la ronda actual si la carrera se mueve en vivo
function visibles(p, j) {
  const d = datos(p, j);
  return j.puntos + (d && enRonda(p) && G(p).movimiento === "vivo" && !["grupo", "mayoria", "votafoto"].includes(R(p).tipo) ? d.pts : 0);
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
  if (r.doble) o.doble = true;
  if (r.tipo === "musica" && paraAnfitrion) o.cancion = r.cancion;
  if (p.fase === "previa") {
    if (r.tipo === "zoom" && paraAnfitrion) Object.assign(o, { img: r.img, fx: r.fx, fy: r.fy, z: r.z, r: r.r });
    if (r.tipo === "cerca") o.unidad = r.unidad;
    if (r.tipo === "ordena") o.o = p.rs.mezcla.map(k => r.o[k]);           // en ordena se pueden leer los elementos antes
    if (r.tipo === "apuesta") { o.t = r.pista; o.apostar = true; }           // la pregunta se oculta mientras apuestan
    return o;
  }
  if (Rondas.CON_OPCIONES.includes(r.tipo)) o.o = r.o;
  if (r.tipo === "puzzle") Object.assign(o, { img: r.img, tam: r.tam, mezcla: p.rs.mezcla });
  if (r.tipo === "selfie") o.pts = r.pts;
  if (r.tipo === "ordena") o.o = p.rs.mezcla.map(k => r.o[k]);
  if (r.tipo === "zoom" && paraAnfitrion) Object.assign(o, { img: r.img, fx: r.fx, fy: r.fy, z: r.z, r: r.r });
  if (r.tipo === "cerca") o.unidad = r.unidad;
  if (r.tipo === "reflejos") o.ya = enRonda(p) && !p.pausada && Date.now() >= p.rs.goAt;
  if (r.tipo === "grupo") { o.total = Math.round(p.rs.total); o.meta = p.rs.meta; o.nivel = nivelArbol(p); o.exito = o.nivel > 0; }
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
  if (Rondas.CON_OPCIONES.includes(r.tipo)) {
    out.conteo = r.o.map((_, k) => resp.filter(x => x.d.o === k).length);
  }
  if (r.tipo === "mayoria" && p.fase === "revelada") out.ganadora = p.rs.ganadoras || [];
  if (r.tipo === "apuesta") { out.apostaron = [...p.rs.apuestas.values()].filter(v => v > 0).length; out.totalApostado = [...p.rs.apuestas.values()].reduce((a, v) => a + v, 0); }
  if (r.tipo === "puzzle") { out.terminaron = resp.filter(x => x.d.listo).length; out.top = resp.filter(x => x.d.listo).sort((a, b) => a.d.seg - b.d.seg).slice(0, 5).map(x => ({ n: x.j.nick, v: x.d.seg })); }
  if (r.tipo === "selfie") out.enviaron = resp.filter(x => x.d.listo).length;
  if (r.tipo === "votafoto") {
    out.votaron = resp.filter(x => x.d.voto).length; out.hayFotos = [...p.jugadores.values()].filter(j => fotoDe(p, j)).length;
    const votos = new Map(); for (const x of resp) if (x.d.voto) votos.set(x.d.voto, (votos.get(x.d.voto) || 0) + 1);
    out.top = [...votos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, v]) => { const j = p.jugadores.get(id); return j ? { n: j.nick, v, foto: fotoDe(p, j), id } : null; }).filter(Boolean);
  }
  if (r.tipo === "tap") { out.metaGrupo = Math.max(30, Math.round(r.meta * 0.6 * Math.max(1, conectados(p).length))); out.totalTaps = resp.reduce((a, x) => a + x.d.taps, 0); out.top = resp.sort((a, b) => b.d.taps - a.d.taps).slice(0, 5).map(x => ({ n: x.j.nick, v: x.d.taps })); }
  if (r.tipo === "reflejos") { out.tempranos = resp.filter(x => x.d.early).length; out.top = resp.filter(x => x.d.ms != null).sort((a, b) => a.d.ms - b.d.ms).slice(0, 5).map(x => ({ n: x.j.nick, v: x.d.ms })); }
  if (r.tipo === "ordena") out.perfectos = resp.filter(x => x.d.k === 4).length;
  if (r.tipo === "cerca") out.top = resp.filter(x => x.d.valor != null).sort((a, b) => Math.abs(a.d.valor - r.valor) - Math.abs(b.d.valor - r.valor)).slice(0, 5).map(x => ({ n: x.j.nick, v: x.d.valor }));
  if (r.tipo === "grupo") out.participantes = resp.filter(x => x.d.taps > 0).length;
  // En rondas de puntos con respuesta oculta, el conteo y los mejores solo se muestran al revelar (salvo tap y grupo, que son en vivo)
  if (p.fase !== "revelada" && !["poll", "tap", "grupo", "puzzle"].includes(r.tipo)) { delete out.conteo; delete out.top; delete out.perfectos; }
  if (p.fase !== "revelada" && r.tipo === "poll") delete out.conteo;
  return out;
}
function base(p) {
  return { t: "estado", codigo: p.codigo, fase: p.fase, pausada: p.pausada, i: p.i, total: p.cfg.rondas.length,
    restante: segundosRestantes(p), duracion: R(p) ? Rondas.tiempoDe(R(p), G(p)) : 0, maxPuntos: p.maxPuntos || 1, movimiento: G(p).movimiento,
    previa: p.fase === "previa" ? Math.max(1, Math.ceil((p.previaFin - Date.now()) / 1000)) : 0,
    etapa: p.fase === "final" ? p.etapa : 0, mensaje: p.fase === "final" && p.etapa >= 4 ? G(p).mensaje : undefined,
    collage: p.fase === "final" && p.collage ? `/collage/${p.codigo}/${p.collage.h}` : undefined,
    bonos: [G(p).premio1, G(p).premio2, G(p).premio3], demo: !!(p.lic && p.lic.demo) };
}
function estadoAnfitrion(p) {
  const r = ranking(p);
  return Object.assign(base(p), {
    rol: "anfitrion", ronda: rondaPublica(p, true), res: resumenAnfitrion(p), demo: !!(p.lic && p.lic.demo),
    respondieron: p.rs ? [...p.rs.resp.values()].filter(d => d.listo).length : 0, conectados: conectados(p).length,
    resumenConfig: { rondas: p.cfg.rondas.length, tiempo: G(p).tiempo, movimiento: G(p).movimiento, tipos: p.cfg.rondas.map(x => x.tipo) },
    avisoConfig: p.avisoConfig,
    jugadores: r.map(({ j, v }, k) => { const d = datos(p, j), antes = p.posPrev.get(j.id);
      return { id: j.id, n: j.nick, av: j.av, foto: fotoDe(p, j), fotoHost: fotoDe(p, j, true), p: v, a: j.aciertos, racha: j.racha || 0, on: !!(j.ws && j.ws.readyState === 1), pos: k + 1,
        ult: d && p.fase === "revelada" ? d.pts : 0, sube: p.fase === "revelada" && antes ? antes - (k + 1) : 0 }; }),
    replay: p.fase === "final" && !(p.lic && p.lic.demo) ? datosRepeticion(p) : undefined,
    premios: p.fase === "final" && !(p.lic && p.lic.demo) ? premiosDe(p) : undefined
  });
}
function estadoJugador(p, j, r, ronda) {
  const d = datos(p, j), pos = r.findIndex(x => x.j === j) + 1;
  const mio = visibles(p, j);
  const yo = { n: j.nick, av: j.av, foto: fotoDe(p, j), p: mio, a: j.aciertos, racha: j.racha || 0, pos, de: r.length, listo: !!(d && d.listo), d: null };
  // Rival: a quién tienes justo arriba (o a quién le llevas ventaja si vas primero)
  if (p.lic && p.lic.demo) { /* la demo no muestra posiciones de la carrera */ }
  else if (pos > 1) yo.rival = { n: r[pos - 2].j.nick, dif: r[pos - 2].v - mio };
  else if (r.length > 1) yo.rival = { n: r[1].j.nick, dif: mio - r[1].v, lider: true };
  if (d) yo.d = { o: d.o, taps: d.taps, early: d.early, ms: d.ms, orden: d.orden, valor: d.valor, k: d.k, apuesta: d.apuesta, voto: d.voto, votos: p.fase === "revelada" ? d.votos || 0 : undefined, seg: d.seg, swaps: d.swaps, nivel: d.nivel,
    pts: (p.fase === "revelada" || (G(p).movimiento === "vivo" && !["grupo", "mayoria", "votafoto"].includes(R(p).tipo))) ? d.pts : null, acierto: p.fase === "revelada" ? !!d.acierto : null, bonoRacha: p.fase === "revelada" ? d.bonoRacha || 0 : 0 };
  if (R(p) && R(p).tipo === "apuesta" && p.rs) yo.apuesta = p.rs.apuestas.get(j.id) || 0;
  if (ronda && R(p) && R(p).tipo === "votafoto" && p.fase !== "previa") {
    ronda = Object.assign({}, ronda, { fotos: fotosPara(p, j).map(id => { const x = p.jugadores.get(id); return x && fotoDe(p, x) ? { id, f: fotoDe(p, x) } : null; }).filter(Boolean) });
  }
  if (p.fase === "final") {
    yo.mejor = mejorMomento(p, j);
    yo.premios = premiosDe(p).filter(x => x.id === j.id).map(x => x.titulo);
    if (p.collagePos[j.id]) yo.enCollage = p.collagePos[j.id];
  }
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
  // Posiciones antes de la ronda, para las flechas de subida y bajada al revelar
  p.posPrev = new Map(ranking(p).map((x, k) => [x.j.id, k + 1]));
  p.rs = { inicio: Date.now(), resp: new Map(), total: 0, meta: 0, mezcla: null, goAt: 0, apuestas: new Map(), fotosDe: new Map() };
  if (r.tipo === "ordena") { do { p.rs.mezcla = revolver([0, 1, 2, 3]); } while (p.rs.mezcla.every((v, k) => v === k)); }
  if (r.tipo === "puzzle") { const n = r.tam * r.tam; do { p.rs.mezcla = revolver([...Array(n).keys()]); } while (p.rs.mezcla.some((v, k) => v === k)); }
  if (r.tipo === "grupo") p.rs.meta = Math.max(30, r.meta * Math.max(1, conectados(p).length));
  const lectura = r.tipo === "apuesta" ? r.apostar : (G(p).lectura || 0);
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
function nivelArbol(p) { const f = p.rs.total / (p.rs.meta || 1); return f >= 0.999 ? 3 : f >= 2 / 3 ? 2 : f >= 1 / 3 ? 1 : 0; }
// Puntos que se calculan cuando se cierra la ronda (dependen de lo que hicieron todos)
function calcularGrupo(p) {
  const r = R(p); if (!r) return;
  if (r.tipo === "grupo") {
    const nivel = nivelArbol(p), frac = [0, 0.3, 0.6, 1][nivel];
    for (const d of p.rs.resp.values()) { d.pts = d.taps > 0 ? Math.round(r.pts * frac) : 0; d.acierto = nivel === 3 && d.taps > 0; d.nivel = nivel; }
  }
  if (r.tipo === "mayoria") {
    const conteo = r.o.map(() => 0); for (const d of p.rs.resp.values()) if (d.o != null) conteo[d.o]++;
    const max = Math.max(...conteo); p.rs.ganadoras = max > 0 ? conteo.map((c, k) => c === max ? k : -1).filter(k => k >= 0) : [];
    for (const d of p.rs.resp.values()) { d.acierto = p.rs.ganadoras.includes(d.o); d.pts = d.acierto ? G(p).base * mult(r) : 0; }
  }
  if (r.tipo === "votafoto") {
    const votos = new Map(); for (const d of p.rs.resp.values()) if (d.voto) votos.set(d.voto, (votos.get(d.voto) || 0) + 1);
    for (const [id, v] of votos) { const j = p.jugadores.get(id); if (!j) continue; const d = nuevoDato(p, j); d.votos = v; }
    for (const d of p.rs.resp.values()) { d.pts = (d.voto ? r.pts : 0) + (d.votos || 0) * r.porVoto; d.acierto = (d.votos || 0) > 0; }
  }
  if (r.tipo === "apuesta") {
    // Quien apostó y no contestó, pierde lo apostado
    for (const [id, v] of p.rs.apuestas) { if (!v) continue; const j = p.jugadores.get(id); if (!j) continue; const d = nuevoDato(p, j); d.apuesta = v; if (d.o == null) { d.pts = -v; d.t = d.t || Date.now(); } }
  }
}
function revelar(p) {
  if (!enRonda(p)) return;
  if (p.fase === "pregunta") cerrar(p);
  // Rachas: en preguntas con respuesta correcta, desde la tercera seguida se gana un bono
  const r = R(p);
  if (["q", "musica", "img", "zoom", "apuesta"].includes(r.tipo)) {
    for (const j of p.jugadores.values()) {
      const d = p.rs.resp.get(j.id);
      if (d && d.acierto) { j.racha = (j.racha || 0) + 1; st(j).racha = Math.max(st(j).racha || 0, j.racha); if (G(p).racha && j.racha >= 3) { d.pts += Rondas.BONO_RACHA; d.bonoRacha = Rondas.BONO_RACHA; } }
      else j.racha = 0;
    }
  }
  // Confirmar puntos de la ronda, en el orden en que contestaron (así queda el historial para la repetición)
  const orden = [...p.rs.resp.entries()].sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
  for (const [id, d] of orden) {
    const j = p.jugadores.get(id); if (!j) continue;
    const antes = j.puntos, e = st(j);
    // Estadísticas para los premios especiales
    if (r.tipo === "reflejos" && d.ms != null && !d.early) e.ms = Math.min(e.ms || 1e9, d.ms);
    if (r.tipo === "tap") e.taps = Math.max(e.taps || 0, d.taps || 0);
    if (r.tipo === "puzzle" && d.seg) e.puzzle = Math.min(e.puzzle || 1e9, d.seg);
    if (r.tipo === "votafoto" && d.votos) e.votos = (e.votos || 0) + d.votos;
    if (r.tipo === "apuesta" && d.apuesta) { e.apuesta = Math.max(e.apuesta || 0, d.apuesta); if (d.acierto) e.apuestaGano = true; }
    j.puntos = Math.max(0, j.puntos + d.pts);
    if (d.acierto) j.aciertos++;
    if (j.puntos !== antes) p.hist.push([p.i, id, j.puntos]);
  }
  p.mejores = null; p.premios = null;
  p.fase = "revelada";
}
const ACCIONES = {
  iniciar(p) { if (p.fase !== "sala") return; for (const j of p.jugadores.values()) { j.puntos = 0; j.aciertos = 0; j.racha = 0; j.st = {}; } p.hist = []; p.etapa = 0; p.premios = null; p.mejores = null; p.collage = null; p.collagePos = {}; abrirRonda(p, 0); },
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
    if (p.i + 1 >= p.cfg.rondas.length) { p.fase = "final"; p.etapa = 0; return; }
    abrirRonda(p, p.i + 1);
  },
  terminar(p) { if (p.fase === "previa") p.fase = "cerrada"; if (enRonda(p)) revelar(p); clearTimeout(p.timer); clearTimeout(p.timerYa); p.pausada = false; p.fase = "final"; p.etapa = 0; },
  etapa(p, m) { if (p.fase === "final" && !(p.lic && p.lic.demo)) p.etapa = Math.max(0, Math.min(4, Math.round(Number(m && m.v) || 0))); },
  reiniciar(p) { clearTimeout(p.timer); clearTimeout(p.timerYa); p.fase = "sala"; p.i = -1; p.pausada = false; p.rs = null; p.hist = []; p.etapa = 0; p.posPrev = new Map(); p.premios = null; p.mejores = null; p.collage = null; p.collagePos = {}; for (const j of p.jugadores.values()) { j.puntos = 0; j.aciertos = 0; j.racha = 0; j.st = {}; } }
};

/* ---------- repetición de la carrera ---------- */
function datosRepeticion(p) {
  return { jug: [...p.jugadores.values()].map(j => ({ id: j.id, n: j.nick, av: j.av, foto: fotoDe(p, j) })),
    ev: p.hist, rondas: p.cfg.rondas.map(r => Rondas.TIPOS[r.tipo].nombre) };
}
// Mejor lugar que llegó a tener cada jugador al cierre de alguna ronda
function mejorMomento(p, j) {
  if (!p.mejores) {
    const tot = new Map([...p.jugadores.keys()].map(id => [id, 0])), mej = new Map(), ids = [...p.jugadores.values()];
    const cerrarRonda = k => {
      const orden = ids.slice().sort((a, b) => tot.get(b.id) - tot.get(a.id) || a.alta - b.alta);
      orden.forEach((x, n) => { const m = mej.get(x.id); if (tot.get(x.id) > 0 && (!m || n + 1 < m.pos)) mej.set(x.id, { pos: n + 1, ronda: k + 1 }); });
    };
    let k = -1;
    for (const [ronda, id, total] of p.hist) { if (ronda !== k) { if (k >= 0) cerrarRonda(k); k = ronda; } tot.set(id, total); }
    if (k >= 0) cerrarRonda(k);
    p.mejores = mej;
  }
  return p.mejores.get(j.id) || null;
}

const st = j => j.st || (j.st = {});
// Lugar de cada jugador al cierre de cada ronda (para la remontada)
function lugaresPorRonda(p) {
  const tot = new Map([...p.jugadores.keys()].map(id => [id, 0])), ids = [...p.jugadores.values()], salida = [];
  const foto = () => { const orden = ids.slice().sort((a, b) => tot.get(b.id) - tot.get(a.id) || a.alta - b.alta); salida.push(new Map(orden.map((x, n) => [x.id, n + 1]))); };
  let k = -1;
  for (const [ronda, id, total] of p.hist) { if (ronda !== k) { if (k >= 0) foto(); k = ronda; } tot.set(id, total); }
  if (k >= 0) foto();
  return salida;
}
// Premios especiales: para que más gente reciba su aplauso, no solo el podio
function premiosDe(p) {
  if (p.premios) return p.premios;
  const js = [...p.jugadores.values()], lista = [];
  const mejor = (f, gana) => { let b = null; for (const j of js) { const v = f(j); if (v == null || v === 0 || v >= 1e9) continue; if (!b || gana(v, b.v)) b = { j, v }; } return b; };
  const add = (titulo, desc, b, dato) => { if (b) lista.push({ titulo, desc, id: b.j.id, n: b.j.nick, av: b.j.av, foto: fotoDe(p, b.j), dato: dato(b.v) }); };
  add("Dedo más rápido", "El mejor tiempo en Reflejos", mejor(j => st(j).ms, (a, b) => a < b), v => `${v} ms`);
  add("Racha imparable", "Más respuestas correctas seguidas", mejor(j => (st(j).racha || 0) >= 3 ? st(j).racha : null, (a, b) => a > b), v => `${v} seguidas`);
  add("Mejor selfie", "La más votada por todos", mejor(j => st(j).votos, (a, b) => a > b), v => `${v} ${v === 1 ? "voto" : "votos"}`);
  const lugares = lugaresPorRonda(p);
  if (lugares.length > 3) {
    const fin = lugares[lugares.length - 1];
    add("Mayor remontada", "Subió más lugares desde su peor momento", mejor(j => { let peor = 0; lugares.slice(2).forEach(l => { peor = Math.max(peor, l.get(j.id) || 0); }); const s = peor - (fin.get(j.id) || peor); return s >= 2 ? s : null; }, (a, b) => a > b), v => `subió ${v} lugares`);
  }
  add("Sin miedo", "La apuesta más grande", mejor(j => st(j).apuesta ? st(j).apuesta + (st(j).apuestaGano ? 0.5 : 0) : null, (a, b) => a > b), v => `apostó ${Math.floor(v)} pts${v % 1 ? " y ganó" : ""}`);
  add("Manos de piñata", "Más toques rompiendo la piñata", mejor(j => st(j).taps, (a, b) => a > b), v => `${v} toques`);
  add("Maestro del rompecabezas", "Lo armó más rápido", mejor(j => st(j).puzzle, (a, b) => a < b), v => `${v} s`);
  p.premios = lista; return lista;
}

/* ---------- respuestas de los jugadores ---------- */
function nuevoDato(p, j) { let d = p.rs.resp.get(j.id); if (!d) { d = { pts: 0, taps: 0, listo: false, acierto: false, ult: 0, t: 0 }; p.rs.resp.set(j.id, d); } return d; }
function rapidez(p) { const dur = Rondas.tiempoDe(R(p), G(p)) * 1000; return Math.max(0, 1 - (Date.now() - p.rs.inicio) / dur); }
function responder(p, j, m) {
  const r = R(p);
  if (!r || p.fase !== "pregunta" || p.pausada) return "La ronda no está abierta.";
  if (Date.now() > p.fin + 300) return "Se acabó el tiempo.";
  const g = G(p), x = mult(r);
  // Rompecabezas: el celular manda la lista de cambios; el servidor la repite sobre el revuelto original
  if (r.tipo === "puzzle") {
    if (m.t !== "puzzle") return null;
    const d = nuevoDato(p, j); if (d.listo) return null;
    const n = r.tam * r.tam, sw = Array.isArray(m.swaps) ? m.swaps.slice(0, 300) : [];
    const pos = p.rs.mezcla.slice();
    for (const s of sw) { const a = Number(s && s[0]), b = Number(s && s[1]); if (!(a >= 0 && a < n && b >= 0 && b < n) || a === b) return "Movimiento no válido."; [pos[a], pos[b]] = [pos[b], pos[a]]; }
    const ahora = Date.now();
    if (ahora - p.rs.inicio < 1200 + sw.length * 120) return "Muy rápido.";  // nadie arma tantas piezas tan rápido
    d.swaps = sw.length; d.k = pos.filter((v, k) => v === k).length; d.t = ahora;
    if (d.k === n) { d.listo = true; d.acierto = true; d.seg = Math.round((ahora - p.rs.inicio) / 100) / 10; d.pts = (g.base + Math.round(g.bono * rapidez(p))) * x; }
    else d.pts = Math.round(g.base * 0.5 * d.k / n);
    return null;
  }
  if (r.tipo === "selfie") {
    if (m.t !== "selfie") return null;
    const mm = /^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(m.data || ""));
    if (!mm || mm[2].length > MAX_SELFIE) return "La foto no se pudo usar. Intenta otra vez.";
    const buf = Buffer.from(mm[2], "base64");
    p.selfies.set(j.id, { buf, tipo: mm[1], h: crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12), oculta: false });
    guardarSelfie(p, j.id);
    const d = nuevoDato(p, j); if (!d.listo) { d.pts = r.pts; d.acierto = true; } d.listo = true; d.t = Date.now();
    return null;
  }
  // Rondas de toques: se acumulan (con límite de velocidad)
  if (r.tipo === "tap" || r.tipo === "grupo") {
    if (m.t !== "taps") return null;
    const d = nuevoDato(p, j), ahora = Date.now();
    const desde = d.ult ? ahora - d.ult : ahora - p.rs.inicio;
    const permitido = Math.ceil(desde / 1000 * TAPS_POR_SEG) + 2;
    const n = Math.max(0, Math.min(Math.floor(Number(m.n) || 0), permitido, 60));
    d.ult = ahora; d.t = ahora; d.taps += n; d.listo = d.taps > 0;
    if (r.tipo === "tap") { d.pts = Math.round(r.tope * Math.min(1, d.taps / r.meta)); d.acierto = d.taps >= r.meta; }
    else p.rs.total = Math.min(p.rs.meta, p.rs.total + n);
    return null;
  }
  const ya = p.rs.resp.get(j.id);
  if (ya && ya.listo) return "Ya respondiste esta ronda.";
  const d = nuevoDato(p, j);
  if (r.tipo === "votafoto") {
    const id = String(m.voto || ""); if (!fotosPara(p, j).includes(id)) return "Esa foto no está en tus opciones.";
    d.voto = id; d.pts = r.pts;
  } else if (Rondas.CON_OPCIONES.includes(r.tipo)) {
    const o = Number(m.o); if (!Number.isInteger(o) || o < 0 || o >= r.o.length) return "Opción no válida.";
    d.o = o;
    if (r.tipo === "apuesta") {
      const v = p.rs.apuestas.get(j.id) || 0; d.apuesta = v;
      if (o === r.c) { d.pts = g.base + Math.round(g.bono * rapidez(p)) + v; d.acierto = true; } else d.pts = -v;
    } else if (!["poll", "mayoria"].includes(r.tipo) && o === r.c) { d.pts = (g.base + Math.round(g.bono * rapidez(p))) * x; d.acierto = true; }
  } else if (r.tipo === "reflejos") {
    if (m.early || Date.now() < p.rs.goAt) { d.early = true; d.pts = -r.castigo; }
    else {
      const ms = Math.min(5000, Math.max(100, Math.round(Number(m.ms) || 5000)));
      d.ms = ms; d.pts = Math.round(g.base * Math.min(1, Math.max(0.15, (1500 - ms) / 1200))) * x; d.acierto = ms < 700;
    }
  } else if (r.tipo === "ordena") {
    const ord = Array.isArray(m.orden) ? m.orden.map(Number) : [];
    if (ord.length !== 4 || new Set(ord).size !== 4 || ord.some(x => !(x >= 0 && x < 4))) return "Orden no válido.";
    const real = ord.map(x => p.rs.mezcla[x]);
    d.orden = ord; d.k = real.filter((v, k) => v === k).length;
    d.pts = (Math.round(g.base * d.k / 4) + (d.k === 4 ? Math.round(g.bono * rapidez(p)) : 0)) * x; d.acierto = d.k === 4;
  } else if (r.tipo === "cerca") {
    const v = Number(m.valor); if (!Number.isFinite(v)) return "Escribe un número.";
    d.valor = v; const dist = Math.abs(v - r.valor);
    d.pts = Math.round(g.base * Math.max(0, 1 - dist / r.rango)) * x; d.acierto = dist <= r.rango * 0.1;
  }
  d.listo = true; d.t = Date.now();
  return null;
}

function apostar(p, j, m) {
  const r = R(p);
  if (!r || r.tipo !== "apuesta" || p.fase !== "previa") return "Ya no se puede apostar.";
  const v = Number(m.v);
  if (!Rondas.APUESTAS.includes(v)) return "Apuesta no válida.";
  if (v > Math.max(0, j.puntos)) return "No puedes apostar más puntos de los que tienes.";
  p.rs.apuestas.set(j.id, v);
  return null;
}

/* ---------- WebSocket ---------- */
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 12 * 1024 * 1024 });
let conexiones = 0;
function manejar(ws, raw) {
    // Los mensajes grandes solo se aceptan del anfitrión (configuración con imágenes)
    const cab = raw.subarray(0, 40).toString();
    if (raw.length > 4096 && ws.rol !== "anfitrion" && !/"t":"crear"/.test(cab) && !(/"t":"selfie"/.test(cab) && raw.length < MAX_SELFIE + 2048)) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== "object") return;
    if (m.t === "latido") return;

    if (m.t === "crear") {
      const acc = revisarAcceso(String(m.licencia || ""));
      if (!acc.ok) return enviar(ws, { t: "error", motivo: "licencia", msg: m.licencia ? acc.motivo : "Necesitas un código de acceso para crear la partida." });
      const p = crearPartida(m.cfg, { vence: acc.vence || null, dueno: !!acc.dueno, id: acc.id || null, demo: !!acc.demo, max: acc.max || MAX_JUGADORES });
      ws.rol = "anfitrion"; ws.partida = p; p.anfitriones.add(ws);
      if (acc.id) console.log(`Partida ${p.codigo} creada con el código ${acc.id}…`);
      enviar(ws, { t: "creada", codigo: p.codigo, token: p.token, errores: p.avisoConfig || null, lic: { vence: p.lic.vence, dueno: p.lic.dueno, demo: p.lic.demo, max: p.lic.max } });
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
    if (m.t === "accion" && ws.rol === "anfitrion" && Object.prototype.hasOwnProperty.call(ACCIONES, m.a)) { const p = ws.partida; ACCIONES[m.a](p, m); return difundir(p, true); }
    if (m.t === "collage" && ws.rol === "anfitrion") {
      const p = ws.partida, mm = /^data:(image\/jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(m.data || ""));
      if (p.fase !== "final" || !mm || mm[2].length > 8 * 1024 * 1024) return;
      const buf = Buffer.from(mm[2], "base64");
      p.collage = { buf, tipo: mm[1], h: crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12) };
      // Lugar de cada quien en el collage (porcentajes), para marcarlo en su celular
      p.collagePos = {};
      if (m.pos && typeof m.pos === "object") for (const [id, v] of Object.entries(m.pos)) {
        if (p.jugadores.has(id) && Array.isArray(v) && v.length === 3 && v.every(x => Number.isFinite(x) && x >= 0 && x <= 100)) p.collagePos[id] = v.map(x => Math.round(x * 100) / 100);
      }
      guardarCollage(p);
      return difundir(p, true);
    }
    if (m.t === "ocultarFoto" && ws.rol === "anfitrion") {
      const p = ws.partida, f = p.selfies.get(String(m.id || ""));
      if (f) { f.oculta = !f.oculta; guardarSelfie(p, String(m.id)); }
      return difundir(p, true);
    }

    if (m.t === "unirse") {
      const p = partidas.get(String(m.codigo || "").trim().toUpperCase());
      if (!p) return enviar(ws, { t: "error", motivo: "codigo", msg: "No encontramos una partida con ese código." });
      let j = m.id && m.clave ? p.jugadores.get(String(m.id)) : null;
      if (j && j.clave !== m.clave) j = null;
      if (!j) {
        let nick = String(m.nick || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 18);
        if (!nick) return enviar(ws, { t: "error", motivo: "nick", msg: "Escribe un apodo." });
        const tope = (p.lic && p.lic.max) || MAX_JUGADORES;
        if (p.jugadores.size >= tope) {
          if (p.lic && p.lic.demo) for (const a of p.anfitriones) enviar(a, { t: "demo_llena" });
          return enviar(ws, { t: "error", motivo: "lleno", msg: p.lic && p.lic.demo ? "Esta es una demo para 5 personas y ya está llena." : "La partida está llena." });
        }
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
    if (m.t === "apostar" && ws.rol === "jugador") {
      const p = ws.partida, j = ws.jugador;
      if (Number(m.i) !== p.i) return enviar(ws, { t: "aviso", msg: "Esa ronda ya cambió." });
      const err = apostar(p, j, m);
      if (err) return enviar(ws, { t: "aviso", msg: err });
      return enviar(ws, estadoJugador(p, j, ranking(p), rondaPublica(p, false)));
    }
    if (["responder", "taps", "puzzle", "selfie"].includes(m.t) && ws.rol === "jugador") {
      const p = ws.partida, j = ws.jugador;
      if (Number(m.i) !== p.i) return enviar(ws, { t: "aviso", msg: "Esa ronda ya cambió." });
      const err = responder(p, j, m);
      if (err) return enviar(ws, { t: "aviso", msg: err });
      if (m.t !== "taps") enviar(ws, estadoJugador(p, j, ranking(p), rondaPublica(p, false)));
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
function json(res, cod, obj) { res.writeHead(cod, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); }
function leerJson(req, fn) {
  const partes = []; let n = 0;
  req.on("data", d => { n += d.length; if (n > 8192) { req.destroy(); return; } partes.push(d); });
  req.on("end", () => { let o = null; try { o = JSON.parse(Buffer.concat(partes).toString()); } catch (e) {} fn(o && typeof o === "object" ? o : {}); });
}
function api(req, res, u) {
  const ruta = u.pathname.slice(5), sid = u.searchParams.get("sid") || "";
  if (ruta === "venta" && req.method === "GET") return json(res, 200, VENTA);
  if (ruta === "licencia" && req.method === "POST") return leerJson(req, o => {
    if (frenado("l" + ipDe(req), 40)) return json(res, 429, { ok: false, motivo: "Demasiados intentos. Espera unos minutos." });
    const r = revisarAcceso(String(o.codigo || ""));
    json(res, 200, { ok: !!r.ok, vence: r.vence || null, dueno: !!r.dueno, libre: !!r.libre, demo: !!r.demo, motivo: r.ok ? null : r.motivo });
  });
  if (ruta.startsWith("admin/") && req.method === "POST") return leerJson(req, o => {
    const ip = ipDe(req);
    if (!ADMIN || !SECRETO) return json(res, 503, { ok: false, motivo: "Falta configurar ADMIN_CLAVE y LICENCIA_SECRETO en el servidor." });
    if (frenado("a" + ip, 8)) return json(res, 429, { ok: false, motivo: "Demasiados intentos. Espera 15 minutos." });
    if (!esAdmin(o.clave)) return json(res, 401, { ok: false, motivo: "Clave incorrecta." });
    intentos.delete("a" + ip);
    if (ruta === "admin/entrar") return json(res, 200, { ok: true, venta: VENTA });
    if (ruta === "admin/licencia") {
      const cliente = String(o.cliente || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60);
      const codigo = Licencias.crear(SECRETO), r = Licencias.revisar(SECRETO, codigo);
      console.log(`Código de acceso creado: ${r.id}… para "${cliente || "sin nombre"}", vence ${new Date(r.vence).toISOString().slice(0, 10)}`);
      return json(res, 200, { ok: true, codigo, vence: r.vence, cliente });
    }
    if (ruta === "admin/revisar") { const r = Licencias.revisar(SECRETO, String(o.codigo || "")); return json(res, 200, { ok: r.ok, vence: r.vence || null, motivo: r.motivo || null }); }
    json(res, 404, { ok: false });
  });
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
setInterval(() => {
  for (const p of partidas.values()) {
    if (p.fase === "pregunta" && !p.pausada && R(p).tipo === "grupo") p.rs.total = Math.max(0, p.rs.total - p.rs.meta * FUGA_ARBOL);
    if ((p.fase === "pregunta" && !p.pausada) || p.fase === "previa") difundir(p, true);
  }
}, 1000);

/* ---------- Guardado de partidas (sobreviven a un reinicio del servidor) ---------- */
// Si existe REDIS_URL (Render Key Value), el estado se guarda cada 3 segundos y se recupera al arrancar.
let sucio = false, redis = null;
const CLAVE = "carrera-posada:partidas";
function volcar() {
  return [...partidas.values()].filter(p => p.fase !== "final" || Date.now() - p.tocado < 3600e3).map(p => ({
    codigo: p.codigo, token: p.token, fase: p.fase, i: p.i, cfg: p.cfg, maxPuntos: p.maxPuntos, avisoConfig: p.avisoConfig || null,
    restante: p.fase === "previa" ? Rondas.tiempoDe(R(p), G(p)) : segundosRestantes(p), tocado: p.tocado,
    rs: p.rs ? { total: p.rs.total, meta: p.rs.meta, mezcla: p.rs.mezcla, goPasado: p.rs.goAt && Date.now() >= p.rs.goAt, resp: [...p.rs.resp.entries()],
      apuestas: [...p.rs.apuestas.entries()], fotosDe: [...p.rs.fotosDe.entries()], ganadoras: p.rs.ganadoras } : null,
    hist: p.hist, etapa: p.etapa, posPrev: [...p.posPrev.entries()], collagePos: p.collagePos, lic: p.lic || null,
    jugadores: [...p.jugadores.values()].map(j => ({ id: j.id, clave: j.clave, nick: j.nick, puntos: j.puntos, aciertos: j.aciertos, racha: j.racha || 0, alta: j.alta, av: j.av, st: j.st || {} })),
    imgs: [...p.imgs.entries()].map(([h, v]) => [h, v.tipo, v.buf.toString("base64")])
  }));
}
function restaurar(lista) {
  for (const x of lista || []) {
    const p = { codigo: x.codigo, token: x.token, fase: x.fase, i: x.i, cfg: x.cfg, maxPuntos: x.maxPuntos, avisoConfig: x.avisoConfig,
      pausada: false, restante: x.restante, fin: 0, anfitriones: new Set(), tocado: x.tocado || Date.now(), timer: null, timerYa: null, envio: null,
      jugadores: new Map(x.jugadores.map(j => [j.id, Object.assign(j, { ws: null })])),
      imgs: new Map((x.imgs || []).map(([h, tipo, b]) => [h, { tipo, buf: Buffer.from(b, "base64") }])), rs: null,
      selfies: new Map(), hist: x.hist || [], etapa: x.etapa || 0, posPrev: new Map(x.posPrev || []), collage: null, collagePos: x.collagePos || {}, lic: x.lic || null };
    if (x.rs) p.rs = { inicio: Date.now(), total: x.rs.total, meta: x.rs.meta, mezcla: x.rs.mezcla, goAt: 0, faltaYa: x.rs.goPasado ? 0 : 2000, resp: new Map(x.rs.resp),
      apuestas: new Map(x.rs.apuestas || []), fotosDe: new Map(x.rs.fotosDe || []), ganadoras: x.rs.ganadoras };
    // Una ronda que estaba abierta queda en pausa: el anfitrión decide cuándo continuar
    if (p.fase === "previa" || p.fase === "pregunta") { p.fase = "pregunta"; p.pausada = true; p.restante = Math.max(3, x.restante || 10); }
    partidas.set(p.codigo, p);
  }
}
// Las selfies se guardan aparte (solo cuando cambian), para no reenviarlas cada 3 segundos
const CLAVE_SELFIE = "carrera-posada:selfie:";
function guardarSelfie(p, id) {
  if (!redis) return;
  const f = p.selfies.get(id); if (!f) return;
  redis.set(CLAVE_SELFIE + p.codigo + ":" + id, JSON.stringify({ tipo: f.tipo, h: f.h, oculta: f.oculta, b: f.buf.toString("base64") }), { EX: 12 * 3600 }).catch(e => console.error("No se pudo guardar la selfie:", e.message));
}
const CLAVE_COLLAGE = "carrera-posada:collage:";
function guardarCollage(p) {
  if (!redis || !p.collage) return;
  redis.set(CLAVE_COLLAGE + p.codigo, JSON.stringify({ tipo: p.collage.tipo, h: p.collage.h, b: p.collage.buf.toString("base64") }), { EX: 12 * 3600 }).catch(e => console.error("No se pudo guardar el collage:", e.message));
}
async function restaurarCollages() {
  for (const p of partidas.values()) {
    const v = JSON.parse(await redis.get(CLAVE_COLLAGE + p.codigo) || "null");
    if (v) p.collage = { tipo: v.tipo, h: v.h, buf: Buffer.from(v.b, "base64") };
  }
}
async function restaurarSelfies() {
  let n = 0;
  for await (const lote of redis.scanIterator({ MATCH: CLAVE_SELFIE + "*", COUNT: 100 })) {
    for (const k of [].concat(lote)) {
      const [codigo, id] = k.slice(CLAVE_SELFIE.length).split(":"), p = partidas.get(codigo);
      if (!p) continue;
      const v = JSON.parse(await redis.get(k) || "null"); if (!v) continue;
      p.selfies.set(id, { tipo: v.tipo, h: v.h, oculta: !!v.oculta, buf: Buffer.from(v.b, "base64") }); n++;
    }
  }
  return n;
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
      if (txt) { restaurar(JSON.parse(txt)); console.log(`Partidas recuperadas: ${partidas.size}, selfies: ${await restaurarSelfies()}`); await restaurarCollages(); }
      setInterval(guardarAhora, 3000);
    } catch (e) { console.error("Sin guardado de partidas:", e.message); redis = null; }
  }
  server.listen(PORT, () => console.log(`La Carrera de la Posada lista en http://localhost:${PORT}${redis ? " (con guardado)" : ""}`));
}
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, async () => { sucio = true; await guardarAhora(); process.exit(0); });
arrancar();
module.exports = { server };

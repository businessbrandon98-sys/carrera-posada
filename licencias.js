// Códigos de acceso firmados: no necesitan base de datos.
// Cada código lleva adentro su fecha de creación y una firma HMAC con LICENCIA_SECRETO.
// Si alguien cambia una letra, la firma deja de coincidir y el código no sirve.
"use strict";
const crypto = require("crypto");

const ALFA = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";   // Crockford: sin I, L, O, U
const EPOCA = Date.UTC(2026, 0, 1);
const DIA = 86400e3;
const DIAS_VIGENCIA = 30;
const MAX_JUGADORES = 25;    // posada familiar: pensado para 10 a 20 personas, con margen

function b32(buf) {
  let bits = 0, val = 0, out = "";
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += ALFA[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits) out += ALFA[(val << (5 - bits)) & 31];
  return out;
}
function deB32(txt) {
  let bits = 0, val = 0; const out = [];
  for (const ch of txt) { const v = ALFA.indexOf(ch); if (v < 0) return null; val = ((val << 5) | v) & 0xffff; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
const limpiar = c => String(c || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/^CP/, "");
const firma = (secreto, datos) => crypto.createHmac("sha256", secreto).update(datos).digest().subarray(0, 6);

function crear(secreto, ahora = Date.now()) {
  const datos = Buffer.alloc(6);
  datos.writeUInt16BE(Math.floor((ahora - EPOCA) / DIA), 0);
  crypto.randomFillSync(datos, 2, 4);
  const c = b32(Buffer.concat([datos, firma(secreto, datos)]));   // 12 bytes → 20 caracteres
  return "CP-" + c.match(/.{5}/g).join("-");
}
// Devuelve { ok, vence, motivo }
function revisar(secreto, codigo, ahora = Date.now()) {
  const c = limpiar(codigo);
  if (c.length !== 20) return { ok: false, motivo: "Ese código no es válido. Revisa que esté completo." };
  const buf = deB32(c);
  if (!buf || buf.length !== 12 || b32(buf) !== c) return { ok: false, motivo: "Ese código no es válido. Revisa que esté bien copiado." };
  const datos = buf.subarray(0, 6), f = buf.subarray(6);
  if (!crypto.timingSafeEqual(f, firma(secreto, datos))) return { ok: false, motivo: "Ese código no es válido. Revisa que esté bien copiado." };
  const vence = EPOCA + (datos.readUInt16BE(0) + DIAS_VIGENCIA + 1) * DIA;
  if (ahora >= vence) return { ok: false, vencido: true, vence, motivo: "Este código ya venció. Escríbenos para renovarlo." };
  return { ok: true, vence, id: c.slice(0, 8), max: MAX_JUGADORES };
}
module.exports = { crear, revisar, limpiar, DIAS_VIGENCIA, MAX_JUGADORES };

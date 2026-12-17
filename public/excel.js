// Lector mínimo de .xlsx en el navegador, sin librerías externas.
// Un .xlsx es un ZIP con XML adentro: se lee el índice del ZIP, se descomprime
// con DecompressionStream y se arma la primera hoja como una tabla de filas.
(function () {
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

  async function inflar(datos) {
    if (typeof DecompressionStream === "undefined") throw new Error("Este navegador no puede leer Excel. Usa Chrome, Edge, Safari o Firefox actualizados.");
    const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  async function abrirZip(buf) {
    const b = new Uint8Array(buf);
    let fin = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { fin = i; break; }
    if (fin < 0) throw new Error("Ese archivo no es un Excel (.xlsx) válido.");
    const n = u16(b, fin + 10); let p = u32(b, fin + 16); const archivos = {};
    for (let k = 0; k < n; k++) {
      if (u32(b, p) !== 0x02014b50) break;
      const metodo = u16(b, p + 10), tam = u32(b, p + 20), ln = u16(b, p + 28), le = u16(b, p + 30), lc = u16(b, p + 32), off = u32(b, p + 42);
      const nombre = new TextDecoder().decode(b.subarray(p + 46, p + 46 + ln));
      archivos[nombre] = { metodo, tam, off };
      p += 46 + ln + le + lc;
    }
    return async nombre => {
      const a = archivos[nombre]; if (!a) return null;
      const ini = a.off + 30 + u16(b, a.off + 26) + u16(b, a.off + 28), datos = b.subarray(ini, ini + a.tam);
      const crudo = a.metodo === 0 ? datos : a.metodo === 8 ? await inflar(datos) : null;
      if (!crudo) throw new Error("Ese Excel usa un formato de compresión que no puedo leer.");
      return new TextDecoder().decode(crudo);
    };
  }
  const xml = t => new DOMParser().parseFromString(t, "application/xml");
  const col = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, "")) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

  // Devuelve las filas de la primera hoja: [[celda, celda…], …]
  async function leerExcel(buf) {
    const leer = await abrirZip(buf);
    let ruta = "xl/worksheets/sheet1.xml";
    try {
      const wb = xml(await leer("xl/workbook.xml")), rels = xml(await leer("xl/_rels/workbook.xml.rels"));
      const id = wb.getElementsByTagName("sheet")[0].getAttribute("r:id");
      const rel = [...rels.getElementsByTagName("Relationship")].find(r => r.getAttribute("Id") === id);
      if (rel) { const t = rel.getAttribute("Target"); ruta = t.startsWith("/") ? t.slice(1) : "xl/" + t; }
    } catch (e) { /* se usa sheet1.xml */ }
    const hojaTxt = await leer(ruta); if (!hojaTxt) throw new Error("No encontré ninguna hoja en ese Excel.");
    const ssTxt = await leer("xl/sharedStrings.xml");
    const comp = ssTxt ? [...xml(ssTxt).getElementsByTagName("si")].map(si => [...si.getElementsByTagName("t")].map(t => t.textContent).join("")) : [];
    const filas = [];
    for (const r of xml(hojaTxt).getElementsByTagName("row")) {
      const fila = [];
      for (const c of r.getElementsByTagName("c")) {
        const t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0];
        let val = "";
        if (t === "s" && v) val = comp[+v.textContent] ?? "";
        else if (t === "inlineStr") val = [...c.getElementsByTagName("t")].map(x => x.textContent).join("");
        else if (v) val = v.textContent;
        fila[col(c.getAttribute("r") || "A")] = val;
      }
      filas[(+r.getAttribute("r") || filas.length + 1) - 1] = Array.from(fila, x => x ?? "");
    }
    return Array.from(filas, f => f || []);
  }
  window.leerExcel = leerExcel;
})();

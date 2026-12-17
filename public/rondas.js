// Tipos de ronda, partida por defecto y validación de la configuración.
// Lo usan el servidor (require) y el navegador (window.Rondas).
(function (raiz) {
  "use strict";

  const TIPOS = {
    q:      { nombre: "Pregunta",          desc: "Opción múltiple con una respuesta correcta." },
    poll:   { nombre: "Votación",          desc: "Sin respuesta correcta ni puntos. Muestra cómo votó el grupo." },
    img:    { nombre: "Elige la imagen",   desc: "Las opciones son imágenes; una es la correcta." },
    zoom:   { nombre: "¿Qué es esto?",     desc: "Imagen muy de cerca en la pantalla grande; eligen la respuesta en el celular." },
    tap:    { nombre: "Tap tap",           desc: "Tocar la pantalla lo más rápido posible." },
    reflejos:{ nombre: "Reflejos",         desc: "Tocar en cuanto aparezca ¡YA!. Tocar antes resta." },
    ordena: { nombre: "Ordena",            desc: "Acomodar 4 elementos en el orden correcto." },
    cerca:  { nombre: "Más cerca gana",    desc: "Escribir un número; gana más quien se acerque." },
    grupo:  { nombre: "Reto grupal",       desc: "Todos tocan para encender el árbol. Si llegan a la meta, todos ganan." }
  };
  const ORDEN_TIPOS = ["q", "img", "zoom", "tap", "reflejos", "ordena", "cerca", "grupo", "poll"];

  const GENERAL = { tiempo: 20, base: 100, bono: 20, movimiento: "vivo", lectura: 3, racha: true };

  const RONDAS = [
    { tipo: "q", t: "¿Cuántos magos visitaron a Jesús según el Evangelio de Mateo?",
      o: ["Tres, como dice el texto", "Doce", "El texto no da un número", "Cuatro, contando a Artabán"], c: 2,
      e: "Mateo nunca dice cuántos eran. Se volvieron tres en la tradición occidental porque el texto menciona tres regalos: oro, incienso y mirra." },
    { tipo: "tap", t: "¡Arranca la carrera! Toca tu pantalla lo más rápido que puedas.", tiempo: 12, tope: 60, meta: 80 },
    { tipo: "q", t: "Las posadas duran nueve noches, del 16 al 24 de diciembre. ¿De dónde viene esa costumbre en México?",
      o: ["De nueve misas de aguinaldo autorizadas en el siglo XVI", "De una ley de Benito Juárez", "De una fiesta inventada en el siglo XX", "De una costumbre traída de Francia"], c: 0,
      e: "En 1587 el papa Sixto V autorizó a fray Diego de Soria, del convento de Acolman, a celebrar nueve misas de aguinaldo antes de Navidad. Que los nueve días representen el peregrinaje o los meses de embarazo es una interpretación popular, y hay varias versiones." },
    { tipo: "poll", t: "¿Qué no puede faltar en una posada?", o: ["Tamales", "Ponche", "Buñuelos", "Pozole"] },
    { tipo: "zoom", t: "¿Qué es esto?", img: "svg:pinata", fx: 50, fy: 11, z: 5.5, r: 140,
      o: ["Una piñata", "Una estrella de Belén", "Una corona de Adviento", "Una esfera"], c: 0,
      e: "Una piñata de siete picos. Según la explicación tradicional, cada pico representa un pecado capital." },
    { tipo: "q", t: "¿Qué significaba originalmente la “X” de “Xmas”?",
      o: ["Una forma de tachar a Cristo", "La letra griega ji, inicial de Cristo en griego", "Un número romano: 10", "La marca de un tesoro en los mapas"], c: 1,
      e: "En griego, Cristo se escribe Χριστός y empieza con la letra ji (X). Por eso la X se usó durante siglos como abreviatura de Cristo, no para quitarlo." },
    { tipo: "reflejos", t: "Cuando tu pantalla diga ¡YA!, tócala. Si tocas antes, pierdes unos puntos.", tiempo: 12, castigo: 20 },
    { tipo: "img", t: "Si te sale el niño en la rosca, ¿qué te toca invitar el Día de la Candelaria?",
      o: ["svg:rosca", "svg:tamal", "svg:ponche", "svg:galleta"], c: 1,
      e: "A quien le sale el niño en la rosca de Reyes le toca invitar los tamales el 2 de febrero, Día de la Candelaria." },
    { tipo: "cerca", t: "¿En qué año se publicó por primera vez la canción que hoy conocemos como “Jingle Bells”?", valor: 1857, rango: 80, unidad: "",
      e: "Se publicó en septiembre de 1857." },
    { tipo: "q", t: "¿Con qué título se publicó “Jingle Bells” por primera vez?",
      o: ["Christmas Bells", "Dashing Through the Snow", "The One Horse Open Sleigh", "Sleigh Ride"], c: 2,
      e: "Se publicó como “The One Horse Open Sleigh”, el trineo abierto de un caballo. Dos años después se volvió a publicar ya con el título “Jingle Bells”." },
    { tipo: "ordena", t: "Ordena de la primera a la última, según el calendario:",
      o: ["Empiezan las posadas", "Nochebuena", "Día de Reyes", "Día de la Candelaria"],
      e: "16 de diciembre, 24 de diciembre, 6 de enero y 2 de febrero." },
    { tipo: "q", t: "¿Cómo le decían los mexicas a la flor de Nochebuena?",
      o: ["Cempasúchil", "Cuetlaxóchitl", "Xochipilli", "Tlapalxóchitl"], c: 1,
      e: "Su nombre en náhuatl es cuetlaxóchitl. Cempasúchil es la flor de Día de Muertos." },
    { tipo: "poll", t: "¿Cuál intercambio prefieres?", o: ["Regalo sorpresa clásico", "Intercambio con tema", "Intercambio de “robo” de regalos", "Sin intercambio, mejor rifa"] },
    { tipo: "grupo", t: "¡Entre todos enciendan el árbol! Toquen sin parar. Si llegan a la meta, todos ganan.", tiempo: 15, meta: 25, pts: 50 },
    { tipo: "q", t: "¿Fue Coca-Cola la que vistió a Santa Claus de rojo?",
      o: ["Sí, en 1931, por los colores de su marca", "No, ya aparecía de rojo antes de sus anuncios", "Sí, pero solo en Estados Unidos", "No, fue una tienda departamental en 1950"], c: 1,
      e: "Santa ya se dibujaba con traje rojo antes. Los anuncios que Haddon Sundblom pintó para Coca-Cola desde 1931 popularizaron esa imagen, pero no la inventaron." }
  ];

  const clone = x => JSON.parse(JSON.stringify(x));
  const porDefecto = () => ({ version: 2, general: clone(GENERAL), rondas: clone(RONDAS) });

  // Puntos máximos que puede dar una ronda (para la meta de la carrera)
  function maxRonda(r, g) {
    switch (r.tipo) {
      case "q": case "img": case "zoom": case "ordena": return g.base + g.bono;
      case "cerca": case "reflejos": return g.base;
      case "tap": return r.tope;
      case "grupo": return r.pts;
      default: return 0;
    }
  }
  const maxPuntos = cfg => cfg.rondas.reduce((a, r) => a + maxRonda(r, cfg.general), 0);
  const BONO_RACHA = 10;   // puntos extra desde la tercera respuesta correcta seguida

  // Validación: devuelve { ok, cfg, errores[] }. Limpia y acota todos los valores.
  const txt = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  const num = (v, a, b, d) => { const x = Number(v); return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };
  const esImg = s => typeof s === "string" && (/^svg:[a-z]+$/.test(s) || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) || /^\/img\/[A-Z0-9]{4}\/[a-f0-9]{16}$/.test(s));
  function validar(entrada) {
    const errores = [], e = entrada && typeof entrada === "object" ? entrada : {};
    const gi = e.general || {};
    const general = {
      tiempo: Math.round(num(gi.tiempo, 5, 120, GENERAL.tiempo)),
      base: Math.round(num(gi.base, 10, 1000, GENERAL.base)),
      bono: Math.round(num(gi.bono, 0, 500, GENERAL.bono)),
      movimiento: gi.movimiento === "revelar" ? "revelar" : "vivo",
      lectura: [0, 3, 5].includes(Number(gi.lectura)) ? Number(gi.lectura) : GENERAL.lectura,
      racha: gi.racha !== false
    };
    const lista = Array.isArray(e.rondas) ? e.rondas.slice(0, 40) : [];
    if (!lista.length) errores.push("Agrega al menos una ronda.");
    const rondas = lista.map((r0, i) => {
      const n = `Ronda ${i + 1}`, r = r0 || {}, tipo = TIPOS[r.tipo] ? r.tipo : null;
      if (!tipo) { errores.push(`${n}: tipo de ronda no válido.`); return null; }
      const out = { tipo, t: txt(r.t, 220) };
      if (r.tiempo != null && r.tiempo !== "") out.tiempo = Math.round(num(r.tiempo, 5, 120, general.tiempo));
      if (!out.t) errores.push(`${n}: falta el texto o la instrucción.`);
      if (["q", "poll", "zoom", "img"].includes(tipo)) {
        const max = tipo === "img" ? 4 : 4, o = (Array.isArray(r.o) ? r.o : []).slice(0, max).map(x => tipo === "img" ? (esImg(x) ? x : "") : txt(x, 90));
        out.o = o;
        if (o.length < 2 || o.some(x => !x)) errores.push(`${n}: ${tipo === "img" ? "cada opción necesita una imagen" : "escribe entre 2 y 4 opciones, sin dejar ninguna vacía"}.`);
        if (tipo !== "poll") {
          out.c = Number.isInteger(r.c) && r.c >= 0 && r.c < o.length ? r.c : -1;
          if (out.c < 0) errores.push(`${n}: marca la respuesta correcta.`);
        }
      }
      if (tipo === "zoom") {
        out.img = esImg(r.img) ? r.img : ""; if (!out.img) errores.push(`${n}: elige la imagen que se va a mostrar.`);
        out.fx = num(r.fx, 0, 100, 50); out.fy = num(r.fy, 0, 100, 50); out.z = num(r.z, 1.5, 12, 5); out.r = num(r.r, -360, 360, 120);
      }
      if (tipo === "ordena") {
        out.o = (Array.isArray(r.o) ? r.o : []).slice(0, 4).map(x => txt(x, 60));
        if (out.o.length !== 4 || out.o.some(x => !x)) errores.push(`${n}: escribe los 4 elementos en el orden correcto.`);
        if (new Set(out.o.map(x => x.toLowerCase())).size !== out.o.length) errores.push(`${n}: los 4 elementos deben ser distintos.`);
      }
      if (tipo === "cerca") {
        out.valor = Number(r.valor); out.rango = num(r.rango, 0.0001, 1e12, 0); out.unidad = txt(r.unidad, 20);
        if (!Number.isFinite(out.valor)) errores.push(`${n}: escribe el valor correcto.`);
        if (!(out.rango > 0)) errores.push(`${n}: escribe a qué distancia ya no se ganan puntos.`);
      }
      if (tipo === "tap") { out.tope = Math.round(num(r.tope, 10, 500, 60)); out.meta = Math.round(num(r.meta, 10, 1000, 80)); }
      if (tipo === "reflejos") out.castigo = Math.round(num(r.castigo, 0, 200, 20));
      if (tipo === "grupo") { out.meta = Math.round(num(r.meta, 5, 500, 25)); out.pts = Math.round(num(r.pts, 0, 500, 50)); }
      if (["q", "img", "zoom", "ordena", "cerca"].includes(tipo)) out.e = txt(r.e, 400);
      return out;
    }).filter(Boolean);
    return { ok: !errores.length, cfg: { version: 2, general, rondas }, errores };
  }
  const tiempoDe = (r, g) => r.tiempo || g.tiempo;

  const api = { BONO_RACHA, TIPOS, ORDEN_TIPOS, porDefecto, validar, maxPuntos, maxRonda, tiempoDe, esImg };
  if (typeof module === "object" && module.exports) module.exports = api; else raiz.Rondas = api;
})(this);

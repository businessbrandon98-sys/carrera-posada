// Tipos de ronda, partida por defecto y validación de la configuración.
// Lo usan el servidor (require) y el navegador (window.Rondas).
(function (raiz) {
  "use strict";

  const TIPOS = {
    q:       { nombre: "Pregunta",            desc: "Opción múltiple con una respuesta correcta." },
    poll:    { nombre: "Votación",            desc: "Sin respuesta correcta ni puntos. Muestra cómo votó el grupo." },
    img:     { nombre: "Elige la imagen",     desc: "Las opciones son imágenes; una es la correcta." },
    zoom:    { nombre: "¿Qué es esto?",       desc: "Imagen muy de cerca en la pantalla grande; eligen la respuesta en el celular." },
    tap:     { nombre: "Rompe la piñata",     desc: "Tocar la pantalla lo más rápido posible. La piñata se agrieta con los toques del grupo." },
    reflejos:{ nombre: "Reflejos",            desc: "Tocar en cuanto aparezca ¡YA!. Tocar antes resta." },
    ordena:  { nombre: "Ordena",              desc: "Acomodar 4 elementos en el orden correcto." },
    cerca:   { nombre: "Más cerca gana",      desc: "Escribir un número; gana más quien se acerque." },
    puzzle:  { nombre: "Rompecabezas",        desc: "Una imagen revuelta en piezas; se tocan dos piezas para cambiarlas de lugar." },
    selfie:  { nombre: "Selfie navideña",     desc: "Cada quien se toma una selfie con el celular. Su foto corre en la carrera y sale en el collage final." },
    votafoto:{ nombre: "Vota la mejor selfie",desc: "Cada celular ve 4 selfies al azar y vota. La persona de la foto gana puntos por cada voto." },
    mayoria: { nombre: "Piensa como la mayoría", desc: "No hay respuesta correcta: ganan quienes elijan lo mismo que la mayoría." },
    musica:  { nombre: "Adivina el villancico", desc: "La pantalla grande toca una melodía (compártela con el sonido de Zoom). Entre antes adivinen, más puntos." },
    apuesta: { nombre: "La apuesta",          desc: "Primero apuestan puntos sin ver la pregunta; si aciertan los ganan y si fallan los pierden." },
    grupo:   { nombre: "Enciende el árbol",   desc: "Todos tocan juntos. El árbol se apaga si dejan de tocar. Tres niveles: luces, esferas y estrella." }
  };
  const ORDEN_TIPOS = ["q", "musica", "img", "zoom", "tap", "reflejos", "ordena", "cerca", "puzzle", "selfie", "votafoto", "mayoria", "apuesta", "grupo", "poll"];
  const CON_OPCIONES = ["q", "poll", "img", "zoom", "mayoria", "apuesta", "musica"];
  // Melodías incluidas: villancicos de dominio público, tocados por el propio juego
  const CANCIONES = { jinglebells: "Jingle Bells (Navidad, Navidad)", nochedepaz: "Noche de paz" };
  const APUESTAS = [0, 50, 100, 200];

  const MENSAJE = "Gracias por estar aquí.\n\nEste año corrimos mucho. Hoy corrimos por gusto, juntos, y eso es lo que más cuenta.\n\nQue en estas fiestas sobren los momentos sencillos: una mesa compartida, una llamada que se alarga, un ponche caliente, una risa sin prisa.\n\nGracias por venir, por jugar y por hacer de esta posada algo para recordar.\n\n¡Felices fiestas y nos vemos en " + (new Date().getFullYear() + 1) + "!";
  const GENERAL = { tiempo: 10, base: 100, bono: 20, movimiento: "vivo", lectura: 5, racha: true, mensaje: MENSAJE, premio1: "", premio2: "", premio3: "" };

  const RONDAS = [
    { tipo: "poll", t: "Para calentar: ¿de qué es tu tamal favorito?", o: ["Verde", "Rojo", "De rajas con queso", "De dulce"] },
    { tipo: "selfie", t: "Tómate una selfie con lo más navideño que tengas a la mano: un gorro, una esfera, tu taza de ponche…", tiempo: 45, pts: 50 },
    { tipo: "q", t: "Según la tradición, ¿qué representan los 7 picos de la piñata?",
      o: ["Los 7 pecados capitales", "Los 7 días de la semana", "Las 7 maravillas del mundo", "Los 7 mares"], c: 0,
      e: "La explicación tradicional dice que cada pico es un pecado capital, que romperla con los ojos vendados es vencer la tentación con fe y que los dulces que caen son la recompensa." },
    { tipo: "tap", t: "¡Rompe la piñata! Toca tu pantalla sin parar.", tiempo: 10, tope: 60, meta: 55 },
    { tipo: "zoom", t: "¿Qué es esto?", img: "svg:baston", fx: 55, fy: 22, z: 5, r: 125,
      o: ["Un bastón de caramelo", "Una vela", "Una bufanda", "Un listón"], c: 0,
      e: "Un bastón de caramelo, visto muy de cerca y de lado." },
    { tipo: "q", t: "¿En qué país se compuso “Noche de paz”, en 1818?", o: ["Alemania", "Austria", "Suiza", "Italia"], c: 1,
      e: "Se cantó por primera vez la Nochebuena de 1818 en Oberndorf, Austria. La letra es de Joseph Mohr y la música de Franz Xaver Gruber." },
    { tipo: "q", t: "Adivina la película: 🏠 👦 ✈️ 👨‍👩‍👧‍👦 🧔 🧔", o: ["Mi pobre angelito", "El Grinch", "Santa Cláusula", "Un duende en Nueva York"], c: 0,
      e: "Kevin se queda solo en casa porque su familia se va de viaje sin él, y tiene que defenderla de dos ladrones." },
    { tipo: "puzzle", t: "¡Arma el rompecabezas! Toca dos piezas para cambiarlas de lugar.", img: "svg:muneco", tiempo: 30, tam: 3 },
    { tipo: "musica", t: "Escucha la melodía: ¿qué villancico es?", cancion: "jinglebells", tiempo: 20,
      o: ["Campana sobre campana", "Los peces en el río", "Navidad, Navidad (Jingle Bells)", "Noche de paz"], c: 2,
      e: "Es “Jingle Bells”, que en México muchos cantamos como “Navidad, Navidad, hoy es Navidad”. Se publicó en 1857 en Estados Unidos." },
    { tipo: "ordena", t: "Ordena de la canción más antigua a la más reciente:",
      o: ["Noche de paz", "Jingle Bells", "Feliz Navidad (José Feliciano)", "All I Want for Christmas Is You"],
      e: "Noche de paz es de 1818, Jingle Bells de 1857, Feliz Navidad de 1970 y All I Want for Christmas Is You de 1994." },
    { tipo: "reflejos", t: "Cuando tu pantalla diga ¡YA!, tócala. Si tocas antes, pierdes unos puntos.", castigo: 20 },
    { tipo: "votafoto", t: "¡Vota por la mejor selfie navideña!", tiempo: 15, pts: 20, porVoto: 10 },
    { tipo: "q", t: "Cada año, una ciudad regala a Londres el gran árbol de Navidad de Trafalgar Square. ¿De qué país es?", o: ["Suecia", "Noruega", "Canadá", "Finlandia"], c: 1,
      e: "Oslo lo regala desde 1947 para agradecer el apoyo británico a Noruega durante la Segunda Guerra Mundial." },
    { tipo: "mayoria", t: "¿Qué es lo mejor de una posada? Gana quien piense como la mayoría.", o: ["La comida", "Romper la piñata", "El intercambio", "Ver a todos"] },
    { tipo: "q", t: "¿Cómo le decían los mexicas a la flor de nochebuena?", o: ["Cempasúchil", "Cuetlaxóchitl", "Xochipilli", "Tlapalxóchitl"], c: 1,
      e: "Su nombre en náhuatl es cuetlaxóchitl. Cempasúchil es la flor de Día de Muertos." },
    { tipo: "q", t: "¿Qué cena navideña es tradición en Japón?", o: ["Sushi de langosta", "Pollo frito de KFC", "Pavo relleno", "Ramen de cerdo"], c: 1,
      e: "Desde una campaña publicitaria de 1974, muchas familias japonesas encargan pollo de KFC para Navidad, a veces con semanas de anticipación." },
    { tipo: "grupo", t: "¡Entre todos enciendan el árbol! Toquen sin parar: si dejan de tocar, se apaga.", tiempo: 20, meta: 60, pts: 60 },
    { tipo: "apuesta", pista: "Tema: Santa Claus", t: "¿Fue Coca-Cola la que vistió a Santa Claus de rojo?", apostar: 12,
      o: ["Sí, en 1931, por los colores de su marca", "No, ya aparecía de rojo antes de sus anuncios", "Sí, pero solo en Estados Unidos", "No, fue una tienda departamental en 1950"], c: 1,
      e: "Santa ya se dibujaba con traje rojo antes. Los anuncios que Haddon Sundblom pintó para Coca-Cola desde 1931 popularizaron esa imagen, pero no la inventaron." },
    { tipo: "q", t: "Al final del cuento de El Grinch, ¿qué le pasa a su corazón?", o: ["Crece tres tallas", "Se vuelve de oro", "Empieza a brillar", "Se parte en dos"], c: 0,
      e: "En el cuento del Dr. Seuss, su corazón, que era dos tallas más chico de lo normal, crece tres tallas ese día." },
    { tipo: "q", doble: true, tiempo: 5, t: "Si un gallo pone un huevo en la punta del árbol de Navidad, ¿de qué lado cae?",
      o: ["Del lado de la estrella", "Del lado de los regalos", "Justo sobre el nacimiento", "Los gallos no ponen huevos"], c: 3,
      e: "¡Los gallos no ponen huevos! Las que ponen son las gallinas." }
  ];

  const clone = x => JSON.parse(JSON.stringify(x));
  const porDefecto = () => ({ version: 3, general: clone(GENERAL), rondas: clone(RONDAS) });

  // Edición Rosca de Reyes: misma dinámica, con preguntas de Reyes y la Candelaria
  const CAMBIOS_REYES = {
    0: { tipo: "poll", t: "Para calentar: ¿qué parte de la rosca es tu favorita?", o: ["La costra de azúcar", "El ate y las frutas", "El pan esponjadito", "¡La que no trae muñeco!"] },
    1: { tipo: "selfie", t: "Tómate una selfie con algo de Reyes: una corona, tu rebanada de rosca, tu taza de chocolate…", tiempo: 45, pts: 50 },
    2: { tipo: "q", t: "¿Qué regalos le llevaron los Reyes Magos al Niño Jesús?", o: ["Oro, incienso y mirra", "Oro, plata y bronce", "Mirra, canela y anís", "Incienso, piñones y dátiles"], c: 0,
         e: "Según el Evangelio de Mateo, le ofrecieron oro, incienso y mirra. La tradición dice que simbolizan la realeza, la divinidad y el sacrificio." },
    4: { tipo: "q", t: "¿Cuál de estos NO es uno de los Reyes Magos?", o: ["Melchor", "Gaspar", "Baltasar", "Fernando"], c: 3,
         e: "Los Reyes Magos son Melchor, Gaspar y Baltasar. Esos nombres se les dieron en la Edad Media." },
    5: { tipo: "q", t: "¿Qué representa el muñeco escondido en la rosca?", o: ["Al Niño Jesús, escondido de Herodes", "A un Rey Mago perdido", "La buena suerte del panadero", "Al primer invitado de la fiesta"], c: 0,
         e: "El muñeco simboliza al Niño Jesús, que José y María escondieron para protegerlo del rey Herodes." },
    6: { tipo: "q", t: "Según la tradición, ¿qué representan las frutas cristalizadas de la rosca?", o: ["Las joyas de las coronas de los Reyes", "Los regalos de los niños", "Las estrellas del camino", "Los dulces de la piñata"], c: 0,
         e: "Las frutas cristalizadas simbolizan las joyas de las coronas de los Reyes Magos, y la forma de la rosca, el amor infinito de Dios." },
    9: { tipo: "ordena", t: "Ordena estas fiestas, de la primera a la última:", o: ["Nochebuena", "Año Nuevo", "Día de Reyes", "Día de la Candelaria"],
         e: "Nochebuena es el 24 de diciembre, Año Nuevo el 1 de enero, Día de Reyes el 6 de enero y la Candelaria el 2 de febrero." },
    12: { tipo: "q", t: "Si te sale el muñeco en la rosca, ¿qué te toca?", o: ["Invitar los tamales el 2 de febrero", "Lavar los trastes de la fiesta", "Comprar la rosca del próximo año", "Cantar un villancico"], c: 0,
         e: "Quien saca el muñeco se vuelve su padrino o madrina y pone los tamales el Día de la Candelaria, el 2 de febrero." },
    13: { tipo: "mayoria", t: "¿Qué es lo mejor del Día de Reyes? Gana quien piense como la mayoría.", o: ["La rosca", "Los regalos", "El chocolate caliente", "Ver a quién le sale el muñeco"] },
    14: { tipo: "q", t: "¿Dónde dejan los niños su carta a los Reyes Magos la noche del 5 de enero?", o: ["Junto a su zapato", "En el refrigerador", "Bajo la almohada", "En la chimenea"], c: 0,
         e: "La costumbre es dejar la carta dentro o junto a un zapato, y al amanecer del 6 de enero buscar ahí los regalos." }
  };
  const reyes = () => { const c = porDefecto(); c.rondas = c.rondas.map((r, i) => CAMBIOS_REYES[i] ? clone(CAMBIOS_REYES[i]) : r); c.general.mensaje = c.general.mensaje.replace("¡Felices fiestas", "¡Felices Reyes"); return c; };

  // Puntos máximos que puede dar una ronda (para la meta de la carrera)
  function maxRonda(r, g) {
    const x = r.doble ? 2 : 1;
    switch (r.tipo) {
      case "q": case "musica": case "img": case "zoom": case "ordena": case "puzzle": return (g.base + g.bono) * x;
      case "apuesta": return g.base + g.bono + 100;
      case "cerca": case "reflejos": case "mayoria": return g.base * x;
      case "tap": return r.tope;
      case "grupo": case "selfie": return r.pts;
      case "votafoto": return r.pts + r.porVoto * 3;
      default: return 0;
    }
  }
  const maxPuntos = cfg => cfg.rondas.reduce((a, r) => a + maxRonda(r, cfg.general), 0);
  const BONO_RACHA = 10;   // puntos extra desde la tercera respuesta correcta seguida

  // Validación: devuelve { ok, cfg, errores[] }. Limpia y acota todos los valores.
  const txt = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  const txt2 = (s, n) => String(s == null ? "" : s).replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, n);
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
      racha: gi.racha !== false,
      mensaje: txt2(gi.mensaje == null ? GENERAL.mensaje : gi.mensaje, 900),
      premio1: txt(gi.premio1 == null ? GENERAL.premio1 : gi.premio1, 30), premio2: txt(gi.premio2 == null ? GENERAL.premio2 : gi.premio2, 30), premio3: txt(gi.premio3 == null ? GENERAL.premio3 : gi.premio3, 30)
    };
    const lista = Array.isArray(e.rondas) ? e.rondas.slice(0, 40) : [];
    if (!lista.length) errores.push("Agrega al menos una ronda.");
    const rondas = lista.map((r0, i) => {
      const n = `Ronda ${i + 1}`, r = r0 || {}, tipo = TIPOS[r.tipo] ? r.tipo : null;
      if (!tipo) { errores.push(`${n}: tipo de ronda no válido.`); return null; }
      const out = { tipo, t: txt(r.t, 220) };
      if (r.tiempo != null && r.tiempo !== "") out.tiempo = Math.round(num(r.tiempo, 5, 120, general.tiempo));
      if (!out.t) errores.push(`${n}: falta el texto o la instrucción.`);
      if (r.doble === true && ["q", "musica", "img", "zoom", "ordena", "cerca", "puzzle", "reflejos", "mayoria"].includes(tipo)) out.doble = true;
      if (CON_OPCIONES.includes(tipo)) {
        const max = tipo === "img" ? 4 : 4, o = (Array.isArray(r.o) ? r.o : []).slice(0, max).map(x => tipo === "img" ? (esImg(x) ? x : "") : txt(x, 90));
        out.o = o;
        if (o.length < 2 || o.some(x => !x)) errores.push(`${n}: ${tipo === "img" ? "cada opción necesita una imagen" : "escribe entre 2 y 4 opciones, sin dejar ninguna vacía"}.`);
        if (!["poll", "mayoria"].includes(tipo)) {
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
      if (tipo === "musica") { out.cancion = CANCIONES[r.cancion] ? r.cancion : "jinglebells"; }
      if (tipo === "apuesta") { out.pista = txt(r.pista, 80) || "Tema sorpresa"; out.apostar = Math.round(num(r.apostar, 5, 30, 12)); }
      if (tipo === "puzzle") { out.img = esImg(r.img) ? r.img : ""; if (!out.img) errores.push(`${n}: elige la imagen del rompecabezas.`); out.tam = Number(r.tam) === 4 ? 4 : 3; }
      if (tipo === "selfie") out.pts = Math.round(num(r.pts, 0, 300, 50));
      if (tipo === "votafoto") { out.pts = Math.round(num(r.pts, 0, 300, 20)); out.porVoto = Math.round(num(r.porVoto, 0, 100, 10)); }
      if (tipo === "tap") { out.tope = Math.round(num(r.tope, 10, 500, 60)); out.meta = Math.round(num(r.meta, 10, 1000, 80)); }
      if (tipo === "reflejos") out.castigo = Math.round(num(r.castigo, 0, 200, 20));
      if (tipo === "grupo") { out.meta = Math.round(num(r.meta, 5, 500, 60)); out.pts = Math.round(num(r.pts, 0, 500, 60)); }
      if (["q", "musica", "img", "zoom", "ordena", "cerca", "apuesta"].includes(tipo)) out.e = txt(r.e, 400);
      return out;
    }).filter(Boolean);
    return { ok: !errores.length, cfg: { version: 3, general, rondas }, errores };
  }
  const tiempoDe = (r, g) => r.tiempo || g.tiempo;

  const api = { CANCIONES, BONO_RACHA, APUESTAS, CON_OPCIONES, MENSAJE, TIPOS, ORDEN_TIPOS, porDefecto, reyes, validar, maxPuntos, maxRonda, tiempoDe, esImg };
  if (typeof module === "object" && module.exports) module.exports = api; else raiz.Rondas = api;
})(this);

/* =========================================================
 *  Salida · Mundo — Estaciones
 *
 *  Función pura: desde el día del año (reloj.js) devuelve cuánto hay de cada
 *  estación y lo que eso cambia. Sin cortes: cada estación pesa según qué tan
 *  cerca está su centro, y los pesos se mezclan (el 1 de marzo es un poco de
 *  verano y un poco de otoño).
 *
 *  Hemisferio sur (latitud < 0): verano dic-feb, otoño mar-may,
 *  invierno jun-ago, primavera sep-nov. En el norte, corrido medio año.
 *
 *  Qué cambia (todo de 0 a 1 salvo el color):
 *   follaje    color de las copas: verde nuevo (primavera), verde intenso
 *              (verano), dorado-rojizo (otoño), pardo (invierno)
 *   pelado     cuánto follaje perdieron los árboles (ramas peladas en invierno)
 *   hojasCaen  hojas que caen (otoño)
 *   flores     flores en canteros y copas (primavera)
 *   frio       tonos fríos y luz más azulada (invierno)
 *   dureza     luz dura de verano
 *   niebla     tendencia a neblina matinal (invierno)
 *   lluvia     probabilidad de que llueva un día cualquiera (más en invierno)
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var NOMBRES = ["verano", "otoño", "invierno", "primavera"];
  // centro de cada estación en el hemisferio sur (día del año, desde 1): 15 ene, 15 abr, 15 jul, 15 oct
  var CENTROS = [15, 105, 196, 288];
  var FOLLAJE = ["#3F7A2E", "#C9852A", "#6E5A48", "#7FB449"];
  var LLUVIA = [0.12, 0.28, 0.5, 0.3];

  function hexARgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbAHex(c) { return "#" + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join("").toUpperCase(); }

  /** foto: de RelojMundo.foto(); cfg: Mundo.CONFIG (latitud, diasPorAnio). */
  function calcular(foto, cfg) {
    cfg = cfg || M.CONFIG; var anio = cfg.diasPorAnio || 365, corr = cfg.latitud < 0 ? 0 : anio / 2;
    var N = foto.diaDelAnioExacto + 1, w = [], s = 0;
    for (var i = 0; i < 4; i++) {
      var c = CENTROS[i] * anio / 365 + corr, d = ((N - c) % anio + anio * 1.5) % anio - anio / 2;   // distancia al centro, −anio/2 .. anio/2
      var v = Math.max(0, Math.cos(d / anio * 2 * Math.PI)); v = v * v; w.push(v); s += v;
    }
    w = w.map(function (v) { return v / s; });
    var col = [0, 0, 0], lluvia = 0, mayor = 0;
    for (i = 0; i < 4; i++) { var rgb = hexARgb(FOLLAJE[i]); col[0] += rgb[0] * w[i]; col[1] += rgb[1] * w[i]; col[2] += rgb[2] * w[i]; lluvia += LLUVIA[i] * w[i]; if (w[i] > w[mayor]) mayor = i; }
    return {
      pesos: { verano: w[0], otono: w[1], invierno: w[2], primavera: w[3] },
      nombre: NOMBRES[mayor],
      follaje: rgbAHex(col),
      pelado: Math.min(1, w[2] * 1.15 + w[1] * 0.3),
      hojasCaen: Math.min(1, w[1] * 1.3),
      flores: Math.min(1, w[3] * 1.25),
      frio: w[2], dureza: w[0],
      niebla: w[2] * 0.9 + w[1] * 0.25,
      lluvia: lluvia
    };
  }

  M.Estaciones = { calcular: calcular, NOMBRES: NOMBRES };
})(typeof window !== "undefined" ? window : globalThis);

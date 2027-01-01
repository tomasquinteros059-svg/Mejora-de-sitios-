/* =========================================================
 *  Salida · Mundo — Clima: nubes, lluvia y neblina
 *
 *  También sale del reloj único. Cada día de juego tiene su "tirada" fija
 *  (un número al azar con semilla = el número del día), así que saltar a
 *  cualquier fecha siempre da el mismo tiempo, y volver atrás también.
 *
 *  Por día:
 *   - ¿llueve?  sí con la probabilidad de la estación de ese día (estaciones.js):
 *               ~12 % en verano, ~50 % en invierno.
 *   - si llueve: hora de inicio, duración (2 a 9 h) e intensidad (0,35 a 1).
 *     Las nubes llegan 2,5 h antes y se van 3 h después; la lluvia entra y
 *     sale en una hora (sin saltos). Un chaparrón que empieza a las 22:00
 *     sigue al día siguiente.
 *   - nubosidad de fondo del día (poca en verano), que pasa suave de un día al otro.
 *  Neblina: la de la estación (invierno), más fuerte a primera hora, y algo
 *  más con lluvia.
 *
 *  Panel de prueba: `Clima.poner("lluvia" | "seco" | null, t)` pisa la tirada
 *  desde el instante t en adelante (antes de t queda el clima del reloj, así
 *  la humedad del suelo sube y baja de a poco). `Clima.forzar` pisa siempre.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var DIA = 86400;
  function suave(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function azar(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // La tirada del día d (días enteros desde el inicio del juego). est: estación de ese día.
  function tirada(d, est, semilla) {
    var r = azar((semilla || 1933) * 7919 + d * 104729), llueve = r() < est.lluvia;
    var ini = r() * 24, dur = 2 + r() * 7, fuerza = 0.35 + r() * 0.65, fondo = r() * (0.12 + 0.6 * est.lluvia);
    return { llueve: llueve, ini: d * 24 + ini, fin: d * 24 + ini + dur, fuerza: fuerza, fondo: fondo };
  }

  /** foto: RelojMundo.foto(); cfg: Mundo.CONFIG. Devuelve { lluvia, nubosidad, niebla, viento, estacion }. */
  function calcular(foto, cfg) {
    cfg = cfg || M.CONFIG;
    var horas = foto.t / 3600, d = Math.floor(foto.t / DIA), frac = foto.t / DIA - d;
    function estDe(k) { return M.Estaciones.calcular({ diaDelAnioExacto: foto.diaDelAnioExacto - frac + (k - d) + 0.5 }, cfg); }
    var est = M.Estaciones.calcular(foto, cfg), ayer = tirada(d - 1, estDe(d - 1)), hoy = tirada(d, estDe(d)), man = tirada(d + 1, estDe(d + 1));
    var lluvia = 0, nubes = 0;
    [ayer, hoy, man].forEach(function (e) {
      if (!e.llueve) return;
      lluvia = Math.max(lluvia, e.fuerza * suave(e.ini, e.ini + 1, horas) * (1 - suave(e.fin - 1, e.fin, horas)));
      nubes = Math.max(nubes, 0.92 * suave(e.ini - 2.5, e.ini, horas) * (1 - suave(e.fin, e.fin + 3, horas)));
    });
    var fondo = hoy.fondo + (man.fondo - hoy.fondo) * suave(0, 1, frac);
    var nubosidad = Math.max(nubes, fondo);
    var fz = modoEn(foto.t);
    if (fz === "lluvia") { lluvia = 0.8; nubosidad = 0.95; }
    else if (fz === "seco") { lluvia = 0; nubosidad = Math.min(nubosidad, 0.1); }
    var manana = Math.exp(-Math.pow((foto.hora - 7) / 2.2, 2));
    var niebla = Math.min(1, est.niebla * (0.25 + 0.75 * manana) + 0.35 * lluvia);
    return { lluvia: lluvia, nubosidad: nubosidad, niebla: niebla, viento: 0.2 + 0.6 * lluvia, estacion: est };
  }

  // Qué forzó el panel en el instante t: el último tramo que empezó antes de t (o `forzar`, que rige siempre).
  function modoEn(t) {
    if (Clima.forzar != null) return Clima.forzar;
    var m = null; for (var i = 0; i < Clima.tramos.length; i++) if (Clima.tramos[i].desde <= t) m = Clima.tramos[i].modo; return m;
  }
  /** El panel: desde el instante t, el clima es modo ("lluvia" | "seco" | null = el del reloj). */
  function poner(modo, t) {
    Clima.tramos = Clima.tramos.filter(function (x) { return x.desde < t; }); Clima.tramos.push({ desde: t, modo: modo });
    Clima.cambio = (Clima.cambio || 0) + 1;
  }

  var Clima = M.Clima = { calcular: calcular, tirada: tirada, forzar: null, tramos: [], poner: poner, modoEn: modoEn };
})(typeof window !== "undefined" ? window : globalThis);

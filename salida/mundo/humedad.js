/* =========================================================
 *  Salida · Mundo — Humedad del suelo
 *
 *  Número de 0 (seco) a 1 (empapado). Sube con la lluvia y baja sola:
 *  se seca más rápido con sol alto y en verano, y más lento con nubes,
 *  neblina o de noche.
 *
 *  Sigue siendo una función pura del reloj: para saber la humedad en el
 *  instante t se "repasa" el clima de las últimas 96 horas de juego en pasos
 *  de media hora, empezando seco, y se suma la lluvia y se resta el secado.
 *  El clima de cada media hora se guarda, así avanzar el reloj cuesta poco.
 *  Como el clima de cada hora es siempre el mismo (clima.js), la humedad de
 *  una fecha también lo es, aunque se salte hacia adelante o hacia atrás.
 *
 *  Salida:
 *   humedad  0..1  cuánto se oscurece el suelo y cuánto refleja
 *   charcos  0..1  tamaño de los charcos (aparecen con el suelo bien mojado, sobre 0,3,
 *                  y se achican a medida que se seca)
 *   lluvia   0..1  la lluvia de ahora (para las ondas en charcos y agua)
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var VENTANA = 96, PASO = 0.5;   // horas

  // Cuánto se seca por hora con este sol y este clima.
  function secado(alturaSol, clima) {
    var sol = Math.max(0, Math.sin(alturaSol * Math.PI / 180)), v = clima.estacion.pesos.verano, inv = clima.estacion.pesos.invierno;
    var k = 0.02 + 0.16 * sol * (1 + 0.9 * v - 0.35 * inv);       // el sol y el verano secan; el invierno, menos
    return k * (1 - 0.6 * clima.nubosidad) * (1 - 0.5 * clima.niebla);
  }

  /** t: segundos de juego; cfg: Mundo.CONFIG. */
  var memo = [];   // las últimas respuestas (varias vistas piden el mismo instante)
  function calcular(t, cfg) {
    cfg = cfg || M.CONFIG;
    var v = M.Clima.cambio || 0;
    for (var i = 0; i < memo.length; i++) if (memo[i].t === t && memo[i].v === v && memo[i].cfg === cfg) return memo[i].r;
    var r = repasar(t, cfg); memo.unshift({ t: t, v: v, cfg: cfg, r: r }); if (memo.length > 4) memo.pop();
    return r;
  }
  // El clima de cada media hora "de calendario" (08:00, 08:30…) se guarda: al avanzar un minuto
  // solo falta calcular la media hora nueva, no las 192 de la ventana.
  var tramos = new Map(), tramosV = -1, tramosCfg = null;
  function tramo(n, cfg) {
    var v = M.Clima.cambio || 0; if (v !== tramosV || cfg !== tramosCfg || tramos.size > 2000) { tramos.clear(); tramosV = v; tramosCfg = cfg; }
    var x = tramos.get(n); if (x) return x;
    var f = M.calcular(n * PASO * 3600, cfg), ps = M.Sol.posicion(f, cfg.latitud, cfg.diasPorAnio), c = M.Clima.calcular(f, cfg);
    x = { lluvia: c.lluvia, secado: c.lluvia > 0.05 ? 0 : secado(ps.altura, c), niebla: c.niebla }; tramos.set(n, x); return x;
  }
  function repasar(t, cfg) {
    var n1 = Math.floor(t / (PASO * 3600)), frac = t / (PASO * 3600) - n1, h = 0, x;
    function paso(x, dt) { h += dt * (0.9 * x.lluvia - x.secado); h = Math.max(0.12 * x.niebla, Math.min(1, h)); }   // con neblina el suelo queda húmedo (rocío)
    for (var n = n1 - VENTANA / PASO; n < n1; n++) paso(tramo(n, cfg), PASO);
    x = tramo(n1, cfg); paso(x, PASO * frac);                              // la fracción de la media hora actual
    var ahora = M.Clima.calcular(M.calcular(t, cfg), cfg);
    return { humedad: h, charcos: Math.pow(Math.max(0, (h - 0.3) / 0.7), 1.3), lluvia: ahora.lluvia };   // los charcos se achican antes que el resto del suelo
  }

  M.Humedad = { calcular: calcular, secado: secado };
})(typeof window !== "undefined" ? window : globalThis);

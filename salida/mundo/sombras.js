/* =========================================================
 *  Salida · Mundo — Sombras: hacia dónde, qué tan largas y qué tan fuertes
 *
 *  Función pura, como luz.js: recibe la posición del sol (sol.js) y devuelve
 *  la geometría de TODAS las sombras del momento. La usan el 3D (kitreal.js)
 *  y las viñetas 2D, así que la sombra del 3D y la del cómic coinciden.
 *
 *   - Dirección: opuesta al sol (si el sol está al norte, la sombra va al sur).
 *   - Largo: altura del objeto / tan(altura del sol). Con el sol a 45° la
 *     sombra mide lo mismo que el objeto; a 10°, 5,7 veces. Se limita a
 *     CONFIG.sombraLargoMax veces (6) para que cerca del horizonte no cruce
 *     toda la pantalla.
 *   - Opacidad (qué tan oscura): fuerte con el sol alto; baja con el sol bajo
 *     y se va a 0 en el crepúsculo (sin luz directa no hay sombra).
 *   - Difusa (0 = borde nítido, 1 = muy borrosa): con el sol bajo la luz
 *     atraviesa más aire y las sombras se ablandan. La nubosidad (fase 5)
 *     también las ablanda y las aclara.
 *   - De noche, si se pasa la luna (fase 4): sombra tenue y azulada según
 *     su fracción iluminada. Con luna nueva, ninguna.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  function suave(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }   // curva en S de 0 a 1

  /**
   * posSol: { altura, azimut } en grados (Mundo.Sol.posicion)
   * op: { nubosidad 0..1, luna: { altura, azimut, fraccion } , largoMax }
   * Devuelve { fuente: "sol" | "luna" | null, haciaSuelo: { este, sur } (unitario),
   *            largo (veces la altura), opacidad 0..1, difusa 0..1, elevacion (grados, la usada para el largo) }
   */
  function calcular(posSol, op) {
    op = op || {};
    var nub = Math.max(0, Math.min(1, op.nubosidad || 0)), largoMax = op.largoMax || (M.CONFIG && M.CONFIG.sombraLargoMax) || 6;
    var fuente = null, astro = posSol, opacidad = 0, difusa = 0;
    if (posSol.altura > -0.5) {
      fuente = "sol";
      opacidad = 0.78 * suave(-0.5, 10, posSol.altura);
      difusa = 1 - suave(4, 40, posSol.altura);
    } else if (op.luna && posSol.altura < -6 && op.luna.altura > 0 && op.luna.fraccion > 0.02) {
      fuente = "luna"; astro = op.luna;
      opacidad = 0.32 * op.luna.fraccion * suave(0, 10, op.luna.altura) * suave(-6, -12, posSol.altura);
      difusa = 0.8;
    }
    opacidad *= 1 - 0.88 * nub; difusa = Math.max(difusa, nub);
    var az = astro.azimut * Math.PI / 180, elevMin = Math.atan(1 / largoMax) * 180 / Math.PI;
    var elev = Math.max(astro.altura, elevMin);
    return {
      fuente: fuente,
      // el sol está en (sen az, −cos az) en (este, sur); la sombra apunta al lado contrario
      haciaSuelo: { este: -Math.sin(az), sur: Math.cos(az) },
      largo: 1 / Math.tan(elev * Math.PI / 180),
      opacidad: opacidad, difusa: difusa, elevacion: elev, azimut: astro.azimut
    };
  }

  M.Sombras = { calcular: calcular };
})(typeof window !== "undefined" ? window : globalThis);

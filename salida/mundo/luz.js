/* =========================================================
 *  Salida · Mundo — Iluminacion: el color del cielo y de la luz según el sol
 *
 *  Función pura: recibe la posición del sol (sol.js) y devuelve TODOS los
 *  colores e intensidades del momento. La usan el 3D (kitreal.js) y las vistas
 *  2D del juego, así que las dos cuentan la misma hora.
 *
 *  Tramos (altura del sol sobre el horizonte):
 *   sol alto (> 25°)      luz casi blanca e intensa, cielo azul
 *   sol bajo (0° a 10°)   luz dorada → naranja-rojiza y más débil; horizonte
 *                         cálido del lado del sol, cénit todavía frío
 *   crepúsculo civil      (0° a −6°) sin luz directa: rosados y violetas,
 *                         después azul; del lado opuesto al sol asoma una
 *                         franja rosada ("cinturón de Venus")
 *   crepúsculo náutico y astronómico (−6° a −18°): oscurece de a poco y
 *                         aparecen las estrellas, primero las más brillantes
 *   noche cerrada (< −18°)
 *  Todo se interpola (mezcla proporcional entre dos filas de la tabla), así
 *  que no hay saltos: a −2,5° el color está entre el de −3° y el de 0°.
 *
 *  Términos:
 *   - Luz directa: la del disco del sol; hace las sombras y el lado iluminado.
 *   - Luz del cielo: la que llega rebotada desde toda la bóveda; es la que pinta
 *     las zonas en sombra (por eso de día son azuladas).
 *   - Halo: el resplandor alrededor del sol, más grande cuando está bajo.
 *   - Oscuridad: 0 = cielo claro, 1 = noche cerrada (decide cuántas estrellas se ven).
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};

  // columnas: altura, cénit, horizonte (lado opuesto al sol), horizonte del lado del sol,
  //           color de la luz directa, su intensidad, intensidad de la luz del cielo,
  //           color y fuerza del halo del sol, tinte 2D (color por el que se multiplica la viñeta)
  var TABLA = [
    [-90, "#04050D", "#07081A", "#07081A", "#3A4A8A", 0,    0.70, "#000000", 0, "#5E68A6"],
    [-18, "#05060F", "#0A0C1E", "#0C0E24", "#3A4A8A", 0,    0.70, "#000000", 0, "#5E68A6"],
    [-12, "#0B1236", "#1C2050", "#2A2656", "#4A5090", 0,    0.76, "#3A2A5A", 0.05, "#6A70AC"],
    [-6, "#1C265E", "#4A3E80", "#8A5A86", "#5A5AA0", 0,    0.86, "#A05A78", 0.20, "#8078B0"],
    [-3, "#2A3676", "#A87AA8", "#E07A70", "#7A60A0", 0,    0.92, "#F08A6A", 0.35, "#A08AB6"],
    [0, "#34458C", "#C894A8", "#FF8A50", "#FF7A3A", 0,    0.98, "#FF9A5A", 0.55, "#D4A0A8"],
    [2, "#3E589E", "#D8A8A8", "#FFA060", "#FF8A44", 0.55, 1.00, "#FFB070", 0.55, "#EEB48E"],
    [6, "#4A6EBA", "#DCC4B8", "#FFC080", "#FFA858", 1.20, 1.00, "#FFC890", 0.45, "#FFD2AA"],
    [10, "#4A7FC8", "#D4D8DC", "#F8D8A8", "#FFCA86", 1.70, 1.02, "#FFE0B0", 0.35, "#FFE6C8"],
    [25, "#3E86D6", "#C4E0F2", "#E4EEF2", "#FFF2DC", 2.30, 1.15, "#FFF4E0", 0.22, "#FFF6EC"],
    [60, "#2F7BD0", "#BCDDF4", "#DDEBF6", "#FFFFFF", 2.60, 1.20, "#FFFFFF", 0.15, "#FFFFFF"],
    [90, "#2C76CC", "#BAD9F2", "#D8E8F6", "#FFFFFF", 2.60, 1.20, "#FFFFFF", 0.15, "#FFFFFF"]
  ];
  var CAMPOS = ["cenit", "horizonte", "horizonteSol", "luz", "intensidad", "intensidadCielo", "halo", "haloFuerza", "tinte2D"];

  function hexARgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbAHex(c) { return "#" + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join("").toUpperCase(); }
  function mezclar(a, b, f) { var x = hexARgb(a), y = hexARgb(b); return rgbAHex([x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f, x[2] + (y[2] - x[2]) * f]); }

  function tramo(alt) {
    if (alt > 10) return "día";
    if (alt > 0) return "sol bajo";
    if (alt > -6) return "crepúsculo civil";
    if (alt > -12) return "crepúsculo náutico";
    if (alt > -18) return "crepúsculo astronómico";
    return "noche";
  }

  /**
   * posSol: { altura, azimut } de Mundo.Sol.posicion (grados)
   * Devuelve colores en "#RRGGBB" y números (sin depender de three.js).
   */
  // gris de la misma luminosidad (para el cielo cubierto)
  function gris(h, k) { var c = hexARgb(h), l = (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) * (k || 1); return rgbAHex([l, l * 1.02, l * 1.06]); }
  /**
   * amb (opcional, clima.js + estaciones.js): { nubosidad, niebla, frio, dureza }
   *  nublado: cielo gris, menos luz directa, sin disco de sol; frío: luz azulada; verano: luz más dura.
   */
  function calcular(posSol, luna, amb) {
    var alt = Math.max(-90, Math.min(90, posSol.altura)), i = 1;
    while (i < TABLA.length - 1 && alt > TABLA[i][0]) i++;
    var a = TABLA[i - 1], b = TABLA[i], f = (alt - a[0]) / (b[0] - a[0]), r = { altura: alt, azimut: posSol.azimut, tramo: tramo(alt) };
    CAMPOS.forEach(function (k, j) { var u = a[j + 1], v = b[j + 1]; r[k] = typeof u === "number" ? u + (v - u) * f : mezclar(u, v, f); });
    // oscuridad del cielo: 0 hasta −6°, 1 desde −18° (curva suave en el medio)
    var o = Math.max(0, Math.min(1, (-6 - alt) / 12)); r.oscuridad = o * o * (3 - 2 * o);
    // de noche se ve poco: cuánto "apaga" la escena (0 = nada, ~0,6 = noche cerrada)
    r.noche = Math.max(0, Math.min(1, (2 - alt) / 14)) * 0.62;
    // el disco del sol: se ve mientras su borde no se esconda; más rojo y grande cerca del horizonte
    r.discoVisible = alt > -0.8;
    r.discoColor = mezclar(r.luz, "#FFFFFF", Math.min(0.85, Math.max(0.15, alt / 30)));
    r.discoTam = 1 + 0.35 * Math.max(0, 1 - Math.abs(alt) / 8);
    // luz de luna (noche.js): aclara un poco el cielo y la escena, en azul, según su fase y altura
    r.luzLuna = 0;
    if (luna && luna.altura > 0) {
      var kl = luna.fraccion * Math.min(1, luna.altura / 15) * r.oscuridad;
      r.luzLuna = kl;
      r.cenit = mezclar(r.cenit, "#1A2656", 0.55 * kl); r.horizonte = mezclar(r.horizonte, "#2A3566", 0.5 * kl); r.horizonteSol = mezclar(r.horizonteSol, "#2A3566", 0.5 * kl);
      r.tinte2D = mezclar(r.tinte2D, "#8A9AD0", 0.45 * kl); r.noche *= 1 - 0.25 * kl;
    }
    if (amb) {
      var n = Math.max(0, Math.min(1, amb.nubosidad || 0)), fr = amb.frio || 0, du = amb.dureza || 0, nb = amb.niebla || 0;
      if (fr > 0) { r.luz = mezclar(r.luz, "#C8D8FF", 0.4 * fr); r.tinte2D = mezclar(r.tinte2D, "#D4DEF2", 0.18 * fr); r.cenit = mezclar(r.cenit, "#6F8DBA", 0.15 * fr * (1 - r.oscuridad)); }
      if (du > 0) { r.intensidad *= 1 + 0.1 * du; }
      if (n > 0) {
        r.cenit = mezclar(r.cenit, gris(r.cenit, 1.15), 0.8 * n); r.horizonte = mezclar(r.horizonte, gris(r.horizonte), 0.75 * n);
        r.horizonteSol = mezclar(r.horizonteSol, r.horizonte, 0.8 * n);
        r.intensidad *= 1 - 0.72 * n; r.intensidadCielo *= 1 - 0.08 * n; r.haloFuerza *= 1 - 0.9 * n;
        r.discoVisible = r.discoVisible && n < 0.7;
        r.tinte2D = mezclar(r.tinte2D, gris(r.tinte2D, 0.9), 0.55 * n);
      }
      if (nb > 0) { r.horizonte = mezclar(r.horizonte, gris(r.horizonte, 1.1), 0.5 * nb); r.horizonteSol = mezclar(r.horizonteSol, r.horizonte, 0.5 * nb); }
    }
    return r;
  }

  // Cuánto se ve una estrella de brillo b (0 = apenas, 1 = de las más brillantes): aparecen primero las brillantes
  function visibilidadEstrella(oscuridad, b) { return Math.max(0, Math.min(1, (oscuridad - (1 - b) * 0.85) / 0.15)); }

  M.Iluminacion = { calcular: calcular, visibilidadEstrella: visibilidadEstrella, mezclar: mezclar, TABLA: TABLA };
})(typeof window !== "undefined" ? window : globalThis);

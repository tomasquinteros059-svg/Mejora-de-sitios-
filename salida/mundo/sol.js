/* =========================================================
 *  Salida · Mundo — Sol: dónde está el sol en el cielo
 *
 *  Función pura: recibe la "foto" del reloj (día del año y hora) y la latitud,
 *  y devuelve la altura sobre el horizonte y el azimut (dirección en el
 *  horizonte, medida desde el norte hacia el este: 0° N, 90° E, 180° S, 270° O).
 *
 *  Declinación (qué tan al norte o al sur está el sol ese día):
 *     d = −23,44° · cos(360°/365 · (N + 10))
 *  Altura, con latitud L y ángulo horario H (15° por hora desde el mediodía):
 *     sen(altura) = sen(L)·sen(d) + cos(L)·cos(d)·cos(H)
 *  En el hemisferio sur el sol sale por el este, pasa por el NORTE y se pone por el oeste.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var RAD = Math.PI / 180;

  function declinacion(diaDelAnio, diasPorAnio) {
    return -23.44 * Math.cos(2 * Math.PI / (diasPorAnio || 365) * (diaDelAnio + 10));
  }

  function posicionSol(foto, latitud, diasPorAnio) {
    var d = declinacion(foto.diaDelAnioExacto + 1, diasPorAnio) * RAD, L = latitud * RAD;
    var H = 15 * (foto.hora - 12) * RAD;                                       // + por la tarde
    var sa = Math.sin(L) * Math.sin(d) + Math.cos(L) * Math.cos(d) * Math.cos(H);
    var alt = Math.asin(Math.max(-1, Math.min(1, sa)));
    // azimut desde el norte, sentido horario (hacia el este)
    var az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.cos(L) * Math.sin(d) - Math.sin(L) * Math.cos(d) * Math.cos(H));
    az = (az / RAD + 360) % 360;
    return {
      altura: alt / RAD, azimut: az, declinacion: d / RAD,
      // vector unitario hacia el sol en coordenadas del mapa: x = este, y = abajo del mapa (sur), z = arriba
      hacia: { este: Math.cos(alt) * Math.sin(az * RAD), sur: -Math.cos(alt) * Math.cos(az * RAD), arriba: Math.sin(alt) }
    };
  }

  // Duración del día (horas con sol sobre el horizonte) — para el panel y las pruebas
  function duracionDelDia(diaDelAnio, latitud, diasPorAnio) {
    var d = declinacion(diaDelAnio, diasPorAnio) * RAD, L = latitud * RAD;
    var c = -Math.tan(L) * Math.tan(d);
    if (c >= 1) return 0; if (c <= -1) return 24;
    return 2 * Math.acos(c) / RAD / 15;
  }

  M.Sol = { declinacion: declinacion, posicion: posicionSol, duracionDelDia: duracionDelDia };
})(typeof window !== "undefined" ? window : globalThis);

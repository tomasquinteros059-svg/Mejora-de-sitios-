/* =========================================================
 *  Salida · Mundo — parámetros del cielo, la luz y el tiempo
 *  ÚNICO lugar donde se cambian. Todo lo demás se calcula desde acá.
 *
 *  Después de editar:  node salida/mundo/incrustar.mjs
 *  (copia los archivos de esta carpeta dentro de salida/index.html)
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  M.CONFIG = Object.freeze({
    // Escala de tiempo: cuántos minutos reales dura un día de juego (a velocidad x1 del juego).
    // 24 → 1 minuto de juego por cada segundo real. El selector x1/x3/x8 del juego la multiplica.
    minutosRealesPorDia: 24,

    // Latitud del mundo, en grados. Negativa = hemisferio sur.
    latitud: -33,

    // Calendario
    diasPorAnio: 365,
    fechaInicio: { dia: 1, mes: 11 },   // 1 de noviembre: primavera en el hemisferio sur
    horaInicio: 7,                      // el juego arranca a las 7:00

    // Luna
    mesLunarDias: 29.53,
    edadLunaInicio: 7.4,                // días desde la luna nueva al empezar (7,4 ≈ cuarto creciente)

    // Estrellas: un día sidéreo = 23 h 56 min 4 s
    diaSideralSegundos: 23 * 3600 + 56 * 60 + 4,

    // Sombras: el largo es altura / tan(altura del sol), pero nunca más que esto × la altura del objeto
    sombraLargoMax: 6,

    // Rendimiento: la luz y las sombras se recalculan cuando el reloj avanzó al menos esto
    recalcularCadaMinutos: 1
  });
})(typeof window !== "undefined" ? window : globalThis);

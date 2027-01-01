/* Salida · Mundo.Calidad — cuánto se dibuja en 3D.
 *
 * Tres niveles (baja, media, alta). El jugador elige uno, o "auto": el juego
 * empieza según el equipo y baja un nivel si los cuadros por segundo no alcanzan
 * (meta: 30 en el celular, 50+ en el computador). Nunca sube solo: subir y bajar
 * de nivel a cada rato se ve peor que quedarse en uno.
 *
 * Lo que cambia con el nivel: resolución del 3D, tamaño y alcance de las sombras,
 * distancia de detalle, cuántos vecinos se dibujan, gotas de lluvia, pasto,
 * texturas y focos de luz. Nada de esto toca reglas, choques ni recorridos.
 */
(function (raiz) {
  "use strict";
  var M = raiz.Mundo = raiz.Mundo || {};
  var E = 4.2;   // unidades del juego por metro

  var NIVELES = {
    baja:  { nombre: "baja",  pixel: 0.8,  sombra: 1024, radioSombra: 30 * E, detalle: 190, gente: 10, lluvia: 1500, pasto: 0.45, textura: 256,  focos: 2 },
    media: { nombre: "media", pixel: 1.15, sombra: 2048, radioSombra: 44 * E, detalle: 300, gente: 18, lluvia: 4000, pasto: 1,    textura: 512,  focos: 5 },
    alta:  { nombre: "alta",  pixel: 1.5,  sombra: 4096, radioSombra: 56 * E, detalle: 420, gente: 18, lluvia: 7000, pasto: 1.4,  textura: 1024, focos: 8 }
  };
  var ORDEN = ["baja", "media", "alta"];
  var CLAVE = "salida.calidad";

  function leer() { try { return localStorage.getItem(CLAVE); } catch (e) { return null; } }
  function guardar(v) { try { localStorage.setItem(CLAVE, v); } catch (e) {} }

  /** Nivel de partida en "auto", según el equipo (sin medir nada todavía). */
  function segunEquipo(nav, pantalla) {
    nav = nav || (typeof navigator !== "undefined" ? navigator : {});
    var tactil = pantalla ? pantalla.tactil : (typeof matchMedia !== "undefined" && matchMedia("(pointer:coarse)").matches);
    var memoria = nav.deviceMemory || 8, nucleos = nav.hardwareConcurrency || 4;
    if (tactil) return memoria >= 8 && nucleos >= 8 ? "media" : "baja";   // celular: media solo en equipos potentes (memoria de video)
    return memoria >= 8 && nucleos >= 8 ? "alta" : "media";
  }

  var estado = { eleccion: "auto", nivel: "media", muestras: [], suma: 0, espera: 0, bajadas: 0 };
  (function iniciar() {
    var g = leer();
    estado.eleccion = g && (g === "auto" || NIVELES[g]) ? g : "auto";
    estado.nivel = estado.eleccion === "auto" ? segunEquipo() : estado.eleccion;
  })();

  function cambiar(nivel, motivo) {
    if (!NIVELES[nivel] || nivel === estado.nivel) return false;
    var antes = estado.nivel; estado.nivel = nivel; estado.muestras = []; estado.suma = 0; estado.espera = 6;
    if (C.alCambiar) C.alCambiar(NIVELES[nivel], NIVELES[antes], motivo);
    return true;
  }

  var C = M.Calidad = {
    NIVELES: NIVELES, ORDEN: ORDEN, segunEquipo: segunEquipo,
    /** El nivel en uso (objeto con todos los números). */
    actual: function () { return NIVELES[estado.nivel]; },
    /** Lo que eligió el jugador: "auto", "baja", "media" o "alta". */
    eleccion: function () { return estado.eleccion; },
    /** El jugador elige. "auto" vuelve al nivel del equipo y permite bajar solo. */
    elegir: function (v) {
      if (v !== "auto" && !NIVELES[v]) return;
      estado.eleccion = v; guardar(v); estado.bajadas = 0;
      cambiar(v === "auto" ? segunEquipo() : v, "jugador");
    },
    /**
     * Llamar una vez por cuadro dibujado en 3D, con el tiempo real del cuadro (segundos).
     * Mide los cuadros por segundo de los últimos 4 segundos; en "auto", si no alcanzan, baja un nivel.
     * Devuelve los cuadros por segundo medidos (o null si aún no hay datos).
     */
    medir: function (dt, meta) {
      if (!(dt > 0) || dt > 1) return null;          // pestaña dormida o pausa: no cuenta
      if (estado.espera > 0) { estado.espera -= dt; return null; }   // recién cambiado: dejar que se asiente
      estado.muestras.push(dt); estado.suma += dt;
      while (estado.muestras.length > 1 && estado.suma - estado.muestras[0] >= 4) estado.suma -= estado.muestras.shift();   // ventana de 4 s
      if (estado.suma < 4) return null;
      var fps = estado.muestras.length / estado.suma;
      meta = meta || 30;
      if (estado.eleccion === "auto" && fps < meta * 0.8) {
        var i = ORDEN.indexOf(estado.nivel);
        if (i > 0) { estado.bajadas++; cambiar(ORDEN[i - 1], "auto"); }
      }
      return fps;
    },
    fps: function () { return estado.suma > 0.5 ? estado.muestras.length / estado.suma : null; },
    alCambiar: null
  };
})(typeof window !== "undefined" ? window : globalThis);

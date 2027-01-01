/* =========================================================
 *  Salida · Mundo — RelojMundo: el ÚNICO reloj del juego
 *
 *  Guarda una sola variable: t = segundos de juego transcurridos desde la
 *  medianoche de la fecha de inicio. Todo lo demás (hora, día del año,
 *  estación, edad de la luna, giro de las estrellas) se CALCULA desde t con
 *  funciones puras: mismas entradas → mismas salidas, sin estado escondido.
 *  Por eso, si saltás a cualquier fecha y hora, todo queda correcto.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var DIA = 86400;
  var LARGO_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  var NOMBRE_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var FASES = ["luna nueva", "creciente", "cuarto creciente", "gibosa creciente", "luna llena", "gibosa menguante", "cuarto menguante", "menguante"];

  function mod(a, n) { return ((a % n) + n) % n; }

  // Días en que empieza cada mes, escalados si el año no dura 365 días.
  function iniciosDeMes(diasPorAnio) {
    var k = diasPorAnio / 365, acc = 0, r = [];
    for (var i = 0; i < 12; i++) { r.push(acc * k); acc += LARGO_MES[i]; }
    return r;
  }

  // Estación: hemisferio sur → verano dic-feb, otoño mar-may, invierno jun-ago, primavera sep-nov.
  function estacionDeMes(mes0, latitud) {
    var sur = ["verano", "verano", "otoño", "otoño", "otoño", "invierno", "invierno", "invierno", "primavera", "primavera", "primavera", "verano"];
    var opuesta = { verano: "invierno", invierno: "verano", otoño: "primavera", primavera: "otoño" };
    return latitud < 0 ? sur[mes0] : opuesta[sur[mes0]];
  }

  /**
   * calcular(t, cfg): la función pura central. Devuelve una "foto" del
   * calendario y del cielo para el instante t (segundos de juego).
   */
  function calcular(t, cfg) {
    var inicios = iniciosDeMes(cfg.diasPorAnio);
    var dia0 = inicios[cfg.fechaInicio.mes - 1] + (cfg.fechaInicio.dia - 1);   // día del año (desde 0) de la fecha de inicio
    var dias = t / DIA;                                                       // días de juego transcurridos (con decimales)
    var A = dia0 + dias;                                                      // días desde el 1 de enero del año 1
    var enAnio = mod(A, cfg.diasPorAnio);
    var mes0 = 11; while (mes0 > 0 && inicios[mes0] > enAnio) mes0--;
    var minutoDelDia = mod(t, DIA) / 60;
    var edadLuna = mod(cfg.edadLunaInicio + dias, cfg.mesLunarDias);
    var faseLuna = edadLuna / cfg.mesLunarDias;                              // 0 = nueva, 0,5 = llena
    var equinoccio = cfg.diasPorAnio * 79 / 365 + 0.5;                        // mediodía del equinoccio de marzo
    return {
      t: t,
      diaJuego: Math.floor(dias) + 1,                  // "Día 1", "Día 2"… del juego
      minutoDelDia: minutoDelDia,
      hora: minutoDelDia / 60,                         // 0..24 (hora solar: 12:00 = sol en lo más alto)
      anio: Math.floor(A / cfg.diasPorAnio) + 1,
      diaDelAnio: Math.floor(enAnio) + 1,              // N: 1..365
      diaDelAnioExacto: enAnio,                        // con decimales, para transiciones suaves
      mes: mes0 + 1, nombreMes: NOMBRE_MES[mes0],
      diaDelMes: Math.floor(enAnio - inicios[mes0]) + 1,
      estacion: estacionDeMes(mes0, cfg.latitud),
      edadLuna: edadLuna,
      fraccionIluminada: (1 - Math.cos(2 * Math.PI * faseLuna)) / 2,
      nombreFase: FASES[Math.floor(faseLuna * 8 + 0.5) % 8],
      // Giro del cielo estrellado: 360° por cada día sidéreo (23 h 56 min 4 s).
      // 0° = cómo está el cielo al mediodía del equinoccio de marzo.
      anguloSideral: mod(360 * (A - equinoccio) * DIA / cfg.diaSideralSegundos, 360)
    };
  }

  class RelojMundo {
    constructor(cfg) {
      this.cfg = cfg;
      this.t = (cfg.horaInicio || 0) * 3600;
      this._foto = null;
    }
    // ── leer ──
    foto() { if (!this._foto || this._foto.t !== this.t) this._foto = calcular(this.t, this.cfg); return this._foto; }
    minutoDelDia() { return this.foto().minutoDelDia; }
    diaJuego() { return this.foto().diaJuego; }
    // ── avanzar ──
    // segundos reales → segundos de juego según la escala (24 min reales = 1 día)
    avanzarReal(segReales) { if (segReales > 0) this.t += segReales * DIA / (this.cfg.minutosRealesPorDia * 60); }
    // ── saltar (todo queda correcto porque se recalcula desde t) ──
    fijar(t) { this.t = Math.max(0, t); }
    inicioDelDia() { return Math.floor(this.t / DIA) * DIA; }
    fijarMinutoDelDia(m) { this.fijar(this.inicioDelDia() + m * 60); }            // mismo día
    fijarDiaJuego(d) { this.fijar(this.t + (d - this.diaJuego()) * DIA); }          // misma hora
    irASiguiente(m) {                                                               // próxima vez que sean las m (minutos)
      var d = this.inicioDelDia() + m * 60; if (d <= this.t) d += DIA; this.fijar(d);
    }
    irADiaDelAnio(N) {                                                              // próxima vez que sea el día N, misma hora
      var f = this.foto(), k = mod(N - f.diaDelAnio, this.cfg.diasPorAnio); this.fijar(this.t + k * DIA);
    }
    irAEdadLunar(edad) {                                                            // próximo día con esa edad lunar, misma hora
      var f = this.foto(), k = Math.round(mod(edad - f.edadLuna, this.cfg.mesLunarDias)); this.fijar(this.t + k * DIA);
    }
  }

  M.calcular = calcular;
  M.RelojMundo = RelojMundo;
  M.FASES_LUNA = FASES;
})(typeof window !== "undefined" ? window : globalThis);

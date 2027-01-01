/* =========================================================
 *  Salida · Mundo — Luna y Estrellas
 *
 *  Funciones puras, como sol.js: todo sale de la "foto" del reloj.
 *
 *  LUNA
 *   - Edad: días desde la última luna nueva (reloj.js), ciclo de 29,53 días.
 *   - Fracción iluminada = (1 − cos(360° · edad / 29,53)) / 2.
 *   - Posición: va atrasada respecto del sol 360° · edad / 29,53 (en ángulo
 *     horario). Por eso sale ~49 min más tarde cada día, la llena sale al
 *     ponerse el sol, la nueva anda junto al sol (no se ve) y el cuarto
 *     creciente sale cerca del mediodía y se ve de día.
 *     Su declinación es la del sol "corrida" esa misma distancia por la
 *     eclíptica (el camino del sol por el cielo); se ignoran los 5° de
 *     inclinación de la órbita lunar.
 *   - Lado iluminado: SIEMPRE apunta hacia el sol. `anguloLuz` dice, en la
 *     pantalla de quien la mira (0 = derecha, 90° = arriba), hacia dónde
 *     queda el sol. Resultado en el hemisferio sur: la creciente se ilumina
 *     por la IZQUIERDA.
 *
 *  ESTRELLAS
 *   - Campo fijo generado con semilla: siempre las mismas estrellas.
 *   - Cada estrella tiene ascensión recta (RA, su "longitud" en el cielo) y
 *     declinación (su "latitud"). Su ángulo horario es  H = giro sideral − RA.
 *     El giro sideral (reloj.js) da 360° por cada día sidéreo (23 h 56 min 4 s),
 *     así que cada noche salen ~4 min antes.
 *   - En el hemisferio sur giran en sentido horario alrededor del polo sur
 *     celeste, que está al sur a una altura igual a la latitud (33°).
 *   - Se ven según la oscuridad del cielo (luz.js), primero las brillantes,
 *     y la luna llena las atenúa.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var RAD = Math.PI / 180;

  // altura y azimut desde declinación (grados), ángulo horario (grados) y latitud (grados)
  function altAz(dec, H, lat) {
    var d = dec * RAD, h = H * RAD, L = lat * RAD;
    var sa = Math.sin(L) * Math.sin(d) + Math.cos(L) * Math.cos(d) * Math.cos(h), alt = Math.asin(Math.max(-1, Math.min(1, sa)));
    var az = Math.atan2(-Math.sin(h) * Math.cos(d), Math.cos(L) * Math.sin(d) - Math.sin(L) * Math.cos(d) * Math.cos(h));
    az = (az / RAD + 360) % 360;
    return { altura: alt / RAD, azimut: az, hacia: { este: Math.cos(alt) * Math.sin(az * RAD), sur: -Math.cos(alt) * Math.cos(az * RAD), arriba: Math.sin(alt) } };
  }
  // vector unitario en (este, norte, arriba)
  function vec(alt, az) { var a = alt * RAD, z = az * RAD; return [Math.cos(a) * Math.sin(z), Math.cos(a) * Math.cos(z), Math.sin(a)]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  /** posSol: la de Mundo.Sol.posicion para la misma foto. */
  function posicionLuna(foto, latitud, diasPorAnio, posSol) {
    var cfg = M.CONFIG || {}, mes = cfg.mesLunarDias || 29.53, anio = diasPorAnio || 365;
    var elong = 360 * foto.edadLuna / mes;                                            // grados que va detrás del sol
    var dec = M.Sol.declinacion(foto.diaDelAnioExacto + 1 + elong / 360 * anio, anio);
    var p = altAz(dec, 15 * (foto.hora - 12) - elong, latitud);
    p.fraccion = foto.fraccionIluminada; p.edad = foto.edadLuna; p.creciente = foto.edadLuna < mes / 2; p.declinacion = dec;
    p.anguloLuz = posSol ? anguloLuz(p, posSol) : 0;
    return p;
  }

  // Hacia dónde queda el sol visto desde la luna, en la pantalla de quien la mira (radianes, 0 = derecha, +π/2 = arriba)
  function anguloLuz(luna, sol) {
    var m = vec(luna.altura, luna.azimut), s = vec(sol.altura, sol.azimut), k = dot(s, m);
    var t = [s[0] - k * m[0], s[1] - k * m[1], s[2] - k * m[2]];                       // dirección hacia el sol, tangente al cielo
    var a = luna.altura * RAD, z = luna.azimut * RAD;
    var derecha = [Math.cos(z), -Math.sin(z), 0], arriba = [-Math.sin(a) * Math.sin(z), -Math.sin(a) * Math.cos(z), Math.cos(a)];
    return Math.atan2(dot(t, arriba), dot(t, derecha));
  }

  // Dibuja la luna (Canvas 2D) centrada en (x, y), radio r. La fase es continua: la línea entre luz y sombra
  // (terminador) es media elipse de ancho r·|1 − 2·fracción|.  ang: hacia dónde queda el sol en pantalla
  // (radianes, y hacia arriba). op: { luz: color, sombra: color o null, alfa }
  function dibujarLuna(c, x, y, r, fraccion, ang, op) {
    op = op || {};
    c.save(); c.translate(x, y); c.rotate(-ang); c.globalAlpha *= op.alfa == null ? 1 : op.alfa;
    if (op.sombra) { c.fillStyle = op.sombra; c.beginPath(); c.arc(0, 0, r, 0, 2 * Math.PI); c.fill(); }
    if (fraccion > 0.005) {
      var rx = r * Math.abs(1 - 2 * fraccion);
      c.fillStyle = op.luz || "#F4F1E0"; c.beginPath();
      c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);                                  // la mitad que mira al sol (+x)
      c.ellipse(0, 0, Math.max(rx, 0.01), r, 0, Math.PI / 2, -Math.PI / 2, fraccion < 0.5); // creciente: vuelve por el lado del sol
      c.closePath(); c.fill();
      if (op.manchas) {   // mares lunares: solo sobre la parte iluminada
        c.globalCompositeOperation = "source-atop"; c.rotate(ang); c.fillStyle = op.manchas;
        [[-0.25, -0.2, 0.28], [0.2, 0.15, 0.22], [0.05, -0.38, 0.16], [-0.1, 0.35, 0.14]].forEach(function (q) { c.beginPath(); c.arc(q[0] * r, q[1] * r, q[2] * r, 0, 7); c.fill(); });
      }
    }
    c.restore();
  }

  // ── Estrellas: campo fijo con semilla ──
  function azar(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var CAMPO = null;
  function campo(n, semilla) {
    if (CAMPO && CAMPO.n === n && CAMPO.semilla === semilla) return CAMPO.lista;
    var r = azar(semilla), lista = [];
    for (var i = 0; i < n; i++) {
      var dec = Math.asin(2 * r() - 1) / RAD, ra = r() * 360;                         // repartidas parejo sobre la esfera
      var b = Math.pow(r(), 5);                                                         // pocas brillantes, muchas tenues
      lista.push({ ra: ra, dec: dec, brillo: b, fase: r() * 6.283, tono: r() });
    }
    CAMPO = { n: n, semilla: semilla, lista: lista };
    return lista;
  }
  // Posición de cada estrella ahora: devuelve [{ altura, azimut, brillo, fase, tono, este, sur, arriba }]
  function estrellas(foto, latitud, n, semilla) {
    var L = campo(n || 700, semilla || 33);
    return L.map(function (s) {
      var p = altAz(s.dec, foto.anguloSideral - s.ra, latitud);
      return { altura: p.altura, azimut: p.azimut, brillo: s.brillo, fase: s.fase, tono: s.tono, este: p.hacia.este, sur: p.hacia.sur, arriba: p.hacia.arriba };
    });
  }
  // Oscuridad "efectiva" para las estrellas: la luna llena alta aclara el cielo y esconde las tenues
  function oscuridadConLuna(oscuridad, luna) {
    if (!luna || luna.altura <= 0) return oscuridad;
    return oscuridad * (1 - 0.45 * luna.fraccion * Math.min(1, luna.altura / 20));
  }

  M.Luna = { posicion: posicionLuna, anguloLuz: anguloLuz, dibujar: dibujarLuna };
  M.Estrellas = { posiciones: estrellas, campo: campo, altAz: altAz, oscuridadConLuna: oscuridadConLuna };
})(typeof window !== "undefined" ? window : globalThis);

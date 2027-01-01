/* =========================================================
 *  Salida · Mundo — Escena3D: la MISMA ciudad del mapa, en 3D real
 *
 *  Construye una sola vez, con los datos del juego (edificios, calles,
 *  canal, plaza, torre del reloj), un modelo 3D de la ciudad. Luz, cielo,
 *  figuras y cámara vienen del kit común (kit3d.js); las cámaras, de
 *  camaras3d.js.
 *
 *  Términos:
 *   - Malla (mesh): una forma 3D hecha de triángulos con un material.
 *   - Geometrías fusionadas: miles de cajas unidas en UNA malla, para que la
 *     tarjeta gráfica las dibuje de una vez (clave para que el celular vaya fluido).
 *   - Sombreado "toon" de 3 tonos: cada cara se pinta con luz, base o sombra
 *     según hacia dónde mira respecto del sol (el estilo de cómic pintado).
 *   - Casco invertido (contorno): una copia un poco más grande de la forma,
 *     pintada oscura y vista por dentro; asoma solo en el borde → contorno de cómic.
 *
 *  Coordenadas: el mapa es (x, y) visto desde arriba, x = este, y = sur.
 *  En 3D: X = x del mapa, Z = y del mapa, Y = altura.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var PISO = 12;                      // alto de un piso (1 unidad ≈ 25 cm; la calle mide 40 = 10 m)
  var VEREDA = 0.8;

  // ── Paletas de los dos entornos (el jugador y el guía ven la misma ciudad con otra luz) ──
  M.PALETA_JUGADOR = {
    suelo: "#6A5E52", calle: "#A39580", vereda: "#C2B49C", agua: "#3F7FA6", muroCanal: "#8E8472", puente: "#B9B0A0",
    plaza: "#8FA05A", callejon: "#3A2A30", ventana: "#3C4A58", ventanaNoche: "#FFD27A", puerta: "#4A2E1E", farolPoste: "#2B2B33", farol: "#E9DCC0",
    tronco: "#6B4423", copa: "#5E8C3A", pasto: "#6F9A3E", torre: "#8A6A4A", techoTorre: "#5E8C7A", esfera: "#F3E9D2",
    muro: function (b) { return b.wall; }, techo: function (b) { return b.roof; }, contorno: "#1B1410", tinte: null, ambiente: 0.12
  };
  M.PALETA_GUIA = {
    suelo: "#161A36", calle: "#22274A", vereda: "#2C3258", agua: "#1E3A5A", muroCanal: "#2A3050", puente: "#33405E",
    plaza: "#1F4A3E", callejon: "#2A1630", ventana: "#2A3A6A", ventanaNoche: "#8FE8F0", puerta: "#151830", farolPoste: "#151830", farol: "#5FE0E6",
    estacion: 0.45,   // el entorno del guía muestra la estación más tenue (su paleta es propia)
    pasto: "#2A6050", luciernaga: "#8FE8F0",
    tronco: "#2A2440", copa: "#1F4A3E", torre: "#33405E", techoTorre: "#2A4A5E", esfera: "#BFF4F6",
    muro: function (b, HOUSE_C, TYPE_C) { return b.type === "casa" ? HOUSE_C[b.hue] : (TYPE_C[b.type] || "#3A3F70"); },
    techo: function (b) { return "#2A3060"; }, contorno: "#05060F", tinte: "rgba(30,40,120,.14)", ambiente: 1.1   // el guía ve aunque sea de noche
  };

  function crear(THREE, mundo, paleta) {
    var K = M.Kit3D.crear(THREE, paleta, { niebla: [380, 1900] });
    var Lote = K.Lote, escena = K.escena, rampa = K.rampa;
    var matCiudad = K.mat.base, matVentanas = K.mat.ventanas, matFaroles = K.mat.faroles, matCasco = K.mat.casco;
    var W = mundo.W, H = mundo.H, T = mundo.T, CY = mundo.CANAL_Y;

    // ── La ciudad (estática: se arma una vez) ──
    (function construirCiudad() {
      var L = new Lote(), V = new Lote(), F = new Lote();
      // El canal ocupa la mitad sur de su fila; la mitad norte es vereda (por ahí caminan los vecinos y el jugador, como en 2D)
      var zc0 = CY + 8, zc1 = CY + T / 2 - 4;   // el suelo se corta donde va el agua (antes la tapaba)
      L.caja(-400, -4, -400, W + 800, 4, zc0 + 400, paleta.suelo); L.caja(-400, -4, zc1, W + 800, 4, H + 400 - zc1, paleta.suelo);
      L.caja(-400, -4, zc0, 400, 4, zc1 - zc0, paleta.suelo); L.caja(W, -4, zc0, 400, 4, zc1 - zc0, paleta.suelo);   // fuera de la ciudad el canal no sigue
      mundo.VX.forEach(function (x) { L.caja(x - T / 2, 0, 0, T, 0.2, H, paleta.calle); });
      mundo.HY.forEach(function (y) { if (Math.abs(y - CY) > 1) L.caja(0, 0, y - T / 2, W, 0.21, T, paleta.calle); });
      // canal con muros de piedra y puentes
      L.caja(0, 0, CY - T / 2, W, 0.21, zc0 - 2 - (CY - T / 2), paleta.calle);   // la vereda del canal
      L.caja(0, -3.5, zc0, W, 2.4, zc1 - zc0, paleta.agua);
      K.agua({ x: 0, z: zc0, w: W, d: zc1 - zc0, y: -1.1 }, { color: paleta.agua, orilla: paleta.muroCanal, bordes: [zc0, zc1], ancho: 2.2 });   // reflejos del canal
      var mojado = [{ x: 0, z: 0, w: W, d: zc0 - 2, y: 0.21 }, { x: 0, z: CY + T / 2, w: W, d: H - CY - T / 2, y: 0.21 }];        // calles y vereda del canal (el agua queda fuera)
      L.caja(0, -3.5, zc0 - 2, W, 3.9, 2, paleta.muroCanal, 0.6); L.caja(0, -3.5, CY + T / 2 - 4, W, 3.7, 4, paleta.muroCanal, 0.6);
      mundo.VX.forEach(function (x) {
        L.caja(x - T / 2 - 4, 0, CY - T / 2, T + 8, 0.7, T, paleta.puente, 0.6);
        L.caja(x - T / 2 - 4, 0.7, CY - T / 2, 1.6, 3.2, T, paleta.puente, 0.5); L.caja(x + T / 2 + 2.4, 0.7, CY - T / 2, 1.6, 3.2, T, paleta.puente, 0.5);
      });
      // veredas de cada manzana
      for (var by = 0; by < mundo.HY.length - 1; by++) for (var bx = 0; bx < mundo.VX.length - 1; bx++) {
        var x0 = mundo.VX[bx] + T / 2, z0 = mundo.HY[by] + T / 2, x1 = mundo.VX[bx + 1] - T / 2, z1 = mundo.HY[by + 1] - T / 2;
        var tipo = (mundo.PLAZA.x >= x0 - 1 && mundo.PLAZA.x <= x1 && mundo.PLAZA.y >= z0 - 1 && mundo.PLAZA.y <= z1) ? "plaza" : (mundo.CALLE.x >= x0 - 1 && mundo.CALLE.x <= x1 && mundo.CALLE.y >= z0 - 1 && mundo.CALLE.y <= z1) ? "callejon" : "";
        mojado.push({ x: x0, z: z0, w: x1 - x0, d: z1 - z0, y: VEREDA });
        L.caja(x0, 0, z0, x1 - x0, VEREDA, z1 - z0, tipo === "plaza" ? paleta.plaza : tipo === "callejon" ? paleta.callejon : paleta.vereda, 0.5);
      }
      // edificios: muros, techo, ventanas, puerta, chimeneas
      mundo.B.forEach(function (b) {
        if (!b.floors) return;
        var alto = b.floors * PISO, muro = paleta.muro(b, mundo.HOUSE_C, mundo.TYPE_C), techo = paleta.techo(b), base = VEREDA;
        L.caja(b.x, base, b.y, b.w, alto, b.h, muro, 1.1);
        if (/casa|colegio|hospital|comercio/.test(b.type)) L.piramide(b.x + b.w / 2, base + alto, b.y + b.h / 2, b.w + 3, Math.min(b.w, b.h) * 0.4, b.h + 3, techo, 1.1);
        else { L.caja(b.x - 1, base + alto, b.y - 1, b.w + 2, 1.6, b.h + 2, techo, 0.8); L.caja(b.x + 2, base + alto + 1.6, b.y + 2, b.w - 4, 2.2, b.h - 4, techo); }
        for (var fl = 0; fl < b.floors; fl++) {
          var yv = base + fl * PISO + 4.2;
          var nx = Math.max(1, Math.floor(b.w / 14)), nz = Math.max(1, Math.floor(b.h / 14)), k;
          for (k = 0; k < nx; k++) { var vx = b.x + (k + 0.5) * b.w / nx - 2; V.caja(vx, yv, b.y - 0.4, 4, 5, 0.5, paleta.ventana); V.caja(vx, yv, b.y + b.h - 0.1, 4, 5, 0.5, paleta.ventana); }
          for (k = 0; k < nz; k++) { var vz = b.y + (k + 0.5) * b.h / nz - 2; V.caja(b.x - 0.4, yv, vz, 0.5, 5, 4, paleta.ventana); V.caja(b.x + b.w - 0.1, yv, vz, 0.5, 5, 4, paleta.ventana); }
        }
        if (b.door) { var norte = Math.abs(b.door.y - b.y) < Math.abs(b.door.y - (b.y + b.h)); L.caja(b.door.x - 3, base, norte ? b.y - 0.6 : b.y + b.h - 0.2, 6, 9, 0.8, paleta.puerta, 0.4); }
        for (var ch = 0; ch < (b.chim || 0); ch++) L.caja(b.x + b.w * (0.3 + ch * 0.2), base + alto, b.y + b.h * 0.35, 3, 10, 3, "#5A2A1A", 0.5);
      });
      // torre del reloj en la plaza
      var C = mundo.CLOCK, ta = C.floors * PISO;
      L.caja(C.x, VEREDA, C.y, C.w, ta, C.h, paleta.torre, 1.2);
      L.piramide(C.x + C.w / 2, VEREDA + ta, C.y + C.h / 2, C.w + 6, 46, C.h + 6, paleta.techoTorre, 1.2);
      // árboles de la plaza (fuera de la torre)
      var P = mundo.PLAZA, copas = [], halosFarol = [];
      for (var ax = P.x + 24; ax < P.x + P.w - 10; ax += 48) for (var az = P.y + 22; az < P.y + P.h - 10; az += 44) {
        if (ax > C.x - 20 && ax < C.x + C.w + 20 && az > C.y - 20 && az < C.y + C.h + 20) continue;
        L.tronco(ax, VEREDA, az, 0.8, 1.25, 10, paleta.tronco, 7); copas.push({ x: ax, y: VEREDA + 13, z: az, r: 6.5, suelo: VEREDA });
      }
      // pasto de la plaza (fase 7): matas al azar, fijas, sin pisar la torre
      var pasto = [], rp = 4242; function rnd() { rp = (rp * 16807) % 2147483647; return rp / 2147483647; }
      for (var ip = 0; ip < 1400; ip++) {
        var px = P.x + 4 + rnd() * (P.w - 8), pz = P.y + 4 + rnd() * (P.h - 8);
        if (px > C.x - 6 && px < C.x + C.w + 6 && pz > C.y - 6 && pz < C.y + C.h + 6) continue;
        pasto.push([px, VEREDA, pz]);
      }
      K.pasto(pasto, { color: paleta.pasto || "#5E8C3A", alto: 1.8 });
      // luciérnagas sobre la plaza: noches de primavera y verano
      var luc = []; for (ip = 0; ip < 60; ip++) luc.push([P.x + rnd() * P.w, VEREDA + 2 + rnd() * 6, P.y + rnd() * P.h]);
      K.luces(luc, { color: paleta.luciernaga || "#DFFF8A", tam: 1.4, vuelan: true, brillo: function (E) { return E ? 0.15 + 0.85 * (E.pesos.verano + E.pesos.primavera * 0.7) : 1; } });
      // faroles en las esquinas
      mundo.VX.forEach(function (x) { mundo.HY.forEach(function (y) {
        if (Math.abs(y - CY) < 1) return;
        L.caja(x - T / 2 - 3, VEREDA, y - T / 2 - 3, 1, 17, 1, paleta.farolPoste, 0.4);
        F.caja(x - T / 2 - 4.5, VEREDA + 17, y - T / 2 - 4.5, 4, 3.4, 4, paleta.farol, 0.5); halosFarol.push([x - T / 2 - 2.5, VEREDA + 18.7, y - T / 2 - 2.5]);
      }); });
      K.luces(halosFarol, { color: paleta.ventanaNoche || "#FFD27A", tam: 34 });   // halo de cada farol (se nota más cuanto más oscuro)
      var ciudad = L.malla(matCiudad), casco = L.casco(matCasco), vent = V.malla(matVentanas), far = F.malla(matFaroles), farC = F.casco(matCasco);
      ciudad.castShadow = ciudad.receiveShadow = true; vent.receiveShadow = true; far.castShadow = true;
      escena.add(ciudad, casco, vent, far, farC);
      K.mojado(mojado);   // suelo mojado: calles y veredas
      K.copas(copas, { base: paleta.copa, tronco: paleta.tronco, fuerza: paleta.estacion == null ? 1 : paleta.estacion });   // copas según la estación
    })();

    // Agujas del reloj (se mueven con la hora)
    var agujas = [];
    (function reloj() {
      var C = mundo.CLOCK, cy = VEREDA + C.floors * PISO - 14, cx = C.x + C.w / 2, cz = C.y + C.h / 2;
      var matE = new THREE.MeshToonMaterial({ color: paleta.esfera, gradientMap: rampa }), matA = new THREE.MeshBasicMaterial({ color: paleta.contorno });
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (d) {
        var g = new THREE.Group(); g.position.set(cx + d[0] * (C.w / 2 + 0.6), cy, cz + d[1] * (C.h / 2 + 0.6)); g.rotation.y = Math.atan2(d[0], d[1]);
        var esf = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 1, 24), matE); esf.rotation.x = Math.PI / 2; g.add(esf);
        var aro = new THREE.Mesh(new THREE.TorusGeometry(11, 0.9, 6, 24), matA); g.add(aro);
        var hh = new THREE.Group(), mm = new THREE.Group();
        var h1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.5, 0.6), matA); h1.position.y = 3; hh.add(h1);
        var m1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9.5, 0.6), matA); m1.position.y = 4.4; mm.add(m1);
        hh.position.z = mm.position.z = 0.8; g.add(hh, mm); agujas.push({ h: hh, m: mm }); escena.add(g);
      });
    })();

    // Las agujas del reloj se mueven con la hora (el kit avisa cuando cambia la luz)
    K.alLuz.push(function (posSol, foto) {
      var hh = foto.minutoDelDia / 60;
      agujas.forEach(function (a) { a.h.rotation.z = -((hh % 12) / 12) * Math.PI * 2; a.m.rotation.z = -((foto.minutoDelDia % 60) / 60) * Math.PI * 2; });
    });
    return K;
  }

  M.Escena3D = { crear: crear, PISO: PISO, VEREDA: VEREDA };
})(typeof window !== "undefined" ? window : globalThis);

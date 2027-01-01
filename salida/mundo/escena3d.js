/* =========================================================
 *  Salida · Mundo — Escena3D: la MISMA ciudad del mapa, en 3D real
 *
 *  Construye una sola vez, con los datos del juego (edificios, calles,
 *  canal, plaza, torre del reloj), un modelo 3D de la ciudad y lo dibuja
 *  con la cámara que se le pida (ver camaras3d.js).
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
    tronco: "#6B4423", copa: "#5E8C3A", torre: "#8A6A4A", techoTorre: "#5E8C7A", esfera: "#F3E9D2",
    muro: function (b) { return b.wall; }, techo: function (b) { return b.roof; }, contorno: "#1B1410", tinte: null, ambiente: 0.12
  };
  M.PALETA_GUIA = {
    suelo: "#161A36", calle: "#22274A", vereda: "#2C3258", agua: "#1E3A5A", muroCanal: "#2A3050", puente: "#33405E",
    plaza: "#1F4A3E", callejon: "#2A1630", ventana: "#2A3A6A", ventanaNoche: "#8FE8F0", puerta: "#151830", farolPoste: "#151830", farol: "#5FE0E6",
    tronco: "#2A2440", copa: "#1F4A3E", torre: "#33405E", techoTorre: "#2A4A5E", esfera: "#BFF4F6",
    muro: function (b, HOUSE_C, TYPE_C) { return b.type === "casa" ? HOUSE_C[b.hue] : (TYPE_C[b.type] || "#3A3F70"); },
    techo: function (b) { return "#2A3060"; }, contorno: "#05060F", tinte: "rgba(30,40,120,.14)", ambiente: 1.1   // el guía ve aunque sea de noche
  };

  // ── Colores del cielo y de la luz según la altura del sol (interpolación continua, sin saltos) ──
  var CIELO = [ // [altura del sol, cénit, horizonte]
    [-18, "#05060F", "#0A0C1E"], [-12, "#0B1030", "#1E1838"], [-6, "#1E2456", "#5A3A70"], [0, "#3A3F86", "#E07A6A"],
    [6, "#4F74C2", "#F4B27A"], [15, "#4A8FD8", "#CFE3F2"], [35, "#3E86D6", "#BFE0F5"]
  ];
  var LUZ = [ // [altura, color de la luz directa, intensidad directa, intensidad del cielo]
    [-18, "#3A4A8A", 0, 0.75], [-6, "#5A5AA0", 0, 0.9], [0, "#FF7A3A", 0, 1.0], [4, "#FF9A50", 0.9, 1.0],
    [10, "#FFC680", 1.7, 1.0], [25, "#FFF0D8", 2.3, 1.15], [60, "#FFFFFF", 2.6, 1.2]
  ];

  function crear(THREE, mundo, paleta) {
    var col = new THREE.Color();
    function lerpTabla(tabla, alt, i) {
      if (alt <= tabla[0][0]) return tabla[0][i];
      for (var k = 1; k < tabla.length; k++) if (alt <= tabla[k][0]) {
        var a = tabla[k - 1], b = tabla[k], f = (alt - a[0]) / (b[0] - a[0]);
        if (typeof a[i] === "number") return a[i] + (b[i] - a[i]) * f;
        return new THREE.Color(a[i]).lerp(new THREE.Color(b[i]), f);
      }
      return tabla[tabla.length - 1][i];
    }
    function colorDe(x) { return x instanceof THREE.Color ? x : new THREE.Color(x); }

    // Rampa de 3 tonos: sombra, base, luz
    var rampa = new THREE.DataTexture(new Uint8Array([90, 175, 255]), 3, 1, THREE.RedFormat);
    rampa.minFilter = rampa.magFilter = THREE.NearestFilter; rampa.needsUpdate = true;

    // ── Fábrica de geometrías con color por vértice ──
    function pintar(g, c) {
      col.set(c); var n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
      g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g;
    }
    function Lote() { this.g = []; this.h = []; }
    Lote.prototype.caja = function (x, y, z, sx, sy, sz, c, casco) {   // x,z: esquina en el mapa; y: base
      var g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x + sx / 2, y + sy / 2, z + sz / 2); this.g.push(pintar(g, c));
      if (casco) { var h = new THREE.BoxGeometry(sx + casco, sy + casco, sz + casco); h.translate(x + sx / 2, y + sy / 2, z + sz / 2); this.h.push(h); }
    };
    Lote.prototype.piramide = function (cx, y, cz, sx, alto, sz, c, casco) {
      var g = new THREE.ConeGeometry(1, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(sx / 1.414, alto, sz / 1.414); g.translate(cx, y + alto / 2, cz); this.g.push(pintar(g, c));
      if (casco) { var h = new THREE.ConeGeometry(1, 1, 4, 1); h.rotateY(Math.PI / 4); h.scale((sx + casco) / 1.414, alto + casco, (sz + casco) / 1.414); h.translate(cx, y + alto / 2 - casco * 0.2, cz); this.h.push(h); }
    };
    Lote.prototype.esfera = function (cx, cy, cz, r, c, casco) {
      var g = new THREE.SphereGeometry(r, 8, 6); g.translate(cx, cy, cz); this.g.push(pintar(g, c));
      if (casco) { var h = new THREE.SphereGeometry(r + casco, 8, 6); h.translate(cx, cy, cz); this.h.push(h); }
    };
    Lote.prototype.malla = function (mat) { return this.g.length ? new THREE.Mesh(THREE.mergeGeometries(this.g), mat) : new THREE.Group(); };
    Lote.prototype.casco = function (mat) { return this.h.length ? new THREE.Mesh(THREE.mergeGeometries(this.h), mat) : new THREE.Group(); };

    var matCiudad = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa });
    var matVentanas = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa, emissive: new THREE.Color(paleta.ventanaNoche), emissiveIntensity: 0 });
    var matFaroles = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa, emissive: new THREE.Color(paleta.ventanaNoche), emissiveIntensity: 0 });
    var matCasco = new THREE.MeshBasicMaterial({ color: paleta.contorno, side: THREE.BackSide });

    var escena = new THREE.Scene();
    var W = mundo.W, H = mundo.H, T = mundo.T, CY = mundo.CANAL_Y;

    // ── La ciudad (estática: se arma una vez) ──
    (function construirCiudad() {
      var L = new Lote(), V = new Lote(), F = new Lote();
      L.caja(-400, -4, -400, W + 800, 4, H + 800, paleta.suelo);
      mundo.VX.forEach(function (x) { L.caja(x - T / 2, 0, 0, T, 0.2, H, paleta.calle); });
      mundo.HY.forEach(function (y) { if (Math.abs(y - CY) > 1) L.caja(0, 0, y - T / 2, W, 0.21, T, paleta.calle); });
      // canal con muros de piedra y puentes
      L.caja(0, -3.5, CY - T / 2 + 4, W, 2.4, T - 8, paleta.agua);
      L.caja(0, -3.5, CY - T / 2, W, 3.7, 4, paleta.muroCanal, 0.6); L.caja(0, -3.5, CY + T / 2 - 4, W, 3.7, 4, paleta.muroCanal, 0.6);
      mundo.VX.forEach(function (x) {
        L.caja(x - T / 2 - 4, 0, CY - T / 2, T + 8, 0.7, T, paleta.puente, 0.6);
        L.caja(x - T / 2 - 4, 0.7, CY - T / 2, 1.6, 3.2, T, paleta.puente, 0.5); L.caja(x + T / 2 + 2.4, 0.7, CY - T / 2, 1.6, 3.2, T, paleta.puente, 0.5);
      });
      // veredas de cada manzana
      for (var by = 0; by < mundo.HY.length - 1; by++) for (var bx = 0; bx < mundo.VX.length - 1; bx++) {
        var x0 = mundo.VX[bx] + T / 2, z0 = mundo.HY[by] + T / 2, x1 = mundo.VX[bx + 1] - T / 2, z1 = mundo.HY[by + 1] - T / 2;
        var tipo = (mundo.PLAZA.x >= x0 - 1 && mundo.PLAZA.x <= x1 && mundo.PLAZA.y >= z0 - 1 && mundo.PLAZA.y <= z1) ? "plaza" : (mundo.CALLE.x >= x0 - 1 && mundo.CALLE.x <= x1 && mundo.CALLE.y >= z0 - 1 && mundo.CALLE.y <= z1) ? "callejon" : "";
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
      var P = mundo.PLAZA;
      for (var ax = P.x + 24; ax < P.x + P.w - 10; ax += 48) for (var az = P.y + 22; az < P.y + P.h - 10; az += 44) {
        if (ax > C.x - 20 && ax < C.x + C.w + 20 && az > C.y - 20 && az < C.y + C.h + 20) continue;
        L.caja(ax - 1, VEREDA, az - 1, 2, 9, 2, paleta.tronco, 0.5); L.esfera(ax, VEREDA + 13, az, 6.5, paleta.copa, 0.7);
      }
      // faroles en las esquinas
      mundo.VX.forEach(function (x) { mundo.HY.forEach(function (y) {
        if (Math.abs(y - CY) < 1) return;
        L.caja(x - T / 2 - 3, VEREDA, y - T / 2 - 3, 1, 17, 1, paleta.farolPoste, 0.4);
        F.caja(x - T / 2 - 4.5, VEREDA + 17, y - T / 2 - 4.5, 4, 3.4, 4, paleta.farol, 0.5);
      }); });
      var ciudad = L.malla(matCiudad), casco = L.casco(matCasco), vent = V.malla(matVentanas), far = F.malla(matFaroles), farC = F.casco(matCasco);
      ciudad.castShadow = ciudad.receiveShadow = true; vent.receiveShadow = true; far.castShadow = true;
      escena.add(ciudad, casco, vent, far, farC);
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

    // ── Cielo: cúpula con degradado (cénit → horizonte) que acompaña a la cámara ──
    var matCielo = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { cenit: { value: new THREE.Color("#4A8FD8") }, horizonte: { value: new THREE.Color("#CFE3F2") } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 cenit; uniform vec3 horizonte; varying vec3 vP; void main(){ float h = clamp(vP.y, -0.2, 1.0); float k = pow(max(h,0.0), 0.55); gl_FragColor = vec4(mix(horizonte, cenit, k), 1.0); }"
    });
    var cupula = new THREE.Mesh(new THREE.SphereGeometry(3000, 24, 12), matCielo); cupula.renderOrder = -1; cupula.frustumCulled = false; escena.add(cupula);
    var discoSol = (function () {
      var cv = document.createElement("canvas"); cv.width = cv.height = 128; var c = cv.getContext("2d"), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "rgba(255,255,240,1)"); g.addColorStop(0.28, "rgba(255,245,200,1)"); g.addColorStop(0.34, "rgba(255,220,150,.55)"); g.addColorStop(1, "rgba(255,200,120,0)");
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, fog: false, transparent: true }));
      s.scale.set(420, 420, 1); s.renderOrder = 0; escena.add(s); return s;
    })();

    escena.fog = new THREE.Fog(0xCFE3F2, 380, 1900);    // perspectiva atmosférica: lo lejano se aclara hacia el color del horizonte
    var cielo = new THREE.HemisphereLight(0xCFE3F2, 0x6A5E52, 1.0); escena.add(cielo);
    escena.add(new THREE.AmbientLight(0x8FA8FF, paleta.ambiente || 0));
    var sol = new THREE.DirectionalLight(0xFFFFFF, 2.2);
    sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); sol.shadow.bias = -0.0008; sol.shadow.normalBias = 0.6;
    var sc = sol.shadow.camera; sc.left = -170; sc.right = 170; sc.top = 170; sc.bottom = -170; sc.near = 10; sc.far = 1400;
    escena.add(sol, sol.target);
    var haciaSol = new THREE.Vector3(0, 1, 0), nocheK = 0;

    // ── Figuras (personas): piernas y brazos que se mueven, contorno por casco invertido ──
    var matFig = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa });
    var matFant = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa, transparent: true, opacity: 0.78 });
    function matContorno(c, grosor) {
      var m = new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide });
      m.onBeforeCompile = function (s) { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normal * " + grosor.toFixed(3) + ";"); };
      return m;
    }
    var matFigC = matContorno(paleta.contorno, 0.17), matFantC = matContorno("#1F5F99", 0.17);
    function geo(lista) { return THREE.mergeGeometries(lista); }
    function cap(r, l, c, x, y, z) { var g = new THREE.CapsuleGeometry(r, l, 3, 8); g.translate(x || 0, y || 0, z || 0); return pintar(g, c); }
    function esf(r, c, x, y, z, sx, sy, sz) { var g = new THREE.SphereGeometry(r, 10, 8); g.scale(sx || 1, sy || 1, sz || 1); g.translate(x || 0, y || 0, z || 0); return pintar(g, c); }
    function cil(rt, rb, h, c, x, y, z) { var g = new THREE.CylinderGeometry(rt, rb, h, 10); g.translate(x || 0, y || 0, z || 0); return pintar(g, c); }
    function colores(Lk, fantasma) {
      if (fantasma) return { piel: "#7DB3E8", camisa: "#5E95D6", pant: "#4B3B2C", pelo: "#5A9BE0", zapato: "#5B3A1E", gafas: true };
      return { piel: Lk.skin || "#E0AC7E", camisa: Lk.police ? "#24345E" : (Lk.shirt || "#3A3A44"), pant: Lk.police ? "#1C2848" : (Lk.pants || "#2B2B33"), pelo: Lk.hair || "#1E1A18", zapato: "#2B2B33", gafas: !!Lk.goggles };
    }
    // Modelo: mira hacia +X, pies en y = 0, ~7,6 unidades de alto (adulto)
    function Figura() {
      this.g = new THREE.Group(); this.partes = []; this.id = null; this.firma = ""; this.px = null; this.pz = null; this.rumbo = 0; this.fase = 0;
      escena.add(this.g);
    }
    Figura.prototype.vestir = function (Lk, fantasma) {
      var firma = JSON.stringify([Lk.skin, Lk.shirt, Lk.pants, Lk.hair, Lk.hat, Lk.police, Lk.hood, Lk.goggles, Lk.vest, !!fantasma]);
      if (firma === this.firma) return; this.firma = firma;
      while (this.g.children.length) { var ch = this.g.children.pop(); if (ch.geometry) ch.geometry.dispose(); }
      var c = colores(Lk, fantasma), mat = fantasma ? matFant : matFig, matC = fantasma ? matFantC : matFigC, g = this.g;
      function parte(geom, x, y, z) {
        var m = new THREE.Mesh(geom, mat), h = new THREE.Mesh(geom, matC); m.castShadow = true;
        var piv = new THREE.Group(); piv.position.set(x, y, z); piv.add(m, h); g.add(piv); return piv;
      }
      var cuerpo = [cap(1.1, 1.3, c.camisa, 0, 4.75, 0), cil(0.45, 0.5, 0.9, c.piel, 0, 6.3, 0), esf(1.05, c.piel, 0.05, 7.25, 0),
        esf(0.16, "#1B1410", 0.95, 7.45, 0.36), esf(0.16, "#1B1410", 0.95, 7.45, -0.36), esf(0.2, c.piel, 1.1, 7.15, 0)];
      if (Lk.hood && !fantasma) cuerpo.push(esf(1.25, c.camisa, -0.2, 7.4, 0, 1, 1.05, 1.05));
      else cuerpo.push(esf(1.12, c.pelo, -0.18, 7.55, 0, 1, 0.8, 1.02));
      if (Lk.vest && !fantasma) cuerpo.push(cap(1.14, 0.9, Lk.vest, -0.05, 4.9, 0));
      if (Lk.police && !fantasma) cuerpo.push(cil(1.05, 1.1, 0.7, "#1C2848", 0, 8.3, 0), esf(0.2, "#F2C14E", 1.05, 5.4, 0.45));
      if (Lk.hat === "bombin" && !fantasma) cuerpo.push(cil(1.75, 1.75, 0.2, "#2B2B33", 0, 8.1, 0), esf(0.95, "#2B2B33", 0, 8.2, 0, 1, 0.75, 1));
      if (Lk.hat === "copa" && !fantasma) cuerpo.push(cil(1.75, 1.75, 0.2, "#2B2B33", 0, 8.1, 0), cil(0.95, 0.95, 2.2, "#2B2B33", 0, 9.3, 0), cil(0.97, 0.97, 0.4, "#8A3B2A", 0, 8.5, 0));
      if (c.gafas) cuerpo.push(cil(1.1, 1.1, 0.35, "#B87333", 0, 7.9, 0), esf(0.42, "#9FD8E0", 0.85, 7.95, 0.42), esf(0.42, "#9FD8E0", 0.85, 7.95, -0.42));
      if (fantasma) cuerpo.push(cap(0.5, 2.4, "#B87333", -1.3, 5, 0));      // el guía steampunk lleva un tanque de latón
      parte(geo(cuerpo), 0, 0, 0);
      var pierna = function () { return geo([cap(0.55, 2.0, c.pant, 0, -1.55, 0), esf(0.55, c.zapato, 0.35, -3.2, 0, 1.6, 0.6, 1)]); };
      var brazo = function () { return geo([cap(0.4, 1.9, c.camisa, 0, -1.3, 0), esf(0.42, c.piel, 0, -2.7, 0)]); };
      this.pi = parte(pierna(), 0, 3.4, 0.6); this.pd = parte(pierna(), 0, 3.4, -0.6);
      this.bi = parte(brazo(), 0, 6.0, 1.45); this.bd = parte(brazo(), 0, 6.0, -1.45);
    };
    Figura.prototype.poner = function (a, dt) {
      var x = a.x, z = a.y, mov = this.px == null ? 0 : Math.hypot(x - this.px, z - this.pz);
      if (a.rumbo != null) this.rumbo = a.rumbo;
      else if (mov > 0.02) { var r = Math.atan2(z - this.pz, x - this.px), d = r - this.rumbo; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; this.rumbo += d * Math.min(1, dt * 10); }
      this.fase = a.fase != null ? a.fase : this.fase + mov * 0.55;
      var anda = a.anda != null ? a.anda : mov > 0.02, sw = anda ? Math.sin(this.fase) * 0.6 : 0;
      this.pi.rotation.z = sw; this.pd.rotation.z = -sw; this.bi.rotation.z = -sw * 0.8; this.bd.rotation.z = sw * 0.8;
      this.g.position.set(x, (a.alto || 0) + VEREDA * (a.enVereda ? 1 : 0), z); this.g.rotation.y = -this.rumbo;
      var e = a.escala || 1; this.g.scale.set(e, e, e);
      this.px = x; this.pz = z; this.g.visible = true;
    };
    var figuras = {}, libres = [];

    // Extras: estrella del objetivo, escudo, aviso de peligro
    var estrella = new THREE.Mesh(new THREE.OctahedronGeometry(3.2), new THREE.MeshToonMaterial({ color: "#FFB547", gradientMap: rampa, emissive: new THREE.Color("#FFB547"), emissiveIntensity: 0.35 }));
    var estrellaC = new THREE.Mesh(estrella.geometry, matContorno(paleta.contorno, 0.25)); estrella.add(estrellaC); estrella.visible = false; escena.add(estrella);
    var escudo = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), new THREE.MeshBasicMaterial({ color: "#5FE0E6", transparent: true, opacity: 0.22, depthWrite: false })); escudo.visible = false; escena.add(escudo);
    var aviso = (function () {
      var cv = document.createElement("canvas"); cv.width = 64; cv.height = 96; var c = cv.getContext("2d");
      c.font = "900 84px Unbounded, sans-serif"; c.textAlign = "center"; c.lineWidth = 10; c.strokeStyle = "#1B1410"; c.strokeText("!", 32, 82); c.fillStyle = "#C8302C"; c.fillText("!", 32, 82);
      return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true });
    })();
    var avisos = [];

    var camara = new THREE.PerspectiveCamera(55, 1, 0.5, 5000);

    return {
      escena: escena,
      // Luz y cielo desde la posición del sol (se llama solo cuando el reloj avanzó lo suficiente)
      ponerLuz: function (posSol, foto) {
        var alt = posSol.altura;
        var cen = colorDe(lerpTabla(CIELO, alt, 1)), hor = colorDe(lerpTabla(CIELO, alt, 2));
        matCielo.uniforms.cenit.value.copy(cen); matCielo.uniforms.horizonte.value.copy(hor);
        escena.fog.color.copy(hor);
        sol.color.copy(colorDe(lerpTabla(LUZ, alt, 1))); sol.intensity = lerpTabla(LUZ, alt, 2);
        cielo.color.copy(cen).lerp(hor, 0.35); cielo.groundColor.set(paleta.suelo).multiplyScalar(0.8); cielo.intensity = lerpTabla(LUZ, alt, 3);
        haciaSol.set(posSol.hacia.este, posSol.hacia.arriba, posSol.hacia.sur).normalize();
        nocheK = Math.max(0, Math.min(1, (2 - alt) / 10));
        matVentanas.emissiveIntensity = nocheK * 0.9; matFaroles.emissiveIntensity = nocheK * 1.4;
        discoSol.visible = alt > -3; discoSol.material.color.copy(sol.color).lerp(new THREE.Color("#FFFFFF"), 0.4);
        var hh = foto.minutoDelDia / 60;
        agujas.forEach(function (a) { a.h.rotation.z = -((hh % 12) / 12) * Math.PI * 2; a.m.rotation.z = -((foto.minutoDelDia % 60) / 60) * Math.PI * 2; });
      },
      // Actores visibles en ESTE entorno (el juego ya filtró quién puede verse)
      ponerActores: function (lista, dt) {
        var vivos = {};
        lista.forEach(function (a) {
          var f = figuras[a.id]; if (!f) { f = figuras[a.id] = libres.pop() || new Figura(); f.px = null; }
          f.id = a.id; f.vestir(a.L, a.fantasma); f.poner(a, dt); vivos[a.id] = f;
        });
        Object.keys(figuras).forEach(function (id) { if (!vivos[id]) { var f = figuras[id]; f.g.visible = false; delete figuras[id]; libres.push(f); } });
        avisos.forEach(function (s) { s.visible = false; }); var na = 0;
        lista.forEach(function (a) { if (!a.amenaza) return; var s = avisos[na] || (avisos[na] = new THREE.Sprite(aviso)); if (!s.parent) escena.add(s); s.scale.set(3.4, 5.1, 1); s.position.set(a.x, 12.5, a.y); s.visible = true; na++; });
      },
      ponerExtras: function (o) {
        estrella.visible = !!o.objetivo;
        if (o.objetivo) { estrella.position.set(o.objetivo.x, 16 + Math.sin(o.t * 3) * 1.5, o.objetivo.y); estrella.rotation.y = o.t * 1.6; }
        escudo.visible = !!o.escudo; if (o.escudo) escudo.position.set(o.escudo.x, 4.5, o.escudo.y);
      },
      // Dibuja con la cámara pedida en el renderizador compartido (viewport de w×h píxeles)
      dibujar: function (renderer, cam, w, h) {
        camara.fov = cam.fov || 55; camara.aspect = w / h; camara.updateProjectionMatrix();
        camara.position.set(cam.pos[0], cam.pos[1], cam.pos[2]); camara.lookAt(cam.mira[0], cam.mira[1], cam.mira[2]);
        cupula.position.copy(camara.position);
        discoSol.position.copy(camara.position).addScaledVector(haciaSol, 2400);
        // la sombra sigue a lo que se mira: cubre ~340 unidades alrededor
        var fx = cam.mira[0], fz = cam.mira[2];
        sol.target.position.set(fx, 0, fz); sol.position.set(fx + haciaSol.x * 700, haciaSol.y * 700, fz + haciaSol.z * 700);
        sol.castShadow = haciaSol.y > 0.02;
        renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setScissorTest(true);
        // primer plano: quien se cruce entre la cámara y el personaje se oculta solo en esta toma
        var ocultos = [];
        if (cam.despejar && figuras.yo) {
          var dYo = camara.position.distanceTo(figuras.yo.g.position);
          Object.keys(figuras).forEach(function (id) { var f = figuras[id]; if (id !== "yo" && f.g.visible && camara.position.distanceTo(f.g.position) < dYo + 2) { f.g.visible = false; ocultos.push(f); } });
        }
        renderer.render(escena, camara);
        ocultos.forEach(function (f) { f.g.visible = true; });
      },
      tinte: paleta.tinte,
      noche: function () { return nocheK; }
    };
  }

  M.Escena3D = { crear: crear, PISO: PISO, VEREDA: VEREDA };
})(typeof window !== "undefined" ? window : globalThis);

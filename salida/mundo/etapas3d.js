/* =========================================================
 *  Salida · Mundo — Etapas3D: las etapas de arriba del Nivel 1, en 3D
 *
 *  Cada etapa se arma UNA vez (la primera vez que se mira en 3D) con los
 *  mismos datos que usa el juego, y luego solo se mueven las piezas vivas:
 *   libre    → Mundo libre: un camino de oeste a este por 6 regiones,
 *              con los 3 puntos del mundo, el arco-portal y 2 puertas.
 *   cielo    → Del Cielo al Infierno: el mismo tipo de camino, del Cielo
 *              alto (oeste) al Infierno profundo (este), con sus 4 puertas,
 *              luces y brasas. Cada región tiene su cielo propio.
 *   dios     → Nivel Dios: islas flotantes sobre un mar de nubes; se vuela.
 *   gobierno → La capital: salas con muros, guardias con su cono de visión,
 *              cámaras y drones.
 *
 *  Escala: 1 unidad del juego (píxel de esas etapas) = 0,1 unidad 3D, así una
 *  persona (7,6 unidades 3D) mide lo mismo que en la ciudad.
 *  En los caminos (libre, cielo) la profundidad del juego (−40..40) se abre
 *  a ±6 unidades: es el ancho del sendero.
 *
 *  Término: "malla instanciada" (InstancedMesh) = una sola forma dibujada
 *  muchas veces en distintos lugares de una sola vez (las 80 luces y brasas).
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var S = 0.1, PROF = 0.15;

  var PALETA = { contorno: "#1B1410", tinte: null, ambiente: 0.38, suelo: "#8A7A5A", ventanaNoche: "#FFD27A" };

  // Números al azar repetibles (el mismo mundo cada vez)
  function azar(semilla) {
    var a = semilla >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ── Estilo: pintado (Kit3D) o realista (KitReal, misma interfaz) ──
  //  En el realista, árboles, nubes y rocas se juntan y se arman al final (árboles de verdad
  //  instanciados, nubes de bruma con volumen, rocas irregulares). Nada cambia de lugar.
  var REAL = null;
  function kit(THREE, op) {
    var real = !!(M.usarRealista && M.usarRealista() && M.KitReal && M.Realista);
    REAL = real ? { arboles: [], nubes: [] } : null;
    if (real) op.estacion = false;   // las etapas no cambian con las estaciones (el bosque es dorado siempre)
    return (real ? M.KitReal : M.Kit3D).crear(THREE, PALETA, op);
  }
  function terminar(K) {
    if (!REAL) return K;
    var THREE = K.THREE;
    if (REAL.arboles.length) K.escena.add(M.Realista.bosque(REAL.arboles));
    if (REAL.nubes.length) K.escena.add(nubesReales(THREE, REAL.nubes));
    REAL = null; return K;
  }
  // Nube realista: varias "bocanadas" de bruma (sprites) con luz arriba y sombra abajo
  var texNube = null;
  function nubesReales(THREE, lista) {
    if (!texNube) {   // bruma: ruido fractal (fbm) recortado por una caída redonda → bordes deshilachados, luz arriba
      var N = 128, cv = document.createElement("canvas"); cv.width = cv.height = N; var c = cv.getContext("2d"), img = c.createImageData(N, N), X = M.Texturas;
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        var dx = (x - N / 2) / (N / 2), dy = (y - N * 0.55) / (N * 0.42), rr = Math.sqrt(dx * dx + dy * dy);
        var f = X ? X.fbm(x / N * 3, y / N * 3, 5, 3, 7) : 0.5, a = Math.max(0, Math.min(1, (1 - rr) * 1.6 + (f - 0.5) * 1.8 - 0.15));
        var luz = 0.78 + 0.22 * Math.max(0, Math.min(1, 1 - (y / N - 0.25) * 1.6)) + (f - 0.5) * 0.1, k = (y * N + x) * 4;
        img.data[k] = 255 * Math.min(1, luz); img.data[k + 1] = 255 * Math.min(1, luz); img.data[k + 2] = 255 * Math.min(1, luz * 1.04); img.data[k + 3] = 255 * a * a * 0.85;
      }
      c.putImageData(img, 0, 0); texNube = new THREE.CanvasTexture(cv); texNube.colorSpace = THREE.SRGBColorSpace;
    }
    var grupo = new THREE.Group(), mat = new THREE.SpriteMaterial({ map: texNube, transparent: true, depthWrite: false, color: "#FFFFFF", fog: true });
    lista.forEach(function (n, i) {
      var x = n[0], y = n[1], z = n[2], s = n[3];
      [[0, 0, 0, 1], [-1.1, -0.15, 0.3, 0.8], [1.2, -0.1, -0.2, 0.85], [0.3, 0.35, 0.1, 0.7], [-0.5, 0.1, -0.4, 0.75], [0.8, 0.2, 0.5, 0.6]].forEach(function (b, j) {
        var sp = new THREE.Sprite(mat); sp.position.set(x + b[0] * s, y + b[1] * s + s * 0.4, z + b[2] * s);
        var t = s * 3.2 * b[3]; sp.scale.set(t * 1.6, t, 1); grupo.add(sp);
      });
    });
    grupo.renderOrder = 3; return grupo;
  }

  // Promedia las normales de los vértices que están en el mismo lugar (superficie lisa sin unir la malla)
  function normalesSuaves(g) {
    var p = g.attributes.position, n = g.attributes.normal, suma = {}, k, i;
    function clave(i) { return Math.round(p.getX(i) * 1e3) + "," + Math.round(p.getY(i) * 1e3) + "," + Math.round(p.getZ(i) * 1e3); }
    for (i = 0; i < p.count; i++) { k = clave(i); var s = suma[k] || (suma[k] = [0, 0, 0]); s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); }
    for (i = 0; i < p.count; i++) { var v = suma[clave(i)], l = Math.hypot(v[0], v[1], v[2]) || 1; n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
    n.needsUpdate = true;
  }
  // ── Piezas de decorado reutilizables ──
  function arbol(L, x, z, tronco, copa, alto) {
    if (REAL) { REAL.arboles.push({ x: x, z: z, alto: alto / 4.2, semilla: Math.round(x * 3 + z * 7), tono: copa }); return; }
    L.tronco(x, 0, z, 0.6, 0.95, alto * 0.55, tronco, 7);
    L.esfera(x, alto * 0.72, z, alto * 0.36, copa, 0.5);
    L.esfera(x + alto * 0.18, alto * 0.56, z + 0.6, alto * 0.26, copa, 0.5);
  }
  function pino(L, x, z, alto) {
    if (REAL) { REAL.arboles.push({ x: x, z: z, alto: alto / 4.2, semilla: 1 + 3 * Math.round(x + z), tono: "#3A5A34" }); return; }   // especie alta y oscura
    L.tronco(x, 0, z, 0.5, 0.7, alto * 0.25, "#4A3220", 6);
    L.cono(x, alto * 0.2, z, alto * 0.3, alto * 0.8, "#2F5A3A", true, 7);
  }
  function cactus(L, x, z, alto) {
    var v = "#5E8C3A";
    L.cilindro(x, 0, z, 0.9, 1.0, alto, v, true, 8);
    L.caja(x + 0.6, alto * 0.38, z - 0.45, 1.6, 0.9, 0.9, v); L.cilindro(x + 2.0, alto * 0.38, z, 0.55, 0.55, alto * 0.34, v, true, 7);
    L.caja(x - 2.2, alto * 0.5, z - 0.45, 1.6, 0.9, 0.9, v); L.cilindro(x - 2.0, alto * 0.5, z, 0.5, 0.5, alto * 0.28, v, true, 7);
  }
  function roca(THREE, L, x, z, r, c) {
    var g = new THREE.DodecahedronGeometry(r, REAL ? 2 : 0);
    if (REAL) {   // roca irregular: cada vértice se empuja según un ruido que depende de su dirección
      var p = g.attributes.position, v = new THREE.Vector3();
      for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); var k = 1 + 0.22 * Math.sin(v.x * 2.1 + x) * Math.cos(v.y * 1.7 + z) + 0.1 * Math.sin(v.z * 4.3 + v.x * 3.1); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); }
      g.computeVertexNormals(); normalesSuaves(g);
      c = "#" + new THREE.Color(c).lerp(new THREE.Color("#7A6A58"), 0.45).multiplyScalar(0.78).getHexString();   // piedra: más cálida y menos clara
    }
    g.scale(1.3, 0.75, 1); g.translate(x, r * 0.35, z); L.forma(g, c, true);
  }
  function nube(L, x, y, z, s) {
    if (REAL) { REAL.nubes.push([x, y, z, s]); return; }
    L.esfera(x, y, z, s, "#FFFFFF", 0.5, 1.4, 0.75, 1);
    L.esfera(x - s * 1.1, y - s * 0.15, z + 0.3, s * 0.75, "#FFFFFF", 0.5, 1.3, 0.75, 1);
    L.esfera(x + s * 1.2, y - s * 0.1, z - 0.2, s * 0.8, "#FFFFFF", 0.5, 1.3, 0.75, 1);
  }
  // Arco de piedra que cruza el sendero (el arco de las Ruinas, las puertas de Alto)
  function arco(THREE, L, x, color, alto) {
    L.caja(x - 2.5, 0, -12, 5, alto, 3, color, 0.6); L.caja(x - 2.5, 0, 9, 5, alto, 3, color, 0.6);
    var t = new THREE.TorusGeometry(10.5, 1.8, 8, 20, Math.PI); t.rotateY(Math.PI / 2); t.translate(x, alto, 0); L.forma(t, color, true);
  }
  function llenoDeArco(THREE, x, alto, material) {   // el "vidrio" de luz dentro del arco (portal o puerta abierta)
    var g = new THREE.CircleGeometry(9, 28); g.scale(1, (alto + 9) / 18, 1); g.rotateY(Math.PI / 2);
    var m = new THREE.Mesh(g, material); m.position.set(x, (alto + 9) / 2, 0); return m;
  }
  // Llama de 3 capas (roja, naranja, amarilla) con la base en el suelo
  function llama(THREE, L, x, z, h) {
    [["#C2304B", 0.36, 1], ["#F28C28", 0.25, 0.72], ["#FFD27A", 0.14, 0.42]].forEach(function (c) {
      var g = new THREE.ConeGeometry(h * c[1], h * c[2], 7); g.translate(x, h * c[2] / 2, z); L.forma(g, c[0], false);
    });
  }
  // Fuegos en 4 grupos con distinto compás: cada grupo se estira y encoge (parpadeo)
  function Fuegos(K) {
    var THREE = K.THREE, lotes = [new K.Lote(), new K.Lote(), new K.Lote(), new K.Lote()], mallas = [];
    return {
      poner: function (x, z, h, y) { var L = lotes[Math.floor(Math.abs(x * 7.3 + z * 3.1)) % 4], g0 = L.g.length; llama(THREE, L, x, z, h); if (y) for (var i = g0; i < L.g.length; i++) L.g[i].translate(0, y, 0); },
      armar: function () { lotes.forEach(function (L) { if (L.vacio()) return; var m = L.malla(K.mat.brillo); K.escena.add(m); mallas.push(m); }); },
      animar: function (t) { mallas.forEach(function (m, i) { m.scale.y = 1 + Math.sin(t * 6 + i * 1.7) * 0.12; }); }
    };
  }
  function mezcla(THREE, a, b, f) { return "#" + new THREE.Color(a).lerp(new THREE.Color(b), f).getHexString(); }

  // =========================================================
  //  Mundo libre (Nivel 2.1)
  //  d = { REG, RW, puntos: [{x}], puertas: [{x}], faroX }
  // =========================================================
  function libre(THREE, d) {
    var K = kit(THREE, { niebla: [170, 720] });
    var L = new K.Lote(), B = new K.Lote(), Bt = new K.Lote(), r = azar(2121), RWs = d.RW * S, n = d.REG.length, x, mojados = [];
    d.REG.forEach(function (R, i) {
      var x0 = i * RWs, x1 = x0 + RWs, e0 = i === 0 ? -300 : 0, e1 = i === n - 1 ? 300 : 0;
      L.caja(x0 + e0, -2, -420, RWs - e0 + e1, 2, 840, R.ground);
      L.caja(x0 + e0, 0, -8.5, RWs - e0 + e1, 0.12, 17, mezcla(THREE, R.ground, "#FFF6E0", 0.25));   // el sendero
      mojados.push(R.kind === "puerto" ? { x: x0, z: -12, w: RWs, d: 432, y: 0.12 } : { x: x0 + e0, z: -420, w: RWs - e0 + e1, d: 840, y: 0.12 });   // suelo que se moja
      var z, k;
      if (R.kind === "oro" || R.kind === "rojo") {
        var tc = R.kind === "oro" ? "#7A4A2A" : "#5A1E2A", bc = R.kind === "oro" ? "#D9A520" : "#A8283E";
        for (x = x0 + 3; x < x1; x += 6 + r() * 6) arbol(L, x, -14 - r() * 60, tc, bc, 14 + r() * 9);
        for (x = x0 + 9; x < x1; x += 14 + r() * 12) { if (REAL) REAL.arboles.push({ x: x, z: 13 + r() * 20, alto: 1.3 + r() * 0.6, semilla: 2 + 3 * Math.round(x), tono: bc }); else L.esfera(x, 0.8, 13 + r() * 20, 2 + r() * 1.5, bc, 0.4, 1.3, 0.75, 1); }   // arbustos bajos al sur: no tapan la cámara de costado
        for (x = x0 + 20; x < x1; x += 45) roca(THREE, L, x + r() * 10, -12 - r() * 4, 2 + r() * 1.5, "#B9B6B0");
        // fase 7: pasto y flores del bosque (fuera del sendero) y luciérnagas entre los árboles
        var mat7 = [], luc7 = [];
        for (k = 0; k < 700; k++) { var zz = r() < 0.6 ? -10 - r() * 55 : 10 + r() * 30; mat7.push([x0 + r() * RWs, 0, zz]); }
        for (k = 0; k < 40; k++) luc7.push([x0 + r() * RWs, 2 + r() * 8, -14 - r() * 50]);
        K.pasto(mat7, { color: mezcla(THREE, R.ground, R.kind === "oro" ? "#6A7A2A" : "#7A3A2A", 0.45), alto: 2, estacion: false, flores: 0.6,
          coloresFlor: R.kind === "oro" ? ["#FFF1B0", "#FFFFFF", "#F6A65A"] : ["#FFD0D8", "#FFFFFF", "#F6D35A"] });
        K.luces(luc7, { color: R.kind === "oro" ? "#FFE98A" : "#FFB47A", tam: 1.4, vuelan: true });
      } else if (R.kind === "desierto") {
        for (x = x0; x < x1; x += 28) L.esfera(x + r() * 10, -5, -40 - r() * 60, 20, "#E0B565", 0, 1.7, 0.5, 1);
        for (x = x0 + 6; x < x1; x += 17 + r() * 12) cactus(L, x, -14 - r() * 30, 7 + r() * 4);
        for (x = x0 + 14; x < x1; x += 30) roca(THREE, L, x, 14 + r() * 20, 1.4 + r(), "#C9A060");
      } else if (R.kind === "puerto") {
        L.caja(x0, -1.2, -420, RWs, 1.5, 408, "#3E7FB0");                       // el mar, al norte
        K.agua({ x: x0, z: -420, w: RWs, d: 408, y: 0.3 }, { color: "#3E7FB0", orilla: "#5A3E26", bordes: [-1e6, -12.4], ancho: 3.5 });   // con reflejos y la silueta del muelle
        for (x = x0 + 2; x < x1; x += 6) L.cilindro(x, -1, -12.4, 0.35, 0.35, 2.4, "#6B4423", true, 6);
        L.caja(x0, 1.0, -12.9, RWs, 0.4, 1.0, "#8A6A42");
        for (x = x0 + 20; x < x1; x += 50) {                                     // barcos que se mecen
          z = -30 - r() * 45;
          Bt.caja(x - 5, 0, z - 2, 10, 2.2, 4, "#B85C3A", 0.5); Bt.caja(x - 4, 2.2, z - 1.6, 8, 0.6, 3.2, "#8A4A2A");
          Bt.cilindro(x, 2.2, z, 0.25, 0.3, 10, "#4A3220", true, 6); Bt.caja(x + 0.3, 4.5, z - 0.1, 3.6, 6.5, 0.2, "#F4F1E6", 0.3);
        }
        var fx = d.faroX * S;                                                     // el faro apagado
        L.cilindro(fx, 0, -18, 2.4, 3.4, 26, "#F4F1E6", true, 12);
        L.cilindro(fx, 7, -18, 3.15, 3.2, 2.4, "#C8302C", false, 12); L.cilindro(fx, 15, -18, 2.8, 2.85, 2.4, "#C8302C", false, 12);
        L.cilindro(fx, 26, -18, 2.6, 2.6, 2.6, "#5FA8C8", true, 10); L.cono(fx, 28.6, -18, 3, 3.5, "#2B2B33", true, 10);
      } else if (R.kind === "cumbres") {
        for (x = x0; x < x1; x += 38 + r() * 14) {
          var rr = 36 + r() * 22, hh = 52 + r() * 34; z = -110 - r() * 70;
          L.cono(x, 0, z, rr, hh, "#7C86A8", true, 7); L.cono(x, hh * 0.68, z, rr * 0.32, hh * 0.32 + 0.4, "#F4F1E6", false, 7);
        }
        for (x = x0 + 2; x < x1; x += 6 + r() * 6) pino(L, x, -14 - r() * 45, 10 + r() * 7);
        for (x = x0 + 8; x < x1; x += 22) roca(THREE, L, x, 14 + r() * 20, 1.6 + r(), "#9EA2B0");
      } else if (R.kind === "ruinas") {
        for (x = x0 + 4; x < x1; x += 11 + r() * 7) {
          if (Math.abs(x - d.puntos[2].x * S) < 18) continue;
          z = -14 - r() * 28; k = 12 + r() * 11;
          L.cilindro(x, 0, z, 1.5, 1.7, k, "#B9B6B0", true, 10); L.caja(x - 2, k, z - 2, 4, 1.4, 4, "#A9A6A0", 0.5);
          if (r() < 0.5) L.caja(x + 2, 0, z + 3, 5, 2, 3, "#A9A6A0", 0.5);
        }
      }
    });
    K.mojado(mojados);
    // Puntos 1 y 2: pedestal con una luz; punto 3: el arco de las Ruinas (y su portal)
    var luces = [];
    d.puntos.forEach(function (pt, i) {
      var px = pt.x * S;
      if (i === 2) { arco(THREE, L, px, "#B9B6B0", 22); return; }
      L.caja(px - 2, 0, -14, 4, 5, 4, "#8A7A66", 0.5);
      var luz = new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 10), new THREE.MeshBasicMaterial({ color: "#F6D35A" }));
      luz.position.set(px, 7.6, -12); luz.add(new THREE.Mesh(luz.geometry, K.contorno("#1B1410", 0.25))); K.escena.add(luz); luces[i] = luz;
    });
    var matPortal = new THREE.MeshBasicMaterial({ color: "#8FF0F4", transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide });
    var portal = llenoDeArco(THREE, d.puntos[2].x * S, 22, matPortal); portal.visible = false; K.escena.add(portal);
    // Puertas a otras dimensiones: un óvalo morado de pie junto al sendero
    var matPuerta = new THREE.MeshBasicMaterial({ color: "#7A4BA0", transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    d.puertas.forEach(function (dr) {
      var dx = dr.x * S, t = new THREE.TorusGeometry(5, 0.55, 8, 28); t.scale(1, 2, 1); t.translate(dx, 11.5, -12); L.forma(t, "#7A4BA0", true);
      var v = new THREE.Mesh(new THREE.CircleGeometry(4.7, 24), matPuerta); v.scale.set(1, 2, 1); v.position.set(dx, 11.5, -12); K.escena.add(v);
    });
    K.agregar(L); if (!B.vacio()) K.agregar(B, K.mat.brillo, false);
    var barcos = K.agregar(Bt);
    var luzGastada = new THREE.Color("#9E9A92"), luzViva = new THREE.Color("#F6D35A");
    K.ponerEtapa = function (e) {
      barcos.position.y = Math.sin(e.t * 1.3) * 0.35;
      luces.forEach(function (l, i) { if (!l) return; var got = e.puntos[i].got; l.material.color.copy(got ? luzGastada : luzViva); l.position.y = 7.6 + (got ? 0 : Math.sin(e.t * 2) * 0.5); });
      portal.visible = !!e.portal; if (e.portal) { var p = 1 + Math.sin(e.t * 3) * 0.04; portal.scale.set(1, p, p); matPortal.opacity = 0.6 + Math.sin(e.t * 2) * 0.15; }
      matPuerta.opacity = 0.3 + Math.sin(e.t * 3) * 0.1;
    };
    return terminar(K);
  }

  // =========================================================
  //  Del Cielo al Infierno (Etapa 3)
  //  d = { E3R, RW, puertas: [{x}], orbes: [{x, y, kind}] }
  // =========================================================
  function cielo(THREE, d) {
    var K = kit(THREE, { niebla: [150, 640], clima: false });   // mundo de fantasía: sin lluvia ni estaciones
    var L = new K.Lote(), B = new K.Lote(), F = Fuegos(K), r = azar(3333), RWs = d.RW * S, n = d.E3R.length, x, z;
    var bruma = [];
    d.E3R.forEach(function (R, i) {
      var x0 = i * RWs, x1 = x0 + RWs, e0 = i === 0 ? -300 : 0, e1 = i === n - 1 ? 300 : 0;
      L.caja(x0 + e0, -2, -420, RWs - e0 + e1, 2, 840, R.ground);
      L.caja(x0 + e0, 0, -8.5, RWs - e0 + e1, 0.12, 17, mezcla(THREE, R.ground, R.kind === "fuego" ? "#000000" : "#FFFFFF", 0.18));
      if (R.kind === "nube") {
        for (x = x0 + 5; x < x1; x += 16 + r() * 10) nube(L, x, 1.5, -16 - r() * 50, 3 + r() * 2.5);
        for (x = x0 + 12; x < x1; x += 30 + r() * 20) nube(L, x, 0.6, 15 + r() * 25, 1.6 + r());
        for (x = x0 + 20; x < x1; x += 40) nube(L, x + r() * 15, 24 + r() * 22, -40 - r() * 90, 6 + r() * 4);
        for (x = x0 + 26; x < x1; x += 52) { L.cilindro(x, 0, -15, 1.4, 1.4, 17, "#F2D16B", true, 10); L.caja(x - 2, 17, -17, 4, 1.4, 4, "#E9C964", 0.5); }
      } else if (R.kind === "limbo") {
        for (x = x0 + 4; x < x1; x += 12 + r() * 10) {
          z = -14 - r() * 45; var h = 18 + r() * 10;
          if (REAL) { REAL.arboles.push({ x: x, z: z, alto: h / 4.2 * 0.8, semilla: 1 + 3 * Math.round(x), tono: "#A8A6AE" }); continue; }   // árboles de ceniza
          L.cilindro(x, 0, z, 0.8, 1.2, h, "#8C8A92", true, 7);
          [[0.7, 0.55], [-0.8, 0.72]].forEach(function (b) { var g = new THREE.CylinderGeometry(0.35, 0.5, 7, 5); g.translate(0, 3.5, 0); g.rotateZ(b[0]); g.translate(x, h * b[1], z); L.forma(g, "#8C8A92", true); });
        }
        [-16, -38].forEach(function (zz, k) { var g = new THREE.PlaneGeometry(RWs, 5 + k * 3); g.translate(x0 + RWs / 2, 2.6 + k * 4, zz); bruma.push(g); });
      } else if (R.kind === "brasa") {
        for (x = x0 + 6; x < x1; x += 13 + r() * 10) roca(THREE, L, x, -13 - r() * 40, 2 + r() * 3, "#6A4A3A");
        for (x = x0 + 10; x < x1; x += 26) roca(THREE, L, x, 15 + r() * 20, 2 + r() * 2, "#6A4A3A");
        for (var k2 = 0; k2 < 70; k2++) B.esfera(x0 + r() * RWs, 0.3 + r() * 1.5, (r() < 0.7 ? -12 - r() * 40 : 12 + r() * 20), 0.3 + r() * 0.3, r() < 0.5 ? "#F28C28" : "#E0402A");
      } else {
        var honda = i === n - 1;
        for (x = x0 + 8; x < x1; x += 24 + r() * 12) { var g2 = new THREE.CylinderGeometry(6 + r() * 3, 6.5 + r() * 3, 0.3, 14); g2.scale(1.4, 1, 1); g2.translate(x, 0.1, -16 - r() * 30); B.forma(g2, "#F28C28"); }
        for (x = x0 + 3; x < x1; x += (honda ? 5 : 8) + r() * 5) F.poner(x, -13 - r() * 40, 6 + r() * 7);
        for (x = x0 + 9; x < x1; x += 22) F.poner(x, 15 + r() * 20, 2.5 + r() * 1.5);
        for (x = x0 + 14; x < x1; x += 34) L.cono(x, 0, -60 - r() * 40, 7 + r() * 4, 26 + r() * 22, "#2A0E10", true, 6);
      }
    });
    if (bruma.length) { var mb = new THREE.Mesh(THREE.mergeGeometries(bruma), new THREE.MeshBasicMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })); K.escena.add(mb); }
    // Puertas de Alto: arco dorado (lado del Cielo) u oscuro (lado del Infierno); se iluminan al abrirse
    var llenos = d.puertas.map(function (dr) {
      var dx = dr.x * S, cielo = dr.x < 4800;
      arco(THREE, L, dx, cielo ? "#F2D16B" : "#3A1A1E", 21);
      var m = llenoDeArco(THREE, dx, 21, new THREE.MeshBasicMaterial({ color: "#140A14", transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
      m.userData.cielo = cielo; K.escena.add(m); return m;
    });
    K.agregar(L); if (!B.vacio()) K.agregar(B, K.mat.brillo, false); F.armar();
    // Luces (ayuda) y brasas (sombra): dos mallas instanciadas
    var orbes = { luz: [], brasa: [] };
    d.orbes.forEach(function (o, i) { orbes[o.kind].push(i); });
    var inst = {}, m4 = new THREE.Matrix4(), cero = new THREE.Matrix4().makeScale(0, 0, 0);
    [["luz", "#FFE680"], ["brasa", "#E0402A"]].forEach(function (p) {
      var im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.8, 10, 8), new THREE.MeshBasicMaterial({ color: p[1] }), Math.max(1, orbes[p[0]].length));
      im.frustumCulled = false; K.escena.add(im); inst[p[0]] = im;
    });
    // Alcance de la protección del guía (solo en la vista del guía)
    var anillo = new THREE.Mesh(new THREE.RingGeometry(31.4, 32.6, 64), new THREE.MeshBasicMaterial({ color: "#FFB547", transparent: true, opacity: 0.6, depthWrite: false }));
    anillo.rotation.x = -Math.PI / 2; anillo.visible = false; K.escena.add(anillo);
    var colAbierta = { cielo: new THREE.Color("#FFF6D0"), infierno: new THREE.Color("#FF8C3C") }, colCerrada = new THREE.Color("#140A14");
    K.ponerEtapa = function (e) {
      F.animar(e.t);
      ["luz", "brasa"].forEach(function (k) {
        orbes[k].forEach(function (idx, j) {
          var o = e.orbes[idx];
          if (o.got) inst[k].setMatrixAt(j, cero);
          else inst[k].setMatrixAt(j, m4.makeTranslation(o.x * S, 2.8 + o.y * 0.04 + Math.sin(e.t * 2 + o.ph) * 0.5, 0));
        });
        inst[k].instanceMatrix.needsUpdate = true;
      });
      llenos.forEach(function (m, i) {
        var ok = e.abiertas[i]; m.material.color.copy(ok ? colAbierta[m.userData.cielo ? "cielo" : "infierno"] : colCerrada);
        m.material.opacity = ok ? 0.65 + Math.sin(e.t * 2) * 0.12 : 0.55;
      });
      anillo.visible = !!e.anillo; if (e.anillo) anillo.position.set(e.anillo.x, 0.2, e.anillo.y);
    };
    // Cielo propio de cada región; entre dos regiones se mezclan sin saltos
    K.cieloPropio = function (cam) {
      var u = Math.max(0, Math.min(n - 1, cam.mira[0] / RWs - 0.5)), i0 = Math.floor(u), i1 = Math.min(n - 1, i0 + 1), f = u - i0;
      return { cenit: new THREE.Color(d.E3R[i0].sky[0]).lerp(new THREE.Color(d.E3R[i1].sky[0]), f), horizonte: new THREE.Color(d.E3R[i0].sky[1]).lerp(new THREE.Color(d.E3R[i1].sky[1]), f) };
    };
    return terminar(K);
  }

  // =========================================================
  //  Nivel Dios: islas flotantes
  //  d = { ISL, DW, DH, CASAS: [colores] }
  // =========================================================
  function dios(THREE, d) {
    var K = kit(THREE, { niebla: [220, 900], clima: false });   // mundo de fantasía: sin lluvia ni estaciones
    var L = new K.Lote(), B = new K.Lote(), F = Fuegos(K), r = azar(55), W = d.DW * S, H = d.DH * S, i;
    // mar de nubes, muy abajo
    L.caja(-700, -46, -700, W + 1400, 2, H + 1400, "#E8D4E0");
    for (i = 0; i < 110; i++) nube(L, -200 + r() * (W + 400), -43, -200 + r() * (H + 400), 7 + r() * 8);
    for (i = 0; i < 14; i++) {   // nubes sueltas entre las islas, por debajo de quien vuela
      var nx = r() * W, nz = r() * H, lejos = d.ISL.every(function (is) { return Math.hypot(is.x * S - nx, is.y * S - nz) > 40; });
      if (lejos) nube(L, nx, -26 + r() * 16, nz, 3 + r() * 2);
    }
    d.ISL.forEach(function (is) {
      var x = is.x * S, z = is.y * S;
      L.cilindro(x, -3, z, 20, 19, 3, is.top, true, 16);
      var g = new THREE.ConeGeometry(19, 26, 9); g.rotateX(Math.PI); g.translate(x, -3 - 13, z); L.forma(g, "#7A5A3A", true);
      roca(THREE, L, x + 9, z + 7, 2.4, "#8A6A4A");
      if (is.id === "cielo") { nube(L, x - 7, 1.5, z + 4, 3); L.cilindro(x + 2, 0, z - 5, 1.2, 1.2, 12, "#F2D16B", true, 10); L.cilindro(x + 11, 0, z - 5, 1.2, 1.2, 12, "#F2D16B", true, 10); L.caja(x, 12, z - 6.5, 13, 1.4, 3, "#E9C964", 0.5); }
      else if (is.id === "arena") { L.esfera(x - 3, -1, z - 3, 9, "#E0B565", 0, 1.5, 0.55, 1); cactus(L, x + 8, z - 4, 7); }
      else if (is.id === "alto") { for (var k = 0; k < 6; k++) L.caja(x - 8 + k * 2.6, k * 2, z - 6 + k * 1.2, 4, 1.4, 3, "#F4F1E6", 0.4); }
      else if (is.id === "barrio") [-9, -1, 7].forEach(function (o, k) { L.caja(x + o - 3, 0, z - 7, 6, 6, 6, d.CASAS[k % d.CASAS.length], 0.6); L.piramide(x + o, 6, z - 4, 7, 3.6, 7, "#8A3B2A", 0.6); });
      else if (is.id === "libre") { arbol(L, x - 5, z - 4, "#7A4A2A", "#D9A520", 13); arbol(L, x + 6, z - 6, "#7A4A2A", "#D9A520", 11); }
      else if (is.id === "infierno") { var lv = new THREE.CylinderGeometry(13, 13, 0.25, 18); lv.translate(x, 0.1, z); B.forma(lv, "#F28C28"); [-8, -3, 3, 8].forEach(function (o, k) { F.poner(x + o, z - 3 + (k % 2) * 4, 6 + k); }); }
      else { L.esfera(x, 0, z - 2, 9, "#2B2B33", 0.6, 1, 0.8, 1); L.caja(x - 2, 4.5, z + 6, 4, 3.4, 1.2, "#E9C964", 0.4); }
    });
    K.agregar(L); if (!B.vacio()) K.agregar(B, K.mat.brillo, false); F.armar();
    // estrellas fijas en la bóveda (siempre: es un plano de fantasía)
    var pos = [];
    for (i = 0; i < 360; i++) { var a = r() * Math.PI * 2, y = 0.08 + r() * 0.92, rr = Math.sqrt(1 - y * y); pos.push(Math.cos(a) * rr * 2400, y * 2400, Math.sin(a) * rr * 2400); }
    var ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    var estrellas = new THREE.Points(ge, new THREE.PointsMaterial({ color: "#FFFAE0", size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
    estrellas.frustumCulled = false; K.escena.add(estrellas);
    K.cieloPropio = function () { return { cenit: "#2B3A78", horizonte: "#E9A27A" }; };
    K.ponerEtapa = function (e) { F.animar(e.t); };
    return terminar(K);
  }

  // =========================================================
  //  El gobierno que dirige el mundo: la capital
  //  d = { GW, GH, salas: [{x,y,w,h,name,piso}], muros: [...], camaras: [{x,y}], placas, escucha, boveda, torre, decreto }
  // =========================================================
  function gobierno(THREE, d) {
    var K = kit(THREE, { niebla: [260, 1300] });
    var L = new K.Lote(), W = d.GW * S, H = d.GH * S;
    L.caja(-500, -2, -500, W + 1000, 2, H + 1000, "#5A4A3A");
    // piso de baldosas (una textura pequeña que se repite)
    var cv = document.createElement("canvas"); cv.width = cv.height = 64; var c = cv.getContext("2d");
    c.fillStyle = "#D8C08A"; c.fillRect(0, 0, 64, 64); c.strokeStyle = "rgba(27,20,16,.16)"; c.lineWidth = 2; c.strokeRect(1, 1, 62, 62);
    var tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(d.GW / 50, d.GH / 50); tx.colorSpace = THREE.SRGBColorSpace;
    var piso = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshToonMaterial({ map: tx, gradientMap: K.rampa }));
    piso.rotation.x = -Math.PI / 2; piso.position.set(W / 2, 0.01, H / 2); piso.receiveShadow = true; K.escena.add(piso);
    d.salas.forEach(function (s, i) { L.caja(s.x * S, 0.02 + i * 0.015, s.y * S, s.w * S, 0.05, s.h * S, s.piso); });
    var ALTO = 11;
    d.muros.forEach(function (m) {
      if (m.fountain) {
        var fx = (m.x + 60) * S, fz = (m.y + 60) * S;
        L.cilindro(fx, 0, fz, 6, 6.2, 1.6, "#B9B6B0", true, 22); L.cilindro(fx, 1.4, fz, 5.3, 5.3, 0.3, "#7FB7D8", false, 22);
        K.agua({ cx: fx, cz: fz, r: 5.3, y: 1.7 }, { color: "#5F9FC8", orilla: "#B9B6B0", ancho: 1.2 });   // el agua de la fuente refleja
        L.cilindro(fx, 1.6, fz, 0.9, 1.2, 4.2, "#B9B6B0", true, 10); L.cilindro(fx, 5.8, fz, 2.2, 1.2, 0.8, "#B9B6B0", true, 12);
        return;
      }
      L.caja(m.x * S, 0, m.y * S, m.w * S, ALTO, m.h * S, "#4A3A30", 0.35);
    });
    // detalles: columnas del palacio, escritorio del despacho, estantes del archivo, caja fuerte, antena de la torre
    [[950, 490], [1050, 490], [900, 490], [1100, 490]].forEach(function (p) { L.cilindro(p[0] * S, 0, p[1] * S, 1.1, 1.2, 10, "#F2EFE6", true, 10); });
    L.caja(d.decreto.x * S - 5, 0, d.decreto.y * S - 4.5, 10, 3.2, 3, "#6B4423", 0.4);
    for (var k = 0; k < 3; k++) L.caja(148 + k * 7, 0, 18, 2, 9, 16, "#3A1A1E", 0.4);
    L.caja(d.boveda.x * S - 3, 0, d.boveda.y * S - 3, 6, 6, 6, "#5C6470", 0.5); L.cilindro(d.boveda.x * S, 2.2, d.boveda.y * S + 3.1, 1.6, 1.6, 0.4, "#E9C964", false, 14);
    L.cilindro(d.torre.x * S + 5, 0, d.torre.y * S - 5, 0.6, 1.0, 30, "#7C86A8", true, 8); L.esfera(d.torre.x * S + 5, 30, d.torre.y * S - 5, 1.2, "#C8302C", 0.3);
    d.camaras.forEach(function (cm) { L.caja(cm.x * S - 1, 8.5, cm.y * S - 1, 2, 1.4, 2, "#2B2B33", 0.3); });
    K.agregar(L);
    // piezas vivas
    var matAmarillo = new THREE.MeshBasicMaterial({ color: "#FFE278", transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    var matRojo = new THREE.MeshBasicMaterial({ color: "#FF6B6B", transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide });
    var matCam = new THREE.MeshBasicMaterial({ color: "#FF8C5A", transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    function cono(radio, mitad, mat) { var g = new THREE.CircleGeometry(radio, 14, -mitad, mitad * 2); g.rotateX(-Math.PI / 2); var m = new THREE.Mesh(g, mat); m.renderOrder = 2; K.escena.add(m); return m; }
    var conosG = [], conosC = d.camaras.map(function (cm) { var m = cono(cm.r * S, 0.45, matCam); m.position.set(cm.x * S, 0.25, cm.y * S); return m; });
    var drones = [], matAro = new THREE.MeshBasicMaterial({ color: "#7A4BA0", transparent: true, opacity: 0.5, depthWrite: false });
    function dron() {
      var D = new K.Lote(); D.caja(-1.5, -0.4, -1.5, 3, 0.8, 3, "#2B2B33", 0.3);
      [[-2, -2], [2, -2], [-2, 2], [2, 2]].forEach(function (p) { D.cilindro(p[0], 0.2, p[1], 1.1, 1.1, 0.15, "#9E9A92", false, 12); });
      var g = new THREE.Group(), m = D.malla(K.mat.base); m.castShadow = true; g.add(m, D.casco(K.mat.casco));
      var aro = new THREE.Mesh(new THREE.RingGeometry(11.4, 12, 48), matAro); aro.rotation.x = -Math.PI / 2;
      K.escena.add(g, aro); return { g: g, aro: aro };
    }
    var matPlaca = [new THREE.MeshToonMaterial({ color: "#B9B6B0", gradientMap: K.rampa }), new THREE.MeshToonMaterial({ color: "#6EDC9A", gradientMap: K.rampa })];
    var placas = d.placas.map(function (p) { var m = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.4, 4.4), matPlaca[0]); m.position.set(p[0] * S, 0.2, p[1] * S); m.receiveShadow = true; K.escena.add(m); return m; });
    var escucha = new THREE.Mesh(new THREE.CircleGeometry(d.escucha.r * S, 32), new THREE.MeshBasicMaterial({ color: "#5FE0E6", transparent: true, opacity: 0.3, depthWrite: false }));
    escucha.rotation.x = -Math.PI / 2; escucha.position.set(d.escucha.x * S, 0.2, d.escucha.y * S); K.escena.add(escucha);
    K.ponerEtapa = function (e) {
      e.guardias.forEach(function (g, i) {
        var m = conosG[i] || (conosG[i] = cono(17, 0.6, matAmarillo));
        m.material = e.alerta ? matRojo : matAmarillo; m.position.set(g.x * S, 0.3, g.y * S); m.rotation.y = -g.dir;
      });
      e.camaras.forEach(function (a, i) { conosC[i].rotation.y = -a; });
      e.drones.forEach(function (p, i) { var D = drones[i] || (drones[i] = dron()); D.g.position.set(p.x * S, 19 + Math.sin(e.t * 3 + i) * 0.4, p.y * S); D.g.rotation.y = e.t * 0.5; D.aro.position.set(p.x * S, 0.35, p.y * S); });
      placas.forEach(function (m) { m.visible = e.placas !== null; m.material = matPlaca[e.placas ? 1 : 0]; });
      escucha.visible = e.escucha;
    };
    return terminar(K);
  }

  M.Etapas3D = { libre: libre, cielo: cielo, dios: dios, gobierno: gobierno, ESCALA: S, PROFUNDIDAD: PROF };
})(typeof window !== "undefined" ? window : globalThis);

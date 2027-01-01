/* =========================================================
 *  Salida · Mundo — CiudadReal: la MISMA ciudad del mapa, en el estilo realista
 *
 *  Los mismos datos que escena3d.js (edificios, calles, canal, plaza, torre del reloj, callejón):
 *  cada edificio conserva su lugar, tamaño, puerta y función. Cambia cómo se ve: ladrillo, estuco y
 *  piedra de verdad, ventanas hundidas con marco, tejas, canaletas, vitrinas con toldo en los
 *  comercios, veredas con solera, pasos de cebra, tapas de alcantarilla, faroles y un canal de agua.
 *
 *  Términos:
 *   - nivel de detalle (LOD): lo cercano se dibuja con todo su detalle; lo lejano, con una versión
 *     simple (una caja con ventanas pintadas por la tarjeta gráfica). Así la ciudad entera cabe en
 *     un celular. El detalle se arma de a poco (un edificio por cuadro) para no trabar el juego.
 *   - manzana: el bloque entre cuatro calles. El detalle se arma y se guarda por manzana.
 *
 *  Las dos escenas de la ciudad (la del jugador y la del guía) comparten los mismos edificios:
 *  el grupo "ciudad" se muda a la escena que se está dibujando. Nunca se dibujan juntas.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var E = 7.6 / 1.81, PISO = 12, VEREDA = 0.8;
  var COMPARTIDO = null;   // { ciudad, manzanas, ... } — uno para las dos escenas

  function frac(x) { return x - Math.floor(x); }
  function azar(n) { return frac(Math.sin(n * 12.9898 + 78.233) * 43758.5453); }

  // Color de muro del juego → material realista (con el tono del dato, aclarado para que no se vea pintado)
  function materialMuro(b, T, cache) {
    var R = M.Realista, X = M.Texturas, c = (b.wall || "#B5523B").toUpperCase(), tipo = b.type, clave;
    var rec = tipo === "hospital" ? ["estuco", "#F4F0E6"] : tipo === "comisaria" ? ["piedra", "#D0CEC8"] : tipo === "oficina" ? ["piedra", "#E2D8C8"] : tipo === "colegio" ? ["ladrillo", "#F0C8A0"] :
      { "#B5523B": ["ladrillo", "#FFFFFF"], "#C9A27A": ["estuco", "#EAD6B4"], "#8C4A3A": ["ladrillo", "#C89488"], "#D8C3A0": ["estuco", "#F2E6CC"], "#A86A4A": ["estuco", "#E6B89A"], "#9C5B3E": ["ladrillo", "#E8C0A8"] }[c] || ["estuco", "#E8DCC8"];
    clave = rec.join(":");
    if (!cache[clave]) { cache[clave] = X.material(rec[0], { tinte: rec[1] }); if (M.Ambiente) M.Ambiente.mojable(cache[clave], { absorbe: 0.4 }); }
    return cache[clave];
  }
  function materialTecho(b, T, cache) {
    var t = { "#B87333": "#E0A888", "#5E8C7A": "#B8B0A8", "#5B4A5E": "#A8A0A8", "#8A3B2A": "#FFFFFF" }[(b.roof || "").toUpperCase()] || "#FFFFFF", clave = "tejas:" + t;
    if (!cache[clave]) { cache[clave] = M.Texturas.material("tejas", { tinte: t }); if (M.Ambiente) M.Ambiente.mojable(cache[clave], { absorbe: 0.4 }); }
    return cache[clave];
  }
  function materialToldo(b, T, cache) {
    var cs = ["#7A2E28", "#2E5A3A", "#2E4266", "#8A6A2A"], c = cs[(b.id * 7) % cs.length];
    return cache["toldo" + c] || (cache["toldo" + c] = new T.MeshStandardMaterial({ color: c, roughness: 0.92, side: T.DoubleSide }));
  }

  // Versión lejana: cajas con color por vértice; las ventanas las dibuja el material (según la altura y el largo del muro)
  function materialLejano(T) {
    var m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
    m.userData.noche = { value: 0 };
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uNocheL = m.userData.noche;
      sh.vertexShader = "varying vec3 vLP; varying vec3 vLN;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vLP = (modelMatrix * vec4(transformed, 1.0)).xyz; vLN = normalize(mat3(modelMatrix) * objectNormal);");
      sh.fragmentShader = "uniform float uNocheL; varying vec3 vLP; varying vec3 vLN;\nfloat hL(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n" + sh.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\n" +
          " float vert = 1.0 - step(0.5, abs(vLN.y)); float u = abs(vLN.x) > 0.5 ? vLP.z : vLP.x; float hy = vLP.y - " + VEREDA.toFixed(2) + ";\n" +
          " vec2 celda = vec2(floor(u / " + (3.1 * E).toFixed(2) + "), floor(hy / " + PISO.toFixed(1) + "));\n" +
          " float ven = vert * step(0.32, fract(u / " + (3.1 * E).toFixed(2) + ")) * step(fract(u / " + (3.1 * E).toFixed(2) + "), 0.68) * step(0.33, fract(hy / " + PISO.toFixed(1) + ")) * step(fract(hy / " + PISO.toFixed(1) + "), 0.9) * step(vColor.a, 0.5) * step(1.0, hy);\n" +
          " float prendida = step(hL(celda + floor(vLP.xz / 60.0) * 7.0), 0.42) * uNocheL;\n" +
          " diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.09, 0.1), ven);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.1, ven);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * ven * prendida * 0.35;");
    };
    m.customProgramCacheKey = function () { return "ciudad-lejana"; };
    return m;
  }

  function construirCompartido(THREE, mundo) {
    var R = M.Realista, A = M.Ambiente, m = R.materiales(), T = mundo.T, W = mundo.W, H = mundo.H, CY = mundo.CANAL_Y;
    var ciudad = new THREE.Group(), cache = {};
    ciudad.name = "ciudad-realista";
    var zc0 = CY + 8, zc1 = CY + T / 2 - 4;

    // ── suelo: pasto alrededor, asfalto en las calles, el canal con su vereda ──
    var pasto = new R.Lote(m.cesped), asf = new R.Lote(m.asfalto), hor = new R.Lote(m.hormigon), baldosa = new R.Lote(m.baldosa), piedra = new R.Lote(m.piedra);
    pasto.caja(-500, -0.3, -500, W + 500, -0.05, 0).caja(-500, -0.3, H, W + 500, -0.05, H + 500).caja(-500, -0.3, 0, 0, -0.05, H).caja(W, -0.3, 0, W + 500, -0.05, H);
    asf.caja(0, -0.4, 0, W, 0, CY - T / 2).caja(0, -0.4, CY + T / 2, W, 0, H);
    // el canal: vereda (al norte), muros de piedra y el agua abajo
    baldosa.caja(0, -0.4, CY - T / 2, W, 0.25, zc0 - 2);
    piedra.caja(0, -4, zc0 - 2, W, 0.9, zc0).caja(0, -4, zc1, W, 0.9, CY + T / 2);
    piedra.caja(0, -4.5, zc0, W, -3.2, zc1);   // fondo
    // puentes de piedra sobre el canal, con pretiles
    mundo.VX.forEach(function (x) {
      piedra.caja(x - T / 2 - 4, -0.6, zc0 - 2, x + T / 2 + 4, 0.3, CY + T / 2);
      piedra.caja(x - T / 2 - 4, 0.3, zc0 - 2, x - T / 2 - 2.4, 3.6, CY + T / 2).caja(x + T / 2 + 2.4, 0.3, zc0 - 2, x + T / 2 + 4, 3.6, CY + T / 2);
      asf.caja(x - T / 2, 0.3, zc0 - 2, x + T / 2, 0.34, CY + T / 2);
    });
    // veredas de cada manzana: solera de hormigón + baldosas (en la plaza, pasto y senderos; en el callejón, hormigón gastado)
    var manzanas = [];
    var cespedPlaza = new R.Lote(m.cesped), sucio = m.hormigon;
    for (var by = 0; by < mundo.HY.length - 1; by++) for (var bx = 0; bx < mundo.VX.length - 1; bx++) {
      var x0 = mundo.VX[bx] + T / 2, z0 = mundo.HY[by] + T / 2, x1 = mundo.VX[bx + 1] - T / 2, z1 = mundo.HY[by + 1] - T / 2;
      var dentro = function (p) { return p.x >= x0 - 1 && p.x <= x1 + 1 && p.y >= z0 - 1 && p.y <= z1 + 1; };
      var tipo = dentro(mundo.PLAZA) ? "plaza" : dentro(mundo.CALLE) ? "callejon" : "";
      var so = 0.22 * E;
      hor.caja(x0, -0.4, z0, x1, VEREDA, z0 + so).caja(x0, -0.4, z1 - so, x1, VEREDA, z1).caja(x0, -0.4, z0 + so, x0 + so, VEREDA, z1 - so).caja(x1 - so, -0.4, z0 + so, x1, VEREDA, z1 - so);
      if (tipo === "plaza") {
        baldosa.caja(x0 + so, -0.4, z0 + so, x1 - so, VEREDA - 0.02, z0 + 7).caja(x0 + so, -0.4, z1 - 7, x1 - so, VEREDA - 0.02, z1 - so)
          .caja(x0 + so, -0.4, z0 + 7, x0 + 7, VEREDA - 0.02, z1 - 7).caja(x1 - 7, -0.4, z0 + 7, x1 - so, VEREDA - 0.02, z1 - 7);
        var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;   // senderos en cruz hasta la torre
        baldosa.caja(cx - 5, -0.4, z0 + 7, cx + 5, VEREDA - 0.01, z1 - 7).caja(x0 + 7, -0.4, cz - 5, x1 - 7, VEREDA - 0.01, cz + 5);
        cespedPlaza.caja(x0 + 7, -0.4, z0 + 7, x1 - 7, VEREDA - 0.06, z1 - 7);
      } else if (tipo === "callejon") {
        var lc = new R.Lote(sucio); lc.caja(x0 + so, -0.4, z0 + so, x1 - so, VEREDA - 0.02, z1 - so); ciudad.add(lc.malla(false));
      } else baldosa.caja(x0 + so, -0.4, z0 + so, x1 - so, VEREDA - 0.02, z1 - so);
      manzanas.push({ bx: bx, by: by, x0: x0, z0: z0, x1: x1, z1: z1, tipo: tipo, edificios: [], detalle: null, lejana: null, cola: null });
    }
    [pasto, asf, hor, baldosa, piedra, cespedPlaza].forEach(function (l) { var mm = l.malla(l !== piedra); if (mm) { mm.castShadow = l === piedra; ciudad.add(mm); } });

    // agua del canal (lisa, oscura, refleja el cielo del entorno)
    (function () {
      var g = new THREE.PlaneGeometry(W, zc1 - zc0); g.rotateX(-Math.PI / 2); g.translate(W / 2, -1.1, (zc0 + zc1) / 2);
      var agua = new THREE.MeshStandardMaterial({ color: "#1C3238", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.94, envMapIntensity: 1.3 });
      var mesh = new THREE.Mesh(g, agua); mesh.receiveShadow = true; mesh.renderOrder = 2; ciudad.add(mesh);
    })();

    // ── marcas de la calle: línea central segmentada, pasos de cebra en cada esquina, tapas, manchas ──
    var pint = new R.Lote(m.pintura), tapas = [], manchas = [];
    mundo.VX.forEach(function (x, i) {
      for (var j = 0; j < mundo.HY.length - 1; j++) {
        var a = mundo.HY[j] + T / 2 + 10, b = mundo.HY[j + 1] - T / 2 - 10;
        for (var z = a; z < b - 6; z += 18) pint.caja(x - 0.25, 0.005, z, x + 0.25, 0.03, Math.min(z + 9, b));
        tapas.push([x + 7, (a + b) / 2 + (i % 3) * 20 - 20]);
      }
    });
    mundo.HY.forEach(function (y, j) {
      if (Math.abs(y - CY) < 1) return;
      for (var i = 0; i < mundo.VX.length - 1; i++) {
        var a = mundo.VX[i] + T / 2 + 10, b = mundo.VX[i + 1] - T / 2 - 10;
        for (var x = a; x < b - 6; x += 18) pint.caja(x, 0.005, y - 0.25, Math.min(x + 9, b), 0.03, y + 0.25);
        tapas.push([(a + b) / 2 + (j % 3) * 24 - 24, y - 7]);
      }
    });
    // pasos de cebra en los cuatro lados de cada cruce
    mundo.VX.forEach(function (x) { mundo.HY.forEach(function (y) {
      if (Math.abs(y - CY) < 1) return;
      for (var k = -3; k <= 3; k++) {
        var o = k * 5.2;
        pint.caja(x + o - 1.5, 0.005, y - T / 2 - 7, x + o + 1.5, 0.03, y - T / 2 - 1);   // cruzando la calle vertical (al norte del cruce)
        pint.caja(x + o - 1.5, 0.005, y + T / 2 + 1, x + o + 1.5, 0.03, y + T / 2 + 7);
        pint.caja(x - T / 2 - 7, 0.005, y + o - 1.5, x - T / 2 - 1, 0.03, y + o + 1.5);
        pint.caja(x + T / 2 + 1, 0.005, y + o - 1.5, x + T / 2 + 7, 0.03, y + o + 1.5);
      }
    }); });
    var mp = pint.malla(false); mp.material = m.pintura.clone(); mp.material.color.set("#D4D2CA"); mp.material.roughness = 0.7; if (A) A.mojable(mp.material, { absorbe: 0.2 }); ciudad.add(mp);
    var ti = new THREE.InstancedMesh(new THREE.CircleGeometry(0.4 * E, 24).rotateX(-Math.PI / 2), m.tapa, tapas.length), q = new THREE.Object3D();
    tapas.forEach(function (p, i) { q.position.set(p[0], 0.02, p[1]); q.rotation.set(0, i, 0); q.updateMatrix(); ti.setMatrixAt(i, q.matrix); });
    ti.receiveShadow = true; ciudad.add(ti);
    // manchas de aceite y humedad sobre el asfalto (rompen la repetición de la textura)
    var nm = 420, mi = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: manchaTex(THREE), color: "#000000", transparent: true, opacity: 0.2, depthWrite: false }), nm);
    for (var k = 0; k < nm; k++) {
      var enV = azar(k * 3.1) < 0.5, px, pz;
      if (enV) { px = mundo.VX[Math.floor(azar(k) * mundo.VX.length)] + (azar(k * 1.7) - 0.5) * T * 0.8; pz = azar(k * 2.3) * H; }
      else { pz = mundo.HY[Math.floor(azar(k) * mundo.HY.length)] + (azar(k * 1.7) - 0.5) * T * 0.8; px = azar(k * 2.3) * W; }
      if (Math.abs(pz - CY) < T / 2 + 2) continue;
      var rr = (0.8 + 2.6 * azar(k * 5.9)) * E; q.position.set(px, 0.012 + (k % 7) * 0.001, pz); q.rotation.set(0, k, 0); q.scale.set(rr * 2, 1, rr * 1.3); q.updateMatrix(); mi.setMatrixAt(k, q.matrix);
    }
    mi.renderOrder = 1; ciudad.add(mi);

    // ── faroles en las esquinas (como en el mapa: al noroeste de cada cruce) ──
    var posF = [];
    mundo.VX.forEach(function (x) { mundo.HY.forEach(function (y) { if (Math.abs(y - CY) < 1) return; posF.push([x - T / 2 - 3, y - T / 2 - 3, 1]); }); });
    // y a lo largo de cada cuadra (cada ~20 m, alternando la vereda), con el brazo hacia la calle
    mundo.VX.forEach(function (x, i) { for (var j = 0; j < mundo.HY.length - 1; j++) { var a = mundo.HY[j] + T / 2, b = mundo.HY[j + 1] - T / 2; [0.3, 0.75].forEach(function (f, k) { var s2 = (i + j + k) % 2 ? 1 : -1; posF.push([x + s2 * (T / 2 + 3), a + (b - a) * f, 0, -s2]); }); } });
    mundo.HY.forEach(function (y, j) { if (Math.abs(y - CY) < 1) return; for (var i = 0; i < mundo.VX.length - 1; i++) { var a = mundo.VX[i] + T / 2, b = mundo.VX[i + 1] - T / 2; [0.28, 0.72].forEach(function (f, k) { var s2 = (i + j + k) % 2 ? 1 : -1; posF.push([a + (b - a) * f, y + s2 * (T / 2 + 3), -s2, 0]); }); } });
    var faroles = A.crearFaroles(posF, { focos: (M.KitReal.calidad().focos || 5), suelo: 0.02, alto: 4.2 });
    ciudad.add(faroles.grupo);

    // ── edificios: se reparten por manzana ──
    mundo.B.forEach(function (b) {
      if (!b.floors) return;
      var mz = manzanas.filter(function (z) { return b.x >= z.x0 - 1 && b.x < z.x1 && b.y >= z.z0 - 1 && b.y < z.z1; })[0];
      if (mz) mz.edificios.push(b);
    });
    var matLejos = materialLejano(THREE);
    manzanas.forEach(function (mz) { mz.lejana = lejana(THREE, mz, mundo); if (mz.lejana) { mz.lejana.material = matLejos; ciudad.add(mz.lejana); } });

    // ── la plaza: árboles, pasto, bancos y la torre del reloj ──
    var P = mundo.PLAZA, C = mundo.CLOCK, arboles = [];
    for (var ax = P.x + 24; ax < P.x + P.w - 10; ax += 48) for (var az = P.y + 22; az < P.y + P.h - 10; az += 44) {
      if (ax > C.x - 20 && ax < C.x + C.w + 20 && az > C.y - 20 && az < C.y + C.h + 20) continue;
      arboles.push({ x: ax, y: VEREDA - 0.05, z: az, alto: 5.5 + azar(ax + az) * 2.5, semilla: Math.round(ax * 3 + az) });
    }
    ciudad.add(R.bosque(arboles));
    var pts = [], rp = 4242; function rnd() { rp = (rp * 16807) % 2147483647; return rp / 2147483647; }
    var pcx = P.x + P.w / 2, pcz = P.y + P.h / 2;
    for (var ip = 0; ip < 9000; ip++) {
      var px2 = P.x + 8 + rnd() * (P.w - 16), pz2 = P.y + 8 + rnd() * (P.h - 16);
      if (Math.abs(px2 - pcx) < 6 || Math.abs(pz2 - pcz) < 6) continue;
      if (px2 > C.x - 6 && px2 < C.x + C.w + 6 && pz2 > C.y - 6 && pz2 < C.y + C.h + 6) continue;
      pts.push([px2, VEREDA - 0.06, pz2]);
    }
    ciudad.add(R.pasto(pts, { alto: 0.09 }));
    var banco = new R.Lote(m.madera), patas = new R.Lote(m.fierro);
    [[pcx - 22, pcz - 9, 0], [pcx + 22, pcz + 9, 0], [pcx - 9, pcz + 26, 1], [pcx + 9, pcz - 26, 1]].forEach(function (b) {
      var x = b[0], z = b[1], lx = b[2] ? 0.25 * E : 0.9 * E, lz = b[2] ? 0.9 * E : 0.25 * E, y = VEREDA;
      banco.caja(x - lx, y + 0.42 * E, z - lz, x + lx, y + 0.47 * E, z + lz);
      if (b[2]) banco.caja(x + 0.2 * E, y + 0.5 * E, z - lz, x + 0.25 * E, y + 0.85 * E, z + lz); else banco.caja(x - lx, y + 0.5 * E, z + 0.2 * E, x + lx, y + 0.85 * E, z + 0.25 * E);
      [-1, 1].forEach(function (s) { patas.caja(x + (b[2] ? 0 : s * lx * 0.8) - 0.05 * E, y, z + (b[2] ? s * lz * 0.8 : 0) - 0.05 * E, x + (b[2] ? 0 : s * lx * 0.8) + 0.05 * E, y + 0.44 * E, z + (b[2] ? s * lz * 0.8 : 0) + 0.05 * E); });
    });
    ciudad.add(banco.malla(), patas.malla());
    var torre = torreReloj(THREE, C, m);
    ciudad.add(torre.grupo);

    return { ciudad: ciudad, manzanas: manzanas, faroles: faroles, agujas: torre.agujas, matLejos: matLejos, cache: cache, cola: [], mundo: mundo };
  }

  var texMancha = null;
  function manchaTex(THREE) {
    if (texMancha) return texMancha;
    var n = 64, d = new Uint8Array(n * n * 4);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var u = x / n - 0.5, v = y / n - 0.5, r = Math.sqrt(u * u + v * v) * 2, w = M.Texturas.fbm(x / n, y / n, 4, 3, 5);
      var a = Math.max(0, 1 - r) * (0.4 + w), i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.min(255, a * a * 255);
    }
    texMancha = new THREE.DataTexture(d, n, n); texMancha.needsUpdate = true; return texMancha;
  }

  // Torre del reloj: piedra, cornisas, cuatro esferas con números y agujas, techo de cobre verdoso
  function torreReloj(THREE, C, m) {
    var R = M.Realista, g = new THREE.Group(), ta = C.floors * PISO, y0 = VEREDA;
    var pi = new R.Lote(m.piedra), lad = new R.Lote(m.ladrillo);
    pi.caja(C.x - 1.5, y0 - 0.5, C.y - 1.5, C.x + C.w + 1.5, y0 + 5, C.y + C.h + 1.5);              // basamento
    lad.caja(C.x, y0 + 5, C.y, C.x + C.w, y0 + ta - 4, C.y + C.h);                                  // fuste de ladrillo
    [0.35, 0.7].forEach(function (f) { pi.caja(C.x - 0.6, y0 + ta * f, C.y - 0.6, C.x + C.w + 0.6, y0 + ta * f + 1.2, C.y + C.h + 0.6); });
    [[C.x, C.y], [C.x + C.w - 3, C.y], [C.x, C.y + C.h - 3], [C.x + C.w - 3, C.y + C.h - 3]].forEach(function (p) { pi.caja(p[0] - 0.4, y0 + 5, p[1] - 0.4, p[0] + 3.4, y0 + ta - 4, p[1] + 3.4); });   // esquinas de piedra
    pi.caja(C.x - 2, y0 + ta - 4, C.y - 2, C.x + C.w + 2, y0 + ta, C.y + C.h + 2);                  // cornisa
    g.add(pi.malla(), lad.malla());
    var cobre = new THREE.MeshStandardMaterial({ color: "#6E9A8A", roughness: 0.55, metalness: 0.55 });
    var techo = new THREE.Mesh(new THREE.ConeGeometry((C.w + 6) / 1.414, 46, 4, 1).rotateY(Math.PI / 4), cobre); techo.position.set(C.x + C.w / 2, y0 + ta + 23, C.y + C.h / 2); techo.castShadow = true; g.add(techo);
    var cv = document.createElement("canvas"); cv.width = cv.height = 256; var c = cv.getContext("2d");
    c.fillStyle = "#EFE8D6"; c.beginPath(); c.arc(128, 128, 124, 0, Math.PI * 2); c.fill(); c.strokeStyle = "#2B2620"; c.lineWidth = 6; c.stroke();
    c.fillStyle = "#2B2620"; c.font = "bold 30px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle";
    ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"].forEach(function (t, i) { var a = i / 12 * Math.PI * 2; c.fillText(t, 128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96); });
    var texE = new THREE.CanvasTexture(cv); texE.colorSpace = THREE.SRGBColorSpace;
    var matE = new THREE.MeshStandardMaterial({ map: texE, roughness: 0.5, emissive: "#FFE8B0", emissiveMap: texE, emissiveIntensity: 0 }), matA = new THREE.MeshStandardMaterial({ color: "#1E1A16", roughness: 0.4, metalness: 0.6 });
    var cy = y0 + ta - 14, cx = C.x + C.w / 2, cz = C.y + C.h / 2, agujas = [];
    [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (d) {
      var gg = new THREE.Group(); gg.position.set(cx + d[0] * (C.w / 2 + 0.35), cy, cz + d[1] * (C.h / 2 + 0.35)); gg.rotation.y = Math.atan2(d[0], d[1]);
      var esf = new THREE.Mesh(new THREE.CircleGeometry(10.5, 48), matE); gg.add(esf);
      var aro = new THREE.Mesh(new THREE.TorusGeometry(10.7, 0.6, 8, 48), matA); gg.add(aro);
      var hh = new THREE.Group(), mm = new THREE.Group();
      var h1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6, 0.3), matA); h1.position.y = 2.6; hh.add(h1);
      var m1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 8.6, 0.3), matA); m1.position.y = 3.8; mm.add(m1);
      hh.position.z = 0.35; mm.position.z = 0.5; gg.add(hh, mm); agujas.push({ h: hh, m: mm }); g.add(gg);
    });
    g.userData.matEsfera = matE;
    return { grupo: g, agujas: agujas, matEsfera: matE };
  }

  // Manzana lejana: cada edificio es una caja (muro) + techo, con color por vértice (alfa 0 = lleva ventanas)
  function lejana(THREE, mz, mundo) {
    if (!mz.edificios.length) return null;
    var gs = [], col = new THREE.Color();
    function pintar(g, c, a) {
      col.set(c); var n = g.attributes.position.count, arr = new Float32Array(n * 4);
      for (var i = 0; i < n; i++) { arr[i * 4] = col.r; arr[i * 4 + 1] = col.g; arr[i * 4 + 2] = col.b; arr[i * 4 + 3] = a; }
      g.setAttribute("color", new THREE.BufferAttribute(arr, 4)); return g.index ? g.toNonIndexed() : g;
    }
    mz.edificios.forEach(function (b) {
      var alto = b.floors * PISO, muro = tonoMuro(b), techo = tonoTecho(b);
      var g = new THREE.BoxGeometry(b.w, alto, b.h); g.translate(b.x + b.w / 2, VEREDA + alto / 2, b.y + b.h / 2); gs.push(pintar(g, muro, 0));
      if (plano(b)) { var p = new THREE.BoxGeometry(b.w + 0.8, 3.8, b.h + 0.8); p.translate(b.x + b.w / 2, VEREDA + alto + 1.9, b.y + b.h / 2); gs.push(pintar(p, "#8A8884", 1)); }
      else {
        var alt = Math.min(b.h * 0.32, 3.2 * E);   // techo a dos aguas (prisma), como el detallado
        gs.push(pintar(techoPrisma(THREE, b.x - 1, b.x + b.w + 1, b.y - 1, b.y + b.h + 1, VEREDA + alto + 1.2, alt), techo, 1));
      }
    });
    var mesh = new THREE.Mesh(THREE.mergeGeometries(gs), null); mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
  }
  function techoPrisma(THREE, x0, x1, z0, z1, y, alt) {
    var zc = (z0 + z1) / 2, v = [x0, y, z0, x1, y, z0, x1, y + alt, zc, x0, y, z0, x1, y + alt, zc, x0, y + alt, zc,
      x1, y, z1, x0, y, z1, x0, y + alt, zc, x1, y, z1, x0, y + alt, zc, x1, y + alt, zc,
      x0, y, z1, x0, y, z0, x0, y + alt, zc, x1, y, z0, x1, y, z1, x1, y + alt, zc];
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v), 3)); g.computeVertexNormals();
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); return g;
  }
  function plano(b) { return /oficina|comisaria|hospital/.test(b.type); }
  function tonoMuro(b) {
    if (b.type === "hospital") return "#E8E2D4"; if (b.type === "comisaria") return "#A8A49C"; if (b.type === "oficina") return "#B8AC9A"; if (b.type === "colegio") return "#B87A5A";
    return { "#B5523B": "#8E4A38", "#C9A27A": "#C8B08C", "#8C4A3A": "#6E3E32", "#D8C3A0": "#D8C8A8", "#A86A4A": "#B88A6E", "#9C5B3E": "#9A6450" }[(b.wall || "").toUpperCase()] || "#B8A890";
  }
  function tonoTecho(b) { return { "#B87333": "#8E5240", "#5E8C7A": "#6E6660", "#5B4A5E": "#5E5860", "#8A3B2A": "#8A4434" }[(b.roof || "").toUpperCase()] || "#8A4434"; }

  // Detalle de una manzana: se arma en pasos (un edificio por paso) y al final se junta en pocas mallas
  function pasosDetalle(THREE, mz, S) {
    var R = M.Realista, lotes = new R.Lotes(), pasos = [], mundo = S.mundo;
    mz.edificios.forEach(function (b) {
      pasos.push(function () {
        var norte = Math.abs(b.door.y - b.y) < Math.abs(b.door.y - (b.y + b.h));
        var lat = [];
        if (b.x - mz.x0 < 12) lat.push("oeste"); if (mz.x1 - (b.x + b.w) < 12) lat.push("este");
        var pisos = b.floors, tipo = b.type;
        R.edificio({ lotes: lotes, x0: b.x, x1: b.x + b.w, z: norte ? b.y : b.y + b.h, mira: norte ? -1 : 1, fondo: b.h / E, pisos: pisos, altoPiso: PISO / E,
          matMuro: materialMuro(b, THREE, S.cache), matTecho: materialTecho(b, THREE, S.cache), matToldo: materialToldo(b, THREE, S.cache),
          techo: plano(b) ? "plano" : "tejas", tienda: tipo === "comercio", laterales: lat, semilla: b.id * 31 + 7,
          balcon: tipo === "casa" && pisos >= 3 && (b.id % 3 === 0) ? 1 : tipo === "oficina" && b.id % 2 === 0 ? 2 : null, altoTecho: tipo === "casa" ? 3.2 : 2.6 });
      });
    });
    pasos.push(function () {
      var g = new THREE.Group(); g.position.y = VEREDA;
      lotes.mallas().forEach(function (mm) { g.add(mm); });
      return g;
    });
    return pasos;
  }

  function crear(THREE, mundo, paleta) {
    var K = M.KitReal.crear(THREE, paleta, { nieblaReal: [80 * E, 420 * E], radioSombra: null });
    var S = COMPARTIDO, T = mundo.T, cerca = true;
    // primero se preparan las texturas (de a una por cuadro) y después la ciudad; mientras, el aviso "Preparando la calle…"
    K.alDibujar.push(function () {
      if (S) return; var t0 = performance.now();
      while (performance.now() - t0 < 30) { if (M.Realista.prepararPaso()) { S = COMPARTIDO = COMPARTIDO || construirCompartido(THREE, mundo); K.compartido = S; break; } }
    });
    var cargandoKit = K.cargando;
    K.cargando = function () { return !S || cargandoKit() || cerca; };
    // altura del suelo bajo los pies: veredas de las manzanas (los puentes son casi a ras)
    K.alturaSuelo = function (x, z) {
      if (!S) return 0;
      var bx = Math.floor((x - mundo.VX[0] - T / 2) / (6 * T)), by = Math.floor((z - mundo.HY[0] - T / 2) / (5 * T));
      var mz = S.manzanas[by * (mundo.VX.length - 1) + bx];
      if (mz && x >= mz.x0 && x <= mz.x1 && z >= mz.z0 && z <= mz.z1) return mz.tipo === "plaza" ? VEREDA - 0.05 : VEREDA;
      if (Math.abs(z - mundo.CANAL_Y) < T / 2 && z < mundo.CANAL_Y + 6) return 0.25;
      return 0;
    };
    // cada toma: el grupo de la ciudad se muda a esta escena; se eligen las manzanas con detalle
    K.alDibujar.push(function (cam, noche, foco, I) {
      if (!S) return;
      if (S.ciudad.parent !== K.escena) K.escena.add(S.ciudad);
      var ahora = performance.now(), faltaCerca = false, cal = M.KitReal.calidad(), rd = cal.detalle || 300, alto = cam.pos[1] > 160;   // desde muy arriba: todo lejano (se ve chico)
      S.manzanas.forEach(function (mz) {
        var dx = Math.max(mz.x0 - foco.x, 0, foco.x - mz.x1), dz = Math.max(mz.z0 - foco.z, 0, foco.z - mz.z1), d = Math.hypot(dx, dz);
        var quiere = !alto && d < rd && mz.edificios.length;
        if (d < 60 && quiere && !mz.detalle) faltaCerca = true;
        if (quiere) mz.usada = ahora;
        if (quiere && !mz.detalle && !mz.cola) { mz.cola = pasosDetalle(THREE, mz, S); S.cola.push(mz); }
        var usa = quiere && mz.detalle;
        if (mz.detalle) mz.detalle.visible = !!usa;
        if (mz.lejana) mz.lejana.visible = !usa;
      });
      // un paso de armado por cuadro (la manzana más cercana primero)
      if (S.cola.length) {
        S.cola.sort(function (a, b) { return Math.hypot((a.x0 + a.x1) / 2 - foco.x, (a.z0 + a.z1) / 2 - foco.z) - Math.hypot((b.x0 + b.x1) / 2 - foco.x, (b.z0 + b.z1) / 2 - foco.z); });
        var mz0 = S.cola[0], paso = mz0.cola.shift(), t0 = performance.now();
        while (paso) {
          var r = paso();
          if (r) { mz0.detalle = r; r.visible = false; S.ciudad.add(r); mz0.cola = null; S.cola.shift(); break; }
          if (performance.now() - t0 > (cerca ? 40 : 12)) break;   // no más de ~12 ms por cuadro (40 mientras se muestra el aviso)
          paso = mz0.cola.shift();
        }
      }
      // liberar memoria: manzanas con detalle que ninguna de las dos escenas pide hace más de 20 s
      S.manzanas.forEach(function (mz) {
        if (!mz.detalle || ahora - (mz.usada || 0) < 20000) return;
        S.ciudad.remove(mz.detalle); mz.detalle.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); mz.detalle = null;
      });
      cerca = faltaCerca && !alto;
      S.faroles.poner(noche, foco);
      S.matLejos.userData.noche.value = noche;
    });
    K.alLuz.push(function (posSol, foto, nocheK) {
      if (!S) return;
      var hh = foto.minutoDelDia / 60;
      S.agujas.forEach(function (a) { a.h.rotation.z = -((hh % 12) / 12) * Math.PI * 2; a.m.rotation.z = -((foto.minutoDelDia % 60) / 60) * Math.PI * 2; });
    });
    K.pendientes = function () { return S ? S.cola.length : -1; };
    K.compartido = S;
    return K;
  }

  M.CiudadReal = { crear: crear, PISO: PISO, VEREDA: VEREDA };
})(typeof window !== "undefined" ? window : globalThis);

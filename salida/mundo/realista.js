/* =========================================================
 *  Salida · Mundo — piezas del estilo realista (cielo, luz, calle, edificios, árboles)
 *
 *  Reemplaza al estilo pintado (kit3d.js) cuando se activa la opción realista.
 *  Usa los mismos módulos puros de siempre: reloj → Sol.posicion → Iluminacion.calcular.
 *
 *  Términos:
 *   - material físico (MeshStandardMaterial): la luz se calcula con color, rugosidad y relieve,
 *     como en un videojuego realista (en vez de los 3 tonos del estilo pintado).
 *   - mapa de entorno: una foto del cielo alrededor que los materiales usan como luz ambiente
 *     y para sus reflejos (el vidrio refleja el cielo). Se arma con PMREMGenerator y solo se
 *     rehace cuando la luz cambia lo suficiente (es caro).
 *   - tono de cámara (tone mapping, ACES): comprime las luces fuertes como una cámara de cine, para
 *     que el sol no "queme" y la noche no quede plana. Lo propio (cielo) pasa por el mismo tono.
 *   - sombra de contacto: mancha oscura suave justo donde un objeto toca el suelo; une los pies al piso.
 *
 *  Unidades: las del juego. Una persona mide 7,6 → E = 4,2 unidades por metro.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var E = 7.6 / 1.81;

  // ---- renderizador ---------------------------------------------------------------------------
  function prepararRenderer(r, calidad) {
    var T = raiz.THREE;
    r.outputColorSpace = T.SRGBColorSpace;
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;   // en r188 el filtro PCF ya suaviza (radio en shadow.radius)
  }

  // ---- cielo ----------------------------------------------------------------------------------
  // Cúpula con degradado (cénit → horizonte, más cálido del lado del sol), disco y halo del sol,
  // nubes de ruido y, bajo el horizonte, el color del suelo (para los reflejos del entorno).
  var GLSL_CIELO = [
    "uniform vec3 uCenit, uHorizonte, uHorizonteSol, uHalo, uSuelo, uSol, uNubeLuz, uNubeSombra, uLuna; uniform float uHaloFuerza, uDisco, uNubes, uBrillo, uOscuridad, uLunaFase; uniform vec2 uDeriva;",
    "varying vec3 vDir;",
    "float hashN(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
    "float ruidoN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hashN(i), hashN(i+vec2(1,0)), f.x), mix(hashN(i+vec2(0,1)), hashN(i+vec2(1,1)), f.x), f.y); }",
    "float fbm(vec2 p){ float t = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ t += ruidoN(p)*a; p *= 2.03; a *= 0.5; } return t; }",
    "void main(){",
    "  vec3 d = normalize(vDir); float h = d.y;",
    "  float ladoSol = pow(max(0.0, dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSol.x, 0.0, uSol.z) + 1e-5))) * 0.5 + 0.5, 2.2);",
    "  vec3 hor = mix(uHorizonte, uHorizonteSol, ladoSol);",
    "  vec3 c = mix(hor, uCenit, pow(clamp(h, 0.0, 1.0), 0.55));",
    "  float cs = max(0.0, dot(d, normalize(uSol)));",
    "  c += uHalo * uHaloFuerza * (pow(cs, 8.0) * 0.6 + pow(cs, 64.0) * 0.8);",
    "  c += uHalo * uDisco * smoothstep(0.9995, 0.99975, cs) * 12.0;",
    "  // estrellas (se encienden con la oscuridad) y luna con su halo",
    "  vec3 q = d * 300.0; vec3 ci = floor(q); float hs = fract(sin(dot(ci, vec3(12.9898, 78.233, 37.719))) * 43758.5453);",
    "  float est = step(0.9965, hs) * smoothstep(0.5, 0.0, length(fract(q) - 0.5)) * (0.5 + 0.5 * fract(hs * 91.0));",
    "  c += vec3(0.85, 0.9, 1.0) * est * uOscuridad * smoothstep(0.02, 0.15, h) * 1.6;",
    "  float cl = max(0.0, dot(d, normalize(uLuna)));",
    "  c += vec3(0.9, 0.93, 1.0) * (smoothstep(0.99985, 0.99992, cl) * 3.0 * (0.35 + 0.65 * uLunaFase) + pow(cl, 90.0) * 0.18 * uLunaFase) * smoothstep(-0.02, 0.03, uLuna.y) * max(uOscuridad, 0.15);",
    "  if (h > 0.0) {",
    "    vec2 uv = d.xz / (h + 0.12) * 0.9 + uDeriva;",
    "    float f = (fbm(uv) - 0.48) * 2.2 + 0.5, umbral = mix(0.66, 0.12, uNubes);",
    "    float n = smoothstep(umbral, umbral + 0.25, f) * smoothstep(0.0, 0.12, h);",
    "    float grosor = fbm(uv + normalize(uSol.xz + 1e-5) * 0.06);",
    "    vec3 nube = mix(uNubeLuz, uNubeSombra, clamp((grosor - f) * 3.0 + 0.45, 0.0, 1.0));",
    "    nube += uHalo * uHaloFuerza * pow(cs, 6.0) * 0.8;",
    "    c = mix(c, nube, n * 0.92);",
    "  }",
    "  c = mix(c, uSuelo, smoothstep(0.0, -0.06, h));",
    "  gl_FragColor = vec4(c * uBrillo, 1.0);",
    "  #include <tonemapping_fragment>",
    "  #include <colorspace_fragment>",
    "}"].join("\n");

  function crearCielo() {
    var T = raiz.THREE, C = function (h) { return new T.Color(h || "#000000"); };
    var U = { uCenit: { value: C() }, uHorizonte: { value: C() }, uHorizonteSol: { value: C() }, uHalo: { value: C() }, uSuelo: { value: C("#5A5550") },
      uSol: { value: new T.Vector3(0, 1, 0) }, uNubeLuz: { value: C("#FFFFFF") }, uNubeSombra: { value: C("#8A94A8") }, uHaloFuerza: { value: 0 }, uDisco: { value: 1 },
      uNubes: { value: 0.3 }, uBrillo: { value: 1.0 }, uDeriva: { value: new T.Vector2() }, uLuna: { value: new T.Vector3(0, -1, 0) }, uLunaFase: { value: 0 }, uOscuridad: { value: 0 } };
    var mat = new T.ShaderMaterial({ uniforms: U, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
      fragmentShader: GLSL_CIELO });
    var malla = new T.Mesh(new T.SphereGeometry(1000, 32, 16), mat); malla.frustumCulled = false; malla.renderOrder = -10;
    return { malla: malla, U: U };
  }

  // ---- luz del momento ------------------------------------------------------------------------
  /**
   * Crea sol + cielo + entorno para una escena. Cada cuadro: luz.poner(foto, foco, amb)
   *  foto: reloj.foto() · foco: {x, z} (la sombra del sol se centra allí) · amb: {nubosidad}
   */
  function crearLuz(renderer, escena, op) {
    op = op || {}; var T = raiz.THREE, CF = M.CONFIG;
    var cielo = crearCielo(); escena.add(cielo.malla);
    var sol = new T.DirectionalLight("#FFFFFF", 3); sol.castShadow = true;
    var lado = op.sombra || 2048; sol.shadow.mapSize.set(lado, lado);
    var sc = sol.shadow.camera, r = op.radioSombra || 18 * E; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 260 * E;
    sol.shadow.bias = -0.00015; sol.shadow.normalBias = 0.06; sol.shadow.radius = 2;
    escena.add(sol); escena.add(sol.target);
    // entorno: una escena aparte con una copia del cielo, fotografiada en todas direcciones
    var pmrem = new T.PMREMGenerator(renderer), escCielo = new T.Scene(), copia = new T.Mesh(cielo.malla.geometry, cielo.malla.material);
    escCielo.add(copia); var entorno = null, claveEntorno = "";
    escena.fog = new T.Fog("#C8D4E0", 45 * E, 300 * E);
    var dirSol = new T.Vector3(), dirLuz = new T.Vector3(0, 1, 0);

    function poner(foto, foco, amb) {
      amb = amb || {};
      var ps = M.Sol.posicion(foto, CF.latitud, CF.diasPorAnio), L = M.Luna ? M.Luna.posicion(foto, CF.latitud, CF.diasPorAnio, ps) : null;
      var I = M.Iluminacion.calcular(ps, L, amb), h = ps.hacia;
      dirSol.set(h.este, h.arriba, h.sur).normalize();
      var U = cielo.U, nub = amb.nubosidad == null ? 0.3 : amb.nubosidad;
      U.uCenit.value.set(I.cenit); U.uHorizonte.value.set(I.horizonte); U.uHorizonteSol.value.set(I.horizonteSol); U.uHalo.value.set(I.halo);
      U.uBrillo.value = 1 - 0.28 * (amb.lluvia || 0);   // cielo de lluvia: más apagado
      U.uHaloFuerza.value = I.haloFuerza; U.uDisco.value = I.discoVisible ? 1 : 0; U.uSol.value.copy(dirSol); U.uNubes.value = Math.max(0.12, nub);
      U.uDeriva.value.set((foto.t % (7 * 86400)) * 0.00012, (foto.t % (7 * 86400)) * 0.00005);
      var luzNube = M.Iluminacion.mezclar(M.Iluminacion.mezclar(I.luz, "#FFFFFF", 0.5), "#000000", Math.min(0.92, I.oscuridad * 0.9));
      U.uNubeLuz.value.set(luzNube); U.uNubeSombra.value.set(M.Iluminacion.mezclar(M.Iluminacion.mezclar(I.cenit, I.horizonte, 0.5), "#000000", 0.35));
      U.uSuelo.value.set(M.Iluminacion.mezclar("#5A5550", "#000000", I.oscuridad * 0.9));
      // sol: intensidad física aproximada; bajo el horizonte no hay luz directa (queda el cielo)
      var arriba = Math.max(0, Math.min(1, (ps.altura + 1) / 4));
      // atardecer: luz cálida, pero mezclada con blanco para no teñir todo de rojo
      sol.color.set(M.Iluminacion.mezclar(I.luz, "#FFF2E2", 0.3)); sol.intensity = 1.45 * I.intensidad * arriba;
      var dir = dirSol;
      // de noche la luz directa es la de la luna (azulada, débil, según su fase y altura)
      U.uOscuridad.value = I.oscuridad; U.uLunaFase.value = L ? L.fraccion : 0;
      if (L) U.uLuna.value.set(L.hacia.este, L.hacia.arriba, L.hacia.sur).normalize();
      if (arriba <= 0.02 && L && L.altura > 0) {
        dir = U.uLuna.value; sol.color.set("#A8BCE8");
        sol.intensity = 0.32 * (0.25 + 0.75 * L.fraccion) * Math.min(1, L.altura / 12) * (1 - 0.8 * nub);
      }
      dirLuz.copy(dir); centrar(foco);
      sol.castShadow = sol.intensity > 0.02;
      escena.environmentIntensity = escena.userData.envBase = 0.55 + 0.45 * I.intensidadCielo * (1 - I.oscuridad * 0.85);
      escena.fog.color.set(M.Iluminacion.mezclar(I.horizonte, I.cenit, 0.16));
      // el entorno se rehace solo si la luz cambió bastante (altura del sol en pasos de 1,5°, nubes en pasos de 0,1)
      var clave = Math.round(ps.altura / 1.5) + ":" + Math.round(ps.azimut / 6) + ":" + Math.round(nub * 10) + ":" + Math.round((L ? L.altura : 0) / 5) + ":" + Math.round((amb.niebla || 0) * 5);
      if (clave !== claveEntorno) {
        claveEntorno = clave; var viejo = entorno;
        U.uDisco.value = 0;                                           // el disco del sol no va en el entorno (lo pone la luz directa)
        entorno = pmrem.fromScene(escCielo, 0.02); escena.environment = entorno.texture;
        U.uDisco.value = I.discoVisible ? 1 : 0;
        if (viejo) viejo.dispose();
      }
      return { I: I, ps: ps, L: L };
    }
    // la sombra del sol cubre un cuadrado alrededor de lo que se mira (se llama en cada toma)
    function centrar(foco) {
      var fx = foco ? foco.x : 0, fz = foco ? foco.z : 0, k = sc.far * 0.5;
      sol.target.position.set(fx, 0, fz); sol.position.set(fx + dirLuz.x * k, dirLuz.y * k, fz + dirLuz.z * k);
    }
    // liberar lo que vive en la tarjeta de video y no cuelga de la escena (entorno, generador, mapa de sombras)
    function soltar() { if (entorno) entorno.dispose(); entorno = null; pmrem.dispose(); if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } }
    return { poner: poner, centrar: centrar, sol: sol, cielo: cielo, soltar: soltar };
  }

  // ---- geometría con texturas a escala del mundo -----------------------------------------------
  // Un "lote" junta muchas cajas del mismo material en una sola malla (mucho más rápido de dibujar).
  // Las coordenadas de textura salen de la posición en el mundo: el ladrillo mide lo mismo en todas partes.
  function Lote(material) { this.mat = material; this.geos = []; }
  Lote.prototype.caja = function (x0, y0, z0, x1, y1, z1) {
    var T = raiz.THREE, g = new T.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); this.geos.push(uvMundo(g, this.mat)); return this;
  };
  Lote.prototype.geo = function (g, sinUV) { this.geos.push(sinUV ? g : uvMundo(g, this.mat)); return this; };
  Lote.prototype.malla = function (sombra) {
    var T = raiz.THREE; if (!this.geos.length) return null;
    var g = T.mergeGeometries(this.geos.map(function (x) { return x.index ? x.toNonIndexed() : x; }));
    var m = new T.Mesh(g, this.mat); m.castShadow = sombra !== false; m.receiveShadow = true; return m;
  };
  /** Varios lotes a la vez, uno por material (para juntar muchos edificios en pocas mallas). */
  function Lotes() { this.lista = []; }
  Lotes.prototype.de = function (mat) {
    for (var i = 0; i < this.lista.length; i++) if (this.lista[i].mat === mat) return this.lista[i];
    var l = new Lote(mat); this.lista.push(l); return l;
  };
  Lotes.prototype.mallas = function () { return this.lista.map(function (l) { return l.malla(); }).filter(Boolean); };
  function uvMundo(g, mat) {
    var p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, k = 1 / (((mat && mat.userData.metros) || 1) * E);
    for (var i = 0; i < p.count; i++) {
      var ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i) * k, p.getZ(i) * k);
      else if (ax >= az) uv.setXY(i, p.getZ(i) * k, p.getY(i) * k);
      else uv.setXY(i, p.getX(i) * k, p.getY(i) * k);
    }
    return g;
  }

  // ---- materiales compartidos -----------------------------------------------------------------
  var MAT = null;
  // Tamaño de las texturas según la calidad (256 en equipos modestos: 4 veces menos trabajo y memoria)
  function ladoTextura() { return (M.KitReal && M.KitReal.calidad().textura) || 512; }
  /** Prepara las texturas de a una (para no trabar el juego): devuelve true cuando ya están todas. */
  var porPreparar = null;
  function prepararPaso() {
    if (MAT) return true;
    if (!porPreparar) porPreparar = ["ladrillo", "estuco", "piedra", "madera", "tejas", "asfalto", "baldosa", "hormigon", "cesped", "corteza", "tapa"];
    var n = porPreparar.shift(); if (n) { M.Texturas.generar(n, n === "corteza" || n === "tapa" ? 256 : ladoTextura()); return false; }
    materiales(); return true;
  }
  function materiales() {
    if (MAT) return MAT;
    var T = raiz.THREE, X = M.Texturas, ld = ladoTextura(), o = function (extra) { var r = { lado: ld }; for (var k in extra) r[k] = extra[k]; return r; };
    MAT = {
      ladrillo: X.material("ladrillo", o()), estuco: X.material("estuco", o()), estucoRosa: X.material("estuco", o({ tinte: "#F2C8B8" })),
      piedra: X.material("piedra", o()), madera: X.material("madera", o()), tejas: X.material("tejas", o()), asfalto: X.material("asfalto", o({ relieve: 0.6 })),
      baldosa: X.material("baldosa", o()), hormigon: X.material("hormigon", o()), corteza: X.material("corteza", { lado: 256 }), tapa: X.material("tapa", { lado: 256 }),
      marco: new T.MeshStandardMaterial({ color: "#E8E4DA", roughness: 0.55 }),
      vidrio: new T.MeshStandardMaterial({ color: "#1E262C", roughness: 0.06, metalness: 0.0, envMapIntensity: 1.6 }),
      metal: new T.MeshStandardMaterial({ color: "#5A5E62", roughness: 0.45, metalness: 0.85 }),
      fierro: new T.MeshStandardMaterial({ color: "#26282A", roughness: 0.5, metalness: 0.7 }),
      pintura: new T.MeshStandardMaterial({ color: "#EDEBE4", roughness: 0.5 }),
      tierra: X.material("hormigon", o({ tinte: "#6A5440", relieve: 2 })), cesped: X.material("cesped", o()),
      pasto: new T.MeshStandardMaterial({ color: "#5E8A34", roughness: 0.85, side: T.DoubleSide }),
      toldo: new T.MeshStandardMaterial({ color: "#7A2E28", roughness: 0.92, side: T.DoubleSide }),
    };
    // con lluvia se mojan: el suelo junta charcos; muros y techos solo se oscurecen y brillan
    var A = M.Ambiente;
    if (A) {
      ["asfalto", "baldosa", "hormigon"].forEach(function (k) { A.mojable(MAT[k], { charcos: true, absorbe: 0.5 }); });
      ["ladrillo", "estuco", "estucoRosa", "piedra", "madera", "tejas", "tierra", "corteza"].forEach(function (k) { A.mojable(MAT[k], { absorbe: 0.4 }); });
      A.mojable(MAT.cesped, { absorbe: 0.25 });
    }
    return MAT;
  }

  // ---- calle ------------------------------------------------------------------------------------
  /** Calle a lo largo del eje X (este-oeste). op: { x0, x1, ancho (m), vereda (m), zc (centro, unidades) } */
  function calle(op) {
    var T = raiz.THREE, m = materiales(), g = new T.Group(), x0 = op.x0, x1 = op.x1, zc = op.zc || 0;
    var a = (op.ancho || 7) * E / 2, v = (op.vereda || 3) * E, alto = 0.15 * E, sol = 0.2 * E;
    var asf = new Lote(m.asfalto).caja(x0, -0.2, zc - a, x1, 0, zc + a);
    var sole = new Lote(m.hormigon), ver = new Lote(m.baldosa);
    [-1, 1].forEach(function (s) {
      var zi = zc + s * a, ze = zc + s * (a + v);
      sole.caja(x0, -0.4, Math.min(zi, zi + s * sol), x1, alto, Math.max(zi, zi + s * sol));
      ver.caja(x0, -0.4, Math.min(zi + s * sol, ze), x1, alto - 0.02, Math.max(zi + s * sol, ze));
    });
    [asf, sole, ver].forEach(function (l) { var mm = l.malla(false); g.add(mm); });
    // línea central segmentada (pintura blanca gastada)
    var lin = new Lote(m.pintura);
    for (var x = x0 + 2 * E; x < x1; x += 6 * E) lin.caja(x, 0.004, zc - 0.06 * E, x + 3 * E, 0.02, zc + 0.06 * E);
    var ml = lin.malla(false); ml.material = m.pintura.clone(); ml.material.roughness = 0.75; ml.material.color.set("#D8D6CE"); g.add(ml);
    // tapa de alcantarilla
    var tapa = new T.Mesh(new T.CircleGeometry(0.4 * E, 32).rotateX(-Math.PI / 2), m.tapa); tapa.position.set(x0 + (x1 - x0) * 0.45, 0.02, zc + a * 0.45); tapa.receiveShadow = true; g.add(tapa);
    // manchas suaves sobre el asfalto (rompen la repetición de la textura)
    var mancha = manchaTextura(), mm2 = new T.MeshBasicMaterial({ map: mancha, color: "#000000", transparent: true, opacity: 0.22, depthWrite: false });
    for (var i = 0; i < 14; i++) {
      var r = (0.8 + 2.2 * frac(i * 0.61)) * E, p = new T.Mesh(new T.PlaneGeometry(r * 2, r * 1.3).rotateX(-Math.PI / 2), mm2);
      p.position.set(x0 + (x1 - x0) * frac(i * 0.37 + 0.1), 0.01 + i * 0.001, zc + (frac(i * 0.73) - 0.5) * a * 1.6); p.rotation.y = i; g.add(p);
    }
    return g;
  }
  function frac(x) { return x - Math.floor(x); }
  var texMancha = null;
  function manchaTextura() {
    if (texMancha) return texMancha;
    var T = raiz.THREE, n = 64, d = new Uint8Array(n * n * 4);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var u = x / n - 0.5, v = y / n - 0.5, r = Math.sqrt(u * u + v * v) * 2, w = M.Texturas.fbm(x / n, y / n, 4, 3, 5);
      var a = Math.max(0, 1 - r) * (0.4 + w), i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.min(255, a * a * 255);
    }
    texMancha = new T.DataTexture(d, n, n); texMancha.needsUpdate = true; return texMancha;
  }
  // Sombra de contacto (mancha radial oscura) — se pone bajo los pies de cada persona
  var texContacto = null;
  function sombraContacto(radio) {
    var T = raiz.THREE;
    if (!texContacto) {
      var n = 64, d = new Uint8Array(n * n * 4);
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) { var u = (x + 0.5) / n - 0.5, v = (y + 0.5) / n - 0.5, r = Math.min(1, Math.sqrt(u * u + v * v) * 2), i = (y * n + x) * 4; d[i + 3] = Math.pow(1 - r, 2.2) * 255; }
      texContacto = new T.DataTexture(d, n, n); texContacto.needsUpdate = true;
    }
    var m = new T.Mesh(new T.PlaneGeometry(radio * 2, radio * 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: texContacto, transparent: true, depthWrite: false, opacity: 0.55, toneMapped: false }));
    m.renderOrder = 1; return m;
  }

  // ---- edificio -----------------------------------------------------------------------------------
  /**
   * Edificio con fachada hacia -Z (norte) o +Z (sur).
   * op: { x0, x1, z (línea de fachada), fondo (m), pisos, altoPiso (m), material ("ladrillo"|"estuco"|"estucoRosa"),
   *       mira (-1 norte | 1 sur), puerta (índice de vano), balcon (piso, o null), techo ("tejas"|"plano") }
   */
  function edificio(op) {
    var T = raiz.THREE, m = materiales(), g = new T.Group();
    var s = op.mira || -1, x0 = op.x0, x1 = op.x1, zf = op.z, fondo = (op.fondo || 10) * E, hp = (op.altoPiso || 3.2) * E, pisos = op.pisos || 2;
    var esp = 0.32 * E, zi = zf - s * esp, zb = zf - s * fondo, H = hp * pisos, zMin = Math.min(zf, zb), zMax = Math.max(zf, zb);
    var LL = op.lotes ? function (mm) { return op.lotes.de(mm); } : function (mm) { return new Lote(mm); };
    var muro = LL(op.matMuro || m[op.material || "ladrillo"]), piedra = LL(op.matPiedra || m.piedra), marco = LL(m.marco), vidrio = LL(m.vidrio), madera = LL(op.matPuerta || m.madera);
    // de noche algunas ventanas tienen la luz prendida (cuáles, según su número: siempre las mismas)
    var V = M.Ambiente ? M.Ambiente.materialesVentana() : null, luzC = LL(V ? V.calida : m.vidrio), luzF = LL(V ? V.fria : m.vidrio), nVent = 0, sem = op.semilla || Math.round(x0 * 7 + zf * 3);
    var zA = Math.min(zf, zi), zB = Math.max(zf, zi);
    // cuerpo (muros laterales y trasero)
    muro.caja(x0, 0, Math.min(zi, zb), x0 + esp, H, Math.max(zi, zb)).caja(x1 - esp, 0, Math.min(zi, zb), x1, H, Math.max(zi, zb)).caja(x0, 0, Math.min(zb, zb + s * esp), x1, H, Math.max(zb, zb + s * esp));
    // fachada con vanos: cada piso = antepecho + franja de ventanas (machones entre vanos) + dintel
    var ancho = x1 - x0, nV = Math.max(2, Math.floor(ancho / (3.1 * E))), paso = ancho / nV, wv = 1.25 * E, hv = 1.7 * E, alf = 0.95 * E, hPuerta = 2.35 * E, wPuerta = 1.15 * E;
    for (var p = 0; p < pisos; p++) {
      var yb = p * hp, esPB = p === 0, base = esPB ? 0.9 * E : alf, top = esPB ? Math.max(hPuerta, base + hv) : alf + hv;
      var vanos = [];
      for (var i = 0; i < nV; i++) {
        var cx = x0 + paso * (i + 0.5), puerta = esPB && i === (op.puerta == null ? Math.floor(nV / 2) : op.puerta), vit = esPB && op.tienda && !puerta;
        var wq = puerta ? wPuerta : vit ? paso * 0.78 : wv;
        vanos.push({ a: cx - wq / 2, b: cx + wq / 2, y0: puerta ? 0 : vit ? 0.5 * E : yb + base, y1: yb + (puerta ? hPuerta : vit ? hPuerta : base + hv), puerta: puerta, vitrina: vit });
      }
      if (esPB && op.tienda) {   // toldos sobre las vitrinas (tela), uno por vano
        var tela = LL(op.matToldo || m.toldo);
        vanos.forEach(function (v) {
          var tg = new T.PlaneGeometry(v.b - v.a + 0.3 * E, 1.25 * E); tg.rotateX(-s * 0.62 - (s < 0 ? 0 : Math.PI)); tg.translate((v.a + v.b) / 2, hPuerta + 0.55 * E, zf + s * 0.5 * E); tela.geo(tg);
        });
      }
      if (esPB) {   // zócalo de piedra (sobresale un poco), cortado en las puertas
        var zx = x0, zz0 = Math.min(zf + s * 0.04 * E, zi), zz1 = Math.max(zf + s * 0.04 * E, zi);
        vanos.forEach(function (v) { if (v.puerta || v.vitrina) { if (v.a > zx) piedra.caja(zx, 0, zz0, v.a, v.vitrina ? 0.5 * E : 0.9 * E, zz1); zx = v.b; if (v.vitrina) piedra.caja(v.a, 0, zz0, v.b, 0.5 * E, zz1); } });
        piedra.caja(zx, 0, zz0, x1, 0.9 * E, zz1);
      }
      // franja baja (antepecho), machones y franja alta (dintel hasta el piso siguiente)
      var yv0 = yb + base, yv1 = yb + top;
      if (!esPB) muro.caja(x0, yb, zA, x1, yv0, zB);
      else muro.caja(x0, 0.9 * E, zA, x1, yv0, zB);
      var xs = x0;
      vanos.forEach(function (v) {
        if (v.a > xs) muro.caja(xs, esPB ? 0.9 * E : yv0, zA, v.a, yv1, zB);
        if (!v.puerta) {
          if (esPB && v.y0 > 0.9 * E) muro.caja(v.a, 0.9 * E, zA, v.b, v.y0, zB);
          if (v.y1 < yv1) muro.caja(v.a, v.y1, zA, v.b, yv1, zB);
          // alféizar de piedra que sobresale, marco y vidrio retranqueados
          piedra.caja(v.a - 0.08 * E, v.y0 - 0.08 * E, Math.min(zf, zf + s * 0.06 * E), v.b + 0.08 * E, v.y0, Math.max(zf - s * 0.2 * E, zf + s * 0.06 * E));
          var zm = zf - s * 0.16 * E, zv = zf - s * 0.2 * E, t = 0.07 * E;
          marco.caja(v.a, v.y0, Math.min(zm, zv), v.a + t, v.y1, Math.max(zm, zv)).caja(v.b - t, v.y0, Math.min(zm, zv), v.b, v.y1, Math.max(zm, zv))
            .caja(v.a, v.y1 - t, Math.min(zm, zv), v.b, v.y1, Math.max(zm, zv)).caja(v.a, v.y0, Math.min(zm, zv), v.b, v.y0 + t, Math.max(zm, zv))
            .caja((v.a + v.b) / 2 - t / 2, v.y0, Math.min(zm, zv), (v.a + v.b) / 2 + t / 2, v.y1, Math.max(zm, zv))
            .caja(v.a, v.y0 + (v.y1 - v.y0) * 0.62, Math.min(zm, zv), v.b, v.y0 + (v.y1 - v.y0) * 0.62 + t * 0.8, Math.max(zm, zv));
          var hv2 = frac(Math.sin(sem * 12.9898 + (nVent++) * 78.233) * 43758.5453), lot = hv2 < 0.42 ? luzC : hv2 < 0.5 ? luzF : vidrio;
          lot.caja(v.a + t, v.y0 + t, Math.min(zv, zv - s * 0.02 * E), v.b - t, v.y1 - t, Math.max(zv, zv - s * 0.02 * E));
        }
        if (v.puerta) {
          if (v.y1 < yv1) muro.caja(v.a, v.y1, zA, v.b, yv1, zB);
          var zp = zf - s * 0.22 * E;
          madera.caja(v.a, 0, Math.min(zp, zp - s * 0.06 * E), v.b, v.y1, Math.max(zp, zp - s * 0.06 * E));
          marco.caja(v.a - 0.1 * E, 0, Math.min(zf, zf + s * 0.05 * E), v.a, v.y1 + 0.1 * E, Math.max(zf, zf + s * 0.05 * E))
            .caja(v.b, 0, Math.min(zf, zf + s * 0.05 * E), v.b + 0.1 * E, v.y1 + 0.1 * E, Math.max(zf, zf + s * 0.05 * E))
            .caja(v.a - 0.1 * E, v.y1, Math.min(zf, zf + s * 0.05 * E), v.b + 0.1 * E, v.y1 + 0.1 * E, Math.max(zf, zf + s * 0.05 * E));
          piedra.caja(v.a - 0.15 * E, 0, Math.min(zf, zf + s * 0.35 * E), v.b + 0.15 * E, 0.16 * E, Math.max(zf, zf + s * 0.35 * E));   // peldaño
        }
        xs = v.b;
      });
      if (xs < x1) muro.caja(xs, esPB ? 0.9 * E : yv0, zA, x1, yv1, zB);
      if (yv1 < yb + hp) muro.caja(x0, yv1, zA, x1, yb + hp, zB);
      // moldura entre pisos
      if (p > 0) piedra.caja(x0, yb - 0.06 * E, Math.min(zf, zf + s * 0.08 * E), x1, yb + 0.12 * E, Math.max(zf - s * 0.1 * E, zf + s * 0.08 * E));
      // balcón: losa + baranda de fierro
      if (op.balcon === p && p > 0) {
        var bx0 = x0 + paso * 0.5 - 1.1 * E, bx1 = x0 + paso * (nV - 0.5) + 1.1 * E, bz = zf + s * 0.95 * E, fierro = LL(m.fierro);
        piedra.caja(bx0, yb - 0.02 * E, Math.min(zf, bz), bx1, yb + 0.16 * E, Math.max(zf, bz));
        fierro.caja(bx0, yb + 1.0 * E, Math.min(bz, bz - s * 0.04 * E), bx1, yb + 1.06 * E, Math.max(bz, bz - s * 0.04 * E));
        for (var bx = bx0; bx <= bx1 + 0.01; bx += 0.12 * E) fierro.caja(bx, yb + 0.16 * E, Math.min(bz, bz - s * 0.02 * E), bx + 0.02 * E, yb + 1.0 * E, Math.max(bz, bz - s * 0.02 * E));
        [bx0, bx1].forEach(function (xx) { fierro.caja(xx, yb + 1.0 * E, Math.min(zf, bz), xx + 0.04 * E, yb + 1.06 * E, Math.max(zf, bz)); });
        if (!op.lotes) g.add(fierro.malla());
      }
    }
    // cornisa y techo de tejas a dos aguas (cumbrera paralela a la calle)
    piedra.caja(x0 - 0.1 * E, H, Math.min(zf + s * 0.3 * E, zb - s * 0.3 * E), x1 + 0.1 * E, H + 0.3 * E, Math.max(zf + s * 0.3 * E, zb - s * 0.3 * E));
    var techo = LL(op.matTecho || m.tejas), prof = zMax - zMin + 0.8 * E, alt = Math.min(prof * 0.32, (op.altoTecho || 3.2) * E), zc = (zMin + zMax) / 2, largo = Math.sqrt(Math.pow(prof / 2, 2) + alt * alt), ang = Math.atan2(alt, prof / 2);
    if (op.techo === "plano") {   // azotea: losa de hormigón con pretil, y alguna caja de máquinas
      var hor = LL(m.hormigon), yT = H + 0.3 * E;
      hor.caja(x0, H, zMin, x1, yT - 0.02, zMax);
      hor.caja(x0 - 0.1 * E, yT, zMin - 0.1 * E, x1 + 0.1 * E, yT + 0.9 * E, zMin + 0.15 * E).caja(x0 - 0.1 * E, yT, zMax - 0.15 * E, x1 + 0.1 * E, yT + 0.9 * E, zMax + 0.1 * E)
        .caja(x0 - 0.1 * E, yT, zMin, x0 + 0.15 * E, yT + 0.9 * E, zMax).caja(x1 - 0.15 * E, yT, zMin, x1 + 0.1 * E, yT + 0.9 * E, zMax);
      var cmx = x0 + (x1 - x0) * 0.62, cmz = zc; hor.caja(cmx, yT, cmz - 1.4 * E, cmx + 2.6 * E, yT + 2.1 * E, cmz + 1.4 * E);
      alt = 0;
    }
    [-1, 1].forEach(function (lado) {
      if (op.techo === "plano") return;
      var ge = new T.BoxGeometry(x1 - x0 + 0.5 * E, 0.12 * E, largo); ge.rotateX(lado * ang); ge.translate((x0 + x1) / 2, H + 0.3 * E + alt / 2, zc + lado * prof / 4);
      var uv = ge.attributes.uv, pos = ge.attributes.position, k = 1 / (m.tejas.userData.metros * E);
      for (var i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * k, (pos.getY(i) - H) * k / Math.sin(ang) * 0.9);   // tejas siguiendo la pendiente
      techo.geo(ge, true);
    });
    if (alt > 0) [x0, x1 - esp].forEach(function (xh) {   // hastiales: triángulos que cierran el techo a los lados
      var hg = new T.BufferGeometry(), y0h = H + 0.3 * E, v = [];
      [[xh, 1], [xh + esp, -1]].forEach(function (q) {
        var xx = q[0]; v.push(xx, y0h, zMin, xx, y0h, zMax, xx, y0h + alt * 0.97, zc);
      });
      hg.setAttribute("position", new T.BufferAttribute(new Float32Array(v), 3)); hg.setIndex([0, 1, 2, 3, 5, 4, 0, 4, 1, 0, 3, 4, 1, 5, 2, 1, 4, 5, 2, 3, 0, 2, 5, 3]);
      hg = hg.toNonIndexed(); hg.computeVertexNormals(); hg.setAttribute("uv", new T.BufferAttribute(new Float32Array(hg.attributes.position.count * 2), 2)); muro.geo(hg);
    });
    // ventanas en los costados que dan a una calle (aplicadas sobre el muro: marco, vidrio y alféizar)
    (op.laterales || []).forEach(function (lx) {
      var sx = lx === "oeste" ? -1 : 1, xw = sx < 0 ? x0 : x1, nz = Math.max(1, Math.floor((zMax - zMin) / (3.4 * E)));
      for (var pp = 0; pp < pisos; pp++) for (var k = 0; k < nz; k++) {
        var zc3 = zMin + (zMax - zMin) * (k + 0.5) / nz, y0w = pp * hp + alf, y1w = y0w + hv, t3 = 0.07 * E, xo = xw + sx * 0.02 * E, xo2 = xw + sx * 0.1 * E;
        var lot3 = frac(Math.sin(sem * 3.1 + (nVent++) * 78.233) * 43758.5453) < 0.35 ? luzC : vidrio;
        lot3.caja(Math.min(xw, xo), y0w, zc3 - wv / 2, Math.max(xw, xo), y1w, zc3 + wv / 2);
        marco.caja(Math.min(xw, xo2), y0w, zc3 - wv / 2 - t3, Math.max(xw, xo2), y1w, zc3 - wv / 2).caja(Math.min(xw, xo2), y0w, zc3 + wv / 2, Math.max(xw, xo2), y1w, zc3 + wv / 2 + t3)
          .caja(Math.min(xw, xo2), y1w, zc3 - wv / 2 - t3, Math.max(xw, xo2), y1w + t3, zc3 + wv / 2 + t3);
        piedra.caja(Math.min(xw, xw + sx * 0.18 * E), y0w - 0.1 * E, zc3 - wv / 2 - 0.1 * E, Math.max(xw, xw + sx * 0.18 * E), y0w, zc3 + wv / 2 + 0.1 * E);
      }
    });
    // canaleta y bajada de aguas (metal)
    var metal = LL(m.metal), zc2 = zf + s * 0.42 * E;
    var can = new T.CylinderGeometry(0.08 * E, 0.08 * E, x1 - x0 + 0.4 * E, 8); can.rotateZ(Math.PI / 2); can.translate((x0 + x1) / 2, H + 0.3 * E, zc2); metal.geo(can);
    var baj = new T.CylinderGeometry(0.05 * E, 0.05 * E, H + 0.3 * E, 8); baj.translate(x1 - 0.25 * E, (H + 0.3 * E) / 2, zf + s * 0.1 * E); metal.geo(baj);
    if (op.lotes) return null;
    [muro, piedra, marco, vidrio, luzC, luzF, madera, techo, metal].forEach(function (l) { var mm = l.malla(); if (mm) g.add(mm); });
    return g;
  }

  // ---- árbol -----------------------------------------------------------------------------------------
  // Tronco y ramas como cilindros que se afinan (recursivo), hojas en racimos de "tarjetas" con transparencia.
  // El viento mueve las hojas y la punta de las ramas según el reloj (uniforme uViento, lo fija quien dibuja).
  var viento = { value: 0 }, pelado = { value: 0 }, hojasMats = [];
  /** Estación (Estaciones.calcular): color del follaje y cuántas hojas quedan (invierno = ramas casi peladas). */
  function ponerEstacion(S) {
    if (!S) return; pelado.value = Math.min(0.85, S.pelado);
    hojasMats.forEach(function (m) { m.color.set(M.Iluminacion.mezclar(S.follaje, "#FFFFFF", 0.62)); });
  }
  function arbol(op) {
    var T = raiz.THREE, m = materiales(), g = new T.Group(), semilla = op.semilla || 1;
    var azar = function (k) { var v = Math.sin(semilla * 91.7 + k * 37.3) * 43758.5453; return v - Math.floor(v); };
    var alto = (op.alto || 7) * E, tronco = new Lote(m.corteza), puntas = [], ki = 0;
    function rama(base, dir, largo, radio, nivel) {
      var fin = base.clone().addScaledVector(dir, largo);
      var geo = new T.CylinderGeometry(radio * 0.62, radio, largo, nivel === 0 ? 10 : 6, 1); geo.translate(0, largo / 2, 0);
      var q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir); geo.applyQuaternion(q); geo.translate(base.x, base.y, base.z);
      var uv = geo.attributes.uv, k = largo / (m.corteza.userData.metros * E); for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, radio * 8 / E), uv.getY(i) * k);
      tronco.geo(geo, true);
      if (nivel >= 3 || largo < 0.5 * E) { puntas.push(fin); return; }
      var hijos = nivel === 0 ? 5 : 3;
      for (var h = 0; h < hijos; h++) {
        var a = (h / hijos + azar(ki++) * 0.3) * Math.PI * 2, incl = (nivel === 0 ? 0.75 : 0.55) + azar(ki++) * 0.35;
        var nd = new T.Vector3(Math.cos(a) * Math.sin(incl), Math.cos(incl), Math.sin(a) * Math.sin(incl)).lerp(dir, 0.35).normalize();
        var desde = nivel === 0 ? base.clone().lerp(fin, 0.7 + 0.3 * h / hijos) : fin;
        rama(desde, nd, largo * (0.55 + azar(ki++) * 0.15), radio * 0.55, nivel + 1);
      }
      if (nivel > 0) puntas.push(fin);
    }
    var x = op.x, z = op.z;
    rama(new T.Vector3(x, 0, z), new T.Vector3(0.04, 1, 0.02).normalize(), alto * 0.45, (op.grosor || 0.22) * E, 0);
    var mt = tronco.malla(); g.add(mt);
    // hojas: ~10 tarjetas por punta, orientadas al azar
    var hojas = [], lado = 1.3 * E;
    puntas.forEach(function (p, j) {
      for (var i = 0; i < 9; i++) {
        var q = new T.PlaneGeometry(lado, lado); q.rotateX(azar(ki++) * Math.PI); q.rotateY(azar(ki++) * Math.PI * 2); q.rotateZ((azar(ki++) - 0.5) * 1.2);
        q.translate(p.x + (azar(ki++) - 0.5) * 1.6 * E, p.y + (azar(ki++) - 0.3) * 1.2 * E, p.z + (azar(ki++) - 0.5) * 1.6 * E);
        var ra = azar(ki++), arr = new Float32Array(q.attributes.position.count).fill(ra); q.setAttribute("aAzar", new T.BufferAttribute(arr, 1));
        hojas.push(q);
      }
    });
    var mh = materialViento(M.Texturas.materialHojas("#7A9A5A"), alto); mh.color.set(op.tono || "#C8DCB0"); hojasMats.push(mh);
    var malla = new T.Mesh(T.mergeGeometries(hojas), mh); malla.castShadow = true; malla.receiveShadow = true;
    g.add(malla);
    return g;
  }
  /**
   * Muchos árboles: 3 especies (distinta forma, tamaño y follaje) armadas una vez y repetidas con
   * InstancedMesh (una sola orden de dibujo por pieza). lista: [{ x, y (suelo), z, alto (m), semilla }]
   */
  var especies = null;
  function bosque(lista) {
    var T = raiz.THREE, g = new T.Group();
    if (!especies) especies = [
      { alto: 7, semilla: 3, tono: "#C8DCB0", grosor: 0.24 },    // copa ancha (plátano oriental)
      { alto: 8.5, semilla: 11, tono: "#B8D49A", grosor: 0.2 },  // alta y abierta (álamo)
      { alto: 5.5, semilla: 23, tono: "#D4DDB0", grosor: 0.2 }   // baja y redonda (aromo)
    ].map(function (e) {
      var a = arbol({ x: 0, z: 0, alto: e.alto, semilla: e.semilla, tono: e.tono, grosor: e.grosor }), mallas = [];
      a.children.forEach(function (c) { if (c.isMesh) mallas.push(c); });
      return { alto: e.alto, mallas: mallas, tono: e.tono };
    });
    var grupos = especies.map(function () { return []; });
    lista.forEach(function (t, i) { grupos[Math.abs(Math.round(t.semilla || i)) % especies.length].push(t); });
    var o = new T.Object3D();
    grupos.forEach(function (ts, k) {
      if (!ts.length) return; var e = especies[k];
      e.mallas.forEach(function (mm) {
        var im = new T.InstancedMesh(mm.geometry, mm.material, ts.length); im.castShadow = true; im.receiveShadow = true;
        ts.forEach(function (t, j) { var s = (t.alto || e.alto) / e.alto; o.position.set(t.x, t.y || 0, t.z); o.rotation.set(0, (t.semilla || j) * 2.39, 0); o.scale.set(s, s * (0.92 + 0.16 * frac((t.semilla || j) * 0.37)), s); o.updateMatrix(); im.setMatrixAt(j, o.matrix); });
        // tono propio de las hojas (el bosque dorado, el bosque rojo): color por instancia, solo en las hojas
        if (hojasMats.indexOf(mm.material) >= 0 && ts.some(function (t) { return t.tono; })) {
          var cb = new T.Color(e.tono || "#C8DCB0").multiply(new T.Color("#7A9A5A")), ct = new T.Color();   // color del material × color medio de la textura de hojas
          ts.forEach(function (t, j) { ct.set(t.tono || cb); ct.r /= Math.max(cb.r, 0.05); ct.g /= Math.max(cb.g, 0.05); ct.b /= Math.max(cb.b, 0.05); im.setColorAt(j, ct); });
          im.instanceColor.needsUpdate = true;
        }
        im.computeBoundingSphere(); g.add(im);
      });
    });
    return g;
  }
  // El viento: desplaza los vértices según la altura (la base no se mueve) y el tiempo del reloj.
  function materialViento(mat, alto) {
    mat.customProgramCacheKey = function () { return "hojas-viento"; };
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uViento = viento; sh.uniforms.uAlto = { value: alto }; sh.uniforms.uPelado = pelado;
      sh.fragmentShader = "uniform float uPelado; varying float vAzar;\n" + sh.fragmentShader.replace("#include <alphatest_fragment>", "if (vAzar < uPelado) discard;\n#include <alphatest_fragment>");
      sh.vertexShader = "uniform float uViento; uniform float uAlto; attribute float aAzar; varying float vAzar;\n" + sh.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n vAzar = aAzar; vec4 wp = modelMatrix * vec4(transformed, 1.0); float kk = clamp(wp.y / uAlto, 0.0, 1.0);\n" +
        " transformed.x += (sin(uViento * 1.3 + wp.x * 0.05 + wp.z * 0.03) * 0.35 + sin(uViento * 3.1 + wp.y * 0.2) * 0.12) * kk * kk;\n" +
        " transformed.z += cos(uViento * 1.1 + wp.z * 0.05) * 0.25 * kk * kk;");
    };
    return mat;
  }

  /** Pasto: matas de hojas delgadas (una malla repetida muchas veces = InstancedMesh). */
  function pasto(puntos, op) {
    op = op || {}; var T = raiz.THREE, m = materiales();
    var b = [], alto = (op.alto || 0.18) * E;
    for (var i = 0; i < 5; i++) { var a = i / 5 * Math.PI * 2, t = new T.PlaneGeometry(0.03 * E, alto, 1, 2); var pos = t.attributes.position; for (var j = 0; j < pos.count; j++) if (pos.getY(j) > 0) pos.setX(j, pos.getX(j) * 0.1); t.translate(0, alto / 2, 0); t.rotateZ(0.25); t.rotateY(a); t.translate(Math.cos(a) * 0.04 * E, 0, Math.sin(a) * 0.04 * E); b.push(t); }
    var mp = m.pasto; if (op.color) { mp = m.pasto.clone(); mp.color.set(op.color); }
    var geo = T.mergeGeometries(b), im = new T.InstancedMesh(geo, mp, puntos.length), o = new T.Object3D();
    puntos.forEach(function (p, i) { o.position.set(p[0], p[1] || 0, p[2]); o.rotation.y = i * 2.4; o.scale.setScalar(0.7 + 0.6 * frac(i * 0.618)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.receiveShadow = true; return im;
  }

  M.Realista = { E: E, prepararRenderer: prepararRenderer, crearLuz: crearLuz, Lote: Lote, materiales: materiales, calle: calle,
    edificio: edificio, arbol: arbol, bosque: bosque, Lotes: Lotes, prepararPaso: prepararPaso, ladoTextura: ladoTextura, pasto: pasto, sombraContacto: sombraContacto, viento: viento, ponerEstacion: ponerEstacion };
})(typeof window !== "undefined" ? window : globalThis);

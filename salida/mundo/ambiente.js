/* =========================================================
 *  Salida · Mundo — ambiente realista: noche, faroles, ventanas, lluvia y suelo mojado
 *
 *  Todo sale del reloj único: Clima.calcular → lluvia y nubes, Humedad.calcular → suelo mojado,
 *  Estaciones.calcular → follaje, Iluminacion → cuánta noche hay. Nada se anima por su cuenta.
 *
 *  Términos:
 *   - emisivo: un material que tiene luz propia (la ampolleta del farol, una ventana encendida).
 *     No ilumina a otros: para eso están las luces de verdad (SpotLight, un foco que apunta hacia abajo).
 *   - exposición: cuánta luz deja pasar la "cámara". De noche sube un poco, como cuando el ojo se
 *     acostumbra a la oscuridad: la noche sigue oscura, pero se distinguen el camino y la persona.
 *   - charco: zona plana del suelo que, mojada, queda casi lisa (rugosidad ≈ 0) y refleja el cielo;
 *     con lluvia, anillos que se abren en el agua.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var E = 7.6 / 1.81;

  // ---- suelo y muros mojados -------------------------------------------------------------------
  // Uniformes compartidos por todos los materiales mojables (se cambian una vez por cuadro).
  var U = { uHum: { value: 0 }, uCharcos: { value: 0 }, uLluvia: { value: 0 }, uT: { value: 0 } };
  var GLSL_RUIDO = "float hM(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n" +
    "float rM(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hM(i), hM(i+vec2(1,0)), f.x), mix(hM(i+vec2(0,1)), hM(i+vec2(1,1)), f.x), f.y); }\n";
  /**
   * Hace mojable un material estándar. op: { charcos (bool: en superficies planas se juntan charcos), absorbe (0..1: cuánto se oscurece) }
   * Las superficies horizontales se mojan del todo; las verticales un poco (chorreadas).
   */
  function mojable(mat, op) {
    op = op || {}; var conCharcos = op.charcos ? 1 : 0, absorbe = op.absorbe == null ? 0.45 : op.absorbe;
    var previo = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh, r) {
      if (previo) previo(sh, r);
      sh.uniforms.uHum = U.uHum; sh.uniforms.uCharcos = U.uCharcos; sh.uniforms.uLluvia = U.uLluvia; sh.uniforms.uT = U.uT;
      sh.vertexShader = "varying vec3 vMP; varying vec3 vMN;\n" + sh.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n vMP = (modelMatrix * vec4(transformed, 1.0)).xyz; vMN = normalize(mat3(modelMatrix) * objectNormal);");
      sh.fragmentShader = "uniform float uHum, uCharcos, uLluvia, uT; varying vec3 vMP; varying vec3 vMN;\n" + GLSL_RUIDO + sh.fragmentShader
        .replace("#include <roughnessmap_fragment>",
          "#include <roughnessmap_fragment>\n" +
          " float hz = smoothstep(0.55, 0.9, vMN.y);\n" +
          " float moja = uHum * mix(0.3, 1.0, hz);\n" +
          " float charco = " + (conCharcos ? "hz * smoothstep(0.6, 0.66, rM(vMP.xz * 0.035) * 0.65 + rM(vMP.xz * 0.13) * 0.35 + uCharcos * 0.42 - 0.18) * step(0.02, uCharcos)" : "0.0") + ";\n" +
          " diffuseColor.rgb *= mix(1.0, 1.0 - " + absorbe.toFixed(2) + ", moja) * mix(1.0, 0.45, charco);\n" +
          " roughnessFactor = mix(roughnessFactor, 0.32, moja * 0.75);\n" +
          " roughnessFactor = mix(roughnessFactor, 0.06, charco);")
        .replace("#include <normal_fragment_maps>",
          "#include <normal_fragment_maps>\n" +
          " if (charco > 0.01) {\n" +
          "   vec2 q = vMP.xz * 0.6; vec2 c = floor(q); vec2 f = fract(q) - 0.5;\n" +
          "   float fase = fract(uT * 0.9 + hM(c) * 7.0), rr = length(f - (vec2(hM(c + 3.1), hM(c + 5.7)) - 0.5) * 0.5);\n" +   // anillos de lluvia en el charco
          "   float anillo = sin((rr - fase * 0.45) * 60.0) * smoothstep(0.05, 0.0, abs(rr - fase * 0.45)) * (1.0 - fase) * uLluvia;\n" +
          "   vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);\n" +
          "   vec3 rip = normalize((viewMatrix * vec4(f.x * anillo, 1.0, f.y * anillo, 0.0)).xyz);\n" +
          "   normal = normalize(mix(normal, mix(up, rip, 0.6), charco));\n" +
          " }");
    };
    mat.customProgramCacheKey = function () { return "mojable" + conCharcos + absorbe; };
    mat.needsUpdate = true; return mat;
  }

  // ---- lluvia -----------------------------------------------------------------------------------
  // Miles de gotas como trazos finos que caen dentro de una caja alrededor de la cámara.
  // La posición de cada gota sale del tiempo (uT) y de su número: mismo instante = misma lluvia.
  function crearLluvia(n) {
    var T = raiz.THREE; n = n || 5000;
    var pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); }
    var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3));
    var mat = new T.ShaderMaterial({ transparent: true, depthWrite: false,
      uniforms: { uT: U.uT, uCentro: { value: new T.Vector3() }, uLado: { value: 60 * E }, uAlto: { value: 30 * E }, uFuerza: { value: 0 }, uColor: { value: new T.Color("#DCE3EA") } },
      vertexShader: "uniform float uT, uLado, uAlto, uFuerza; uniform vec3 uCentro; varying float vA;\n" +
        "void main(){ vec3 p = position; float caida = fract(p.y - uT * (0.9 + p.x * 0.3));\n" +
        " vec3 w = vec3(uCentro.x + (fract(p.x + uCentro.x / uLado) - 0.5) * uLado, uCentro.y - uAlto * 0.3 + caida * uAlto, uCentro.z + (fract(p.z + uCentro.z / uLado) - 0.5) * uLado);\n" +
        " w.x += caida * 2.0;\n" +
        " vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;\n" +
        " vA = step(p.z, uFuerza) * smoothstep(0.0, 0.1, caida);\n" +
        " gl_PointSize = clamp(420.0 / -mv.z, 1.0, 60.0); }",
      fragmentShader: "uniform vec3 uColor; varying float vA;\n" +
        "void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.06, 0.0, abs(c.x + c.y * 0.08)) * (1.0 - abs(c.y) * 1.6) * vA * 0.8; if (a < 0.01) discard; gl_FragColor = vec4(uColor, a); }" });
    var p = new T.Points(g, mat); p.frustumCulled = false; p.renderOrder = 5;
    return { malla: p, U: mat.uniforms };
  }

  // ---- faroles -----------------------------------------------------------------------------------
  // Cada farol: poste de fierro, brazo, farola con ampolleta emisiva y un halo. De noche, los más
  // cercanos al foco encienden un foco de luz real (pocos: cuestan); todos dejan además una "mancha
  // de luz" suave en el suelo, que no cuesta casi nada.
  var matAmpolleta = null, texHalo = null;
  function halo() {
    if (texHalo) return texHalo;
    var T = raiz.THREE, n = 64, d = new Uint8Array(n * n * 4);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) { var u = (x + 0.5) / n - 0.5, v = (y + 0.5) / n - 0.5, r = Math.min(1, Math.sqrt(u * u + v * v) * 2), i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.pow(1 - r, 2.4) * 255; }
    texHalo = new T.DataTexture(d, n, n); texHalo.needsUpdate = true; return texHalo;
  }
  function crearFaroles(posiciones, op) {
    op = op || {}; var T = raiz.THREE, R = M.Realista, m = R.materiales(), g = new T.Group(), color = new T.Color(op.color || "#FFC27A");
    if (!matAmpolleta) matAmpolleta = new T.MeshStandardMaterial({ color: "#CFCAC0", emissive: color, emissiveIntensity: 0, roughness: 0.35 });
    var fierro = new R.Lote(m.fierro), vid = new R.Lote(matAmpolleta), alto = (op.alto || 4.6) * E;
    var posHalo = [], manchas = [], suelo = op.suelo || 0, matHalo = new T.PointsMaterial({ map: halo(), color: color, size: 2.2 * E, sizeAttenuation: true, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
    var matMancha = new T.MeshBasicMaterial({ map: halo(), color: color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
    posiciones.forEach(function (p) {
      var x = p[0], z = p[1], dz = p[2] || 0, dx = p[3] || 0;   // dz, dx: hacia dónde sale el brazo (±1 en z o en x)
      var poste = new T.CylinderGeometry(0.06 * E, 0.1 * E, alto, 8); poste.translate(x, alto / 2, z); fierro.geo(poste);
      var base = new T.CylinderGeometry(0.16 * E, 0.2 * E, 0.5 * E, 8); base.translate(x, 0.25 * E, z); fierro.geo(base);
      var lx = x + dx * 0.9 * E, lz = z + dz * 0.9 * E, ly = alto - 0.25 * E;
      fierro.caja(Math.min(x, lx) - 0.04 * E, alto - 0.08 * E, Math.min(z, lz) - 0.04 * E, Math.max(x, lx) + 0.04 * E, alto, Math.max(z, lz) + 0.04 * E);
      var cup = new T.ConeGeometry(0.3 * E, 0.28 * E, 10, 1, false); cup.translate(lx, ly + 0.15 * E, lz); fierro.geo(cup);
      var bulbo = new T.SphereGeometry(0.1 * E, 10, 8); bulbo.scale(1, 0.55, 1); bulbo.translate(lx, ly + 0.04 * E, lz); vid.geo(bulbo);
      posHalo.push(lx, ly - 0.05 * E, lz);
      var pm = new T.PlaneGeometry(7 * E, 7 * E).rotateX(-Math.PI / 2); pm.translate(lx, suelo + 0.05, lz); manchas.push(pm);   // mancha de luz en el suelo
    });
    var gh = new T.BufferGeometry(); gh.setAttribute("position", new T.BufferAttribute(new Float32Array(posHalo), 3));
    var ph = new T.Points(gh, matHalo); ph.renderOrder = 6; g.add(ph);
    var mmz = new T.Mesh(T.mergeGeometries(manchas), matMancha); mmz.renderOrder = 2; g.add(mmz);
    g.add(fierro.malla()); var mv = vid.malla(false); mv.castShadow = false; g.add(mv);
    // focos reales (los más cercanos al foco del jugador)
    var K = op.focos == null ? 4 : op.focos, focos = [];
    for (var i = 0; i < K; i++) { var s = new T.SpotLight(color, 0, 24 * E, 1.2, 0.85, 1.35); s.castShadow = false; g.add(s); g.add(s.target); focos.push(s); }
    var lugares = posiciones.map(function (p) { return [p[0] + (p[3] || 0) * 0.9 * E, alto - 0.3 * E, p[1] + (p[2] || 0) * 0.9 * E]; });
    /** noche: 0..1 (cuánto se encienden) · foco: {x, z} */
    function poner(noche, foco) {
      var k = Math.max(0, Math.min(1, (noche - 0.15) / 0.35));
      matAmpolleta.emissiveIntensity = 3.5 * k; matHalo.opacity = 0.32 * k; matMancha.opacity = 0.08 * k;
      var orden = lugares.map(function (l, j) { var dx = l[0] - (foco ? foco.x : 0), dz = l[2] - (foco ? foco.z : 0); return [dx * dx + dz * dz, j]; }).sort(function (a, b) { return a[0] - b[0]; });
      focos.forEach(function (s, i) {
        var o = orden[i]; if (!o || k <= 0) { s.intensity = 0; s.visible = false; return; }
        var l = lugares[o[1]]; s.visible = true; s.position.set(l[0], l[1], l[2]); s.target.position.set(l[0], 0, l[2]);
        s.intensity = 1100 * k;
      });
    }
    return { grupo: g, poner: poner };
  }

  // ---- ventanas encendidas -------------------------------------------------------------------------
  // Dos materiales de vidrio con luz propia (cálida y, pocas, azulada de televisor). El edificio elige
  // cuáles ventanas quedan encendidas según su número; la intensidad la pone la hora.
  var matVentana = null;
  function materialesVentana() {
    if (matVentana) return matVentana;
    var T = raiz.THREE;
    matVentana = {
      calida: new T.MeshStandardMaterial({ color: "#2A2620", roughness: 0.08, emissive: "#FFB866", emissiveIntensity: 0, envMapIntensity: 1.2 }),
      fria: new T.MeshStandardMaterial({ color: "#20262C", roughness: 0.08, emissive: "#9FC0FF", emissiveIntensity: 0, envMapIntensity: 1.2 }),
    };
    return matVentana;
  }

  // ---- todo junto, una vez por cuadro ---------------------------------------------------------------
  /**
   * amb = Ambiente.calcular(foto): clima, estación y humedad del instante (funciones puras del reloj).
   */
  function calcular(foto) {
    var C = M.Clima ? M.Clima.calcular(foto) : { lluvia: 0, nubosidad: 0.25, niebla: 0 };
    var S = M.Estaciones ? M.Estaciones.calcular(foto) : null, H = M.Humedad ? M.Humedad.calcular(foto.t) : { humedad: 0, charcos: 0 };
    return { nubosidad: Math.max(C.nubosidad, 0.12), lluvia: C.lluvia, niebla: Math.max(C.niebla || 0, S ? S.niebla * 0.35 : 0), frio: S ? S.frio : 0, dureza: S ? S.dureza : 0,
      humedad: H.humedad, charcos: H.charcos, estacion: S };
  }
  /** Aplica el ambiente: humedad, lluvia, niebla, exposición nocturna. luzRes = lo que devuelve luz.poner(). */
  function aplicar(renderer, escena, amb, luzRes, t, lluvia, camara) {
    var I = luzRes.I;
    U.uHum.value = Math.min(1, amb.humedad); U.uCharcos.value = amb.charcos; U.uLluvia.value = amb.lluvia; U.uT.value = t;
    if (lluvia) { lluvia.U.uFuerza.value = amb.lluvia; lluvia.malla.visible = amb.lluvia > 0.01; if (camara) lluvia.U.uCentro.value.copy(camara.position); }
    // niebla: más cerca con neblina o lluvia
    var n = Math.max(amb.niebla, amb.lluvia * 0.5);
    escena.fog.near = (45 - 38 * n) * E; escena.fog.far = (300 - 210 * n) * E;
    escena.fog.color.multiplyScalar(1 - 0.3 * amb.lluvia);   // con lluvia la bruma es gris, no blanca
    // el ojo se acostumbra a la noche: más exposición cuanto más oscuro (sin llegar a día)
    renderer.toneMappingExposure = 1 + 1.1 * I.oscuridad + 0.12 * amb.nubosidad * (1 - I.oscuridad);
    var noche = Math.max(I.oscuridad, Math.min(1, (3 - I.altura) / 12) * 0.6, amb.nubosidad > 0.8 ? 0.1 : 0);
    var V = materialesVentana(); V.calida.emissiveIntensity = 0.42 * noche * noche; V.fria.emissiveIntensity = 0.3 * noche * noche;
    escena.environmentIntensity = (escena.userData.envBase != null ? escena.userData.envBase : escena.environmentIntensity) * (1 - 0.4 * amb.lluvia);   // cielo de lluvia: menos reflejo brillante
    return noche;
  }

  M.Ambiente = { U: U, mojable: mojable, crearLluvia: crearLluvia, crearFaroles: crearFaroles, materialesVentana: materialesVentana, calcular: calcular, aplicar: aplicar };
})(typeof window !== "undefined" ? window : globalThis);

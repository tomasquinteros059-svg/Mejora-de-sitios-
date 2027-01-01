/* =========================================================
 *  Salida · Mundo — Kit3D: lo que comparten todas las escenas 3D
 *
 *  La ciudad del Nivel 1 y las etapas (Mundo libre, Cielo al Infierno,
 *  Nivel Dios, Gobierno) usan la misma "caja de herramientas":
 *   - materiales de cómic (sombreado toon de 3 tonos + contorno),
 *   - un Lote para fusionar muchas formas en UNA malla (pocas llamadas de dibujo),
 *   - cielo, niebla, sol y luces que siguen al reloj único del mundo,
 *   - figuras de personas con piernas y brazos que se mueven,
 *   - extras (estrellas de objetivo, escudo, aviso de peligro),
 *   - una cámara y la función que proyecta un punto 3D a la pantalla
 *     (para dibujar encima, en 2D, globos de diálogo y rótulos).
 *
 *  Términos:
 *   - Malla (mesh): forma 3D hecha de triángulos con un material.
 *   - Sombreado "toon": cada cara se pinta con luz, base o sombra según hacia
 *     dónde mira respecto del sol (estilo de cómic pintado).
 *   - Casco invertido: copia un poco más grande de la forma, oscura y vista por
 *     dentro; asoma solo en el borde → contorno de cómic.
 *   - Cielo propio: las etapas de fantasía (Cielo, Infierno, Nivel Dios) tienen
 *     su color de cielo; la hora solo lo aclara u oscurece, y la luz y las
 *     sombras siguen saliendo del sol del reloj.
 *
 *  Coordenadas: X = este, Z = sur (la "y" del mapa), Y = altura.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};

  // Los colores del cielo y de la luz salen de Mundo.Iluminacion (luz.js), según la altura del sol.

  // Colores de las figuras especiales (el resto sale del "look" de cada persona)
  var TONOS_FANTASMA = {
    guia: { piel: "#7DB3E8", camisa: "#5E95D6", pant: "#4B3B2C", pelo: "#5A9BE0", zapato: "#5B3A1E", gafas: true, tanque: true, contorno: "#1F5F99" },
    alma: { piel: "#E4E0F0", camisa: "#CFCBE4", pant: "#B8B4D0", pelo: "#A8A4C4", zapato: "#9894B4", gafas: false, tanque: false, contorno: "#5A5680" }
  };

  /**
   * paleta: { contorno, tinte, ambiente, suelo, ventanaNoche }
   * op:     { niebla: [cerca, lejos] }
   */
  function crear(THREE, paleta, op) {
    op = op || {};
    var col = new THREE.Color();
    function colorDe(x) { return x instanceof THREE.Color ? x : new THREE.Color(x); }

    // Rampa de 3 tonos: sombra, base, luz
    var rampa = new THREE.DataTexture(new Uint8Array([90, 175, 255]), 3, 1, THREE.RedFormat);
    rampa.minFilter = rampa.magFilter = THREE.NearestFilter; rampa.needsUpdate = true;

    // ── Geometrías con color por vértice ──
    function pintar(g, c) {
      col.set(c); var n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
      g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g;
    }
    function sinIndice(g) { return g.index ? g.toNonIndexed() : g; }
    // Contorno que "infla" la forma siguiendo sus normales (para formas redondas)
    //  Fase 7: el trazo no es parejo. Un "ruido" suave (valor al azar que cambia de a poco en el espacio)
    //  engrosa y afina la línea a lo largo de la forma, como la presión de un pincel.
    var GLSL_TRAZO = [
      "float hashT(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }",
      "float ruidoT(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
      "  return mix(mix(mix(hashT(i), hashT(i + vec3(1,0,0)), f.x), mix(hashT(i + vec3(0,1,0)), hashT(i + vec3(1,1,0)), f.x), f.y),",
      "             mix(mix(hashT(i + vec3(0,0,1)), hashT(i + vec3(1,0,1)), f.x), mix(hashT(i + vec3(0,1,1)), hashT(i + vec3(1,1,1)), f.x), f.y), f.z); }"].join("\n");
    function matContorno(c, grosor) {
      var m = new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide });
      m.onBeforeCompile = function (s) {
        s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + GLSL_TRAZO)
          .replace("#include <begin_vertex>", "vec3 transformed = position + normal * " + grosor.toFixed(3) + " * (0.5 + 1.0 * ruidoT(position * 0.45 + 3.7));");
      };
      return m;
    }

    // Lote: junta muchas formas en una sola malla.
    //  g = formas con color; h = cascos de caja (contorno exacto para cajas); n = formas redondas con contorno por normales
    function Lote() { this.g = []; this.h = []; this.n = []; }
    Lote.prototype.caja = function (x, y, z, sx, sy, sz, c, casco) {   // x,z: esquina; y: base
      var g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x + sx / 2, y + sy / 2, z + sz / 2); this.g.push(sinIndice(pintar(g, c)));
      if (casco) { var h = new THREE.BoxGeometry(sx + casco, sy + casco, sz + casco); h.translate(x + sx / 2, y + sy / 2, z + sz / 2); this.h.push(sinIndice(h)); }
    };
    Lote.prototype.piramide = function (cx, y, cz, sx, alto, sz, c, casco) {
      var g = new THREE.ConeGeometry(1, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(sx / 1.414, alto, sz / 1.414); g.translate(cx, y + alto / 2, cz); this.g.push(sinIndice(pintar(g, c)));
      if (casco) { var h = new THREE.ConeGeometry(1, 1, 4, 1); h.rotateY(Math.PI / 4); h.scale((sx + casco) / 1.414, alto + casco, (sz + casco) / 1.414); h.translate(cx, y + alto / 2 - casco * 0.2, cz); this.h.push(sinIndice(h)); }
    };
    Lote.prototype.esfera = function (cx, cy, cz, r, c, casco, sx, sy, sz) {
      var g = new THREE.SphereGeometry(r, 8, 6); g.scale(sx || 1, sy || 1, sz || 1); g.translate(cx, cy, cz); this.g.push(sinIndice(pintar(g, c)));
      if (casco) { var h = new THREE.SphereGeometry(r + casco, 8, 6); h.scale(sx || 1, sy || 1, sz || 1); h.translate(cx, cy, cz); this.h.push(sinIndice(h)); }
    };
    // Cualquier forma ya ubicada; con contorno = true se le dibuja borde por normales
    Lote.prototype.forma = function (geom, c, contorno) {
      var g = sinIndice(pintar(geom, c)); this.g.push(g);
      if (contorno) this.n.push(g);
    };
    Lote.prototype.cilindro = function (cx, y, cz, rArriba, rAbajo, alto, c, contorno, lados) {
      var g = new THREE.CylinderGeometry(rArriba, rAbajo, alto, lados || 10); g.translate(cx, y + alto / 2, cz); this.forma(g, c, contorno);
    };
    Lote.prototype.cono = function (cx, y, cz, r, alto, c, contorno, lados) {
      var g = new THREE.ConeGeometry(r, alto, lados || 8); g.translate(cx, y + alto / 2, cz); this.forma(g, c, contorno);
    };
    // Tronco (fase 7): cilindro con vetas verticales (cada cara un tono distinto de corteza), más oscuro abajo,
    // y musgo verde en la base del lado sombrío (el sur, en el hemisferio sur el sol pasa por el norte).
    Lote.prototype.tronco = function (cx, y, cz, rArriba, rAbajo, alto, c, lados, musgo) {
      lados = lados || 7; var g = sinIndice(new THREE.CylinderGeometry(rArriba, rAbajo, alto, lados)); g.translate(cx, y + alto / 2, cz);
      var P = g.attributes.position, n = P.count, a = new Float32Array(n * 3), base = new THREE.Color(c), mus = new THREE.Color("#5E7A34"), k = new THREE.Color();
      var sur = M.CONFIG && M.CONFIG.latitud > 0 ? -1 : 1;
      for (var i = 0; i < n; i++) {
        var px = P.getX(i) - cx, py = P.getY(i) - y, pz = P.getZ(i) - cz, ang = Math.atan2(pz, px), cara = Math.floor(((ang / (2 * Math.PI)) + 1) * lados * 2);
        var veta = 0.78 + 0.3 * (Math.sin(cara * 12.9898 + cx * 0.7) * 0.5 + 0.5), alturaK = py / alto;
        k.copy(base).multiplyScalar(veta * (0.8 + 0.2 * Math.min(1, alturaK * 2)));
        if (musgo !== false) { var lado = Math.max(0, sur * pz / Math.max(rAbajo, 0.01)); k.lerp(mus, Math.min(1, lado * 1.2) * Math.max(0, 1 - alturaK / 0.4) * 0.75); }
        a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b;
      }
      g.setAttribute("color", new THREE.BufferAttribute(a, 3)); this.g.push(g); this.n.push(g);
    };
    Lote.prototype.vacio = function () { return !this.g.length; };
    Lote.prototype.malla = function (mat) { return this.g.length ? new THREE.Mesh(THREE.mergeGeometries(this.g), mat) : new THREE.Group(); };
    Lote.prototype.casco = function (mat) {
      var grupo = new THREE.Group();
      if (this.h.length) grupo.add(new THREE.Mesh(THREE.mergeGeometries(this.h), mat));
      if (this.n.length) grupo.add(new THREE.Mesh(THREE.mergeGeometries(this.n), matBordeN));
      return grupo;
    };

    var mat = {
      base: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa }),
      ventanas: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa, emissive: new THREE.Color(paleta.ventanaNoche || "#FFD27A"), emissiveIntensity: 0 }),
      faroles: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa, emissive: new THREE.Color(paleta.ventanaNoche || "#FFD27A"), emissiveIntensity: 0 }),
      brillo: new THREE.MeshBasicMaterial({ vertexColors: true }),                       // sin sombra: fuego, lava, luces
      casco: new THREE.MeshBasicMaterial({ color: paleta.contorno, side: THREE.BackSide })
    };
    var matBordeN = matContorno(paleta.contorno, 0.45);
    mat.bordeN = matBordeN;

    var escena = new THREE.Scene();
    // Añade al escenario un lote: malla + contorno, con sombras
    function agregar(lote, material, sombras) {
      var m = lote.malla(material || mat.base), c = lote.casco(mat.casco);
      if (sombras !== false) { m.castShadow = true; m.receiveShadow = true; }
      escena.add(m, c); return m;
    }

    // ── Cielo: cúpula con degradado (cénit → horizonte) que acompaña a la cámara ──
    //  El horizonte no es de un solo color: del lado del sol es más cálido (horizonteSol) y del lado
    //  opuesto más frío o, en el crepúsculo, rosado. Alrededor del sol hay un halo (resplandor).
    var matCielo = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { cenit: { value: new THREE.Color("#4A8FD8") }, horizonte: { value: new THREE.Color("#CFE3F2") }, horizonteSol: { value: new THREE.Color("#E4EEF2") },
        halo: { value: new THREE.Color("#FFFFFF") }, haloFuerza: { value: 0.2 }, dirSol: { value: new THREE.Vector3(0, 1, 0) },
        uNubes: { value: 0.3 }, uDeriva: { value: new THREE.Vector3(0, 0, 0) }, uNubeLuz: { value: new THREE.Color("#FFFFFF") }, uNubeSombra: { value: new THREE.Color("#9AA6B8") } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: [
        "uniform vec3 cenit; uniform vec3 horizonte; uniform vec3 horizonteSol; uniform vec3 halo; uniform float haloFuerza; uniform vec3 dirSol; varying vec3 vP;",
        "uniform float uNubes; uniform vec3 uDeriva; uniform vec3 uNubeLuz; uniform vec3 uNubeSombra;",
        // Nubes suaves (fase 7): "fbm" = varias capas de ruido suave sumadas, cada una el doble de fina y la mitad de fuerte.
        // El cielo se proyecta sobre un techo plano (d.xz / d.y): las nubes se achican y juntan hacia el horizonte.
        "float hashN(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
        "float ruidoN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hashN(i), hashN(i + vec2(1.0, 0.0)), f.x), mix(hashN(i + vec2(0.0, 1.0)), hashN(i + vec2(1.0, 1.0)), f.x), f.y); }",
        "float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * ruidoN(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }",
        "void main(){",
        "  vec3 d = normalize(vP); float h = clamp(d.y, -0.2, 1.0);",
        "  float lado = dot(normalize(d.xz + vec2(1e-5)), normalize(dirSol.xz + vec2(1e-5))) * 0.5 + 0.5;",   // 1 = mirando hacia el sol
        "  vec3 hor = mix(horizonte, horizonteSol, pow(lado, 2.2));",
        "  vec3 c = mix(hor, cenit, pow(max(h, 0.0), 0.55));",
        "  float cs = max(dot(d, normalize(dirSol)), 0.0);",
        "  c += halo * haloFuerza * (pow(cs, 6.0) * 0.55 + pow(cs, 70.0) * 0.9);",
        "  if (d.y > 0.0) {",
        "    vec2 uv = d.xz / (d.y + 0.12) * 0.9 + uDeriva.xy;",
        "    float f = (fbm(uv) - 0.48) * 2.2 + 0.5, umbral = mix(0.66, 0.12, uNubes), n = smoothstep(umbral, umbral + 0.22, f) * smoothstep(0.0, 0.12, d.y);",
        "    float grosor = (f - ((fbm(uv + normalize(dirSol.xz + vec2(1e-5)) * 0.12) - 0.48) * 2.2 + 0.5)) * 0.5;",          // del lado del sol la nube está más iluminada
        "    vec3 nube = mix(uNubeSombra, uNubeLuz, clamp(0.55 + grosor * 4.0, 0.0, 1.0));",
        "    nube += halo * haloFuerza * pow(max(dot(d, normalize(dirSol)), 0.0), 8.0) * 0.5;",   // bordes encendidos cerca del sol
        "    c = mix(c, nube, n * 0.92);",
        "  }",
        "  if (d.y < 0.0) c = mix(c, hor * 0.6, clamp(-d.y * 4.0, 0.0, 1.0));",
        "  gl_FragColor = vec4(c, 1.0);",
        "  #include <colorspace_fragment>",
        "}"].join("\n")
    });
    var cupula = new THREE.Mesh(new THREE.SphereGeometry(3000, 24, 12), matCielo); cupula.renderOrder = -1; cupula.frustumCulled = false; escena.add(cupula);
    var discoSol = (function () {
      var cv = document.createElement("canvas"); cv.width = cv.height = 128; var c = cv.getContext("2d"), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "rgba(255,255,240,1)"); g.addColorStop(0.28, "rgba(255,245,200,1)"); g.addColorStop(0.34, "rgba(255,220,150,.55)"); g.addColorStop(1, "rgba(255,200,120,0)");
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, fog: false, transparent: true }));
      s.scale.set(420, 420, 1); s.renderOrder = 0; escena.add(s); return s;
    })();

    // ── Luna (noche.js): un cartel que siempre mira a la cámara, con la fase dibujada en un lienzo.
    //    El lienzo tiene el sol a la derecha (+x); el cartel se gira para que el lado iluminado apunte al sol.
    var luna = (function () {
      var cv = document.createElement("canvas"); cv.width = cv.height = 128;
      var tex = new THREE.CanvasTexture(cv), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false, transparent: true }));
      s.scale.set(170, 170, 1); s.renderOrder = 0; s.visible = false; escena.add(s);
      var ultima = -1;
      s.userData.pintar = function (fraccion) {
        if (Math.abs(fraccion - ultima) < 0.004) return; ultima = fraccion;
        var c = cv.getContext("2d"); c.clearRect(0, 0, 128, 128);
        M.Luna.dibujar(c, 64, 64, 54, fraccion, 0, { luz: "#F2EFE2", manchas: "rgba(150,150,170,0.35)" });
        tex.needsUpdate = true;
      };
      return s;
    })();

    // ── Estrellas (noche.js): 700 puntos fijos; su posición se recalcula cuando avanza el reloj.
    //    Se ven según la oscuridad (primero las brillantes) y titilan un poco.
    var estrellasCielo = (function () {
      var N = 700, pos = new Float32Array(N * 3), br = new Float32Array(N), fa = new Float32Array(N), to = new Float32Array(N), g = new THREE.BufferGeometry();
      M.Estrellas.campo(N, 33).forEach(function (e, i) { br[i] = e.brillo; fa[i] = e.fase; to[i] = e.tono; });
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aBrillo", new THREE.BufferAttribute(br, 1));
      g.setAttribute("aFase", new THREE.BufferAttribute(fa, 1)); g.setAttribute("aTono", new THREE.BufferAttribute(to, 1));
      var m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, uniforms: { uOsc: { value: 0 }, uT: { value: 0 } },
        vertexShader: [
          "attribute float aBrillo; attribute float aFase; attribute float aTono; uniform float uOsc; uniform float uT; varying float vA; varying float vTono;",
          "void main(){",
          "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
          "  float vis = clamp((uOsc - (1.0 - aBrillo) * 0.85) / 0.15, 0.0, 1.0);",               // igual que Iluminacion.visibilidadEstrella
          "  float tw = 0.78 + 0.22 * sin(uT * (1.7 + aFase * 0.6) + aFase * 7.0);",
          "  vA = vis * tw * step(0.0, position.y); vTono = aTono;",
          "  gl_PointSize = 1.3 + 2.8 * aBrillo;",
          "}"].join("\n"),
        fragmentShader: [
          "varying float vA; varying float vTono;",
          "void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5 || vA < 0.01) discard;",
          "  vec3 c = mix(vec3(0.78, 0.86, 1.0), vec3(1.0, 0.93, 0.78), vTono);",
          "  gl_FragColor = vec4(c, vA * (1.0 - r * 1.4));",
          "  #include <colorspace_fragment>",
          "}"].join("\n")
      });
      var p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = -0.5; p.visible = false; escena.add(p);
      p.userData.poner = function (lista) { lista.forEach(function (e, i) { pos[i * 3] = e.este * 2200; pos[i * 3 + 1] = e.arriba * 2200; pos[i * 3 + 2] = e.sur * 2200; }); g.attributes.position.needsUpdate = true; };
      return p;
    })();

    // ── Lluvia (clima.js): 1400 gotas-raya en una caja que acompaña a la cámara.
    //    Cada gota cae sola en el shader (no se mueve nada en JS); cuántas se ven depende de la intensidad.
    var lluvia3D = (function () {
      // cada gota es un punto (Points); el shader lo estira en una raya fina inclinada por el viento
      var N = 1800, base = new Float32Array(N * 3), idx = new Float32Array(N), r = 1234567;
      function rnd() { r = (r * 16807) % 2147483647; return r / 2147483647; }
      for (var i = 0; i < N; i++) { base[i * 3] = rnd() * 160; base[i * 3 + 1] = rnd() * 90; base[i * 3 + 2] = rnd() * 160; idx[i] = rnd(); }
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(base, 3)); g.setAttribute("aIdx", new THREE.BufferAttribute(idx, 1));
      var m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
        uniforms: { uT: { value: 0 }, uLluvia: { value: 0 }, uViento: { value: 0.3 }, uCam: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color("#C8D4E6") }, uEsc: { value: 900 } },
        vertexShader: [
          "attribute float aIdx; uniform float uT; uniform float uLluvia; uniform vec3 uCam; uniform float uEsc; varying float vA;",
          "void main(){",
          "  float v = 55.0 + 20.0 * aIdx;",
          "  vec3 p = vec3(uCam.x + mod(position.x - uCam.x, 160.0) - 80.0, uCam.y - 30.0 + mod(position.y - uT * v, 90.0), uCam.z + mod(position.z - uCam.z, 160.0) - 80.0);",
          "  vec4 mv = viewMatrix * vec4(p, 1.0);",
          "  vA = step(aIdx, uLluvia) * 0.6 * smoothstep(2.0, 8.0, -mv.z);",                 // muy cerca de la cámara no (taparía todo)
          "  gl_PointSize = clamp(uEsc / -mv.z, 2.0, 48.0);",
          "  gl_Position = projectionMatrix * mv;",
          "}"].join("\n"),
        fragmentShader: [
          "uniform vec3 uColor; uniform float uViento; varying float vA;",
          "void main(){ if (vA < 0.01) discard;",
          "  vec2 q = gl_PointCoord - 0.5; float x = q.x + q.y * uViento * 0.5;",            // raya inclinada
          "  float a = vA * (1.0 - smoothstep(0.02, 0.07, abs(x))) * (1.0 - smoothstep(0.35, 0.5, abs(q.y)));",
          "  if (a < 0.01) discard; gl_FragColor = vec4(uColor, a);",
          "#include <colorspace_fragment>",
          "}"].join("\n")
      });
      var l = new THREE.Points(g, m); l.frustumCulled = false; l.visible = false; l.renderOrder = 5; escena.add(l); return l;
    })();

    // ── Copas de árbol según la estación (estaciones.js): verde nuevo, verde intenso, dorado, ramas peladas;
    //    flores en primavera y hojas que caen en otoño. Una sola malla repetida (InstancedMesh) por tipo de pieza.
    var copasLista = [], matCopa = new THREE.MeshToonMaterial({ color: "#FFFFFF", gradientMap: rampa });
    function crearCopas(lista, op2) {
      op2 = op2 || {}; var n = lista.length; if (!n) return null;
      var geo = new THREE.SphereGeometry(1, 12, 8), copa = new THREE.InstancedMesh(geo, matCopa, n), borde = new THREE.InstancedMesh(geo, matContorno(paleta.contorno || "#1B1410", 0.1), n);
      copa.castShadow = true; copa.receiveShadow = true;
      var ramas = new Lote(), flores = new THREE.InstancedMesh(new THREE.SphereGeometry(0.6, 6, 4), new THREE.MeshToonMaterial({ color: "#FFFFFF", gradientMap: rampa }), n * 10), rF = 97;
      function rnd() { rF = (rF * 16807) % 2147483647; return rF / 2147483647; }
      var florPos = [], COLF = ["#F6A6C8", "#FFFFFF", "#FFD45A", "#E86A9A"], q = new THREE.Object3D(), col = new THREE.Color();
      lista.forEach(function (t, i) {
        for (var b = 0; b < 4; b++) {   // ramas: se ven cuando la copa se achica
          var a = b / 4 * Math.PI * 2 + rnd(), g = new THREE.CylinderGeometry(0.18, 0.35, t.r * 1.15, 5);
          g.translate(0, t.r * 0.575, 0); g.rotateZ(0.55 * Math.cos(a)); g.rotateX(0.55 * Math.sin(a)); g.translate(t.x, t.y - t.r * 0.55, t.z);
          ramas.forma(g, op2.tronco || "#6B4423", false);
        }
        for (var f = 0; f < 10; f++) {
          var enSuelo = f >= 6, ang = rnd() * Math.PI * 2, el = enSuelo ? 0 : rnd() * 1.2 - 0.2;
          florPos.push(enSuelo ? [t.x + Math.cos(ang) * (2 + rnd() * 5), (t.suelo || 0) + 0.5, t.z + Math.sin(ang) * (2 + rnd() * 5)]
                               : [t.x + Math.cos(ang) * Math.cos(el) * t.r, t.y + Math.sin(el) * t.r, t.z + Math.sin(ang) * Math.cos(el) * t.r]);
          flores.setColorAt(i * 10 + f, col.set(COLF[(i + f) % 4]));
        }
      });
      escena.add(copa, borde, flores); agregar(ramas);
      // hojas que caen: puntos que bajan en espiral alrededor de cada árbol (todo en el shader)
      var H = n * 16, hp = new Float32Array(H * 3), hf = new Float32Array(H);
      lista.forEach(function (t, i) { for (var k = 0; k < 16; k++) { var j = i * 16 + k; hp[j * 3] = t.x + (rnd() - 0.5) * t.r * 2; hp[j * 3 + 1] = t.y + t.r * 0.3; hp[j * 3 + 2] = t.z + (rnd() - 0.5) * t.r * 2; hf[j] = rnd(); } });
      var hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.BufferAttribute(hp, 3)); hg.setAttribute("aFase", new THREE.BufferAttribute(hf, 1));
      var hm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uHojas: { value: 0 }, uColor: { value: new THREE.Color("#C9852A") }, uCaida: { value: (lista[0].y - (lista[0].suelo || 0)) + lista[0].r * 0.3 } },
        vertexShader: "attribute float aFase; uniform float uT; uniform float uHojas; uniform float uCaida; varying float vA; void main(){ float c = mod(uT * 0.12 + aFase, 1.0); vec3 p = position; p.y -= c * uCaida; p.x += sin(uT * 1.3 + aFase * 20.0) * 1.6 * c; p.z += cos(uT * 1.1 + aFase * 13.0) * 1.2 * c; vA = step(aFase, uHojas) * (1.0 - smoothstep(0.85, 1.0, c)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); gl_PointSize = 4.0; }",
        fragmentShader: "uniform vec3 uColor; varying float vA; void main(){ if (vA < 0.01) discard; vec2 d = gl_PointCoord - 0.5; if (abs(d.x) + abs(d.y) > 0.5) discard; gl_FragColor = vec4(uColor, vA);\n#include <colorspace_fragment>\n}" });
      var hojas = new THREE.Points(hg, hm); hojas.frustumCulled = false; escena.add(hojas);
      var C = { lista: lista, copa: copa, borde: borde, flores: flores, florPos: florPos, hojas: hojas, fuerza: op2.fuerza == null ? 1 : op2.fuerza, base: op2.base || "#5E8C3A",
        poner: function (E) {
          var fol = col.set(C.base).lerp(new THREE.Color(E.follaje), C.fuerza).clone(), esc = 1 - 0.74 * E.pelado * C.fuerza;
          lista.forEach(function (t, i) {
            var vr = 0.92 + 0.16 * ((i * 37) % 10) / 10;   // cada árbol un poco distinto
            q.position.set(t.x, t.y, t.z); q.scale.set(t.r * esc * vr, t.r * esc * 0.92 * vr, t.r * esc * vr); q.updateMatrix();
            copa.setMatrixAt(i, q.matrix); borde.setMatrixAt(i, q.matrix);
            copa.setColorAt(i, col.copy(fol).multiplyScalar(0.9 + 0.2 * ((i * 53) % 10) / 10));
          });
          copa.instanceMatrix.needsUpdate = borde.instanceMatrix.needsUpdate = true; if (copa.instanceColor) copa.instanceColor.needsUpdate = true;
          var fs = E.flores * C.fuerza;
          florPos.forEach(function (p, k) { q.position.set(p[0], p[1], p[2]); q.scale.setScalar(fs < 0.05 ? 0.0001 : fs); q.updateMatrix(); flores.setMatrixAt(k, q.matrix); });
          flores.instanceMatrix.needsUpdate = true; if (flores.instanceColor) flores.instanceColor.needsUpdate = true; flores.visible = fs > 0.05;
          hm.uniforms.uHojas.value = E.hojasCaen * C.fuerza; hm.uniforms.uColor.value.set(E.follaje); hojas.visible = E.hojasCaen * C.fuerza > 0.03;
        }
      };
      C.poner(M.Estaciones ? M.Estaciones.calcular({ diaDelAnioExacto: 300 }) : { follaje: C.base, pelado: 0, flores: 0, hojasCaen: 0 });
      copasLista.push(C); return C;
    }

    // ── Suelo mojado y agua (humedad.js) ──
    //  Una capa transparente apenas encima del suelo. Su shader calcula, en cada punto:
    //   · reflejo del cielo: el rayo de la cámara "rebota" en el suelo (reflect) y toma el color del cielo
    //     hacia donde sale; cuanto más rasante se mira, más refleja (efecto Fresnel).
    //   · franja del sol (o de la luna): brilla donde el rebote apunta al astro. En suelo áspero la franja es
    //     ancha y se estira hacia la cámara; con el astro bajo es más larga e intensa; en el charco es nítida.
    //   · charcos: manchas de "ruido" (valores suaves al azar, fijos en el mundo) que aparecen con el suelo
    //     empapado y se achican al secarse; son espejos casi perfectos.
    //   · ondas: la normal (hacia dónde "mira" la superficie) se mueve un poco con el tiempo; con lluvia
    //     aparecen anillos. El agua (canal, mar, fuente) usa lo mismo, siempre, más la silueta de la orilla.
    //  La capa usa alfa premultiplicado: oscurece lo de abajo (alfa) y le SUMA el brillo (color).
    var Uagua = {
      uCenit: { value: new THREE.Color() }, uHorizonte: { value: new THREE.Color() }, uHorizonteSol: { value: new THREE.Color() },
      uSolDir: { value: new THREE.Vector3(0, 1, 0) }, uSolCol: { value: new THREE.Color() }, uSolF: { value: 0 },
      uLunaDir: { value: new THREE.Vector3(0, -1, 0) }, uLunaCol: { value: new THREE.Color("#C8D4FF") }, uLunaF: { value: 0 },
      uHum: { value: 0 }, uCharcos: { value: 0 }, uLluvia: { value: 0 }, uT: { value: 0 },
      uFogCol: { value: new THREE.Color() }, uFogNear: { value: 380 }, uFogFar: { value: 1900 }
    };
    var GLSL_AGUA = [
      "uniform vec3 uCenit, uHorizonte, uHorizonteSol, uSolDir, uSolCol, uLunaDir, uLunaCol, uFogCol;",
      "uniform float uSolF, uLunaF, uHum, uCharcos, uLluvia, uT, uFogNear, uFogFar;",
      "varying vec3 vW;",
      "vec3 aS(vec3 c){ return pow(max(c, 0.0), vec3(1.0 / 2.2)); }",        // a color de pantalla ANTES de mezclar (con alfa premultiplicado no se puede después)
      "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
      "float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
      "  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }",
      "vec3 cielo(vec3 R){ vec2 rh = normalize(R.xz + 1e-5), sh = normalize(uSolDir.xz + 1e-5);",
      "  vec3 hz = mix(uHorizonte, uHorizonteSol, pow(dot(rh, sh) * 0.5 + 0.5, 2.2));",
      "  return aS(mix(hz, uCenit, pow(clamp(R.y, 0.0, 1.0), 0.6))); }",
      "float franja(vec3 R, vec3 D, float ancho, float largo){",             // brillo del astro D reflejado en la dirección R
      "  if (D.y < -0.02) return 0.0;",
      "  float daz = acos(clamp(dot(normalize(R.xz + 1e-5), normalize(D.xz + 1e-5)), -1.0, 1.0));",
      "  float del = asin(clamp(R.y, -1.0, 1.0)) - asin(clamp(D.y, -1.0, 1.0));",
      "  return exp(-daz * daz / (ancho * ancho) - del * del / (largo * largo)); }",
      "vec3 normalOndas(float amp){",
      "  vec2 q = vW.xz * 0.35; vec3 N = vec3((ruido(q + uT * 0.6) - 0.5) * amp, 1.0, (ruido(q.yx * 1.3 - uT * 0.5) - 0.5) * amp);",
      "  if (uLluvia > 0.02) {",                                              // anillos de las gotas
      "    vec2 c = floor(vW.xz * 0.5), f = fract(vW.xz * 0.5) - 0.5; float ph = fract(uT * 0.9 + hash(c)), r = length(f);",
      "    float anillo = sin((r - ph * 0.5) * 60.0) * exp(-abs(r - ph * 0.5) * 25.0) * (1.0 - ph) * step(hash(c + 7.0), uLluvia);",
      "    N.xz += f / (r + 1e-3) * anillo * 0.18; }",
      "  return normalize(N); }",
      "float niebla(){ return smoothstep(uFogNear, uFogFar, distance(cameraPosition, vW)); }"
    ].join("\n");
    var VERT_AGUA = "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";
    var matMojado = new THREE.ShaderMaterial({ uniforms: Uagua, transparent: true, depthWrite: false, premultipliedAlpha: true, fog: false,
      vertexShader: VERT_AGUA,
      fragmentShader: GLSL_AGUA + [
        "void main(){",
        "  vec3 V = normalize(cameraPosition - vW);",
        "  float nz = ruido(vW.xz * 0.045) * 0.65 + ruido(vW.xz * 0.13 + 3.1) * 0.35;",
        "  float lim = 1.0 - uCharcos * 0.27, charco = uCharcos > 0.01 ? smoothstep(lim, lim + 0.03, nz) : 0.0;",
        "  vec3 N = normalOndas(mix(0.03, 0.06, charco)); if (charco < 0.5) N = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.4));",
        "  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);",
        "  vec3 R = reflect(-V, N), refl = cielo(R);",
        "  float bajo = 1.0 - clamp(uSolDir.y * 1.6, 0.0, 1.0);",            // sol bajo: franja más larga e intensa
        "  float ancho = mix(0.2, 0.05, charco), largo = mix(0.12, 0.06, charco) + 0.5 * bajo * bajo;",
        "  vec3 brillo = aS(uSolCol) * uSolF * (0.5 + 1.5 * bajo) * franja(R, uSolDir, ancho, largo) + aS(uLunaCol) * uLunaF * franja(R, uLunaDir, ancho * 0.8, largo * 0.7);",
        "  float a = mix(uHum * (0.42 + 0.1 * fres), 0.85, charco);",         // cuánto tapa (oscurece) lo de abajo
        "  vec3 col = mix(refl * uHum * (0.03 + 0.18 * fres), refl * (0.22 + 0.5 * fres), charco) + brillo * mix(0.5 * uHum, 1.0, charco);",   // el charco: espejo algo oscuro (agua sobre adoquín)
        "  float f = niebla(); gl_FragColor = vec4(col * (1.0 - f), a * (1.0 - f));",
        "}"].join("\n")
    });
    var capasMojadas = [];
    // Capa de suelo mojado sobre rectángulos del suelo: [{ x, z, w, d, y }] (y = altura de la superficie)
    function crearMojado(rects) {
      var gs = rects.map(function (r) { var g = new THREE.PlaneGeometry(r.w, r.d); g.rotateX(-Math.PI / 2); g.translate(r.x + r.w / 2, r.y + 0.06, r.z + r.d / 2); return g; });
      if (!gs.length) return null;
      var m = new THREE.Mesh(THREE.mergeGeometries(gs), matMojado); m.renderOrder = 2; m.visible = false; escena.add(m); capasMojadas.push(m); return m;
    }
    // Agua: rectángulo { x, z, w, d, y } o círculo { cx, cz, r, y }. op: { color, orilla (color del borde), ancho (de la silueta), bordes: [z0, z1] | null }
    function crearAgua(forma, op2) {
      op2 = op2 || {};
      var u = Object.assign({}, Uagua, { uAguaCol: { value: new THREE.Color(op2.color || "#3F7FA6") }, uOrilla: { value: new THREE.Color(op2.orilla || "#4A4238") },
        uBorde: { value: forma.r ? { x: forma.cx, y: forma.cz, z: forma.r, w: 1 } : { x: op2.bordes ? op2.bordes[0] : -1e6, y: op2.bordes ? op2.bordes[1] : 1e6, z: 0, w: 0 } },   // vec4 (sin Vector4 en la librería)
        uSil: { value: op2.ancho || 2.5 } });
      var m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, premultipliedAlpha: true, fog: false, vertexShader: VERT_AGUA,
        fragmentShader: GLSL_AGUA + [
          "uniform vec3 uAguaCol, uOrilla; uniform vec4 uBorde; uniform float uSil;",
          "void main(){",
          "  vec3 V = normalize(cameraPosition - vW), N = normalOndas(0.08 + 0.12 * uLluvia);",
          "  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);",
          "  vec3 R = reflect(-V, N), refl = cielo(R);",
          "  float bajo = 1.0 - clamp(uSolDir.y * 1.6, 0.0, 1.0);",
          "  vec3 brillo = aS(uSolCol) * uSolF * (0.6 + 1.6 * bajo) * franja(R, uSolDir, 0.07, 0.08 + 0.45 * bajo * bajo) + aS(uLunaCol) * uLunaF * franja(R, uLunaDir, 0.06, 0.1);",
          "  float dB = uBorde.w > 0.5 ? uBorde.z - distance(vW.xz, uBorde.xy) : min(vW.z - uBorde.x, uBorde.y - vW.z);",   // distancia a la orilla
          "  float sil = 1.0 - smoothstep(0.0, uSil, dB + (ruido(vec2(vW.x * 0.6 + uT * 0.8, vW.z * 0.6)) - 0.5) * uSil * 0.8);",   // reflejo ondulado del muro
          "  vec3 col = mix(aS(uAguaCol) * 0.6, refl, 0.3 + 0.6 * fres);",
          "  col = mix(col, aS(uOrilla) * 0.5, sil * 0.85);",
          "  float a = 0.9, f = niebla(); col = mix(col * a + brillo * (1.0 - sil), aS(uFogCol) * a, f);",
          "  gl_FragColor = vec4(col, a);",
          "}"].join("\n") });
      var g = forma.r ? new THREE.CircleGeometry(forma.r, 28) : new THREE.PlaneGeometry(forma.w, forma.d);
      g.rotateX(-Math.PI / 2); g.translate(forma.r ? forma.cx : forma.x + forma.w / 2, forma.y + 0.04, forma.r ? forma.cz : forma.z + forma.d / 2);
      var mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; escena.add(mesh); return mesh;
    }
    var humedadActual = null;

    // ── Luz propia (fase 7): halos de faroles y luciérnagas. Se notan más cuanto más oscuro está. ──
    //  Puntos con un resplandor radial que suman luz a lo que hay detrás (alfa 0 con alfa premultiplicado).
    //  op: { color, tam (diámetro del halo en unidades del mundo), vuelan (true = luciérnagas que se mueven), brillo(E) → 0..1 extra por estación }
    var luces = [];
    function crearLuces(posiciones, op2) {
      op2 = op2 || {}; var n = posiciones.length; if (!n) return null;
      var p = new Float32Array(n * 3), f = new Float32Array(n);
      posiciones.forEach(function (q, i) { p[i * 3] = q[0]; p[i * 3 + 1] = q[1]; p[i * 3 + 2] = q[2]; f[i] = (Math.sin(i * 91.7) * 0.5 + 0.5); });
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aFase", new THREE.BufferAttribute(f, 1));
      var m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, fog: false,   // alfa 0 + premultiplicado = suma de luz (sin AdditiveBlending en la librería)
        uniforms: { uT: { value: 0 }, uBrillo: { value: 0 }, uColor: { value: new THREE.Color(op2.color || "#FFD27A") }, uTam: { value: op2.tam || 12 }, uVuela: { value: op2.vuelan ? 1 : 0 } },
        vertexShader: [
          "attribute float aFase; uniform float uT, uTam, uVuela, uBrillo; varying float vA;",
          "void main(){ vec3 p = position;",
          "  if (uVuela > 0.5) { p += vec3(sin(uT * 0.7 + aFase * 30.0) * 2.5, sin(uT * 1.3 + aFase * 11.0) * 1.2, cos(uT * 0.6 + aFase * 17.0) * 2.5);",
          "    vA = uBrillo * smoothstep(0.2, 1.0, sin(uT * (1.5 + aFase) + aFase * 40.0) * 0.5 + 0.5); }",   // cada luciérnaga se prende y apaga
          "  else vA = uBrillo;",
          "  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(uTam * 420.0 / -mv.z, 1.5, 220.0); gl_Position = projectionMatrix * mv; }"].join("\n"),
        fragmentShader: "uniform vec3 uColor; varying float vA; void main(){ if (vA < 0.01) discard; float r = length(gl_PointCoord - 0.5) * 2.0; float a = (pow(max(0.0, 1.0 - r), 1.6) * 0.85 + (1.0 - smoothstep(0.0, 0.2, r)) * 0.8) * vA; if (a < 0.004) discard; gl_FragColor = vec4(pow(uColor, vec3(1.0 / 2.2)) * a, 0.0); }"
      });
      var pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 6; pts.visible = false; escena.add(pts);
      var o = { pts: pts, brillo: op2.brillo || null }; luces.push(o); return o;
    }

    // ── Pasto (fase 7): matas de hojas finas repetidas (una sola malla, InstancedMesh), con flores entre medio.
    //    En la ciudad cambian con la estación: verde en primavera y verano, pajizo en otoño, apagado en invierno.
    var pastos = [];
    function crearPasto(puntos, op2) {
      op2 = op2 || {}; var n = puntos.length; if (!n) return null;
      var hojas = [], alto = op2.alto || 2.2;
      for (var b = 0; b < 5; b++) {   // 5 hojas en abanico
        var a = b / 5 * Math.PI * 2 + 0.3, inc = 0.35 + (b % 2) * 0.25, gh = new THREE.BufferGeometry();
        var bx = Math.cos(a), bz = Math.sin(a), px = -bz * 0.22, pz = bx * 0.22, tx = bx * inc * alto, tz = bz * inc * alto, h = alto * (0.75 + 0.1 * b);
        gh.setAttribute("position", new THREE.BufferAttribute(new Float32Array([px, 0, pz, -px, 0, -pz, tx, h, tz]), 3)); gh.computeVertexNormals(); hojas.push(gh);
      }
      var geo = THREE.mergeGeometries(hojas), ma = new THREE.MeshToonMaterial({ color: "#FFFFFF", gradientMap: rampa, side: THREE.DoubleSide });
      var mata = new THREE.InstancedMesh(geo, ma, n); mata.receiveShadow = true;
      var nf = Math.floor(n / 5), flor = new THREE.InstancedMesh(new THREE.SphereGeometry(0.45, 6, 4), new THREE.MeshToonMaterial({ color: "#FFFFFF", gradientMap: rampa }), Math.max(1, nf));
      var q = new THREE.Object3D(), col = new THREE.Color(), base = new THREE.Color(op2.color || "#5E8C3A"), COLF = op2.coloresFlor || ["#F6A6C8", "#FFFFFF", "#FFD45A", "#B48CE0"];
      puntos.forEach(function (pt, i) {
        var r = Math.sin(i * 12.9898) * 43758.5453, r1 = r - Math.floor(r), r2 = (r * 7.13) % 1;
        q.position.set(pt[0], pt[1], pt[2]); q.rotation.set(0, r1 * 6.28, 0); q.scale.setScalar(0.7 + 0.6 * Math.abs(r2)); q.updateMatrix(); mata.setMatrixAt(i, q.matrix);
        if (i % 5 === 0 && i / 5 < nf) { q.position.set(pt[0] + 0.4, pt[1] + alto * 0.55, pt[2]); q.scale.setScalar(1); q.updateMatrix(); flor.setMatrixAt(i / 5, q.matrix); flor.setColorAt(i / 5, col.set(COLF[(i / 5) % COLF.length])); }
      });
      escena.add(mata, flor);
      var P = { poner: function (E) {
        var c0 = base.clone();
        if (E && op2.estacion !== false) { var p = E.pesos; c0.lerp(new THREE.Color("#C4A85A"), 0.55 * p.otono).lerp(new THREE.Color("#7C7A58"), 0.5 * p.invierno).lerp(new THREE.Color("#6FB040"), 0.3 * p.primavera); }
        for (var i = 0; i < n; i++) mata.setColorAt(i, col.copy(c0).multiplyScalar(0.82 + 0.3 * ((i * 37) % 10) / 10));
        if (mata.instanceColor) mata.instanceColor.needsUpdate = true;
        var fl = op2.flores != null ? op2.flores : (E ? 0.15 + 0.85 * E.flores : 0.5);
        flor.visible = fl > 0.05; flor.scale.setScalar(1); flor.count = Math.max(1, Math.round(nf * Math.min(1, fl)));
        if (flor.instanceColor) flor.instanceColor.needsUpdate = true;
      } };
      P.poner(null); pastos.push(P); return P;
    }

    var niebla = op.niebla || [380, 1900];

    var niebla = op.niebla || [380, 1900];
    escena.fog = new THREE.Fog(0xCFE3F2, niebla[0], niebla[1]);    // perspectiva atmosférica: lo lejano se aclara hacia el horizonte
    var cielo = new THREE.HemisphereLight(0xCFE3F2, 0x6A5E52, 1.0); escena.add(cielo);
    escena.add(new THREE.AmbientLight(0x8FA8FF, paleta.ambiente || 0));
    var sol = new THREE.DirectionalLight(0xFFFFFF, 2.2);
    sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); sol.shadow.bias = -0.0008; sol.shadow.normalBias = 0.6;
    var sc = sol.shadow.camera; sc.left = -170; sc.right = 170; sc.top = 170; sc.bottom = -170; sc.near = 10; sc.far = 1400;
    escena.add(sol, sol.target);
    var haciaSol = new THREE.Vector3(0, 1, 0), haciaLuna = new THREE.Vector3(0, -1, 0), lunaActual = null, estacionActual = null, climaActual = null, haciaLuz = new THREE.Vector3(0, 1, 0), sombraActual = null, nocheK = 0;
    var cieloReal = { cenit: new THREE.Color("#4A8FD8"), horizonte: new THREE.Color("#CFE3F2"), horizonteSol: new THREE.Color("#E4EEF2") };
    var tmpA = new THREE.Color(), tmpB = new THREE.Color(), tmpC = new THREE.Color(), adelante = new THREE.Vector3(), luzActual = null, azulNoche = new THREE.Color("#4A5A9A");

    // ── Figuras (personas): piernas y brazos que se mueven, contorno por casco invertido ──
    var matFig = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa });
    var matFant = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampa, transparent: true, opacity: 0.78 });
    var matFigC = matContorno(paleta.contorno, 0.17), matFantC = {};
    function contornoFantasma(c) { return matFantC[c] || (matFantC[c] = matContorno(c, 0.17)); }
    function geo(lista) { return THREE.mergeGeometries(lista.map(sinIndice)); }
    function cap(r, l, c, x, y, z) { var g = new THREE.CapsuleGeometry(r, l, 3, 8); g.translate(x || 0, y || 0, z || 0); return pintar(g, c); }
    function esf(r, c, x, y, z, sx, sy, sz) { var g = new THREE.SphereGeometry(r, 10, 8); g.scale(sx || 1, sy || 1, sz || 1); g.translate(x || 0, y || 0, z || 0); return pintar(g, c); }
    function cil(rt, rb, h, c, x, y, z) { var g = new THREE.CylinderGeometry(rt, rb, h, 10); g.translate(x || 0, y || 0, z || 0); return pintar(g, c); }
    function colores(Lk, fantasma) {
      if (fantasma) return TONOS_FANTASMA[fantasma === true ? "guia" : fantasma] || TONOS_FANTASMA.guia;
      return { piel: Lk.skin || "#E0AC7E", camisa: Lk.police ? "#24345E" : (Lk.shirt || "#3A3A44"), pant: Lk.police ? "#1C2848" : (Lk.pants || "#2B2B33"), pelo: Lk.hair || "#1E1A18", zapato: "#2B2B33", gafas: !!Lk.goggles };
    }
    var aros = {};
    function matAro(c) { return aros[c] || (aros[c] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, depthWrite: false })); }
    var geoAro = new THREE.RingGeometry(2.4, 3.1, 24); geoAro.rotateX(-Math.PI / 2);

    // Modelo: mira hacia +X, pies en y = 0, ~7,6 unidades de alto (adulto)
    function Figura() {
      this.g = new THREE.Group(); this.cuerpo = new THREE.Group(); this.g.add(this.cuerpo);
      this.id = null; this.firma = ""; this.px = null; this.pz = null; this.rumbo = 0; this.fase = 0; this.aro = null;
      escena.add(this.g);
    }
    Figura.prototype.vestir = function (Lk, fantasma) {
      var firma = JSON.stringify([Lk.skin, Lk.shirt, Lk.pants, Lk.hair, Lk.hat, Lk.police, Lk.hood, Lk.goggles, Lk.vest, Lk.alas, Lk.halo, Lk.cuernos, fantasma || false]);
      if (firma === this.firma) return; this.firma = firma;
      var cu = this.cuerpo;
      while (cu.children.length) { var piv = cu.children.pop(); piv.children.forEach(function (m) { if (m.geometry && m.userData.propia) m.geometry.dispose(); }); }
      var c = colores(Lk, fantasma), matP = fantasma ? matFant : matFig, matC = fantasma ? contornoFantasma(c.contorno) : matFigC;
      function parte(geom, x, y, z) {
        var m = new THREE.Mesh(geom, matP), h = new THREE.Mesh(geom, matC); m.castShadow = true; m.userData.propia = true;
        var p = new THREE.Group(); p.position.set(x, y, z); p.add(m, h); cu.add(p); return p;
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
      if (c.tanque) cuerpo.push(cap(0.5, 2.4, "#B87333", -1.3, 5, 0));      // el guía steampunk lleva un tanque de latón
      if (Lk.alas) { var ala = function (s) { var g = new THREE.SphereGeometry(1, 10, 8); g.scale(0.35, 2.6, 1.5); g.rotateX(s * 0.5); g.translate(-1.35, 5.6, s * 1.25); return pintar(g, "#FFFFFF"); }; cuerpo.push(ala(1), ala(-1)); }
      if (Lk.halo) { var t = new THREE.TorusGeometry(0.9, 0.16, 6, 18); t.rotateX(Math.PI / 2); t.translate(-0.1, 8.75, 0); cuerpo.push(pintar(t, "#F2D16B")); }
      if (Lk.cuernos) [0.45, -0.45].forEach(function (s) { var g = new THREE.ConeGeometry(0.24, 0.9, 6); g.rotateX(s > 0 ? -0.35 : 0.35); g.translate(0.2, 8.4, s); cuerpo.push(pintar(g, "#5A0E1E")); });
      parte(geo(cuerpo), 0, 0, 0);
      var pierna = function () { return geo([cap(0.55, 2.0, c.pant, 0, -1.55, 0), esf(0.55, c.zapato, 0.35, -3.2, 0, 1.6, 0.6, 1)]); };
      var brazo = function () { return geo([cap(0.4, 1.9, c.camisa, 0, -1.3, 0), esf(0.42, c.piel, 0, -2.7, 0)]); };
      this.pi = parte(pierna(), 0, 3.4, 0.6); this.pd = parte(pierna(), 0, 3.4, -0.6);
      this.bi = parte(brazo(), 0, 6.0, 1.45); this.bd = parte(brazo(), 0, 6.0, -1.45);
    };
    Figura.prototype.poner = function (a, dt) {
      var x = a.x, z = a.y, mov = this.px == null ? 0 : Math.hypot(x - this.px, z - this.pz), obj = null;
      if (a.rumbo != null) obj = a.rumbo;
      else if (mov > 0.02) obj = Math.atan2(z - this.pz, x - this.px);
      if (obj != null) {
        if (this.px == null || a.girarYa) this.rumbo = obj;
        else { var d = obj - this.rumbo; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; this.rumbo += d * Math.min(1, dt * 12); }
      }
      this.fase = a.fase != null ? a.fase : this.fase + mov * 0.55;
      var anda = a.anda != null ? a.anda : mov > 0.02, sw = anda ? Math.sin(this.fase) * 0.6 : 0;
      this.pi.rotation.z = sw; this.pd.rotation.z = -sw; this.bi.rotation.z = -sw * 0.8; this.bd.rotation.z = sw * 0.8;
      if (a.vuela) { this.bi.rotation.x = -0.9; this.bd.rotation.x = 0.9; } else { this.bi.rotation.x = 0; this.bd.rotation.x = 0; }
      this.g.position.set(x, a.alto || 0, z); this.cuerpo.rotation.y = -this.rumbo;
      var e = a.escala || 1; this.g.scale.set(e, e, e);
      if (a.aro) {
        if (!this.aro) { this.aro = new THREE.Mesh(geoAro, matAro(a.aro)); this.aro.renderOrder = 1; this.g.add(this.aro); }
        this.aro.material = matAro(a.aro); this.aro.visible = true; this.aro.position.y = 0.15;   // a los pies (si vuela, es su plataforma de luz)
      } else if (this.aro) this.aro.visible = false;
      this.px = x; this.pz = z; this.g.visible = true;
    };
    var figuras = {}, libres = [];

    // ── Extras: estrellas de objetivo, escudo, aviso de peligro ──
    var matEstrella = new THREE.MeshToonMaterial({ color: "#FFB547", gradientMap: rampa, emissive: new THREE.Color("#FFB547"), emissiveIntensity: 0.35 });
    var geoEstrella = new THREE.OctahedronGeometry(3.2), matEstrellaC = matContorno(paleta.contorno, 0.25), estrellas = [];
    function estrella(i) {
      if (!estrellas[i]) { var e = new THREE.Mesh(geoEstrella, matEstrella); e.add(new THREE.Mesh(geoEstrella, matEstrellaC)); escena.add(e); estrellas[i] = e; }
      return estrellas[i];
    }
    var escudo = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), new THREE.MeshBasicMaterial({ color: "#5FE0E6", transparent: true, opacity: 0.22, depthWrite: false })); escudo.visible = false; escena.add(escudo);
    var aviso = (function () {
      var cv = document.createElement("canvas"); cv.width = 64; cv.height = 96; var c = cv.getContext("2d");
      c.font = "900 84px Unbounded, sans-serif"; c.textAlign = "center"; c.lineWidth = 10; c.strokeStyle = "#1B1410"; c.strokeText("!", 32, 82); c.fillStyle = "#C8302C"; c.fillText("!", 32, 82);
      return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true });
    })();
    var avisos = [];

    var camara = new THREE.PerspectiveCamera(55, 1, 0.5, 5000), vec = new THREE.Vector3();

    var K = {
      THREE: THREE, escena: escena, Lote: Lote, mat: mat, rampa: rampa, pintar: pintar, contorno: matContorno, agregar: agregar,
      tinte: paleta.tinte || null,
      alLuz: [],              // funciones (posSol, foto, nocheK) que la escena agrega para sus luces propias
      cieloPropio: null,      // función (cam) → { cenit, horizonte } para las etapas de fantasía
      // Luz y cielo desde la posición del sol (se llama solo cuando el reloj avanzó lo suficiente)
      ponerLuz: function (posSol, foto) {
        var CF = M.CONFIG, L = lunaActual = foto && M.Luna ? M.Luna.posicion(foto, CF.latitud, CF.diasPorAnio, posSol) : null;
        var E = estacionActual = foto && M.Estaciones ? M.Estaciones.calcular(foto, CF) : null;
        var Cl = climaActual = foto && M.Clima && op.clima !== false ? M.Clima.calcular(foto, CF) : null;   // los mundos de fantasía no tienen clima
        var amb = E ? { nubosidad: Cl ? Cl.nubosidad : 0, niebla: Cl ? Cl.niebla : 0, frio: op.clima === false ? 0 : E.frio, dureza: op.clima === false ? 0 : E.dureza } : null;
        var I = luzActual = M.Iluminacion.calcular(posSol, L, amb), alt = posSol.altura;
        // neblina: la niebla de la escena se acerca (lo lejano se pierde antes)
        var nb = Cl ? Cl.niebla : 0; escena.fog.near = niebla[0] * (1 - 0.75 * nb); escena.fog.far = niebla[1] * (1 - 0.72 * nb);
        lluvia3D.material.uniforms.uLluvia.value = Cl ? Cl.lluvia : 0; lluvia3D.material.uniforms.uViento.value = Cl ? Cl.viento : 0.3; lluvia3D.visible = !!Cl && Cl.lluvia > 0.02;
        lluvia3D.material.uniforms.uColor.value.set(I.horizonte).lerp(new THREE.Color("#FFFFFF"), 0.45);
        if (E) copasLista.forEach(function (c) { c.poner(E); });
        if (E && op.clima !== false) pastos.forEach(function (p) { p.poner(E); });
        // nubes del cielo: cuántas (clima), su luz (la del momento) y su deriva (sale del reloj: un mismo t, las mismas nubes)
        u = matCielo.uniforms; u.uNubes.value = Cl ? Math.max(0.18, Cl.nubosidad) : (op.nubes != null ? op.nubes : 0.25);
        var tn = foto ? foto.t % (7 * 86400) : 0; u.uDeriva.value.set(tn * 0.00012, tn * 0.00005, 0);
        var luzN = 1 - 0.82 * I.oscuridad;
        u.uNubeLuz.value.set(I.luz).lerp(new THREE.Color("#FFFFFF"), 0.45).multiplyScalar(Math.max(0.18, Math.min(1, 0.35 + I.intensidad * 0.6)) * luzN + 0.04);
        u.uNubeSombra.value.set(I.cenit).lerp(new THREE.Color(I.horizonte), 0.5).multiplyScalar(0.72 * (1 - 0.35 * (Cl ? Cl.nubosidad : 0)));
        cieloReal.cenit.set(I.cenit); cieloReal.horizonte.set(I.horizonte); cieloReal.horizonteSol.set(I.horizonteSol);
        var u = matCielo.uniforms;
        u.cenit.value.copy(cieloReal.cenit); u.horizonte.value.copy(cieloReal.horizonte); u.horizonteSol.value.copy(cieloReal.horizonteSol);
        u.halo.value.set(I.halo); u.haloFuerza.value = I.haloFuerza;
        sol.color.set(I.luz); sol.intensity = I.intensidad;                                     // luz directa: hace el lado iluminado y las sombras
        cielo.color.copy(cieloReal.cenit).lerp(cieloReal.horizonte, 0.35);                      // luz del cielo: pinta las zonas en sombra
        cielo.color.lerp(azulNoche, 0.55 * I.oscuridad + (I.intensidad > 0 ? 0 : 0.15));         // de noche el ojo se adapta: queda un azul tenue, no negro
        cielo.groundColor.set(paleta.suelo || "#6A5E52").multiplyScalar(0.8); cielo.intensity = I.intensidadCielo;
        haciaSol.set(posSol.hacia.este, posSol.hacia.arriba, posSol.hacia.sur).normalize(); u.dirSol.value.copy(haciaSol);
        // sombras (sombras.js): la luz se ubica a la altura "efectiva" para que el largo no pase de sombraLargoMax,
        // y la sombra se aclara y se ablanda con el sol bajo; en el crepúsculo desaparece
        var Sm = sombraActual = M.Sombras.calcular(posSol, { luna: L, nubosidad: Cl ? Cl.nubosidad : 0 }), e = Sm.elevacion * Math.PI / 180, az = Sm.azimut * Math.PI / 180;
        haciaLuz.set(Math.cos(e) * Math.sin(az), Math.sin(e), -Math.cos(e) * Math.cos(az));
        sol.shadow.intensity = Math.min(1, Sm.opacidad * 1.15);
        sol.shadow.radius = 1 + Sm.difusa * 5;
        if (Sm.fuente === "luna") { sol.color.set("#A9B9EE"); sol.intensity = 0.6 * L.fraccion * Math.min(1, L.altura / 15); }   // de noche la luz directa es la luna
        // la luna: de día, pálida; de noche, clara
        if (L) {
          haciaLuna.set(L.hacia.este, L.hacia.arriba, L.hacia.sur);
          luna.visible = L.altura > -1 && L.fraccion > 0.03; luna.userData.pintar(L.fraccion);   // la luna nueva no se ve
          luna.material.rotation = L.anguloLuz; luna.material.opacity = 0.45 + 0.55 * Math.max(I.oscuridad, 1 - Math.min(1, I.intensidad / 1.5));
          estrellasCielo.userData.poner(M.Estrellas.posiciones(foto, CF.latitud, 700, 33));
          var nubes = Cl ? Cl.nubosidad : 0, osc = M.Estrellas.oscuridadConLuna(I.oscuridad, L) * (1 - nubes);   // las nubes tapan las estrellas
          luna.material.opacity *= 1 - 0.9 * nubes; estrellasCielo.material.uniforms.uOsc.value = osc; estrellasCielo.visible = osc > 0.05;
        }
        // suelo mojado y agua: el mismo cielo, la misma luz y el mismo astro que la escena
        var Hm = humedadActual = Cl && M.Humedad ? M.Humedad.calcular(foto.t, CF) : { humedad: 0, charcos: 0, lluvia: 0 }, nubA = Cl ? Cl.nubosidad : 0;
        Uagua.uCenit.value.copy(cieloReal.cenit); Uagua.uHorizonte.value.copy(cieloReal.horizonte); Uagua.uHorizonteSol.value.copy(cieloReal.horizonteSol);
        Uagua.uSolDir.value.copy(haciaSol); Uagua.uSolCol.value.set(I.luz);
        Uagua.uSolF.value = alt > -1 ? Math.min(1.3, I.intensidad) * (1 - 0.85 * nubA) : 0;          // se apaga con el sol: al atardecer pierde fuerza
        Uagua.uLunaF.value = L && L.altura > 0 ? 0.9 * L.fraccion * I.oscuridad * (1 - 0.85 * nubA) : 0;   // de noche, la luna según su fase
        if (L) Uagua.uLunaDir.value.set(L.hacia.este, L.hacia.arriba, L.hacia.sur).normalize();
        Uagua.uHum.value = Hm.humedad; Uagua.uCharcos.value = Hm.charcos; Uagua.uLluvia.value = Hm.lluvia;
        Uagua.uFogNear.value = escena.fog.near; Uagua.uFogFar.value = escena.fog.far;
        capasMojadas.forEach(function (m) { m.visible = Hm.humedad > 0.01; });
        nocheK = Math.max(0, Math.min(1, (2 - alt) / 10));
        var oscuro = Math.max(nocheK, I.oscuridad * 0.9, Cl ? 0.45 * Cl.nubosidad * Math.min(1, 1 - I.intensidad / 1.6) : 0);   // también con cielo muy cubierto
        luces.forEach(function (o) { var b = Math.pow(oscuro, 1.2) * (o.brillo ? o.brillo(E, Cl) : 1); o.pts.material.uniforms.uBrillo.value = b; o.pts.visible = b > 0.02; });
        mat.ventanas.emissiveIntensity = nocheK * 0.9; mat.faroles.emissiveIntensity = nocheK * 1.4;
        discoSol.visible = I.discoVisible; discoSol.material.color.set(I.discoColor); discoSol.scale.setScalar(420 * I.discoTam);
        K.alLuz.forEach(function (f) { f(posSol, foto, nocheK); });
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
        lista.forEach(function (a) { if (!a.amenaza) return; var s = avisos[na] || (avisos[na] = new THREE.Sprite(aviso)); if (!s.parent) escena.add(s); s.scale.set(3.4, 5.1, 1); s.position.set(a.x, (a.alto || 0) + 12.5 * (a.escala || 1), a.y); s.visible = true; na++; });
      },
      // { t, objetivo | objetivos: [{x, y, alto?}], escudo: {x, y, alto?} }
      ponerExtras: function (o) {
        var lista = o.objetivos || (o.objetivo ? [o.objetivo] : []);
        estrellas.forEach(function (e) { e.visible = false; });
        lista.forEach(function (p, i) { var e = estrella(i); e.visible = true; e.position.set(p.x, (p.alto != null ? p.alto : 16) + Math.sin(o.t * 3 + i) * 1.5, p.y); e.rotation.y = o.t * 1.6; });
        escudo.visible = !!o.escudo; if (o.escudo) escudo.position.set(o.escudo.x, 4.5 + (o.escudo.alto || 0), o.escudo.y);
      },
      // Dibuja con la cámara pedida en el renderizador compartido (viewport de w×h píxeles)
      dibujar: function (renderer, cam, w, h) {
        renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1;   // el estilo realista usa otro tono de cámara (mismo renderizador)
        camara.fov = cam.fov || 55; camara.aspect = w / h; camara.updateProjectionMatrix();
        camara.position.set(cam.pos[0], cam.pos[1], cam.pos[2]); camara.lookAt(cam.mira[0], cam.mira[1], cam.mira[2]);
        camara.updateMatrixWorld();
        cupula.position.copy(camara.position);
        luna.position.copy(camara.position).addScaledVector(haciaLuna, 2300);
        var ahora = performance.now() / 1000;
        estrellasCielo.position.copy(camara.position); estrellasCielo.material.uniforms.uT.value = ahora;
        lluvia3D.material.uniforms.uT.value = ahora; lluvia3D.material.uniforms.uCam.value.copy(camara.position);
        copasLista.forEach(function (c) { c.hojas.material.uniforms.uT.value = ahora; });
        Uagua.uT.value = ahora;
        luces.forEach(function (o) { o.pts.material.uniforms.uT.value = ahora; });
        discoSol.position.copy(camara.position).addScaledVector(haciaSol, 2400);
        // hacia dónde mira la cámara respecto del sol: la niebla toma el color del horizonte de ESE lado
        adelante.set(cam.mira[0] - cam.pos[0], 0, cam.mira[2] - cam.pos[2]);
        var hs = Math.hypot(haciaSol.x, haciaSol.z), la = adelante.length(), lado = 0.5;      // 1 = mirando al sol, 0 = de espaldas
        if (la > 1e-6 && hs > 1e-6) lado = ((adelante.x * haciaSol.x + adelante.z * haciaSol.z) / (la * hs)) * 0.5 + 0.5;
        if (K.cieloPropio) {   // cielo de fantasía: su color, aclarado u oscurecido por la hora
          var cp = K.cieloPropio(cam), luz = 0.42 + 0.58 * (1 - nocheK);
          tmpA.copy(colorDe(cp.cenit)).multiplyScalar(luz).lerp(cieloReal.cenit, 0.18);
          tmpB.copy(colorDe(cp.horizonte)).multiplyScalar(luz).lerp(cieloReal.horizonte, 0.18);
          tmpC.copy(colorDe(cp.horizonte)).multiplyScalar(luz).lerp(cieloReal.horizonteSol, 0.3);
          matCielo.uniforms.cenit.value.copy(tmpA); matCielo.uniforms.horizonte.value.copy(tmpB); matCielo.uniforms.horizonteSol.value.copy(tmpC);
          escena.fog.color.copy(tmpB).lerp(tmpC, Math.pow(lado, 2.2));
        } else escena.fog.color.copy(cieloReal.horizonte).lerp(cieloReal.horizonteSol, Math.pow(lado, 2.2)).lerp(cieloReal.cenit, 0.16);   // perspectiva atmosférica: lo lejano se azula
        Uagua.uFogCol.value.copy(escena.fog.color);
        // la sombra sigue a lo que se mira: cubre ~340 unidades alrededor
        var fx = cam.mira[0], fz = cam.mira[2];
        sol.target.position.set(fx, 0, fz); sol.position.set(fx + haciaLuz.x * 700, haciaLuz.y * 700, fz + haciaLuz.z * 700);
        sol.castShadow = !!sombraActual && sombraActual.fuente !== null && sombraActual.opacidad > 0.01;
        renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setScissorTest(true);
        // primer plano: quien se cruce entre la cámara y el personaje se oculta solo en esta toma
        var ocultos = [], yo = figuras[cam.sigue || "yo"];
        if (cam.despejar && yo) {
          var dYo = camara.position.distanceTo(yo.g.position);
          Object.keys(figuras).forEach(function (id) { var f = figuras[id]; if (f !== yo && f.g.visible && camara.position.distanceTo(f.g.position) < dYo + 2) { f.g.visible = false; ocultos.push(f); } });
        }
        renderer.render(escena, camara);
        ocultos.forEach(function (f) { f.g.visible = true; });
      },
      // Punto 3D → fracción de la pantalla (0..1) en la última toma; null si queda detrás de la cámara
      proyectar: function (x, y, z) {
        vec.set(x, y, z).project(camara);
        if (vec.z > 1 || vec.z < -1) return null;
        return { x: (vec.x + 1) / 2, y: (1 - vec.y) / 2 };
      },
      noche: function () { return nocheK; },
      luz: function () { return luzActual; },
      sombra: function () { return sombraActual; },
      luna: function () { return lunaActual; },
      estacion: function () { return estacionActual; }, clima: function () { return climaActual; },
      copas: crearCopas, pasto: crearPasto, luces: crearLuces, mojado: crearMojado, agua: crearAgua, humedad: function () { return humedadActual; },
      sombraRango: function (r) { sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.updateProjectionMatrix(); }
    };
    return K;
  }

  M.Kit3D = { crear: crear };
})(typeof window !== "undefined" ? window : globalThis);

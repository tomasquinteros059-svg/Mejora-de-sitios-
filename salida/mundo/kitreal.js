/* =========================================================
 *  Salida · Mundo — KitReal: lo que comparten las escenas 3D en el estilo realista
 *
 *  Tiene la MISMA interfaz que Kit3D (kit3d.js): las escenas (la ciudad y las etapas) piden
 *  lotes de formas, agua, pasto, copas, luces, y el juego llama ponerLuz / ponerActores /
 *  ponerExtras / dibujar / proyectar igual que antes. Lo que cambia es cómo se ve:
 *   - materiales físicos (color, rugosidad, relieve) en vez de 3 tonos, y sin contornos;
 *   - cielo, sol, luna y entorno de realista.js; noche, lluvia y suelo mojado de ambiente.js;
 *   - personas: modelos 3D con esqueleto (personas3d.js) elegidos por reparto.js.
 *
 *  Reglas que no cambian: la escena solo dibuja a los actores que el juego le pasa
 *  (actores3D ya filtró quién puede verse en este entorno) y todo sale del reloj del juego.
 *
 *  Términos:
 *   - color por vértice: cada esquina de una forma lleva su color; así miles de formas de colores
 *     distintos se dibujan con un solo material (y de una vez).
 *   - detalle procedural: una variación suave de color y rugosidad calculada en la tarjeta gráfica a
 *     partir de la posición en el mundo, para que una pared lisa no parezca plástico.
 *   - esqueleto: huesos dentro del modelo que la animación mueve; la piel (la malla) los sigue.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var E = 7.6 / 1.81;

  // Detalle procedural para materiales con color por vértice (sin coordenadas de textura útiles)
  function conDetalle(mat, fuerza) {
    var previo = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh, r) {
      if (previo) previo(sh, r);
      sh.vertexShader = "varying vec3 vDP;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vDP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = "varying vec3 vDP;\nfloat hD(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n" +
        "float rD(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(hD(i), hD(i+vec3(1,0,0)), f.x), mix(hD(i+vec3(0,1,0)), hD(i+vec3(1,1,0)), f.x), f.y), mix(mix(hD(i+vec3(0,0,1)), hD(i+vec3(1,0,1)), f.x), mix(hD(i+vec3(0,1,1)), hD(i+vec3(1,1,1)), f.x), f.y), f.z); }\n" +
        sh.fragmentShader.replace("#include <color_fragment>",
          "#include <color_fragment>\n float dd = rD(vDP * 0.9) * 0.5 + rD(vDP * 3.1) * 0.3 + rD(vDP * 11.0) * 0.2;\n diffuseColor.rgb *= 1.0 + (dd - 0.5) * " + (fuerza || 0.35).toFixed(2) + ";")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (dd - 0.5) * 0.3, 0.05, 1.0);");
    };
    var clave = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : function () { return ""; };
    mat.customProgramCacheKey = function () { return "detalle" + clave(); };
    return mat;
  }

  // Agua: normal de ondas (textura que se repite) que se desplaza con el tiempo
  var texOndas = null;
  function ondas() {
    if (texOndas) return texOndas;
    var T = raiz.THREE, n = 128, d = new Uint8Array(n * n * 4), X = M.Texturas, h = function (x, y) { return X.fbm(x / n, y / n, 4, 4, 11); };
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var dx = (h(x + 1, y) - h(x - 1, y)) * 6, dy = (h(x, y + 1) - h(x, y - 1)) * 6, l = Math.sqrt(dx * dx + dy * dy + 1), i = (y * n + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (-dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    texOndas = new T.DataTexture(d, n, n); texOndas.wrapS = texOndas.wrapT = T.RepeatWrapping; texOndas.magFilter = T.LinearFilter; texOndas.minFilter = T.LinearMipmapLinearFilter; texOndas.generateMipmaps = true; texOndas.needsUpdate = true;
    return texOndas;
  }

  /** Calidad: cuánto se dibuja. La elige el juego (Mundo.Calidad) o queda en "media". */
  function calidad() { return (M.Calidad && M.Calidad.actual && M.Calidad.actual()) || { nombre: "media", sombra: 2048, radioSombra: 44 * E, detalle: 300, gente: 18, pixel: 1.25, lluvia: 4000, pasto: 1 }; }

  function crear(THREE, paleta, op) {
    op = op || {}; paleta = paleta || {};
    var R = M.Realista, A = M.Ambiente, escena = new THREE.Scene(), col = new THREE.Color();

    // ── Formas con color por vértice (misma API que Kit3D) ──
    var rampa = new THREE.DataTexture(new Uint8Array([90, 175, 255]), 3, 1, THREE.RedFormat);
    rampa.minFilter = rampa.magFilter = THREE.NearestFilter; rampa.needsUpdate = true;
    function pintar(g, c) {
      col.set(c); var n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
      g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g;
    }
    function sinIndice(g) { return g.index ? g.toNonIndexed() : g; }
    function Lote() { this.g = []; }
    Lote.prototype.caja = function (x, y, z, sx, sy, sz, c) { var g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x + sx / 2, y + sy / 2, z + sz / 2); this.g.push(sinIndice(pintar(g, c))); };
    Lote.prototype.piramide = function (cx, y, cz, sx, alto, sz, c) { var g = new THREE.ConeGeometry(1, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(sx / 1.414, alto, sz / 1.414); g.translate(cx, y + alto / 2, cz); this.g.push(sinIndice(pintar(g, c))); };
    Lote.prototype.esfera = function (cx, cy, cz, r, c, casco, sx, sy, sz) { var g = new THREE.SphereGeometry(r, 14, 10); g.scale(sx || 1, sy || 1, sz || 1); g.translate(cx, cy, cz); this.g.push(sinIndice(pintar(g, c))); };
    Lote.prototype.forma = function (geom, c) { this.g.push(sinIndice(pintar(geom, c))); };
    Lote.prototype.cilindro = function (cx, y, cz, rA, rB, alto, c, contorno, lados) { var g = new THREE.CylinderGeometry(rA, rB, alto, Math.max(12, lados || 12)); g.translate(cx, y + alto / 2, cz); this.forma(g, c); };
    Lote.prototype.cono = function (cx, y, cz, r, alto, c, contorno, lados) { var g = new THREE.ConeGeometry(r, alto, Math.max(10, lados || 10)); g.translate(cx, y + alto / 2, cz); this.forma(g, c); };
    Lote.prototype.tronco = function (cx, y, cz, rA, rB, alto, c) { var g = new THREE.CylinderGeometry(rA, rB, alto, 10); g.translate(cx, y + alto / 2, cz); this.forma(g, c); };
    Lote.prototype.vacio = function () { return !this.g.length; };
    Lote.prototype.malla = function (mat) { return this.g.length ? new THREE.Mesh(THREE.mergeGeometries(this.g), mat) : new THREE.Group(); };
    Lote.prototype.casco = function () { return new THREE.Group(); };   // el estilo realista no tiene contornos

    var invisible = new THREE.MeshBasicMaterial({ visible: false });
    var base = conDetalle(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), 0.3);
    if (A) A.mojable(base, { absorbe: 0.35 });
    var noche0 = paleta.ventanaNoche || "#FFD27A";
    var mat = {
      base: base,
      ventanas: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, emissive: new THREE.Color(noche0), emissiveIntensity: 0 }),
      faroles: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: new THREE.Color(noche0), emissiveIntensity: 0 }),
      brillo: new THREE.MeshBasicMaterial({ vertexColors: true }),
      casco: invisible, bordeN: invisible
    };
    function agregar(lote, material, sombras) {
      var m = lote.malla(material || mat.base);
      if (sombras !== false) { m.castShadow = true; m.receiveShadow = true; }
      escena.add(m); return m;
    }

    // ── Agua realista: oscura, lisa, refleja el cielo del entorno; ondas que se desplazan ──
    var aguas = [];
    function crearAgua(forma, op2) {
      op2 = op2 || {};
      var tex = ondas().clone(); tex.needsUpdate = true; tex.repeat.set(forma.r ? forma.r / 18 : forma.w / 18, forma.r ? forma.r / 18 : forma.d / 18);
      var m = new THREE.MeshStandardMaterial({ color: new THREE.Color(op2.color || "#2F5A66").multiplyScalar(0.55), roughness: 0.06, metalness: 0.0, normalMap: tex, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.93, envMapIntensity: 1.3 });
      var g = forma.r ? new THREE.CircleGeometry(forma.r, 40) : new THREE.PlaneGeometry(forma.w, forma.d);
      g.rotateX(-Math.PI / 2); g.translate(forma.r ? forma.cx : forma.x + forma.w / 2, forma.y + 0.04, forma.r ? forma.cz : forma.z + forma.d / 2);
      var mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 2; escena.add(mesh); aguas.push(tex); return mesh;
    }

    // ── Copas: árboles de verdad (3 especies repetidas con InstancedMesh; el tamaño sale del dato) ──
    function crearCopas(lista) {
      if (!lista.length) return null;
      var grupo = R.bosque(lista.map(function (t, i) { var suelo = t.suelo || 0; return { x: t.x, z: t.z, y: suelo, alto: (t.y + t.r - suelo) / E, semilla: Math.round(t.x * 3 + t.z * 7 + i) }; }));
      escena.add(grupo); return grupo;
    }
    // ── Pasto realista ──
    var pastos = [];
    function crearPasto(puntos, op2) {
      op2 = op2 || {}; if (!puntos.length) return null;
      var im = R.pasto(puntos, { alto: (op2.alto || 1.8) / E * 0.5, color: op2.color });
      escena.add(im); pastos.push(im); return { poner: function () {} };
    }
    // ── Luces propias (halos de faroles, luciérnagas): puntos que suman luz ──
    var luces = [];
    function crearLuces(posiciones, op2) {
      op2 = op2 || {}; var n = posiciones.length; if (!n) return null;
      var p = new Float32Array(n * 3), f = new Float32Array(n);
      posiciones.forEach(function (q, i) { p[i * 3] = q[0]; p[i * 3 + 1] = q[1]; p[i * 3 + 2] = q[2]; f[i] = (Math.sin(i * 91.7) * 0.5 + 0.5); });
      var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aFase", new THREE.BufferAttribute(f, 1));
      var m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        uniforms: { uT: { value: 0 }, uBrillo: { value: 0 }, uColor: { value: new THREE.Color(op2.color || "#FFD27A") }, uTam: { value: op2.tam || 12 }, uVuela: { value: op2.vuelan ? 1 : 0 } },
        vertexShader: [
          "attribute float aFase; uniform float uT, uTam, uVuela, uBrillo; varying float vA;",
          "void main(){ vec3 p = position;",
          "  if (uVuela > 0.5) { p += vec3(sin(uT * 0.7 + aFase * 30.0) * 2.5, sin(uT * 1.3 + aFase * 11.0) * 1.2, cos(uT * 0.6 + aFase * 17.0) * 2.5);",
          "    vA = uBrillo * smoothstep(0.2, 1.0, sin(uT * (1.5 + aFase) + aFase * 40.0) * 0.5 + 0.5); }",
          "  else vA = uBrillo;",
          "  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(uTam * 420.0 / -mv.z, 1.5, 220.0); gl_Position = projectionMatrix * mv; }"].join("\n"),
        fragmentShader: "uniform vec3 uColor; varying float vA; void main(){ if (vA < 0.01) discard; float r = length(gl_PointCoord - 0.5) * 2.0; float a = (pow(max(0.0, 1.0 - r), 2.2) * 0.5 + (1.0 - smoothstep(0.0, 0.15, r)) * 0.6) * vA; if (a < 0.004) discard; gl_FragColor = vec4(uColor * a, 1.0); }"
      });
      var pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 6; pts.visible = false; escena.add(pts);
      var o = { pts: pts, brillo: op2.brillo || null }; luces.push(o); return o;
    }

    // ── Luz, cielo y ambiente ──
    var luz = null, fotoLuz = null, amb = null, res = null, pendiente = false, nocheK = 0, nocheAmb = 0, lunaActual = null, estacionActual = null, climaActual = null, humedadActual = null, sombraActual = null, luzActual = null;
    var cal = calidad(), lluvia = A.crearLluvia(cal.lluvia || 4000); escena.add(lluvia.malla);
    var niebla = op.nieblaReal || [45 * E, 300 * E];
    var guiaLuz = new THREE.AmbientLight("#8FA8FF", 0); escena.add(guiaLuz);
    // de noche el cielo de una ciudad no es negro: queda un resplandor azulado muy tenue (y la luna, si hay)
    var cieloNoche = new THREE.HemisphereLight("#5A6A96", "#2A2218", 0); escena.add(cieloNoche);   // el guía ve aunque sea de noche (su paleta trae "ambiente")
    var adelante = new THREE.Vector3();

    // ── Personas ──
    var gente = {}, pedidos = {}, tReloj = 0;
    function rutaModelos() { return M.RUTA_MODELOS || "mundo/modelos/"; }
    function pedir(nombre) {
      if (pedidos[nombre]) return; pedidos[nombre] = true;
      M.Personas.cargar(rutaModelos(), [nombre]).catch(function (e) { console.warn("No se pudo cargar el modelo " + nombre + ":", e); if (M.alFallarModelos) M.alFallarModelos(nombre); });
    }
    var matFantasma = null;
    function fantasmaMat() {
      if (matFantasma) return matFantasma;
      matFantasma = new THREE.MeshStandardMaterial({ color: "#9FE8F4", emissive: "#3FB8E0", emissiveIntensity: 0.9, roughness: 0.3, transparent: true, opacity: 0.42, depthWrite: false });
      matFantasma.onBeforeCompile = function (sh) {   // borde más brillante (efecto de presencia): fresnel
        sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>",
          "float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);\n outgoingLight += vec3(0.35, 0.8, 1.0) * fr * 1.4; diffuseColor.a = clamp(diffuseColor.a + fr * 0.5, 0.0, 1.0);\n#include <opaque_fragment>");
      };
      matFantasma.customProgramCacheKey = function () { return "fantasma"; };
      return matFantasma;
    }
    var geoAro = new THREE.RingGeometry(2.4, 3.1, 32); geoAro.rotateX(-Math.PI / 2); var aros = {};
    function matAro(c) { return aros[c] || (aros[c] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, depthWrite: false })); }
    function nuevaPersona(nombre, a, ficha) {
      var p = M.Personas.crear(nombre, { alto: ficha.alto });
      if (M.Reparto && M.Reparto.vestir) M.Reparto.vestir(p, ficha, a);
      if (a.fantasma) p.modelo.traverse(function (o) { if (o.isMesh) { o.material = fantasmaMat(); o.castShadow = false; o.receiveShadow = false; } });
      var s = R.sombraContacto(1.5); if (a.fantasma) s.visible = false;   // el guía no deja sombra
      p.raiz.add(s);
      escena.add(p.raiz);
      return { p: p, nombre: nombre, fantasma: !!a.fantasma, firma: ficha.firma, sombra: s, dist: 0, vel: 0, px: null, pz: null, rumbo: 0, aro: null };
    }
    function quitar(g) { escena.remove(g.p.raiz); g.p.mezclador.stopAllAction(); g.p.mezclador.uncacheRoot(g.p.modelo); }
    var vistos = 0;
    function ponerActores(lista, dt) {
      var vivos = {}; dt = dt || 0.016; vistos = 0;
      lista.forEach(function (a) {
        var ficha = M.Reparto ? M.Reparto.ficha(a) : { modelo: "Male_Adult_08", alto: 7.6 * (a.escala || 1), firma: "" };
        if (!M.Personas.fuentes[ficha.modelo]) { pedir(ficha.modelo); return; }
        var g = gente[a.id];
        if (g && (g.nombre !== ficha.modelo || g.fantasma !== !!a.fantasma || g.firma !== ficha.firma)) { quitar(g); g = null; }
        if (!g) g = gente[a.id] = nuevaPersona(ficha.modelo, a, ficha);
        var x = a.x, z = a.y, mov = g.px == null ? 0 : Math.hypot(x - g.px, z - g.pz), obj = null;
        if (mov > 30) mov = 0;   // saltó (cambio de lugar): no es caminar
        if (a.rumbo != null) obj = a.rumbo; else if (mov > 0.02) obj = Math.atan2(z - g.pz, x - g.px);
        if (obj != null) {
          if (g.px == null || a.girarYa) g.rumbo = obj;
          else { var d = obj - g.rumbo; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; g.rumbo += d * Math.min(1, dt * 10); }
        }
        var anda = a.anda != null ? a.anda : mov > 0.01;
        g.dist += mov; g.vel += ((anda ? mov / Math.max(dt, 1e-3) : 0) - g.vel) * Math.min(1, dt * 8);
        var y = (a.alto || 0) + (K.alturaSuelo ? K.alturaSuelo(x, z) : 0);
        g.p.poner({ x: x, y: y, z: z, rumbo: g.rumbo, distancia: g.dist, velocidad: anda ? Math.max(g.vel, a.fase != null && mov > 0.01 ? g.p.vCaminar * 0.6 : 0) : 0, tiempo: tReloj, semilla: ficha.semilla || 0, vuela: a.vuela });
        g.sombra.visible = !a.fantasma && (a.alto || 0) < 1; g.sombra.position.y = 0.04 - (a.alto || 0);
        if (a.aro) {
          if (!g.aro) { g.aro = new THREE.Mesh(geoAro, matAro(a.aro)); g.aro.renderOrder = 1; g.p.raiz.add(g.aro); }
          g.aro.material = matAro(a.aro); g.aro.visible = true; g.aro.position.y = 0.15;
        } else if (g.aro) g.aro.visible = false;
        g.px = x; g.pz = z; g.p.raiz.visible = true; vivos[a.id] = true; vistos++;
      });
      Object.keys(gente).forEach(function (id) { if (!vivos[id]) { quitar(gente[id]); delete gente[id]; } });
      avisos.forEach(function (s) { s.visible = false; }); var na = 0;
      lista.forEach(function (a) { if (!a.amenaza) return; var s = avisos[na] || (avisos[na] = new THREE.Sprite(aviso)); if (!s.parent) escena.add(s); s.scale.set(3.4, 5.1, 1); s.position.set(a.x, (a.alto || 0) + 11 * (a.escala || 1), a.y); s.visible = true; na++; });
    }

    // ── Extras del juego: objetivo, escudo, aviso de peligro ──
    var matEstrella = new THREE.MeshStandardMaterial({ color: "#FFC04A", emissive: "#FFB547", emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.6 });
    var geoEstrella = new THREE.OctahedronGeometry(2.6), estrellas = [];
    function estrella(i) { if (!estrellas[i]) { var e = new THREE.Mesh(geoEstrella, matEstrella); escena.add(e); estrellas[i] = e; } return estrellas[i]; }
    var escudo = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshStandardMaterial({ color: "#5FE0E6", emissive: "#2FA8C0", emissiveIntensity: 0.5, transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.1 })); escudo.visible = false; escena.add(escudo);
    var aviso = (function () {
      var cv = document.createElement("canvas"); cv.width = 64; cv.height = 96; var c = cv.getContext("2d");
      c.font = "900 84px Unbounded, sans-serif"; c.textAlign = "center"; c.lineWidth = 10; c.strokeStyle = "#1B1410"; c.strokeText("!", 32, 82); c.fillStyle = "#C8302C"; c.fillText("!", 32, 82);
      return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true, toneMapped: false });
    })();
    var avisos = [];

    var camara = new THREE.PerspectiveCamera(55, 1, 0.5, 5000), vec = new THREE.Vector3();

    var K = {
      THREE: THREE, escena: escena, Lote: Lote, mat: mat, rampa: rampa, pintar: pintar, contorno: function () { return invisible; }, agregar: agregar,
      realista: true, tinte: paleta.tinte || null,
      alLuz: [], alDibujar: [], cieloPropio: null, alturaSuelo: null,
      ponerLuz: function (posSol, foto) {
        var CF = M.CONFIG; fotoLuz = foto; pendiente = true;
        var L = lunaActual = M.Luna ? M.Luna.posicion(foto, CF.latitud, CF.diasPorAnio, posSol) : null;
        amb = A.calcular(foto);
        if (op.clima === false) { amb.lluvia = 0; amb.nubosidad = op.nubes != null ? op.nubes : 0.25; amb.niebla = 0; amb.humedad = 0; amb.charcos = 0; amb.frio = 0; amb.dureza = 0; }
        estacionActual = amb.estacion; climaActual = op.clima === false ? null : (M.Clima ? M.Clima.calcular(foto, CF) : null);
        humedadActual = { humedad: amb.humedad, charcos: amb.charcos, lluvia: amb.lluvia };
        luzActual = M.Iluminacion.calcular(posSol, L, amb);
        sombraActual = M.Sombras ? M.Sombras.calcular(posSol, { luna: L, nubosidad: amb.nubosidad }) : null;
        nocheK = Math.max(0, Math.min(1, (2 - posSol.altura) / 10));
        if (amb.estacion && op.estacion !== false) R.ponerEstacion(amb.estacion);
        var oscuro = Math.max(nocheK, luzActual.oscuridad * 0.9, 0.45 * amb.nubosidad * Math.min(1, 1 - luzActual.intensidad / 1.6));
        luces.forEach(function (o) { var b = Math.pow(oscuro, 1.2) * (o.brillo ? o.brillo(amb.estacion, climaActual) : 1); o.pts.material.uniforms.uBrillo.value = b; o.pts.visible = b > 0.02; });
        mat.ventanas.emissiveIntensity = nocheK * 0.8; mat.faroles.emissiveIntensity = nocheK * 2.2;
        cieloNoche.intensity = (op.clima === false ? 0.25 : 0.55) * luzActual.oscuridad;
        guiaLuz.intensity = (paleta.ambiente || 0) > 0.5 ? 0.9 * luzActual.oscuridad : 0;
        K.alLuz.forEach(function (f) { f(posSol, foto, nocheK); });
      },
      ponerActores: ponerActores,
      ponerExtras: function (o) {
        tReloj = o.t || 0;
        var lista = o.objetivos || (o.objetivo ? [o.objetivo] : []);
        estrellas.forEach(function (e) { e.visible = false; });
        lista.forEach(function (p, i) { var e = estrella(i); e.visible = true; e.position.set(p.x, (p.alto != null ? p.alto : 16) + Math.sin(o.t * 3 + i) * 1.5, p.y); e.rotation.y = o.t * 1.6; });
        escudo.visible = !!o.escudo; if (o.escudo) escudo.position.set(o.escudo.x, 4.5 + (o.escudo.alto || 0), o.escudo.y);
      },
      dibujar: function (renderer, cam, w, h) {
        if (!luz) { cal = calidad(); luz = R.crearLuz(renderer, escena, { sombra: cal.sombra, radioSombra: op.radioSombra || cal.radioSombra }); }
        renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
        camara.fov = cam.fov || 55; camara.aspect = w / h; camara.far = op.lejos || 5000; camara.updateProjectionMatrix();
        camara.position.set(cam.pos[0], cam.pos[1], cam.pos[2]); camara.lookAt(cam.mira[0], cam.mira[1], cam.mira[2]); camara.updateMatrixWorld();
        var foco = { x: cam.mira[0], z: cam.mira[2] };
        if (pendiente && fotoLuz) { res = luz.poner(fotoLuz, foco, amb); pendiente = false; }
        if (!res) return;
        luz.centrar(foco); luz.cielo.malla.position.copy(camara.position);
        var ahora = performance.now() / 1000;
        nocheAmb = A.aplicar(renderer, escena, amb, res, ahora, lluvia, camara);
        escena.fog.near = niebla[0] * escena.fog.near / (45 * E); escena.fog.far = niebla[1] * escena.fog.far / (300 * E);
        if (K.cieloPropio) {   // etapas de fantasía: su propio cielo, aclarado u oscurecido por la hora
          var cp = K.cieloPropio(cam), lz = 0.42 + 0.58 * (1 - nocheK), U = luz.cielo.U;
          U.uCenit.value.set(cp.cenit).multiplyScalar(lz); U.uHorizonte.value.set(cp.horizonte).multiplyScalar(lz); U.uHorizonteSol.value.set(cp.horizonte).multiplyScalar(lz);
          escena.fog.color.copy(U.uHorizonte.value);
        }
        // hacia dónde mira la cámara respecto del sol: la bruma toma el color de ESE lado del horizonte
        if (!K.cieloPropio) {
          var U2 = luz.cielo.U, hs = U2.uSol.value; adelante.set(cam.mira[0] - cam.pos[0], 0, cam.mira[2] - cam.pos[2]);
          var la = adelante.length(), hz = Math.hypot(hs.x, hs.z), lado = 0.5;
          if (la > 1e-6 && hz > 1e-6) lado = ((adelante.x * hs.x + adelante.z * hs.z) / (la * hz)) * 0.5 + 0.5;
          escena.fog.color.copy(U2.uHorizonte.value).lerp(U2.uHorizonteSol.value, Math.pow(lado, 2.2)).lerp(U2.uCenit.value, 0.16).multiplyScalar(1 - 0.3 * amb.lluvia);
        }
        aguas.forEach(function (t) { t.offset.set(ahora * 0.013, ahora * 0.009); });
        luces.forEach(function (o) { o.pts.material.uniforms.uT.value = ahora; });
        R.viento.value = ahora * (1 + 2 * (amb ? amb.lluvia : 0));
        var I = res.I; K.alDibujar.forEach(function (f) { f(cam, nocheAmb, foco, I); });
        renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setScissorTest(true);
        var ocultos = [], yo = gente[cam.sigue || "yo"];
        if (cam.despejar && yo) {
          var dYo = camara.position.distanceTo(yo.p.raiz.position);
          Object.keys(gente).forEach(function (id) { var f = gente[id]; if (f !== yo && f.p.raiz.visible && camara.position.distanceTo(f.p.raiz.position) < dYo + 2) { f.p.raiz.visible = false; ocultos.push(f); } });
        }
        renderer.render(escena, camara);
        ocultos.forEach(function (f) { f.p.raiz.visible = true; });
      },
      proyectar: function (x, y, z) { vec.set(x, y, z).project(camara); if (vec.z > 1 || vec.z < -1) return null; return { x: (vec.x + 1) / 2, y: (1 - vec.y) / 2 }; },
      noche: function () { return nocheK; }, luz: function () { return luzActual; }, sombra: function () { return sombraActual; }, luna: function () { return lunaActual; },
      estacion: function () { return estacionActual; }, clima: function () { return climaActual; }, humedad: function () { return humedadActual; },
      copas: crearCopas, pasto: crearPasto, luces: crearLuces, mojado: function () { return null; }, agua: crearAgua,
      sombraRango: function () {},
      cargando: function () { return !M.Personas.fuentes[M.Reparto ? M.Reparto.protagonista() : "Male_Adult_08"]; },
      gente: function () { return gente; }, camara: camara
    };
    if (M.Reparto) pedir(M.Reparto.protagonista());
    return K;
  }

  M.KitReal = { crear: crear, conDetalle: conDetalle, calidad: calidad };
})(typeof window !== "undefined" ? window : globalThis);

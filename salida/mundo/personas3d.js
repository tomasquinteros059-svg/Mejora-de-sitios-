/* =========================================================
 *  Salida · Mundo — personas realistas (modelos con esqueleto)
 *
 *  Modelos: Microsoft Rocketbox (licencia MIT, ver modelos/CREDITOS.md), convertidos a .glb
 *  con modelos/preparar/. Cada .glb trae la malla, el esqueleto (huesos) y sus texturas.
 *  Las animaciones (caminar, esperar…) vienen aparte y sirven para todos: mismo esqueleto.
 *
 *  Términos:
 *   - esqueleto / huesos: la malla de la persona se deforma siguiendo unos "huesos" invisibles;
 *     una animación solo dice cómo rota cada hueso en el tiempo.
 *   - clip: una animación grabada (p. ej. "caminar", 1,1 s que se repite).
 *   - mezclador (AnimationMixer): aplica uno o varios clips a la vez, con pesos (0..1), para pasar
 *     suave de "esperar" a "caminar".
 *
 *  Reloj único: nada se anima "por su cuenta". El cuadro de la animación se calcula así:
 *   - caminar: según la DISTANCIA recorrida → el pie que apoya avanza exactamente lo que avanza
 *     la persona, por eso los pies no resbalan, vaya lenta o rápida.
 *   - esperar: según el tiempo del reloj del juego, desfasado por persona (semilla).
 *
 *   - correr: igual que caminar, con su propio largo de paso.
 *   - girar en el lugar: la persona da pasitos según el ÁNGULO girado.
 *   - hablar / escuchar: gestos de conversación (cuando el juego los pide con e.gesto).
 *   - parpadeo y mirada: el parpadeo baja el hueso del párpado; la cabeza gira (con tope) hacia
 *     quien mira (e.mira). La respiración viene en la animación "esperar".
 *
 *  Animaciones de hombre (m) y de mujer (f): mismo esqueleto, distinta manera de moverse.
 *  Los niños usan las mismas, con el movimiento de la cadera escalado a su tamaño (si no, flotarían).
 *
 *  Ropa: la textura de rugosidad trae en su canal rojo una máscara "tela / piel" (ver preparar/texturas.py).
 *  Con op.tinte se tiñe la tela sin tocar piel ni pelo: dos vecinos con el mismo modelo no se ven iguales.
 *
 *  Uso:
 *    Personas.cargar(base, ["Female_Adult_01"]).then(...)   → baja modelos y animaciones (una vez)
 *    var p = Personas.crear("Female_Adult_01", { alto: 7.2, tinte: "#6A4A8A" })
 *    escena.add(p.raiz);  p.poner({ x, y, z, rumbo, distancia, velocidad, tiempo, semilla, gesto, mira })
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var fuentes = {}, clips = { m: {}, f: {} };
  var NOMBRES = ["caminar", "esperar", "correr", "hablar", "escuchar"];
  function archivo(genero, k) { return "anim_" + (genero === "f" ? "f_" : "") + k + ".glb"; }
  function generoDe(nombre) { return /Female/.test(nombre) ? "f" : "m"; }

  function cargarGLB(url) {
    var T = raiz.THREE;
    return new Promise(function (ok, mal) { new T.GLTFLoader().load(url, ok, undefined, mal); });
  }

  // Ajustes de material que el .glb no puede expresar bien
  // Texturas según la calidad: en el celular, 768 px por persona es mucha memoria de video (≈3 MB cada una).
  // Se achican al cargar (baja: 256, media: 512; alta: las originales). El protagonista conserva el doble.
  var achicadas = typeof WeakSet !== "undefined" ? new WeakSet() : null;
  function achicar(tex, lado) {
    var img = tex && tex.image; if (!img || !img.width || (achicadas && achicadas.has(tex))) return;
    if (img.width <= lado && img.height <= lado) return;
    var k = lado / Math.max(img.width, img.height), cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
    var c = cv.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(img, 0, 0, cv.width, cv.height);
    if (img.close) img.close();
    tex.image = cv; tex.needsUpdate = true; if (achicadas) achicadas.add(tex);
  }
  function ladoPersonas(protagonista) {
    var t = (M.Calidad && M.Calidad.actual().textura) || 1024;
    return t >= 1024 ? Infinity : protagonista ? t * 2 : t;
  }
  function prepararMateriales(escena, nombre) {
    var lado = typeof document !== "undefined" ? ladoPersonas(!!(M.Reparto && M.Reparto.protagonista && M.Reparto.protagonista() === nombre)) : Infinity;   // solo el protagonista elegido
    escena.traverse(function (o) {
      if (!o.isMesh) return;
      if (lado < Infinity) ["map", "normalMap", "roughnessMap", "metalnessMap", "alphaMap"].forEach(function (k) { achicar(o.material[k], k === "normalMap" ? lado / 2 : lado); });
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = false;   // la caja de una malla con huesos no sigue a la animación: mejor no recortarla
      var m = o.material;
      if (/opacity/.test(m.name)) {
        // Pelo: recorte por alfa con "alpha to coverage" → bordes suaves con el antialias, sin ordenar capas.
        m.alphaTest = 0.42; m.alphaToCoverage = true; m.transparent = false; m.depthWrite = true; m.side = raiz.THREE.DoubleSide;
        // mate y con poco reflejo del cielo: en ángulos rasantes el reflejo pintaba las tarjetas de gris (las "placas")
        m.roughness = 0.92; m.envMapIntensity = 0.18; m.color.set("#D8D0C8");
        normalesDeVolumen(o.geometry);
        // las dos caras de cada tarjeta usan la misma normal (la del volumen): si no, el revés se ve negro
        m.onBeforeCompile = function (sh) {
          sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>",
            "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
        };
        m.customProgramCacheKey = function () { return "pelo-volumen"; };
      } else if (/head/.test(m.name)) {
        m.roughness = 0.78; m.envMapIntensity = 0.75; if (m.normalMap) m.normalScale.set(0.8, 0.8);    // piel: brillo suave, no plástico
      } else {
        m.roughness = 0.95; m.envMapIntensity = 0.7;
      }
      m.metalnessMap = null;    // la textura de rugosidad trae la máscara de ropa en el rojo; el metal es 0 igual
      m.needsUpdate = true;
    });
  }

  // Pelo hecho de "tarjetas" (planos con recorte por alfa): si cada tarjeta recibe la luz con su propia
  // normal, se ven placas planas. Se reemplaza por la normal de un volumen (desde el centro de la cabeza
  // hacia afuera), como se ilumina una melena real. Se hace una sola vez por modelo (geometría compartida).
  function normalesDeVolumen(geo) {
    if (geo.userData.volumen) return; geo.userData.volumen = true;
    var p = geo.attributes.position, n = geo.attributes.normal, c = [0, 0, 0], min = 1e9, max = -1e9;
    for (var i = 0; i < p.count; i++) { c[0] += p.getX(i); c[1] += p.getY(i); c[2] += p.getZ(i); min = Math.min(min, p.getY(i)); max = Math.max(max, p.getY(i)); }
    c = [c[0] / p.count, c[1] / p.count - (max - min) * 0.35, c[2] / p.count];   // un poco más abajo: la melena es una cúpula
    for (i = 0; i < p.count; i++) {
      var rx = p.getX(i) - c[0], ry = p.getY(i) - c[1], rz = p.getZ(i) - c[2], l = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
      var ox = n.getX(i), oy = n.getY(i), oz = n.getZ(i), s = ox * rx + oy * ry + oz * rz < 0 ? -1 : 1;   // la normal original, del lado de afuera
      var x = rx / l * 0.8 + ox * s * 0.2, y = ry / l * 0.8 + oy * s * 0.2, z = rz / l * 0.8 + oz * s * 0.2, k = Math.sqrt(x * x + y * y + z * z) || 1;
      n.setXYZ(i, x / k, y / k, z / k);
    }
    n.needsUpdate = true;
  }

  // Mide cuánto avanza un ciclo de caminar (o correr): en el ciclo "en el lugar", cada pie retrocede un paso
  // mientras apoya; el cuerpo avanza dos pasos por ciclo.
  function medirPaso(escena, clip) {
    var T = raiz.THREE, mix = new T.AnimationMixer(escena), acc = mix.clipAction(clip); acc.play();
    var pie = escena.getObjectByName("Bip01_L_Foot") || escena.getObjectByName("Bip01 L Foot"), v = new T.Vector3(), min = 1e9, max = -1e9;
    if (!pie) return 1.4;
    for (var i = 0; i <= 48; i++) { mix.setTime(clip.duration * i / 48); escena.updateMatrixWorld(true); pie.getWorldPosition(v); min = Math.min(min, v.z); max = Math.max(max, v.z); }
    mix.stopAllAction(); mix.uncacheRoot(escena);
    return 2 * (max - min);
  }

  // Las animaciones se grabaron con un adulto: la traslación de la raíz y la pelvis se escala al tamaño del modelo.
  function adaptarClip(clip, escena) {
    var tracks = clip.tracks.map(function (t) {
      var m = /^(.*)\.position$/.exec(t.name); if (!m) return t;
      var hueso = escena.getObjectByName(m[1]); if (!hueso) return t;
      var v = t.values, l0 = Math.hypot(v[0], v[1], v[2]), l1 = hueso.position.length();
      if (!(l0 > 1e-6) || Math.abs(l1 / l0 - 1) < 0.04) return t;
      var c = t.clone(), k = l1 / l0; for (var i = 0; i < c.values.length; i++) c.values[i] *= k; return c;
    });
    return new raiz.THREE.AnimationClip(clip.name, clip.duration, tracks);
  }

  var enCurso = {};
  // salida-completa.html (sin conexión) trae los modelos incrustados: Mundo.MODELOS_EMBEBIDOS[archivo] = "data:…"
  function urlDe(base, arch) { var e = M.MODELOS_EMBEBIDOS; return (e && e[arch]) || base + arch; }
  function cargarAnims(base, genero) {
    var tareas = NOMBRES.filter(function (k) { return !clips[genero][k]; }).map(function (k) {
      var url = urlDe(base, archivo(genero, k));
      return enCurso[url] || (enCurso[url] = cargarGLB(url).then(function (g) { var c = g.animations[0]; c.name = k; clips[genero][k] = c; }));
    });
    return Promise.all(tareas);
  }

  function cargar(base, modelos) {
    base = base || "mundo/modelos/";
    var tareas = [];
    (modelos || []).forEach(function (n) {
      tareas.push(cargarAnims(base, generoDe(n)));
      if (fuentes[n]) return;
      var url = urlDe(base, n + ".glb");
      tareas.push(enCurso[url] || (enCurso[url] = cargarGLB(url).then(function (g) {
        prepararMateriales(g.scene, n);
        var caja = new raiz.THREE.Box3().setFromObject(g.scene);
        fuentes[n] = { gltf: g, scene: g.scene, genero: generoDe(n), alto: caja.max.y - caja.min.y || 1.8, clips: null, paso: null };
      })));
    });
    return Promise.all(tareas).then(function () { (modelos || []).forEach(prepararModelo); });
  }
  // Clips adaptados y largo de paso de cada modelo (una vez, cuando están modelo y animaciones)
  function prepararModelo(n) {
    var f = fuentes[n]; if (!f || f.clips) return;
    var cg = clips[f.genero]; if (!cg.caminar) return;
    var T = raiz.THREE, muestra = T.SkeletonUtils.clone(f.scene);
    f.clips = {}; NOMBRES.forEach(function (k) { if (cg[k]) f.clips[k] = adaptarClip(cg[k], muestra); });
    f.paso = { caminar: medirPaso(muestra, f.clips.caminar), correr: f.clips.correr ? medirPaso(muestra, f.clips.correr) : 0 };
  }

  // Ropa teñida: se comparte un material por (material original, tinte)
  var tenidos = {};
  function tenir(mat, tinte, fuerza) {
    var clave = mat.uuid + tinte + fuerza; if (tenidos[clave]) return tenidos[clave];
    var m = mat.clone(), c = new raiz.THREE.Color(tinte);
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTinte = { value: c }; sh.uniforms.uFuerza = { value: fuerza };
      sh.fragmentShader = "uniform vec3 uTinte; uniform float uFuerza;\n" + sh.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\n#ifdef USE_ROUGHNESSMAP\n float ropaT = texture2D(roughnessMap, vRoughnessMapUv).r;\n" +
        " float lumT = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\n" +
        " diffuseColor.rgb = mix(diffuseColor.rgb, uTinte * (0.35 + lumT * 1.9), smoothstep(0.4, 0.8, ropaT) * uFuerza);\n#endif");
    };
    m.customProgramCacheKey = function () { return "tenido"; };
    return (tenidos[clave] = m);
  }

  function smooth(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  /** op: { alto (unidades del juego, 7.6 por defecto), tinte ("#rrggbb", opcional), fuerzaTinte (0..1), encorvado (rad) } */
  function crear(nombre, op) {
    op = op || {}; var T = raiz.THREE, f = fuentes[nombre];
    if (!f) throw new Error("modelo no cargado: " + nombre);
    prepararModelo(nombre);
    var modelo = T.SkeletonUtils.clone(f.scene);      // comparte mallas y texturas; solo copia los huesos
    if (op.tinte) modelo.traverse(function (o) { if (o.isMesh && /body/.test(o.material.name)) o.material = tenir(o.material, op.tinte, op.fuerzaTinte != null ? op.fuerzaTinte : 0.55); });
    var esc = (op.alto || 7.6) / f.alto;
    var cuerpo = new T.Group(); cuerpo.add(modelo); modelo.scale.setScalar(esc);
    modelo.rotation.y = Math.PI / 2;                   // el modelo mira a +Z; el juego usa rumbo 0 = +X (este)
    var raizP = new T.Group(); raizP.add(cuerpo);
    var mix = new T.AnimationMixer(modelo), acc = {}, C = f.clips || {};
    Object.keys(C).forEach(function (k) { acc[k] = mix.clipAction(C[k]); acc[k].play(); acc[k].setEffectiveWeight(0); });
    var paso = ((f.paso && f.paso.caminar) || 1.4) * esc, pasoC = ((f.paso && f.paso.correr) || 2.6) * esc;   // unidades del juego por ciclo
    var vCaminar = paso / (C.caminar ? C.caminar.duration : 1.1), vCorrer = pasoC / (C.correr ? C.correr.duration : 0.7);

    // huesos para parpadeo y mirada
    function hueso(n) { return modelo.getObjectByName("Bip01_" + n) || modelo.getObjectByName("Bip01 " + n); }
    var cabeza = hueso("Head"), cuello = hueso("Neck"), parpados = [["REyeBlinkTop", "REyeBlinkBottom"], ["LEyeBlinkTop", "LEyeBlinkBottom"]].map(function (p) {
      var a = hueso(p[0]), b = hueso(p[1]); return a && b && a.parent === b.parent ? { a: a, desde: a.position.clone(), hasta: b.position.clone() } : null;
    }).filter(Boolean);
    var columna = hueso("Spine1"), encorvado = op.encorvado || 0, derecha = new T.Vector3();
    var giroAcum = 0, rumboPrev = null, tPrev = null, yawCabeza = 0, qTmp = new T.Quaternion(), qPadre = new T.Quaternion(), eje = new T.Vector3(0, 1, 0), vTmp = new T.Vector3();

    /** e: { x, y, z, rumbo (rad, 0 = este, π/2 = sur), distancia (recorrida, acumulada), velocidad (unid/s), tiempo (s del reloj), semilla,
     *       gesto ("hablar" | "escuchar" | null), mira ({x, y, z} en el mundo, o null) } */
    function poner(e) {
      raizP.position.set(e.x || 0, e.y || 0, e.z || 0);
      var rumbo = e.rumbo || 0; raizP.rotation.y = -rumbo;
      var t = e.tiempo || 0, dt = tPrev == null ? 0 : Math.max(0, Math.min(0.25, t - tPrev)); tPrev = t;
      var dr = rumboPrev == null ? 0 : rumbo - rumboPrev; while (dr > Math.PI) dr -= 2 * Math.PI; while (dr < -Math.PI) dr += 2 * Math.PI; rumboPrev = rumbo;
      var s = e.semilla || 0, v = e.velocidad || 0;
      var anda = smooth(0, vCaminar * 0.45, v), corre = C.correr ? smooth(vCaminar * 1.35, Math.max(vCaminar * 1.9, vCorrer * 0.8), v) : 0;
      // girar en el lugar: pasitos según el ángulo (medio paso por cada 90°)
      var gira = dt > 0 ? Math.min(1, Math.abs(dr) / dt / 2.5) * (1 - anda) : 0;
      giroAcum += Math.abs(dr) / (Math.PI / 2) * 0.5 * paso;
      var quieto = 1 - Math.max(anda, gira * 0.6);
      if (acc.caminar) { acc.caminar.time = ((((e.distancia || 0) + giroAcum) / paso + s * 0.37) % 1 + 1) % 1 * C.caminar.duration; acc.caminar.setEffectiveWeight(anda * (1 - corre) + gira * 0.6); }
      if (acc.correr) { acc.correr.time = (((e.distancia || 0) / pasoC + s * 0.37) % 1 + 1) % 1 * C.correr.duration; acc.correr.setEffectiveWeight(anda * corre); }
      var gesto = e.gesto && acc[e.gesto] ? e.gesto : null;
      ["esperar", "hablar", "escuchar"].forEach(function (k) {
        if (!acc[k]) return; var d = C[k].duration;
        acc[k].time = ((t + s * 7.3) % d + d) % d;
        acc[k].setEffectiveWeight((gesto ? k === gesto : k === "esperar") ? quieto : 0);
      });
      mix.update(0);
      // parpadeo: cada 3–6 s (según la semilla), 0,15 s
      if (parpados.length) {
        var per = 3 + s * 3, ph = ((t + s * 11) % per + per) % per, k = ph < 0.15 ? Math.sin(Math.PI * ph / 0.15) : 0;
        parpados.forEach(function (p) { p.a.position.lerpVectors(p.desde, p.hasta, 0.8 * k); });
      }
      // postura (p. ej. el ladrón va encorvado): la columna se inclina hacia adelante
      if (encorvado && columna) {
        raizP.updateMatrixWorld(true); derecha.set(0, 0, 1).applyQuaternion(raizP.quaternion);
        columna.parent.getWorldQuaternion(qPadre); qTmp.setFromAxisAngle(derecha, -encorvado * (1 - anda * 0.4));
        var qc = qPadre.clone().invert(); columna.quaternion.premultiply(qc.multiply(qTmp).multiply(qPadre));
      }
      // mirada: la cabeza gira hacia quien mira (tope ±60°), suave
      if (cabeza && cuello) {
        var obj = 0;
        if (e.mira) { var ang = Math.atan2(e.mira.z - (e.z || 0), e.mira.x - (e.x || 0)) - rumbo; while (ang > Math.PI) ang -= 2 * Math.PI; while (ang < -Math.PI) ang += 2 * Math.PI; if (Math.abs(ang) < 1.9) obj = Math.max(-1.05, Math.min(1.05, ang)); }
        yawCabeza += (obj - yawCabeza) * Math.min(1, (dt || 0.016) * 5);
        if (Math.abs(yawCabeza) > 0.002) {
          raizP.updateMatrixWorld(true);
          cuello.getWorldQuaternion(qPadre);   // giro en el eje vertical del mundo, aplicado en el espacio del padre de la cabeza
          qTmp.setFromAxisAngle(eje, -yawCabeza); var qi = qPadre.clone().invert();
          cabeza.quaternion.premultiply(qi.multiply(qTmp).multiply(qPadre));
        }
      }
    }
    return { raiz: raizP, modelo: modelo, poner: poner, paso: paso, vCaminar: vCaminar, vCorrer: vCorrer, escala: esc, mezclador: mix, hueso: hueso, genero: f.genero };
  }

  M.Personas = { cargar: cargar, crear: crear, fuentes: fuentes, clips: clips, medirPaso: medirPaso, generoDe: generoDe };
})(typeof window !== "undefined" ? window : globalThis);

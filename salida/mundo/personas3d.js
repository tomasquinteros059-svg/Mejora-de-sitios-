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
 *  Uso:
 *    Personas.cargar(base).then(...)              → baja los modelos y animaciones (una vez)
 *    var p = Personas.crear("Male_Adult_17", { alto: 7.6 })
 *    escena.add(p.raiz);  p.poner({ x, y, z, rumbo, distancia, velocidad, tiempo, semilla })
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var fuentes = {}, clips = {}, pasoCiclo = null;   // pasoCiclo: metros (del modelo) que avanza un ciclo de caminar
  var ANIMS = { caminar: "anim_caminar.glb", esperar: "anim_esperar.glb" };

  function cargarGLB(url) {
    var T = raiz.THREE;
    return new Promise(function (ok, mal) { new T.GLTFLoader().load(url, ok, undefined, mal); });
  }

  // Ajustes de material que el .glb no puede expresar bien
  function prepararMateriales(escena) {
    escena.traverse(function (o) {
      if (!o.isMesh) return;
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

  // Mide cuánto avanza un ciclo de caminar: en el ciclo "en el lugar", cada pie retrocede un paso
  // mientras apoya; el cuerpo avanza dos pasos por ciclo.
  function medirPaso(escena, clip) {
    var T = raiz.THREE, mix = new T.AnimationMixer(escena), acc = mix.clipAction(clip); acc.play();
    var pie = escena.getObjectByName("Bip01_L_Foot") || escena.getObjectByName("Bip01 L Foot"), v = new T.Vector3(), min = 1e9, max = -1e9;
    if (!pie) return 1.4;
    for (var i = 0; i <= 48; i++) { mix.setTime(clip.duration * i / 48); escena.updateMatrixWorld(true); pie.getWorldPosition(v); min = Math.min(min, v.z); max = Math.max(max, v.z); }
    mix.stopAllAction(); mix.uncacheRoot(escena);
    return 2 * (max - min);
  }

  function cargar(base, modelos) {
    base = base || "mundo/modelos/";
    var nombres = modelos || [];
    var tareas = (nombres || []).filter(function (n) { return !fuentes[n]; }).map(function (n) {
      return cargarGLB(base + n + ".glb").then(function (g) { prepararMateriales(g.scene); fuentes[n] = g; });
    });
    Object.keys(ANIMS).forEach(function (k) {
      if (!clips[k]) tareas.push(cargarGLB(base + ANIMS[k]).then(function (g) {
        var c = g.animations[0]; c.name = k;
        // quitar pistas de huesos que el modelo no tiene (así no avisa en consola)
        clips[k] = c;
      }));
    });
    return Promise.all(tareas).then(function () {
      var una = fuentes[Object.keys(fuentes)[0]];
      if (una && pasoCiclo == null && clips.caminar) pasoCiclo = medirPaso(raiz.THREE.SkeletonUtils.clone(una.scene), clips.caminar);
    });
  }

  /** op: { alto (unidades del juego, 7.6 por defecto) } */
  function crear(nombre, op) {
    op = op || {}; var T = raiz.THREE, g = fuentes[nombre];
    if (!g) throw new Error("modelo no cargado: " + nombre);
    var modelo = T.SkeletonUtils.clone(g.scene);      // comparte mallas y texturas; solo copia los huesos
    var caja = new T.Box3().setFromObject(g.scene), altoModelo = caja.max.y - caja.min.y || 1.8;
    var esc = (op.alto || 7.6) / altoModelo;
    var cuerpo = new T.Group(); cuerpo.add(modelo); modelo.scale.setScalar(esc);
    modelo.rotation.y = Math.PI / 2;                   // el modelo mira a +Z; el juego usa rumbo 0 = +X (este)
    var raizP = new T.Group(); raizP.add(cuerpo);
    var mix = new T.AnimationMixer(modelo), acc = {};
    Object.keys(clips).forEach(function (k) { acc[k] = mix.clipAction(clips[k]); acc[k].play(); acc[k].setEffectiveWeight(0); });
    var paso = (pasoCiclo || 1.4) * esc;               // unidades del juego que avanza un ciclo de caminar
    var vCaminar = paso / (clips.caminar ? clips.caminar.duration : 1.1);   // velocidad "natural" del clip

    /** e: { x, y, z, rumbo (rad, 0 = este, π/2 = sur), distancia (recorrida, acumulada), velocidad (unid/s), tiempo (s del reloj), semilla } */
    function poner(e) {
      raizP.position.set(e.x || 0, e.y || 0, e.z || 0);
      raizP.rotation.y = -(e.rumbo || 0);
      var s = e.semilla || 0, w = Math.max(0, Math.min(1, (e.velocidad || 0) / (vCaminar * 0.45)));
      w = w * w * (3 - 2 * w);
      if (acc.caminar) { var d = clips.caminar.duration; acc.caminar.time = (((e.distancia || 0) / paso + s * 0.37) % 1 + 1) % 1 * d; acc.caminar.setEffectiveWeight(w); }
      if (acc.esperar) { var de = clips.esperar.duration; acc.esperar.time = (((e.tiempo || 0) + s * 7.3) % de + de) % de; acc.esperar.setEffectiveWeight(1 - w); }
      mix.update(0);
    }
    return { raiz: raizP, modelo: modelo, poner: poner, paso: paso, vCaminar: vCaminar, escala: esc, mezclador: mix };
  }

  M.Personas = { cargar: cargar, crear: crear, fuentes: fuentes, clips: clips, medirPaso: medirPaso };
})(typeof window !== "undefined" ? window : globalThis);

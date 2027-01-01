/* =========================================================
 *  Salida · Mundo — Reparto: qué modelo 3D le toca a cada persona del juego
 *
 *  Regla: la misma persona → siempre el mismo modelo (en la calle y en su retrato). La elección
 *  sale solo de su identidad (id del vecino, "yo", "guia", "pol3"...) y de su aspecto (look):
 *  mujer / hombre, niño → modelo de niño, policía/guardia → uniforme, etc. Nunca del color de
 *  piel para decidir quién es ladrón: al ladrón lo marcan la ropa (polerón oscuro con capucha)
 *  y la postura (encorvado).
 *
 *  Variedad: cada persona lleva un tinte de ropa fijo (sale de su id y del color de camisa de su
 *  "look", el mismo del dibujo 2D). Si aun así dos personas juntas quedan iguales, el kit 3D
 *  le da a la segunda otro tinte (Reparto.distinguir).
 *
 *  Guía: persona realista con antiparras y un tanque de bronce a la espalda, vista como presencia
 *  azul translúcida (solo la ve quien la puede ver: el guía; el jugador nunca, ver actores3D).
 *
 *  El protagonista lo elige el jugador (A, B o C) y se guarda aparte de la partida
 *  (localStorage "salida.protagonista"): no cambia los datos guardados del juego.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};

  var PROTAGONISTAS = { A: "Male_Adult_17", B: "Male_Adult_04", C: "Male_Adult_08" };
  // Catálogo: modelo → { tipo, alto (m) }. Los archivos están en modelos/ (ver modelos/preparar/README.md).
  var CATALOGO = {
    Male_Adult_17: { tipo: "protagonista", alto: 1.81 }, Male_Adult_04: { tipo: "protagonista", alto: 1.79 }, Male_Adult_08: { tipo: "protagonista", alto: 1.8 },
    Female_Adult_01: { tipo: "mujer", alto: 1.68 }, Female_Adult_04: { tipo: "mujer", alto: 1.7 }, Female_Adult_08: { tipo: "mujer", alto: 1.66 },
    Female_Adult_11: { tipo: "guia", alto: 1.69 }, Female_Adult_14: { tipo: "mujer", alto: 1.67 },
    Male_Adult_05: { tipo: "hombre", alto: 1.78 }, Male_Adult_09: { tipo: "hombre", alto: 1.8 }, Male_Adult_13: { tipo: "hombre", alto: 1.77 },
    Male_Adult_16: { tipo: "hombre", alto: 1.79 }, Business_Male_02: { tipo: "hombre", alto: 1.8 },
    Female_Child_01: { tipo: "nina", alto: 1.3 }, Male_Child_01: { tipo: "nino", alto: 1.32 }, Male_Child_02: { tipo: "nino", alto: 1.34 },
    Police_Male_01: { tipo: "policia", alto: 1.82 }, Police_Male_03: { tipo: "guardia", alto: 1.83 },
    Male_Adult_18: { tipo: "ladron", alto: 1.78 },
    Male_Adult_14: { tipo: "guia", alto: 1.79 }
  };
  var GUIAS = { m: "Male_Adult_14", f: "Female_Adult_11" };
  // Seres de las etapas (cielo, infierno, juicio): modelos reales + accesorio + aura
  var SERES = {
    cielo: { modelos: ["Female_Adult_14", "Male_Adult_13"], acc: "alas", aura: "oro" }, angel: { modelos: ["Female_Adult_14", "Male_Adult_13"], acc: "alas", aura: "oro" },
    infierno: { modelos: ["Male_Adult_09", "Female_Adult_04"], acc: "cuernos", aura: "rojo" }, demonio: { modelos: ["Male_Adult_09", "Female_Adult_04"], acc: "cuernos", aura: "rojo" },
    guardian: { modelos: ["Police_Male_03"], acc: "cuernos", aura: "rojo" },   // guardián del infierno: uniforme oscuro y cuernos
    alma: { modelos: ["Female_Adult_01", "Male_Adult_05", "Female_Adult_08", "Male_Adult_16"], acc: "luz", aura: "azul" }
  };
  // Tintes de ropa apagados (telas teñidas, no colores de dibujo animado)
  var PALETA = ["#5B6E8C", "#7A5238", "#5E7052", "#8A7A58", "#6A4A66", "#3E5660", "#8C5A4A", "#4A4A52", "#7C6E8E", "#5A6448"];

  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function leer(k) { try { return raiz.localStorage ? raiz.localStorage.getItem(k) : null; } catch (e) { return null; } }
  function guardar(k, v) { try { if (raiz.localStorage) raiz.localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento: queda en memoria */ } }

  var elegido = null;
  function letraProtagonista() { if (!elegido) { var l = leer("salida.protagonista"); elegido = PROTAGONISTAS[l] ? l : "A"; } return elegido; }
  function protagonista() { return PROTAGONISTAS[letraProtagonista()]; }
  function elegirProtagonista(letra) { if (!PROTAGONISTAS[letra]) return false; elegido = letra; guardar("salida.protagonista", letra); if (M.Reparto.alCambiar) M.Reparto.alCambiar(letra); return true; }
  function yaEligio() { return !!PROTAGONISTAS[leer("salida.protagonista")]; }

  function de(tipo) { return Object.keys(CATALOGO).filter(function (k) { return CATALOGO[k].tipo === tipo; }); }
  function elegir(lista, clave) { return lista[hash(clave) % lista.length]; }
  // El tinte del "look" (camisa del dibujo 2D) llevado a un tono de tela apagado
  function apagar(hex) {
    var n = parseInt(String(hex).slice(1), 16); if (!(n >= 0)) return null;
    var r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255, l = 0.299 * r + 0.587 * g + 0.114 * b, k = 0.55;
    function c(v) { return Math.round(Math.max(30, Math.min(200, (v * k + l * (1 - k)) * 0.8))); }
    return "#" + ((1 << 24) + (c(r) << 16) + (c(g) << 8) + c(b)).toString(16).slice(1);
  }

  // Identidad estable para un look sin id (p. ej. el retrato de quien manda una carta)
  function idDeLook(L) { return "look:" + hash(JSON.stringify(L || {})); }

  /**
   * a: actor de actores3D ({ id, L: look, escala, fantasma, ... }) → ficha { modelo, alto (unidades), semilla, firma, tinte, tipo, accesorios, espiritu, encorvado }
   * Pura: mismo actor, misma ficha.
   */
  function ficha(a) {
    var L = a.L || {}, id = String(a.id != null ? a.id : idDeLook(L)), modelo, tipo, tinte = null, fuerza = 0.62, acc = null, encorvado = 0;
    var esGuia = id === "guia" || id === "q" || /^og\d/.test(id), aura = esGuia ? "azul" : null;
    var ser = /^ser:/.test(id) ? id.slice(4) : L.ser || (a.fantasma === "alma" ? "alma" : L.alas ? "angel" : L.cuernos ? (/^ch\d/.test(id) ? "guardian" : "demonio") : null);
    if (ser) {   // seres de las etapas: personas reales con plumas, cuernos o luz
      var S = SERES[ser] || SERES.alma; modelo = elegir(S.modelos, id); tipo = "ser"; acc = S.acc; aura = S.aura;
    } else if (esGuia) {
      var Lg = (id === "guia" || id === "q") && M.lookGuia ? M.lookGuia() : { fem: hash(id) % 2 === 0 };
      modelo = GUIAS[Lg.fem ? "f" : "m"]; tipo = "guia"; acc = "guia";
    } else if (id === "yo" || L === M.LOOK_JUGADOR) { modelo = protagonista(); tipo = "protagonista"; }
    else if (id === "presidente" || L === M.LOOK_PRESIDENTE) { modelo = "Police_Male_01"; tipo = "presidente"; tinte = "#5A1E2A"; fuerza = 0.8; }   // uniforme granate, sin insignias
    else if (id === "supervisor") { modelo = "Business_Male_02"; tipo = "presidente"; }
    else if (L.police) { modelo = elegir(de("policia").concat(de("guardia")), id); tipo = "policia"; }
    else if (L.hood) {   // ladrón: lo marca la ropa y la postura
      modelo = "Male_Adult_18"; tipo = "ladron"; encorvado = 0.12;
      if (L.shirt && L.shirt.toLowerCase() === "#c8302c") { tinte = "#8A2226"; fuerza = 0.7; }   // así lo ve el guía (en rojo)
    } else {
      tipo = L.kid ? (L.fem ? "nina" : "nino") : L.fem ? "mujer" : "hombre";
      var lista = de(tipo); if (!lista.length) lista = de(L.fem ? "mujer" : "hombre");
      modelo = elegir(lista, id);
      var h = hash(id + "ropa");
      if (h % 4) tinte = h % 4 === 1 && L.shirt ? apagar(L.shirt) : PALETA[(h >>> 3) % PALETA.length];
    }
    if (ajustes[id]) { tinte = ajustes[id]; fuerza = 0.62; }   // ropa que se le cambió una vez para no repetir: la conserva (también en su retrato)
    var cat = CATALOGO[modelo] || { alto: 1.8 }, nino = cat.tipo === "nino" || cat.tipo === "nina";
    if (tipo === "ser" && !acc) acc = null;
    var escala = nino ? 1 : (a.escala || 1);
    var alto = 7.6 * (cat.alto / 1.81) * escala;
    return { id: id, modelo: modelo, alto: alto, semilla: (hash(id) % 1000) / 1000, tinte: tinte, fuerzaTinte: fuerza, tipo: tipo,
      accesorios: acc, espiritu: !!a.fantasma, encorvado: encorvado, aura: aura,
      firma: modelo + "|" + (tinte || "") + "|" + (a.fantasma ? "f" : "") };
  }

  /** Si dos personas de la lista quedan con el mismo modelo y la misma ropa, la segunda (en orden de id) cambia de tinte. */
  var ajustes = {};
  function distinguir(fichas) {
    var vistos = {};
    fichas.slice().sort(function (x, y) { return x.id < y.id ? -1 : 1; }).forEach(function (f) {
      if (f.tipo === "protagonista" || f.tipo === "guia" || f.tipo === "presidente") return;
      var k = f.modelo + "|" + (f.tinte || ""), n = 0;
      while (vistos[k] && n < PALETA.length) { f.tinte = ajustes[f.id] = PALETA[(hash(f.id) + n) % PALETA.length]; f.fuerzaTinte = 0.62; k = f.modelo + "|" + f.tinte; n++; }
      vistos[k] = true; f.firma = f.modelo + "|" + (f.tinte || "") + "|" + (f.espiritu ? "f" : "");
    });
    return fichas;
  }

  // ── Accesorios y presencia del guía ──
  var matBronce = null, matVidrio = null, matCuero = null, espiritus = {};
  function materiales(T) {
    if (matBronce) return;
    matBronce = new T.MeshStandardMaterial({ color: "#B08A4A", metalness: 0.9, roughness: 0.34 });
    matVidrio = new T.MeshStandardMaterial({ color: "#2A3A40", metalness: 0.2, roughness: 0.08, envMapIntensity: 1.4 });
    matCuero = new T.MeshStandardMaterial({ color: "#3A2618", roughness: 0.8 });
  }
  function colgar(T, p, nombreHueso, obj, pos) {
    // pos: posición deseada en metros, relativa al hueso y en los ejes de la persona (x adelante, y arriba, z derecha)
    var h = p.hueso(nombreHueso); if (!h) return;
    p.raiz.position.set(0, 0, 0); p.raiz.rotation.set(0, 0, 0); p.raiz.updateMatrixWorld(true);
    var m = p.raiz.userData.metro || 4.2, w = new T.Vector3(); h.getWorldPosition(w);
    w.add(new T.Vector3(pos[0] * m, pos[1] * m, pos[2] * m));
    var mundo = new T.Matrix4().compose(w, new T.Quaternion(), new T.Vector3(m, m, m));
    var local = new T.Matrix4().copy(h.matrixWorld).invert().multiply(mundo);
    local.decompose(obj.position, obj.quaternion, obj.scale); h.add(obj);
  }
  function antiparras(T) {
    var g = new T.Group(), aro = new T.TorusGeometry(0.026, 0.007, 8, 20), lente = new T.CircleGeometry(0.024, 20);
    [-1, 1].forEach(function (s) {
      var a = new T.Mesh(aro, matBronce); a.rotation.y = Math.PI / 2; a.position.set(0, 0, s * 0.034); g.add(a);
      var l = new T.Mesh(lente, matVidrio); l.rotation.y = Math.PI / 2; l.position.set(0.004, 0, s * 0.034); g.add(l);
    });
    var correa = new T.Mesh(new T.CylinderGeometry(0.098, 0.098, 0.018, 24, 1, true), matCuero); correa.position.set(-0.075, 0, 0); g.add(correa);
    return g;
  }
  function tanque(T) {
    var g = new T.Group(), cil = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 0.42, 20), matBronce); g.add(cil);
    [-1, 1].forEach(function (s) { var t = new T.Mesh(new T.SphereGeometry(0.075, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), matBronce); t.position.y = s * 0.21; if (s < 0) t.rotation.x = Math.PI; g.add(t); });
    var valv = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.07, 10), matBronce); valv.position.y = 0.3; g.add(valv);
    var rueda = new T.Mesh(new T.TorusGeometry(0.028, 0.006, 6, 14), matBronce); rueda.rotation.x = Math.PI / 2; rueda.position.y = 0.33; g.add(rueda);
    [-0.12, 0.1].forEach(function (y) { var c = new T.Mesh(new T.TorusGeometry(0.078, 0.008, 6, 24), matCuero); c.rotation.x = Math.PI / 2; c.position.y = y; g.add(c); });
    return g;
  }
  // Alas de plumas: cada pluma es un plano con una textura de pluma (recorte por alfa), en abanico
  var matPluma = null;
  function pluma(T) {
    if (matPluma) return matPluma;
    var cv = document.createElement("canvas"); cv.width = 64; cv.height = 256; var c = cv.getContext("2d");
    c.fillStyle = "#F4EEE2"; c.beginPath(); c.moveTo(32, 2); c.bezierCurveTo(60, 60, 58, 200, 34, 254); c.lineTo(30, 254); c.bezierCurveTo(6, 200, 4, 60, 32, 2); c.fill();
    c.strokeStyle = "rgba(150,140,120,.6)"; c.lineWidth = 0.8;
    for (var y = 20; y < 250; y += 5) { c.beginPath(); c.moveTo(32, y); c.lineTo(8 + y * 0.02, y - 10); c.moveTo(32, y); c.lineTo(56 - y * 0.02, y - 10); c.stroke(); }
    c.strokeStyle = "#B8AC94"; c.lineWidth = 2; c.beginPath(); c.moveTo(32, 4); c.lineTo(32, 254); c.stroke();
    var t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace;
    return (matPluma = new T.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.85, emissive: "#6A6252", shadowSide: T.DoubleSide }));
  }
  function alas(T) {
    // Ejes (como colgar): x adelante, y arriba, z a la derecha. Cada pluma es un plano en el plano de la espalda
    // (normal hacia atrás) que cuelga desde su base; se gira sobre el eje x para apuntar hacia afuera.
    //   dirección de la pluma = (0, cos φ, lado·sen φ): φ pequeño = hacia arriba, φ = π/2 = al costado, φ > π/2 = hacia abajo.
    var g = new T.Group(), geo = new T.PlaneGeometry(0.15, 0.5); geo.translate(0, -0.25, 0); geo.rotateY(Math.PI / 2);
    [-1, 1].forEach(function (sd) {
      [[16, 1.0, 0], [12, 0.6, 0.01], [9, 0.34, 0.02]].forEach(function (fila) {   // plumas largas, medianas y cubiertas
        for (var i = 0; i < fila[0]; i++) {
          var f = i / (fila[0] - 1), pl = new T.Mesh(geo, pluma(T)); pl.userData.propio = true;
          var phi = 0.5 + f * 2.0, largo = fila[1] * (0.7 + 0.9 * Math.sin(Math.PI * (0.1 + 0.8 * f)));
          var base = 0.06 + (0.1 + 0.55 * Math.sin(f * 1.5)) * (fila[1] > 0.5 ? 1 : 0.8);   // la base sigue el "brazo" del ala, del omóplato hacia afuera
          pl.scale.set(1, largo, 1);
          pl.position.set(-0.05 - fila[2] - f * 0.015, 0.1 - f * 0.06, sd * base);
          pl.rotation.set(Math.PI + sd * phi, 0, 0);
          g.add(pl);
        }
      });
    });
    g.scale.setScalar(0.8); return g;
  }
  function cuerno(T, sd) {
    var g = new T.Group(), m = new T.MeshStandardMaterial({ color: "#3A2A22", roughness: 0.55 });
    var x = 0, y = 0, z = 0, r = 0.022;
    for (var i = 0; i < 7; i++) {
      var f = i / 6, dy = 0.024 * (1 - f * 0.4), dx = -0.012 * f, dz = sd * 0.01 * (1 - f);
      var seg = new T.Mesh(new T.CylinderGeometry(r * 0.78, r, Math.hypot(dx, dy, dz), 8), m);
      seg.position.set(x + dx / 2, y + dy / 2, z + dz / 2); seg.lookAt(new T.Vector3(x + dx, y + dy, z + dz).add(g.position)); seg.rotateX(Math.PI / 2);
      g.add(seg); x += dx; y += dy; z += dz; r *= 0.78;
    }
    return g;
  }
  function halo(T, aura) {
    var c = aura === "oro" ? "#FFD98A" : aura === "rojo" ? "#FF6A4A" : "#9AD8FF";
    var h = new T.Mesh(new T.TorusGeometry(0.11, 0.008, 8, 32), new T.MeshBasicMaterial({ color: c, toneMapped: false })); h.rotation.x = Math.PI / 2; h.userData.propio = true; return h;
  }
  // Presencia: la persona real, translúcida, con un borde azul que brilla (fresnel)
  var AURAS = { azul: "vec3(0.3, 0.7, 1.0)", oro: "vec3(1.0, 0.82, 0.42)", rojo: "vec3(1.0, 0.28, 0.2)" };
  function espiritu(T, mat, aura) {
    aura = AURAS[aura] ? aura : "azul"; var k = mat.uuid + aura;
    if (espiritus[k]) return espiritus[k];
    var m = mat.clone(); m.transparent = true; m.opacity = 0.58; m.depthWrite = true; m.alphaToCoverage = false;
    m.onBeforeCompile = function (sh) {
      sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>",
        "float frE = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);\n" +
        " outgoingLight = mix(outgoingLight, " + AURAS[aura] + " * (0.35 + dot(outgoingLight, vec3(0.33))), 0.45) + " + AURAS[aura] + " * frE * 1.3;\n" +
        " diffuseColor.a = clamp(diffuseColor.a + frE * 0.35, 0.0, 1.0);\n#include <opaque_fragment>");
    };
    m.customProgramCacheKey = function () { return "espiritu" + aura + (mat.alphaTest ? "a" : ""); };
    return (espiritus[k] = m);
  }
  /** Viste a la persona 3D ya creada según su ficha: accesorios del guía y presencia translúcida. */
  function vestir(p, f) {
    var T = raiz.THREE; if (!T) return;
    p.raiz.userData.metro = f.alto / ((CATALOGO[f.modelo] || { alto: 1.8 }).alto);
    if (f.accesorios === "guia") {
      materiales(T);
      colgar(T, p, "Head", antiparras(T), [0.075, 0.1, 0]);
      colgar(T, p, "Spine2", tanque(T), [-0.2, 0.02, 0]);
    }
    if (f.accesorios === "alas") { materiales(T); colgar(T, p, "Spine2", alas(T), [-0.12, 0.05, 0]); }
    if (f.accesorios === "cuernos") { materiales(T); [-1, 1].forEach(function (sd) { colgar(T, p, "Head", cuerno(T, sd), [0.06, 0.17, sd * 0.055]); }); }
    if (f.accesorios === "luz") { materiales(T); colgar(T, p, "Head", halo(T, f.aura), [0, 0.3, 0]); }
    if (f.espiritu) p.raiz.traverse(function (o) {
      if (!o.isMesh || o.userData.propio) return; o.material = espiritu(T, o.material, f.aura); o.castShadow = false; o.receiveShadow = false;   // sin sombra: no se filtra
    });
  }

  M.Reparto = { ficha: ficha, distinguir: distinguir, vestir: vestir, protagonista: protagonista, letraProtagonista: letraProtagonista,
    elegirProtagonista: elegirProtagonista, yaEligio: yaEligio, idDeLook: idDeLook,
    PROTAGONISTAS: PROTAGONISTAS, CATALOGO: CATALOGO, GUIAS: GUIAS, SERES: SERES, hash: hash, alCambiar: null };
})(typeof window !== "undefined" ? window : globalThis);

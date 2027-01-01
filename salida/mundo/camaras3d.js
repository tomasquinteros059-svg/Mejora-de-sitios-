/* =========================================================
 *  Salida · Mundo — Camaras3D: dónde se pone la cámara en cada perspectiva
 *
 *  Función pura: recibe a quién se mira (posición y rumbo) y devuelve la
 *  posición de la cámara, el punto al que mira y la apertura (fov = campo de
 *  visión, en grados: más chico = más "zoom").
 *
 *  Perspectivas:
 *   detras  → cámara detrás y un poco arriba del personaje (tercera persona)
 *   hombro  → pegada al hombro derecho, mirando hacia donde camina
 *   lateral → de costado, plano medio que acompaña al personaje
 *   arriba  → plano general desde lo alto, la calle y las manzanas
 *   cara    → primer plano de frente a la cara
 *   vigia   → el guía mira la ciudad desde muy alto (ve varias manzanas)
 *   perfil  → de costado y a media distancia, como una historieta de lado
 *             (en las etapas que son un camino de oeste a este)
 *   lejos   → perfil alejado: se ve un buen tramo del camino
 *  El foco puede traer:
 *   alto  → el personaje vuela o flota: la cámara sube con él
 *   zoom  → aleja (>1) o acerca (<1) la cámara sin cambiar el ángulo
 *  Si entre el personaje y la cámara hay un edificio, la cámara se acerca
 *  hasta quedar fuera del muro (así nunca queda "dentro" de una casa).
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var MODOS = {
    detras: { atras: 30, alto: 12.5, lado: 0, mira: 13, miraAlto: 5.5, fov: 55, choca: true, despejar: true },
    hombro: { atras: 11, alto: 8.2, lado: 3.4, mira: 45, miraAlto: 6.5, fov: 50, choca: true, despejar: true },
    lateral: { atras: 4, alto: 7.5, lado: -17, mira: 6, miraAlto: 4.8, fov: 62, choca: true, despejar: true },
    arriba: { atras: 80, alto: 190, lado: 0, mira: 15, miraAlto: 0, fov: 42, choca: false },
    vigia: { atras: 170, alto: 340, lado: 0, mira: 30, miraAlto: 0, fov: 42, choca: false },
    cara: { atras: -15, alto: 7.3, lado: 1.2, mira: 0, miraAlto: 6.6, fov: 34, choca: false, despejar: true },
    perfil: { atras: 46, alto: 13, lado: 0, mira: 0, miraAlto: 6.5, fov: 48, choca: false },
    lejos: { atras: 110, alto: 34, lado: 0, mira: 0, miraAlto: 8, fov: 48, choca: false }
  };

  /**
   * foco: { x, y, rumbo, alto?, zoom? }  (mapa; rumbo en radianes, 0 = este, π/2 = sur)
   * bloqueado(x, y): true si ese punto del mapa está dentro de un edificio
   */
  function colocar(modo, foco, bloqueado) {
    var m = MODOS[modo] || MODOS.detras, fx = Math.cos(foco.rumbo), fy = Math.sin(foco.rumbo);   // hacia adelante
    var rx = -fy, ry = fx;                                                                          // hacia la derecha
    var z = foco.zoom || 1, sube = foco.alto || 0;
    var dx = (-fx * m.atras + rx * m.lado) * z, dy = (-fy * m.atras + ry * m.lado) * z, k = 1;
    if (m.choca && bloqueado) {
      var pasos = 24;
      for (var i = 1; i <= pasos; i++) { var t = i / pasos; if (bloqueado(foco.x + dx * t, foco.y + dy * t)) { k = Math.max(0.18, (i - 1.5) / pasos); break; } }
    }
    var cx = foco.x + dx * k, cy = foco.y + dy * k;
    return {
      pos: [cx, sube + m.alto * z * (0.55 + 0.45 * k), cy],
      mira: [foco.x + fx * m.mira, sube + m.miraAlto, foco.y + fy * m.mira],
      fov: m.fov, modo: modo, despejar: !!m.despejar, zoom: z
    };
  }

  // Punto cardinal hacia donde mira la cámara (para el rótulo "Mirando al …")
  function cardinal(cam) {
    var dx = cam.mira[0] - cam.pos[0], dy = cam.mira[2] - cam.pos[2], a = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    return ["norte", "noreste", "este", "sureste", "sur", "suroeste", "oeste", "noroeste"][Math.round(a / 45) % 8];
  }

  M.Camaras3D = { colocar: colocar, cardinal: cardinal, MODOS: MODOS };
})(typeof window !== "undefined" ? window : globalThis);

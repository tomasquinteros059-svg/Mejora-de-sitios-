/* =========================================================
 *  Salida · Mundo — Retratos: la foto del modelo 3D de cada persona
 *
 *  Las tarjetas de diálogo y de misión muestran la cara de quien habla. En el estilo realista
 *  esa cara es una FOTO del mismo modelo 3D que camina por la calle (misma persona, mismo
 *  modelo, misma ropa: la ficha sale de Reparto). La foto se toma una vez y se guarda.
 *
 *  Se usa el único renderizador del juego, dibujando en un objetivo propio (render target) que
 *  se lee y se "revela" (curva ACES y sRGB) en un lienzo 2D pequeño. El lienzo del juego no se toca.
 *
 *  Reglas:
 *   - Solo se retrata a quien el juego ya retrataba: el retrato del guía aparece únicamente
 *     donde antes aparecía su dibujo (no se agrega en ningún otro lugar).
 *   - Si el modelo aún no bajó, devuelve false y el juego dibuja el retrato de siempre;
 *     cuando baja, avisa con Retrato.alListo() para repintar.
 *
 *  Uso: if (Mundo.Retrato.dibujar(ctx, x, y, lado, o, dpr)) return;   // o: { L, ghost, tint, mood }
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  var LADO = 256, fotos = {}, esperando = {}, estudio = null;

  function actorDe(o) {
    var L = o.L || {}, id;
    if (o.ghost && o.tint) id = "ser:" + o.tint;                 // ángel (cielo) o demonio (infierno)
    else if (o.ghost) id = "guia";
    else id = (M.idDeLook && M.idDeLook(L)) || (M.Reparto ? M.Reparto.idDeLook(L) : "x");
    return { id: id, L: L, fantasma: !!o.ghost };
  }

  function armarEstudio(T) {
    var esc = new T.Scene();
    esc.add(new T.HemisphereLight("#FFF1E0", "#3A3028", 1.1));
    var clave = new T.DirectionalLight("#FFE9D2", 2.6); clave.position.set(3, 2.2, -2.2); esc.add(clave); esc.add(clave.target);
    var relleno = new T.DirectionalLight("#C8D8F0", 0.7); relleno.position.set(2, 0.5, 3); esc.add(relleno); esc.add(relleno.target);
    var borde = new T.DirectionalLight("#FFFFFF", 1.6); borde.position.set(-3, 2.5, 1.5); esc.add(borde); esc.add(borde.target);
    var cam = new T.PerspectiveCamera(26, 1, 0.1, 200);
    return { escena: esc, cam: cam };
  }

  function fondo(c, n, ficha) {
    var g = c.createRadialGradient(n * 0.5, n * 0.42, n * 0.08, n * 0.5, n * 0.5, n * 0.75);
    var aura = ficha.aura, a = aura === "oro" ? ["#8A7448", "#3A2E1C"] : aura === "rojo" ? ["#6A2A26", "#24100E"] : ficha.espiritu ? ["#3A5470", "#141E2A"] : ["#6A5A4A", "#2A221C"];
    g.addColorStop(0, a[0]); g.addColorStop(1, a[1]); c.fillStyle = g; c.fillRect(0, 0, n, n);
  }

  function tomar(R, T, ficha) {
    if (!estudio) estudio = armarEstudio(T);
    var p = M.Personas.crear(ficha.modelo, { alto: ficha.alto, tinte: ficha.tinte, fuerzaTinte: ficha.fuerzaTinte });
    if (M.Reparto) M.Reparto.vestir(p, ficha);
    estudio.escena.add(p.raiz);
    p.poner({ x: 0, y: 0, z: 0, rumbo: 0, tiempo: 1.3, semilla: ficha.semilla, velocidad: 0 });
    p.raiz.updateMatrixWorld(true);
    var m = p.raiz.userData.metro || ficha.alto / 1.8, cab = new T.Vector3();
    (p.hueso("Head") || p.raiz).getWorldPosition(cab);
    var obj = cab.clone().add(new T.Vector3(0.02 * m, 0.0 * m, 0)), d = 1.3 * m, ang = 0.32;   // de frente, un poco girado
    estudio.cam.position.set(obj.x + d * Math.cos(ang), obj.y + 0.04 * m, obj.z + d * Math.sin(ang));
    estudio.cam.lookAt(obj); estudio.cam.near = 0.2 * m; estudio.cam.far = 4 * m; estudio.cam.updateProjectionMatrix();
    // dibujar en un objetivo propio (flotante, lineal) y revelar la foto aquí: curva ACES + sRGB, igual que la pantalla
    var S = 512;
    if (!estudio.rt) { estudio.rt = new T.WebGLRenderTarget(S, S, { type: T.FloatType, depthBuffer: true }); estudio.px = new Float32Array(S * S * 4); }
    var prev = R.getRenderTarget(), cc = new T.Color(), ca = R.getClearAlpha(); R.getClearColor(cc);
    R.setRenderTarget(estudio.rt); R.setClearColor(0x000000, 0); R.setScissorTest(false); R.clear(); R.render(estudio.escena, estudio.cam);
    R.readRenderTargetPixels(estudio.rt, 0, 0, S, S, estudio.px);
    R.setRenderTarget(prev); R.setClearColor(cc, ca);
    var tmp = document.createElement("canvas"); tmp.width = tmp.height = S; var tc = tmp.getContext("2d"), img = tc.createImageData(S, S), px = estudio.px, d = img.data, exp = 1.15;
    function aces(x) { x *= exp * 0.6; return Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))); }
    function srgb(x) { return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; }
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
      var a = (y * S + x) * 4, b = ((S - 1 - y) * S + x) * 4, al = px[a + 3];   // la lectura viene de abajo hacia arriba
      if (al <= 0) { d[b + 3] = 0; continue; }
      d[b] = 255 * srgb(aces(px[a] / al)); d[b + 1] = 255 * srgb(aces(px[a + 1] / al)); d[b + 2] = 255 * srgb(aces(px[a + 2] / al)); d[b + 3] = 255 * Math.min(1, al);
    }
    tc.putImageData(img, 0, 0);
    var cv = document.createElement("canvas"); cv.width = cv.height = LADO; var c = cv.getContext("2d");
    fondo(c, LADO, ficha); c.imageSmoothingQuality = "high";
    c.drawImage(tmp, 0, 0, S, S, 0, 0, LADO, LADO);
    var vi = c.createRadialGradient(LADO / 2, LADO / 2, LADO * 0.45, LADO / 2, LADO / 2, LADO * 0.75); vi.addColorStop(0, "rgba(0,0,0,0)"); vi.addColorStop(1, "rgba(0,0,0,.35)"); c.fillStyle = vi; c.fillRect(0, 0, LADO, LADO);
    estudio.escena.remove(p.raiz); p.mezclador.stopAllAction(); p.mezclador.uncacheRoot(p.modelo);
    return cv;
  }

  function dibujar(c, px, py, size, o, dpr) {
    var T = raiz.THREE, R = M.rendererCompartido && M.rendererCompartido();
    if (!T || !R || !M.Personas || !M.Reparto || !o || !o.L) return false;
    var ficha = M.Reparto.ficha(actorDe(o));
    if (o.prota) { ficha.modelo = M.Reparto.PROTAGONISTAS[o.prota]; ficha.id = "prota:" + o.prota; ficha.firma = ficha.modelo; }   // botones de elección
    var clave = ficha.id + "|" + ficha.firma;
    var cv = fotos[clave];
    if (!cv) {
      if (!M.Personas.fuentes[ficha.modelo]) {
        if (!esperando[ficha.modelo]) {
          esperando[ficha.modelo] = true;
          M.Personas.cargar(M.RUTA_MODELOS || "mundo/modelos/", [ficha.modelo]).then(function () { if (Retrato.alListo) Retrato.alListo(); }, function () { /* sin modelo: queda el dibujo */ });
        }
        return false;
      }
      try { cv = tomar(R, T, ficha); } catch (e) { console.warn("Retrato:", e); cv = null; }
      if (!cv) return false;
      fotos[clave] = cv;
    }
    dpr = dpr || 1;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingQuality = "high";
    c.drawImage(cv, px * dpr, py * dpr, size * dpr, size * dpr); c.restore();
    return true;
  }

  var Retrato = M.Retrato = { dibujar: dibujar, fotos: fotos, actorDe: actorDe, alListo: null, olvidar: function () { for (var k in fotos) delete fotos[k]; } };
})(typeof window !== "undefined" ? window : globalThis);

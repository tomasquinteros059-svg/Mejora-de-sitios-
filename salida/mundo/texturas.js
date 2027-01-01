/* =========================================================
 *  Salida · Mundo — texturas realistas generadas por código
 *
 *  Cada material (ladrillo, estuco, asfalto, baldosa, madera, tejas, corteza, hojas…) se "pinta"
 *  aquí con números, sin descargar imágenes: no pesa nada en el archivo y siempre sale igual.
 *
 *  Cada textura trae tres mapas, como los materiales de los videojuegos realistas:
 *   - color      → el color de la superficie (albedo: el color sin luz ni sombra)
 *   - relieve    → "normal map": hacia dónde apunta la superficie en cada píxel; la luz lo usa
 *                  para dibujar juntas, grietas y poros sin agregar geometría
 *   - rugosidad  → qué tan mate (1) o brillante (0) es cada punto (canal verde, como pide three.js)
 *
 *  Todas son "sin costura" (tileables): el borde derecho continúa en el izquierdo, así se
 *  pueden repetir en una pared larga sin que se note el corte.
 *
 *  Funciones puras: Texturas.generar(nombre, lado) → { color, relieve, rugosidad } (Uint8Array RGBA).
 *  Texturas.material(nombre, op) arma el THREE.MeshStandardMaterial (solo en el navegador).
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};

  // ---- ruido sin costura -------------------------------------------------------------------
  // Ruido de valor: una grilla de números al azar (fijos por semilla) interpolados suavemente.
  // "periodo" hace que la grilla se repita → la textura empata en los bordes.
  function hash(x, y, s) { var h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function ruido(u, v, periodo, s) {
    var x = u * periodo, y = v * periodo, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    var a = ((x0 % periodo) + periodo) % periodo, b = ((y0 % periodo) + periodo) % periodo, a1 = (a + 1) % periodo, b1 = (b + 1) % periodo;
    var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    var n0 = hash(a, b, s) + (hash(a1, b, s) - hash(a, b, s)) * sx, n1 = hash(a, b1, s) + (hash(a1, b1, s) - hash(a, b1, s)) * sx;
    return n0 + (n1 - n0) * sy;
  }
  // fbm ("fractal brownian motion"): varias capas de ruido, cada una el doble de fina y la mitad de fuerte.
  function fbm(u, v, periodo, octavas, s) {
    var t = 0, a = 0.5, n = 0;
    for (var i = 0; i < octavas; i++) { t += ruido(u, v, periodo, s + i * 17) * a; n += a; a *= 0.5; periodo *= 2; }
    return t / n;
  }
  function mezclar(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function hex(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function sat(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  // ---- recetas ----------------------------------------------------------------------------
  // Cada receta recibe (u, v) en [0,1) y devuelve { c: [r,g,b] 0..255, h: altura 0..1, r: rugosidad 0..1 }.
  // "metros" = cuántos metros de mundo cubre una repetición (lo usa quien arma la geometría).
  var RECETAS = {
    ladrillo: { metros: 1.2, relieve: 5, f: function (u, v) {
      var filas = 16, cols = 5, y = v * filas, fila = Math.floor(y), x = u * cols + (fila % 2) * 0.5, col = Math.floor(x);
      var fx = x - col, fy = y - fila, junta = 0.045, jy = 0.09;
      var borde = Math.min(fx, 1 - fx) / junta, bordeY = Math.min(fy, 1 - fy) / jy, enJunta = Math.min(borde, bordeY);
      var id = hash((col % cols + cols) % cols, fila, 7), base = mezclar(hex("#8E4A34"), hex("#B0684A"), id);
      if (id > 0.86) base = mezclar(base, hex("#5E3428"), 0.6);          // ladrillos quemados, más oscuros
      var sucio = fbm(u, v, 4, 4, 3), poro = fbm(u, v, 64, 2, 9);
      var c = mezclar(base, hex("#6A4A3C"), sucio * 0.35), m = sat(enJunta * 1.4);
      c = mezclar(hex("#B8AE9C"), c, m);                                  // mortero claro en las juntas
      return { c: mezclar(c, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], poro * 0.5), h: m * (0.75 + poro * 0.25), r: 0.86 + 0.1 * (1 - m) };
    } },
    estuco: { metros: 3, relieve: 2.5, f: function (u, v) {
      var n = fbm(u, v, 8, 5, 21), g = fbm(u, v, 48, 3, 5), mancha = sat((fbm(u, v * 0.5 + 0.3, 3, 4, 44) - 0.52) * 4);
      var c = mezclar(hex("#E2CFA6"), hex("#CDB48A"), n);
      c = mezclar(c, hex("#9C8A70"), mancha * 0.35 * (1 - v * 0.3));   // chorreado de lluvia
      return { c: c, h: n * 0.4 + g * 0.6, r: 0.9 };
    } },
    piedra: { metros: 1.8, relieve: 5, f: function (u, v) {
      var filas = 3, y = v * filas, fila = Math.floor(y), x = u * 3 + (fila % 2) * 0.37, col = Math.floor(x), fx = x - col, fy = y - fila;
      var j = Math.min(Math.min(fx, 1 - fx) / 0.025, Math.min(fy, 1 - fy) / 0.05), m = sat(j);
      var id = hash((col % 3 + 3) % 3, fila, 31), n = fbm(u, v, 16, 4, 13);
      var c = mezclar(hex("#8A8780"), hex("#A8A296"), id * 0.6 + n * 0.4);
      return { c: mezclar(hex("#5A5650"), c, m), h: m * (0.6 + 0.4 * n), r: 0.8 };
    } },
    madera: { metros: 1, relieve: 3, f: function (u, v) {
      var tablas = 6, x = u * tablas, t = Math.floor(x), fx = x - t, id = hash(t, 0, 51);
      var veta = Math.sin((v * 30 + fbm(u, v, 4, 3, 52 + t) * 6 + id * 10) * Math.PI * 2) * 0.5 + 0.5;
      var c = mezclar(hex("#5A3A22"), hex("#7A5232"), id * 0.5 + veta * 0.3);
      var j = sat(Math.min(fx, 1 - fx) / 0.04);
      return { c: mezclar(hex("#2A1C12"), c, j), h: j * (0.8 + veta * 0.2), r: 0.62 + 0.2 * veta };
    } },
    tejas: { metros: 1.6, relieve: 6, f: function (u, v) {
      var filas = 8, cols = 7, y = v * filas, fila = Math.floor(y), fy = y - fila, x = u * cols + (fila % 2) * 0.5, col = Math.floor(x), fx = x - col;
      var perfil = Math.sin(fx * Math.PI);                              // teja curva (media caña)
      var solape = sat(fy * 1.6);                                       // la fila de arriba tapa el comienzo
      var id = hash((col % cols + cols) % cols, fila, 61), n = fbm(u, v, 24, 3, 62), musgo = sat((fbm(u, v, 5, 4, 63) - 0.58) * 5);
      var c = mezclar(hex("#9A4A2E"), hex("#C06A44"), id * 0.7 + n * 0.3);
      c = mezclar(c, hex("#5E6A3A"), musgo * 0.5);
      return { c: mezclar([c[0] * 0.55, c[1] * 0.55, c[2] * 0.55], c, solape * (0.5 + 0.5 * perfil)), h: perfil * 0.7 * solape + fy * 0.3, r: 0.7 + musgo * 0.2 };
    } },
    asfalto: { metros: 6, relieve: 2, f: function (u, v) {
      var n = fbm(u, v, 6, 5, 71), g = hash(Math.floor(u * 900), Math.floor(v * 900), 72);
      var grieta = Math.abs(fbm(u, v, 5, 4, 73) - 0.5), grietaK = sat(1 - grieta / 0.012) * sat((fbm(u, v, 3, 2, 74) - 0.55) * 8);
      var parche = sat((fbm(u, v, 3, 3, 75) - 0.6) * 6);
      var c = mezclar(hex("#4A4A4C"), hex("#5E5D5A"), n);
      c = mezclar(c, hex("#3A3A3C"), parche * 0.6);
      if (g > 0.93) c = mezclar(c, hex("#8A8884"), 0.6);                  // piedrecillas del árido
      c = mezclar(c, hex("#242424"), grietaK);
      return { c: c, h: 0.5 + (g - 0.5) * 0.3 - grietaK * 0.5, r: 0.9 - parche * 0.1 };
    } },
    baldosa: { metros: 1.6, relieve: 4, f: function (u, v) {
      var k = 4, x = u * k, y = v * k, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      var jun = sat(Math.min(Math.min(fx, 1 - fx), Math.min(fy, 1 - fy)) / 0.025), id = hash(i, j, 81), n = fbm(u, v, 32, 3, 82);
      var c = mezclar(hex("#A29E96"), hex("#B8B2A6"), id * 0.6 + n * 0.4);
      c = mezclar(c, hex("#7E7A72"), sat((fbm(u, v, 4, 3, 83) - 0.55) * 3) * 0.4);
      return { c: mezclar(hex("#6A665E"), c, jun), h: jun * (0.85 + n * 0.15), r: 0.82 };
    } },
    hormigon: { metros: 2, relieve: 2, f: function (u, v) {
      var n = fbm(u, v, 8, 5, 91), p = hash(Math.floor(u * 600), Math.floor(v * 600), 92);
      var c = mezclar(hex("#9C9A94"), hex("#B6B2AA"), n);
      if (p > 0.96) c = mezclar(c, hex("#6E6C66"), 0.5);
      return { c: c, h: n * 0.6 + p * 0.2, r: 0.88 };
    } },
    corteza: { metros: 1, relieve: 7, f: function (u, v) {
      var surco = fbm(u, v * 0.25, 10, 4, 101), s = Math.pow(Math.abs(surco - 0.5) * 2, 0.7);
      var c = mezclar(hex("#3E3026"), hex("#6E5A48"), s), musgo = sat((fbm(u, v, 4, 3, 102) - 0.6) * 4);
      return { c: mezclar(c, hex("#4E6A2E"), musgo * 0.6), h: s, r: 0.92 };
    } },
    cesped: { metros: 2, relieve: 3, f: function (u, v) {   // pasto corto visto de lejos (prado)
      var n = fbm(u, v, 6, 5, 121), b = hash(Math.floor(u * 700), Math.floor(v * 700), 122), seco = sat((fbm(u, v, 3, 3, 123) - 0.55) * 3);
      var c = mezclar(hex("#4A6E2A"), hex("#6E8E3A"), n * 0.7 + b * 0.3);
      return { c: mezclar(c, hex("#8E8450"), seco * 0.5), h: b * 0.7 + n * 0.3, r: 0.95 };
    } },
    tapa: { metros: 0.8, relieve: 6, f: function (u, v) {   // tapa de alcantarilla (hierro)
      var x = u - 0.5, y = v - 0.5, r = Math.sqrt(x * x + y * y);
      var anillo = r > 0.44 && r < 0.48, dentro = r < 0.44, rejilla = dentro && ((Math.floor((x + 0.5) * 14) + Math.floor((y + 0.5) * 14)) % 2 === 0);
      var n = fbm(u, v, 16, 3, 111), oxido = sat((fbm(u, v, 6, 3, 112) - 0.5) * 3);
      var c = mezclar(hex("#3A3836"), hex("#6A4A32"), oxido * 0.5);
      return { c: r > 0.48 ? hex("#4A4A4C") : mezclar(c, [c[0] * 1.2, c[1] * 1.2, c[2] * 1.2], rejilla ? 0.5 : 0), h: anillo ? 0.2 : dentro ? (rejilla ? 0.75 : 0.6) + n * 0.1 : 0.5, r: 0.55 + n * 0.3 };
    } },
  };

  // ---- generador ----------------------------------------------------------------------------
  var memo = {};
  function generar(nombre, lado) {
    lado = lado || 512;
    var clave = nombre + ":" + lado; if (memo[clave]) return memo[clave];
    var R = RECETAS[nombre], n = lado * lado, color = new Uint8Array(n * 4), rug = new Uint8Array(n * 4), rel = new Uint8Array(n * 4), H = new Float32Array(n);
    for (var y = 0; y < lado; y++) for (var x = 0; x < lado; x++) {
      var p = R.f((x + 0.5) / lado, (y + 0.5) / lado), i = y * lado + x;
      color[i * 4] = p.c[0]; color[i * 4 + 1] = p.c[1]; color[i * 4 + 2] = p.c[2]; color[i * 4 + 3] = 255;
      rug[i * 4] = 255; rug[i * 4 + 1] = Math.round(sat(p.r) * 255); rug[i * 4 + 2] = 0; rug[i * 4 + 3] = 255;
      H[i] = p.h;
    }
    // relieve desde la altura: la pendiente en x e y (diferencias con los vecinos, con costura)
    var k = R.relieve * lado / 512;
    for (y = 0; y < lado; y++) for (x = 0; x < lado; x++) {
      var dx = H[y * lado + (x + 1) % lado] - H[y * lado + (x + lado - 1) % lado];
      var dy = H[((y + 1) % lado) * lado + x] - H[((y + lado - 1) % lado) * lado + x];
      var nx = -dx * k, ny = dy * k, l = Math.sqrt(nx * nx + ny * ny + 1); i = y * lado + x;
      rel[i * 4] = Math.round((nx / l * 0.5 + 0.5) * 255); rel[i * 4 + 1] = Math.round((ny / l * 0.5 + 0.5) * 255); rel[i * 4 + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); rel[i * 4 + 3] = 255;
    }
    return (memo[clave] = { color: color, relieve: rel, rugosidad: rug, lado: lado, metros: R.metros });
  }

  // Hojas: una "tarjeta" con un racimo de hojas dibujadas (con transparencia). Se usa en las copas.
  function hojas(lado, tono) {
    lado = lado || 256; var n = lado * lado, color = new Uint8Array(n * 4), rel = new Uint8Array(n * 4), base = hex(tono || "#4E7A2E");
    for (var i = 0; i < n; i++) { color[i * 4] = base[0] * 0.6; color[i * 4 + 1] = base[1] * 0.6; color[i * 4 + 2] = base[2] * 0.6; color[i * 4 + 3] = 0; rel[i * 4] = 128; rel[i * 4 + 1] = 128; rel[i * 4 + 2] = 255; rel[i * 4 + 3] = 255; }
    var cuantas = 46;
    for (var h = 0; h < cuantas; h++) {
      var cx = 0.12 + hash(h, 1, 201) * 0.76, cy = 0.12 + hash(h, 2, 201) * 0.76, ang = hash(h, 3, 201) * Math.PI * 2, L = 0.09 + hash(h, 4, 201) * 0.06, A = L * 0.42;
      var tint = mezclar(base, hash(h, 5, 201) > 0.5 ? hex("#86A848") : hex("#2E5020"), hash(h, 6, 201) * 0.6), ca = Math.cos(ang), sa = Math.sin(ang);
      var x0 = Math.floor((cx - L) * lado), x1 = Math.ceil((cx + L) * lado), y0 = Math.floor((cy - L) * lado), y1 = Math.ceil((cy + L) * lado);
      for (var y = Math.max(0, y0); y < Math.min(lado, y1); y++) for (var x = Math.max(0, x0); x < Math.min(lado, x1); x++) {
        var px = x / lado - cx, py = y / lado - cy, a = (px * ca + py * sa) / L, b = (-px * sa + py * ca) / A;
        var d = a * a + b * b * (1 + a * 0.6); if (d > 1) continue;
        var k = y * lado + x, nerv = Math.abs(b) < 0.08 ? 0.82 : 1, luz = 0.8 + 0.35 * (1 - d);
        color[k * 4] = tint[0] * luz * nerv; color[k * 4 + 1] = tint[1] * luz * nerv; color[k * 4 + 2] = tint[2] * luz * nerv; color[k * 4 + 3] = 255;
        var nx = b * 0.5 * sa + a * 0.2 * ca, ny = -b * 0.5 * ca + a * 0.2 * sa, l = Math.sqrt(nx * nx + ny * ny + 1);
        rel[k * 4] = (nx / l * 0.5 + 0.5) * 255; rel[k * 4 + 1] = (ny / l * 0.5 + 0.5) * 255; rel[k * 4 + 2] = (1 / l * 0.5 + 0.5) * 255;
      }
    }
    return { color: color, relieve: rel, lado: lado };
  }

  // ---- three.js ---------------------------------------------------------------------------
  var texMemo = {};
  function aTextura(datos, lado, srgb, repetir) {
    var T = raiz.THREE, t = new T.DataTexture(datos, lado, lado);
    t.wrapS = t.wrapT = repetir === false ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true; return t;
  }
  /** Material realista. op: { lado, tinte (#hex que multiplica el color), rugosidad (factor), relieve (fuerza) } */
  function material(nombre, op) {
    op = op || {}; var T = raiz.THREE, lado = op.lado || 512, clave = nombre + ":" + lado;
    if (!texMemo[clave]) { var g = generar(nombre, lado); texMemo[clave] = { c: aTextura(g.color, lado, true), n: aTextura(g.relieve, lado, false), r: aTextura(g.rugosidad, lado, false), metros: g.metros }; }
    var t = texMemo[clave], k = op.relieve == null ? 1 : op.relieve;
    var m = new T.MeshStandardMaterial({ map: t.c, normalMap: t.n, roughnessMap: t.r, roughness: op.rugosidad == null ? 1 : op.rugosidad, metalness: 0, color: op.tinte || "#FFFFFF" });
    m.normalScale.set(k, k); m.userData.metros = t.metros; return m;
  }
  function materialHojas(tono, lado) {
    var T = raiz.THREE, g = hojas(lado || 256, tono);
    var m = new T.MeshStandardMaterial({ map: aTextura(g.color, g.lado, true, false), normalMap: aTextura(g.relieve, g.lado, false, false), alphaTest: 0.5, side: T.DoubleSide, roughness: 0.75, metalness: 0 });
    return m;
  }

  M.Texturas = { generar: generar, hojas: hojas, material: material, materialHojas: materialHojas, RECETAS: RECETAS, ruido: ruido, fbm: fbm };
})(typeof window !== "undefined" ? window : globalThis);

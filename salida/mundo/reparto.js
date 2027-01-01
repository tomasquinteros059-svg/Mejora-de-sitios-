/* =========================================================
 *  Salida · Mundo — Reparto: qué modelo 3D le toca a cada persona del juego
 *
 *  Regla: la misma persona → siempre el mismo modelo (en la calle y en su retrato). La elección
 *  sale solo de su identidad (id del vecino, "yo", "guia", "pol3"...) y de su aspecto (look):
 *  niño → modelo de niño, policía/guardia → uniforme, etc. Nunca del color de piel para decidir
 *  quién es ladrón: al ladrón lo marcan la ropa (capucha oscura) y la postura.
 *
 *  Variedad: si dos personas cercanas caen en el mismo modelo, la segunda lleva otra ropa
 *  (se recolorea la prenda; el modelo es el mismo).
 *
 *  El protagonista lo elige el jugador (A, B o C) y se guarda aparte de la partida
 *  (localStorage "salida.protagonista"): no cambia los datos guardados del juego.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};

  var PROTAGONISTAS = { A: "Male_Adult_17", B: "Male_Adult_04", C: "Male_Adult_08" };
  // Catálogo: modelo → { tipo, alto (m), genero }. Lo amplía la fase de personas (ver modelos/preparar/README.md).
  var CATALOGO = M.CATALOGO_MODELOS || {
    Male_Adult_17: { tipo: "adulto", alto: 1.81 }, Male_Adult_04: { tipo: "adulto", alto: 1.79 }, Male_Adult_08: { tipo: "adulto", alto: 1.8 }
  };

  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function leer(k) { try { return raiz.localStorage ? raiz.localStorage.getItem(k) : null; } catch (e) { return null; } }
  function guardar(k, v) { try { if (raiz.localStorage) raiz.localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento: queda en memoria */ } }

  var elegido = null;
  function letraProtagonista() { if (!elegido) { var l = leer("salida.protagonista"); elegido = PROTAGONISTAS[l] ? l : "A"; } return elegido; }
  function protagonista() { return PROTAGONISTAS[letraProtagonista()]; }
  function elegirProtagonista(letra) { if (!PROTAGONISTAS[letra]) return false; elegido = letra; guardar("salida.protagonista", letra); return true; }
  function yaEligio() { return !!PROTAGONISTAS[leer("salida.protagonista")]; }

  function modelosDe(tipo) { return Object.keys(CATALOGO).filter(function (k) { return CATALOGO[k].tipo === tipo && !esProtagonista(k); }); }
  function esProtagonista(k) { return k === PROTAGONISTAS.A || k === PROTAGONISTAS.B || k === PROTAGONISTAS.C; }
  function elegir(lista, clave, reserva) { if (!lista.length) lista = reserva; return lista[hash(clave) % lista.length]; }

  /**
   * a: actor de actores3D ({ id, L: look, escala, fantasma, ... }) → { modelo, alto (unidades), firma, semilla, ropa }
   * Pura: mismo actor, misma ficha.
   */
  function ficha(a) {
    var L = a.L || {}, id = String(a.id), modelo, tipo;
    if (id === "yo" || id === "guia" || /^og\d/.test(id) || L === M.LOOK_JUGADOR) { modelo = protagonista(); tipo = "adulto"; }
    else {
      tipo = L.kid ? "nino" : L.police ? "policia" : "adulto";
      var adultos = modelosDe("adulto"), todos = Object.keys(CATALOGO);
      modelo = elegir(tipo === "adulto" ? adultos : modelosDe(tipo).length ? modelosDe(tipo) : adultos, id, todos);
    }
    var cat = CATALOGO[modelo] || { alto: 1.8 }, escala = tipo === "nino" && CATALOGO[modelo] && CATALOGO[modelo].tipo === "nino" ? 1 : (a.escala || 1);
    var alto = 7.6 * (cat.alto / 1.81) * escala;
    var ropa = M.Vestuario ? M.Vestuario.ropa(a, modelo) : null;
    return { modelo: modelo, alto: alto, semilla: (hash(id) % 1000) / 1000, firma: ropa ? ropa.firma : "", ropa: ropa, tipo: tipo };
  }
  function vestir(p, f, a) { if (M.Vestuario && f.ropa) M.Vestuario.aplicar(p, f.ropa, a); }

  M.Reparto = { ficha: ficha, vestir: vestir, protagonista: protagonista, letraProtagonista: letraProtagonista, elegirProtagonista: elegirProtagonista, yaEligio: yaEligio,
    PROTAGONISTAS: PROTAGONISTAS, CATALOGO: CATALOGO, hash: hash };
})(typeof window !== "undefined" ? window : globalThis);

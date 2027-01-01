// Bóveda: cifra un contenido con AES-256 y lo escribe con los signos de la tabla.
// Sin la clave no se puede leer, aunque alguien copie el archivo o la base de datos.
(function (raiz) {
  const T = typeof module !== "undefined" ? require("./simbolos.js") : { IGUALDADES, cifrar };
  const SIGNOS = Object.values(T.IGUALDADES), N = SIGNOS.length, VUELTAS = 600000;
  const enc = new TextEncoder(), dec = new TextDecoder();
  if (new Set(SIGNOS).size !== N) throw new Error("La tabla tiene signos repetidos");

  // Cada byte se escribe con dos signos. Esto solo cambia la escritura; no protege por sí solo.
  const aSignos = bytes => Array.from(bytes, b => SIGNOS[Math.floor(b / N)] + SIGNOS[b % N]).join("");
  const aBytes = texto => {
    const s = [...texto].map(x => SIGNOS.indexOf(x));
    return Uint8Array.from({ length: s.length / 2 }, (_, i) => s[i * 2] * N + s[i * 2 + 1]);
  };
  async function llave(signos, sal) {
    const k = await crypto.subtle.importKey("raw", enc.encode(signos), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: VUELTAS }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  // id ata el contenido a su bandeja: no se puede pasar de una a otra.
  async function sellar(id, clave, contenido) {
    const c = T.cifrar(clave);
    if ([...c].length < 12 || new Set(c).size < 6) throw new Error("Clave débil: mínimo 12 signos, con 6 distintos");
    const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const datos = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(id) }, await llave(c, sal), enc.encode(contenido)));
    return aSignos([...sal, ...iv, ...datos]);
  }
  // Devuelve el contenido, o null si la clave no es la correcta.
  async function abrir(id, signos, sellado) {
    const b = aBytes(sellado), k = await llave(signos, b.slice(0, 16));
    try { return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(16, 28), additionalData: enc.encode(id) }, k, b.slice(28))); }
    catch { return null; }
  }
  const api = { sellar, abrir, codificar: t => aSignos(enc.encode(t)), decodificar: s => dec.decode(aBytes(s)) };
  if (typeof module !== "undefined") module.exports = api; else raiz.Boveda = api;
})(globalThis);

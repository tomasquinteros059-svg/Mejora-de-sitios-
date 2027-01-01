// Tabla de igualdades: cada letra vale un signo.
const IGUALDADES = {
  a: "₡", b: "°", c: "§", d: "×", e: "π", f: "√", g: "÷", h: "∆", i: "€",
  j: "£", k: "®", l: "^", m: "%", n: "<", ñ: "©", o: "™", p: "&", q: "$",
  r: "#", s: "@", t: "+", u: "_", v: "-", w: "#", x: "@", y: "2", z: "3"
};

// Quita tildes y mayúsculas, pero conserva la ñ.
function normalizar(texto) {
  return texto.toLowerCase().normalize("NFD").replace(/n\u0303/g, "ñ").replace(/[\u0300-\u036f]/g, "");
}

// Letras -> signos. Lo que no está en la tabla queda igual.
function cifrar(texto) {
  return [...normalizar(texto)].map(l => IGUALDADES[l] || l).join("");
}

// Signo -> todas las letras que lo usan. "#" es r o w; "@" es s o x.
const INVERSA = {};
for (const [letra, signo] of Object.entries(IGUALDADES)) (INVERSA[signo] ||= []).push(letra);

// Signos -> letras. Si un signo vale dos letras, devuelve las dos: (r/w).
function descifrar(signos) {
  return [...signos].map(s => {
    const letras = INVERSA[s];
    return !letras ? s : letras.length === 1 ? letras[0] : "(" + letras.join("/") + ")";
  }).join("");
}

if (typeof module !== "undefined") module.exports = { IGUALDADES, INVERSA, cifrar, descifrar };

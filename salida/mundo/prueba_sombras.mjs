// Pruebas de las sombras:  node salida/mundo/prueba_sombras.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const aqui = dirname(fileURLToPath(import.meta.url));
for (const f of ["config.js", "reloj.js", "sol.js", "sombras.js"]) vm.runInThisContext(readFileSync(join(aqui, f), "utf8"), { filename: f });
const { CONFIG, RelojMundo, Sol, Sombras } = globalThis.Mundo;
let fallas = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { fallas++; console.error("FALLA: " + t); } };
const cerca = (a, b, tol) => Math.abs(a - b) <= tol;
const S = (alt, az, op) => Sombras.calcular({ altura: alt, azimut: az }, op);
function en(N, hora) { const r = new RelojMundo(CONFIG); r.irADiaDelAnio(N); r.fijarMinutoDelDia(hora * 60); return Sol.posicion(r.foto(), CONFIG.latitud, CONFIG.diasPorAnio); }

ok(cerca(S(45, 0).largo, 1, 1e-9), "sol a 45°: la sombra mide lo mismo que el objeto");
ok(cerca(S(20, 0).largo, 1 / Math.tan(20 * Math.PI / 180), 1e-9), "largo = altura / tan(altura del sol)");
ok(cerca(S(2, 90).largo, CONFIG.sombraLargoMax, 1e-9) && cerca(S(0.2, 90).largo, CONFIG.sombraLargoMax, 1e-9), "cerca del horizonte se limita a " + CONFIG.sombraLargoMax + " veces la altura");
const norte = S(60, 0), este = S(10, 90), oeste = S(10, 270);
ok(cerca(norte.haciaSuelo.sur, 1, 1e-9) && cerca(norte.haciaSuelo.este, 0, 1e-9), "sol al norte → sombra hacia el sur");
ok(cerca(este.haciaSuelo.este, -1, 1e-9), "sol al este (mañana) → sombra hacia el oeste");
ok(cerca(oeste.haciaSuelo.este, 1, 1e-9), "sol al oeste (tarde) → sombra hacia el este");
ok(S(70, 0).opacidad > 0.7 && S(70, 0).difusa < 0.1, "sol alto: sombra fuerte y nítida");
ok(S(4, 0).opacidad < S(70, 0).opacidad * 0.6 && S(4, 0).difusa > 0.8, "sol bajo: sombra más suave y difusa");
ok(S(-3, 0).opacidad === 0 && S(-3, 0).fuente === null, "crepúsculo: no hay sombra");
ok(S(60, 0, { nubosidad: 1 }).opacidad < 0.25 && S(60, 0, { nubosidad: 1 }).difusa === 1, "nublado: sombra tenue y borrosa");
const llena = S(-30, 0, { luna: { altura: 40, azimut: 10, fraccion: 1 } }), nueva = S(-30, 0, { luna: { altura: 40, azimut: 10, fraccion: 0 } });
ok(llena.fuente === "luna" && llena.opacidad > 0.2 && llena.opacidad < 0.35 && nueva.opacidad === 0, "de noche: luna llena da sombra tenue; luna nueva, ninguna");
// con el reloj: el 1 de noviembre a las 8:00 la sombra es larga y va al oeste; a las 13:00 es corta y va al sur
const m8 = Sombras.calcular(en(305, 8)), m13 = Sombras.calcular(en(305, 13)), t17 = Sombras.calcular(en(305, 17.5));
ok(m8.largo > 1.5 && m8.haciaSuelo.este < -0.7, "8:00: sombra larga (" + m8.largo.toFixed(1) + "×) hacia el oeste");
ok(m13.largo < 0.45 && m13.haciaSuelo.sur > 0.5, "13:00: sombra corta (" + m13.largo.toFixed(2) + "×) hacia el sur");
ok(t17.haciaSuelo.este > 0.7 && t17.largo > 2, "17:30: sombra larga hacia el este");
ok(Sombras.calcular(en(172, 12)).largo > Sombras.calcular(en(355, 12)).largo * 4, "a mediodía la sombra es mucho más larga en invierno que en verano");
console.log(fallas ? fallas + " de " + n + " pruebas fallaron" : "Sombras: " + n + " pruebas OK");
process.exit(fallas ? 1 : 0);

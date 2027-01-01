// Pruebas de la luz y el cielo:  node salida/mundo/prueba_luz.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const aqui = dirname(fileURLToPath(import.meta.url));
for (const f of ["config.js", "reloj.js", "sol.js", "luz.js"]) vm.runInThisContext(readFileSync(join(aqui, f), "utf8"), { filename: f });
const { CONFIG, RelojMundo, Sol, Iluminacion } = globalThis.Mundo;
let fallas = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { fallas++; console.error("FALLA: " + t); } };
const L = (alt) => Iluminacion.calcular({ altura: alt, azimut: 0 });
const rgb = (h) => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

// sol alto: luz casi blanca e intensa; cielo azul
const alto = L(60), [r6, g6, b6] = rgb(alto.luz), [rc, gc, bc] = rgb(alto.cenit);
ok(r6 > 240 && g6 > 240 && b6 > 240 && alto.intensidad > 2.4, "sol alto: luz casi blanca e intensa");
ok(bc > rc + 80, "sol alto: cénit azul");
// sol bajo: dorada a naranja-rojiza, más débil; horizonte cálido del lado del sol y cénit frío
const bajo = L(5), [rb, gb, bb] = rgb(bajo.luz), [rh, , bh] = rgb(bajo.horizonteSol), [rz, , bz] = rgb(bajo.cenit);
ok(rb > gb && gb > bb && bajo.intensidad < alto.intensidad / 1.8, "sol a 5°: luz dorada-naranja (" + bajo.luz + ") y más débil");
ok(rh > bh && bz > rz, "sol bajo: horizonte cálido del lado del sol, cénit frío");
ok(rgb(L(1).luz)[1] < rgb(L(9).luz)[1], "la luz se enrojece al acercarse al horizonte");
// crepúsculo: sin luz directa, rosados y violetas; luego azul
ok([0, -1, -3, -5.9].every((a) => L(a).intensidad === 0), "entre 0° y −6° no hay luz directa");
const [rv, gv, bv] = rgb(L(-3).horizonte);
ok(rv > gv && bv > gv, "crepúsculo (−3°): horizonte rosado-violeta (" + L(-3).horizonte + ")");
ok(rgb(L(-9).cenit)[2] > rgb(L(-9).cenit)[0] * 1.5, "a −9° el cielo es azul oscuro");
// oscuridad y estrellas
ok(L(-6).oscuridad === 0 && L(-18).oscuridad === 1 && L(-12).oscuridad > 0.3 && L(-12).oscuridad < 0.7, "oscuridad: 0 a −6°, media a −12°, 1 a −18°");
ok(Iluminacion.visibilidadEstrella(L(-10).oscuridad, 1) > 0 && Iluminacion.visibilidadEstrella(L(-10).oscuridad, 0.2) === 0, "a −10° se ven solo las estrellas más brillantes");
ok(Iluminacion.visibilidadEstrella(1, 0.05) === 1, "en noche cerrada se ven todas");
ok(L(-20).tramo === "noche" && L(-3).tramo === "crepúsculo civil" && L(5).tramo === "sol bajo", "nombres de los tramos");
// sin saltos: entre 0,1° y la siguiente, ningún canal cambia más de 6 de 255 ni la intensidad más de 0,04
let peor = 0, peorI = 0;
for (let a = -30; a < 90; a += 0.1) {
  const x = L(a), y = L(a + 0.1);
  for (const k of ["cenit", "horizonte", "horizonteSol", "luz", "tinte2D"]) { const p = rgb(x[k]), q = rgb(y[k]); for (let i = 0; i < 3; i++) peor = Math.max(peor, Math.abs(p[i] - q[i])); }
  peorI = Math.max(peorI, Math.abs(x.intensidad - y.intensidad));
}
ok(peor <= 6 && peorI <= 0.04, "transición continua (máximo salto por 0,1°: " + peor + "/255, intensidad " + peorI.toFixed(3) + ")");
// con el reloj: el mismo 1 de noviembre, la luz de las 13:00 es más fuerte que la de las 19:30 y la de las 23:00 es noche
function luzA(h) { const r = new RelojMundo(CONFIG); r.fijarMinutoDelDia(h * 60); return Iluminacion.calcular(Sol.posicion(r.foto(), CONFIG.latitud, CONFIG.diasPorAnio)); }
ok(luzA(13).intensidad > luzA(19.5).intensidad && luzA(23).tramo === "noche", "13:00 más luz que 19:30; a las 23:00 es noche");
// invierno: a las 18:30 ya es de noche; en verano, todavía hay sol
function luzDia(N, h) { const r = new RelojMundo(CONFIG); r.irADiaDelAnio(N); r.fijarMinutoDelDia(h * 60); return Iluminacion.calcular(Sol.posicion(r.foto(), CONFIG.latitud, CONFIG.diasPorAnio)); }
ok(luzDia(172, 18.5).intensidad === 0 && luzDia(355, 18.5).intensidad > 1, "18:30: de noche en invierno, con sol en verano");

// cielo cubierto y estaciones
const cub = Iluminacion.calcular({ altura: 50, azimut: 0 }, null, { nubosidad: 1 }), [cr, cg, cb] = rgb(cub.cenit);
ok(cub.intensidad < L(50).intensidad * 0.35 && !cub.discoVisible && Math.abs(cb - cr) < 45, "cubierto: cielo gris, poca luz directa y sin disco de sol");
const inv = Iluminacion.calcular({ altura: 30, azimut: 0 }, null, { frio: 1 }), [ri, , bi] = rgb(inv.luz);
ok(bi >= ri, "invierno: luz más fría (" + inv.luz + ")");
ok(Iluminacion.calcular({ altura: 60, azimut: 0 }, null, { dureza: 1 }).intensidad > L(60).intensidad, "verano: luz más dura");
console.log(fallas ? fallas + " de " + n + " pruebas fallaron" : "Luz y cielo: " + n + " pruebas OK");
process.exit(fallas ? 1 : 0);

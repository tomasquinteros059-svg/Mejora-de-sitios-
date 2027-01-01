// Pruebas del sol:  node salida/mundo/prueba_sol.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const aqui = dirname(fileURLToPath(import.meta.url));
for (const f of ["config.js", "reloj.js", "sol.js", "camaras3d.js"]) vm.runInThisContext(readFileSync(join(aqui, f), "utf8"), { filename: f });
const { CONFIG, RelojMundo, Sol, Camaras3D } = globalThis.Mundo;
let fallas = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { fallas++; console.error("FALLA: " + t); } };
const cerca = (a, b, tol) => Math.abs(a - b) <= tol;
function en(N, hora) { const r = new RelojMundo(CONFIG); r.irADiaDelAnio(N); r.fijarMinutoDelDia(hora * 60); return Sol.posicion(r.foto(), CONFIG.latitud, CONFIG.diasPorAnio); }

const ver = en(355, 12), inv = en(172, 12);
ok(cerca(ver.altura, 90 - 33 + 23.44, 0.6), "solsticio de verano (21 dic), mediodía: altura ≈ 80,4° (" + ver.altura.toFixed(1) + ")");
ok(cerca(inv.altura, 90 - 33 - 23.44, 0.6), "solsticio de invierno (21 jun), mediodía: altura ≈ 33,6° (" + inv.altura.toFixed(1) + ")");
ok(cerca(ver.azimut, 0, 0.5) || cerca(ver.azimut, 360, 0.5), "hemisferio sur: a mediodía el sol está al NORTE");
ok(en(80, 9).azimut > 45 && en(80, 9).azimut < 135, "de mañana el sol está al este (" + en(80, 9).azimut.toFixed(0) + "°)");
ok(en(80, 15).azimut > 225 && en(80, 15).azimut < 315, "de tarde el sol está al oeste (" + en(80, 15).azimut.toFixed(0) + "°)");
ok(en(80, 0).altura < -40, "a medianoche el sol está bajo el horizonte");
const dv = Sol.duracionDelDia(355, CONFIG.latitud), di = Sol.duracionDelDia(172, CONFIG.latitud);
ok(dv > 14 && dv < 14.8 && di > 9.5 && di < 10.2, "día largo en verano (" + dv.toFixed(1) + " h) y corto en invierno (" + di.toFixed(1) + " h)");
// la salida del sol se corre a lo largo del año: en verano sale por el sureste, en invierno por el noreste
function azSalida(N) { for (let h = 3; h < 12; h += 0.01) { const p = en(N, h); if (p.altura > 0) return p.azimut; } }
ok(azSalida(355) > 100 && azSalida(172) < 80, "salida del sol: verano al SE (" + azSalida(355).toFixed(0) + "°), invierno al NE (" + azSalida(172).toFixed(0) + "°)");
// vector hacia el sol: al norte a mediodía → "sur" negativo
ok(ver.hacia.sur < 0 && ver.hacia.arriba > 0.9, "vector hacia el sol apunta al norte y arriba");

// Cámaras: detrás queda detrás del personaje; el primer plano, delante
const f = { x: 100, y: 100, rumbo: 0 };
const det = Camaras3D.colocar("detras", f), cara = Camaras3D.colocar("cara", f);
ok(det.pos[0] < 100 && cara.pos[0] > 100, "cámara detrás detrás del personaje; primer plano delante");
ok(Camaras3D.cardinal(det) === "este", "mirando al este cuando el rumbo es 0");
const choca = Camaras3D.colocar("detras", f, (x) => x < 90);
ok(choca.pos[0] >= 90 - 1, "si hay un muro detrás, la cámara se acerca (" + choca.pos[0].toFixed(1) + ")");

console.log(fallas ? `${fallas} de ${n} pruebas fallaron` : `Sol y cámaras: ${n} pruebas OK`);
process.exit(fallas ? 1 : 0);

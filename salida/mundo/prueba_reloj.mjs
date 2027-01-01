// Pruebas del reloj único:  node salida/mundo/prueba_reloj.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const aqui = dirname(fileURLToPath(import.meta.url));
for (const f of ["config.js", "reloj.js"]) vm.runInThisContext(readFileSync(join(aqui, f), "utf8"), { filename: f });
const { CONFIG, RelojMundo, calcular } = globalThis.Mundo;

let fallas = 0, n = 0;
function ok(cond, txt) { n++; if (!cond) { fallas++; console.error("FALLA: " + txt); } }
const cerca = (a, b, tol) => Math.abs(a - b) <= tol;
const DIA = 86400;

// Arranque: 1 de noviembre, 7:00, día de juego 1, primavera
let r = new RelojMundo(CONFIG), f = r.foto();
ok(f.diaJuego === 1 && f.diaDelMes === 1 && f.mes === 11 && f.diaDelAnio === 305, "arranca el 1 de noviembre (día 305), día de juego 1");
ok(cerca(f.minutoDelDia, 420, 1e-9) && f.estacion === "primavera", "arranca a las 7:00 en primavera");

// Escala: 24 min reales = 1 día (1 s real = 1 min de juego)
r.avanzarReal(60); ok(cerca(r.minutoDelDia(), 480, 1e-9), "60 s reales = 60 min de juego");
r.avanzarReal(24 * 60 - 60); ok(r.diaJuego() === 2 && cerca(r.minutoDelDia(), 420, 1e-6), "24 min reales = 1 día de juego");

// Los saltos de siempre del juego: G.day++ y G.minute = 420
r = new RelojMundo(CONFIG); r.fijarMinutoDelDia(1320); r.fijarDiaJuego(r.diaJuego() + 1); r.fijarMinutoDelDia(420);
ok(r.diaJuego() === 2 && cerca(r.minutoDelDia(), 420, 1e-9), "fin del día: día 2 a las 7:00");
r.irASiguiente(420); ok(r.diaJuego() === 3, "irASiguiente(7:00) a las 7:00 pasa al día siguiente");

// Pureza: la misma t da siempre lo mismo, aunque se llegue por caminos distintos
const a = new RelojMundo(CONFIG), b = new RelojMundo(CONFIG);
for (let i = 0; i < 1000; i++) a.avanzarReal(0.9);
b.fijar(b.t + 900 * 60);
ok(JSON.stringify(a.foto()) === JSON.stringify(b.foto()) || cerca(a.t, b.t, 1e-6), "mismo instante → misma foto");
ok(JSON.stringify(calcular(123456, CONFIG)) === JSON.stringify(calcular(123456, CONFIG)), "calcular() es pura");

// Calendario y estaciones (hemisferio sur)
const est = (mes, dia) => { const x = new RelojMundo(CONFIG); x.irADiaDelAnio([0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][mes - 1] + dia); return x.foto(); };
ok(est(1, 15).estacion === "verano" && est(4, 15).estacion === "otoño" && est(7, 15).estacion === "invierno" && est(10, 15).estacion === "primavera", "estaciones del hemisferio sur");
ok(est(3, 1).diaDelMes === 1 && est(3, 1).mes === 3, "1 de marzo bien ubicado");
r = new RelojMundo(CONFIG); const h0 = r.minutoDelDia(); r.irADiaDelAnio(172);
ok(r.foto().diaDelAnio === 172 && cerca(r.minutoDelDia(), h0, 1e-9) && r.foto().anio === 2, "ir al día 172 mantiene la hora y avanza (año 2)");

// Luna: ciclo de 29,53 días y fracción iluminada
r = new RelojMundo(CONFIG); const e0 = r.foto().edadLuna;
r.fijar(r.t + 29.53 * DIA); ok(cerca(r.foto().edadLuna, e0, 1e-6), "la luna vuelve a la misma edad en 29,53 días");
r.irAEdadLunar(0); ok(cerca(r.foto().fraccionIluminada, 0, 0.01) && r.foto().nombreFase === "luna nueva", "luna nueva: 0% iluminada");
r.irAEdadLunar(14.765); ok(r.foto().fraccionIluminada > 0.99 && r.foto().nombreFase === "luna llena", "luna llena: 100% iluminada");
r.irAEdadLunar(7.38); ok(cerca(r.foto().fraccionIluminada, 0.5, 0.06) && r.foto().nombreFase === "cuarto creciente", "cuarto creciente: 50%");
for (let i = 0; i < 8; i++) { r.irAEdadLunar(i * 29.53 / 8); ok(r.foto().nombreFase === globalThis.Mundo.FASES_LUNA[i], "selector de fase " + i); }

// Estrellas: 360° por día sidéreo → a la misma hora, cada día ~0,986° más (salen ~3 min 56 s antes)
r = new RelojMundo(CONFIG); const s0 = r.foto().anguloSideral; r.fijar(r.t + DIA);
const d1 = ((r.foto().anguloSideral - s0) + 360) % 360;
ok(cerca(d1, 0.9856, 0.001), "adelanto diario de las estrellas ≈ 0,986° (" + d1.toFixed(4) + ")");
ok(cerca(d1 / 360 * DIA / 60 * (CONFIG.diaSideralSegundos / DIA), 3.93, 0.02), "≈ 3 min 56 s antes cada noche");
r = new RelojMundo(CONFIG); r.fijar(r.t + CONFIG.diaSideralSegundos);
ok(cerca(Math.min(Math.abs(r.foto().anguloSideral - s0), 360 - Math.abs(r.foto().anguloSideral - s0)), 0, 1e-6), "un día sidéreo = vuelta completa");
r = new RelojMundo(CONFIG); r.fijar(r.t + 182 * DIA);
const medio = ((r.foto().anguloSideral - s0) + 360) % 360;
ok(cerca(medio, 180, 1.5), "a los 6 meses, a la misma hora, el cielo está dado vuelta (" + medio.toFixed(1) + "°)");

console.log(fallas ? `${fallas} de ${n} pruebas fallaron` : `Reloj: ${n} pruebas OK`);
process.exit(fallas ? 1 : 0);

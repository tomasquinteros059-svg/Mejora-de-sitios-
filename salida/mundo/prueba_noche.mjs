// Pruebas de la luna y las estrellas:  node salida/mundo/prueba_noche.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const aqui = dirname(fileURLToPath(import.meta.url));
for (const f of ["config.js", "reloj.js", "sol.js", "noche.js"]) vm.runInThisContext(readFileSync(join(aqui, f), "utf8"), { filename: f });
const { CONFIG, RelojMundo, Sol, Luna, Estrellas } = globalThis.Mundo;
let fallas = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { fallas++; console.error("FALLA: " + t); } };
const RAD = Math.PI / 180;
function reloj(edad, hora, extraDias = 0) { const r = new RelojMundo(CONFIG); r.irAEdadLunar(edad); r.fijar(r.t + extraDias * 86400); r.fijarMinutoDelDia(hora * 60); return r; }
function cielo(r) { const f = r.foto(), s = Sol.posicion(f, CONFIG.latitud, CONFIG.diasPorAnio); return { f, s, l: Luna.posicion(f, CONFIG.latitud, CONFIG.diasPorAnio, s) }; }
function sep(a, b) { const v = (p) => [Math.cos(p.altura * RAD) * Math.sin(p.azimut * RAD), Math.cos(p.altura * RAD) * Math.cos(p.azimut * RAD), Math.sin(p.altura * RAD)]; const x = v(a), y = v(b); return Math.acos(Math.min(1, x[0] * y[0] + x[1] * y[1] + x[2] * y[2])) / RAD; }
// hora a la que sale (cruza el horizonte hacia arriba) a partir de un instante
function salida(r0) { const r = new RelojMundo(CONFIG); r.fijar(r0.t); let prev = cielo(r).l.altura; for (let m = 1; m < 26 * 60; m++) { r.fijar(r0.t + m * 60); const a = cielo(r).l.altura; if (prev < 0 && a >= 0) return r.t; prev = a; } return null; }

// fracción iluminada
ok(Math.abs(cielo(reloj(0, 12)).l.fraccion) < 0.02 && cielo(reloj(14.765, 12)).l.fraccion > 0.98, "nueva ≈ 0 % y llena ≈ 100 % iluminada");
ok(Math.abs(cielo(reloj(7.38, 12)).l.fraccion - 0.5) < 0.04, "cuarto creciente ≈ 50 %");
// luna nueva junto al sol; llena opuesta
const nv = cielo(reloj(0, 15)); ok(sep(nv.l, nv.s) < 12, "luna nueva: anda junto al sol (" + sep(nv.l, nv.s).toFixed(1) + "°)");
const ll = cielo(reloj(14.765, 15)); ok(sep(ll.l, ll.s) > 165, "luna llena: del lado opuesto al sol (" + sep(ll.l, ll.s).toFixed(1) + "°)");
// la llena sale cuando se pone el sol
{ const r = reloj(14.765, 12); let t = null; for (let m = 0; m < 12 * 60; m++) { r.fijar(r.t + 60); if (cielo(r).s.altura < 0) { t = r.t; break; } }
  r.fijar(t); const c = cielo(r); ok(Math.abs(c.l.altura) < 9 && c.l.azimut > 45 && c.l.azimut < 135, "al ponerse el sol, la llena está saliendo por el este (altura " + c.l.altura.toFixed(1) + "°, azimut " + c.l.azimut.toFixed(0) + "°)"); }
// el cuarto creciente sale cerca del mediodía y se ve de día
{ const r = reloj(7.38, 6), ts = salida(r), h = ((ts % 86400) / 3600); ok(h > 10.5 && h < 13.5, "cuarto creciente: sale cerca del mediodía (" + h.toFixed(1) + " h)");
  const c = cielo(reloj(7.38, 16.5)); ok(c.l.altura > 20 && c.s.altura > 10, "a las 16:30 el cuarto creciente se ve de día, con el sol arriba"); }
// sale ~49 min más tarde cada día
{ const a = salida(reloj(3, 0)), b = salida(reloj(3, 0, 1)), d = ((b - a) / 60) - 24 * 60; ok(d > 35 && d < 70, "sale " + d.toFixed(0) + " min más tarde al día siguiente (≈ 49)"); }
// lado iluminado hacia el sol; en el hemisferio sur la creciente se ilumina por la IZQUIERDA
{ const c = cielo(reloj(7.38, 18.3)); ok(Math.cos(c.l.anguloLuz) < -0.5, "cuarto creciente al atardecer: iluminado por la izquierda (" + (c.l.anguloLuz / RAD).toFixed(0) + "°)"); }
{ const c = cielo(reloj(22.1, 7.5)); ok(Math.cos(c.l.anguloLuz) > 0.5, "cuarto menguante de mañana: iluminado por la derecha (" + (c.l.anguloLuz / RAD).toFixed(0) + "°)"); }
{ const c = cielo(reloj(4, 19.3)); const haciaSol = c.s.azimut - c.l.azimut; ok(c.l.altura > 0 && c.s.altura < 0 && Math.sin(c.l.anguloLuz) < 0, "creciente al anochecer: el lado iluminado mira hacia abajo, donde se puso el sol"); }
// estrellas
const f0 = reloj(5, 0).foto(), E1 = Estrellas.posiciones(f0, CONFIG.latitud), E2 = Estrellas.posiciones(f0, CONFIG.latitud);
ok(E1.length === 700 && E1.every((e, i) => e.altura === E2[i].altura), "campo fijo: mismas estrellas en las mismas posiciones");
ok(E1.filter((e) => e.brillo > 0.5).length < 110, "pocas estrellas brillantes, muchas tenues");
const polo = Estrellas.altAz(-90, 0, CONFIG.latitud); ok(Math.abs(polo.altura - 33) < 1e-6 && Math.abs(polo.azimut - 180) < 1e-6, "polo sur celeste: al sur, a 33° de altura");
const arriba = Estrellas.altAz(-70, 0, CONFIG.latitud), luego = Estrellas.altAz(-70, 15, CONFIG.latitud);
ok(arriba.altura > 33 && luego.azimut > 180 && luego.azimut < 270, "giran en sentido horario alrededor del polo sur (la de arriba del polo se corre hacia el oeste)");
{ const r = new RelojMundo(CONFIG), a = r.foto().anguloSideral; r.fijar(r.t + CONFIG.diaSideralSegundos); ok(Math.abs(((r.foto().anguloSideral - a + 540) % 360) - 180) < 1e-6, "tras un día sidéreo el cielo vuelve a la misma posición"); }
{ const r = new RelojMundo(CONFIG), a = r.foto().anguloSideral; r.fijar(r.t + 86400); const d = (r.foto().anguloSideral - a + 360) % 360; ok(Math.abs(d - 0.9856) < 0.01, "a la misma hora del día siguiente el cielo giró ~0,99° (las estrellas salen ~4 min antes)"); }
ok(Estrellas.oscuridadConLuna(1, { altura: 50, fraccion: 1 }) < 0.6 && Estrellas.oscuridadConLuna(1, { altura: 50, fraccion: 0 }) === 1, "la luna llena atenúa las estrellas; la nueva no");
console.log(fallas ? fallas + " de " + n + " pruebas fallaron" : "Luna y estrellas: " + n + " pruebas OK");
process.exit(fallas ? 1 : 0);

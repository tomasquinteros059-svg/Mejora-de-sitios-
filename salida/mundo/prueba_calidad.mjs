// Pruebas de la calidad 3D:  node salida/mundo/prueba_calidad.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const aqui = dirname(fileURLToPath(import.meta.url));
const guardado = {};
globalThis.localStorage = { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); }, removeItem: (k) => { delete guardado[k]; } };
globalThis.matchMedia = () => ({ matches: false });
vm.runInThisContext(readFileSync(join(aqui, "calidad.js"), "utf8"), { filename: "calidad.js" });
const C = globalThis.Mundo.Calidad;
let fallas = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { fallas++; console.error("FALLA: " + t); } };
const cuadros = (fps, seg, meta) => { for (let t = 0; t < seg; t += 1 / fps) C.medir(1 / fps, meta); };

// 1 · tres niveles, cada uno dibuja más que el anterior
const [b, m, a] = C.ORDEN.map((k) => C.NIVELES[k]);
ok(C.ORDEN.join() === "baja,media,alta", "tres niveles en orden");
for (const k of ["pixel", "sombra", "radioSombra", "detalle", "lluvia", "pasto", "textura", "focos"]) ok(b[k] < m[k] && m[k] < a[k], "crece con el nivel: " + k);
ok(a.gente <= 18 && m.gente <= 18 && b.gente < m.gente, "a lo más 18 vecinos; menos en baja");

// 2 · el nivel de partida depende del equipo
ok(C.segunEquipo({ deviceMemory: 2, hardwareConcurrency: 4 }, { tactil: true }) === "baja", "celular modesto: baja");
ok(C.segunEquipo({ deviceMemory: 6, hardwareConcurrency: 8 }, { tactil: true }) === "baja", "celular de gama media: baja");
ok(C.segunEquipo({ deviceMemory: 8, hardwareConcurrency: 8 }, { tactil: true }) === "media", "celular potente: media");
ok(C.segunEquipo({ deviceMemory: 8, hardwareConcurrency: 12 }, { tactil: false }) === "alta", "computador potente: alta");
ok(C.segunEquipo({ deviceMemory: 4, hardwareConcurrency: 4 }, { tactil: false }) === "media", "computador modesto: media");

// 3 · en auto baja solo si no alcanzan los cuadros; nunca sube solo
let avisos = [];
C.alCambiar = (nuevo, antes, motivo) => avisos.push([antes.nombre, nuevo.nombre, motivo]);
C.elegir("alta"); C.elegir("auto"); C.elegir("alta");
ok(C.actual().nombre === "alta" && C.eleccion() === "alta", "el jugador elige alta");
cuadros(10, 20, 30);
ok(C.actual().nombre === "alta", "elegido a mano: no baja aunque vaya lento");
guardado["salida.calidad"] = "x";
C.elegir("auto");
ok(guardado["salida.calidad"] === "auto", "la elección se guarda");
C.elegir("alta"); C.elegir("auto");   // partir de alta en auto (equipo de prueba = media; forzar)
const nivelAuto = C.actual().nombre;
avisos = [];
cuadros(60, 20, 30);
ok(C.actual().nombre === nivelAuto && avisos.length === 0, "a 60 cuadros por segundo no cambia");
cuadros(15, 12, 30);
ok(avisos.length >= 1 && avisos[0][2] === "auto" && C.ORDEN.indexOf(C.actual().nombre) < C.ORDEN.indexOf(nivelAuto), "a 15 cuadros por segundo baja un nivel");
cuadros(15, 40, 30);
ok(C.actual().nombre === "baja", "si sigue lento, llega a baja y se queda");
cuadros(60, 40, 30);
ok(C.actual().nombre === "baja", "no vuelve a subir solo");
const f = C.fps(); ok(f > 50 && f < 70, "mide los cuadros por segundo (" + (f && f.toFixed(1)) + ")");

// 4 · pausas y pestañas dormidas no cuentan como lentitud
C.elegir("media"); C.elegir("auto"); avisos = [];
for (let i = 0; i < 20; i++) C.medir(3, 30);
ok(avisos.length === 0, "un cuadro de 3 s (pestaña dormida) no baja la calidad");

console.log(fallas ? `Calidad: ${fallas} de ${n} pruebas fallaron` : `Calidad: ${n} pruebas OK`);
process.exit(fallas ? 1 : 0);

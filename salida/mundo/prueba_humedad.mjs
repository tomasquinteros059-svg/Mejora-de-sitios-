// Pruebas de la humedad del suelo:  node salida/mundo/prueba_humedad.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const aqui = dirname(fileURLToPath(import.meta.url));
for (const f of ["config.js", "reloj.js", "sol.js", "estaciones.js", "clima.js", "humedad.js"]) vm.runInThisContext(readFileSync(join(aqui, f), "utf8"), { filename: f });
const { CONFIG, RelojMundo, Clima, Humedad } = globalThis.Mundo;
let fallas = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { fallas++; console.error("FALLA: " + t); } };
const reloj = (N, hora) => { const r = new RelojMundo(CONFIG); r.irADiaDelAnio(N); r.fijarMinutoDelDia(hora * 60); return r; };
const H = (t) => Humedad.calcular(t, CONFIG);

// lluvia forzada desde un instante: la humedad sube con la lluvia
const r = reloj(196, 9); Clima.tramos = []; Clima.poner("lluvia", r.t);
ok(H(r.t).humedad < H(r.t + 3600).humedad && H(r.t + 3 * 3600).humedad > 0.9, "sube con la lluvia y se empapa en unas horas");
ok(H(r.t + 3 * 3600).charcos > 0.9, "con el suelo empapado hay charcos");
// después, seco: baja sola, y los charcos se achican antes que la humedad
Clima.poner("seco", r.t + 4 * 3600);
const h1 = H(r.t + 6 * 3600), h2 = H(r.t + 12 * 3600), h3 = H(r.t + 40 * 3600);
ok(h1.humedad > h2.humedad && h2.humedad > h3.humedad, "baja sola con el tiempo (" + [h1, h2, h3].map(x => x.humedad.toFixed(2)).join(" → ") + ")");
ok(h2.charcos < h2.humedad, "los charcos se achican antes de que el suelo se seque");
ok(h3.charcos === 0, "al secarse no quedan charcos");
Clima.tramos = [];
// se seca más rápido con sol alto y en verano
function secarDesde(N, hora) { const q = reloj(N, hora); Clima.tramos = []; Clima.poner("lluvia", q.t - 4 * 3600); Clima.poner("seco", q.t); const v = H(q.t + 4 * 3600).humedad; Clima.tramos = []; return v; }
const verMed = secarDesde(15, 11), invMed = secarDesde(196, 11), verNoche = secarDesde(15, 23);
ok(verMed < invMed, "en verano se seca más rápido que en invierno (4 h después: " + verMed.toFixed(2) + " vs " + invMed.toFixed(2) + ")");
ok(verMed < verNoche, "con sol alto se seca más rápido que de noche (" + verMed.toFixed(2) + " vs " + verNoche.toFixed(2) + ")");
// sale del reloj: el mismo instante siempre da lo mismo, venga de donde venga
const a = reloj(200, 15).t, b = (() => { const q = reloj(40, 8); q.irADiaDelAnio(200); q.fijarMinutoDelDia(15 * 60); return q.t; })();
ok(Math.abs(H(a).humedad - H(b).humedad) < 1e-12, "el mismo instante da la misma humedad");
// sin saltos
let salto = 0; { const q = reloj(170, 0); let p = H(q.t).humedad; for (let m = 0; m < 20 * 24 * 60; m += 10) { const v = H(q.t + m * 60).humedad; salto = Math.max(salto, Math.abs(v - p)); p = v; } }
ok(salto < 0.2, "cambia de a poco (máximo en 10 min: " + salto.toFixed(3) + ")");
// en invierno el suelo pasa más días mojado que en verano
function diasMojado(N) { const q = reloj(N, 12); let k = 0; for (let d = 0; d < 60; d++) if (H(q.t + d * 86400).humedad > 0.3) k++; return k; }
const mi = diasMojado(170), mv = diasMojado(1);
ok(mi > mv * 2, "de 60 mediodías, mojado en invierno " + mi + ", en verano " + mv);
console.log(fallas ? fallas + " de " + n + " pruebas fallaron" : "Humedad: " + n + " pruebas OK");
process.exit(fallas ? 1 : 0);

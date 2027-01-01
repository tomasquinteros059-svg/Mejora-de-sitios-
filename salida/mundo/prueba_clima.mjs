// Pruebas de estaciones y clima:  node salida/mundo/prueba_clima.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const aqui = dirname(fileURLToPath(import.meta.url));
for (const f of ["config.js", "reloj.js", "estaciones.js", "clima.js"]) vm.runInThisContext(readFileSync(join(aqui, f), "utf8"), { filename: f });
const { CONFIG, RelojMundo, Estaciones, Clima } = globalThis.Mundo;
let fallas = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { fallas++; console.error("FALLA: " + t); } };
const est = (N) => { const r = new RelojMundo(CONFIG); r.irADiaDelAnio(N); return Estaciones.calcular(r.foto(), CONFIG); };
const rgb = (h) => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

ok(est(15).nombre === "verano" && est(105).nombre === "otoño" && est(196).nombre === "invierno" && est(288).nombre === "primavera", "hemisferio sur: enero verano, abril otoño, julio invierno, octubre primavera");
const p = est(60).pesos; ok(p.verano > 0.3 && p.otono > 0.3, "1 de marzo: mitad verano, mitad otoño (transición gradual)");
let peor = 0; for (let N = 1; N < 365; N++) { const a = est(N), b = est(N + 1); for (const k of ["pelado", "flores", "frio", "lluvia"]) peor = Math.max(peor, Math.abs(a[k] - b[k])); }
ok(peor < 0.03, "sin saltos de un día al siguiente (máximo " + peor.toFixed(3) + ")");
ok(est(196).pelado > 0.9 && est(15).pelado < 0.1, "invierno: ramas peladas; verano: copas llenas");
ok(est(105).hojasCaen > 0.9 && est(196).hojasCaen < 0.2, "otoño: caen hojas");
ok(est(288).flores > 0.9 && est(105).flores < 0.1, "primavera: flores");
const [ro, go] = rgb(est(105).follaje), [rv, gv] = rgb(est(15).follaje); ok(ro > go && gv > rv, "follaje dorado en otoño y verde en verano");
ok(est(196).lluvia > est(15).lluvia * 3, "llueve más en invierno que en verano");
const norte = Estaciones.calcular({ diaDelAnioExacto: 14 }, { ...CONFIG, latitud: 40 }); ok(norte.nombre === "invierno", "hemisferio norte: enero es invierno");
// clima: días lluviosos por estación, repetible
function diasDeLluvia(N0) { const r = new RelojMundo(CONFIG); r.irADiaDelAnio(N0); let k = 0; for (let d = 0; d < 60; d++) { let llovio = false; for (let h = 0; h < 24; h += 1) { r.fijar(r.inicioDelDia() + h * 3600); if (Clima.calcular(r.foto(), CONFIG).lluvia > 0.05) llovio = true; } if (llovio) k++; r.fijar(r.inicioDelDia() + 86400); } return k; }
const inv = diasDeLluvia(180), ver = diasDeLluvia(1);
ok(inv > ver * 2 && inv > 15, "en 60 días de invierno llueve " + inv + " días; en verano, " + ver);
const r1 = new RelojMundo(CONFIG); r1.irADiaDelAnio(200); r1.fijarMinutoDelDia(600); const a = Clima.calcular(r1.foto(), CONFIG);
const r2 = new RelojMundo(CONFIG); r2.irADiaDelAnio(10); r2.irADiaDelAnio(200); r2.fijarMinutoDelDia(600); const b = Clima.calcular(r2.foto(), CONFIG);
ok(a.lluvia === b.lluvia && a.nubosidad === b.nubosidad, "el clima de una fecha es siempre el mismo (sale del reloj)");
let salto = 0, nubAntes = true; { const r = new RelojMundo(CONFIG); r.irADiaDelAnio(170); let prev = Clima.calcular(r.foto(), CONFIG);
  for (let m = 1; m < 30 * 24 * 60; m += 5) { r.fijar(r.t + 300); const c = Clima.calcular(r.foto(), CONFIG); salto = Math.max(salto, Math.abs(c.lluvia - prev.lluvia), Math.abs(c.nubosidad - prev.nubosidad)); if (c.lluvia > 0.2 && c.nubosidad < 0.85) nubAntes = false; prev = c; } }
ok(salto < 0.2, "la lluvia y las nubes entran y salen sin saltos (máximo en 5 min: " + salto.toFixed(2) + ")");
ok(nubAntes, "cuando llueve, el cielo está cubierto");
Clima.forzar = "lluvia"; ok(Clima.calcular(r1.foto(), CONFIG).lluvia > 0.5, "panel: forzar lluvia"); Clima.forzar = "seco"; ok(Clima.calcular(r1.foto(), CONFIG).lluvia === 0, "panel: forzar seco"); Clima.forzar = null;
{ const r = new RelojMundo(CONFIG); r.irADiaDelAnio(196); Clima.forzar = "seco"; r.fijarMinutoDelDia(7 * 60); const m = Clima.calcular(r.foto(), CONFIG).niebla; r.fijarMinutoDelDia(15 * 60); const t = Clima.calcular(r.foto(), CONFIG).niebla; Clima.forzar = null;
  ok(m > 0.6 && t < m / 2, "invierno: neblina a primera hora (" + m.toFixed(2) + ") que se levanta de tarde (" + t.toFixed(2) + ")"); }
console.log(fallas ? fallas + " de " + n + " pruebas fallaron" : "Estaciones y clima: " + n + " pruebas OK");
process.exit(fallas ? 1 : 0);

// Pruebas del reparto (qué modelo 3D le toca a cada persona):  node salida/mundo/prueba_reparto.mjs
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const aqui = dirname(fileURLToPath(import.meta.url));
const memoria = {}; globalThis.localStorage = { getItem: k => memoria[k] ?? null, setItem: (k, v) => { memoria[k] = String(v); } };
for (const f of ["personas3d.js", "reparto.js"]) vm.runInThisContext(readFileSync(join(aqui, f), "utf8"), { filename: f });
const R = globalThis.Mundo.Reparto;
let fallas = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { fallas++; console.error("FALLA: " + t); } };

const SKIN = ["#F1D3B6", "#E9C3A0", "#C68A5E", "#8D5A3A", "#5A3A26"];
const vecinos = [];
for (let i = 0; i < 400; i++) vecinos.push({ id: "n" + (7340000 + i * 37), L: { fem: i % 2 === 0, kid: i % 7 === 0, teen: i % 7 === 0 || i % 5 === 0, shirt: "#3F6FB5", skin: SKIN[i % 5] }, escala: i % 7 === 0 ? 0.62 : 1 });

// 1 · la misma persona → siempre el mismo modelo (y la misma ropa), se pregunte cuando se pregunte
const antes = vecinos.map(a => R.ficha(a));
const despues = vecinos.slice().reverse().map(a => R.ficha(JSON.parse(JSON.stringify(a)))).reverse();
ok(antes.every((f, i) => f.modelo === despues[i].modelo && f.firma === despues[i].firma && f.alto === despues[i].alto), "la misma persona recibe siempre la misma ficha (modelo, ropa, altura)");
// también después de que el jugador cambie de protagonista (solo cambia "yo")
R.elegirProtagonista("C");
ok(vecinos.every((a, i) => R.ficha(a).modelo === antes[i].modelo), "cambiar de protagonista no cambia a los vecinos");
ok(R.ficha({ id: "yo", L: {} }).modelo === R.PROTAGONISTAS.C && memoria["salida.protagonista"] === "C", "el protagonista es el que eligió el jugador (C), guardado aparte");
R.elegirProtagonista("A");
ok(R.ficha({ id: "yo", L: {} }).modelo === R.PROTAGONISTAS.A, "y vuelve a A si el jugador elige A");
ok(!R.elegirProtagonista("Z") && R.letraProtagonista() === "A", "una letra que no existe no cambia nada");
// el retrato usa la misma ficha que la calle: mismo id → misma ficha (Retrato llama a Reparto.ficha con el id del vecino)
const f0 = R.ficha(vecinos[3]), f1 = R.ficha({ id: vecinos[3].id, L: vecinos[3].L });
ok(f0.firma === f1.firma && f0.modelo === f1.modelo, "calle y retrato: la misma persona, el mismo modelo");

// 2 · tipos: niños con modelos de niño, mujeres con modelos de mujer, uniformes sin depender de la piel
const cat = R.CATALOGO;
ok(vecinos.every((a, i) => !a.L.kid || /nin/.test(cat[antes[i].modelo].tipo)), "los niños usan modelos de niño");
ok(vecinos.every((a, i) => a.L.kid || cat[antes[i].modelo].tipo === (a.L.fem ? "mujer" : "hombre")), "adultos: mujer → modelo de mujer; hombre → de hombre");
ok(vecinos.every((a, i) => !Object.values(R.PROTAGONISTAS).includes(antes[i].modelo)), "ningún vecino usa el modelo de un protagonista");
ok(vecinos.every((a, i) => !/guia/.test(cat[antes[i].modelo].tipo)), "ningún vecino se parece al guía");
const pol = [0, 1, 2, 3].map(k => R.ficha({ id: "pol" + k, L: { police: true } }));
ok(pol.every(f => /policia|guardia/.test(cat[f.modelo].tipo)), "policías y guardias llevan uniforme");
// el ladrón se reconoce por la ropa (capucha) y la postura, nunca por el color de piel
const ladrones = SKIN.map(s => R.ficha({ id: "am0", L: { hood: true, skin: s } }));
ok(ladrones.every(f => f.modelo === ladrones[0].modelo && f.firma === ladrones[0].firma && f.encorvado > 0), "ladrón: mismo modelo y ropa con cualquier color de piel, y va encorvado");
const sinCapucha = SKIN.map((s, i) => R.ficha({ id: "n99" + i, L: { skin: s } }));
ok(sinCapucha.every(f => f.tipo !== "ladron" && !f.encorvado), "sin capucha nadie es ladrón, tenga la piel que tenga");
ok(vecinos.every((a, i) => antes[i].tipo !== "ladron"), "ningún vecino común queda como ladrón");

// 3 · guía: persona con antiparras y tanque, presencia translúcida, nunca el cuerpo del protagonista
const g = R.ficha({ id: "guia", L: {}, fantasma: true }), og = R.ficha({ id: "og1", L: {}, fantasma: true });
ok(g.accesorios === "guia" && g.espiritu && !R.ficha({ id: "guia", L: {} }).espiritu && g.aura === "azul" && cat[g.modelo].tipo === "guia", "el guía lleva antiparras y tanque, y se ve como presencia azul");
ok(og.espiritu && og.accesorios === "guia", "los otros guías también");
ok(!Object.values(R.PROTAGONISTAS).includes(g.modelo), "el guía no usa el cuerpo del protagonista");
const ang = R.ficha({ id: "ser:cielo", L: {}, fantasma: true }), dem = R.ficha({ id: "ser:infierno", L: {}, fantasma: true });
ok(ang.accesorios === "alas" && ang.aura === "oro" && dem.accesorios === "cuernos" && dem.aura === "rojo", "ángel con plumas y luz dorada; demonio con cuernos y luz roja");

// seres de las etapas, reconocidos por su look (alas, cuernos) o por ser almas
const sa = R.ficha({ id: "s1", L: { alas: true, halo: true } }), sd = R.ficha({ id: "s2", L: { cuernos: true } }), sg = R.ficha({ id: "ch0", L: { cuernos: true } }), sal = R.ficha({ id: "s3", L: {}, fantasma: "alma" });
ok(sa.accesorios === "alas" && sd.accesorios === "cuernos" && sg.accesorios === "cuernos" && sg.modelo !== sd.modelo && sal.espiritu && sal.accesorios === "luz", "ángel, demonio, guardián y alma de las etapas");
ok(R.ficha({ id: "q", L: {} }).tipo === "guia", "el guía del gobierno (q) también es el guía");
// 4 · nunca dos personas iguales juntas: distinguir cambia la ropa de la segunda, y la conserva
const grupo = vecinos.slice(0, 18).map(a => R.ficha(a)); R.distinguir(grupo);
const firmas = grupo.map(f => f.firma);
ok(new Set(firmas).size === firmas.length, "en un grupo de 18 vecinos no hay dos con el mismo modelo y la misma ropa");
const cambiado = grupo.find((f, i) => f.firma !== antes[i].firma);
if (cambiado) ok(R.ficha(vecinos.find(a => a.id === cambiado.id)).firma === cambiado.firma, "quien cambió de ropa la conserva (también en su retrato)");

// 5 · los archivos existen (modelos y animaciones de hombre y de mujer)
for (const m of Object.keys(cat)) ok(existsSync(join(aqui, "modelos", m + ".glb")), "existe modelos/" + m + ".glb");
for (const k of ["caminar", "esperar", "correr", "hablar", "escuchar"]) for (const p of ["", "f_"]) ok(existsSync(join(aqui, "modelos", "anim_" + p + k + ".glb")), "existe anim_" + p + k + ".glb");

console.log(fallas ? "Reparto: " + fallas + " de " + n + " pruebas FALLARON" : "Reparto: " + n + " pruebas OK");
process.exit(fallas ? 1 : 0);

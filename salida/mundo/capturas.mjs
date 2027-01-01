// Capturas de referencia de las seis escenas de comparación (rediseño realista).
// Siempre los mismos datos: fecha, hora, clima, posición y cámara fijos, para comparar "antes" y "después".
// Uso:  NODE_PATH=$(npm root -g) node salida/mundo/capturas.mjs antes      → salida/capturas/antes/*.jpg
//       (opcional) un segundo argumento filtra por nombre de escena: ... antes 1_
//       Los modelos 3D se cargan con fetch: servir la carpeta salida/ y pasar SALIDA_URL=http://localhost:8765
//       (SALIDA_QS="?estilo=pintado" fuerza el estilo anterior)
import { createRequire } from "module";
import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const aqui = path.dirname(fileURLToPath(import.meta.url)), raiz = path.resolve(aqui, "..");
const etiqueta = process.argv[2] || "antes", filtro = process.argv[3] || "";
const dest = path.join(raiz, "capturas", etiqueta); fs.mkdirSync(dest, { recursive: true });

// [nombre, entorno, día del año, hora, vista, cámara, dirección ("sol" o radianes), edad lunar, clima, lugar]
export const ESCENAS = [
  ["1_calle_dia", "ciudad", 15, 10, "3d", "hombro", 0, null, "seco", "plaza"],
  ["2_calle_noche", "ciudad", 80, 21, "3d", "detras", 0, 3, "seco", "calle"],
  ["3_atardecer", "ciudad", 80, 17.7, "3d", "detras", "sol", null, "seco", "calle"],
  ["4_bosque_dorado", "libre", 80, 7.4, "3d", "perfil", null, null, "mojado", null],
  ["5_comic", "ciudad", 15, 10, "3d", "comic", 0, null, "seco", "plaza"],
  ["6_vista_2d", "libre", 80, 12, "juntos", null, null, null, "mojado", null],
];

const fijar = (p, e) => p.evaluate(([dia, h, d, edad, modo, lugar]) => {
  const R = window.__reloj, C = Mundo.Clima; R.irADiaDelAnio(dia); if (edad != null) R.irAEdadLunar(edad); R.fijarMinutoDelDia(h * 60);
  C.tramos = []; if (modo === "mojado") { C.poner("lluvia", R.t - 6 * 3600); C.poner("seco", R.t - 1800); } else if (modo === "lloviendo") C.poner("lluvia", R.t - 3 * 3600); else C.poner("seco", R.t - 96 * 3600);
  const pl = window.__salida && window.__salida.pl;
  if (pl && d != null) {
    if (d === "sol") { const f = R.foto(), CF = Mundo.CONFIG, ps = Mundo.Sol.posicion(f, CF.latitud, CF.diasPorAnio), az = ps.azimut * Math.PI / 180; pl.dir = Math.atan2(-Math.cos(az), Math.sin(az)); } else pl.dir = d;
    if (lugar === "plaza") { const P = window.__plaza; pl.x = P.x - 14; pl.y = P.y + P.h * 0.35; } else if (lugar === "calle") { pl.x = window.__canal.vx[1]; pl.y = window.__canal.hy[1]; }
  }
  document.querySelectorAll(".ov, [id^=ov]").forEach(o => o.hidden = true);
}, [e[2], e[3], e[6], e[7], e[8], e[9]]);

const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errores = [];
for (const e of ESCENAS) {
  const [nom, entorno, , , vista, cam] = e;
  if (filtro && !nom.startsWith(filtro)) continue;
  const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
  p.on("pageerror", x => errores.push(nom + ": " + x.message));
  await p.goto((process.env.SALIDA_URL || "file://" + raiz) + "/index.html" + (process.env.SALIDA_QS || "")); await p.waitForTimeout(1200);
  const panel = entorno === "ciudad" ? "P" : "L";
  if (entorno === "ciudad") { await p.click("#btnStart"); await p.waitForTimeout(500); }
  else { await p.evaluate(() => document.querySelector('[data-demo="21"]').click()); await p.waitForTimeout(600); await p.evaluate(() => document.getElementById("btnTalk").click()); await p.waitForTimeout(1200); }
  await fijar(p, e);
  await p.evaluate(([v, k]) => document.querySelector("#vw" + k + ' [data-v="' + v + '"]').click(), [vista, panel]);
  if (cam) await p.evaluate(([c, k]) => document.querySelector("#cam3" + k + ' [data-c="' + c + '"]').click(), [cam, panel]);
  await p.waitForTimeout(1500); await fijar(p, e); await p.waitForTimeout(1500);
  const el = await p.$("#cv" + panel); await el.scrollIntoViewIfNeeded();
  await el.screenshot({ path: path.join(dest, nom + ".jpg"), type: "jpeg", quality: 85 }); await p.close();
}
await b.close();
console.log(errores.length ? errores : "capturas en salida/capturas/" + etiqueta + " — sin errores");

// Arma salida-completa.html: el juego entero en un solo archivo, para abrirlo sin conexión
// (doble clic, sin servidor). Lleva los modelos 3D incrustados como datos.
//
//   node salida/completa.mjs [carpeta de modelos]        → escribe salida/salida-completa.html
//   node salida/completa.mjs --revisar [carpeta]          → solo dice el peso y si cabe
//
// La carpeta de modelos por defecto es salida/mundo/modelos. Para que quepa en 15 MB se usa la
// versión liviana (mismas mallas, texturas más chicas): ver mundo/modelos/preparar/aligerar.mjs.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), revisar = args.includes("--revisar");
const carpeta = args.find((a) => !a.startsWith("--")) || join(aqui, "mundo", "modelos");
const TOPE = 15 * 1000 * 1000;   // 15 MB

let html = readFileSync(join(aqui, "index.html"), "utf8");
if (!existsSync(carpeta)) { console.error("No existe la carpeta de modelos: " + carpeta); process.exit(1); }
const archivos = readdirSync(carpeta).filter((f) => f.endsWith(".glb")).sort();
const datos = {};
for (const f of archivos) datos[f] = "data:model/gltf-binary;base64," + readFileSync(join(carpeta, f)).toString("base64");
const bloque = "<script>/* modelos 3D incrustados (Microsoft Rocketbox, MIT: ver mundo/modelos/LICENCIA_ROCKETBOX.md) */\n" +
  "window.Mundo = window.Mundo || {}; Mundo.MODELOS_EMBEBIDOS = " + JSON.stringify(datos) + ";</script>\n";
const marca = "<script>";
const i = html.indexOf(marca);
if (i < 0) { console.error("No encontré dónde poner los modelos"); process.exit(1); }
html = html.slice(0, i) + bloque + html.slice(i);
html = html.replace("<title>", "<!-- salida-completa.html: generado por salida/completa.mjs; no editar a mano -->\n<title>");
const peso = Buffer.byteLength(html, "utf8");
const mb = (b) => (b / 1e6).toFixed(2) + " MB";
console.log(`${archivos.length} modelos incrustados · peso ${mb(peso)} (tope ${mb(TOPE)})`);
if (peso > TOPE) { console.error("No cabe: usa la versión liviana de los modelos (mundo/modelos/preparar/aligerar.mjs)."); process.exit(1); }
if (!revisar) { writeFileSync(join(aqui, "salida-completa.html"), html); console.log("Escrito: salida/salida-completa.html"); }

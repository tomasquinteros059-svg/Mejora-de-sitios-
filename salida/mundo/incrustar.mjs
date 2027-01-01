// Copia los archivos de salida/mundo/ dentro de salida/index.html, entre las marcas
// <!-- mundo:inicio --> y <!-- mundo:fin -->. Así el juego se sigue publicando como un solo archivo.
//   node salida/mundo/incrustar.mjs            → actualiza index.html
//   node salida/mundo/incrustar.mjs --revisar  → falla si index.html quedó desactualizado
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const ORDEN = ["config.js", "calidad.js", "reloj.js", "sol.js", "camaras3d.js", "luz.js", "sombras.js", "noche.js", "estaciones.js", "clima.js", "humedad.js", "kit3d.js", "escena3d.js", "etapas3d.js", "texturas.js", "realista.js", "ambiente.js", "personas3d.js", "reparto.js", "retrato.js", "kitreal.js", "ciudadreal.js", "panel.js"];   // config primero: los demás lo leen
const VENDOR = ["vendor/three.min.js"];                                                         // three.js (MIT), en su propio <script>
const html = join(aqui, "..", "index.html");

const codigo = ORDEN.map((f) => `/* ── mundo/${f} ── */\n` + readFileSync(join(aqui, f), "utf8").replace(/<\/script/gi, "<\\/script")).join("\n");
const vendor = VENDOR.map((f) => "<script>\n" + readFileSync(join(aqui, f), "utf8").replace(/<\/script/gi, "<\\/script") + "\n</script>").join("\n");
const bloque = `<!-- mundo:inicio · generado por salida/mundo/incrustar.mjs: editar los archivos de salida/mundo/, no esto -->\n${vendor}\n<script>\n${codigo}</script>\n<!-- mundo:fin -->`;

const actual = readFileSync(html, "utf8");
const re = /<!-- mundo:inicio[\s\S]*?<!-- mundo:fin -->/;
if (!re.test(actual)) { console.error("No encuentro las marcas <!-- mundo:inicio --> / <!-- mundo:fin --> en index.html"); process.exit(1); }
const nuevo = actual.replace(re, () => bloque);
if (process.argv.includes("--revisar")) {
  if (nuevo !== actual) { console.error("index.html está desactualizado: correr node salida/mundo/incrustar.mjs"); process.exit(1); }
  console.log("index.html al día con salida/mundo/");
} else {
  writeFileSync(html, nuevo);
  console.log("Incrustados en index.html: " + VENDOR.concat(ORDEN).join(", "));
}

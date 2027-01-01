// Versión liviana de los modelos, solo para salida-completa.html (el archivo que funciona sin conexión).
// Mismas mallas, huesos y animaciones; texturas más chicas (WebP). Los modelos del sitio no se tocan.
//
//   node aligerar.mjs <carpeta modelos> <carpeta salida> [lado protagonistas=512] [lado resto=320]
//
// Necesita @gltf-transform/* y sharp (los mismos de empaquetar.mjs).
import fs from "fs";
import path from "path";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { textureCompress } from "@gltf-transform/functions";

const [, , dentro, fuera, ladoP = "512", ladoR = "320"] = process.argv;
const PROTAGONISTAS = ["Male_Adult_17", "Male_Adult_04", "Male_Adult_08"];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
fs.mkdirSync(fuera, { recursive: true });
let antes = 0, despues = 0;
for (const f of fs.readdirSync(dentro).filter((x) => x.endsWith(".glb")).sort()) {
  const origen = path.join(dentro, f), destino = path.join(fuera, f);
  antes += fs.statSync(origen).size;
  if (f.startsWith("anim_")) { fs.copyFileSync(origen, destino); despues += fs.statSync(destino).size; continue; }   // sin texturas
  const doc = await io.read(origen), lado = +(PROTAGONISTAS.includes(f.replace(".glb", "")) ? ladoP : ladoR);
  // mapas de normales (relieve) a la mitad: se notan menos que el color
  const normales = new Set(doc.getRoot().listMaterials().map((m) => m.getNormalTexture()).filter(Boolean));
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [lado, lado], quality: 82, pattern: /.*/, slots: /^(?!normalTexture).*/ }),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [lado / 2, lado / 2], quality: 80, slots: /^normalTexture$/ })
  );
  await io.write(destino, doc);
  despues += fs.statSync(destino).size;
  console.log(f, (fs.statSync(origen).size / 1024).toFixed(0) + " → " + (fs.statSync(destino).size / 1024).toFixed(0) + " KB", normales.size ? "" : "(sin relieve)");
}
console.log("Total: " + (antes / 1048576).toFixed(2) + " MB → " + (despues / 1048576).toFixed(2) + " MB");

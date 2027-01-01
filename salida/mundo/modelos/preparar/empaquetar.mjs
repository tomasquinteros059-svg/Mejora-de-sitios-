// Empaqueta los modelos Rocketbox para el juego (se corre una vez, fuera del juego).
//
//  1. FBX2glTF convierte cada .fbx a .glb (geometría + esqueleto, o solo la animación).
//  2. texturas.py deja las texturas en WebP de 1024 px (ropa recoloreada, sin logos, pelo con alfa).
//  3. Este script mete esas texturas dentro de cada .glb (extensión EXT_texture_webp), arma los materiales
//     y adelgaza las animaciones. El resultado va a salida/mundo/modelos/.
//
// Uso (desde una carpeta con @gltf-transform/core, /extensions y /functions instalados):
//   node empaquetar.mjs <carpeta con los .glb de FBX2glTF> <carpeta con los .webp> <carpeta destino>
import fs from "fs";
import path from "path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
import { resample, prune, dedup } from "@gltf-transform/functions";

const [, , dirGlb, dirTex, dest] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
fs.mkdirSync(dest, { recursive: true });

// Personas: el material se reconoce por el final de su nombre (…_body, …_head, …_opacity).
const PERSONAS = ["Male_Adult_17", "Male_Adult_04", "Male_Adult_08"];
// Animaciones: [archivo de FBX2glTF, nombre en el juego]
const ANIMS = [["m_walk", "caminar"], ["m_idle", "esperar"]];

function textura(doc, archivo) {
  return doc.createTexture(path.basename(archivo, ".webp")).setImage(fs.readFileSync(archivo)).setMimeType("image/webp");
}

for (const m of PERSONAS) {
  const doc = await io.read(path.join(dirGlb, m + ".glb"));
  doc.createExtension(EXTTextureWebP).setRequired(true);
  doc.getRoot().listTextures().forEach(t => t.dispose());          // FBX2glTF deja rutas rotas a los .tga
  const T = n => path.join(dirTex, m + "_" + n + ".webp");
  for (const mat of doc.getRoot().listMaterials()) {
    const n = mat.getName();
    mat.setMetallicFactor(0).setRoughnessFactor(1).setBaseColorFactor([1, 1, 1, 1]).setEmissiveFactor([0, 0, 0]);
    if (/_opacity$/.test(n)) {
      // Pelo: tarjetas con recorte por alfa (MASK). Recorte nítido = sin placas grises y sin problemas de orden.
      mat.setBaseColorTexture(textura(doc, T("pelo"))).setAlphaMode("MASK").setAlphaCutoff(0.42).setDoubleSided(true).setRoughnessFactor(0.55);
    } else {
      const parte = /_head$/.test(n) ? "cabeza" : "cuerpo";
      mat.setBaseColorTexture(textura(doc, T(parte))).setNormalTexture(textura(doc, T(parte + "_relieve")))
        .setMetallicRoughnessTexture(textura(doc, T(parte + "_rugosidad"))).setAlphaMode("OPAQUE");
    }
    mat.setName(n.replace(/^m\d+_/, ""));
  }
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true }), dedup());
  await io.write(path.join(dest, m + ".glb"), doc);
  console.log(m, (fs.statSync(path.join(dest, m + ".glb")).size / 1024).toFixed(0) + " KB");
}

for (const [src, nombre] of ANIMS) {
  const doc = await io.read(path.join(dirGlb, src + ".glb"));
  for (const a of doc.getRoot().listAnimations()) {
    a.setName(nombre);
    // Solo rotaciones de huesos + la traslación de la raíz y la pelvis: la escala no cambia y el resto sobra.
    for (const ch of a.listChannels()) {
      const p = ch.getTargetPath(), nodo = ch.getTargetNode() && ch.getTargetNode().getName();
      if (p === "scale" || (p === "translation" && !/^Bip01( Pelvis)?$/.test(nodo || ""))) { const s = ch.getSampler(); ch.dispose(); s.dispose(); }
    }
  }
  await doc.transform(resample({ tolerance: 0.0008 }), prune({ keepLeaves: true, keepAttributes: true }), dedup());
  await io.write(path.join(dest, "anim_" + nombre + ".glb"), doc);
  console.log(nombre, (fs.statSync(path.join(dest, "anim_" + nombre + ".glb")).size / 1024).toFixed(0) + " KB");
}

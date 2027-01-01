# Créditos de modelos, animaciones y texturas

## Personas y animaciones: Microsoft Rocketbox

Repositorio: https://github.com/microsoft/Microsoft-Rocketbox (revisión `0943055`).
Licencia: **MIT**. Copia en `modelos/LICENCIA_ROCKETBOX.md`.

| Archivo del juego | Origen en Rocketbox | Cambios |
|---|---|---|
| `modelos/Male_Adult_17.glb` | `Assets/Avatars/Adults/Male_Adult_17` | Convertido a glb; texturas a 1024 px en WebP; ropa recoloreada (chaleco café, pantalón beige); se borró el texto y el logo del pecho. |
| `modelos/Male_Adult_04.glb` | `Assets/Avatars/Adults/Male_Adult_04` | Igual; chaqueta café y polera azul; se borró el símbolo rosado del pecho; pelo con recorte por alfa. |
| `modelos/Male_Adult_08.glb` | `Assets/Avatars/Adults/Male_Adult_08` | Igual; camisa azul más intensa, pantalón beige. |
| `modelos/anim_caminar.glb` | `Assets/Animations/all_animations_max_motextr_xy/m_walk_neutral_01.max.fbx` | Solo rotaciones de huesos y la traslación de la raíz; fotogramas redundantes quitados. |
| `modelos/anim_esperar.glb` | `Assets/Animations/all_animations_max_motextr_static/m_idle_neutral_01.max.fbx` | Igual. |

Cómo se regeneran: `modelos/preparar/README.md`.

## Texturas del mundo

Ladrillo, estuco, piedra, madera, tejas, asfalto, baldosa, hormigón, pasto, corteza, tapa de alcantarilla
y hojas: **propias**, generadas por código en `texturas.js` (sin archivos de imagen).

## three.js

r188, licencia MIT (`vendor/THREE_LICENSE.txt`). Incluye `GLTFLoader` y `SkeletonUtils` de `three/examples`.

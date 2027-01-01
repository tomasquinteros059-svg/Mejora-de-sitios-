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
| `modelos/Female_Adult_01/04/08/14.glb` | `Assets/Avatars/Adults/Female_Adult_*` | Vecinas. Texturas a 768 px (relieve 512); máscara tela/piel en el canal rojo de la rugosidad (para teñir la ropa); Female_Adult_08: se borró el estampado del pecho. |
| `modelos/Male_Adult_05/09/13/16.glb`, `Business_Male_02.glb` | `Assets/Avatars/Adults/...` | Vecinos. Igual; Male_Adult_09 y 16: se borraron los estampados y el texto del pecho. |
| `modelos/Female_Child_01.glb`, `Male_Child_01/02.glb` | `Assets/Avatars/Children/...` | Niños. Igual; esqueleto "Bip02" renombrado a "Bip01" (mismas animaciones); se borró la marca de la polera. |
| `modelos/Police_Male_01.glb`, `Police_Male_03.glb` | `Assets/Avatars/Professions/...` | Policía, guardia y presidente (teñido granate). Se borraron banderas, escudos, grados, la palabra "POLICE" y las placas (también la de la gorra): uniformes sin insignias de ningún país. |
| `modelos/Male_Adult_18.glb` | `Assets/Avatars/Adults/Male_Adult_18` | Ladrón: polerón y pantalón oscuros (se reconoce por la ropa y la postura). |
| `modelos/Male_Adult_14.glb`, `Female_Adult_11.glb` | `Assets/Avatars/Adults/...` | Guía (hombre / mujer): chaqueta de cuero. Las antiparras y el tanque de bronce se arman en el juego (reparto.js). |
| `modelos/anim_correr/hablar/escuchar.glb`, `anim_f_*.glb` | `m_run_neutral_01`, `m_gestic_talk_neutral_01`, `m_gestic_listen_neutral_01` y las de mujer (`f_walk_neutral_01`, `f_idle_neutral_01`, `f_run_neutral_01`, `f_gestic_*_neutral_01`) | Igual que las otras animaciones. |

Cómo se regeneran: `modelos/preparar/README.md`. En `salida-completa.html` van incrustados los mismos modelos,
con texturas más chicas (`modelos/preparar/aligerar.mjs`); la licencia es la misma.

## Texturas del mundo

Ladrillo, estuco, piedra, madera, tejas, asfalto, baldosa, hormigón, pasto, corteza, tapa de alcantarilla
y hojas: **propias**, generadas por código en `texturas.js` (sin archivos de imagen).

## three.js

r188, licencia MIT (`vendor/THREE_LICENSE.txt`). Incluye `GLTFLoader` y `SkeletonUtils` de `three/examples`.

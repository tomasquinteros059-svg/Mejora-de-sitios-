# Cómo se preparan los modelos

Los originales de Rocketbox (.fbx y texturas .tga de 12 MB) **no se suben** al repositorio. Solo el resultado.

```bash
# 1. Bajar solo lo necesario (sin el repositorio completo)
GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 --filter=blob:none --sparse https://github.com/microsoft/microsoft-rocketbox rb
cd rb && git sparse-checkout set --no-cone \
  "/Assets/Avatars/Adults/Male_Adult_17/" "/Assets/Avatars/Adults/Male_Adult_04/" "/Assets/Avatars/Adults/Male_Adult_08/" \
  "/Assets/Animations/all_animations_max_motextr_xy/m_walk_neutral_01.max.fbx" \
  "/Assets/Animations/all_animations_max_motextr_static/m_idle_neutral_01.max.fbx"

# 2. FBX → glb (geometría y esqueleto, o solo animación)
npm i fbx2gltf@0.9.7-p1 @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4
B=node_modules/fbx2gltf/bin/Linux/FBX2glTF
for m in 17 04 08; do $B --binary --input rb/Assets/Avatars/Adults/Male_Adult_$m/Export/Male_Adult_$m.fbx --output out/Male_Adult_$m; done
$B --binary --input rb/Assets/Animations/all_animations_max_motextr_xy/m_walk_neutral_01.max.fbx --output out/m_walk
$B --binary --input rb/Assets/Animations/all_animations_max_motextr_static/m_idle_neutral_01.max.fbx --output out/m_idle

# 3. Texturas (Python 3 con Pillow y numpy): recolorea, borra logos, pelo con alfa, WebP 1024 px
python3 texturas.py rb/Assets/Avatars/Adults tex

# 4. Meter las texturas en cada glb y adelgazar las animaciones
node empaquetar.mjs out tex ../
```

Las recetas de color de cada modelo están al comienzo de `texturas.py` (`RECETAS`).

"""Prepara las texturas de los modelos Rocketbox para el juego (se corre una vez, fuera del juego).

Entrada: la carpeta Textures/ de cada modelo de Microsoft Rocketbox (archivos .tga de 2048 px, 12 MB cada uno).
Salida:  WebP de 1024 px (color, relieve y rugosidad) en una carpeta temporal; `empaquetar.mjs` los mete dentro del .glb.

Qué hace:
  - Recolorea la ropa del protagonista (camisa o chaqueta azul, chaleco o chaqueta café, pantalón beige)
    conservando las arrugas y la trama de la tela: se cambia el tono, no el dibujo.
  - Borra logos o símbolos parecidos a marcas (se rellenan con el color de la tela de alrededor).
  - Pelo: la textura *_opacity_color trae el dibujo del pelo en RGB y la transparencia en el canal alfa.
    Se guarda con alfa y se "sangra" el color hacia los bordes transparentes, para que al achicar la imagen
    no aparezcan halos grises (eran las "placas grises" de la prueba).
  - Rugosidad: el mapa *_specular (brillo) se invierte a rugosidad (canal verde, como pide glTF).

Uso:  python3 -I texturas.py <carpeta Rocketbox Assets/Avatars/Adults> <carpeta salida>
"""
import sys, os, glob
import numpy as np
from PIL import Image, ImageFilter

# Recetas por modelo: qué zonas del mapa de la ropa (en fracciones del ancho/alto) se recolorean y a qué tono.
#   sel: "oscuro" (tela oscura), "claro" (tela blanca/gris), "todo", "magenta" (logo rosado), "azul"
BEIGE, CAFE, CUERO, AZUL = (190, 170, 128), (107, 68, 35), (78, 50, 30), (63, 111, 181)
RECETAS = {
    "Male_Adult_17": [
        ("pantalon", [(0.00, 0.00, 0.30, 0.43), (0.70, 0.00, 1.00, 0.43)], "todo", BEIGE, 1.0),
        ("chaleco", [(0.30, 0.00, 0.70, 0.86)], "claro", CAFE, 1.0),
        ("logo", [(0.515, 0.49, 0.575, 0.535)], "logo", None, 0),   # texto y auto blancos sobre la franja negra
    ],
    "Male_Adult_04": [
        ("pantalon", [(0.00, 0.00, 0.30, 0.43), (0.70, 0.00, 1.00, 0.43)], "todo", BEIGE, 1.0),
        ("chaqueta", [(0.00, 0.43, 0.30, 0.86), (0.70, 0.43, 1.00, 0.86), (0.30, 0.00, 0.70, 0.86)], "oscuro", CUERO, 1.0),
        ("logo", [(0.30, 0.00, 0.70, 0.86)], "magenta", None, 0),
        ("camisa", [(0.30, 0.00, 0.70, 0.86)], "turquesa", AZUL, 0.85),
    ],
    "Male_Adult_08": [
        ("pantalon", [(0.00, 0.00, 0.30, 0.43), (0.70, 0.00, 1.00, 0.43)], "todo", BEIGE, 1.0),
        ("camisa", [(0.00, 0.43, 0.30, 0.78), (0.70, 0.43, 1.00, 0.78), (0.30, 0.00, 0.70, 0.90)], "celeste", AZUL, 0.75),
    ],
}

def hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    v = mx; s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    d = np.maximum(mx - mn, 1e-6)
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6
    return h, s, v

def mascara(a, rects, sel):
    H, W = a.shape[:2]; m = np.zeros((H, W), bool)
    for x0, y0, x1, y1 in rects:
        m[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)] = True
    h, s, v = hsv(a); lum = a @ np.array([0.299, 0.587, 0.114])
    fondo = lum < 0.02                           # el negro entre islas del mapa no es tela
    if sel == "todo": f = ~fondo
    elif sel == "oscuro": f = (s < 0.28) & (lum < 0.24) & ~fondo
    elif sel == "claro": f = (s < 0.16) & (lum > 0.45)
    elif sel == "magenta": f = (s > 0.3) & ((h > 0.8) | (h < 0.02)) & (lum > 0.2)
    elif sel == "turquesa": f = (s > 0.35) & (h > 0.45) & (h < 0.58)
    elif sel == "celeste": f = (h > 0.5) & (h < 0.7) & (s > 0.1) & (lum > 0.35)
    elif sel == "logo": f = (lum > 0.28) & (s < 0.35)
    else: raise ValueError(sel)
    return m & f

def suavizar(m, r=2):
    im = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
    return np.asarray(im, np.float32) / 255

def recolorear(a, m, color, fuerza):
    """Lleva la tela al tono pedido conservando el sombreado propio (arrugas, costuras)."""
    lum = a @ np.array([0.299, 0.587, 0.114])
    ref = np.median(lum[m > 0.5]) if (m > 0.5).any() else 0.5
    c = np.array(color, np.float32) / 255
    rel = np.clip(lum / max(ref, 1e-3), 0, 1.7) ** 0.6       # detalle relativo al tono medio
    nuevo = np.clip(c[None, None, :] * rel[..., None], 0, 1)
    k = (m * fuerza)[..., None]
    return a * (1 - k) + nuevo * k

def borrar(a, m):
    """Rellena la zona con el color medio del borde (de dentro hacia fuera, como un parche de tela)."""
    if not m.any(): return a
    mm = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
    mm = np.asarray(mm) > 0
    borde = np.asarray(Image.fromarray((mm * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) > 0
    borde &= ~mm
    fondo = a.copy(); fondo[mm] = np.median(a[borde], 0) if borde.any() else a[mm].mean(0)
    blur = np.asarray(Image.fromarray((fondo * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), np.float32) / 255
    k = suavizar(mm, 2)[..., None]
    return a * (1 - k) + blur * k

def sangrar(rgba, pasos=24):
    """Extiende el color del pelo hacia los píxeles transparentes (sin cambiar el alfa)."""
    rgb = rgba[..., :3].copy(); a = rgba[..., 3] > 0.2
    im = Image.fromarray((rgb * 255).astype(np.uint8)); cov = a.copy()
    for _ in range(pasos):
        if cov.all(): break
        ex = np.asarray(Image.fromarray((rgb * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)), np.float32) / 255
        exm = np.asarray(Image.fromarray((cov * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
        # promedio de vecinos cubiertos: blur ponderado por la máscara
        w = np.asarray(Image.fromarray((cov * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(1)), np.float32) / 255
        s = np.stack([np.asarray(Image.fromarray(((rgb[..., i] * cov) * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(1)), np.float32) / 255 for i in range(3)], -1)
        nuevo = s / np.maximum(w[..., None], 1e-3)
        add = exm & ~cov
        rgb[add] = nuevo[add]; cov = cov | add
    out = rgba.copy(); out[..., :3] = rgb; return out

def guardar(a, ruta, lado=1024, q=82, alfa=False):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), "RGBA" if alfa else "RGB")
    im = im.resize((lado, lado), Image.LANCZOS)
    im.save(ruta, "WEBP", quality=q, method=6, exact=alfa)

def cargar(f):
    return np.asarray(Image.open(f).convert("RGB"), np.float32) / 255

def procesar(src, dst, modelo):
    T = os.path.join(src, modelo, "Textures"); os.makedirs(dst, exist_ok=True)
    pref = os.path.basename(glob.glob(os.path.join(T, "*_body_color.tga"))[0]).split("_")[0]
    cuerpo = cargar(os.path.join(T, pref + "_body_color.tga"))
    for nombre, rects, sel, color, fuerza in RECETAS.get(modelo, []):
        m = mascara(cuerpo, rects, sel)
        cuerpo = borrar(cuerpo, m) if color is None else recolorear(cuerpo, suavizar(m, 1.5) * (m | (suavizar(m, 1.5) > 0.5)), color, fuerza)
    guardar(cuerpo, os.path.join(dst, modelo + "_cuerpo.webp"))
    guardar(cargar(os.path.join(T, pref + "_head_color.tga")), os.path.join(dst, modelo + "_cabeza.webp"))
    for parte, nom in (("body", "cuerpo"), ("head", "cabeza")):
        guardar(cargar(os.path.join(T, pref + "_" + parte + "_normal.tga")), os.path.join(dst, modelo + "_" + nom + "_relieve.webp"), q=88)
        esp = cargar(os.path.join(T, pref + "_" + parte + "_specular.tga")) @ np.array([0.299, 0.587, 0.114])
        rug = np.clip(0.95 - esp * 0.75, 0.3, 1.0)
        guardar(np.stack([np.ones_like(rug), rug, np.zeros_like(rug)], -1), os.path.join(dst, modelo + "_" + nom + "_rugosidad.webp"), lado=512)
    op = os.path.join(T, pref + "_opacity_color.tga")
    if os.path.exists(op):
        p = np.asarray(Image.open(op).convert("RGBA"), np.float32) / 255
        guardar(sangrar(p), os.path.join(dst, modelo + "_pelo.webp"), alfa=True, q=78)
    print(modelo, "listo")

if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    for m in (sys.argv[3:] or RECETAS.keys()): procesar(src, dst, m)

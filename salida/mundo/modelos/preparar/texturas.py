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

# Vecinos del juego (fase 4). Sus recetas cambian poco la ropa; lo importante es borrar marcas.
OSCURO, GRAFITO = (38, 38, 42), (58, 58, 62)
RECETAS.update({
    "Male_Adult_18": [("capucha", [(0.30, 0.00, 0.70, 0.86), (0.00, 0.43, 0.30, 0.86), (0.70, 0.43, 1.00, 0.86)], "ropa", GRAFITO, 0.85),   # ladrón: polerón oscuro
                      ("pantalon", [(0.00, 0.00, 0.30, 0.43), (0.70, 0.00, 1.00, 0.43)], "todo", OSCURO, 0.9)],
    "Male_Adult_14": [("chaqueta", [(0.30, 0.00, 0.70, 0.86), (0.00, 0.43, 0.30, 0.86), (0.70, 0.43, 1.00, 0.86)], "ropa", CUERO, 0.8)],   # guía: chaqueta de cuero
})
# Parches: zonas con logos, banderas o insignias que se tapan copiando tela de al lado (dx, dy en fracciones).
PARCHES = {
    "Female_Adult_08": [((0.41, 0.47, 0.57, 0.59), (0.0, 0.12))],
    "Male_Adult_09": [((0.44, 0.54, 0.60, 0.67), (0.0, -0.15)), ((0.51, 0.77, 0.61, 0.83), (0.0, -0.08))],
    "Male_Adult_16": [((0.42, 0.54, 0.63, 0.76), (0.0, -0.22))],
    "Female_Child_01": [((0.43, 0.68, 0.52, 0.75), (0.0, -0.1))],
    "Police_Male_03": [((0.09, 0.44, 0.18, 0.56), (0.0, 0.12)), ((0.81, 0.44, 0.90, 0.56), (0.0, 0.12)), ((0.53, 0.40, 0.59, 0.48), (0.08, 0.0)), ((0.40, 0.44, 0.47, 0.48), (-0.06, 0.05)), ((0.42, 0.18, 0.58, 0.24), (0.0, 0.07)), ((0.57, 0.545, 0.64, 0.585), (0.0, 0.05))],
    "Police_Male_01": [((0.09, 0.48, 0.18, 0.55), (0.0, 0.08)), ((0.81, 0.47, 0.89, 0.56), (0.0, 0.1)), ((0.37, 0.36, 0.44, 0.40), (0.0, 0.05)), ((0.55, 0.36, 0.62, 0.40), (0.0, 0.05))],
}
# Lo mismo para la textura de la cabeza (la gorra del guardia trae una placa con texto)
PARCHES_CABEZA = {"Police_Male_03": [((0.655, 0.745, 0.735, 0.81), (0.09, 0.0))]}
# Tamaño de las texturas: el protagonista se ve de cerca (1024); los vecinos, a media distancia (768, relieve 512).
PROTAGONISTAS = ("Male_Adult_17", "Male_Adult_04", "Male_Adult_08")

def parche(a, rect, d):
    """Tapa el rectángulo con la tela de al lado (desplazada d), ajustada al color del borde y con bordes suaves."""
    H, W = a.shape[:2]; x0, y0, x1, y1 = int(rect[0] * W), int(rect[1] * H), int(rect[2] * W), int(rect[3] * H)
    dx, dy = int(d[0] * W), int(d[1] * H)
    src = a[y0 + dy:y1 + dy, x0 + dx:x1 + dx].copy()
    b = 6; anillo = np.concatenate([a[y0 - b:y0, x0:x1].reshape(-1, 3), a[y1:y1 + b, x0:x1].reshape(-1, 3), a[y0:y1, x0 - b:x0].reshape(-1, 3), a[y0:y1, x1:x1 + b].reshape(-1, 3)])
    src = src * (np.median(anillo, 0) / np.maximum(np.median(src.reshape(-1, 3), 0), 1e-3))[None, None, :]
    m = np.zeros((H, W), np.float32); m[y0:y1, x0:x1] = 1; k = suavizar(m > 0, 3)[y0:y1, x0:x1, None]
    out = a.copy(); out[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - k) + np.clip(src, 0, 1) * k; return out

def mascara_ropa(cuerpo, cabeza):
    """1 = tela (se puede recolorear), 0 = piel. La piel de referencia sale de la cara (centro de la textura de la cabeza)."""
    H, W = cabeza.shape[:2]; cara = cabeza[int(H * 0.35):int(H * 0.6), int(W * 0.3):int(W * 0.7)].reshape(-1, 3)
    ref = np.median(cara, 0); suma = lambda x: x.sum(-1, keepdims=True) + 1e-4
    cr, cc = cuerpo / suma(cuerpo), ref / (ref.sum() + 1e-4)   # cromaticidad (sin brillo)
    d = np.sqrt(((cr - cc[None, None, :]) ** 2).sum(-1)); lum = cuerpo @ np.array([0.299, 0.587, 0.114])
    piel = (d < 0.045) & (lum > ref @ np.array([0.299, 0.587, 0.114]) * 0.45)
    piel = np.asarray(Image.fromarray((piel * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(5))) > 0
    return 1.0 - suavizar(piel, 2)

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
    elif sel == "ropa": f = ROPA > 0.5          # tela según la máscara de piel (ver mascara_ropa)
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
    T = glob.glob(os.path.join(src, "*", modelo, "Textures"))[0] if not os.path.isdir(os.path.join(src, modelo)) else os.path.join(src, modelo, "Textures"); os.makedirs(dst, exist_ok=True)
    prot = modelo in PROTAGONISTAS; lc, ln = (1024, 1024) if prot else (768, 512)
    pref = os.path.basename(glob.glob(os.path.join(T, "*_body_color.tga"))[0]).split("_")[0]
    cuerpo = cargar(os.path.join(T, pref + "_body_color.tga"))
    cabeza = cargar(os.path.join(T, pref + "_head_color.tga"))
    global ROPA; ROPA = mascara_ropa(cuerpo, cabeza)
    for nombre, rects, sel, color, fuerza in RECETAS.get(modelo, []):
        m = mascara(cuerpo, rects, sel)
        cuerpo = borrar(cuerpo, m) if color is None else recolorear(cuerpo, suavizar(m, 1.5) * (m | (suavizar(m, 1.5) > 0.5)), color, fuerza)
    for rect, d in PARCHES.get(modelo, []): cuerpo = parche(cuerpo, rect, d)
    guardar(cuerpo, os.path.join(dst, modelo + "_cuerpo.webp"), lado=lc, q=82 if prot else 80)
    for rect, d in PARCHES_CABEZA.get(modelo, []): cabeza = parche(cabeza, rect, d)
    guardar(cabeza, os.path.join(dst, modelo + "_cabeza.webp"), lado=lc, q=82 if prot else 80)
    for parte, nom in (("body", "cuerpo"), ("head", "cabeza")):
        guardar(cargar(os.path.join(T, pref + "_" + parte + "_normal.tga")), os.path.join(dst, modelo + "_" + nom + "_relieve.webp"), lado=ln, q=88 if prot else 80)
        esp = cargar(os.path.join(T, pref + "_" + parte + "_specular.tga")) @ np.array([0.299, 0.587, 0.114])
        rug = np.clip(0.95 - esp * 0.75, 0.3, 1.0)
        # Canal rojo (oclusión en glTF, no se usa): máscara de ropa del cuerpo, para vestir distinto a dos vecinos con el mismo modelo.
        r = np.asarray(Image.fromarray((ROPA * 255).astype(np.uint8)).resize(rug.shape[::-1]), np.float32) / 255 if parte == "body" else np.ones_like(rug)
        guardar(np.stack([r, rug, np.zeros_like(rug)], -1), os.path.join(dst, modelo + "_" + nom + "_rugosidad.webp"), lado=512)
    op = os.path.join(T, pref + "_opacity_color.tga")
    if os.path.exists(op):
        p = np.asarray(Image.open(op).convert("RGBA"), np.float32) / 255
        guardar(sangrar(p), os.path.join(dst, modelo + "_pelo.webp"), lado=lc, alfa=True, q=78)
    print(modelo, "listo")

if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    for m in (sys.argv[3:] or RECETAS.keys()): procesar(src, dst, m)   # modelos sin receta: se nombran en la línea de comandos

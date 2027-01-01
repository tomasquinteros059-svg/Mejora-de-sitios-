# Mediciones del estilo realista (fase 7)

**Dónde se midió:** solo en un emulador. Chromium sin tarjeta de video (SwiftShader: el 3D lo dibuja el
procesador), en un contenedor en la nube, con la vista de escritorio (1280×860) y la emulación de un
Pixel 5. **No se midió en un Android real ni en un computador con tarjeta de video.** Por eso los cuadros
por segundo de abajo (0,6–1) no dicen nada de un equipo real; sí sirven los pesos, los tiempos de carga,
la memoria y la cantidad de cosas que se dibujan.

| Equipo (emulado) | Calidad | Página cargada | Calle lista¹ | Descarga total | Modelos | Memoria JS | Memoria de texturas² | Dibujos por cuadro | Triángulos | Errores |
|---|---|---|---|---|---|---|---|---|---|---|
| Escritorio | alta  | 5,0 s | 1,0 s | 18,9 MB | 12,4 MB | 250 MB | ~405 MB | 214 | 580 mil | 0 |
| Escritorio | media | 3,8 s | 0,6 s | 18,9 MB | 12,4 MB | 151 MB | ~255 MB | 216 | 582 mil | 0 |
| Escritorio | baja  | 3,2 s | 0,3 s | 18,9 MB | 12,4 MB | 100 MB | ~96 MB  | 149 | 421 mil | 0 |
| Pixel 5    | media | 4,3 s | 0,5 s | 18,9 MB | 12,4 MB | 143 MB | ~255 MB | 208 | 582 mil | 0 |
| Pixel 5    | baja  | 3,4 s | 0,3 s | 18,9 MB | 12,4 MB | 130 MB | ~96 MB  | 158 | 450 mil | 0 |

¹ Desde que se abre la vista 3D hasta que está el protagonista en la calle (la tarjeta «Preparando la
calle…» desaparece). El resto de las personas llega después, de a una.
² Suma de las texturas creadas en la tarjeta de video (contadas al crearlas y borrarlas), sin compresión.

**Archivo sin conexión** (`salida-completa.html`): 13,72 MB (tope 15 MB). Abierto con doble clic y sin
red: página en 3,6 s, calle en 1,2 s, 14 personas dibujadas, sin errores. Solo intenta pedir las letras de
Google Fonts; sin red usa las del sistema.

**Cambio de calidad en plena partida:** sin errores. Al volver al mismo nivel, la memoria de texturas
queda igual (no hay fuga).

**Cómo repetirlo:** `cd salida && python3 -m http.server 8765`, y en Chromium abrir
`http://localhost:8765/index.html`. La calidad se cambia en el chip **Calidad**.

## Pendiente de medir en equipos reales

- Cuadros por segundo en un Android de gama media (meta: 30) y en un computador (meta: 60). Con «auto»,
  si no llega a la meta, el juego baja solo a la calidad siguiente.
- Al empezar se descargan casi todos los modelos (12,4 MB): las tarjetas de inicio y los 18 vecinos los
  piden. Con datos móviles conviene una conexión wifi la primera vez (después quedan en caché).

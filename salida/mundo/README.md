# Salida · Mundo — cielo, luz y tiempo

Regla central: **un solo reloj**. `RelojMundo.t` (segundos de juego desde la medianoche
de la fecha de inicio) es la única variable. Hora, día, estación, luna y estrellas se
calculan desde `t` con funciones puras, así que cualquier salto de fecha queda correcto.

| Archivo | Qué hace |
|---|---|
| `config.js` | Todos los parámetros: escala (24 min reales = 1 día), latitud −33, año de 365 días, fecha de inicio, mes lunar 29,53 d, día sidéreo 23 h 56 min 4 s. |
| `reloj.js` | `RelojMundo` y `calcular(t, cfg)`. `G.minute` y `G.day` del juego se leen y escriben sobre este reloj. |
| `sol.js` | Altura y azimut del sol (declinación, latitud, ángulo horario) y duración del día. |
| `luz.js` | `Iluminacion.calcular(sol)`: desde la altura del sol da el color del cénit, del horizonte (del lado del sol y del opuesto), la luz directa y su fuerza, la luz del cielo, el halo, el disco del sol, la oscuridad (para las estrellas) y el tinte de las viñetas 2D. Tabla por tramos interpolada: sol alto, sol bajo, crepúsculo civil (0° a −6°), náutico y astronómico (hasta −18°), noche. |
| `sombras.js` | `Sombras.calcular(sol)`: hacia dónde va la sombra (opuesta al sol), su largo (altura / tan(altura del sol), con tope `sombraLargoMax` = 6 veces), qué tan oscura y qué tan borrosa. Sin sol no hay sombra; ya acepta la luna (fase 4) y la nubosidad (fase 5). |
| `noche.js` | `Luna.posicion(foto, …)`: va atrasada respecto del sol 360° · edad / 29,53 (sale ~49 min más tarde cada día), fracción iluminada y `anguloLuz` (hacia dónde queda el sol en la pantalla: la creciente del sur se ilumina por la izquierda). `Luna.dibujar`: fases continuas con el terminador como media elipse. `Estrellas.posiciones`: 700 estrellas fijas (semilla 33) que giran 360° por día sidéreo alrededor del polo sur celeste (al sur, a 33° de altura). |
| `estaciones.js` | `Estaciones.calcular(foto)`: cuánto hay de cada estación según el día del año (hemisferio sur: verano dic-feb, otoño mar-may, invierno jun-ago, primavera sep-nov), mezcladas sin cortes. Da el color de las copas (verde nuevo, verde intenso, dorado, pardo), cuánto follaje perdieron (`pelado`), hojas que caen, flores, frío, luz dura de verano, neblina y la probabilidad de lluvia (más en invierno). |
| `clima.js` | `Clima.calcular(foto)`: nubes, lluvia, neblina y viento. Cada día de juego tiene su tirada fija (semilla = número del día), así que una fecha siempre tiene el mismo tiempo. Las nubes llegan antes que la lluvia y la lluvia entra y sale en una hora. `Clima.poner("lluvia" \| "seco" \| null, t)` lo usa el panel: rige desde ese instante en adelante. Los mundos de fantasía (cielo y dios) no tienen clima. |
| `humedad.js` | `Humedad.calcular(t)`: humedad del suelo de 0 a 1. Repasa el clima de las últimas 96 h en pasos de media hora: la lluvia moja; el sol alto y el verano secan más rápido; con neblina queda húmedo. Da también `charcos` (aparecen sobre 0,3 y se achican antes que el resto). El clima de cada media hora se guarda, así avanzar el reloj cuesta poco. |
| `kit3d.js` | Lo común a toda escena 3D: materiales de cómic (3 tonos + contorno), el `Lote` que fusiona formas en una malla, cielo/niebla/sol/luces que siguen al reloj, figuras de personas (con alas, aureola, cuernos o forma de alma), estrellas de objetivo, escudo, aviso de peligro y `proyectar()` para dibujar globos en 2D encima. |
| `escena3d.js` | La misma ciudad del mapa en 3D: edificios, calles, canal, plaza, torre con agujas, faroles. |
| `etapas3d.js` | Las etapas en 3D: Mundo libre (6 regiones, 3 puntos, arco-portal, 2 puertas), Cielo al Infierno (cielo propio por región, 4 puertas, luces y brasas), Nivel Dios (islas flotantes sobre un mar de nubes) y la capital del Gobierno (salas, guardias con cono de visión, cámaras, drones). |
| `camaras3d.js` | Perspectivas: detrás (por defecto), hombro, costado, desde arriba, primer plano, vigía (guía), perfil y lejos (caminos de oeste a este). El foco acepta `alto` (vuela) y `zoom`. |
| `vendor/` | three.js r188 (MIT), reducido a lo que se usa. |
| `panel.js` | `PanelPrueba`: tecla º (o `` ` ``), o `?prueba=1` en la URL para tener el botón «Reloj». |
| `incrustar.mjs` | Copia estos archivos dentro de `salida/index.html` (el juego se publica como un solo archivo). |
| `prueba_reloj.mjs`, `prueba_sol.mjs`, `prueba_luz.mjs`, `prueba_sombras.mjs`, `prueba_noche.mjs`, `prueba_clima.mjs`, `prueba_humedad.mjs` | Pruebas del reloj, del sol, de las cámaras, de la luz, de las sombras, de la luna, de las estrellas, de las estaciones, del clima y de la humedad. |

Después de editar cualquier archivo de esta carpeta:

```bash
node salida/mundo/incrustar.mjs          # actualiza index.html
node salida/mundo/prueba_reloj.mjs       # pruebas
node salida/mundo/prueba_sol.mjs
node salida/mundo/prueba_luz.mjs
node salida/mundo/prueba_sombras.mjs
node salida/mundo/prueba_noche.mjs
node salida/mundo/prueba_clima.mjs
node salida/mundo/prueba_humedad.mjs
node salida/mundo/incrustar.mjs --revisar  # falla si index.html quedó desactualizado
```

Vista 3D: botón «3D» (por defecto) en el Nivel 1 y en las cuatro etapas; debajo, los botones de cámara.
- Nivel 1, Nivel Dios y Gobierno: con la cámara detrás, W/S avanzan y retroceden y A/D giran.
- Mundo libre y Cielo al Infierno (caminos): W avanza hacia donde mira, S da la vuelta, A/D van al oeste o al este.
- En el celular se arrastra el dedo sobre la vista (arriba = avanzar).
- Entornos: en el Cielo al Infierno el jugador no ve a su guía (no se conocieron); solo la cámara «Guía: ve más allá»
  lo muestra, con trampas y el alcance de su protección. En el Mundo libre, el Nivel Dios y el Gobierno se ven los dos.
- Cada escena se arma la primera vez que se mira (no retrasa la carga). Si el navegador no tiene WebGL, se usa el cómic 2D.

Fases: 1 reloj + panel (hecha) · 3D con cámara detrás (hecha) · 2 sol, luz, cielo y crepúsculos (hecha) · 3 sombras y volumen (hecha) · 4 luna y
estrellas (hecha) · 5 estaciones y clima (hecha) · 6 suelo mojado y agua (hecha) · 7 estilo pintado (hecha).

### Estilo pintado (fase 7) — dónde está cada cosa

| Rasgo del estilo | Cómo se hace | Dónde |
|---|---|---|
| Contorno de grosor variable, no negro | El contorno "infla" la forma; un ruido suave en el espacio lo engrosa y afina como la presión de un pincel. Color tinta marrón oscuro (`#1B1410`), que se pierde en la niebla a lo lejos. | `kit3d.js` · `matContorno` |
| 3 tonos por forma (luz, base, sombra) | Rampa de 3 escalones del material toon; la sombra toma el color del cielo (luz hemisférica). | `kit3d.js` · `rampa` |
| Cielo con degradado y nubes suaves | Cúpula con degradado + nubes de ruido fbm, tantas como diga el clima; iluminadas del lado del sol y encendidas en el crepúsculo; derivan con el reloj. En 2D, racimos de óvalos con degradado en la misma proyección que el sol. | `kit3d.js` · `matCielo`; `index.html` · `nubes2D` |
| Profundidad en capas | La niebla toma el color del horizonte y un poco del cénit: lo lejano queda más claro, azulado y con menos contraste. | `kit3d.js` · `dibujar` |
| Vegetación con detalle | Pasto en matas (una malla repetida), flores, troncos con vetas y musgo del lado sombrío. El pasto de la ciudad cambia con la estación. | `kit3d.js` · `crearPasto`, `Lote.tronco` |
| Agua con reflejos | Fase 6. | `kit3d.js` · `crearAgua` |
| Luz propia con halo | Halos de faroles y luciérnagas: puntos que suman luz; se notan más cuanto más oscuro. Luciérnagas sobre todo en noches de primavera y verano. | `kit3d.js` · `crearLuces` |
| Encuadres variados | La vista "Cómic 3D" arma la lámina con primer plano, plano medio (detrás, por el hombro) y plano general. | `index.html` · `comic3D` |

## Estilo realista (el de ahora)

El juego se ve realista: ciudad, etapas y personas. Solo cambió la imagen; reglas, misiones, textos, controles,
decisiones de NDAPREMO, reloj, clima y datos guardados son los mismos. El estilo anterior sigue con
`index.html?estilo=pintado` (y es el que se usa si el navegador no tiene WebGL).

**Dos formas de jugar**
- `salida/index.html` por http (`cd salida && python3 -m http.server`): los modelos 3D se cargan a medida que hacen falta
  (primero el protagonista y la calle, con una tarjeta breve de «Preparando la calle…»).
- `salida/salida-completa.html`: todo en un archivo (13,7 MB), se abre con doble clic y funciona sin conexión.
  Se regenera con `node salida/completa.mjs <carpeta de modelos livianos>`; los livianos salen de
  `modelos/preparar/aligerar.mjs` (mismas mallas y animaciones, texturas más chicas). Tope: 15 MB.

**Dónde está cada cosa**
- `realista.js`, `texturas.js`, `ambiente.js`: luz, cielo, materiales, árboles, pasto, agua, lluvia y suelo mojado.
- `kitreal.js`, `ciudadreal.js`: la ciudad realista (misma posición, tamaño, puerta y función de cada edificio).
- `etapas3d.js`: las etapas; con el estilo realista usan el mismo kit (árboles dorados del Bosque, nubes de bruma, rocas).
- `personas3d.js`: personas con esqueleto (caminar, esperar, correr, hablar, escuchar; parpadeo, respiración y mirada).
- `reparto.js`: qué modelo le toca a cada persona (siempre el mismo), tintes, accesorios del guía y de los seres.
- `retrato.js`: foto del modelo 3D para las tarjetas de diálogo (se guarda en caché).
- `calidad.js`: tres niveles (baja, media, alta). Con «auto» el juego empieza según el equipo y baja un nivel si los
  cuadros por segundo no alcanzan. Se cambia en el chip **Calidad** de arriba.
- El protagonista lo elige el jugador (A, B o C) al empezar; queda guardado.

**Textos en pantalla:** la franja de abajo del lienzo es del nombre de la cámara y de la ayuda de teclas; los
subtítulos van siempre encima. La ayuda se esconde después de moverse y vuelve con el botón «?».

**Pruebas:** `prueba_reparto.mjs` (la misma persona siempre con el mismo modelo, nunca dos iguales juntas),
`prueba_guia.mjs` (el jugador nunca ve al guía, ni su sombra; corre en Chromium), `prueba_calidad.mjs` y las anteriores.

### Historia del rediseño realista


Fases: 0 revisión · 1 muestra · 2 luz, noche y clima · 3 ciudad · 4 personas · 5 etapas · 6 tomas de cine,
vista lateral y textos · 7 calidad, archivo sin conexión y entrega. Capturas en `salida/capturas/fase*/`.

- **Fase 0:** `capturas.mjs` saca las seis escenas de comparación con datos fijos → `salida/capturas/antes/`.
- **Fase 1 (muestra, por aprobar):** `salida/muestra-realista.html` — una calle de día con el protagonista caminando,
  dos edificios, un árbol y el suelo. Se abre por http (`cd salida && python3 -m http.server`).
  - `texturas.js`: texturas realistas generadas por código (color, relieve y rugosidad, sin costura).
  - `realista.js`: cielo, luz del sol y del cielo (mapa de entorno), calle, edificios con vanos hundidos, árbol con viento, pasto.
  - `personas3d.js`: personas Rocketbox con esqueleto; el paso se calcula según la distancia recorrida (los pies no resbalan).
  - `modelos/`: modelos y animaciones (.glb). Créditos y licencias: `CREDITOS.md`.

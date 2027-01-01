# Salida · Mundo — cielo, luz y tiempo

Regla central: **un solo reloj**. `RelojMundo.t` (segundos de juego desde la medianoche
de la fecha de inicio) es la única variable. Hora, día, estación, luna y estrellas se
calculan desde `t` con funciones puras, así que cualquier salto de fecha queda correcto.

| Archivo | Qué hace |
|---|---|
| `config.js` | Todos los parámetros: escala (24 min reales = 1 día), latitud −33, año de 365 días, fecha de inicio, mes lunar 29,53 d, día sidéreo 23 h 56 min 4 s. |
| `reloj.js` | `RelojMundo` y `calcular(t, cfg)`. `G.minute` y `G.day` del juego se leen y escriben sobre este reloj. |
| `sol.js` | Altura y azimut del sol (declinación, latitud, ángulo horario) y duración del día. |
| `escena3d.js` | La misma ciudad del mapa en 3D (three.js): edificios, calles, canal, plaza, torre con agujas, faroles, personas con contorno de cómic, luz de 3 tonos, sombras y cielo con degradado según el sol. |
| `camaras3d.js` | Perspectivas: detrás (por defecto), hombro, costado, desde arriba, primer plano de la cara y vigía (guía). |
| `vendor/` | three.js r188 (MIT), reducido a lo que se usa. |
| `panel.js` | `PanelPrueba`: tecla º (o `` ` ``), o `?prueba=1` en la URL para tener el botón «Reloj». |
| `incrustar.mjs` | Copia estos archivos dentro de `salida/index.html` (el juego se publica como un solo archivo). |
| `prueba_reloj.mjs`, `prueba_sol.mjs` | Pruebas del reloj, del sol y de las cámaras. |

Después de editar cualquier archivo de esta carpeta:

```bash
node salida/mundo/incrustar.mjs          # actualiza index.html
node salida/mundo/prueba_reloj.mjs       # pruebas
node salida/mundo/prueba_sol.mjs
node salida/mundo/incrustar.mjs --revisar  # falla si index.html quedó desactualizado
```

Vista 3D (Nivel 1): botón «3D» en las vistas del jugador y del guía. Con la cámara detrás,
W/S avanzan y retroceden y A/D giran; en el celular se arrastra el dedo sobre la vista.
Las etapas 2 a 5 siguen en 2D.

Fases: 1 reloj + panel (hecha) · 3D con cámara detrás (hecha) · 2 sol, luz y cielo (base hecha) · 3 sombras y volumen · 4 luna y
estrellas · 5 estaciones y clima · 6 suelo mojado y agua · 7 estilo pintado.

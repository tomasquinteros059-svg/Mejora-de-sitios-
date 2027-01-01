# Salida · Mundo — cielo, luz y tiempo

Regla central: **un solo reloj**. `RelojMundo.t` (segundos de juego desde la medianoche
de la fecha de inicio) es la única variable. Hora, día, estación, luna y estrellas se
calculan desde `t` con funciones puras, así que cualquier salto de fecha queda correcto.

| Archivo | Qué hace |
|---|---|
| `config.js` | Todos los parámetros: escala (24 min reales = 1 día), latitud −33, año de 365 días, fecha de inicio, mes lunar 29,53 d, día sidéreo 23 h 56 min 4 s. |
| `reloj.js` | `RelojMundo` y `calcular(t, cfg)`. `G.minute` y `G.day` del juego se leen y escriben sobre este reloj. |
| `panel.js` | `PanelPrueba`: tecla º (o `` ` ``), o `?prueba=1` en la URL para tener el botón «Reloj». |
| `incrustar.mjs` | Copia estos archivos dentro de `salida/index.html` (el juego se publica como un solo archivo). |
| `prueba_reloj.mjs` | Pruebas del reloj. |

Después de editar cualquier archivo de esta carpeta:

```bash
node salida/mundo/incrustar.mjs          # actualiza index.html
node salida/mundo/prueba_reloj.mjs       # pruebas
node salida/mundo/incrustar.mjs --revisar  # falla si index.html quedó desactualizado
```

Fases: 1 reloj + panel (hecha) · 2 sol, luz y cielo · 3 sombras y volumen · 4 luna y
estrellas · 5 estaciones y clima · 6 suelo mojado y agua · 7 estilo pintado.

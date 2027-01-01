# three.js (subconjunto)

`three.min.js` es three.js r188 (licencia MIT, ver `THREE_LICENSE.txt`) reducido a lo que usa
el juego (`three_entrada.js`) y empaquetado como script global `THREE`, para poder
incrustarlo en `salida/index.html` y que el juego funcione sin internet.

Para regenerarlo:

```bash
mkdir /tmp/t && cd /tmp/t && npm init -y && npm i three@0.188.0 esbuild@0.25
cp <repo>/salida/mundo/vendor/three_entrada.js entrada.js
npx esbuild entrada.js --bundle --format=iife --global-name=THREE --minify --legal-comments=none --target=es2019 --outfile=three.iife.js
# anteponer la línea de licencia y copiar a salida/mundo/vendor/three.min.js
```

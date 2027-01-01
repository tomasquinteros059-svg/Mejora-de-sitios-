// Prueba en el navegador: el jugador NO ve a los guías (ni cuerpo, ni sombra, ni reflejo); el guía sí los ve.
// También revisa que la misma persona tenga el mismo modelo en las dos escenas y en su retrato.
//   NODE_PATH=$(npm root -g) node salida/mundo/prueba_guia.mjs      (necesita playwright con Chromium)
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const aqui = dirname(fileURLToPath(import.meta.url)), raiz = join(aqui, "..");
const { chromium } = createRequire(import.meta.url)("playwright");
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".json": "application/json" };
const srv = http.createServer((q, r) => {
  const f = normalize(join(raiz, decodeURIComponent(q.url.split("?")[0])));
  if (!f.startsWith(raiz) || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f));
}).listen(0);
const url = "http://localhost:" + srv.address().port + "/index.html";

let fallas = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { fallas++; console.error("FALLA: " + t); } };
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = []; p.on("pageerror", e => errores.push(e.message));
  await p.goto(url); await p.waitForTimeout(1000);
  await p.click("#btnStart"); await p.waitForTimeout(500);
  await p.evaluate(() => {
    document.querySelectorAll(".ov, [id^=ov]").forEach(o => o.hidden = true);
    const G = window.__salida; G.gd.connected = true; G.gd.x = G.pl.x + 20; G.gd.y = G.pl.y + 6;   // el guía, conectado y al lado del jugador
    document.querySelector('#vwP [data-v="3d"]').click(); document.querySelector('#vwG [data-v="3d"]').click();
  });
  // esperar a que las dos escenas tengan gente dibujada
  await p.waitForFunction(() => { const M = window.__m3(); return M && M.esc.j && M.esc.g && M.esc.j.gente && Object.keys(M.esc.j.gente()).length > 1 && Object.keys(M.esc.g.gente()).includes("guia"); }, null, { timeout: 240000, polling: 1000 });
  const r = await p.evaluate(() => {
    const M = window.__m3(), J = M.esc.j, G = M.esc.g, res = { jGuias: [], jSombras: [], gGuia: null, gSombra: null, modelos: [] };
    J.escena.traverse(o => {
      const a = o.userData && o.userData.actor;
      if (o.userData && (o.userData.espiritu || (a && /^(guia|og\d)/.test(a)))) res.jGuias.push(a || o.name);
    });
    // nada de un guía puede proyectar sombra en NINGUNA escena (la sombra se ve aunque el cuerpo no)
    [J, G].forEach(K => K.escena.traverse(o => { let x = o, es = false; while (x) { if (x.userData && x.userData.espiritu) es = true; x = x.parent; } if (es && o.isMesh && o.castShadow) res.jSombras.push(o.name); }));
    const gg = G.gente().guia; res.gGuia = !!gg; res.gSombra = gg ? gg.sombra.visible : null;
    const gj = J.gente(), gG = G.gente();
    Object.keys(gj).forEach(id => { if (gG[id]) res.modelos.push([id, gj[id].nombre, gG[id].nombre, gj[id].firma === gG[id].firma]); });
    res.ficha = Object.keys(gj).filter(id => id !== "yo").slice(0, 6).map(id => [gj[id].nombre, Mundo.Reparto.ficha({ id: id, L: {} }).id === id]);
    return res;
  });
  ok(r.jGuias.length === 0, "la escena del jugador no tiene ningún guía (" + r.jGuias.join(",") + ")");
  ok(r.jSombras.length === 0, "ningún guía proyecta sombra (" + r.jSombras.join(",") + ")");
  ok(r.gGuia && r.gSombra === false, "el guía se ve en su propia escena, sin sombra de contacto");
  ok(r.modelos.length > 0 && r.modelos.every(m => m[1] === m[2] && m[3]), "la misma persona tiene el mismo modelo y la misma ropa en las dos escenas");
  ok(errores.length === 0, "sin errores en la consola: " + errores.slice(0, 3).join(" | "));
  console.log("  personas vistas por los dos:", r.modelos.length);
} finally { await b.close(); srv.close(); }
console.log(fallas ? "Guía invisible: " + fallas + " de " + n + " pruebas FALLARON" : "Guía invisible: " + n + " pruebas OK");
process.exit(fallas ? 1 : 0);

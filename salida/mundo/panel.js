/* =========================================================
 *  Salida · Mundo — PanelPrueba: panel oculto de depuración
 *
 *  Cómo abrirlo:  tecla º o ` (al lado del 1), o abrir el juego con ?prueba=1
 *                 (aparece un botón "Reloj" abajo a la izquierda, útil en el celular).
 *  Mientras está abierto, el juego se pausa y el tiempo lo maneja el panel.
 *  El panel solo MUEVE el reloj único; nunca pinta ni cambia nada por su cuenta.
 * ========================================================= */
(function (raiz) {
  var M = raiz.Mundo = raiz.Mundo || {};
  M.prueba = M.prueba || { activo: false, lluviaForzada: false };

  var CSS = "" +
    "#mpBtn{position:fixed;left:8px;bottom:8px;z-index:9998;font:700 13px 'Atkinson Hyperlegible',sans-serif;background:#1B1410;color:#FFB547;border:2px solid #FFB547;border-radius:8px;padding:6px 10px}" +
    "#mpPanel{position:fixed;left:8px;bottom:8px;z-index:9999;width:min(360px,calc(100vw - 16px));max-height:70vh;overflow:auto;background:rgba(27,20,16,.96);color:#FAF0D7;border:2px solid #FFB547;border-radius:10px;padding:10px 12px;font:14px/1.35 'Atkinson Hyperlegible',sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5)}" +
    "#mpPanel h4{margin:0 0 6px;font:800 13px Unbounded,sans-serif;color:#FFB547;display:flex;justify-content:space-between;align-items:center}" +
    "#mpPanel label{display:block;margin:8px 0 2px;font-weight:700}" +
    "#mpPanel input[type=range]{width:100%;accent-color:#FFB547}" +
    "#mpPanel select,#mpPanel button{font:inherit;background:#3A2A20;color:#FAF0D7;border:1px solid #8A6A4A;border-radius:6px;padding:3px 8px}" +
    "#mpPanel button[aria-pressed=true]{background:#FFB547;color:#1B1410;border-color:#FFB547}" +
    "#mpPanel .fila{display:flex;gap:6px;flex-wrap:wrap;align-items:center}" +
    "#mpLee{background:#0F0B08;border-radius:6px;padding:6px 8px;font:12.5px/1.5 ui-monospace,monospace;white-space:pre-wrap}";

  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }
  function dosCifras(n) { return String(n).padStart(2, "0"); }
  function horaTxt(min) { min = Math.floor(min); return dosCifras(Math.floor(min / 60) % 24) + ":" + dosCifras(min % 60); }

  function solTxt(f, cfg) {
    var p = M.Sol.posicion(f, cfg.latitud, cfg.diasPorAnio), dirs = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
    var dd = M.Sol.duracionDelDia(f.diaDelAnio, cfg.latitud, cfg.diasPorAnio);
    return "Sol: altura " + p.altura.toFixed(1) + "° · hacia el " + dirs[Math.round(p.azimut / 45) % 8] + " (" + p.azimut.toFixed(0) + "°) · día de " + Math.floor(dd) + " h " + Math.round((dd % 1) * 60) + " min\n" +
      (M.Iluminacion ? "Luz: " + M.Iluminacion.calcular(p).tramo + "\n" : "");
  }
  function lunaTxt(f, cfg) {
    var s = M.Sol.posicion(f, cfg.latitud, cfg.diasPorAnio), l = M.Luna.posicion(f, cfg.latitud, cfg.diasPorAnio, s), dirs = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
    var c = Math.cos(l.anguloLuz), lado = c < -0.35 ? "izquierda" : c > 0.35 ? "derecha" : Math.sin(l.anguloLuz) > 0 ? "arriba" : "abajo";
    return "      altura " + l.altura.toFixed(1) + "° · hacia el " + dirs[Math.round(l.azimut / 45) % 8] + " · iluminada por la " + lado + (l.altura < 0 ? " (bajo el horizonte)" : "") + "\n";
  }
  function climaTxt(f, cfg) {
    var c = M.Clima.calcular(f, cfg), e = c.estacion, p = e.pesos, pc = function (x) { return Math.round(x * 100) + "%"; };
    return "Estación: " + e.nombre + " (verano " + pc(p.verano) + " · otoño " + pc(p.otono) + " · invierno " + pc(p.invierno) + " · primavera " + pc(p.primavera) + ")\n" +
      "Clima: nubes " + pc(c.nubosidad) + " · lluvia " + pc(c.lluvia) + " · neblina " + pc(c.niebla) + "\n" +
      (M.Humedad ? (function (hm) { return "Suelo: humedad " + pc(hm.humedad) + " · charcos " + pc(hm.charcos) + "\n"; })(M.Humedad.calcular(f.t, cfg)) : "");
  }
  class PanelPrueba {
    /**
     * reloj: el RelojMundo del juego.
     * op.alTomarControl / op.alSoltarControl: el juego se pausa y se reanuda.
     */
    constructor(reloj, op) {
      this.reloj = reloj; this.op = op || {}; this.abierto = false; this.velocidad = 0; this._lee = 0;
      if (typeof document === "undefined") return;
      var st = el("style", {}); st.textContent = CSS; document.head.appendChild(st);
      var self = this;
      document.addEventListener("keydown", function (e) {
        if (e.key === "º" || e.key === "`" || e.code === "Backquote") { if (/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || "")) return; e.preventDefault(); self.alternar(); }
      });
      if (/[?&]prueba=1\b/.test(location.search)) {
        this.btn = el("button", { id: "mpBtn", type: "button" }, "Reloj");
        this.btn.addEventListener("click", function () { self.abrir(); });
        document.body.appendChild(this.btn);
      }
    }
    alternar() { if (this.abierto) this.cerrar(); else this.abrir(); }
    abrir() {
      if (this.abierto) return; this.abierto = true; M.prueba.activo = true;
      if (this.op.alTomarControl) this.op.alTomarControl();
      if (this.btn) this.btn.hidden = true;
      this._armar(); this._leer(true);
    }
    cerrar() {
      if (!this.abierto) return; this.abierto = false; M.prueba.activo = false; this.velocidad = 0;
      if (this.caja) this.caja.remove(); this.caja = null;
      if (this.btn) this.btn.hidden = false;
      if (this.op.alSoltarControl) this.op.alSoltarControl();
    }
    _armar() {
      var self = this, R = this.reloj, cfg = R.cfg;
      var fases = M.FASES_LUNA.map(function (n, i) { return '<option value="' + i + '">' + n + "</option>"; }).join("");
      var c = this.caja = el("div", { id: "mpPanel", role: "dialog", "aria-label": "Panel de prueba del reloj" },
        '<h4>Panel de prueba · reloj único <button type="button" id="mpX" aria-label="Cerrar">✕</button></h4>' +
        '<div id="mpLee"></div>' +
        '<label for="mpHora">Hora: <span id="mpHoraV"></span></label><input id="mpHora" type="range" min="0" max="1439" step="1">' +
        '<label for="mpDia">Día del año: <span id="mpDiaV"></span></label><input id="mpDia" type="range" min="1" max="' + cfg.diasPorAnio + '" step="1">' +
        '<label for="mpFase">Fase lunar (salta al próximo día con esa fase, misma hora)</label><select id="mpFase">' + fases + "</select>" +
        '<label>Velocidad del tiempo</label><div class="fila" id="mpVel">' +
          '<button type="button" data-v="0">Pausa</button><button type="button" data-v="1">x1</button><button type="button" data-v="60">x60</button><button type="button" data-v="1000">x1000</button></div>' +
        '<label>Clima</label><div class="fila"><button type="button" id="mpLluvia"></button><span style="opacity:.75">(automático → lluvia → seco)</span></div>');
      document.body.appendChild(c);
      var $ = function (id) { return c.querySelector("#" + id); };
      $("mpX").addEventListener("click", function () { self.cerrar(); });
      $("mpHora").addEventListener("input", function () { R.fijarMinutoDelDia(+this.value); self._leer(true); });
      $("mpDia").addEventListener("input", function () { R.irADiaDelAnio(+this.value); self._leer(true); });
      $("mpFase").addEventListener("change", function () { R.irAEdadLunar(+this.value * cfg.mesLunarDias / 8); self._leer(true); });
      $("mpVel").addEventListener("click", function (e) { var b = e.target.closest("button[data-v]"); if (!b) return; self.velocidad = +b.getAttribute("data-v"); self._leer(true); });
      $("mpLluvia").addEventListener("click", function () {
        var C = M.Clima; if (!C) return;
        var t = self.reloj.t, ahora = C.modoEn(t);
        C.poner(ahora == null ? "lluvia" : ahora === "lluvia" ? "seco" : null, t);   // desde ahora en adelante; poner() avisa que la luz se recalcule ya
        M.prueba.lluviaForzada = C.modoEn(t) === "lluvia"; self._leer(true);
      });
      // que arrastrar un deslizador no mueva al personaje
      c.addEventListener("keydown", function (e) { e.stopPropagation(); });
    }
    // Se llama una vez por cuadro desde el bucle del juego.
    tick(dtReal) {
      if (!this.abierto) return;
      if (this.velocidad > 0) this.reloj.avanzarReal(dtReal * this.velocidad);
      this._lee += dtReal; if (this._lee > 0.2) this._leer(false);
    }
    _leer(todo) {
      if (!this.caja) return; this._lee = 0;
      var f = this.reloj.foto(), c = this.caja, $ = function (id) { return c.querySelector("#" + id); };
      $("mpLee").textContent =
        "Día de juego " + f.diaJuego + " · año " + f.anio + "\n" +
        f.diaDelMes + " de " + f.nombreMes + " (día " + f.diaDelAnio + " del año) · " + f.estacion + "\n" +
        "Hora " + horaTxt(f.minutoDelDia) + "\n" +
        "Luna: " + f.nombreFase + " · edad " + f.edadLuna.toFixed(1) + " d · " + Math.round(f.fraccionIluminada * 100) + "% iluminada\n" +
        (M.Luna ? lunaTxt(f, this.reloj.cfg) : "") +
        (M.Sol ? solTxt(f, this.reloj.cfg) : "") +
        "Estrellas: giro " + f.anguloSideral.toFixed(1) + "°\n" +
        (M.Clima ? climaTxt(f, this.reloj.cfg) : "") +
        "t = " + Math.round(f.t).toLocaleString("es") + " s de juego";
      var h = $("mpHora"), d = $("mpDia");
      if (todo || document.activeElement !== h) h.value = Math.floor(f.minutoDelDia);
      if (todo || document.activeElement !== d) d.value = f.diaDelAnio;
      $("mpHoraV").textContent = horaTxt(f.minutoDelDia); $("mpDiaV").textContent = f.diaDelAnio + " (" + f.diaDelMes + " de " + f.nombreMes + ")";
      if (document.activeElement !== $("mpFase")) $("mpFase").value = String(Math.floor(f.edadLuna / this.reloj.cfg.mesLunarDias * 8 + 0.5) % 8);
      Array.prototype.forEach.call($("mpVel").children, function (b) { b.setAttribute("aria-pressed", String(+b.getAttribute("data-v") === this.velocidad)); }, this);
      var fz = M.Clima ? M.Clima.modoEn(this.reloj.t) : null;
      $("mpLluvia").textContent = "Clima: " + (fz === "lluvia" ? "lluvia forzada" : fz === "seco" ? "seco forzado" : "automático"); $("mpLluvia").setAttribute("aria-pressed", String(fz != null));
    }
  }
  M.PanelPrueba = PanelPrueba;
})(typeof window !== "undefined" ? window : globalThis);

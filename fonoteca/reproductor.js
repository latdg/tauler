/* =============================================================================
   LA TdG — REPRODUCTOR AMB FORMA D'ONA (01.01.2027)

   El fan servir la Fonoteca (fonoteca/) i el bloc «Darrers àudios» de La TdG
   ampliada. Converteix cada <audio data-ona="…"> en un reproductor amb botó,
   forma d'ona per on es pot saltar, temps, velocitat i volum.

   L'<audio> de sempre continua a sota i és el que sona: la resta de la pàgina
   (un sol àudio alhora, reproducció contínua…) funciona igual. Si un àudio no
   té forma d'ona, o si falla, es veu el reproductor del navegador.

   La forma d'ona ve calculada a l'inventari (latdg/media, fonoteca.py):
   un caràcter per barra, de 0 (silenci) a z (fort).
   ============================================================================= */
(function () {
  const VELOCITATS = [1, 1.25, 1.5, 2];
  const REPRODUEIX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const PAUSA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';

  const estil = document.createElement("style");
  estil.textContent = `
.rep{display:flex;align-items:center;gap:10px;width:100%;max-width:560px;box-sizing:border-box;background:var(--targeta);border:1px solid var(--linia);border-radius:12px;padding:8px 10px;margin-top:4px}
.rep audio{display:none}
.rep button{font:inherit;cursor:pointer;margin:0}
.rep .rep-boto{flex:none;width:44px;height:44px;border:0;border-radius:50%;background:var(--accent);color:#fff;padding:0;display:grid;place-items:center}
.rep .rep-boto svg{width:26px;height:26px;fill:currentColor}
.rep.carrega .rep-boto{animation:rep-espera 1s ease-in-out infinite alternate}
@keyframes rep-espera{to{opacity:.45}}
.rep-cos{flex:1;min-width:0}
.rep-ona{position:relative;height:38px}
.rep-ona canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.rep-ona input{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;opacity:0;cursor:pointer;touch-action:pan-y}
.rep-ona:focus-within{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}
.rep-ona:focus-within:not(:has(:focus-visible)){outline:0}
.rep-peu{display:flex;align-items:center;gap:10px;font-size:.78rem;color:var(--suau);font-variant-numeric:tabular-nums;margin-top:2px}
.rep .rep-vel{margin-left:auto;min-width:48px;min-height:26px;border:1px solid var(--linia);border-radius:999px;background:none;color:var(--text);font-size:.78rem;padding:1px 8px}
.rep-vol{display:none;align-items:center;gap:4px}
.rep-vol input{width:64px;accent-color:var(--accent);margin:0;padding:0}
@media (hover:hover) and (pointer:fine){.rep-vol{display:flex}.rep-vol + .rep-vel{margin-left:0}.rep-vol{margin-left:auto}}
.rep-barres{display:inline-flex;align-items:flex-end;gap:2px;height:.85em;margin-right:7px}
.rep-barres i{width:3px;height:100%;background:var(--accent);border-radius:1px;transform-origin:bottom;animation:rep-salta .9s ease-in-out infinite alternate}
.rep-barres i:nth-child(2){animation-duration:.6s;animation-delay:-.3s}
.rep-barres i:nth-child(3){animation-duration:.75s;animation-delay:-.5s}
@keyframes rep-salta{from{transform:scaleY(.25)}to{transform:scaleY(1)}}
@media (prefers-reduced-motion:reduce){.rep-barres i,.rep.carrega .rep-boto{animation:none}.rep-barres i:nth-child(2){height:60%}}`;
  document.head.appendChild(estil);

  const temps = s => {
    s = Math.max(0, Math.floor(s || 0));
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
  };
  const mida = "ResizeObserver" in window
    ? new ResizeObserver(es => es.forEach(e => e.target._dibuixa && e.target._dibuixa())) : null;

  function munta(audio) {
    const ona = audio.dataset.ona || "";
    if (audio._rep || !/^[0-9a-z]{20,}$/.test(ona)) return;
    audio._rep = true;
    const nivells = [...ona].map(c => parseInt(c, 36) / 35);
    const fitxa = audio.closest("article");
    const titol = fitxa && fitxa.querySelector("h3");
    const nom = titol ? titol.textContent.trim() : "àudio";

    const rep = document.createElement("div");
    rep.className = "rep";
    rep.innerHTML = `<button type="button" class="rep-boto"></button>
      <div class="rep-cos">
        <div class="rep-ona"><canvas></canvas><input type="range" min="0" step="1" value="0"></div>
        <div class="rep-peu"><span class="rep-temps"></span>
          <label class="rep-vol" title="Volum"><span aria-hidden="true">🔊</span><input type="range" min="0" max="1" step="0.05" value="1" aria-label="Volum"></label>
          <button type="button" class="rep-vel" title="Velocitat">1×</button></div>
      </div>`;
    audio.replaceWith(rep);
    rep.appendChild(audio);
    audio.controls = false;

    const boto = rep.querySelector(".rep-boto"), tela = rep.querySelector("canvas"), caixa = rep.querySelector(".rep-ona");
    const barra = caixa.querySelector("input"), text = rep.querySelector(".rep-temps");
    const vel = rep.querySelector(".rep-vel"), vol = rep.querySelector(".rep-vol input");
    let pendent = null, arrossega = false, quadre = 0, barres = null;

    const total = () => isFinite(audio.duration) && audio.duration > 0 ? audio.duration : +audio.dataset.durada || 0;
    const ara = () => pendent !== null ? pendent : audio.currentTime;

    function dibuixa() {
      const w = tela.clientWidth, h = tela.clientHeight, dpr = window.devicePixelRatio || 1;
      if (!w || !h) return;
      if (tela.width !== Math.round(w * dpr) || tela.height !== Math.round(h * dpr)) {
        tela.width = Math.round(w * dpr); tela.height = Math.round(h * dpr);
      }
      const css = getComputedStyle(rep), c = tela.getContext("2d");
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      const n = Math.min(nivells.length, Math.floor(w / 4)), pas = w / n;
      const fins = total() ? ara() / total() * w : 0;
      const pinta = color => {
        c.fillStyle = color;
        for (let i = 0; i < n; i++) {
          const a = Math.floor(i * nivells.length / n), b = Math.max(a + 1, Math.floor((i + 1) * nivells.length / n));
          const alt = Math.max(2, Math.max(...nivells.slice(a, b)) * h);
          c.fillRect(i * pas, (h - alt) / 2, pas - 1.5, alt);
        }
      };
      pinta("#bdb9b0");
      c.save(); c.beginPath(); c.rect(0, 0, fins, h); c.clip();
      pinta(css.getPropertyValue("--accent").trim() || "#b4462c");
      c.restore();
    }
    function refresca() {
      const t = ara(), d = total();
      barra.max = Math.max(1, Math.floor(d));
      if (!arrossega) barra.value = Math.floor(t);
      barra.setAttribute("aria-valuetext", `${temps(t)} de ${temps(d)}`);
      text.textContent = `${temps(t)} / ${temps(d)}`;
      dibuixa();
    }
    function bucle() { refresca(); quadre = audio.paused ? 0 : requestAnimationFrame(bucle); }
    function estat() {
      const sona = !audio.paused && !audio.ended;
      boto.innerHTML = sona ? PAUSA : REPRODUEIX;
      boto.setAttribute("aria-label", (sona ? "Pausa: " : "Escolta: ") + nom);
      if (sona && !quadre) quadre = requestAnimationFrame(bucle);
      if (!sona) rep.classList.remove("carrega");
      if (titol) {
        const alguna = [...fitxa.querySelectorAll("audio")].some(x => !x.paused && !x.ended);
        const hi = titol.querySelector(".rep-barres");
        if (alguna && !hi) titol.insertAdjacentHTML("afterbegin", '<span class="rep-barres" aria-hidden="true"><i></i><i></i><i></i></span>');
        if (!alguna && hi) hi.remove();
      }
      refresca();
    }
    function engega() { const p = audio.play(); if (p) p.catch(() => estat()); }
    // Salta a un punt; si l'àudio encara no s'ha carregat, hi va quan ho estigui.
    function salta(t) {
      if (audio.readyState >= 1) { pendent = null; audio.currentTime = t; } else pendent = t;
      refresca();
    }

    boto.onclick = () => audio.paused ? engega() : audio.pause();
    barra.addEventListener("pointerdown", () => { arrossega = true; });
    barra.addEventListener("pointercancel", () => { arrossega = false; refresca(); });
    barra.addEventListener("input", () => salta(+barra.value));
    // Clicar a l'ona d'un àudio que encara no ha sonat el fa començar des d'aquell punt.
    barra.addEventListener("pointerup", () => {
      arrossega = false;
      setTimeout(() => { if (audio.paused && !audio.played.length) engega(); }, 0);
    });
    vel.onclick = () => {
      const v = VELOCITATS[(VELOCITATS.indexOf(audio.playbackRate) + 1) % VELOCITATS.length];
      audio.defaultPlaybackRate = audio.playbackRate = v;
    };
    const pintaVel = () => {
      const v = String(audio.playbackRate).replace(".", ",") + "×";
      vel.textContent = v; vel.setAttribute("aria-label", "Velocitat: " + v);
    };
    vol.oninput = () => { audio.volume = +vol.value; };

    audio.addEventListener("loadedmetadata", () => {
      if (pendent !== null) { audio.currentTime = pendent; pendent = null; }
      refresca();
    });
    ["play", "pause", "ended"].forEach(e => audio.addEventListener(e, estat));
    ["seeked", "timeupdate"].forEach(e => audio.addEventListener(e, () => { if (audio.paused) refresca(); }));
    audio.addEventListener("waiting", () => rep.classList.add("carrega"));
    ["playing", "canplay"].forEach(e => audio.addEventListener(e, () => rep.classList.remove("carrega")));
    audio.addEventListener("ratechange", pintaVel);
    // Si l'àudio no es pot carregar, torna el reproductor del navegador.
    audio.addEventListener("error", () => {
      if (!rep.isConnected) return;
      const b = titol && titol.querySelector(".rep-barres"); if (b) b.remove();
      audio.controls = true; rep.replaceWith(audio);
    });

    caixa._dibuixa = dibuixa;
    if (mida) mida.observe(caixa);
    barra.setAttribute("aria-label", "Punt de l'àudio: " + nom);
    pintaVel(); estat();
  }

  window.ReproductorTdG = { munta: arrel => arrel.querySelectorAll("audio[data-ona]").forEach(munta) };
})();

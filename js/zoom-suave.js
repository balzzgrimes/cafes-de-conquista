/* =====================================================================
   ZOOM SUAVE, COMO O DE UMA CÂMERA
   Em vez de pular de um nível de zoom para o outro, o mapa "desliza" até o
   zoom pedido, desacelerando no final (como a lente de uma câmera).
   Vale para a rodinha do mouse, o toque duplo, o duplo clique e os botões + e −.
   O movimento de pinça no celular já é contínuo (segue os dedos).
   ===================================================================== */
(function () {
  window.ativarZoomSuave = function (mapa) {
    const reduzir = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    mapa.scrollWheelZoom.disable();
    mapa.doubleClickZoom.disable();

    let alvo = null, ancoraLL = null, ancoraPt = null, rodando = false, quadro = 0, ultimo = 0;
    const limitar = (z) => Math.max(mapa.getMinZoom(), Math.min(mapa.getMaxZoom(), z));

    function aplicar(z) {
      const meio = mapa.getSize().divideBy(2);
      const p = mapa.project(ancoraLL, z).subtract(ancoraPt.subtract(meio));
      mapa._move(mapa.unproject(p, z), z, { flyTo: true });
    }
    function passo(agora) {
      if (!rodando) return;
      const dt = Math.min(64, agora - ultimo); ultimo = agora;
      const z = mapa.getZoom(), falta = alvo - z;
      if (Math.abs(falta) < 0.003) { aplicar(alvo); terminar(); return; }
      // aproxima uma fração do que falta a cada quadro: começa rápido e freia no final
      aplicar(z + falta * (1 - Math.exp(-dt / 120)));
      quadro = requestAnimationFrame(passo);
    }
    function terminar() {
      if (!rodando) return;
      rodando = false; cancelAnimationFrame(quadro);
      mapa._moveEnd(true);
    }

    // Se outra animação começar (voo até uma cafeteria, arrastar o mapa), a nossa para.
    const pararOriginal = mapa._stop.bind(mapa);
    mapa._stop = function () { terminar(); return pararOriginal(); };
    mapa.on('dragstart', terminar);

    function zoomPara(z, pontoTela) {
      z = limitar(z);
      ancoraPt = pontoTela || mapa.getSize().divideBy(2);
      ancoraLL = mapa.containerPointToLatLng(ancoraPt);
      if (reduzir()) { terminar(); mapa.setZoomAround(ancoraPt, z, { animate: false }); return; }
      alvo = z;
      if (!rodando) {
        pararOriginal();
        rodando = true; ultimo = performance.now();
        mapa._moveStart(true, false);
        quadro = requestAnimationFrame(passo);
      }
    }
    const zoomAtual = () => (rodando ? alvo : mapa.getZoom());

    // Rodinha do mouse e "pinça" do touchpad do notebook
    mapa.getContainer().addEventListener('wheel', (e) => {
      e.preventDefault();
      let d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
      d = Math.max(-300, Math.min(300, d));
      const fator = e.ctrlKey ? 90 : 260; // touchpad manda números pequenos
      const r = mapa.getContainer().getBoundingClientRect();
      zoomPara(zoomAtual() - d / fator, L.point(e.clientX - r.left, e.clientY - r.top));
    }, { passive: false });

    // Duplo clique / toque duplo: aproxima no ponto tocado (com Shift, afasta)
    mapa.on('dblclick', (e) => zoomPara(Math.round(zoomAtual() * 2) / 2 + (e.originalEvent.shiftKey ? -1 : 1), e.containerPoint));

    // Botões + e − (e teclado)
    mapa.zoomIn = function (d) { zoomPara(zoomAtual() + (d || 1)); return this; };
    mapa.zoomOut = function (d) { zoomPara(zoomAtual() - (d || 1)); return this; };

    mapa.zoomSuave = zoomPara;
  };
})();

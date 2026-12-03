/* =====================================================================
   DESENHO DAS RUAS (feito pelo próprio site)
   Em vez de buscar "fotos" do mapa em outro site, o site traz o traçado das ruas
   de Vitória da Conquista no arquivo data/mapa-base.js e desenha tudo sozinho,
   nas cores do café. Vantagens: funciona em qualquer lugar (até sem internet),
   não depende de chave nem de conta, e fica com a cara do site.
   Dados: © colaboradores do OpenStreetMap (licença ODbL), via Overture Maps.
   ===================================================================== */
(function () {
  const CORES = {
    fundo: '#EFE6D6',
    verde: '#D9DFC3',
    agua: '#BCD0D2',
    riacho: '#A9C2C6',
    contorno: '#DCCBB2',
    rua: '#FFFBF4',
    secundaria: '#FBF1E0',
    principal: '#F2D9B3',
    contornoPrincipal: '#D2B084',
    trilha: '#C9B79E'
  };
  // Espessura de cada tipo de rua conforme o zoom (em pixels na tela).
  const LARGURA = {
    rua:        { 12: 0.35, 13: 0.6, 14: 1.1, 15: 2.2, 16: 4, 17: 7, 18: 11, 19: 16 },
    servico:    { 15: 1, 16: 2, 17: 4, 18: 7, 19: 12 },
    secundaria: { 12: 0.8, 13: 1.2, 14: 2, 15: 3.4, 16: 5.5, 17: 9, 18: 14, 19: 20 },
    principal:  { 12: 1.4, 13: 2, 14: 3, 15: 4.6, 16: 7, 17: 11, 18: 17, 19: 24 },
    trilha:     { 15: 0.8, 16: 1.2, 17: 1.6, 18: 2, 19: 2.5 },
    riacho:     { 13: 0.6, 14: 1, 15: 1.4, 16: 2, 17: 3, 18: 4, 19: 5 }
  };
  const largura = (tipo, z) => {
    const t = LARGURA[tipo]; if (!t) return 0;
    if (t[z] != null) return t[z];
    const zs = Object.keys(t).map(Number);
    return z > Math.max(...zs) ? t[Math.max(...zs)] : 0;
  };

  let promessa = null;
  function carregarDados() {
    if (window.MAPA_BASE) return Promise.resolve(window.MAPA_BASE);
    if (!promessa) {
      promessa = new Promise((ok, falha) => {
        const s = document.createElement('script');
        s.src = 'data/mapa-base.js';
        s.onload = () => (window.MAPA_BASE ? ok(window.MAPA_BASE) : falha(new Error('mapa vazio')));
        s.onerror = () => falha(new Error('Não foi possível carregar o desenho das ruas'));
        document.head.appendChild(s);
      });
    }
    return promessa;
  }

  // Converte os dados compactados em coordenadas "de mundo" (zoom 0, 256 px) e
  // separa em quadradinhos para achar rápido o que cai em cada pedaço da tela.
  const CELULA = 256 / 8192; // tamanho de um bloco do índice (equivale a um ladrilho do zoom 13)
  let preparado = null;
  function preparar(d) {
    if (preparado) return preparado;
    const camadas = {};
    for (const [nome, lista] of Object.entries(d.camadas)) {
      const feicoes = [];
      const indice = new Map();
      lista.forEach((cod, n) => {
        const pts = new Float64Array(cod.length);
        let x = 0, y = 0, minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
        for (let i = 0; i < cod.length; i += 2) {
          x += cod[i]; y += cod[i + 1];
          const lng = x / d.q, lat = y / d.q;
          const px = (lng + 180) / 360 * 256;
          const s = Math.sin(lat * Math.PI / 180);
          const py = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256;
          pts[i] = px; pts[i + 1] = py;
          if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py;
        }
        feicoes.push({ pts, minx, miny, maxx, maxy, idx: n });
        for (let cx = Math.floor(minx / CELULA); cx <= Math.floor(maxx / CELULA); cx++) {
          for (let cy = Math.floor(miny / CELULA); cy <= Math.floor(maxy / CELULA); cy++) {
            const k = cx + ':' + cy;
            if (!indice.has(k)) indice.set(k, []);
            indice.get(k).push(n);
          }
        }
      });
      camadas[nome] = { feicoes, indice };
    }
    preparado = camadas;
    return camadas;
  }

  function noQuadro(camada, x0, y0, x1, y1) {
    const vistos = new Set();
    const res = [];
    for (let cx = Math.floor(x0 / CELULA); cx <= Math.floor(x1 / CELULA); cx++) {
      for (let cy = Math.floor(y0 / CELULA); cy <= Math.floor(y1 / CELULA); cy++) {
        const l = camada.indice.get(cx + ':' + cy);
        if (!l) continue;
        for (const n of l) {
          if (vistos.has(n)) continue; vistos.add(n);
          const f = camada.feicoes[n];
          if (f.maxx < x0 || f.minx > x1 || f.maxy < y0 || f.miny > y1) continue;
          res.push(f);
        }
      }
    }
    return res;
  }

  // Os ladrilhos são desenhados aos poucos, alguns por quadro de animação,
  // para o celular nunca "engasgar" enquanto o mapa se mexe.
  const fila = [];
  let filaAgendada = false;
  function naFila(tarefa) {
    fila.push(tarefa);
    if (!filaAgendada) { filaAgendada = true; requestAnimationFrame(processarFila); }
  }
  function processarFila() {
    const inicio = performance.now();
    while (fila.length && performance.now() - inicio < 8) fila.shift()();
    if (fila.length) requestAnimationFrame(processarFila); else filaAgendada = false;
  }

  const CamadaBase = L.GridLayer.extend({
    options: { maxZoom: 19, minZoom: 11, updateWhenIdle: true, updateWhenZooming: false, keepBuffer: 3,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores do OpenStreetMap</a>' },

    createTile(coords, pronto) {
      const tam = this.getTileSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tela = document.createElement('canvas');
      tela.width = tam.x * dpr; tela.height = tam.y * dpr;
      carregarDados().then((d) => naFila(() => {
        if (!tela.isConnected && this._map && !this._tiles[this._tileCoordsToKey(coords)]) return pronto(null, tela); // ladrilho já saiu da tela
        const c = preparar(d);
        const ctx = tela.getContext('2d');
        ctx.scale(dpr, dpr);
        ctx.fillStyle = CORES.fundo; ctx.fillRect(0, 0, tam.x, tam.y);
        const z = coords.z, esc = Math.pow(2, z) * (tam.x / 256);
        const ox = coords.x * tam.x, oy = coords.y * tam.y;
        const folga = 40 / esc; // margem para linhas grossas na borda do ladrilho
        const x0 = ox / esc - folga, y0 = oy / esc - folga, x1 = (ox + tam.x) / esc + folga, y1 = (oy + tam.y) / esc + folga;
        const tracar = (f) => {
          const p = f.pts;
          ctx.moveTo(p[0] * esc - ox, p[1] * esc - oy);
          for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * esc - ox, p[i + 1] * esc - oy);
        };
        const preencher = (nome, cor) => {
          if (!c[nome]) return;
          ctx.beginPath(); noQuadro(c[nome], x0, y0, x1, y1).forEach((f) => { tracar(f); ctx.closePath(); });
          ctx.fillStyle = cor; ctx.fill();
        };
        const linhas = (nome, cor, w, tracejado) => {
          if (!c[nome] || w <= 0) return;
          ctx.beginPath(); noQuadro(c[nome], x0, y0, x1, y1).forEach(tracar);
          ctx.strokeStyle = cor; ctx.lineWidth = w; ctx.setLineDash(tracejado || []); ctx.stroke(); ctx.setLineDash([]);
        };
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        preencher('verde', CORES.verde);
        preencher('agua', CORES.agua);
        linhas('riacho', CORES.riacho, largura('riacho', z));
        // Primeiro os contornos, depois o miolo das ruas (dá o efeito de "calçada").
        const borda = z >= 15 ? 1.4 : 0;
        linhas('servico', CORES.contorno, largura('servico', z) + borda);
        linhas('rua', CORES.contorno, largura('rua', z) + borda);
        linhas('secundaria', CORES.contorno, largura('secundaria', z) + borda);
        linhas('principal', CORES.contornoPrincipal, largura('principal', z) + (z >= 14 ? 1.4 : 0));
        linhas('trilha', CORES.trilha, largura('trilha', z), [3, 3]);
        linhas('servico', CORES.rua, largura('servico', z));
        linhas('rua', z >= 14 ? CORES.rua : CORES.contorno, largura('rua', z));
        linhas('secundaria', z >= 14 ? CORES.secundaria : CORES.contorno, largura('secundaria', z));
        linhas('principal', CORES.principal, largura('principal', z));
        pronto(null, tela);
      })).catch((e) => pronto(e, tela));
      return tela;
    }
  });

  // ---------- Nomes das ruas ----------
  // Uma folha transparente por cima do mapa onde escrevemos os nomes, sempre de pé,
  // seguindo a direção da rua e sem um nome encavalar no outro.
  const ORDEM_NOMES = [['principal', 13.5], ['secundaria', 14.5], ['rua', 15.5], ['servico', 16.5]];
  const CamadaNomes = L.Layer.extend({
    onAdd(map) {
      this._map = map;
      if (!map.getPane('nomes')) {
        const p = map.createPane('nomes');
        p.style.zIndex = 350; p.style.pointerEvents = 'none';
      }
      this._tela = L.DomUtil.create('canvas', 'camada-nomes', map.getPane('nomes'));
      this._tela.setAttribute('aria-hidden', 'true');
      this._larguras = new Map();
      this._agendado = false;
      this._ev = {
        move: this._agendar, moveend: this._desenhar, zoomend: this._desenhar, resize: this._desenhar, viewreset: this._desenhar,
        // Durante o zoom os nomes acompanham o mapa (crescem/encolhem junto) e são
        // redesenhados nítidos quando o movimento termina.
        zoom: this._acompanharZoom,
        zoomanim: () => { this._tela.style.visibility = 'hidden'; }
      };
      map.on(this._ev, this);
      carregarDados().then(() => this._desenhar());
    },
    onRemove(map) { map.off(this._ev, this); L.DomUtil.remove(this._tela); },
    _acompanharZoom() {
      const map = this._map;
      if (this._zoom == null || !this._centro) return;
      const z = map.getZoom();
      const escala = map.getZoomScale(z, this._zoom);
      const meio = map.getSize().multiplyBy(0.5);
      const pos = meio.multiplyBy(-escala).add(map.project(this._centro, z)).subtract(map._getNewPixelOrigin(map.getCenter(), z));
      L.DomUtil.setTransform(this._tela, pos, escala);
    },
    _agendar() {
      if (this._zoom != null && Math.abs(this._map.getZoom() - this._zoom) > 1e-6) return; // zoom em andamento: só acompanha
      if (this._agendado) return;
      this._agendado = true;
      requestAnimationFrame(() => { this._agendado = false; this._desenhar(); });
    },
    _desenhar() {
      const map = this._map, d = window.MAPA_BASE;
      if (!map || !d || !d.nomeDe) return;
      const c = preparar(d);
      const tam = map.getSize(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tela = this._tela;
      if (tela.width !== tam.x * dpr || tela.height !== tam.y * dpr) {
        tela.width = tam.x * dpr; tela.height = tam.y * dpr;
        tela.style.width = tam.x + 'px'; tela.style.height = tam.y + 'px';
      }
      L.DomUtil.setPosition(tela, map.containerPointToLayerPoint([0, 0]));
      this._zoom = map.getZoom(); this._centro = map.getCenter();
      tela.style.visibility = 'visible';
      const ctx = tela.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, tam.x, tam.y);
      const z = map.getZoom();
      const esc = 256 * Math.pow(2, z) / 256 * (1); // pixels por unidade de "mundo" (zoom 0 = 256 px)
      const s = Math.pow(2, z);
      const origem = map.getPixelBounds().min; // pixel do canto superior esquerdo, no zoom atual
      const x0 = origem.x / s, y0 = origem.y / s, x1 = (origem.x + tam.x) / s, y1 = (origem.y + tam.y) / s;
      const tamFonte = z >= 17 ? 13 : 12;
      ctx.font = `600 ${tamFonte}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const caixas = [];
      const porNome = new Map();
      const largura = (texto) => {
        const k = tamFonte + texto;
        if (!this._larguras.has(k)) this._larguras.set(k, ctx.measureText(texto).width);
        return this._larguras.get(k);
      };
      const colide = (cx, cy, r) => caixas.some((b) => (b[0] - cx) ** 2 + (b[1] - cy) ** 2 < (b[2] + r) ** 2);
      for (const [nome, zMin] of ORDEM_NOMES) {
        if (z < zMin || !c[nome]) continue;
        const ids = d.nomeDe[nome];
        const camada = c[nome];
        const feicoes = noQuadro(camada, x0, y0, x1, y1);
        for (const f of feicoes) {
          if (f.idx == null) f.idx = camada.feicoes.indexOf(f);
          const n = ids[f.idx];
          if (n == null || n < 0) continue;
          const texto = d.nomes[n];
          const w = largura(texto);
          // procura o trecho reto mais comprido da rua dentro da tela
          const p = f.pts;
          let melhor = null, melhorL = 0;
          for (let i = 0; i < p.length - 2; i += 2) {
            const ax = p[i] * s - origem.x, ay = p[i + 1] * s - origem.y, bx = p[i + 2] * s - origem.x, by = p[i + 3] * s - origem.y;
            const L2 = Math.hypot(bx - ax, by - ay);
            if (L2 > melhorL) { melhorL = L2; melhor = [ax, ay, bx, by]; }
          }
          if (!melhor || melhorL < w + 14) continue;
          const cx = (melhor[0] + melhor[2]) / 2, cy = (melhor[1] + melhor[3]) / 2;
          if (cx < 0 || cy < 0 || cx > tam.x || cy > tam.y) continue;
          const raio = w / 2 + 4;
          if (colide(cx, cy, raio)) continue;
          const mesmos = porNome.get(n) || [];
          if (mesmos.some(([mx, my]) => Math.hypot(mx - cx, my - cy) < 260)) continue;
          let ang = Math.atan2(melhor[3] - melhor[1], melhor[2] - melhor[0]);
          if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
          // guarda o espaço ocupado (vários círculos ao longo do texto)
          const passos = Math.max(1, Math.ceil(w / 16));
          for (let k = 0; k <= passos; k++) {
            const t = k / passos - 0.5;
            caixas.push([cx + Math.cos(ang) * w * t, cy + Math.sin(ang) * w * t, 9]);
          }
          mesmos.push([cx, cy]); porNome.set(n, mesmos);
          ctx.save();
          ctx.translate(cx, cy); ctx.rotate(ang);
          ctx.strokeStyle = 'rgba(255,251,244,.95)'; ctx.lineWidth = 3.2; ctx.strokeText(texto, 0, 0);
          ctx.fillStyle = nome === 'principal' ? '#5A3E32' : '#6B5446'; ctx.fillText(texto, 0, 0);
          ctx.restore();
        }
      }
    }
  });
  window.criarCamadaNomes = () => new CamadaNomes();

  /** Devolve a camada de ruas certa conforme config.js ("embutido" ou um endereço de ladrilhos). */
  window.criarCamadaRuas = function () {
    const m = window.CONFIG.mapa;
    if (m.fonte === 'embutido') return new CamadaBase({ maxZoom: m.zoomMaximo });
    return L.tileLayer(m.url, { maxZoom: m.zoomMaximo, attribution: m.atribuicao, crossOrigin: true, updateWhenIdle: true, keepBuffer: 2 });
  };
  window.carregarMapaBase = carregarDados;
})();

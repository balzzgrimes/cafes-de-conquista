/* =====================================================================
   TRAJETO A PÉ PELAS RUAS
   O site já tem o desenho de todas as ruas da cidade (data/mapa-base.js).
   Aqui transformamos essas ruas numa "rede" de esquinas ligadas entre si e
   procuramos o caminho mais curto entre você e a cafeteria (algoritmo de Dijkstra,
   o mesmo princípio dos aplicativos de GPS). Funciona sem internet e sem conta.
   ===================================================================== */
(function () {
  const TIPOS = ['principal', 'secundaria', 'rua', 'servico', 'trilha'];
  let rede = null;

  function montarRede(d) {
    const idDe = new Map();
    const lat = [], lng = [], viz = [];
    const no = (x, y) => {
      const k = x * 4e7 + y; // chave única para a coordenada
      let id = idDe.get(k);
      if (id === undefined) { id = lat.length; idDe.set(k, id); lat.push(y / d.q); lng.push(x / d.q); viz.push([]); }
      return id;
    };
    const metros = (a, b) => {
      const kx = 111320 * Math.cos(lat[a] * Math.PI / 180);
      return Math.hypot((lng[a] - lng[b]) * kx, (lat[a] - lat[b]) * 110540);
    };
    TIPOS.forEach((t) => (d.camadas[t] || []).forEach((cod) => {
      let x = 0, y = 0, ant = -1;
      for (let i = 0; i < cod.length; i += 2) {
        x += cod[i]; y += cod[i + 1];
        const id = no(x, y);
        if (ant >= 0 && ant !== id) { const m = metros(ant, id); viz[ant].push(id, m); viz[id].push(ant, m); }
        ant = id;
      }
    }));
    // Marca o "pedaço" de cada esquina: só usamos a parte principal da cidade,
    // para nunca começar numa rua solta, sem ligação com as outras.
    const comp = new Int32Array(lat.length).fill(-1);
    let maior = -1, tamMaior = 0;
    for (let s = 0, c = 0; s < lat.length; s++) {
      if (comp[s] >= 0) continue;
      const pilha = [s]; comp[s] = c; let n = 0;
      while (pilha.length) { const u = pilha.pop(); n++; const v = viz[u]; for (let i = 0; i < v.length; i += 2) if (comp[v[i]] < 0) { comp[v[i]] = c; pilha.push(v[i]); } }
      if (n > tamMaior) { tamMaior = n; maior = c; }
      c++;
    }
    return { lat, lng, viz, comp, maior, metros };
  }

  function maisProximo(r, p) {
    const kx = Math.cos(p.lat * Math.PI / 180);
    let melhor = -1, dm = Infinity;
    for (let i = 0; i < r.lat.length; i++) {
      if (r.comp[i] !== r.maior) continue;
      const dx = (r.lng[i] - p.lng) * kx, dy = r.lat[i] - p.lat, d2 = dx * dx + dy * dy;
      if (d2 < dm) { dm = d2; melhor = i; }
    }
    return melhor;
  }

  // Fila de prioridade simples (heap binário)
  function Fila() { this.h = []; }
  Fila.prototype.por = function (no, custo) {
    const h = this.h; h.push([custo, no]); let i = h.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; }
  };
  Fila.prototype.tirar = function () {
    const h = this.h, topo = h[0], fim = h.pop();
    if (h.length) {
      h[0] = fim; let i = 0;
      for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < h.length && h[a][0] < h[m][0]) m = a; if (b < h.length && h[b][0] < h[m][0]) m = b; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; }
    }
    return topo;
  };

  /** Devolve { pontos: [[lat,lng],...], metros } do caminho a pé, ou null. */
  window.calcularRota = function (de, para) {
    const d = window.MAPA_BASE;
    if (!d) return null;
    if (!rede) rede = montarRede(d);
    const r = rede;
    const a = maisProximo(r, de), b = maisProximo(r, para);
    if (a < 0 || b < 0) return null;
    const dist = new Float64Array(r.lat.length).fill(Infinity), veio = new Int32Array(r.lat.length).fill(-1);
    // A*: usa a distância em linha reta até o destino para procurar primeiro na direção certa
    const kx = 111320 * Math.cos(r.lat[b] * Math.PI / 180);
    const falta = (i) => Math.hypot((r.lng[i] - r.lng[b]) * kx, (r.lat[i] - r.lat[b]) * 110540);
    const fila = new Fila();
    dist[a] = 0; fila.por(a, falta(a));
    while (fila.h.length) {
      const [, u] = fila.tirar();
      if (u === b) break;
      const v = r.viz[u];
      for (let i = 0; i < v.length; i += 2) {
        const w = v[i], nd = dist[u] + v[i + 1];
        if (nd < dist[w]) { dist[w] = nd; veio[w] = u; fila.por(w, nd + falta(w)); }
      }
    }
    if (!isFinite(dist[b])) return null;
    const pontos = [];
    for (let u = b; u >= 0; u = veio[u]) pontos.push([r.lat[u], r.lng[u]]);
    pontos.reverse();
    const ponta = (p, q) => Math.hypot((p.lng - q[1]) * kx, (p.lat - q[0]) * 110540);
    const metros = dist[b] + ponta(de, pontos[0]) + ponta(para, pontos[pontos.length - 1]);
    return { pontos: [[de.lat, de.lng], ...pontos, [para.lat, para.lng]], metros };
  };
})();

/* =====================================================================
   DADOS E FUNÇÕES COMPARTILHADAS
   Aqui o site decide DE ONDE vêm as cafeterias:
     - "modo local": do arquivo data/cafeterias.js (funciona sem internet de banco de dados)
     - "modo Supabase": do banco de dados, quando config.js estiver preenchido
   As outras páginas só pedem "me dê as cafeterias" e não precisam saber de onde vieram.
   ===================================================================== */
(function () {
  const CFG = window.CONFIG;
  const CHAVE_RASCUNHO = 'cafes-rascunho-admin';

  const temSupabase = () => Boolean(CFG.supabase && CFG.supabase.url && CFG.supabase.chavePublica);

  // Carrega a biblioteca do Supabase só quando ela for realmente necessária (economiza dados no celular).
  let promessaCliente = null;
  function clienteSupabase() {
    if (!temSupabase()) return Promise.resolve(null);
    if (!promessaCliente) {
      promessaCliente = new Promise((ok, falha) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
        s.onload = () => ok(window.supabase.createClient(CFG.supabase.url, CFG.supabase.chavePublica));
        s.onerror = () => falha(new Error('Não foi possível carregar o Supabase. Verifique a internet.'));
        document.head.appendChild(s);
      });
    }
    return promessaCliente;
  }

  // Converte uma linha do banco (nomes_com_underline) para o formato usado no site.
  function daLinhaDoBanco(l) {
    return {
      id: l.slug, uuid: l.id, nome: l.nome, categoria: l.categoria, cidade: l.cidade,
      endereco: l.endereco, bairro: l.bairro, lat: l.lat, lng: l.lng, precisao: l.precisao_coordenada,
      horario: l.horario_texto, horarioFonte: l.horario_fonte, telefone: l.telefone, instagram: l.instagram,
      site: l.site, preco: l.faixa_preco, descricao: l.descricao, tags: l.caracteristicas || [],
      fotos: l.fotos || [], cardapio: l.cardapio_url ? { url: l.cardapio_url } : null,
      fontes: l.fontes || [], confianca: l.confianca, aConferir: l.a_conferir, status: l.status,
      patrocinado: l.patrocinado, verificadoEm: l.verificado_em,
      nota: l.nota_media != null ? Number(l.nota_media) : null, totalAvaliacoes: l.total_avaliacoes || 0
    };
  }

  function lerRascunhoLocal() {
    try { const t = localStorage.getItem(CHAVE_RASCUNHO); return t ? JSON.parse(t) : null; } catch (e) { return null; }
  }

  /** Devolve TODAS as cafeterias (inclusive rascunhos) — usado pela administração. */
  async function todasCafeterias() {
    if (temSupabase()) {
      const sb = await clienteSupabase();
      const { data, error } = await sb.from('estabelecimentos_completos').select('*').order('nome');
      if (error) throw error;
      return data.map(daLinhaDoBanco);
    }
    const rascunho = lerRascunhoLocal();
    return JSON.parse(JSON.stringify(rascunho || window.DADOS_CAFETERIAS || []));
  }

  /** Devolve só as cafeterias publicadas, com coordenadas — usado pelo mapa e pelas páginas. */
  async function cafeteriasPublicas() {
    let lista;
    if (temSupabase()) {
      const sb = await clienteSupabase();
      const { data, error } = await sb.from('estabelecimentos_publicos').select('*')
        .eq('cidade', CFG.cidade.id).order('nome');
      if (error) throw error;
      lista = data.map(daLinhaDoBanco);
    } else {
      lista = await todasCafeterias();
    }
    return lista
      .filter((c) => c.status === 'publicado' && typeof c.lat === 'number' && typeof c.lng === 'number')
      .map((c) => Object.assign({ nota: null, totalAvaliacoes: 0 }, c));
  }

  /** Conta visualizações e cliques (para estatísticas futuras dos donos). Não faz nada no modo local. */
  async function registrarEvento(cafe, tipo) {
    if (!temSupabase() || !cafe.uuid) return;
    try {
      const sb = await clienteSupabase();
      await sb.rpc('registrar_evento', { p_estabelecimento: cafe.uuid, p_tipo: tipo });
    } catch (e) { /* estatística nunca deve atrapalhar o visitante */ }
  }

  // ---------- Pequenas ajudas de texto e HTML ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // "Café" e "cafe" viram a mesma coisa na busca.
  const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  function fotoPrincipal(cafe, largura) {
    const f = cafe.fotos && cafe.fotos[0];
    if (!f) return null;
    return f.miniatura && largura && largura <= 400 ? f.miniatura : f.url;
  }

  function textoPreco(p) {
    const f = window.FAIXAS_PRECO[p];
    return f ? f : null;
  }

  function htmlNota(cafe, completo) {
    if (cafe.nota == null || !cafe.totalAvaliacoes) return '';
    const n = cafe.nota.toFixed(1).replace('.', ',');
    const qtd = completo ? ` <span style="font-weight:400;color:var(--texto-suave)">(${cafe.totalAvaliacoes} ${cafe.totalAvaliacoes === 1 ? 'avaliação' : 'avaliações'})</span>` : '';
    return `<span class="nota" aria-label="Nota ${n} de 5"><span class="estrela" aria-hidden="true">★</span>${n}${qtd}</span>`;
  }

  function htmlPreco(cafe) {
    const f = textoPreco(cafe.preco);
    return f ? `<span aria-label="Preço: ${f.rotulo}" title="${f.rotulo}">${f.simbolo} · ${f.rotulo}</span>` : '';
  }

  const linkRota = (c) => `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`;
  const linkPagina = (c) => `cafeteria.html#${encodeURIComponent(c.id)}`;

  const SVG = {
    lupa: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    x: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    seta: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    setaDir: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
    rota: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l18-8-8 18-2-8z"/></svg>',
    compartilhar: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
    telefone: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
    alvo: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    filtro: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    xicara: '<svg viewBox="0 0 24 24" fill="none" stroke="#F5EFE6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3c-.8 1 .8 2 0 3M11 3c-.8 1 .8 2 0 3"/></svg>'
  };

  /** Cria o carrossel de fotos (deslizar com o dedo ou usar as setas). */
  function criarCarrossel(cafe, opcoes) {
    opcoes = opcoes || {};
    const fotos = cafe.fotos || [];
    const caixa = document.createElement('div');
    caixa.className = 'carrossel';
    if (!fotos.length) {
      caixa.innerHTML = `<div class="sem-foto" style="aspect-ratio:16/10"><img src="img/sem-foto.svg?v=12" alt="" width="400" height="240" style="width:100%;height:100%;object-fit:cover"><span>Ainda sem fotos desta cafeteria</span></div>`;
      return caixa;
    }
    caixa.setAttribute('role', 'region');
    caixa.setAttribute('aria-roledescription', 'carrossel');
    caixa.setAttribute('aria-label', `Fotos de ${cafe.nome}`);
    const trilho = document.createElement('div');
    trilho.className = 'carrossel-trilho';
    trilho.tabIndex = 0;
    trilho.innerHTML = fotos.map((f, i) => `
      <figure aria-label="Foto ${i + 1} de ${fotos.length}">
        <img src="${esc(f.url)}" ${f.srcset ? `srcset="${esc(f.srcset)}" sizes="${opcoes.sizes || '400px'}"` : ''}
             alt="${esc(f.legenda || `Foto de ${cafe.nome}`)}" loading="${i === 0 && opcoes.prioridade ? 'eager' : 'lazy'}" decoding="async" width="800" height="500">
        ${f.legenda ? `<figcaption>${esc(f.legenda)}${f.credito ? ' · ' + esc(f.credito) : ''}</figcaption>` : ''}
      </figure>`).join('');
    caixa.appendChild(trilho);
    if (fotos.length > 1) {
      const esq = document.createElement('button');
      const dir = document.createElement('button');
      const pontos = document.createElement('div');
      esq.className = 'carrossel-seta esq'; esq.innerHTML = SVG.seta; esq.setAttribute('aria-label', 'Foto anterior');
      dir.className = 'carrossel-seta dir'; dir.innerHTML = SVG.setaDir; dir.setAttribute('aria-label', 'Próxima foto');
      pontos.className = 'carrossel-pontos'; pontos.setAttribute('aria-hidden', 'true');
      caixa.append(esq, dir, pontos);
      const atual = () => Math.round(trilho.scrollLeft / trilho.clientWidth);
      const atualizar = () => {
        const i = atual();
        esq.disabled = i <= 0; dir.disabled = i >= fotos.length - 1;
        pontos.textContent = `${i + 1} / ${fotos.length}`;
      };
      const ir = (d) => trilho.scrollTo({ left: (atual() + d) * trilho.clientWidth });
      esq.onclick = () => ir(-1); dir.onclick = () => ir(1);
      trilho.addEventListener('scroll', () => requestAnimationFrame(atualizar), { passive: true });
      trilho.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); ir(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); ir(1); } });
      requestAnimationFrame(atualizar);
    }
    return caixa;
  }

  async function compartilhar(cafe, botao) {
    const url = new URL(linkPagina(cafe), location.href).href;
    const dados = { title: cafe.nome, text: `${cafe.nome} — ${cafe.bairro}, ${CFG.cidade.nome}`, url };
    try {
      if (navigator.share) { await navigator.share(dados); return; }
      await navigator.clipboard.writeText(url);
      const antes = botao.innerHTML;
      botao.textContent = 'Link copiado!';
      setTimeout(() => { botao.innerHTML = antes; }, 2200);
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      // Sem compartilhar nem copiar automático: mostra o link para a pessoa copiar.
      let caixa = botao.parentElement.querySelector('.link-manual');
      if (!caixa) {
        caixa = document.createElement('input');
        caixa.className = 'campo link-manual'; caixa.readOnly = true; caixa.setAttribute('aria-label', 'Link da cafeteria');
        caixa.style.marginTop = '8px';
        botao.parentElement.appendChild(caixa);
      }
      caixa.value = url; caixa.focus(); caixa.select();
    }
  }

  window.Cafes = {
    temSupabase, clienteSupabase, todasCafeterias, cafeteriasPublicas, registrarEvento, daLinhaDoBanco,
    esc, normalizar, fotoPrincipal, textoPreco, htmlNota, htmlPreco, linkRota, linkPagina,
    criarCarrossel, compartilhar, SVG, CHAVE_RASCUNHO
  };
})();

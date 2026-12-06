/* =====================================================================
   PÁGINA INICIAL: MAPA + BUSCA + FILTROS + LISTA
   Funciona como um "maestro": guarda o que a pessoa buscou e filtrou,
   decide quais cafeterias aparecem e manda o mapa e a lista se atualizarem juntos.
   ===================================================================== */
(function () {
  const { esc, normalizar, htmlNota, htmlPreco, linkRota, linkPagina, SVG } = window.Cafes;
  const CFG = window.CONFIG;
  const $ = (id) => document.getElementById(id);
  const temMouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const ehCelular = () => window.matchMedia('(max-width: 760px)').matches;

  document.body.classList.add('pagina-mapa');
  document.querySelectorAll('[data-svg]').forEach((el) => { el.innerHTML = SVG[el.dataset.svg]; });
  document.querySelectorAll('[data-nome-site]').forEach((el) => { el.textContent = CFG.nomeSite; });

  // ---------- Estado: o que a pessoa escolheu ----------
  const estado = {
    termo: '',
    bairros: new Set(),
    precos: new Set(),
    tags: new Set(),
    notaMin: 0,
    ordem: 'nome',
    selecionada: null,
    posicao: null
  };
  let todas = [];
  const marcadores = new Map(); // id da cafeteria -> alfinete no mapa

  // ---------- Mapa ----------
  // Zoom contínuo (sem degraus) e sem "quicar" nos limites. O deslizar suave fica em js/zoom-suave.js.
  const mapa = L.map('mapa', {
    zoomControl: false, zoomSnap: 0, zoomDelta: 1,
    inertia: true, inertiaDeceleration: 2500, bounceAtZoomLimits: false, minZoom: 12, maxZoom: CFG.mapa.zoomMaximo
  }).setView(CFG.cidade.centro, CFG.cidade.zoom);
  if (window.ativarZoomSuave) window.ativarZoomSuave(mapa);
  L.control.zoom({ position: 'topright', zoomInTitle: 'Aproximar', zoomOutTitle: 'Afastar' }).addTo(mapa);
  const camadaRuas = window.criarCamadaRuas().addTo(mapa);
  if (CFG.mapa.fonte !== 'embutido') mapa.getContainer().classList.add('mapa-externo');
  let avisoRuas = false;
  camadaRuas.on('tileerror', () => {
    if (avisoRuas) return; avisoRuas = true;
    mostrarAviso('O desenho das ruas não carregou. Os alfinetes continuam no lugar certo; tente recarregar a página.');
  });
  if (window.criarCamadaNomes) window.criarCamadaNomes().addTo(mapa);
  mapa.attributionControl.setPrefix('<a href="https://leafletjs.com" title="Biblioteca de mapas">Leaflet</a>');

  // Cada cafeteria tem seu próprio alfinete, sempre separado (sem agrupar nem numerar).
  const grupo = L.layerGroup().addTo(mapa);

  // Teclado: Enter ou espaço num alfinete (ou num grupo) funciona como um clique.
  mapa.getContainer().addEventListener('keydown', (e) => {
    const icone = e.target.closest && e.target.closest('.leaflet-marker-icon');
    if (icone && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); icone.click(); }
  });

  function iconePino(cafe) {
    const incerto = cafe.precisao === 'incerta';
    return L.divIcon({
      className: 'pino' + (incerto ? ' incerto' : ''),
      iconSize: [40, 52], iconAnchor: [20, 51], tooltipAnchor: [0, -48], popupAnchor: [0, -48],
      html: `<svg viewBox="0 0 40 52" aria-hidden="true"><path class="pino-corpo" fill="#35251F" stroke="#F5EFE6" stroke-width="2" d="M20 1C9.5 1 1 9.4 1 19.6 1 33 20 51 20 51s19-18 19-31.4C39 9.4 30.5 1 20 1z"/><svg x="9" y="5" width="22" height="26" viewBox="114 90 372 436"><g fill="none" stroke="#F5EFE6" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"><path d="M262 104 H352 C326 146 300 190 306 232 C310 258 322 272 312 290"/><path d="M196 132 H282 C258 168 236 204 246 244 C252 266 266 276 262 292"/><ellipse cx="290" cy="332" rx="132" ry="22"/><path d="M158 332 C158 430 214 474 290 474 C366 474 422 430 422 332"/><path d="M420.8 356.0 C464.8 346.0 482.8 380.0 470.8 396.0 C460.8 420.0 415.6 424.0 397.6 424.0"/><path d="M128 462 C190 520 390 520 452 462"/></g><g fill="#F5EFE6" transform="translate(209.9 431.8) scale(0.034408602150537634 -0.034408602150537634)"><path transform="translate(0 0)" d="M60 598Q60 771 140.0 915.5Q220 1060 363.0 1145.0Q506 1230 686 1230Q804 1230 907.5 1195.0Q1011 1160 1093 1096Q1110 1082 1110 1066Q1110 1054 1101 1040L974 859Q961 840 944 840Q933 840 918 850Q867 885 816.0 903.0Q765 921 699 921Q618 921 549.0 879.0Q480 837 439.0 763.5Q398 690 398 598Q398 508 439.5 435.0Q481 362 550.5 320.5Q620 279 700 279Q765 279 816.5 296.5Q868 314 918 349Q933 359 944 359Q961 359 974 340L1101 159Q1111 145 1111 132Q1111 119 1099 108Q1016 42 911.0 6.0Q806 -30 684 -30Q506 -30 363.5 54.5Q221 139 140.5 283.0Q60 427 60 598Z"/><path transform="translate(1183 0)" d="M1079 1210H1271Q1311 1210 1311 1170V40Q1311 0 1271 0H1072Q1039 0 1026 31L1001 91Q876 -26 687 -26Q516 -26 372.0 58.5Q228 143 144.0 287.5Q60 432 60 604Q60 775 144.5 918.5Q229 1062 373.0 1146.0Q517 1230 687 1230Q878 1230 1004 1111L1033 1179Q1046 1210 1079 1210ZM992 599Q992 686 953.0 755.5Q914 825 846.0 865.0Q778 905 695 905Q612 905 544.5 865.5Q477 826 438.5 756.0Q400 686 400 599Q400 512 438.0 444.0Q476 376 542.5 337.5Q609 299 693 299Q776 299 844.5 337.5Q913 376 952.5 444.5Q992 513 992 599Z"/><path transform="translate(2634 0)" d="M448 0H188Q148 0 148 40V895H50Q10 895 10 935V1170Q10 1210 50 1210H148V1290Q148 1417 196.0 1494.5Q244 1572 344.5 1607.5Q445 1643 605 1643H650Q690 1643 690 1603V1405Q690 1366 656 1366H623Q549 1366 518.0 1337.0Q487 1308 487 1247V1210H653Q693 1210 693 1170V935Q693 895 653 895H488V40Q488 0 448 0Z"/><path transform="translate(3327 0)" d="M60 598Q60 770 136.5 914.5Q213 1059 350.0 1144.5Q487 1230 661 1230Q849 1230 987.0 1149.0Q1125 1068 1197.5 925.0Q1270 782 1270 600Q1270 560 1266 521Q1262 484 1224 484H409Q442 384 522.0 328.0Q602 272 704 272Q769 272 821.5 290.5Q874 309 924 344Q937 354 950 354Q966 354 979 336L1102 161Q1111 148 1111 136Q1111 119 1095 106Q1012 41 909.5 5.5Q807 -30 690 -30Q509 -30 365.0 55.0Q221 140 140.5 284.0Q60 428 60 598ZM672 939Q576 939 505.5 885.0Q435 831 406 734H934Q906 833 838.0 886.0Q770 939 672 939ZM904 1588Q904 1576 893 1562L732 1355Q713 1331 682 1331H528Q511 1331 501.5 1338.5Q492 1346 492 1359Q492 1367 497 1379L592 1581Q605 1612 640 1612H868Q885 1612 894.5 1605.5Q904 1599 904 1588Z"/></g></svg></svg>`
    });
  }

  function htmlPrevia(cafe) {
    const foto = window.Cafes.fotoPrincipal(cafe, 240);
    const info = [htmlNota(cafe, true), htmlPreco(cafe), esc(cafe.bairro)].filter(Boolean).join(' · ');
    return `<div class="previa-anim"><div class="previa-foto">${foto ? `<img src="${esc(foto)}" alt="" loading="lazy">` : '<img src="img/sem-foto.svg" alt="">'}</div>
      <div class="previa-corpo"><strong>${esc(cafe.nome)}</strong>
      <div class="item-info">${info}</div>
      <span class="previa-mais">Clique para ver fotos e detalhes →</span></div></div>`;
  }

  // Quando duas cafeterias têm exatamente a mesma coordenada (ex.: mesmo shopping),
  // os alfinetes ficam lado a lado, a poucos metros, para os dois aparecerem.
  function posicaoNoMapa() {
    const iguais = new Map();
    todas.forEach((c) => {
      const k = c.lat.toFixed(5) + ',' + c.lng.toFixed(5);
      if (!iguais.has(k)) iguais.set(k, []);
      iguais.get(k).push(c);
    });
    iguais.forEach((lista) => lista.forEach((c, i) => {
      if (lista.length === 1) { c._pos = [c.lat, c.lng]; return; }
      const ang = (2 * Math.PI * i) / lista.length - Math.PI / 2, raio = 0.00022; // cerca de 25 metros
      c._pos = [c.lat + Math.sin(ang) * raio, c.lng + Math.cos(ang) * raio];
    }));
  }

  function criarMarcadores() {
    posicaoNoMapa();
    todas.forEach((cafe) => {
      const m = L.marker(cafe._pos, {
        icon: iconePino(cafe), title: temMouse ? '' : cafe.nome, alt: cafe.nome, keyboard: true, riseOnHover: true
      });
      // com mouse, o cartãozinho já mostra o nome; o leitor de tela continua ouvindo o nome
      m.on('add', () => { if (m._icon) m._icon.setAttribute('aria-label', cafe.nome); });
      m.on('click', () => selecionar(cafe, { mover: false }));
      if (temMouse) m.bindTooltip(() => htmlPrevia(cafe), { direction: 'top', className: 'previa', opacity: 1 });
      // Ao clicar, o cartãozinho fica "preso" no alfinete até clicar em outra coisa.
      if (temMouse) {
        m.bindPopup(() => `<a class="previa-link" href="${linkPagina(cafe)}">${htmlPrevia(cafe)}</a>`, {
          className: 'previa previa-fixa', closeButton: false, autoPan: true, autoPanPadding: [40, 40],
          maxWidth: 240, minWidth: 240, offset: [0, -4]
        });
        m.off('click', m._openPopup, m); // quem abre é a função selecionar (lá embaixo)
        m.on('popupopen', () => { m.closeTooltip(); m.unbindTooltip(); });
        m.on('popupclose', () => {
          m.bindTooltip(() => htmlPrevia(cafe), { direction: 'top', className: 'previa', opacity: 1 });
          if (m._icon && !(estado.selecionada && estado.selecionada.id === cafe.id)) m._icon.classList.remove('ativo');
        });
      }
      marcadores.set(cafe.id, m);
    });
  }

  // ---------- Filtros ----------
  const opcaoTag = (id) => window.CARACTERISTICAS.find((t) => t.id === id);

  function passa(cafe, ignorar) {
    if (estado.termo) {
      const alvo = normalizar([cafe.nome, cafe.bairro, cafe.endereco, (cafe.tags || []).map((t) => (opcaoTag(t) || {}).rotulo).join(' ')].join(' '));
      if (!estado.termo.split(/\s+/).every((p) => alvo.includes(p))) return false;
    }
    if (ignorar !== 'bairro' && estado.bairros.size && !estado.bairros.has(cafe.bairro)) return false;
    if (ignorar !== 'preco' && estado.precos.size && !estado.precos.has(String(cafe.preco))) return false;
    if (ignorar !== 'nota' && estado.notaMin && !(cafe.nota >= estado.notaMin && cafe.totalAvaliacoes > 0)) return false;
    if (ignorar !== 'tags') for (const t of estado.tags) if (!(cafe.tags || []).includes(t)) return false;
    return true;
  }

  function distanciaKm(a, b) {
    const r = Math.PI / 180, R = 6371;
    const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function resultados() {
    const lista = todas.filter((c) => passa(c));
    if (estado.posicao) lista.forEach((c) => { c._dist = distanciaKm(estado.posicao, c); });
    lista.sort((a, b) => {
      if (estado.ordem === 'nota') return (b.nota || 0) - (a.nota || 0) || (b.totalAvaliacoes - a.totalAvaliacoes) || a.nome.localeCompare(b.nome);
      if (estado.ordem === 'perto' && estado.posicao) return a._dist - b._dist;
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });
    return lista;
  }

  const qtdFiltros = () => estado.bairros.size + estado.precos.size + estado.tags.size + (estado.notaMin ? 1 : 0);

  function contarOpcoes() {
    const contar = (fn) => todas.filter(fn).length;
    return {
      bemAvaliadas: contar((c) => c.nota >= 4 && c.totalAvaliacoes > 0),
      tag: (id) => contar((c) => (c.tags || []).includes(id)),
      preco: (p) => contar((c) => String(c.preco) === String(p)),
      bairro: (b) => contar((c) => c.bairro === b),
      nota: (n) => contar((c) => c.nota >= n && c.totalAvaliacoes > 0)
    };
  }

  // Pílulas rápidas: só mostramos atalhos que realmente têm dados por trás.
  function desenharChips() {
    const k = contarOpcoes();
    const chips = [];
    chips.push(`<button type="button" class="chip" id="abrir-filtros" aria-expanded="${!$('filtros-extra').hidden}" aria-controls="filtros-extra">${SVG.filtro}Filtros${qtdFiltros() ? ` <span class="contador">${qtdFiltros()}</span>` : ''}</button>`);
    if (k.bemAvaliadas) chips.push(`<button type="button" class="chip" data-nota="4" aria-pressed="${estado.notaMin === 4}"><span class="marcador-ativo">✓</span>★ Bem avaliadas</button>`);
    ['estudar-trabalhar', 'encontros'].forEach((id) => {
      if (k.tag(id)) chips.push(`<button type="button" class="chip" data-tag="${id}" aria-pressed="${estado.tags.has(id)}"><span class="marcador-ativo">✓</span>${esc(opcaoTag(id).curto)}</button>`);
    });
    $('chips').innerHTML = chips.join('');
  }

  function desenharPainelFiltros() {
    const k = contarOpcoes();
    const caixa = (nome, valor, rotulo, n, marcado, tipo) => `
      <label class="opcao"><input type="${tipo || 'checkbox'}" name="${nome}" value="${esc(valor)}" ${marcado ? 'checked' : ''}>
      <span>${esc(rotulo)}${n != null ? ` <small>(${n})</small>` : ''}</span></label>`;
    // Um grupo só aparece se pelo menos uma opção tiver dados (nada de botões que não levam a lugar nenhum).
    const faltando = [];
    const grupo = (titulo, itens) => {
      const vivos = itens.filter((i) => i.n > 0 || i.marcado);
      if (!vivos.length) { faltando.push(titulo.toLowerCase()); return ''; }
      return `<div class="filtro-grupo"><h3>${esc(titulo)}</h3><div class="opcoes">${vivos.map((i) => caixa(i.nome, i.valor, i.rotulo, i.semContagem ? null : i.n, i.marcado, i.tipo)).join('')}</div></div>`;
    };
    const temNotas = k.nota(0.1) > 0;
    const ordem = [{ nome: 'ordem', valor: 'nome', rotulo: 'Nome (A–Z)', n: 1, semContagem: true, marcado: estado.ordem === 'nome', tipo: 'radio' }];
    if (temNotas) ordem.push({ nome: 'ordem', valor: 'nota', rotulo: 'Mais bem avaliadas', n: 1, semContagem: true, marcado: estado.ordem === 'nota', tipo: 'radio' });
    if (estado.posicao) ordem.push({ nome: 'ordem', valor: 'perto', rotulo: 'Mais perto de mim', n: 1, semContagem: true, marcado: estado.ordem === 'perto', tipo: 'radio' });
    const bairros = [...new Set(todas.map((c) => c.bairro))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    let html = ordem.length > 1 ? grupo('Ordenar', ordem) : '';
    html += temNotas ? grupo('Nota mínima', [[0, 'Qualquer nota'], [3, '★ 3 ou mais'], [4, '★ 4 ou mais'], [4.5, '★ 4,5 ou mais']].map(([n, r]) => ({ nome: 'nota', valor: n, rotulo: r, n: n ? k.nota(n) : todas.length, semContagem: !n, marcado: estado.notaMin === n, tipo: 'radio' }))) : (faltando.push('notas'), '');
    html += grupo('Preço', Object.entries(window.FAIXAS_PRECO).map(([p, f]) => ({ nome: 'preco', valor: p, rotulo: `${f.simbolo} ${f.rotulo}`, n: k.preco(p), marcado: estado.precos.has(p) })));
    Object.entries(window.GRUPOS_CARACTERISTICAS).forEach(([g, titulo]) => {
      html += grupo(titulo, window.CARACTERISTICAS.filter((t) => t.grupo === g).map((t) => ({ nome: 'tag', valor: t.id, rotulo: t.curto, n: k.tag(t.id), marcado: estado.tags.has(t.id) })));
    });
    html += grupo('Bairro', bairros.map((b) => ({ nome: 'bairro', valor: b, rotulo: b, n: k.bairro(b), marcado: estado.bairros.has(b) })));
    if (faltando.length) html += `<p class="filtros-nota">Ainda estamos levantando ${faltando.join(', ').replace(/, ([^,]*)$/, ' e $1')} das cafeterias. Esses filtros aparecem aqui sozinhos assim que os dados forem cadastrados.</p>`;
    html += `<div class="filtros-rodape">
        <button type="button" class="botao-texto" data-acao="limpar">Limpar filtros</button>
        <button type="button" class="botao botao-principal botao-pequeno" data-acao="fechar">Ver resultados</button>
      </div>`;
    $('filtros-extra').innerHTML = html;
  }

  // ---------- Lista e mapa ----------
  function atualizar(opcoes) {
    opcoes = opcoes || {};
    const lista = resultados();
    const n = lista.length;
    $('contagem').textContent = n === todas.length && !estado.termo && !qtdFiltros()
      ? `${n} cafeterias no mapa`
      : `${n} ${n === 1 ? 'cafeteria encontrada' : 'cafeterias encontradas'}`;
    $('folha-alca-texto').textContent = $('folha').dataset.estado === 'cheia' ? 'Ver mapa' : `Ver lista (${n})`;
    $('vazio').hidden = n > 0;
    $('lista').innerHTML = lista.map((c) => {
      const foto = window.Cafes.fotoPrincipal(c, 128);
      const info = [htmlNota(c), htmlPreco(c), esc(c.bairro), c._dist != null && estado.posicao ? `${c._dist.toFixed(1).replace('.', ',')} km` : '', c.patrocinado ? '<span class="selo selo-patrocinado">Patrocinado</span>' : ''].filter(Boolean).join(' · ');
      return `<li><button type="button" class="item${estado.selecionada && estado.selecionada.id === c.id ? ' destaque' : ''}" data-id="${esc(c.id)}">
        <img src="${foto ? esc(foto) : 'img/sem-foto.svg'}" alt="" loading="lazy" width="64" height="64">
        <span><span class="item-nome">${esc(c.nome)}</span><span class="item-info">${info}</span></span></button></li>`;
    }).join('');

    // Alfinetes: tira todos e coloca só os que passaram no filtro (rápido, mesmo com centenas).
    grupo.clearLayers();
    lista.forEach((c) => grupo.addLayer(marcadores.get(c.id)));
    if (opcoes.enquadrar && n) enquadrar(lista);
    desenharChips();
    if (!$('filtros-extra').hidden) desenharPainelFiltros();
  }

  // No computador, o painel da esquerda fica POR CIMA do mapa. Quando aberto,
  // descontamos a largura dele para centralizar as coisas na parte que aparece.
  const margemEsquerda = () => (!ehCelular() && !document.body.classList.contains('painel-fechado') ? $('painel').getBoundingClientRect().width : 0);
  function enquadrar(lista) {
    const limites = L.latLngBounds(lista.map((c) => [c.lat, c.lng]));
    const cel = ehCelular();
    mapa.fitBounds(limites, {
      paddingTopLeft: [40 + margemEsquerda(), cel ? 140 : 40],
      paddingBottomRight: [40, cel ? 150 : 40],
      maxZoom: 16, animate: !reduzirMovimento()
    });
  }

  // No celular, parte do mapa fica atrás da busca (em cima) e do painel (embaixo).
  // Esta função põe a cafeteria no meio da parte que realmente aparece.
  function alturaVisivel() {
    const tam = mapa.getSize();
    if (!ehCelular()) return tam.y / 2;
    const topo = document.querySelector('.topo').getBoundingClientRect().bottom;
    const fundo = window.innerHeight * 0.44; // o painel "meia altura" mostra 56% da tela
    return (topo + fundo) / 2;
  }
  // Voa suavemente até o ponto, deixando-o no meio da parte do mapa que aparece.
  function voarPara(latlng, zoom) {
    const tam = mapa.getSize();
    const z = zoom == null ? mapa.getZoom() : zoom;
    const p = mapa.project(latlng, z).subtract([margemEsquerda() / 2, alturaVisivel() - tam.y / 2]);
    const centro = mapa.unproject(p, z);
    if (reduzirMovimento()) mapa.setView(centro, z, { animate: false });
    else mapa.flyTo(centro, z, { duration: 0.7, easeLinearity: 0.3 });
  }
  function centralizarVisivel(latlng) { voarPara(latlng); }

  const reduzirMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Cafeteria escolhida ----------
  function selecionar(cafe, opcoes) {
    opcoes = opcoes || {};
    const anterior = estado.selecionada && marcadores.get(estado.selecionada.id);
    if (anterior && anterior._icon) anterior._icon.classList.remove('ativo');
    estado.selecionada = cafe;
    const m = marcadores.get(cafe.id);
    const marcar = () => { if (m._icon) m._icon.classList.add('ativo'); };
    if (temMouse) {
      if (opcoes.mover !== false) mapa.once('moveend', () => { if (estado.selecionada === cafe) m.openPopup(); });
      else m.openPopup();
    }
    if (opcoes.mover !== false) {
      voarPara(cafe._pos, Math.max(mapa.getZoom(), 15.5));
      mapa.once('moveend', marcar);
      marcar();
    } else marcar();

    const cartao = $('cartao');
    const info = [htmlNota(cafe, true), htmlPreco(cafe)].filter(Boolean).join(' · ');
    cartao.innerHTML = `
      <div class="cartao-topo"><button type="button" class="voltar" data-acao="fechar-cartao">${SVG.seta} Voltar à lista</button>
      ${cafe.patrocinado ? '<span class="selo selo-patrocinado">Patrocinado</span>' : ''}</div>
      <div class="cartao-fotos"></div>
      <div class="cartao-corpo">
        <h2>${esc(cafe.nome)}</h2>
        ${info ? `<div class="cartao-linha">${info}</div>` : '<div class="cartao-linha">Ainda sem avaliações</div>'}
        <div class="cartao-linha">${esc(cafe.endereco)} · ${esc(cafe.bairro)}</div>
        ${cafe.precisao === 'incerta' ? '<div class="cartao-linha"><span class="selo">Localização a confirmar</span></div>' : ''}
        <div class="cartao-acoes">
          <a class="botao botao-principal" href="${linkPagina(cafe)}">Ver detalhes</a>
          <a class="botao" href="${linkRota(cafe)}" target="_blank" rel="noopener" data-evento="clique_rota">${SVG.rota}Como chegar</a>
        </div>
      </div>`;
    cartao.querySelector('.cartao-fotos').appendChild(window.Cafes.criarCarrossel(cafe, { prioridade: true, sizes: `${Math.min(window.innerWidth, 400)}px` }));
    cartao.querySelector('[data-evento]').addEventListener('click', () => window.Cafes.registrarEvento(cafe, 'clique_rota'));
    cartao.hidden = false;
    document.querySelectorAll('.item.destaque').forEach((el) => el.classList.remove('destaque'));
    const item = document.querySelector(`.item[data-id="${CSS.escape(cafe.id)}"]`);
    if (item) item.classList.add('destaque');
    $('folha-conteudo').scrollTop = 0;
    if (ehCelular()) definirFolha('meia');
    history.replaceState(null, '', '#' + encodeURIComponent(cafe.id));
    window.Cafes.registrarEvento(cafe, 'visualizacao_cartao');
    if (opcoes.focar) cartao.querySelector('h2').setAttribute('tabindex', '-1'), cartao.querySelector('h2').focus();
  }

  function fecharCartaoSemMover() {
    mapa.closePopup();
    const m = estado.selecionada && marcadores.get(estado.selecionada.id);
    if (m && m._icon) m._icon.classList.remove('ativo');
    estado.selecionada = null;
    $('cartao').hidden = true;
  }

  function fecharCartao() {
    mapa.closePopup();
    const m = estado.selecionada && marcadores.get(estado.selecionada.id);
    if (m && m._icon) m._icon.classList.remove('ativo');
    estado.selecionada = null;
    $('cartao').hidden = true;
    $('cartao').innerHTML = '';
    document.querySelectorAll('.item.destaque').forEach((el) => el.classList.remove('destaque'));
    history.replaceState(null, '', location.pathname + location.search);
    if (ehCelular()) definirFolha('baixa');
  }

  // ---------- Painel deslizante do celular ----------
  function definirFolha(est) {
    const folha = $('folha');
    folha.dataset.estado = est;
    folha.style.removeProperty('--folha-visivel');
    $('folha-alca').setAttribute('aria-expanded', String(est !== 'baixa'));
    document.body.classList.toggle('folha-alta', est === 'cheia');
    $('folha-alca-texto').textContent = est === 'cheia' ? 'Ver mapa' : `Ver lista (${resultados().length})`;
  }

  (function arrastarFolha() {
    const folha = $('folha'), alca = $('folha-alca');
    let inicioY = null, alturaInicial = 0, moveu = false;
    alca.addEventListener('pointerdown', (e) => {
      if (!ehCelular()) return;
      inicioY = e.clientY; moveu = false;
      alturaInicial = window.innerHeight - folha.getBoundingClientRect().top;
      alca.setPointerCapture(e.pointerId);
    });
    alca.addEventListener('pointermove', (e) => {
      if (inicioY == null) return;
      const d = inicioY - e.clientY;
      if (Math.abs(d) > 6) moveu = true;
      if (!moveu) return;
      folha.classList.add('arrastando');
      const h = Math.max(90, Math.min(window.innerHeight * 0.86, alturaInicial + d));
      folha.style.setProperty('--folha-visivel', h + 'px');
    });
    const soltar = () => {
      if (inicioY == null) return;
      inicioY = null;
      folha.classList.remove('arrastando');
      if (!moveu) return;
      const h = window.innerHeight - folha.getBoundingClientRect().top;
      const vh = window.innerHeight;
      definirFolha(h > vh * 0.7 ? 'cheia' : h > vh * 0.3 ? 'meia' : 'baixa');
    };
    alca.addEventListener('pointerup', soltar);
    alca.addEventListener('pointercancel', soltar);
    alca.addEventListener('click', () => {
      if (moveu) { moveu = false; return; }
      definirFolha(folha.dataset.estado === 'cheia' ? 'baixa' : 'cheia');
    });
  })();

  // ---------- Avisos ----------
  function mostrarAviso(texto, erro) {
    let el = document.getElementById('aviso-geral');
    if (!el) {
      el = document.createElement('p');
      el.id = 'aviso-geral';
      el.setAttribute('role', 'status');
      $('lista').before(el);
    }
    el.className = 'aviso' + (erro ? ' aviso-erro' : '');
    el.textContent = texto;
  }

  // ---------- Eventos ----------
  let espera;
  $('busca').addEventListener('input', (e) => {
    $('limpar-busca').hidden = !e.target.value;
    clearTimeout(espera);
    espera = setTimeout(() => {
      estado.termo = normalizar(e.target.value);
      atualizar({ enquadrar: true });
    }, 120);
  });
  $('busca').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const primeiro = resultados()[0];
      if (primeiro) { selecionar(primeiro, { focar: false }); e.target.blur(); }
    }
  });
  $('limpar-busca').addEventListener('click', () => {
    $('busca').value = ''; $('limpar-busca').hidden = true; estado.termo = '';
    atualizar({ enquadrar: true }); $('busca').focus();
  });

  $('chips').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'abrir-filtros') {
      const painel = $('filtros-extra');
      painel.hidden = !painel.hidden;
      if (!painel.hidden) { desenharPainelFiltros(); if (ehCelular()) definirFolha('baixa'); }
      desenharChips();
      return;
    }
    if (b.dataset.tag) estado.tags.has(b.dataset.tag) ? estado.tags.delete(b.dataset.tag) : estado.tags.add(b.dataset.tag);
    if (b.dataset.bairro) estado.bairros.has(b.dataset.bairro) ? estado.bairros.delete(b.dataset.bairro) : estado.bairros.add(b.dataset.bairro);
    if (b.dataset.nota) estado.notaMin = estado.notaMin ? 0 : Number(b.dataset.nota);
    const foco = b.dataset.tag || b.dataset.bairro || b.dataset.nota;
    atualizar({ enquadrar: true });
    const igual = [...$('chips').querySelectorAll('button')].find((x) => (x.dataset.tag || x.dataset.bairro || x.dataset.nota) === foco);
    if (igual) igual.focus();
  });

  $('filtros-extra').addEventListener('change', (e) => {
    const i = e.target;
    const conj = { tag: estado.tags, bairro: estado.bairros, preco: estado.precos }[i.name];
    if (conj) i.checked ? conj.add(i.value) : conj.delete(i.value);
    if (i.name === 'nota') estado.notaMin = Number(i.value);
    if (i.name === 'ordem') estado.ordem = i.value;
    const nome = i.name, valor = i.value;
    atualizar({ enquadrar: nome !== 'ordem' });
    const igual = $('filtros-extra').querySelector(`input[name="${nome}"][value="${CSS.escape(valor)}"]`);
    if (igual) igual.focus();
  });
  $('filtros-extra').addEventListener('click', (e) => {
    const a = e.target.closest('[data-acao]');
    if (!a) return;
    if (a.dataset.acao === 'limpar') limparFiltros();
    if (a.dataset.acao === 'fechar') { $('filtros-extra').hidden = true; desenharChips(); $('abrir-filtros').focus(); if (ehCelular()) definirFolha('meia'); }
  });

  function limparFiltros() {
    estado.bairros.clear(); estado.precos.clear(); estado.tags.clear(); estado.notaMin = 0;
    atualizar({ enquadrar: true });
  }
  $('limpar-tudo').addEventListener('click', () => {
    $('busca').value = ''; $('limpar-busca').hidden = true; estado.termo = '';
    limparFiltros();
  });

  $('lista').addEventListener('click', (e) => {
    const b = e.target.closest('.item');
    if (!b) return;
    const cafe = todas.find((c) => c.id === b.dataset.id);
    if (cafe) selecionar(cafe, { focar: e.detail === 0 }); // foco no título só para quem usa teclado
  });
  $('cartao').addEventListener('click', (e) => {
    if (e.target.closest('[data-acao="fechar-cartao"]')) fecharCartao();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('filtros-extra').hidden) { $('filtros-extra').hidden = true; desenharChips(); return; }
    if (estado.selecionada) fecharCartao();
  });
  mapa.on('click', () => { if (ehCelular() && $('folha').dataset.estado === 'cheia') definirFolha('baixa'); });

  // ---------- "Perto de mim": radar que acha a cafeteria mais próxima ----------
  let pontoUsuario = null, linhaAteCafe = null;
  function iconeVoce(radar) {
    return L.divIcon({
      className: 'voce' + (radar ? ' radar' : ''), iconSize: [240, 240], iconAnchor: [120, 120],
      html: '<span class="radar-varredura"></span><span class="radar-onda"></span><span class="radar-onda o2"></span><span class="radar-onda o3"></span><span class="voce-ponto"></span>'
    });
  }

  function procurarAPartirDe(latlng) {
    const pos = { lat: latlng.lat, lng: latlng.lng };
    estado.posicao = pos;
    estado.ordem = 'perto';
    if (linhaAteCafe) { linhaAteCafe.remove(); linhaAteCafe = null; }
    $('perto-status').classList.remove('com-rota');
    if (pontoUsuario) pontoUsuario.remove();
    pontoUsuario = L.marker(latlng, { icon: iconeVoce(true), interactive: false, keyboard: false, zIndexOffset: -100 }).addTo(mapa);
    fecharCartaoSemMover();
    voarPara(latlng, 16);
    const aviso = document.getElementById('aviso-geral'); if (aviso) aviso.remove();
    $('perto-status').textContent = 'Procurando a cafeteria mais perto de você…';
    $('perto-status').hidden = false;
    const tempoRadar = reduzirMovimento() ? 300 : 2600;
    setTimeout(() => {
      // a mais perta entre as que aparecem com a busca e os filtros de agora (se não houver, entre todas)
      const candidatas = resultados().length ? resultados() : todas;
      let melhor = null, dist = Infinity;
      candidatas.forEach((c) => { const d = distanciaKm(pos, c); if (d < dist) { dist = d; melhor = c; } });
      pontoUsuario.setIcon(iconeVoce(false));
      if (!melhor) { $('perto-status').textContent = 'Nenhuma cafeteria encontrada.'; return; }
      // Trajeto a pé pelas ruas (js/rota.js). Se não der para calcular, cai na linha reta.
      let rota = null;
      try { rota = window.calcularRota && window.calcularRota(pos, { lat: melhor._pos[0], lng: melhor._pos[1] }); } catch (e) { console.error(e); }
      const pontos = rota ? rota.pontos : [latlng, melhor._pos];
      linhaAteCafe = desenharTrajeto(pontos, !rota);
      const km = rota ? rota.metros / 1000 : dist;
      const texto = km < 1 ? `${Math.round(km * 1000 / 10) * 10} m` : `${km.toFixed(1).replace('.', ',')} km`;
      if (rota) {
        const ape = Math.max(1, Math.round(rota.metros / 75)); // uns 4,5 km/h
        const carro = Math.max(1, Math.round(rota.metros / 350)); // uns 21 km/h no trânsito da cidade
        $('perto-status').innerHTML = `<strong>Mais perto de você: ${esc(melhor.nome)}</strong><br>
          Siga a linha no mapa: ${texto} pelas ruas, uns ${ape} min a pé${rota.metros > 1200 ? ` ou ${carro} min de carro` : ''}.
          <a href="${linkRota(melhor)}" target="_blank" rel="noopener">Abrir no GPS do celular</a>`;
        $('perto-status').classList.add('com-rota');
      } else {
        $('perto-status').textContent = `Mais perto de você: ${melhor.nome}, a ${texto} em linha reta.`;
      }
      atualizar();
      selecionar(melhor, { mover: false });
      const cel = ehCelular();
      // no celular, baixa a lista para o trajeto aparecer inteiro
      if (cel) definirFolha('baixa');
      const topoLivre = cel ? $('perto-status').getBoundingClientRect().bottom + 30 : 60;
      mapa.flyToBounds(L.latLngBounds(pontos), {
        paddingTopLeft: [50 + margemEsquerda(), topoLivre], paddingBottomRight: [50, cel ? 112 + 90 : 60],
        maxZoom: 17, duration: reduzirMovimento() ? 0 : 0.8
      });
      const trajeto = linhaAteCafe;
      mapa.once('moveend', () => { if (trajeto === linhaAteCafe && trajeto.animar) trajeto.animar(); });
      setTimeout(() => { const m = marcadores.get(melhor.id); if (m && m._icon) m._icon.classList.add('ativo'); }, 900);
    }, tempoRadar);
  }

  // Desenha o trajeto com uma "caneta" que vai riscando do seu ponto até a cafeteria.
  function desenharTrajeto(pontos, emLinhaReta) {
    const camada = L.featureGroup().addTo(mapa);
    L.polyline(pontos, { color: '#FFFBF4', weight: 10, opacity: 0.95, lineCap: 'round', lineJoin: 'round', interactive: false, className: 'trajeto-borda' }).addTo(camada);
    const linha = L.polyline(pontos, { color: '#B77B4B', weight: 5, lineCap: 'round', lineJoin: 'round', interactive: false, dashArray: emLinhaReta ? '2 9' : null, className: 'trajeto' }).addTo(camada);
    const animado = !emLinhaReta && !reduzirMovimento();
    if (animado) camada.eachLayer((l) => { const el = l.getElement && l.getElement(); if (el) el.style.opacity = '0'; });
    camada.animar = () => {
      if (!animado || camada._animou) return;
      camada._animou = true;
      camada.eachLayer((l) => {
        const el = l.getElement && l.getElement();
        if (!el || !el.getTotalLength) return;
        const tam = el.getTotalLength();
        el.style.strokeDasharray = tam; el.style.strokeDashoffset = tam; el.style.opacity = '';
        el.getBoundingClientRect();
        el.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.45,.05,.25,1)';
        el.style.strokeDashoffset = '0';
        setTimeout(() => { el.style.transition = ''; el.style.strokeDasharray = ''; el.style.strokeDashoffset = ''; }, 1800);
      });
    };
    void linha;
    setTimeout(camada.animar, 2500); // garantia, caso o mapa não se mova
    return camada;
  }
  let esperandoToque = false;
  function pedirToqueNoMapa(motivo) {
    esperandoToque = true;
    mapa.getContainer().classList.add('escolhendo-local');
    $('perto-status').textContent = motivo + ' Toque no mapa no lugar onde você está.';
    $('perto-status').hidden = false;
  }
  mapa.on('click', (e) => {
    if (!esperandoToque) return;
    esperandoToque = false;
    mapa.getContainer().classList.remove('escolhendo-local');
    procurarAPartirDe(e.latlng);
  });

  $('perto').addEventListener('click', () => {
    const b = $('perto'); const texto = b.innerHTML;
    if (!navigator.geolocation) return pedirToqueNoMapa('Este navegador não informa a localização.');
    b.disabled = true; b.textContent = 'Localizando…';
    navigator.geolocation.getCurrentPosition((p) => {
      b.disabled = false; b.innerHTML = texto;
      procurarAPartirDe(L.latLng(p.coords.latitude, p.coords.longitude));
    }, (erro) => {
      b.disabled = false; b.innerHTML = texto;
      pedirToqueNoMapa(erro.code === 1
        ? 'A localização não foi liberada.'
        : 'Não foi possível achar sua localização agora.');
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  });

  // ---------- Esconder / mostrar o painel ----------
  function textoRecolher() {
    const fechado = document.body.classList.contains('painel-fechado');
    $('recolher').querySelector('.recolher-texto').textContent = ehCelular()
      ? (fechado ? 'Mostrar lista' : 'Só o mapa')
      : (fechado ? 'Mostrar painel' : 'Esconder painel');
    $('recolher').setAttribute('aria-expanded', String(!fechado));
    $('recolher').setAttribute('aria-label', $('recolher').querySelector('.recolher-texto').textContent);
    $('recolher').title = $('recolher').querySelector('.recolher-texto').textContent;
  }
  $('recolher').addEventListener('click', () => {
    document.body.classList.toggle('painel-fechado');
    textoRecolher();
  });
  window.matchMedia('(max-width: 760px)').addEventListener('change', textoRecolher);
  textoRecolher();

  // ---------- Início ----------
  window.Cafes.cafeteriasPublicas().then((lista) => {
    todas = lista;
    criarMarcadores();
    atualizar();
    enquadrar(todas);
    const id = decodeURIComponent(location.hash.slice(1));
    const inicial = id && todas.find((c) => c.id === id);
    if (inicial) selecionar(inicial);
  }).catch((e) => {
    console.error(e);
    $('contagem').textContent = '';
    mostrarAviso('Não conseguimos carregar as cafeterias. Verifique a internet e recarregue a página.', true);
  });
})();

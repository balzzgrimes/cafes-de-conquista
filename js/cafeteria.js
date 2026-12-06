/* =====================================================================
   PÁGINA DE UMA CAFETERIA (cafeteria.html?c=nome-da-cafeteria)
   Regra de ouro: só mostra o que se sabe. Campo vazio não aparece.
   ===================================================================== */
(function () {
  const { esc, htmlNota, htmlPreco, linkRota, SVG } = window.Cafes;
  const CFG = window.CONFIG;
  const principal = document.getElementById('principal');
  document.querySelectorAll('[data-svg]').forEach((el) => { el.innerHTML = SVG[el.dataset.svg]; });

  // O endereço da página é cafeteria.html#nome-da-cafeteria (ou o formato antigo ?c=nome).
  const id = decodeURIComponent(location.hash.slice(1)) || new URLSearchParams(location.search).get('c');
  window.addEventListener('hashchange', () => location.reload());
  document.getElementById('voltar-mapa').href = 'index.html' + (id ? '#' + encodeURIComponent(id) : '');

  function naoEncontrada() {
    principal.innerHTML = `<div class="vazio" style="margin-top:40px"><p><strong>Não encontramos esta cafeteria.</strong><br>Ela pode ter mudado de nome ou sido removida do mapa.</p>
      <a class="botao botao-principal" href="index.html">Ver todas no mapa</a></div>`;
  }

  function linha(rotulo, valorHtml) {
    return valorHtml ? `<div><dt>${rotulo}</dt><dd>${valorHtml}</dd></div>` : '';
  }

  function montar(cafe) {
    document.title = `${cafe.nome} · ${CFG.nomeSite}`;
    const desc = document.querySelector('meta[name="description"]');
    desc.content = `${cafe.nome}, ${cafe.bairro}, ${CFG.cidade.nome}. Endereço, fotos e avaliações.`;

    const tags = (cafe.tags || []).map((t) => window.CARACTERISTICAS.find((x) => x.id === t)).filter(Boolean);
    const precoF = window.Cafes.textoPreco(cafe.preco);
    const telLimpo = cafe.telefone ? cafe.telefone.replace(/\D/g, '') : '';
    const contatos = [
      cafe.telefone ? `<a href="tel:+55${telLimpo}">${esc(cafe.telefone)}</a>` : '',
      cafe.instagram ? `<a href="https://instagram.com/${esc(cafe.instagram)}" target="_blank" rel="noopener">Instagram @${esc(cafe.instagram)}</a>` : '',
      cafe.site ? `<a href="${esc(cafe.site)}" target="_blank" rel="noopener">${esc(cafe.site.replace(/^https?:\/\//, ''))}</a>` : ''
    ].filter(Boolean).join('<br>');
    const precisaConferir = cafe.confianca === 'baixa' || cafe.precisao === 'incerta';

    principal.innerHTML = `
      <div class="detalhe-grade">
        <div>
          <div class="detalhe-galeria" id="galeria"></div>
          <h1 class="detalhe-titulo">${esc(cafe.nome)}</h1>
          <div class="detalhe-sub">
            <span>${esc(cafe.bairro)} · ${esc(CFG.cidade.nome)}</span>
            ${window.Extras.htmlStatus(cafe)}
            ${htmlNota(cafe, true) || '<span>Ainda sem avaliações</span>'}
            ${htmlPreco(cafe)}
            ${cafe.patrocinado ? '<span class="selo selo-patrocinado" title="Este estabelecimento pagou por destaque. Isso não muda a nota.">Patrocinado</span>' : ''}
          </div>
          <div class="acoes">
            <a class="botao botao-principal" href="${linkRota(cafe)}" target="_blank" rel="noopener" id="b-rota">${SVG.rota}Como chegar</a>
            ${cafe.telefone ? `<a class="botao" href="tel:+55${telLimpo}" id="b-tel">${SVG.telefone}Ligar</a>` : ''}
            <button class="botao" type="button" id="b-compartilhar">${SVG.compartilhar}Compartilhar</button>
          </div>
          ${precisaConferir ? `<p class="alerta-dados"><strong>Informações ainda sendo conferidas.</strong> ${esc(cafe.aConferir || '')}${cafe.precisao === 'incerta' ? ' O alfinete no mapa pode não estar na porta exata.' : ''}</p>` : ''}

          ${cafe.descricao ? `<section class="secao" aria-labelledby="t-sobre"><h2 id="t-sobre">Sobre</h2><p>${esc(cafe.descricao)}</p></section>` : ''}
          ${tags.length ? `<section class="secao" aria-labelledby="t-car"><h2 id="t-car">Características</h2><div class="etiquetas">${tags.map((t) => `<span class="selo">${esc(t.rotulo)}</span>`).join('')}</div></section>` : ''}
          ${cafe.cardapio && cafe.cardapio.url ? `<section class="secao" aria-labelledby="t-card"><h2 id="t-card">Cardápio online</h2><a class="botao" href="${esc(cafe.cardapio.url)}" target="_blank" rel="noopener">Abrir cardápio</a></section>` : ''}

          <section class="secao" aria-label="Visão geral, cardápio e avaliações" id="avaliacoes"><div id="area-abas" class="detalhe-abas"></div></section>
        </div>

        <aside class="ficha" aria-label="Informações práticas">
          <dl>
            ${linha('Endereço', `${esc(cafe.endereco)}<br>${esc(cafe.bairro)}, ${esc(CFG.cidade.nome)} – ${esc(CFG.cidade.uf)}${cafe.precisao !== 'exata' ? '<span class="obs">No mapa: posição aproximada da rua.</span>' : ''}`)}
          </dl>
          <div class="mini-mapa" id="mini-mapa" role="img" aria-label="Localização de ${esc(cafe.nome)} no mapa"></div>
          <dl>
            ${linha('Horário', cafe.horario ? `${esc(cafe.horario)}<span class="obs">Informado por ${esc(cafe.horarioFonte || 'fonte pública')}. Confirme antes de ir.</span>` : '')}
            ${linha('Preço', precoF ? `${precoF.simbolo} · ${precoF.rotulo}` : '')}
            ${linha('Contato', contatos)}
          </dl>
          <p class="obs" style="font-size:13px;color:var(--texto-suave);margin:0">
            Fontes: ${esc((cafe.fontes || []).join(', ') || 'cadastro manual')}${cafe.verificadoEm ? ` · conferido em ${new Date(cafe.verificadoEm + 'T12:00').toLocaleDateString('pt-BR')}` : ''}
          </p>
          <div id="area-correcao"></div>
        </aside>
      </div>`;

    document.getElementById('galeria').appendChild(window.Cafes.criarCarrossel(cafe, { prioridade: true, sizes: '(max-width: 860px) 100vw, 620px' }));
    document.getElementById('b-compartilhar').addEventListener('click', (e) => window.Cafes.compartilhar(cafe, e.currentTarget));
    document.getElementById('b-rota').addEventListener('click', () => window.Cafes.registrarEvento(cafe, 'clique_rota'));
    const bt = document.getElementById('b-tel');
    if (bt) bt.addEventListener('click', () => window.Cafes.registrarEvento(cafe, 'clique_telefone'));

    // Mini mapa: carrega as ruas só quando aparece na tela (economiza internet).
    const caixaMapa = document.getElementById('mini-mapa');
    const criarMini = () => {
      const m = L.map(caixaMapa, { zoomControl: false, scrollWheelZoom: false, dragging: !L.Browser.mobile, attributionControl: true })
        .setView([cafe.lat, cafe.lng], 16);
      window.criarCamadaRuas().addTo(m);
      L.circleMarker([cafe.lat, cafe.lng], { radius: 10, color: '#F5EFE6', weight: 3, fillColor: '#35251F', fillOpacity: 1 }).addTo(m);
      m.attributionControl.setPrefix(false);
    };
    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entradas) => { if (entradas[0].isIntersecting) { obs.disconnect(); criarMini(); } }, { rootMargin: '200px' });
      obs.observe(caixaMapa);
    } else criarMini();

    window.Extras.montarAbas(cafe, document.getElementById('area-abas'));
    window.Cafes.registrarEvento(cafe, 'visualizacao_pagina');
  }

  if (!id) return naoEncontrada();
  window.Cafes.cafeteriasPublicas()
    .then((lista) => { const c = lista.find((x) => x.id === id); c ? montar(c) : naoEncontrada(); })
    .catch((e) => {
      console.error(e);
      principal.innerHTML = '<p class="aviso aviso-erro" role="alert">Não conseguimos carregar esta cafeteria. Verifique a internet e recarregue a página.</p>';
    });
})();

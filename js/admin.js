/* =====================================================================
   ÁREA ADMINISTRATIVA
   Dois jeitos de funcionar:
   1) MODO LOCAL (sem banco de dados): você edita aqui, as mudanças ficam salvas
      neste navegador, e no fim clica em "Baixar arquivo de dados" para gerar o
      novo data/cafeterias.js. O site público só muda quando você troca esse arquivo.
   2) MODO SUPABASE: precisa entrar com e-mail de administrador. As mudanças vão
      direto para o banco e aparecem no site na hora.
   ===================================================================== */
(function () {
  const { esc, temSupabase, clienteSupabase, CHAVE_RASCUNHO } = window.Cafes;
  const CFG = window.CONFIG;
  const principal = document.getElementById('principal');
  const faixa = document.getElementById('faixa-modo');
  const local = !temSupabase();

  let lista = [];
  let atual = null;
  let sb = null;
  let alterado = false;

  const slugify = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const STATUS = { publicado: 'No mapa', rascunho: 'Rascunho', arquivado: 'Arquivada' };

  // ---------- Início ----------
  async function iniciar() {
    if (local) {
      faixa.innerHTML = 'Modo local: as mudanças ficam guardadas só neste navegador. Para publicar, use “Baixar arquivo de dados” e troque o arquivo <code>data/cafeterias.js</code> do site.';
      lista = await window.Cafes.todasCafeterias();
      return telaCafeterias();
    }
    faixa.textContent = 'Conectado ao banco de dados. As mudanças aparecem no site na hora.';
    sb = await clienteSupabase();
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return telaLogin();
    const { data: perfil } = await sb.from('perfis').select('papel').eq('id', session.user.id).maybeSingle();
    if (!perfil || !['admin', 'moderador'].includes(perfil.papel)) {
      principal.innerHTML = `<div class="vazio"><p><strong>Esta conta não tem permissão de administrador.</strong><br>Peça para um administrador liberar seu acesso.</p><button class="botao" id="sair">Sair</button></div>`;
      document.getElementById('sair').onclick = async () => { await sb.auth.signOut(); location.reload(); };
      return;
    }
    document.getElementById('abas').hidden = false;
    document.getElementById('abas').addEventListener('click', (e) => {
      const b = e.target.closest('[data-aba]');
      if (!b) return;
      document.querySelectorAll('[data-aba]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      ({ cafeterias: async () => { lista = await window.Cafes.todasCafeterias(); telaCafeterias(); }, moderacao: telaModeracao, sugestoes: telaSugestoes })[b.dataset.aba]();
    });
    lista = await window.Cafes.todasCafeterias();
    telaCafeterias();
  }

  function telaLogin() {
    principal.innerHTML = `
      <form class="formulario" style="max-width:460px;margin:40px auto">
        <strong style="font-size:20px;color:var(--espresso)">Entrar como administrador</strong>
        <label for="email">E-mail</label><input type="email" id="email" required autocomplete="email">
        <button class="botao botao-principal">Receber link de acesso</button>
        <p id="msg" role="status" style="margin:0"></p>
      </form>`;
    principal.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('email').value.trim();
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href } });
      const msg = document.getElementById('msg');
      msg.className = error ? 'aviso aviso-erro' : 'aviso';
      msg.textContent = error ? 'Não foi possível enviar o link.' : 'Link enviado. Abra seu e-mail.';
    });
  }

  // ---------- Cafeterias ----------
  function telaCafeterias() {
    principal.innerHTML = `
      <div class="admin-grade">
        <div>
          <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
            <button class="botao botao-principal botao-pequeno" id="nova">+ Nova cafeteria</button>
            ${local ? '<button class="botao botao-pequeno" id="baixar">Baixar arquivo de dados</button>' : ''}
          </div>
          <label class="so-leitor" for="filtro-admin">Procurar</label>
          <input class="campo" id="filtro-admin" placeholder="Procurar na lista" style="margin-bottom:10px">
          <nav class="admin-lista" id="admin-lista" aria-label="Cafeterias cadastradas"></nav>
          ${local ? '<p style="font-size:14px;color:var(--texto-suave)"><button class="botao-texto" id="descartar" style="font-size:14px">Descartar mudanças locais</button></p>' : ''}
        </div>
        <div id="editor"><div class="vazio"><p>Escolha uma cafeteria na lista ou cadastre uma nova.</p></div></div>
      </div>`;
    desenharLista();
    document.getElementById('filtro-admin').addEventListener('input', desenharLista);
    document.getElementById('nova').addEventListener('click', () => abrirEditor(null));
    if (local) {
      document.getElementById('baixar').addEventListener('click', baixarArquivo);
      document.getElementById('descartar').addEventListener('click', (e) => {
        // Confirmação dentro da própria página: o primeiro clique pergunta, o segundo apaga.
        if (e.currentTarget.dataset.certeza !== '1') { e.currentTarget.dataset.certeza = '1'; e.currentTarget.textContent = 'Tem certeza? Clique de novo para apagar'; return; }
        try { localStorage.removeItem(CHAVE_RASCUNHO); } catch (e) { /* sem armazenamento */ }
        location.reload();
      });
    }
  }

  function desenharLista() {
    const termo = slugify(document.getElementById('filtro-admin').value);
    const nav = document.getElementById('admin-lista');
    nav.innerHTML = lista.filter((c) => !termo || slugify(c.nome + ' ' + c.bairro).includes(termo)).map((c) => `
      <button type="button" data-id="${esc(c.id)}" aria-current="${atual && atual.id === c.id}">
        <span>${esc(c.nome)}</span><span class="selo">${STATUS[c.status] || c.status}</span></button>`).join('');
    nav.onclick = (e) => {
      const b = e.target.closest('button');
      if (b) abrirEditor(lista.find((c) => c.id === b.dataset.id));
    };
  }

  function abrirEditor(cafe) {
    alterado = false;
    const nova = !cafe;
    atual = cafe ? JSON.parse(JSON.stringify(cafe)) : {
      id: '', nome: '', categoria: 'cafeteria', cidade: CFG.cidade.id, endereco: '', bairro: '', lat: null, lng: null,
      precisao: 'aproximada', horario: null, horarioFonte: null, telefone: null, instagram: null, site: null, preco: null,
      descricao: null, tags: [], fotos: [], cardapio: null, fontes: [], confianca: 'média', aConferir: null, status: 'rascunho', patrocinado: false
    };
    desenharLista();
    const c = atual;
    const v = (x) => esc(x == null ? '' : x);
    const ed = document.getElementById('editor');
    ed.innerHTML = `
      <form class="formulario" id="form-cafe" novalidate>
        <h2 style="font-size:24px">${nova ? 'Nova cafeteria' : esc(c.nome)}</h2>
        <div class="duas-colunas">
          <div><label for="f-nome">Nome *</label><input type="text" id="f-nome" required value="${v(c.nome)}"></div>
          <div><label for="f-status">Situação</label>
            <select id="f-status" class="campo">${Object.entries(STATUS).map(([k, r]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${r}</option>`).join('')}</select>
            <span class="ajuda">Só “No mapa” aparece para o público.</span></div>
        </div>
        <div class="duas-colunas">
          <div><label for="f-end">Endereço *</label><input type="text" id="f-end" required value="${v(c.endereco)}"></div>
          <div><label for="f-bairro">Bairro *</label><input type="text" id="f-bairro" required value="${v(c.bairro)}"></div>
        </div>
        <div>
          <label>Localização no mapa * <span class="ajuda">Clique no mapa ou arraste o alfinete até a porta da cafeteria. Dica: no Google Maps, clique com o botão direito no local e copie os números.</span></label>
          <div class="mapa-escolha" id="mapa-escolha"></div>
          <div class="duas-colunas" style="margin-top:8px">
            <div><label for="f-lat">Latitude</label><input type="number" step="any" id="f-lat" value="${v(c.lat)}"></div>
            <div><label for="f-lng">Longitude</label><input type="number" step="any" id="f-lng" value="${v(c.lng)}"></div>
          </div>
          <label for="f-prec" style="margin-top:8px;display:block">Precisão do alfinete</label>
          <select id="f-prec" class="campo">
            <option value="exata" ${c.precisao === 'exata' ? 'selected' : ''}>Exata (conferida na porta)</option>
            <option value="aproximada" ${c.precisao === 'aproximada' ? 'selected' : ''}>Aproximada (rua certa)</option>
            <option value="incerta" ${c.precisao === 'incerta' ? 'selected' : ''}>Incerta (precisa conferir)</option>
          </select>
        </div>
        <div class="duas-colunas">
          <div><label for="f-hor">Horário <span class="ajuda">Ex.: Seg a sex 7h–18h. Deixe vazio se não souber.</span></label><input type="text" id="f-hor" value="${v(c.horario)}"></div>
          <div><label for="f-horf">Fonte do horário</label><input type="text" id="f-horf" value="${v(c.horarioFonte)}" placeholder="Ex.: Instagram oficial, visita"></div>
        </div>
        <div class="duas-colunas">
          <div><label for="f-tel">Telefone</label><input type="text" id="f-tel" value="${v(c.telefone)}" placeholder="(77) 99999-9999"></div>
          <div><label for="f-ig">Instagram (sem @)</label><input type="text" id="f-ig" value="${v(c.instagram)}"></div>
        </div>
        <div class="duas-colunas">
          <div><label for="f-site">Site</label><input type="url" id="f-site" value="${v(c.site)}" placeholder="https://"></div>
          <div><label for="f-card">Link do cardápio</label><input type="url" id="f-card" value="${v(c.cardapio && c.cardapio.url)}" placeholder="https://"></div>
        </div>
        <div class="duas-colunas">
          <div><label for="f-preco">Faixa de preço</label>
            <select id="f-preco" class="campo"><option value="">Não informado</option>${Object.entries(window.FAIXAS_PRECO).map(([p, f]) => `<option value="${p}" ${String(c.preco) === p ? 'selected' : ''}>${f.simbolo} ${f.rotulo}</option>`).join('')}</select></div>
          <div><label for="f-conf">Confiança dos dados</label>
            <select id="f-conf" class="campo">${['alta', 'média', 'baixa'].map((x) => `<option ${c.confianca === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        </div>
        <div><label for="f-desc">Descrição <span class="ajuda">Curta e factual. Até 1500 letras.</span></label><textarea id="f-desc" maxlength="1500">${v(c.descricao)}</textarea></div>
        <fieldset><legend>Características <span class="ajuda">Marque só o que foi confirmado. Elas alimentam os filtros do site.</span></legend>
          <div class="opcoes" style="margin-top:8px">${window.CARACTERISTICAS.map((t) => `<label class="opcao"><input type="checkbox" name="tag" value="${t.id}" ${(c.tags || []).includes(t.id) ? 'checked' : ''}><span>${esc(t.rotulo)}</span></label>`).join('')}</div>
        </fieldset>
        <fieldset><legend>Fotos oficiais <span class="ajuda">Use só fotos autorizadas pelo estabelecimento ou tiradas por você. Informe o crédito.</span></legend>
          <div id="fotos-linhas" style="display:flex;flex-direction:column;gap:8px;margin-top:8px"></div>
          <button type="button" class="botao botao-pequeno" id="add-foto" style="margin-top:8px">+ Adicionar foto (link)</button>
        </fieldset>
        <div class="duas-colunas">
          <div><label for="f-fontes">Fontes da informação <span class="ajuda">Separadas por vírgula.</span></label><input type="text" id="f-fontes" value="${v((c.fontes || []).join(', '))}"></div>
          <div><label for="f-conferir">O que ainda falta conferir</label><input type="text" id="f-conferir" value="${v(c.aConferir)}"></div>
        </div>
        ${local ? `<label style="font-weight:400;display:flex;gap:10px"><input type="checkbox" id="f-patr" ${c.patrocinado ? 'checked' : ''} style="width:22px;height:22px">Patrocinado (mostra o selo “Patrocinado”; não muda a nota)</label>` : ''}
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <button class="botao botao-principal" type="submit">Salvar</button>
          ${!nova ? `<a class="botao" href="cafeteria.html#${encodeURIComponent(c.id)}" target="_blank">Ver página</a>` : ''}
          <span id="salvo" role="status"></span>
        </div>
      </form>`;

    const form = document.getElementById('form-cafe');
    form.addEventListener('input', () => { alterado = true; });
    desenharFotos();
    document.getElementById('add-foto').onclick = () => { atual.fotos.push({ url: '', legenda: '', tipo: 'fachada', credito: '' }); desenharFotos(); };
    mapaEscolha();
    form.addEventListener('submit', salvar);
  }

  function desenharFotos() {
    const caixa = document.getElementById('fotos-linhas');
    const tipos = ['fachada', 'interno', 'mesas', 'bebidas', 'comidas', 'cardapio', 'outro'];
    caixa.innerHTML = atual.fotos.length ? atual.fotos.map((f, i) => `
      <div class="foto-linha" data-i="${i}">
        <input type="url" aria-label="Link da foto ${i + 1}" placeholder="https://… (link da imagem)" value="${esc(f.url)}" data-k="url">
        <input type="text" aria-label="Legenda" placeholder="Legenda" value="${esc(f.legenda || '')}" data-k="legenda">
        <input type="text" aria-label="Crédito" placeholder="Crédito / autorização" value="${esc(f.credito || '')}" data-k="credito">
        <span style="display:flex;gap:4px">
          <select aria-label="Tipo" data-k="tipo" class="campo" style="min-height:40px">${tipos.map((t) => `<option ${f.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <button type="button" class="botao botao-pequeno" data-sobe aria-label="Mover para cima" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="botao botao-pequeno" data-tira aria-label="Remover foto">✕</button>
        </span>
      </div>`).join('') : '<p style="margin:0;color:var(--texto-suave)">Nenhuma foto ainda. A primeira foto vira a capa.</p>';
    caixa.oninput = caixa.onchange = (e) => {
      const linha = e.target.closest('[data-i]');
      if (linha && e.target.dataset.k) atual.fotos[linha.dataset.i][e.target.dataset.k] = e.target.value;
    };
    caixa.onclick = (e) => {
      const linha = e.target.closest('[data-i]');
      if (!linha) return;
      const i = Number(linha.dataset.i);
      if (e.target.closest('[data-tira]')) { atual.fotos.splice(i, 1); alterado = true; desenharFotos(); }
      if (e.target.closest('[data-sobe]') && i > 0) { [atual.fotos[i - 1], atual.fotos[i]] = [atual.fotos[i], atual.fotos[i - 1]]; alterado = true; desenharFotos(); }
    };
  }

  function mapaEscolha() {
    const lat = document.getElementById('f-lat'), lng = document.getElementById('f-lng');
    const inicio = atual.lat != null ? [atual.lat, atual.lng] : CFG.cidade.centro;
    const m = L.map('mapa-escolha').setView(inicio, atual.lat != null ? 17 : 13);
    window.criarCamadaRuas().addTo(m);
    let pino = atual.lat != null ? L.marker(inicio, { draggable: true }).addTo(m) : null;
    const por = (ll) => {
      lat.value = ll.lat.toFixed(6); lng.value = ll.lng.toFixed(6); alterado = true;
      if (!pino) { pino = L.marker(ll, { draggable: true }).addTo(m); pino.on('dragend', () => por(pino.getLatLng())); } else pino.setLatLng(ll);
    };
    if (pino) pino.on('dragend', () => por(pino.getLatLng()));
    m.on('click', (e) => por(e.latlng));
    const doCampo = () => {
      const a = parseFloat(lat.value), b = parseFloat(lng.value);
      if (!isNaN(a) && !isNaN(b)) { if (!pino) por({ lat: a, lng: b }); else pino.setLatLng([a, b]); m.panTo([a, b]); }
    };
    lat.addEventListener('change', doCampo); lng.addEventListener('change', doCampo);
  }

  async function salvar(e) {
    e.preventDefault();
    const g = (id) => { const x = document.getElementById(id).value.trim(); return x === '' ? null : x; };
    const msg = document.getElementById('salvo');
    const c = atual;
    c.nome = g('f-nome'); c.endereco = g('f-end'); c.bairro = g('f-bairro'); c.status = g('f-status');
    c.lat = g('f-lat') != null ? Number(g('f-lat')) : null; c.lng = g('f-lng') != null ? Number(g('f-lng')) : null;
    c.precisao = g('f-prec'); c.horario = g('f-hor'); c.horarioFonte = g('f-horf'); c.telefone = g('f-tel');
    c.instagram = g('f-ig') ? g('f-ig').replace(/^@/, '') : null; c.site = g('f-site');
    c.cardapio = g('f-card') ? { url: g('f-card') } : null; c.preco = g('f-preco') ? Number(g('f-preco')) : null;
    c.confianca = g('f-conf'); c.descricao = g('f-desc'); c.aConferir = g('f-conferir');
    c.fontes = (g('f-fontes') || '').split(',').map((s) => s.trim()).filter(Boolean);
    c.tags = [...document.querySelectorAll('input[name="tag"]:checked')].map((i) => i.value);
    c.fotos = c.fotos.filter((f) => f.url);
    if (local) c.patrocinado = document.getElementById('f-patr').checked;

    // Validação (o banco de dados também valida tudo isto de novo).
    const erros = [];
    if (!c.nome) erros.push('nome');
    if (!c.endereco) erros.push('endereço');
    if (!c.bairro) erros.push('bairro');
    if (c.status === 'publicado' && (c.lat == null || c.lng == null)) erros.push('localização no mapa (obrigatória para aparecer no mapa)');
    if (c.lat != null && (c.lat < -15.2 || c.lat > -14.5 || c.lng < -41.2 || c.lng > -40.5)) erros.push('localização: o ponto está fora de Vitória da Conquista');
    if (c.fotos.some((f) => !/^https?:\/\//.test(f.url))) erros.push('link de foto inválido');
    if (c.fotos.some((f) => !f.credito)) erros.push('crédito de todas as fotos');
    if (erros.length) { msg.className = 'aviso aviso-erro'; msg.textContent = 'Falta ou está errado: ' + erros.join(', ') + '.'; return; }
    if (!c.id) {
      let base = slugify(c.nome), s = base, n = 2;
      while (lista.some((x) => x.id === s)) s = `${base}-${n++}`;
      c.id = s;
    }
    c.verificadoEm = new Date().toISOString().slice(0, 10);

    try {
      if (local) {
        const i = lista.findIndex((x) => x.id === c.id);
        if (i >= 0) lista[i] = JSON.parse(JSON.stringify(c)); else lista.push(JSON.parse(JSON.stringify(c)));
        localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(lista));
      } else {
        await salvarNoBanco(c);
        lista = await window.Cafes.todasCafeterias();
      }
      alterado = false;
      msg.className = 'aviso';
      msg.textContent = local ? 'Salvo neste navegador. Lembre de “Baixar arquivo de dados” para publicar.' : 'Salvo! Já está no site.';
      desenharLista();
    } catch (err) {
      console.error(err);
      msg.className = 'aviso aviso-erro';
      msg.textContent = 'Não foi possível salvar: ' + (err.message || 'erro desconhecido');
    }
  }

  async function salvarNoBanco(c) {
    const linha = {
      slug: c.id, nome: c.nome, categoria: c.categoria || 'cafeteria', cidade: c.cidade || CFG.cidade.id,
      endereco: c.endereco, bairro: c.bairro, lat: c.lat, lng: c.lng, precisao_coordenada: c.precisao,
      descricao: c.descricao, faixa_preco: c.preco, horario_texto: c.horario, horario_fonte: c.horarioFonte,
      telefone: c.telefone, instagram: c.instagram, site: c.site, cardapio_url: c.cardapio && c.cardapio.url,
      caracteristicas: c.tags, fontes: c.fontes, confianca: c.confianca, a_conferir: c.aConferir,
      status: c.status, verificado_em: c.verificadoEm
    };
    const { data, error } = await sb.from('estabelecimentos').upsert(linha, { onConflict: 'slug' }).select('id').single();
    if (error) throw error;
    const { error: e1 } = await sb.from('fotos').delete().eq('estabelecimento_id', data.id).eq('origem', 'oficial');
    if (e1) throw e1;
    if (c.fotos.length) {
      const { error: e2 } = await sb.from('fotos').insert(c.fotos.map((f, i) => ({
        estabelecimento_id: data.id, url: f.url, miniatura: f.miniatura || null, legenda: f.legenda || null,
        tipo: f.tipo || 'outro', credito: f.credito, origem: 'oficial', ordem: i
      })));
      if (e2) throw e2;
    }
  }

  function baixarArquivo() {
    const texto = `/* Dados das cafeterias. Gerado pela área administrativa em ${new Date().toLocaleString('pt-BR')}.\n   Para editar com segurança, use admin.html (botão "Baixar arquivo de dados"). */\nwindow.DADOS_CAFETERIAS = ${JSON.stringify(lista, null, 1)};\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: 'text/javascript' }));
    a.download = 'cafeterias.js';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- Moderação ----------
  async function telaModeracao() {
    principal.innerHTML = '<p class="aviso">Carregando denúncias…</p>';
    const { data, error } = await sb.from('fila_moderacao').select('*').order('primeira');
    if (error) { principal.innerHTML = `<p class="aviso aviso-erro">${esc(error.message)}</p>`; return; }
    if (!data.length) { principal.innerHTML = '<div class="vazio"><p><strong>Nenhuma denúncia aberta.</strong></p></div>'; return; }
    principal.innerHTML = `<p>Conteúdo com 3 denúncias sai do ar sozinho até você decidir.</p>
      <table class="tabela"><thead><tr><th>Lugar</th><th>Conteúdo denunciado</th><th>Motivos</th><th>Decisão</th></tr></thead><tbody>
      ${data.map((d) => `<tr><td>${esc(d.estabelecimento || '')}</td>
        <td>${d.alvo_tipo === 'foto' ? `<img src="${esc(d.foto_url)}" alt="Foto denunciada" style="width:120px;border-radius:8px">` : `${'★'.repeat(d.nota_geral || 0)}<br>${esc(d.comentario || '(sem comentário)')}`}
          ${d.status_avaliacao === 'em_analise' ? '<br><span class="selo">Fora do ar até decidir</span>' : ''}</td>
        <td>${esc(d.motivos)} (${d.qtd})</td>
        <td style="white-space:nowrap"><button class="botao botao-pequeno botao-principal" data-den="${d.denuncia_id}" data-proc="1">Remover conteúdo</button><br>
            <button class="botao-texto" data-den="${d.denuncia_id}" data-proc="0">Manter (denúncia sem razão)</button></td></tr>`).join('')}
      </tbody></table>`;
    principal.onclick = async (e) => {
      const b = e.target.closest('[data-den]');
      if (!b) return;
      b.disabled = true;
      const { error: er } = await sb.rpc('decidir_denuncia', { p_denuncia: b.dataset.den, p_procedente: b.dataset.proc === '1' });
      if (er) alert('Erro: ' + er.message); else telaModeracao();
    };
  }

  async function telaSugestoes() {
    principal.innerHTML = '<p class="aviso">Carregando…</p>';
    const { data, error } = await sb.from('sugestoes_correcao').select('id, texto, criado_em, estabelecimento_id, estabelecimentos(nome, slug)').eq('status', 'aberta').order('criado_em');
    if (error) { principal.innerHTML = `<p class="aviso aviso-erro">${esc(error.message)}</p>`; return; }
    if (!data.length) { principal.innerHTML = '<div class="vazio"><p><strong>Nenhuma sugestão pendente.</strong></p></div>'; return; }
    principal.innerHTML = `<table class="tabela"><thead><tr><th>Lugar</th><th>Sugestão</th><th></th></tr></thead><tbody>
      ${data.map((s) => `<tr><td>${esc(s.estabelecimentos && s.estabelecimentos.nome)}</td><td>${esc(s.texto)}</td>
        <td style="white-space:nowrap"><button class="botao botao-pequeno" data-sug="${s.id}" data-st="aplicada">Já corrigi</button>
        <button class="botao-texto" data-sug="${s.id}" data-st="descartada">Descartar</button></td></tr>`).join('')}</tbody></table>`;
    principal.onclick = async (e) => {
      const b = e.target.closest('[data-sug]');
      if (!b) return;
      await sb.from('sugestoes_correcao').update({ status: b.dataset.st }).eq('id', b.dataset.sug);
      telaSugestoes();
    };
  }

  window.addEventListener('beforeunload', (e) => { if (alterado) { e.preventDefault(); e.returnValue = ''; } });
  iniciar().catch((e) => { console.error(e); principal.innerHTML = `<p class="aviso aviso-erro">Erro ao carregar: ${esc(e.message)}</p>`; });
})();

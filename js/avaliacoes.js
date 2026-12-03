/* =====================================================================
   AVALIAÇÕES, FOTOS DE VISITANTES, DENÚNCIAS E SUGESTÕES DE CORREÇÃO
   Tudo aqui depende do banco de dados (Supabase).
   Sem ele configurado, a página mostra um aviso honesto em vez de fingir que funciona.
   ===================================================================== */
(function () {
  const { esc, temSupabase, clienteSupabase } = window.Cafes;
  const CATS = window.CATEGORIAS_AVALIACAO;
  const ROT = window.ROTULOS_ESTRELAS;
  const POR_PAGINA = 5;
  const MAX_FOTOS = 3;

  const estrelasTexto = (n) => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));
  const virgula = (n) => Number(n).toFixed(1).replace('.', ',');

  function blocoPendente(area) {
    area.innerHTML = `
      <div class="bloco-pendente">
        <p style="margin:0"><strong>As avaliações ainda não estão ligadas.</strong>
        Para que visitantes possam dar notas, escrever comentários e enviar fotos, o site precisa de um banco de dados com login
        (Supabase). Assim que ele for configurado, esta área passa a funcionar sozinha.</p>
        <p style="margin:12px 0 0">Cada visita poderá ser avaliada de 1 a 5 estrelas em:</p>
        <ul>${CATS.map((c) => `<li><strong>${esc(c.rotulo)}</strong>: ${esc(c.pergunta)}</li>`).join('')}</ul>
      </div>`;
  }

  async function montar(cafe, area, areaCorrecao) {
    if (!temSupabase() || !cafe.uuid) return blocoPendente(area);
    area.innerHTML = '<p class="aviso">Carregando avaliações…</p>';
    let sb;
    try { sb = await clienteSupabase(); } catch (e) { area.innerHTML = `<p class="aviso aviso-erro">${esc(e.message)}</p>`; return; }

    const { data: { session } } = await sb.auth.getSession();
    const usuario = session && session.user;

    area.innerHTML = `
      <div id="av-resumo"></div>
      <div style="margin-top:16px" id="av-form-area"></div>
      <h3 style="margin-top:28px;font-size:20px">Comentários recentes</h3>
      <div class="lista-avaliacoes" id="av-lista" aria-live="polite"></div>
      <p style="text-align:center;margin-top:14px"><button class="botao" type="button" id="av-mais" hidden>Ver mais avaliações</button></p>`;

    await desenharResumo(sb, cafe);
    desenharFormulario(sb, cafe, usuario);
    let pagina = 0;
    const carregar = async () => {
      const mais = document.getElementById('av-mais');
      mais.disabled = true;
      const { data, error } = await sb.from('avaliacoes_publicas').select('*')
        .eq('estabelecimento_id', cafe.uuid).order('criado_em', { ascending: false })
        .range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA); // pede 1 a mais para saber se há próxima página
      mais.disabled = false;
      const lista = document.getElementById('av-lista');
      if (error) { lista.insertAdjacentHTML('beforeend', '<p class="aviso aviso-erro">Não foi possível carregar as avaliações.</p>'); return; }
      const temMais = data.length > POR_PAGINA;
      data.slice(0, POR_PAGINA).forEach((a) => lista.appendChild(cartaoAvaliacao(sb, a, usuario)));
      if (!lista.children.length) lista.innerHTML = '<p class="vazio" style="margin:0">Ninguém avaliou ainda. Que tal ser a primeira pessoa?</p>';
      mais.hidden = !temMais;
      pagina++;
    };
    document.getElementById('av-mais').addEventListener('click', carregar);
    await carregar();

    if (areaCorrecao) montarCorrecao(sb, cafe, usuario, areaCorrecao);
  }

  async function desenharResumo(sb, cafe) {
    const caixa = document.getElementById('av-resumo');
    const { data } = await sb.from('avaliacoes_resumo').select('*').eq('estabelecimento_id', cafe.uuid).maybeSingle();
    if (!data || !data.total) { caixa.innerHTML = ''; return; }
    const dist = [5, 4, 3, 2, 1].map((n) => [n, data['qtd_' + n] || 0]);
    caixa.innerHTML = `
      <div class="resumo-notas">
        <div style="text-align:center">
          <div class="nota-grande">${virgula(data.media_geral)}</div>
          <div class="estrelas" aria-hidden="true">${estrelasTexto(data.media_geral)}</div>
          <div style="color:var(--texto-suave);font-size:15px">${data.total} ${data.total === 1 ? 'avaliação' : 'avaliações'}</div>
        </div>
        <div class="barras">
          ${CATS.filter((c) => c.id !== 'geral').map((c) => `<div class="barra"><span>${esc(c.rotulo)}</span>
            <span class="barra-fundo" aria-hidden="true"><span class="barra-cheia" style="display:block;width:${(data['media_' + c.id] / 5) * 100}%"></span></span>
            <strong aria-label="${esc(c.rotulo)}: ${virgula(data['media_' + c.id])} de 5">${virgula(data['media_' + c.id])}</strong></div>`).join('')}
          <details style="margin-top:6px"><summary style="cursor:pointer;color:var(--cafe);font-weight:600">Distribuição das notas</summary>
            ${dist.map(([n, q]) => `<div class="barra"><span>${n} ${n === 1 ? 'estrela' : 'estrelas'}</span>
              <span class="barra-fundo" aria-hidden="true"><span class="barra-cheia" style="display:block;width:${data.total ? (q / data.total) * 100 : 0}%"></span></span><span>${q}</span></div>`).join('')}
          </details>
        </div>
      </div>`;
  }

  function cartaoAvaliacao(sb, a, usuario) {
    const el = document.createElement('article');
    el.className = 'avaliacao';
    const data = new Date(a.criado_em).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    el.innerHTML = `
      <div class="avaliacao-topo"><strong style="color:var(--espresso)">${esc(a.autor_nome || 'Visitante')}</strong><span>${esc(data)}</span></div>
      <div><span class="estrelas" aria-label="Nota geral ${a.nota_geral} de 5">${estrelasTexto(a.nota_geral)}</span>
        <span style="color:var(--texto-suave);font-size:14px"> ${esc(ROT[a.nota_geral])}</span></div>
      <div style="font-size:14px;color:var(--texto-suave)">${CATS.filter((c) => c.id !== 'geral').map((c) => `${esc(c.rotulo)} ${a['nota_' + c.id]}/5`).join(' · ')}</div>
      ${a.comentario ? `<p>${esc(a.comentario)}</p>` : ''}
      ${(a.fotos || []).length ? `<div class="avaliacao-fotos">${a.fotos.map((f) => `<a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.miniatura || f.url)}" alt="Foto enviada por ${esc(a.autor_nome || 'visitante')}" loading="lazy" width="96" height="96"></a>`).join('')}</div>` : ''}
      <div><button class="botao-texto" type="button" data-denunciar style="font-size:14px">Denunciar</button></div>`;
    el.querySelector('[data-denunciar]').addEventListener('click', (e) => abrirDenuncia(sb, 'avaliacao', a.id, usuario, e.currentTarget));
    return el;
  }

  function abrirDenuncia(sb, tipo, alvoId, usuario, botao) {
    const lugar = botao.parentElement;
    if (!usuario) { lugar.innerHTML = '<span style="font-size:14px;color:var(--texto-suave)">Para denunciar, entre com seu e-mail no formulário de avaliação acima.</span>'; return; }
    lugar.innerHTML = `
      <form class="formulario" style="padding:12px;gap:10px">
        <label for="mot-${alvoId}">Por que este conteúdo é inadequado?</label>
        <select id="mot-${alvoId}" class="campo" required>
          <option value="">Escolha um motivo</option>
          <option value="ofensivo">Ofensivo ou discriminatório</option>
          <option value="falso">Parece falso ou de quem não visitou</option>
          <option value="propaganda">Propaganda ou spam</option>
          <option value="dados_pessoais">Expõe dados pessoais</option>
          <option value="outro">Outro motivo</option>
        </select>
        <textarea maxlength="500" placeholder="Detalhes (opcional)" style="min-height:70px"></textarea>
        <div style="display:flex;gap:8px"><button class="botao botao-principal botao-pequeno">Enviar denúncia</button></div>
      </form>`;
    const f = lugar.querySelector('form');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const { error } = await sb.from('denuncias').insert({ alvo_tipo: tipo, alvo_id: alvoId, motivo: f.querySelector('select').value, detalhes: f.querySelector('textarea').value || null });
      lugar.innerHTML = error
        ? `<span class="aviso aviso-erro">${error.code === '23505' ? 'Você já denunciou este conteúdo.' : 'Não foi possível enviar. Tente de novo.'}</span>`
        : '<span class="aviso">Obrigado. A moderação vai analisar.</span>';
    });
  }

  // ---------- Formulário: entrar e avaliar ----------
  async function desenharFormulario(sb, cafe, usuario) {
    const area = document.getElementById('av-form-area');
    if (!usuario) {
      area.innerHTML = `
        <form class="formulario" id="form-login">
          <div><strong style="color:var(--espresso);font-size:18px">Já visitou? Conte como foi.</strong>
          <span class="ajuda">Para evitar avaliações falsas, pedimos que você entre com seu e-mail. Mandamos um link; é só clicar nele. Sem senha.</span></div>
          <label for="email">Seu e-mail</label>
          <input type="email" id="email" required autocomplete="email" inputmode="email" placeholder="voce@exemplo.com">
          <button class="botao botao-principal" type="submit">Receber link de acesso</button>
          <p id="login-msg" role="status" style="margin:0"></p>
        </form>`;
      area.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const msg = document.getElementById('login-msg');
        const email = document.getElementById('email').value.trim();
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href.split('#')[0] + '#avaliacoes' } });
        msg.className = error ? 'aviso aviso-erro' : 'aviso';
        msg.textContent = error ? 'Não foi possível enviar o link. Confira o e-mail e tente de novo.' : `Pronto! Abra o e-mail que enviamos para ${email} e clique no link.`;
      });
      return;
    }

    const [{ data: minha }, { data: perfil }] = await Promise.all([
      sb.from('avaliacoes').select('*').eq('estabelecimento_id', cafe.uuid).eq('autor_id', usuario.id).maybeSingle(),
      sb.from('perfis').select('nome_exibicao').eq('id', usuario.id).maybeSingle()
    ]);

    area.innerHTML = `
      <form class="formulario" id="form-avaliacao" novalidate>
        <div><strong style="color:var(--espresso);font-size:18px">${minha ? 'Editar sua avaliação' : 'Avaliar esta cafeteria'}</strong>
          <span class="ajuda">Uma avaliação por pessoa. Você pode editá-la quando quiser. <button type="button" class="botao-texto" id="sair" style="font-size:14px;min-height:0;padding:0">Sair</button></span></div>
        ${CATS.map((c) => `
          <fieldset>
            <legend>${esc(c.rotulo)} <span class="ajuda">${esc(c.pergunta)}</span></legend>
            <div class="estrelas-entrada" data-cat="${c.id}">
              ${[1, 2, 3, 4, 5].map((n) => `<input type="radio" name="${c.id}" id="${c.id}-${n}" value="${n}" ${minha && minha['nota_' + c.id] === n ? 'checked' : ''} required><label for="${c.id}-${n}" title="${ROT[n]}"><span aria-hidden="true">★</span><span class="so-leitor">${n} ${n === 1 ? 'estrela' : 'estrelas'}: ${ROT[n]}</span></label>`).join('')}
              <span class="rotulo-nota" aria-hidden="true"></span>
            </div>
          </fieldset>`).join('')}
        <div>
          <label for="comentario">Comentário <span class="ajuda">O que você gostou, o que não gostou e o que poderia melhorar.</span></label>
          <textarea id="comentario" maxlength="2000">${esc(minha ? minha.comentario || '' : '')}</textarea>
        </div>
        <div>
          <label for="nome-exib">Seu nome como vai aparecer <span class="ajuda">Pode ser só o primeiro nome.</span></label>
          <input type="text" id="nome-exib" maxlength="40" required value="${esc(perfil && perfil.nome_exibicao || '')}">
        </div>
        <div>
          <label for="fotos">Fotos da sua visita (até ${MAX_FOTOS}) <span class="ajuda">Opcional. Não envie fotos com o rosto de outras pessoas.</span></label>
          <input type="file" id="fotos" accept="image/*" multiple>
        </div>
        <label style="font-weight:400;display:flex;gap:10px;align-items:flex-start">
          <input type="checkbox" id="regras" required style="width:22px;height:22px;margin-top:2px;flex:none">
          <span>Confirmo que visitei este lugar, que minha opinião é sincera e que não tenho ligação com o estabelecimento ou concorrentes. Sem ofensas, propaganda ou dados pessoais.</span>
        </label>
        <button class="botao botao-principal" type="submit">${minha ? 'Salvar alterações' : 'Publicar avaliação'}</button>
        <p id="av-msg" role="status" style="margin:0"></p>
      </form>`;

    const form = area.querySelector('form');
    form.querySelectorAll('.estrelas-entrada').forEach((grupo) => {
      const pintar = () => {
        const v = Number((grupo.querySelector('input:checked') || {}).value || 0);
        grupo.querySelectorAll('label').forEach((l, i) => l.classList.toggle('acesa', i < v));
        grupo.querySelector('.rotulo-nota').textContent = v ? ROT[v] : '';
      };
      grupo.addEventListener('change', pintar);
      pintar();
    });
    document.getElementById('sair').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('av-msg');
      const notas = {};
      for (const c of CATS) {
        const v = form.querySelector(`input[name="${c.id}"]:checked`);
        if (!v) { msg.className = 'aviso aviso-erro'; msg.textContent = `Falta dar nota para “${c.rotulo}”.`; form.querySelector(`input[name="${c.id}"]`).focus(); return; }
        notas['nota_' + c.id] = Number(v.value);
      }
      const nome = document.getElementById('nome-exib').value.trim();
      if (!nome) { msg.className = 'aviso aviso-erro'; msg.textContent = 'Escreva como seu nome deve aparecer.'; return; }
      if (!document.getElementById('regras').checked) { msg.className = 'aviso aviso-erro'; msg.textContent = 'Marque a confirmação antes de publicar.'; return; }
      const arquivos = [...document.getElementById('fotos').files].slice(0, MAX_FOTOS);
      const botao = form.querySelector('button[type=submit]');
      botao.disabled = true; msg.className = 'aviso'; msg.textContent = 'Enviando…';
      try {
        await sb.from('perfis').update({ nome_exibicao: nome }).eq('id', usuario.id);
        const registro = Object.assign({ estabelecimento_id: cafe.uuid, comentario: document.getElementById('comentario').value.trim() || null }, notas);
        const { data: salva, error } = minha
          ? await sb.from('avaliacoes').update(registro).eq('id', minha.id).select().single()
          : await sb.from('avaliacoes').insert(registro).select().single();
        if (error) throw error;
        for (const arq of arquivos) {
          const blob = await comprimir(arq, 1600);
          const caminho = `${usuario.id}/${salva.id}/${crypto.randomUUID()}.webp`;
          const up = await sb.storage.from('fotos').upload(caminho, blob, { contentType: 'image/webp', cacheControl: '31536000' });
          if (up.error) throw up.error;
          const url = sb.storage.from('fotos').getPublicUrl(caminho).data.publicUrl;
          const { error: ef } = await sb.from('fotos').insert({ estabelecimento_id: cafe.uuid, avaliacao_id: salva.id, url, origem: 'visitante', tipo: 'outro' });
          if (ef) throw ef;
        }
        msg.textContent = 'Obrigado! Sua avaliação foi publicada.';
        setTimeout(() => location.reload(), 1200);
      } catch (err) {
        console.error(err);
        botao.disabled = false;
        msg.className = 'aviso aviso-erro';
        msg.textContent = /limite/i.test(err.message || '') ? err.message : 'Não foi possível salvar. Verifique a internet e tente de novo.';
      }
    });
  }

  // Diminui a foto no próprio celular antes de enviar (mais rápido e economiza dados).
  function comprimir(arquivo, ladoMax) {
    return new Promise((ok, falha) => {
      const img = new Image();
      img.onload = () => {
        const esc = Math.min(1, ladoMax / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => (b ? ok(b) : falha(new Error('Falha ao preparar a foto'))), 'image/webp', 0.82);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => falha(new Error('Arquivo de imagem inválido'));
      img.src = URL.createObjectURL(arquivo);
    });
  }

  function montarCorrecao(sb, cafe, usuario, area) {
    area.innerHTML = '<button class="botao-texto" type="button" style="font-size:15px">Sugerir correção</button>';
    area.querySelector('button').addEventListener('click', () => {
      if (!usuario) { area.innerHTML = '<p class="aviso" style="margin:0">Para sugerir correções, entre com seu e-mail na área de avaliações.</p>'; return; }
      area.innerHTML = `<form class="formulario" style="padding:12px;gap:10px"><label for="correcao">O que está errado?</label>
        <textarea id="correcao" maxlength="1000" required placeholder="Ex.: o horário mudou, agora abre às 8h"></textarea>
        <button class="botao botao-principal botao-pequeno">Enviar</button></form>`;
      area.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const { error } = await sb.from('sugestoes_correcao').insert({ estabelecimento_id: cafe.uuid, texto: document.getElementById('correcao').value.trim() });
        area.innerHTML = error ? '<p class="aviso aviso-erro">Não foi possível enviar.</p>' : '<p class="aviso">Obrigado! Vamos conferir.</p>';
      });
    });
  }

  window.Avaliacoes = { montar };
})();

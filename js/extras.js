/* =====================================================================
   NOVIDADES DA CAFETERIA (dez/2026)
   1. Status "Aberto • Fecha às 20:00" / "Fechado • Abre às 08:00"
   2. Notas com xícaras, de 1 a 10
   3. Etiquetas votáveis ("Bom atendimento", "Tem Wi-Fi"...) com contador
   4. Abas Visão Geral | Cardápio | Avaliações, com fotos do cardápio ampliáveis

   Onde ficam os dados de cada visitante?
   Por enquanto, NO PRÓPRIO APARELHO da pessoa (como um caderninho só dela):
     - notas e votos: localStorage (chave "cafe77-meus-votos-v1")
     - fotos de cardápio enviadas: IndexedDB (banco "cafe77", gaveta "cardapio")
   Quando o Supabase for ligado, estas funções são o lugar de trocar "guardar no aparelho"
   por "guardar no banco". Os números iniciais (todos zerados) ficam em data/extras.js.
   ===================================================================== */
(function () {
  const C = window.Cafes;
  const { esc } = C;
  const CFG = window.CONFIG;
  const ESCALA = window.ESCALA_NOTA || 10;
  const TAGS = window.TAGS_VOTAVEIS || [];
  const ROT = window.ROTULOS_XICARAS || {};
  const EXTRAS = window.DADOS_EXTRAS || {};
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const virgula = (n) => Number(n).toFixed(1).replace('.', ',').replace(',0', '');

  // ---------- Caderninho do aparelho (localStorage) ----------
  const CHAVE = 'cafe77-meus-votos-v1';
  function ler() {
    try { const t = JSON.parse(localStorage.getItem(CHAVE)); if (t && t.notas && t.tags) return t; } catch (e) { /* vazio */ }
    return { notas: {}, tags: {} };
  }
  function gravar(d) { try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch (e) { /* aparelho sem espaço */ } }

  // ---------- 1. Horário de funcionamento ----------
  const minutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  const hora = (hhmm) => hhmm; // mostra sempre no formato 08:00

  /** Calcula se está aberta AGORA (pelo relógio do aparelho) e quando fecha/abre. */
  function statusHorario(cafe, agora) {
    const h = cafe.horarios;
    if (!h) return { tipo: 'desconhecido', texto: 'Horário a confirmar' };
    agora = agora || new Date();
    const dia = agora.getDay();
    const min = agora.getHours() * 60 + agora.getMinutes();
    const hoje = h[dia] || [];
    for (const [a, b] of hoje) {
      const fim = minutos(b) <= minutos(a) ? 24 * 60 + minutos(b) : minutos(b); // fecha depois da meia-noite
      if (min >= minutos(a) && min < fim) return { tipo: 'aberto', rotulo: 'Aberto', detalhe: `Fecha às ${hora(b)}` };
    }
    for (const [a] of hoje) if (minutos(a) > min) return { tipo: 'fechado', rotulo: 'Fechado', detalhe: `Abre às ${hora(a)}` };
    for (let i = 1; i <= 7; i++) {
      const d = (dia + i) % 7;
      const p = h[d] && h[d][0];
      if (p) return { tipo: 'fechado', rotulo: 'Fechado', detalhe: i === 1 ? `Abre amanhã às ${hora(p[0])}` : `Abre ${DIAS[d]} às ${hora(p[0])}` };
    }
    return { tipo: 'desconhecido', texto: 'Horário a confirmar' };
  }

  function htmlStatus(cafe) {
    const s = statusHorario(cafe);
    if (s.tipo === 'desconhecido') return `<span class="status-hora status-neutro">${SVG_RELOGIO}${esc(s.texto)}</span>`;
    const aviso = cafe.horarioConfirmado ? '' : ' title="Horário de fonte pública, ainda a confirmar com a cafeteria"';
    return `<span class="status-hora status-${s.tipo}"${aviso}><span class="status-ponto" aria-hidden="true"></span><strong>${s.rotulo}</strong> • ${esc(s.detalhe)}</span>`;
  }

  function htmlSemana(cafe) {
    if (!cafe.horarios) return '<p class="extra-vazio">Horário a confirmar. Ainda não encontramos o horário desta cafeteria em fonte confiável.</p>';
    const hoje = new Date().getDay();
    const ordem = [1, 2, 3, 4, 5, 6, 0];
    return `<ul class="semana">${ordem.map((d) => {
      const p = cafe.horarios[d];
      const txt = p && p.length ? p.map(([a, b]) => `${a}–${b}`).join(', ') : 'Fechado';
      return `<li${d === hoje ? ' class="hoje"' : ''}><span>${DIAS_CURTOS[d]}${d === hoje ? ' (hoje)' : ''}</span><span>${txt}</span></li>`;
    }).join('')}</ul>
    ${cafe.horarioConfirmado ? '' : `<p class="extra-obs">Fonte: ${esc(cafe.horarioFonte || 'site público')}. A confirmar com a cafeteria antes de ir.</p>`}`;
  }

  // ---------- 2. Xícaras ----------
  const SVG_XIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path class="alca" d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path class="fumaca" d="M8 3c-.8 1 .8 2 0 3M11 3c-.8 1 .8 2 0 3"/></svg>';
  const SVG_RELOGIO = '<svg class="icone-mini" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

  /** Fileira de 10 xícaras, preenchidas até a nota (aceita meia xícara). */
  function htmlXicaras(valor, classe) {
    let h = '';
    for (let i = 1; i <= ESCALA; i++) {
      const cheio = Math.max(0, Math.min(1, valor - (i - 1)));
      h += `<span class="xic">${SVG_XIC}<span class="xic-cheia" style="width:${Math.round(cheio * 100)}%">${SVG_XIC}</span></span>`;
    }
    return `<span class="xicaras ${classe || ''}" aria-hidden="true">${h}</span>`;
  }

  /** Nota da cafeteria: votos de base (data/extras.js) + a nota deste aparelho. */
  function calcularNota(cafe) {
    const base = cafe.notasBase || { soma: 0, total: 0 };
    const minha = ler().notas[cafe.id];
    const soma = base.soma + (minha ? minha.nota : 0);
    const total = base.total + (minha ? 1 : 0);
    cafe.nota = total ? soma / total : null;
    cafe.totalAvaliacoes = total;
    return cafe;
  }

  // Substitui a nota antiga (estrela, de 1 a 5) pela xícara, de 1 a 10, em todo o site.
  C.htmlNota = function (cafe, completo) {
    if (cafe.nota == null || !cafe.totalAvaliacoes) return '';
    const n = virgula(cafe.nota);
    const qtd = completo ? ` <span style="font-weight:400;color:var(--texto-suave)">(${cafe.totalAvaliacoes} ${cafe.totalAvaliacoes === 1 ? 'avaliação' : 'avaliações'})</span>` : '';
    return `<span class="nota" aria-label="Nota ${n} de ${ESCALA}"><span class="nota-xic" aria-hidden="true">${SVG_XIC}</span>${n} / ${ESCALA}${qtd}</span>`;
  };

  // ---------- 3. Etiquetas votáveis ----------
  function contagemTags(cafe) {
    const meus = ler().tags[cafe.id] || {};
    const base = cafe.votosTags || {};
    return TAGS.map((t, i) => ({ ...t, ordem: i, n: (base[t.id] || 0) + (meus[t.id] ? 1 : 0), meu: !!meus[t.id] }));
  }
  function maisVotadas(cafe, qtd) {
    return contagemTags(cafe).filter((t) => t.n > 0).sort((a, b) => b.n - a.n || a.ordem - b.ordem).slice(0, qtd);
  }
  function votarTag(cafe, tagId) {
    const d = ler();
    const meus = d.tags[cafe.id] = d.tags[cafe.id] || {};
    const tag = TAGS.find((t) => t.id === tagId);
    if (meus[tagId]) delete meus[tagId];
    else {
      if (tag && tag.exclusivo) TAGS.filter((t) => t.exclusivo === tag.exclusivo).forEach((t) => delete meus[t.id]);
      meus[tagId] = true;
    }
    gravar(d);
  }
  const htmlPilula = (t, votavel) => votavel
    ? `<button type="button" class="pilula" data-tag="${t.id}" aria-pressed="${t.meu}">${esc(t.rotulo)}<span class="pilula-n" aria-label="${t.n} ${t.n === 1 ? 'voto' : 'votos'}">${t.n}</span></button>`
    : `<span class="pilula pilula-fixa">${esc(t.rotulo)}<span class="pilula-n">${t.n}</span></span>`;

  // ---------- 4. Fotos do cardápio (IndexedDB) ----------
  let promessaBanco = null;
  function banco() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('Este navegador não guarda fotos.'));
    if (!promessaBanco) {
      promessaBanco = new Promise((ok, falha) => {
        const r = indexedDB.open('cafe77', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('cardapio', { keyPath: 'id', autoIncrement: true }).createIndex('cafe', 'cafe');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => falha(r.error);
      });
    }
    return promessaBanco;
  }
  async function fotosEnviadas(cafeId) {
    try {
      const db = await banco();
      return await new Promise((ok, falha) => {
        const r = db.transaction('cardapio').objectStore('cardapio').index('cafe').getAll(cafeId);
        r.onsuccess = () => ok(r.result || []); r.onerror = () => falha(r.error);
      });
    } catch (e) { return []; }
  }
  async function guardarFoto(cafeId, blob) {
    const db = await banco();
    return new Promise((ok, falha) => {
      const t = db.transaction('cardapio', 'readwrite');
      t.objectStore('cardapio').add({ cafe: cafeId, blob, data: new Date().toISOString() });
      t.oncomplete = ok; t.onerror = () => falha(t.error);
    });
  }
  async function apagarFoto(id) {
    const db = await banco();
    return new Promise((ok, falha) => {
      const t = db.transaction('cardapio', 'readwrite');
      t.objectStore('cardapio').delete(id);
      t.oncomplete = ok; t.onerror = () => falha(t.error);
    });
  }
  // Diminui a foto no próprio celular (cardápio continua legível, mas pesa bem menos).
  function comprimir(arquivo, ladoMax) {
    return new Promise((ok, falha) => {
      const img = new Image();
      img.onload = () => {
        const f = Math.min(1, ladoMax / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => (b ? ok(b) : falha(new Error('Falha ao preparar a foto'))), 'image/jpeg', 0.85);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => falha(new Error('Arquivo de imagem inválido'));
      img.src = URL.createObjectURL(arquivo);
    });
  }

  // ---------- Visualizador de fotos em tela cheia (com ampliar) ----------
  let lb = null;
  function abrirFoto(fotos, indice, aoApagar) {
    if (!lb) {
      lb = document.createElement('div');
      lb.className = 'lightbox';
      lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Foto do cardápio');
      lb.innerHTML = `
        <div class="lightbox-barra">
          <span class="lightbox-contador"></span>
          <span class="lightbox-botoes">
            <button type="button" class="lightbox-btn" data-lb="apagar">Apagar</button>
            <button type="button" class="lightbox-btn" data-lb="zoom">Ampliar</button>
            <button type="button" class="lightbox-btn lightbox-fechar" data-lb="fechar" aria-label="Fechar">${C.SVG.x}</button>
          </span>
        </div>
        <div class="lightbox-area"><img alt=""></div>
        <p class="lightbox-legenda"></p>
        <button type="button" class="lightbox-seta esq" data-lb="ant" aria-label="Foto anterior">${C.SVG.seta}</button>
        <button type="button" class="lightbox-seta dir" data-lb="prox" aria-label="Próxima foto">${C.SVG.setaDir}</button>`;
      document.body.appendChild(lb);
      lb.addEventListener('click', (e) => {
        const b = e.target.closest('[data-lb]');
        if (e.target.tagName === 'IMG') return alternarZoom(e);
        if (!b) { if (e.target === lb || e.target.classList.contains('lightbox-area')) fechar(); return; }
        const acao = b.dataset.lb;
        if (acao === 'fechar') fechar();
        if (acao === 'zoom') alternarZoom();
        if (acao === 'ant') mostrar(lb._i - 1);
        if (acao === 'prox') mostrar(lb._i + 1);
        if (acao === 'apagar' && lb._aoApagar) {
          const f = lb._fotos[lb._i];
          if (f.idLocal != null) { lb._aoApagar(f); fechar(); }
        }
      });
      // "capture" + stopPropagation: o Esc fecha só a foto, sem fechar também o cartão da cafeteria.
      document.addEventListener('keydown', (e) => {
        if (!lb || lb.hidden) return;
        if (e.key === 'Escape') { e.stopPropagation(); fechar(); }
        if (e.key === 'ArrowLeft') mostrar(lb._i - 1);
        if (e.key === 'ArrowRight') mostrar(lb._i + 1);
      }, true);
    }
    function alternarZoom(e) {
      const area = lb.querySelector('.lightbox-area');
      const img = area.querySelector('img');
      const antes = img.getBoundingClientRect();
      const ampliar = !area.classList.contains('ampliada');
      area.classList.toggle('ampliada', ampliar);
      lb.querySelector('[data-lb="zoom"]').textContent = ampliar ? 'Reduzir' : 'Ampliar';
      if (ampliar && e) { // amplia no ponto tocado
        const fx = (e.clientX - antes.left) / antes.width, fy = (e.clientY - antes.top) / antes.height;
        area.scrollLeft = img.offsetWidth * fx - area.clientWidth / 2;
        area.scrollTop = img.offsetHeight * fy - area.clientHeight / 2;
      }
    }
    function mostrar(i) {
      const fs = lb._fotos;
      lb._i = (i + fs.length) % fs.length;
      const f = fs[lb._i];
      const area = lb.querySelector('.lightbox-area');
      area.classList.remove('ampliada'); area.scrollTop = 0; area.scrollLeft = 0;
      lb.querySelector('[data-lb="zoom"]').textContent = 'Ampliar';
      const img = lb.querySelector('img');
      img.src = f.url; img.alt = f.legenda || 'Foto do cardápio';
      lb.querySelector('.lightbox-contador').textContent = fs.length > 1 ? `${lb._i + 1} / ${fs.length}` : '';
      lb.querySelector('.lightbox-legenda').textContent = f.legenda || '';
      lb.querySelector('[data-lb="apagar"]').hidden = f.idLocal == null;
      lb.querySelectorAll('.lightbox-seta').forEach((s) => { s.hidden = fs.length < 2; });
    }
    function fechar() {
      lb.hidden = true;
      document.documentElement.classList.remove('sem-rolagem');
      if (lb._voltarFoco) lb._voltarFoco.focus();
    }
    lb._fotos = fotos; lb._aoApagar = aoApagar; lb._voltarFoco = document.activeElement;
    lb.hidden = false;
    document.documentElement.classList.add('sem-rolagem');
    mostrar(indice);
    lb.querySelector('[data-lb="fechar"]').focus();
  }

  // ---------- As abas: Visão Geral | Cardápio | Avaliações ----------
  let contadorAbas = 0;
  function montarAbas(cafe, alvo) {
    const n = ++contadorAbas;
    const abas = [['geral', 'Visão Geral'], ['cardapio', 'Cardápio'], ['avaliacoes', 'Avaliações']];
    alvo.innerHTML = `
      <div class="abas" role="tablist" aria-label="Detalhes de ${esc(cafe.nome)}">
        ${abas.map(([id, r], i) => `<button type="button" role="tab" class="aba" id="aba-${n}-${id}" data-aba="${id}" aria-controls="painel-${n}-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${r}</button>`).join('')}
      </div>
      ${abas.map(([id], i) => `<div class="aba-painel" role="tabpanel" id="painel-${n}-${id}" aria-labelledby="aba-${n}-${id}" tabindex="0" ${i ? 'hidden' : ''}></div>`).join('')}`;
    const painel = (id) => alvo.querySelector(`#painel-${n}-${id}`);
    const desenhar = {
      geral: () => desenharGeral(cafe, painel('geral'), () => trocar('avaliacoes')),
      cardapio: () => desenharCardapio(cafe, painel('cardapio')),
      avaliacoes: () => desenharAvaliacoes(cafe, painel('avaliacoes'), () => desenharGeral(cafe, painel('geral'), () => trocar('avaliacoes')))
    };
    function trocar(id, focar) {
      alvo.querySelectorAll('.aba').forEach((b) => {
        const sel = b.dataset.aba === id;
        b.setAttribute('aria-selected', sel); b.tabIndex = sel ? 0 : -1;
        if (sel && focar) b.focus();
      });
      abas.forEach(([a]) => { painel(a).hidden = a !== id; });
      desenhar[id]();
    }
    alvo.querySelector('.abas').addEventListener('click', (e) => { const b = e.target.closest('.aba'); if (b) trocar(b.dataset.aba); });
    alvo.querySelector('.abas').addEventListener('keydown', (e) => {
      const ids = abas.map((a) => a[0]);
      const atual = ids.indexOf(alvo.querySelector('.aba[aria-selected="true"]').dataset.aba);
      if (e.key === 'ArrowRight') { e.preventDefault(); trocar(ids[(atual + 1) % 3], true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); trocar(ids[(atual + 2) % 3], true); }
    });
    desenhar.geral();
  }

  function htmlResumoNota(cafe) {
    calcularNota(cafe);
    if (!cafe.totalAvaliacoes) return `<div class="resumo-xic">${htmlXicaras(0)}<span class="resumo-xic-txt">Ainda sem notas</span></div>`;
    return `<div class="resumo-xic" aria-label="Nota ${virgula(cafe.nota)} de ${ESCALA}">${htmlXicaras(cafe.nota)}
      <span class="resumo-xic-txt"><strong>${virgula(cafe.nota)} / ${ESCALA}</strong> · ${cafe.totalAvaliacoes} ${cafe.totalAvaliacoes === 1 ? 'avaliação' : 'avaliações'}</span></div>`;
  }

  function desenharGeral(cafe, p, irAvaliar) {
    const top = maisVotadas(cafe, 3);
    p.innerHTML = `
      <h3 class="extra-titulo">Nota dos visitantes</h3>
      ${htmlResumoNota(cafe)}
      <h3 class="extra-titulo">Mais votadas</h3>
      ${top.length ? `<div class="pilulas">${top.map((t) => htmlPilula(t, false)).join('')}</div>`
        : '<p class="extra-vazio">Ninguém votou ainda.</p>'}
      <button type="button" class="botao-texto extra-link" data-ir-avaliar>${cafe.totalAvaliacoes ? 'Ver e votar nas avaliações' : 'Dar a primeira nota'}</button>
      <h3 class="extra-titulo">Horário</h3>
      ${htmlSemana(cafe)}`;
    p.querySelector('[data-ir-avaliar]').addEventListener('click', irAvaliar);
  }

  async function desenharCardapio(cafe, p) {
    const fixas = [...(cafe.cardapioFotos || [])];
    if (CFG.fotosDemo && cafe.demo) fixas.push(...cafe.demo.cardapio);
    p.innerHTML = '<p class="extra-vazio">Carregando fotos…</p>';
    const enviadas = await fotosEnviadas(cafe.id);
    (p._urls || []).forEach((u) => URL.revokeObjectURL(u));
    p._urls = [];
    const minhas = enviadas.map((f) => { const url = URL.createObjectURL(f.blob); p._urls.push(url); return { url, legenda: 'Enviada por você', idLocal: f.id }; });
    const todas = [...minhas, ...fixas];
    p.innerHTML = `
      ${todas.length ? `<div class="cardapio-grade">${todas.map((f, i) => `
        <button type="button" class="cardapio-mini" data-i="${i}" aria-label="Ampliar ${esc(f.legenda || 'foto do cardápio')}">
          <img src="${esc(f.url)}" alt="" loading="lazy">
          ${f.demo ? '<span class="cardapio-selo">Ilustrativo</span>' : f.idLocal != null ? '<span class="cardapio-selo">Sua foto</span>' : ''}
        </button>`).join('')}</div>
        <p class="extra-obs">Toque numa foto para ampliar e ler.</p>`
        : '<p class="extra-vazio">Ainda não temos o cardápio desta cafeteria.</p>'}
      <label class="botao botao-pequeno cardapio-enviar">
        <svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>
        Enviar foto do cardápio
        <input type="file" accept="image/*" multiple class="so-leitor">
      </label>
      <p class="extra-obs" role="status" data-msg>Por enquanto, as fotos que você enviar ficam guardadas só neste aparelho.</p>`;
    p.querySelectorAll('.cardapio-mini').forEach((b) => b.addEventListener('click', () =>
      abrirFoto(todas, Number(b.dataset.i), async (f) => { await apagarFoto(f.idLocal); desenharCardapio(cafe, p); })));
    p.querySelector('input[type=file]').addEventListener('change', async (e) => {
      const arquivos = [...e.target.files].slice(0, 6);
      if (!arquivos.length) return;
      const msg = p.querySelector('[data-msg]');
      msg.textContent = 'Guardando…';
      try {
        for (const a of arquivos) await guardarFoto(cafe.id, await comprimir(a, 1800));
        await desenharCardapio(cafe, p);
        p.querySelector('[data-msg]').textContent = arquivos.length > 1 ? 'Fotos guardadas!' : 'Foto guardada!';
      } catch (err) {
        console.error(err);
        msg.textContent = 'Não foi possível guardar a foto. Tente outra imagem.';
      }
    });
  }

  function desenharAvaliacoes(cafe, p, aoMudar) {
    const d = ler();
    const minha = d.notas[cafe.id];
    const tags = contagemTags(cafe).sort((a, b) => b.n - a.n || a.ordem - b.ordem);
    let escolhida = minha ? minha.nota : 0;
    p.innerHTML = `
      <h3 class="extra-titulo">Nota dos visitantes</h3>
      <div data-resumo>${htmlResumoNota(cafe)}</div>

      <form class="form-xic" novalidate>
        <fieldset>
          <legend class="extra-titulo">${minha ? 'Sua nota' : 'Dê sua nota'}</legend>
          <div class="xic-entrada" role="radiogroup" aria-label="Nota de 1 a ${ESCALA}">
            ${Array.from({ length: ESCALA }, (_, i) => i + 1).map((v) => `<button type="button" role="radio" class="xic-botao" data-v="${v}" aria-checked="${v === escolhida}" aria-label="${v} de ${ESCALA}: ${ROT[v] || ''}" tabindex="${v === (escolhida || 1) ? 0 : -1}"><span class="xic">${SVG_XIC}</span></button>`).join('')}
          </div>
          <span class="xic-rotulo" aria-live="polite"></span>
        </fieldset>
        <label class="so-leitor" for="coment-${cafe.id}">Comentário</label>
        <textarea id="coment-${cafe.id}" class="xic-comentario" maxlength="600" placeholder="Conte como foi (opcional)">${esc(minha ? minha.comentario || '' : '')}</textarea>
        <div class="xic-acoes">
          <button type="submit" class="botao botao-principal botao-pequeno">${minha ? 'Salvar alterações' : 'Salvar nota'}</button>
          ${minha ? '<button type="button" class="botao-texto" data-apagar>Apagar minha nota</button>' : ''}
        </div>
        <p class="extra-obs" role="status" data-msg></p>
      </form>

      <h3 class="extra-titulo">O que se destaca aqui?</h3>
      <p class="extra-obs" style="margin-top:-4px">Toque para votar (toque de novo para desfazer).</p>
      <div class="pilulas" data-tags>${tags.map((t) => htmlPilula(t, true)).join('')}</div>
      <p class="extra-obs">Por enquanto, sua nota e seus votos ficam guardados só neste aparelho.</p>
      <div data-supabase></div>`;

    const form = p.querySelector('form');
    const botoes = [...form.querySelectorAll('.xic-botao')];
    const rotulo = form.querySelector('.xic-rotulo');
    const pintar = (v) => {
      botoes.forEach((b) => b.classList.toggle('acesa', Number(b.dataset.v) <= v));
      rotulo.textContent = v ? `${v} / ${ESCALA} · ${ROT[v] || ''}` : 'Toque numa xícara';
    };
    const escolher = (v, focar) => {
      escolhida = v;
      botoes.forEach((b) => { const s = Number(b.dataset.v) === v; b.setAttribute('aria-checked', s); b.tabIndex = s ? 0 : -1; if (s && focar) b.focus(); });
      pintar(v);
    };
    botoes.forEach((b) => {
      b.addEventListener('click', () => escolher(Number(b.dataset.v)));
      b.addEventListener('mouseenter', () => pintar(Number(b.dataset.v)));
      b.addEventListener('mouseleave', () => pintar(escolhida));
      b.addEventListener('keydown', (e) => {
        const v = Number(b.dataset.v);
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); escolher(Math.min(ESCALA, v + 1), true); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); escolher(Math.max(1, v - 1), true); }
      });
    });
    pintar(escolhida);

    const avisarMudanca = () => {
      calcularNota(cafe);
      p.querySelector('[data-resumo]').innerHTML = htmlResumoNota(cafe);
      if (aoMudar) aoMudar();
      document.dispatchEvent(new CustomEvent('cafe77:mudou', { detail: { id: cafe.id } }));
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const msg = form.querySelector('[data-msg]');
      if (!escolhida) { msg.textContent = 'Escolha de 1 a 10 xícaras antes de salvar.'; botoes[0].focus(); return; }
      const dd = ler();
      dd.notas[cafe.id] = { nota: escolhida, comentario: form.querySelector('textarea').value.trim() || null, data: new Date().toISOString() };
      gravar(dd);
      avisarMudanca();
      desenharAvaliacoes(cafe, p, aoMudar);
      p.querySelector('[data-msg]').textContent = 'Nota salva. Obrigado!';
    });
    const apagar = form.querySelector('[data-apagar]');
    if (apagar) apagar.addEventListener('click', () => {
      const dd = ler(); delete dd.notas[cafe.id]; gravar(dd);
      avisarMudanca();
      desenharAvaliacoes(cafe, p, aoMudar);
    });

    p.querySelector('[data-tags]').addEventListener('click', (e) => {
      const b = e.target.closest('.pilula[data-tag]');
      if (!b) return;
      votarTag(cafe, b.dataset.tag);
      // Atualiza os números sem mudar a ordem (assim a pílula não "foge" do dedo).
      const novas = contagemTags(cafe);
      p.querySelectorAll('.pilula[data-tag]').forEach((el) => {
        const t = novas.find((x) => x.id === el.dataset.tag);
        el.setAttribute('aria-pressed', t.meu);
        const nEl = el.querySelector('.pilula-n');
        nEl.textContent = t.n; nEl.setAttribute('aria-label', `${t.n} ${t.n === 1 ? 'voto' : 'votos'}`);
      });
      if (aoMudar) aoMudar();
    });

    // Se o banco de dados (Supabase) estiver ligado, mostra também as avaliações de lá.
    if (C.temSupabase() && cafe.uuid && window.Avaliacoes) window.Avaliacoes.montar(cafe, p.querySelector('[data-supabase]'));
  }

  // ---------- Junta tudo às cafeterias carregadas ----------
  function completar(cafe) {
    const x = EXTRAS[cafe.id] || {};
    cafe.horarios = cafe.horarios || x.horarios || null;
    cafe.horarioFonte = x.horarioFonte || cafe.horarioFonte;
    cafe.horarioConfirmado = !!x.horarioConfirmado;
    cafe.googlePlaceId = x.googlePlaceId || null;
    cafe.votosTags = x.votosTags || {};
    cafe.notasBase = x.notas || { soma: 0, total: 0 };
    cafe.cardapioFotos = x.cardapioFotos || [];
    cafe.demo = x.demo || null;
    if (CFG.fotosDemo && cafe.demo && !(cafe.fotos && cafe.fotos.length)) cafe.fotos = cafe.demo.fotos;
    return calcularNota(cafe);
  }
  const original = C.cafeteriasPublicas;
  C.cafeteriasPublicas = async function () { return (await original.apply(this, arguments)).map(completar); };

  window.Extras = { statusHorario, htmlStatus, htmlXicaras, montarAbas, calcularNota, maisVotadas, abrirFoto };
})();

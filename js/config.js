/* =====================================================================
   CONFIGURAÇÕES DO SITE
   Este é o único arquivo que você precisa mexer para ligar os serviços.
   Pense nele como o "painel de interruptores" do site.
   ===================================================================== */
window.CONFIG = {
  // Nome que aparece no topo do site e na aba do navegador.
  nomeSite: 'Café 77',

  // Cidade atual. No futuro, outras cidades entram numa lista aqui.
  cidade: {
    id: 'vitoria-da-conquista',
    nome: 'Vitória da Conquista',
    uf: 'BA',
    centro: [-14.8640, -40.8370], // latitude, longitude do centro do mapa
    zoom: 14
  },

  // Desenho das ruas do mapa. Alternativa externa (precisa de internet): ladrilhos da Esri abaixo,
  // ou OpenStreetMap ('https://tile.openstreetmap.org/{z}/{x}/{y}.png') quando o site tiver endereço próprio.
  mapa: {
    // 'embutido' = o site desenha as ruas sozinho (arquivo data/mapa-base.js). Funciona em qualquer lugar.
    // Outro valor = usa os ladrilhos do endereço abaixo (precisa de internet).
    fonte: 'embutido',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    atribuicao: 'Mapa &copy; Esri, HERE, Garmin, &copy; colaboradores do OpenStreetMap',
    zoomMaximo: 18
  },

  // BANCO DE DADOS (Supabase) — necessário para avaliações, login, fotos de visitantes e denúncias.
  // Enquanto estiver vazio, o site funciona em "modo local": mostra as cafeterias do arquivo
  // data/cafeterias.js e avisa que as avaliações ainda não estão ativadas.
  // A "chave pública" (anon key) PODE ficar aqui: ela é feita para ir ao navegador.
  // NUNCA coloque aqui a "service_role key" (essa é secreta).
  supabase: {
    url: '',
    chavePublica: ''
  }
};

/* Vocabulário de características usado nos filtros e no cadastro.
   Para criar uma nova característica, basta acrescentar uma linha. */
window.CARACTERISTICAS = [
  { id: 'estudar-trabalhar', rotulo: 'Bom para estudar ou trabalhar', curto: 'Estudar e trabalhar', grupo: 'uso' },
  { id: 'encontros',         rotulo: 'Bom para encontros',            curto: 'Encontros',          grupo: 'uso' },
  { id: 'familia',           rotulo: 'Bom para ir com a família',     curto: 'Família',            grupo: 'uso' },
  { id: 'aconchegante',      rotulo: 'Ambiente aconchegante',         curto: 'Aconchegante',       grupo: 'ambiente' },
  { id: 'silencioso',        rotulo: 'Ambiente silencioso',           curto: 'Silencioso',         grupo: 'ambiente' },
  { id: 'ao-ar-livre',       rotulo: 'Mesas ao ar livre',             curto: 'Ao ar livre',        grupo: 'ambiente' },
  { id: 'wifi',              rotulo: 'Tem Wi-Fi',                     curto: 'Wi-Fi',              grupo: 'ambiente' },
  { id: 'cafe-especial',     rotulo: 'Cafés especiais',               curto: 'Café especial',      grupo: 'comida' },
  { id: 'doces',             rotulo: 'Doces e bolos',                 curto: 'Doces',              grupo: 'comida' },
  { id: 'salgados',          rotulo: 'Salgados e lanches',            curto: 'Salgados',           grupo: 'comida' },
  { id: 'refeicoes',         rotulo: 'Almoço ou refeições',           curto: 'Refeições',          grupo: 'comida' },
  { id: 'vegano',            rotulo: 'Opções veganas',                curto: 'Vegano',             grupo: 'comida' }
];

window.GRUPOS_CARACTERISTICAS = {
  uso: 'Para quê',
  ambiente: 'Ambiente',
  comida: 'Comidas e bebidas'
};

window.FAIXAS_PRECO = {
  1: { simbolo: '$',    rotulo: 'Econômico' },
  2: { simbolo: '$$',   rotulo: 'Moderado' },
  3: { simbolo: '$$$',  rotulo: 'Mais caro' }
};

window.CATEGORIAS_AVALIACAO = [
  { id: 'atendimento',     rotulo: 'Atendimento',      pergunta: 'A equipe foi educada, atenciosa e prestativa?' },
  { id: 'comida',          rotulo: 'Comida e bebidas', pergunta: 'Os produtos estavam saborosos e com boa qualidade?' },
  { id: 'ambiente',        rotulo: 'Ambiente',         pergunta: 'O local era agradável, confortável e bem cuidado?' },
  { id: 'custo_beneficio', rotulo: 'Custo-benefício',  pergunta: 'O preço correspondeu à experiência?' },
  { id: 'geral',           rotulo: 'Experiência geral', pergunta: 'Qual foi sua impressão final da visita?' }
];

window.ROTULOS_ESTRELAS = { 1: 'Ruim', 2: 'Fraco', 3: 'Bom', 4: 'Muito bom', 5: 'Excelente' };

/* ---------------------------------------------------------------------
   NOVIDADES (dez/2026): notas com xícaras, etiquetas votáveis, cardápio
   --------------------------------------------------------------------- */

// Escala da nota com xícaras: de 1 a 10.
window.ESCALA_NOTA = 10;

// Mostrar as fotos ilustrativas (desenhos de exemplo, NÃO são das cafeterias reais)?
// Quando as fotos de verdade chegarem, troque para false e elas somem do site inteiro.
window.CONFIG.fotosDemo = true;

/* Etiquetas que os visitantes podem votar (as "pílulas" com contador).
   "exclusivo": dentro do mesmo grupo, a pessoa só pode votar em UMA opção
   (ex.: ou "Cardápio grande" ou "Cardápio pequeno").
   "google": nome parecido usado pelo Google, para ligar com a Google Places API no futuro. */
window.TAGS_VOTAVEIS = [
  { id: 'bom-atendimento',   rotulo: 'Bom atendimento' },
  { id: 'comida-saborosa',   rotulo: 'Comida saborosa' },
  { id: 'cafe-especial',     rotulo: 'Café especial' },
  { id: 'aconchegante',      rotulo: 'Aconchegante' },
  { id: 'wifi',              rotulo: 'Tem Wi-Fi' },
  { id: 'estudar-trabalhar', rotulo: 'Bom para estudar' },
  { id: 'criancas',          rotulo: 'Bom para crianças' },
  { id: 'instagramavel',     rotulo: 'Instagramável' },
  { id: 'estacionar',        rotulo: 'Fácil de estacionar' },
  { id: 'pet-friendly',      rotulo: 'Aceita pets' },
  { id: 'cardapio-grande',   rotulo: 'Cardápio grande',  exclusivo: 'cardapio' },
  { id: 'cardapio-pequeno',  rotulo: 'Cardápio pequeno', exclusivo: 'cardapio' },
  { id: 'custo-1',           rotulo: 'Custo-benefício $',   exclusivo: 'custo' },
  { id: 'custo-2',           rotulo: 'Custo-benefício $$',  exclusivo: 'custo' },
  { id: 'custo-3',           rotulo: 'Custo-benefício $$$', exclusivo: 'custo' }
];

window.ROTULOS_XICARAS = {
  1: 'Péssimo', 2: 'Muito ruim', 3: 'Ruim', 4: 'Fraco', 5: 'Regular',
  6: 'Bom', 7: 'Muito bom', 8: 'Ótimo', 9: 'Excelente', 10: 'Perfeito'
};

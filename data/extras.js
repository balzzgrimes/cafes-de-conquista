/* =====================================================================
   DADOS EXTRAS DAS CAFETERIAS: horários, votos de etiquetas, notas, cardápio.

   HORÁRIOS — formato: dia da semana -> lista de períodos [abre, fecha].
     Dias: 0 = domingo, 1 = segunda, 2 = terça, 3 = quarta, 4 = quinta, 5 = sexta, 6 = sábado.
     Dia que não aparece = fechado.  Ex.: 1: [['08:00','12:00'], ['14:00','18:00']]
     confirmado: false = veio de site público e ainda não foi conferido com a cafeteria.
     Cafeteria sem "horarios" mostra "Horário a confirmar".

   VOTOS E NOTAS — começam zerados de propósito: só contam votos de visitantes de verdade.
     Quando o site for ligado à Google Places API, preencha "googlePlaceId" e os números
     de "votosTags" e "notas" podem vir de lá (a estrutura já está pronta).
   ===================================================================== */
(function () {
  const seg_sex = (a, b) => ({ 1: [[a, b]], 2: [[a, b]], 3: [[a, b]], 4: [[a, b]], 5: [[a, b]] });
  const ter_sex = (a, b) => ({ 2: [[a, b]], 3: [[a, b]], 4: [[a, b]], 5: [[a, b]] });

  const horarios = {
    'jardins-cafe':        { fonte: 'Locais do Brasil', dias: Object.assign(seg_sex('15:00', '22:00'), { 6: [['15:00', '22:00']] }) },
    'de-cafe-e-lanches':   { fonte: 'Locais do Brasil', dias: Object.assign(seg_sex('07:00', '18:00'), { 6: [['07:00', '12:00']] }) },
    'labalaria-coffee':    { fonte: 'Locais do Brasil', dias: Object.assign(ter_sex('11:00', '20:00'), { 6: [['11:00', '20:00']], 0: [['11:00', '20:00']] }) },
    'cafe-do-vo-boca':     { fonte: 'Locais do Brasil', dias: Object.assign(seg_sex('07:30', '17:30'), { 6: [['07:00', '13:00']] }) },
    'rup-cafe-race':       { fonte: 'Wanderlog',        dias: Object.assign(ter_sex('07:30', '22:00'), { 6: [['07:30', '22:00']], 0: [['15:00', '22:00']] }) },
    'coffee-e-cia':        { fonte: 'Locais do Brasil', dias: Object.assign(seg_sex('09:00', '18:00'), { 6: [['09:00', '13:00']] }) },
    'la-cafeteria-gourmet':{ fonte: 'Locais do Brasil', dias: Object.assign(ter_sex('05:00', '22:00'), { 6: [['12:00', '22:00']], 0: [['12:00', '22:00']] }) },
    'lux-cafe':            { fonte: 'Locais do Brasil', dias: { 1: [['08:00', '12:00'], ['14:00', '18:00']], 2: [['08:00', '12:00'], ['14:00', '18:00']], 3: [['08:00', '12:00'], ['14:00', '18:00']], 4: [['08:00', '12:00'], ['14:00', '18:00']], 5: [['08:00', '12:00'], ['14:00', '18:00']], 6: [['08:00', '12:00']] } },
    'cafefit':             { fonte: 'Wanderlog',        dias: Object.assign(ter_sex('15:00', '21:00'), { 6: [['09:00', '19:00']], 0: [['09:00', '19:00']] }) }
  };

  // Fotos ilustrativas (desenhos feitos para este site; não mostram as cafeterias reais).
  // Cada cafeteria recebe uma combinação diferente só para dar variedade.
  const AMBIENTES = ['ambiente-1', 'ambiente-2', 'ambiente-3', 'ambiente-4'];
  const CARDAPIOS = ['cardapio-1', 'cardapio-2', 'cardapio-3'];

  const ids = (window.DADOS_CAFETERIAS || []).map((c) => c.id);
  const extras = {};
  ids.forEach((id, i) => {
    extras[id] = {
      googlePlaceId: null,           // ex.: 'ChIJ...' quando ligar a Google Places API
      horarios: horarios[id] ? horarios[id].dias : null,
      horarioFonte: horarios[id] ? horarios[id].fonte : null,
      horarioConfirmado: false,
      votosTags: {},                 // ex.: { 'bom-atendimento': 12 }
      notas: { soma: 0, total: 0 },  // soma das notas (1 a 10) e quantas pessoas avaliaram
      cardapioFotos: [],             // fotos reais do cardápio: { url, legenda, credito }
      demo: {
        fotos: [AMBIENTES[i % 4], AMBIENTES[(i + 1) % 4]].map((n, k) => ({
          url: `img/demo/${n}.svg`, demo: true // a própria imagem já traz o selo "Foto ilustrativa"
        })),
        cardapio: [CARDAPIOS[i % 3], CARDAPIOS[(i + 1) % 3]].map((n, k) => ({
          url: `img/demo/${n}.svg`, legenda: `Cardápio ilustrativo ${k + 1}`, demo: true
        }))
      }
    };
  });
  window.DADOS_EXTRAS = extras;
})();

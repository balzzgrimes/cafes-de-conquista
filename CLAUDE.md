# Café 77: mapa das cafeterias de Vitória da Conquista (BA)

Instruções para o Claude. O guia para pessoas é o `LEIA-ME.md`.

## Como falar com o dono do projeto
- Responda em português do Brasil, sem supor conhecimento de programação.
- Explique termos técnicos com uma comparação ou um exemplo curto.

## O que é
Site estático em HTML, CSS e JavaScript puro. Não há framework, `package.json`, instalação nem etapa de build.
Tudo precisa continuar funcionando ao abrir `index.html` com dois cliques (`file://`): nada de `import`/`export` ou `fetch` de arquivos locais.

## Onde mexer
- `js/config.js`: nome do site, mapa, características, etiquetas votáveis, `fotosDemo`, Supabase.
- `data/cafeterias.js`: cadastro das cafeterias. `data/extras.js`: horários, votos iniciais, `googlePlaceId`.
- `js/dados.js`: funções comuns (`window.Cafes`) e escolha entre modo local e Supabase.
- `js/mapa.js`: página inicial. `js/cafeteria.js`: página da cafeteria. `js/admin.js`: administração.
- `js/extras.js`: aberto/fechado, notas com xícaras, etiquetas e abas.
- `css/estilo.css`: cores e medidas são variáveis em `:root`; use-as em vez de valores soltos.
- `data/mapa-base.js` (ruas, arquivo enorme) e `vendor/` (Leaflet): não edite à mão nem leia inteiros.

## Regras do código
- Nomes, comentários e textos da tela em português.
- Os arquivos se comunicam por `window.*`; a ordem das tags `<script>` no HTML importa.
- Use `esc()` de `window.Cafes` ao colocar dados dentro de HTML.
- Ao mudar CSS, JS, dados ou imagens, aumente o número `?v=` em `index.html`, `cafeteria.html` e `admin.html`, para o navegador não mostrar a versão antiga. Há também `?v=` do `sem-foto.svg` em `js/mapa.js` e `js/dados.js`.

## Regras do conteúdo
- Nunca invente horário, nota, preço, foto ou endereço. Dado desconhecido fica `null` ou "a confirmar".
- Votos e notas começam zerados. Toda foto real precisa de crédito e autorização.
- Horário novo em `data/extras.js` leva a `fonte`.
- Patrocínio não altera nota.
- Nunca coloque a chave `service_role` do Supabase no projeto; só a chave pública (`anon`) vai em `js/config.js`.

## Conferir antes de entregar
- Sintaxe: `for f in js/*.js data/*.js; do node --check "$f" || echo "ERRO em $f"; done`
- Não há testes automáticos. Para mudanças visuais, abra no Chromium (Playwright) em tela de computador e de celular (412×915) e veja se há erros no console.
- Se `data/cafeterias.js` mudar, gere de novo o SQL: `node ferramentas/gerar_seed.js data/cafeterias.js supabase/dados-iniciais.sql`
- Se mudar algo que o `LEIA-ME.md` descreve, atualize-o também.

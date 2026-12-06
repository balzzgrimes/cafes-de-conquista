# Cafés de Conquista: guia do site

Este é o site com o mapa das cafeterias de Vitória da Conquista. Abaixo está tudo explicado sem termos técnicos.

## 1. Como abrir

**No celular (Android ou iPhone) ou em qualquer computador:** abra o link do site publicado:
https://claude.ai/artifact/HLcdVU1Eksix6cXLHsW2Vd
Por enquanto ele é privado: abre para você (entrando com sua conta do Claude). Para mostrar a outras pessoas, use o botão "Compartilhar" da página.

**Pelo computador, a partir dos arquivos (sem internet):**

1. Baixe a pasta `site` inteira (ou o arquivo `cafes-de-conquista-site.zip` e descompacte).
2. Dê dois cliques em **`index.html`**. Ele abre no navegador, como uma página da internet.
3. Pronto: mapa, busca, filtros, cartões e páginas das cafeterias funcionam.

> O desenho das ruas vem junto com o site (arquivo `data/mapa-base.js`, dados do OpenStreetMap). Não depende de nenhum serviço de mapas externo.
> Celular não abre site de dentro de um arquivo .zip: no celular, use sempre o link.

## 2. O que tem em cada arquivo

Pense no site como uma cafeteria: cada arquivo é um setor.

| Arquivo | O que é | Comparação |
|---|---|---|
| `index.html` | Página inicial com o mapa | A vitrine |
| `cafeteria.html` | Página de cada cafeteria (`cafeteria.html?c=morioka-cafe`) | O cardápio detalhado de cada mesa |
| `admin.html` | Área para cadastrar e corrigir cafeterias | O escritório dos fundos |
| `data/cafeterias.js` | A lista de cafeterias (veio da sua planilha) | O caderno de anotações |
| `js/config.js` | Configurações (nome do site, mapa, banco de dados) | O quadro de interruptores |
| `css/estilo.css` | Cores, fontes e tamanhos | A decoração |
| `js/*.js` | O "comportamento" das páginas | Os funcionários |
| `vendor/` | Leaflet, a biblioteca do mapa (já embutida, não depende de terceiros) | Os equipamentos |
| `supabase/` | Receita do banco de dados para avaliações e login | A planta da cozinha nova |

## 3. Como atualizar uma cafeteria hoje (modo local)

1. Abra `admin.html`.
2. Escolha a cafeteria na lista (ou "+ Nova cafeteria").
3. Corrija o que precisar. Para acertar o alfinete, **clique no mapa no ponto exato** ou arraste o alfinete.
4. Clique em **Salvar**. A mudança fica guardada no seu navegador e você já vê no site do seu computador.
5. Para valer para todo mundo: clique em **Baixar arquivo de dados** e coloque o `cafeterias.js` baixado dentro da pasta `data/`, substituindo o antigo.

Regras que a tela de administração já cobra:
- Só aparece no mapa o que estiver como "No mapa" e tiver localização.
- Pontos fora de Vitória da Conquista são recusados.
- Toda foto precisa de crédito (quem tirou ou autorizou). Não use fotos da internet sem permissão.

## 4. O que já funciona

- Mapa com alfinetes reais, agrupados quando estão perto (o número no círculo é quantas cafeterias há ali).
- Prévia ao passar o mouse; no celular, um toque abre o cartão no painel de baixo.
- Busca por nome ou bairro (aceita sem acento: "cafe" encontra "Café").
- Filtros por bairro. Os filtros de preço, nota, "bom para estudar", "encontros", comidas e ambiente **já estão prontos** e aparecem sozinhos quando você cadastrar essas informações no `admin.html`.
- "Perto de mim": mostra onde você está e ordena por distância.
- Página de cada cafeteria: fotos deslizantes, endereço com minimapa, horário (com a fonte), contato, botão "Como chegar" (abre o Google Maps) e "Compartilhar".
- Aviso honesto quando um dado ainda está sendo conferido. Nada inventado: sem fotos falsas, sem notas falsas, sem "aberto agora".
- Funciona no teclado, com leitores de tela e respeita quem pediu "menos movimento" no celular.

## 5. O que depende de você (contas externas)

Nada disso foi criado ainda. Cada item precisa da sua autorização.

### a) Avaliações, login, fotos de visitantes e denúncias: **Supabase** (gratuito para começar)
O código já está pronto e o banco foi testado num PostgreSQL local (regras de segurança, limite de 5 avaliações por dia, uma avaliação por pessoa, conteúdo sai do ar com 3 denúncias). Falta só a conta.

Passo a passo quando você quiser:
1. Criar conta em supabase.com e um projeto novo (região São Paulo).
2. No menu **SQL Editor**, colar e rodar, nesta ordem: `supabase/schema.sql`, `supabase/storage.sql`, `supabase/dados-iniciais.sql`.
3. Em **Project Settings → API**, copiar a *Project URL* e a *anon public key* para `js/config.js`, no bloco `supabase`.
   A chave "anon" pode ficar no site. **Nunca** coloque a "service_role".
4. Entrar uma vez no site com seu e-mail e, no **SQL Editor**, rodar:
   `update perfis set papel = 'admin' where id = (select id from auth.users where email = 'SEU-EMAIL');`
5. Em **Authentication → URL Configuration**, colocar o endereço do site publicado.

O login por e-mail exige o site publicado num endereço da internet (não funciona abrindo o arquivo do computador).

### b) Publicar o site num endereço (ex.: cafesdeconquista.com.br)
Opções gratuitas que aceitam esta pasta do jeito que está: **Netlify**, **Cloudflare Pages** ou **GitHub Pages**. Basta arrastar a pasta. Depois de publicado, dá até para trocar o mapa pelo do OpenStreetMap em `js/config.js`.
Um domínio `.com.br` próprio custa cerca de R$ 40 por ano no registro.br (opcional).

### c) Monetização (futuro)
O banco já tem as tabelas de planos, patrocínios, coleções e estatísticas de cliques (rotas, telefone, visualizações). Patrocinado sempre aparece com o selo "Patrocinado" e **não altera a nota**. Cobrança ainda não está ligada.

## 6. Testes que foram feitos

- Navegador automático (Chrome) em computador e em celular (iPhone 13, Pixel 7): busca, filtros, lista, cartão, painel deslizante, teclado (Tab + Enter nos alfinetes, Esc fecha), página da cafeteria, página "não encontrada", administração (salvar, validação de crédito de foto, filtro novo aparecendo no site).
- Lighthouse (ferramenta do Google), celular com internet lenta simulada: desempenho 90 a 96, acessibilidade 100.
- Banco de dados testado num PostgreSQL 16 local: visitante sem login não consegue cadastrar cafeteria; usuário não consegue editar avaliação de outra pessoa nem se promover a administrador; 3 denúncias tiram a avaliação do ar; moderador decide e ela volta.
- O link publicado foi testado no mesmo visualizador do Claude, numa tela do tamanho de um Android (412×915): mapa com ruas, alfinetes, lista, cartão, página da cafeteria e volta ao mapa, sem erros.
- Não testado: o Supabase de verdade (precisa da sua conta).

## 7. Atualizar a partir da planilha

`ferramentas/gerar_dados.py` lê a planilha e gera `data/cafeterias.js`; `ferramentas/gerar_seed.js` gera o `supabase/dados-iniciais.sql`. Só é preciso se você preferir editar pela planilha em vez do `admin.html`.

## Novidades (dezembro de 2026)

- **Aberto / Fechado:** o cartão mostra "Aberto • Fecha às 22:00" ou "Fechado • Abre às 08:00", calculado pelo relógio do celular. Os horários ficam em `data/extras.js` (sem horário = "Horário a confirmar").
- **Nota com xícaras (1 a 10):** na aba Avaliações. Por enquanto a nota fica guardada só no aparelho de quem votou.
- **Etiquetas votáveis:** "Bom atendimento", "Tem Wi-Fi", "Custo-benefício $"... A lista fica em `js/config.js` (`TAGS_VOTAVEIS`). Começam zeradas.
- **Abas Visão Geral | Cardápio | Avaliações**, com fotos do cardápio que ampliam e botão para enviar fotos (ficam no aparelho).
- **Fotos ilustrativas:** desenhos em `img/demo/` (não são das cafeterias reais). Para tirar todas: em `js/config.js`, troque `fotosDemo = true` por `false`.
- Código das novidades: `js/extras.js`. Para ligar à Google Places API no futuro: campo `googlePlaceId` em `data/extras.js`.

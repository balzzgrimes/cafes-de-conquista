-- =====================================================================
-- BANCO DE DADOS DO SITE (Supabase / PostgreSQL)
-- Como usar: no painel do Supabase, abra "SQL Editor", cole este arquivo inteiro e clique em "Run".
-- Depois rode storage.sql e, por último, dados-iniciais.sql.
--
-- Pense nas tabelas como abas de uma planilha, só que com regras:
--   cidades, categorias ............ permitem crescer para outras cidades e outros tipos de lugar
--   estabelecimentos ............... as cafeterias (endereço, coordenadas, contatos, preço...)
--   fotos, horarios, cardapio_itens  detalhes de cada estabelecimento
--   perfis ......................... quem usa o site (e quem é administrador)
--   avaliacoes ..................... notas de 1 a 5 em 5 categorias + comentário
--   denuncias, sugestoes_correcao .. moderação
--   planos, patrocinios, colecoes, eventos .. monetização futura e estatísticas
-- =====================================================================

-- ---------- Cidades e categorias ----------
create table public.cidades (
  id          text primary key,                 -- ex.: 'vitoria-da-conquista'
  nome        text not null,
  uf          char(2) not null,
  centro_lat  double precision not null,
  centro_lng  double precision not null,
  ativa       boolean not null default true
);

create table public.categorias (
  id          text primary key,                 -- ex.: 'cafeteria', 'padaria', 'restaurante'
  nome        text not null,
  nome_plural text not null
);

-- ---------- Perfis de usuário ----------
create table public.perfis (
  id             uuid primary key references auth.users(id) on delete cascade,
  nome_exibicao  text check (char_length(nome_exibicao) between 1 and 40),
  papel          text not null default 'usuario' check (papel in ('usuario', 'moderador', 'admin')),
  criado_em      timestamptz not null default now()
);

-- Quem é administrador ou moderador? (usado nas regras de segurança abaixo)
create or replace function public.eh_moderador() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and papel in ('admin', 'moderador'));
$$;

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and papel = 'admin');
$$;

-- Cria o perfil automaticamente quando alguém entra pela primeira vez.
create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

-- Ninguém (exceto admin) pode mudar o próprio papel para virar administrador.
create or replace function public.proteger_papel() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.papel is distinct from old.papel and not public.eh_admin() and auth.uid() is not null then
    raise exception 'Somente administradores podem mudar papéis';
  end if;
  return new;
end $$;
create trigger perfis_proteger_papel before update on public.perfis
  for each row execute function public.proteger_papel();

-- ---------- Estabelecimentos ----------
create table public.estabelecimentos (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique check (slug ~ '^[a-z0-9-]+$'),
  nome                text not null check (char_length(nome) between 2 and 120),
  categoria           text not null default 'cafeteria' references public.categorias(id),
  cidade              text not null references public.cidades(id),
  endereco            text not null,
  bairro              text,
  lat                 double precision check (lat between -90 and 90),
  lng                 double precision check (lng between -180 and 180),
  precisao_coordenada text not null default 'aproximada' check (precisao_coordenada in ('exata', 'aproximada', 'incerta')),
  descricao           text check (char_length(descricao) <= 1500),
  faixa_preco         smallint check (faixa_preco between 1 and 3),
  horario_texto       text,                 -- texto livre mostrado ao público
  horario_fonte       text,
  telefone            text,
  whatsapp            text,
  instagram           text,
  site                text,
  cardapio_url        text,
  caracteristicas     text[] not null default '{}',
  fontes              text[] not null default '{}',
  confianca           text check (confianca in ('alta', 'média', 'baixa')),
  a_conferir          text,
  status              text not null default 'rascunho' check (status in ('rascunho', 'publicado', 'arquivado')),
  verificado_em       date,
  -- Monetização futura: o plano NÃO interfere nas notas (as notas vêm só da tabela avaliacoes).
  plano               text not null default 'gratuito',
  dono_id             uuid references public.perfis(id) on delete set null,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  constraint publicado_tem_coordenada check (status <> 'publicado' or (lat is not null and lng is not null))
);
create index estabelecimentos_cidade_status on public.estabelecimentos (cidade, status);
create index estabelecimentos_coordenadas on public.estabelecimentos (lat, lng);
-- Quando houver muitas cidades, dá para ativar a extensão PostGIS e trocar lat/lng por uma coluna geography.

create or replace function public.marcar_atualizacao() returns trigger language plpgsql as $$
begin new.atualizado_em = now(); return new; end $$;
create trigger estabelecimentos_atualizado before update on public.estabelecimentos
  for each row execute function public.marcar_atualizacao();

-- Horários estruturados (para no futuro mostrar "aberto agora" SÓ quando confirmados).
create table public.horarios (
  id                 bigint generated always as identity primary key,
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  dia_semana         smallint not null check (dia_semana between 0 and 6),  -- 0 = domingo
  abre               time not null,
  fecha              time not null,
  verificado_em      date not null
);
create index horarios_estab on public.horarios (estabelecimento_id);

create table public.cardapio_itens (
  id                 bigint generated always as identity primary key,
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  secao              text,
  nome               text not null,
  descricao          text,
  preco              numeric(8, 2) check (preco >= 0),
  ordem              int not null default 0
);
create index cardapio_estab on public.cardapio_itens (estabelecimento_id);

-- ---------- Avaliações ----------
create table public.avaliacoes (
  id                    uuid primary key default gen_random_uuid(),
  estabelecimento_id    uuid not null references public.estabelecimentos(id) on delete cascade,
  autor_id              uuid not null default auth.uid() references public.perfis(id) on delete cascade,
  nota_atendimento      smallint not null check (nota_atendimento between 1 and 5),
  nota_comida           smallint not null check (nota_comida between 1 and 5),
  nota_ambiente         smallint not null check (nota_ambiente between 1 and 5),
  nota_custo_beneficio  smallint not null check (nota_custo_beneficio between 1 and 5),
  nota_geral            smallint not null check (nota_geral between 1 and 5),
  comentario            text check (char_length(comentario) <= 2000),
  status                text not null default 'publicada' check (status in ('publicada', 'em_analise', 'oculta')),
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  unique (estabelecimento_id, autor_id)      -- uma avaliação por pessoa por lugar
);
create index avaliacoes_estab_data on public.avaliacoes (estabelecimento_id, criado_em desc) where status = 'publicada';

-- Regras anti-abuso aplicadas no servidor (não dá para burlar pelo navegador).
create or replace function public.validar_avaliacao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Moderadores e mudanças feitas pelo próprio sistema (ex.: 3 denúncias) passam direto.
  if public.eh_moderador() or pg_trigger_depth() > 1 then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.autor_id := auth.uid();
    new.status := 'publicada';
    if (select count(*) from public.avaliacoes where autor_id = auth.uid() and criado_em > now() - interval '1 day') >= 5 then
      raise exception 'Limite de 5 avaliações por dia atingido. Tente amanhã.';
    end if;
    if not exists (select 1 from public.estabelecimentos where id = new.estabelecimento_id and status = 'publicado') then
      raise exception 'Estabelecimento indisponível';
    end if;
    -- O dono do estabelecimento não pode avaliar o próprio negócio.
    if exists (select 1 from public.estabelecimentos where id = new.estabelecimento_id and dono_id = auth.uid()) then
      raise exception 'Donos não podem avaliar o próprio estabelecimento';
    end if;
  else
    -- Na edição, o autor só muda notas e comentário.
    new.autor_id := old.autor_id;
    new.estabelecimento_id := old.estabelecimento_id;
    new.status := old.status;
    new.criado_em := old.criado_em;
    new.atualizado_em := now();
  end if;
  return new;
end $$;
create trigger avaliacoes_validar before insert or update on public.avaliacoes
  for each row execute function public.validar_avaliacao();

-- ---------- Fotos (oficiais e de visitantes) ----------
create table public.fotos (
  id                 uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  avaliacao_id       uuid references public.avaliacoes(id) on delete cascade,
  url                text not null,
  miniatura          text,
  legenda            text,
  tipo               text not null default 'outro' check (tipo in ('fachada', 'interno', 'mesas', 'bebidas', 'comidas', 'cardapio', 'outro')),
  origem             text not null default 'visitante' check (origem in ('oficial', 'visitante')),
  credito            text,          -- quem tirou / autorizou (obrigatório para fotos oficiais)
  autor_id           uuid default auth.uid() references public.perfis(id) on delete set null,
  ordem              int not null default 0,
  status             text not null default 'aprovada' check (status in ('aprovada', 'pendente', 'oculta')),
  criado_em          timestamptz not null default now(),
  constraint foto_oficial_tem_credito check (origem <> 'oficial' or credito is not null)
);
create index fotos_estab on public.fotos (estabelecimento_id, origem, ordem);

create or replace function public.validar_foto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.eh_moderador() then return new; end if;
  new.autor_id := auth.uid();
  new.origem := 'visitante';
  new.status := 'aprovada';
  if new.avaliacao_id is null or not exists (
       select 1 from public.avaliacoes where id = new.avaliacao_id and autor_id = auth.uid() and estabelecimento_id = new.estabelecimento_id) then
    raise exception 'Fotos de visitantes precisam estar ligadas à sua avaliação';
  end if;
  if (select count(*) from public.fotos where avaliacao_id = new.avaliacao_id) >= 3 then
    raise exception 'Limite de 3 fotos por avaliação';
  end if;
  return new;
end $$;
create trigger fotos_validar before insert on public.fotos
  for each row execute function public.validar_foto();

-- ---------- Denúncias e sugestões ----------
create table public.denuncias (
  id            uuid primary key default gen_random_uuid(),
  alvo_tipo     text not null check (alvo_tipo in ('avaliacao', 'foto')),
  alvo_id       uuid not null,
  motivo        text not null check (motivo in ('ofensivo', 'falso', 'propaganda', 'dados_pessoais', 'outro')),
  detalhes      text check (char_length(detalhes) <= 500),
  autor_id      uuid not null default auth.uid() references public.perfis(id) on delete cascade,
  status        text not null default 'aberta' check (status in ('aberta', 'procedente', 'improcedente')),
  resolvido_por uuid references public.perfis(id),
  resolvido_em  timestamptz,
  criado_em     timestamptz not null default now(),
  unique (alvo_id, autor_id)
);
create index denuncias_abertas on public.denuncias (status, criado_em) where status = 'aberta';

-- Com 3 denúncias abertas de pessoas diferentes, o conteúdo sai do ar até a moderação decidir.
create or replace function public.apos_denuncia() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(distinct autor_id) from public.denuncias where alvo_id = new.alvo_id and status = 'aberta') >= 3 then
    if new.alvo_tipo = 'avaliacao' then
      update public.avaliacoes set status = 'em_analise' where id = new.alvo_id and status = 'publicada';
    else
      update public.fotos set status = 'pendente' where id = new.alvo_id and status = 'aprovada';
    end if;
  end if;
  return new;
end $$;
create trigger denuncias_apos after insert on public.denuncias
  for each row execute function public.apos_denuncia();

create or replace function public.validar_denuncia() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_moderador() then
    new.autor_id := auth.uid();
    new.status := 'aberta';
    new.resolvido_por := null;
    new.resolvido_em := null;
  end if;
  return new;
end $$;
create trigger denuncias_validar before insert on public.denuncias
  for each row execute function public.validar_denuncia();

create table public.sugestoes_correcao (
  id                 uuid primary key default gen_random_uuid(),
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  autor_id           uuid not null default auth.uid() references public.perfis(id) on delete cascade,
  texto              text not null check (char_length(texto) between 3 and 1000),
  status             text not null default 'aberta' check (status in ('aberta', 'aplicada', 'descartada')),
  criado_em          timestamptz not null default now()
);

-- ---------- Monetização futura (estrutura pronta, sem cobrança ativa) ----------
create table public.planos (
  id            text primary key,              -- 'gratuito', 'destaque', ...
  nome          text not null,
  preco_mensal  numeric(8, 2) not null default 0,
  recursos      jsonb not null default '{}'
);

create table public.patrocinios (
  id                 bigint generated always as identity primary key,
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  tipo               text not null check (tipo in ('marcador', 'busca', 'colecao', 'campanha')),
  rotulo             text not null default 'Patrocinado',   -- sempre visível ao público
  inicio             date not null,
  fim                date not null,
  constraint periodo_valido check (fim >= inicio)
);

create table public.colecoes (
  id          bigint generated always as identity primary key,
  cidade      text not null references public.cidades(id),
  slug        text not null unique,
  titulo      text not null,
  descricao   text,
  patrocinada boolean not null default false,
  publicada   boolean not null default false
);
create table public.colecao_itens (
  colecao_id         bigint references public.colecoes(id) on delete cascade,
  estabelecimento_id uuid references public.estabelecimentos(id) on delete cascade,
  ordem              int not null default 0,
  primary key (colecao_id, estabelecimento_id)
);

-- Estatísticas para os donos (visualizações e cliques). Só se grava pela função abaixo.
create table public.eventos (
  id                 bigint generated always as identity primary key,
  estabelecimento_id uuid not null references public.estabelecimentos(id) on delete cascade,
  tipo               text not null check (tipo in ('visualizacao_cartao', 'visualizacao_pagina', 'clique_rota', 'clique_telefone', 'clique_site')),
  criado_em          timestamptz not null default now()
);
create index eventos_estab_data on public.eventos (estabelecimento_id, criado_em);

create or replace function public.registrar_evento(p_estabelecimento uuid, p_tipo text) returns void
language sql security definer set search_path = public as $$
  insert into public.eventos (estabelecimento_id, tipo)
  select p_estabelecimento, p_tipo
  where p_tipo in ('visualizacao_cartao', 'visualizacao_pagina', 'clique_rota', 'clique_telefone', 'clique_site')
    and exists (select 1 from public.estabelecimentos where id = p_estabelecimento and status = 'publicado');
$$;

-- ---------- Visões prontas para o site (como "abas calculadas") ----------
-- Resumo das notas: calculado SOMENTE a partir de avaliações publicadas. Patrocínio não entra aqui.
create view public.avaliacoes_resumo with (security_invoker = true) as
select estabelecimento_id,
       count(*)::int                                     as total,
       round(avg(nota_geral), 2)                         as media_geral,
       round(avg(nota_atendimento), 2)                   as media_atendimento,
       round(avg(nota_comida), 2)                        as media_comida,
       round(avg(nota_ambiente), 2)                      as media_ambiente,
       round(avg(nota_custo_beneficio), 2)               as media_custo_beneficio,
       count(*) filter (where nota_geral = 5)::int       as qtd_5,
       count(*) filter (where nota_geral = 4)::int       as qtd_4,
       count(*) filter (where nota_geral = 3)::int       as qtd_3,
       count(*) filter (where nota_geral = 2)::int       as qtd_2,
       count(*) filter (where nota_geral = 1)::int       as qtd_1
from public.avaliacoes
where status = 'publicada'
group by estabelecimento_id;

create view public.estabelecimentos_completos with (security_invoker = true) as
select e.*,
       r.media_geral  as nota_media,
       coalesce(r.total, 0) as total_avaliacoes,
       coalesce((select json_agg(json_build_object('url', f.url, 'miniatura', f.miniatura, 'legenda', f.legenda, 'tipo', f.tipo, 'credito', f.credito) order by f.ordem)
                 from public.fotos f where f.estabelecimento_id = e.id and f.origem = 'oficial' and f.status = 'aprovada'), '[]') as fotos,
       exists (select 1 from public.patrocinios p where p.estabelecimento_id = e.id and current_date between p.inicio and p.fim and p.tipo in ('marcador', 'busca')) as patrocinado
from public.estabelecimentos e
left join public.avaliacoes_resumo r on r.estabelecimento_id = e.id;

create view public.estabelecimentos_publicos with (security_invoker = true) as
select * from public.estabelecimentos_completos where status = 'publicado';

create view public.avaliacoes_publicas with (security_invoker = true) as
select a.id, a.estabelecimento_id, a.nota_atendimento, a.nota_comida, a.nota_ambiente, a.nota_custo_beneficio,
       a.nota_geral, a.comentario, a.criado_em,
       p.nome_exibicao as autor_nome,
       coalesce((select json_agg(json_build_object('url', f.url, 'miniatura', f.miniatura) order by f.criado_em)
                 from public.fotos f where f.avaliacao_id = a.id and f.status = 'aprovada'), '[]') as fotos
from public.avaliacoes a
join public.perfis p on p.id = a.autor_id
where a.status = 'publicada';

-- ---------- Regras de segurança (Row Level Security) ----------
-- Por padrão, tudo fica TRANCADO. Cada "policy" abre só uma porta específica.
alter table public.cidades            enable row level security;
alter table public.categorias         enable row level security;
alter table public.perfis             enable row level security;
alter table public.estabelecimentos   enable row level security;
alter table public.horarios           enable row level security;
alter table public.cardapio_itens     enable row level security;
alter table public.avaliacoes         enable row level security;
alter table public.fotos              enable row level security;
alter table public.denuncias          enable row level security;
alter table public.sugestoes_correcao enable row level security;
alter table public.planos             enable row level security;
alter table public.patrocinios        enable row level security;
alter table public.colecoes           enable row level security;
alter table public.colecao_itens      enable row level security;
alter table public.eventos            enable row level security;

-- Leitura pública
create policy "todos leem cidades"     on public.cidades    for select using (true);
create policy "todos leem categorias"  on public.categorias for select using (true);
create policy "todos leem planos"      on public.planos     for select using (true);
create policy "todos leem nomes"       on public.perfis     for select using (true);
create policy "todos leem publicados"  on public.estabelecimentos for select using (status = 'publicado' or public.eh_moderador());
create policy "todos leem horarios"    on public.horarios       for select using (true);
create policy "todos leem cardapio"    on public.cardapio_itens for select using (true);
create policy "leem avaliacoes"        on public.avaliacoes for select using (status = 'publicada' or autor_id = auth.uid() or public.eh_moderador());
create policy "leem fotos"             on public.fotos      for select using (status = 'aprovada' or autor_id = auth.uid() or public.eh_moderador());
create policy "leem patrocinios"       on public.patrocinios for select using (true);
create policy "leem colecoes"          on public.colecoes   for select using (publicada or public.eh_moderador());
create policy "leem itens colecao"     on public.colecao_itens for select using (true);

-- Usuário cuida só do que é dele
create policy "edita proprio perfil"   on public.perfis for update using (id = auth.uid()) with check (id = auth.uid());
create policy "cria avaliacao"         on public.avaliacoes for insert to authenticated with check (autor_id = auth.uid());
create policy "edita propria avaliacao" on public.avaliacoes for update to authenticated using (autor_id = auth.uid()) with check (autor_id = auth.uid());
create policy "apaga propria avaliacao" on public.avaliacoes for delete to authenticated using (autor_id = auth.uid());
create policy "envia foto"             on public.fotos for insert to authenticated with check (true);  -- regras no gatilho validar_foto
create policy "apaga propria foto"     on public.fotos for delete to authenticated using (autor_id = auth.uid());
create policy "cria denuncia"          on public.denuncias for insert to authenticated with check (true);
create policy "ve propria denuncia"    on public.denuncias for select using (autor_id = auth.uid() or public.eh_moderador());
create policy "cria sugestao"          on public.sugestoes_correcao for insert to authenticated with check (true);
create policy "ve sugestoes"           on public.sugestoes_correcao for select using (autor_id = auth.uid() or public.eh_moderador());

-- Administração (admin e moderadores)
create policy "admin estabelecimentos" on public.estabelecimentos for all using (public.eh_admin()) with check (public.eh_admin());
create policy "admin horarios"         on public.horarios         for all using (public.eh_admin()) with check (public.eh_admin());
create policy "admin cardapio"         on public.cardapio_itens   for all using (public.eh_admin()) with check (public.eh_admin());
create policy "admin cidades"          on public.cidades          for all using (public.eh_admin()) with check (public.eh_admin());
create policy "admin categorias"       on public.categorias       for all using (public.eh_admin()) with check (public.eh_admin());
create policy "admin patrocinios"      on public.patrocinios      for all using (public.eh_admin()) with check (public.eh_admin());
create policy "admin colecoes"         on public.colecoes         for all using (public.eh_admin()) with check (public.eh_admin());
create policy "admin itens colecao"    on public.colecao_itens    for all using (public.eh_admin()) with check (public.eh_admin());
create policy "admin planos"           on public.planos           for all using (public.eh_admin()) with check (public.eh_admin());
create policy "admin perfis"           on public.perfis           for update using (public.eh_admin());
create policy "admin le eventos"       on public.eventos          for select using (public.eh_admin());
create policy "moderacao avaliacoes"   on public.avaliacoes       for update using (public.eh_moderador());
create policy "moderacao fotos"        on public.fotos            for all using (public.eh_moderador()) with check (public.eh_moderador());
create policy "moderacao denuncias"    on public.denuncias        for update using (public.eh_moderador());
create policy "moderacao sugestoes"    on public.sugestoes_correcao for update using (public.eh_moderador());

-- Função de moderação: decide uma denúncia e aplica o resultado de uma vez.
create or replace function public.decidir_denuncia(p_denuncia uuid, p_procedente boolean) returns void
language plpgsql security definer set search_path = public as $$
declare d public.denuncias;
begin
  if not public.eh_moderador() then raise exception 'Sem permissão'; end if;
  select * into d from public.denuncias where id = p_denuncia;
  if d.id is null then raise exception 'Denúncia não encontrada'; end if;
  update public.denuncias set status = case when p_procedente then 'procedente' else 'improcedente' end,
         resolvido_por = auth.uid(), resolvido_em = now()
   where alvo_id = d.alvo_id and status = 'aberta';
  if d.alvo_tipo = 'avaliacao' then
    update public.avaliacoes set status = case when p_procedente then 'oculta' else 'publicada' end where id = d.alvo_id;
  else
    update public.fotos set status = case when p_procedente then 'oculta' else 'aprovada' end where id = d.alvo_id;
  end if;
end $$;

-- Visão para a fila de moderação (só moderadores enxergam linhas, por causa das regras acima).
create view public.fila_moderacao with (security_invoker = true) as
select d.alvo_id, d.alvo_tipo, min(d.id::text)::uuid as denuncia_id, count(*)::int as qtd,
       string_agg(distinct d.motivo, ', ') as motivos, min(d.criado_em) as primeira,
       a.comentario, a.nota_geral, a.status as status_avaliacao, f.url as foto_url,
       coalesce(ea.nome, ef.nome) as estabelecimento
from public.denuncias d
left join public.avaliacoes a on d.alvo_tipo = 'avaliacao' and a.id = d.alvo_id
left join public.estabelecimentos ea on ea.id = a.estabelecimento_id
left join public.fotos f on d.alvo_tipo = 'foto' and f.id = d.alvo_id
left join public.estabelecimentos ef on ef.id = f.estabelecimento_id
where d.status = 'aberta'
group by d.alvo_id, d.alvo_tipo, a.comentario, a.nota_geral, a.status, f.url, ea.nome, ef.nome;

-- Dados básicos
insert into public.cidades (id, nome, uf, centro_lat, centro_lng) values ('vitoria-da-conquista', 'Vitória da Conquista', 'BA', -14.864, -40.837);
insert into public.categorias (id, nome, nome_plural) values ('cafeteria', 'Cafeteria', 'Cafeterias');
insert into public.planos (id, nome, preco_mensal) values ('gratuito', 'Perfil gratuito', 0);

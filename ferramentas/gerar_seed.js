// Gera supabase/dados-iniciais.sql a partir de data/cafeterias.js
const fs = require('fs');
global.window = {};
eval(fs.readFileSync(process.argv[2], 'utf8'));
const q = (v) => v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const arr = (a) => `array[${(a || []).map(q).join(',')}]::text[]`;
let sql = `-- Cafeterias iniciais (vindas da planilha de 02/12/2026). Rode depois de schema.sql.\n-- Pode rodar de novo: atualiza quem já existe (pelo slug).\n`;
for (const c of window.DADOS_CAFETERIAS) {
  sql += `insert into public.estabelecimentos (slug, nome, categoria, cidade, endereco, bairro, lat, lng, precisao_coordenada, descricao, faixa_preco, horario_texto, horario_fonte, telefone, instagram, site, cardapio_url, caracteristicas, fontes, confianca, a_conferir, status, verificado_em)
values (${[c.id, c.nome, c.categoria, c.cidade, c.endereco, c.bairro, c.lat, c.lng, c.precisao, c.descricao, c.preco, c.horario, c.horarioFonte, c.telefone, c.instagram, c.site, c.cardapio && c.cardapio.url].map(q).join(', ')}, ${arr(c.tags)}, ${arr(c.fontes)}, ${q(c.confianca)}, ${q(c.aConferir)}, ${q(c.status)}, ${q(c.verificadoEm)})
on conflict (slug) do update set nome = excluded.nome, endereco = excluded.endereco, bairro = excluded.bairro, lat = excluded.lat, lng = excluded.lng, precisao_coordenada = excluded.precisao_coordenada, horario_texto = excluded.horario_texto, telefone = excluded.telefone, instagram = excluded.instagram, site = excluded.site, status = excluded.status;\n`;
}
fs.writeFileSync(process.argv[3], sql);
console.log('ok', window.DADOS_CAFETERIAS.length);

import openpyxl, json, re, unicodedata, sys
wb=openpyxl.load_workbook(sys.argv[1])
ws=wb['Cafeterias']
rows=list(ws.iter_rows(values_only=True))[1:]
def slug(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+','-',s).strip('-')
def nf(v):
    if v is None: return None
    v=str(v).strip()
    return None if v.lower().startswith('não encontrad') or v=='' else v
out=[]
for r in rows:
    n,nome,end,bairro,lat,lng,prec,hor,insta,tel,fontes,conf,conferir=r
    ig=None; site=None
    i=nf(insta)
    if i and i.startswith('@'): ig=i[1:]
    elif i and '.' in i and ' ' not in i: site='https://'+i
    status='publicado'
    motivo=None
    if lat is None: status='rascunho'; motivo='Sem coordenada confirmada'
    if 'Rei do Mate' in nome: status='rascunho'; motivo='Franquia: aguardando decisão se entra no mapa'
    horario=nf(hor)
    if horario and 'não confirmado' in horario: horario=None
    if horario and horario.startswith('Não encontrado'): horario=None
    pchute = prec and prec.lower().startswith('chute')
    out.append(dict(
        id=slug(nome.split('(')[0]) if 'Rei do Mate' not in nome else 'rei-do-mate-shopping-conquista-sul',
        nome=nome, categoria='cafeteria', cidade='vitoria-da-conquista',
        endereco=end, bairro=bairro, lat=lat, lng=lng,
        precisao='aproximada' if not pchute else 'incerta',
        horario=horario, horarioFonte=(fontes.split(',')[0].strip() if horario else None),
        telefone=nf(tel), instagram=ig, site=site,
        preco=None, descricao=None, tags=[], fotos=[], cardapio=None,
        fontes=[f.strip() for f in fontes.split(',')], confianca=conf.lower(), aConferir=conferir,
        status=status, motivoRascunho=motivo, patrocinado=False,
        verificadoEm='2026-12-02'))
# ids unique
ids=[o['id'] for o in out]; assert len(ids)==len(set(ids)), ids
js='/* Dados das cafeterias. Gerado a partir da planilha em 02/12/2026.\n   Para editar com segurança, use admin.html (botão "Baixar arquivo de dados"). */\nwindow.DADOS_CAFETERIAS = '+json.dumps(out,ensure_ascii=False,indent=1)+';\n'
open(sys.argv[2],'w').write(js)
print(len(out), sum(o['status']=='publicado' for o in out)); print([o['id'] for o in out])

"""Extrai as posições do Lado A (WMS, aba Capacidade) e os paletes alocados (bases GLP, ARM40, Bloqueados)
de armazenagem_.xlsx para posicoes_ladoA.json, consumido pelo galpao_3d_real.html.
Só leitura da entrada. Formato pensado para a 08/01 assumirem a geração depois.
Uso: python extrair_posicoes.py"""
import json, re, pandas as pd
ENT = '/mnt/project-files/armazenagem_.xlsx'
ABC = '/mnt/project-files/armazenagem/analise_armazenagem_2026-10-23.xlsx'
OUT = 'posicoes_ladoA.json'

cap = pd.read_excel(ENT, sheet_name='Capacidade'); cap = cap[cap.Corredor.notna()].copy()
cap['Codigo'] = cap.Codigo.astype(str)
ST = {'Livre':0, 'Ocupado':1, 'Inoperante':2}

bases = []
for sh, orig in [('base glp','GLP'), ('base arm40','ARM40'), ('base bloqueados','BLOQ')]:
    b = pd.read_excel(ENT, sheet_name=sh); b = b[b['Codigo do produto'].notna()].copy(); b['orig'] = orig; bases.append(b)
pal = pd.concat(bases, ignore_index=True)
pal['end'] = pal['Alocado (Normalizado)'].astype(str).str.strip()
pal['cod'] = pal['Codigo do produto'].astype(str).str.strip()
pal['desc'] = pal['Descrição'].astype(str).str.strip()
dt = lambda s: s.astype(str).str.slice(0,10)
pal['val'] = dt(pal[' Data Validade']); pal['ent'] = dt(pal['Data Requisição'])

abc = pd.read_excel(ABC, sheet_name='Giro_ABC_GLP')[['cod','abc']].dropna()
abc = dict(zip(abc.cod.astype(str), abc.abc.astype(str)))

prods = {}
for r in pal.drop_duplicates('cod').itertuples(): prods[r.cod] = [r.desc, abc.get(r.cod, '-')]

# paletes por endereço (uma posição pode ter mais de um palete)
porEnd = {}
for r in pal.itertuples():
    q = int(r.Quantidade) if pd.notna(r.Quantidade) else 0
    porEnd.setdefault(r.end, []).append([r.cod, str(r.Lote), q, r.val, r.ent, r.orig])

ruas = {}
for r in cap.sort_values(['Corredor','Vaga','Nivel','Profundidade'], na_position='first').itertuples():
    pr = r.Profundidade if isinstance(r.Profundidade, str) else ''
    ruas.setdefault(r.Corredor, []).append([int(r.Vaga), int(r.Nivel), pr, ST[r.Status], 1 if r.Tipo=='Picking' else 0, porEnd.get(r.Codigo, [])])

# rua Y: fora do cadastro do WMS; posiciona só os paletes que têm endereço Y + vaga(2) + nível(2)
fora = []
for end, ps in porEnd.items():
    if end in set(cap.Codigo): continue
    m = re.fullmatch(r'Y(\d{2})(\d{2})', end)
    if m: ruas.setdefault('Y', []).append([int(m.group(1)), int(m.group(2)), '', 1, 0, ps])
    else: fora.append([end, len(ps)])

D = dict(fonte='armazenagem_.xlsx (Capacidade + bases GLP/ARM40/Bloqueados)', data='20/10/2026',
         prods=prods, ruas=ruas, fora=fora)
json.dump(D, open(OUT,'w'), ensure_ascii=False, separators=(',',':'))

# conferência
ladoA = cap
ocup = (ladoA.Status=='Ocupado').sum(); oper = (ladoA.Status!='Inoperante').sum()
pos_pal = sum(1 for k,v in ruas.items() for p in v if p[5])
n_pal = sum(len(p[5]) for v in ruas.values() for p in v)
print(f'posições WMS {len(ladoA)} · operantes {oper} · ocupadas {ocup}')
print(f'posições com palete (inclui Y) {pos_pal} · paletes desenhados {n_pal} · paletes na base {len(pal)} · fora de posição {sum(f[1] for f in fora)} {fora}')
print('ocupadas sem palete', sum(1 for k,v in ruas.items() if k!='Y' for p in v if p[3]==1 and not p[5]),
      '· palete em posição livre/inop', sum(1 for k,v in ruas.items() if k!='Y' for p in v if p[3]!=1 and p[5]),
      '· posições com >1 palete', sum(1 for v in ruas.values() for p in v if len(p[5])>1))
print('Y', len(ruas.get('Y',[])), 'posições', sum(len(p[5]) for p in ruas.get('Y',[])), 'paletes')

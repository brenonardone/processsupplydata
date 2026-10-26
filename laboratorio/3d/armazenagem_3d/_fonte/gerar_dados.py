"""Gera os dados da maquete Armazenagem 3D a partir do WMS (armazenagem_.xlsx, só leitura).
Formato igual ao da maquete original: rows[{c,n,l,d,s,p,q,b}] + prods[[cod,desc]].
  s: um caractere por posição (O ocupada, K ocupada com palete bloqueado, L livre,
     P inoperante picking, T inoperante túnel/coluna, I inoperante outro)
  p: índice do produto principal (-1 sem palete) · q: soma das unidades · b: posição de baixa
Ordem das posições: vaga → nível → profundidade (igual à maquete).
Uso: python3 gerar_dados.py  → dados.json (fica fora do repositório)"""
import json, os, pandas as pd

ENT = '/mnt/project-files/armazenagem_.xlsx'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dados.json')
ORDEM = list('ABCDEFGHIJKLMNOPQ') + ['Z', 'R']   # mesma ordem de corredores da maquete

cap = pd.read_excel(ENT, sheet_name='Capacidade')
cap = cap[cap.Corredor.notna()].copy()

bases = []
for sh, orig in [('base glp', 'GLP'), ('base arm40', 'ARM40'), ('base bloqueados', 'BLOQ')]:
    b = pd.read_excel(ENT, sheet_name=sh)
    b = b[b['Codigo do produto'].notna()].copy()
    b['orig'] = orig
    bases.append(b)
pal = pd.concat(bases, ignore_index=True)
pal['end'] = pal['Alocado (Normalizado)'].astype(str).str.strip()
pal['cod'] = pal['Codigo do produto'].astype(str).str.strip()
pal['q'] = pd.to_numeric(pal['Quantidade'], errors='coerce').fillna(0).astype(int)
pal['desc'] = pal['Descrição'].astype(str).str.strip()
pal['bx'] = pal['Posição de baixa'].fillna('').astype(str).str.strip()

prods, pidx = [], {}
for r in pal.drop_duplicates('cod').itertuples():
    pidx[r.cod] = len(prods)
    prods.append([r.cod, r.desc])

porEnd = {e: g for e, g in pal.groupby('end')}

def status(r, g):
    if r.Status == 'Inoperante':
        return 'P' if r.Tipo == 'Picking' else 'T' if r.Tipo == 'Túnel/coluna' else 'I'
    if r.Status == 'Livre':
        return 'L'
    return 'K' if g is not None and (g.orig == 'BLOQ').any() else 'O'

rows = []
for c in ORDEM:
    sub = cap[cap.Corredor == c].copy()
    sub['pf'] = sub.Profundidade.fillna('')
    sub = sub.sort_values(['Vaga', 'Nivel', 'pf'])
    n, l = int(sub.Vaga.max()), int(sub.Nivel.max())
    d = max(1, sub.pf.nunique())
    assert len(sub) == n * l * d, f'corredor {c}: grade incompleta'
    s, p, q, b = [], [], [], []
    for r in sub.itertuples():
        g = porEnd.get(r.Codigo)
        s.append(status(r, g))
        if g is None:
            p.append(-1); q.append(0); b.append('')
        else:
            top = g.groupby('cod').q.sum().idxmax()   # produto principal da posição
            p.append(pidx[top]); q.append(int(g.q.sum())); b.append(g[g.cod == top].bx.iloc[0])
    rows.append(dict(c=c, n=n, l=l, d=d, s=''.join(s), p=p, q=q, b=b))

D = dict(fonte='WMS · armazenagem_.xlsx (Capacidade + bases GLP/ARM40/Bloqueados)', data='20/10/2026',
         prods=prods, rows=rows)
json.dump(D, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))

# conferência
from collections import Counter
st = Counter(''.join(r['s'] for r in rows))
tot = sum(st.values()); inop = st['P'] + st['T'] + st['I']; occ = st['O'] + st['K']
print(f'posições {tot} (WMS {len(cap)}) · operantes {tot-inop} · ocupadas {occ} (WMS {(cap.Status=="Ocupado").sum()}) · livres {st["L"]}')
print('status', dict(st))
com = sum(1 for r in rows for x in r['p'] if x >= 0)
print(f'posições com palete {com} · paletes na base {len(pal)} · produtos {len(prods)}')
fora = pal[~pal.end.isin(set(cap.Codigo))].end
print(f'paletes fora do cadastro (não desenhados): {len(fora)} (rua Y {fora.str.match(r"Y\d{4}").sum()}, chão {fora.str.startswith("CHAO").sum()}, outros {(~fora.str.match(r"Y\d{4}|CHAO")).sum()})')

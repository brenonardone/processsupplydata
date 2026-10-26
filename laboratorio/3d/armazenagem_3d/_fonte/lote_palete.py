"""Acrescenta nº do palete e lote em dados.json, vindos do WMS (armazenagem_.xlsx, bases GLP/ARM40/Bloqueados).
Só preenche quando o endereço E o produto batem com a base; senão deixa vazio (a tela avisa "não consta").
Motivo: dados.json é a foto de 26/10 do Breno e a planilha disponível é de 20/10.
Uso: python3 lote_palete.py"""
import json, os, pandas as pd
A = os.path.dirname(os.path.abspath(__file__)); F = os.path.join(A, 'dados.json')
ENT = '/mnt/project-files/armazenagem_.xlsx'
pal = pd.concat([pd.read_excel(ENT, sheet_name=s) for s in ('base glp', 'base arm40', 'base bloqueados')], ignore_index=True)
pal = pal[pal['Codigo do produto'].notna()]
txt = lambda v: '' if pd.isna(v) else str(v).strip().removesuffix('.0')
idx = {}
for r in pal.itertuples(index=False):
    k = (str(r[pal.columns.get_loc('Alocado (Normalizado)')]).strip(), txt(r[pal.columns.get_loc('Codigo do produto')]))
    idx.setdefault(k, []).append((txt(r[pal.columns.get_loc('Número Palete')]), txt(r[pal.columns.get_loc('Lote')])))
D = json.load(open(F))
com = sem = 0
for row in D['rows']:
    n, l, d = row['n'], row['l'], row['d']
    codes = [row['c'] + f'{v+1:02d}{lv+1:02d}' + ('ABCD'[k] if d > 1 else '') for v in range(n) for lv in range(l) for k in range(d)]
    row['np'], row['lt'] = [], []
    for c, p in zip(codes, row['p']):
        m = idx.get((c, D['prods'][p][0])) if p >= 0 else None
        if p >= 0: com += bool(m); sem += not m
        row['np'].append('/'.join(x[0] for x in m) if m else '')
        row['lt'].append('/'.join(x[1] for x in m) if m else '')
D['fonte_lote'] = 'armazenagem_.xlsx de 20/10/2026'
json.dump(D, open(F, 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'posições com produto: {com+sem} · com palete/lote: {com} · sem correspondência: {sem}')

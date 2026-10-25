"""Laboratório 08 · Armazenagem (repertório de 25/10/2026). Só leitura das bases.

1) Capacidade média × pico usada (indicadores WERC), reconstruída dia a dia:
   paletes(dia) = paletes da foto do WMS − entradas depois do dia + saídas depois do dia
   (STOCKENTRY/STOCKOUT por palete; trocas de posição não mudam o total).
   Taxa = paletes ÷ 8.866 operantes do Lado A. Estimativa: palete ≈ posição.
2) Idade máxima na posição: paletes sem movimento no histórico de 60 dias
   e com mais de 90 dias desde a requisição → lista de revisão por dono.

Uso: python lab_repertorio.py [pasta_das_planilhas]
"""
import sys, pandas as pd
P = (sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files').rstrip('/') + '/'
OPERANTES, LIMITE_DIAS = 8866, 90
FOTO = pd.Timestamp('2026-10-20 09:38')

B = pd.concat([pd.read_excel(P + 'armazenagem_.xlsx', sheet_name=a).assign(origem=o)
               for a, o in [('base glp', 'GLP'), ('base arm40', 'ARM40'), ('base bloqueados', 'BLOQ')]],
              ignore_index=True)
M = pd.concat(pd.read_excel(P + 'movimentações.xlsx', sheet_name=None).values(), ignore_index=True)
M['dt'] = pd.to_datetime(M['Data criação'], format='%d/%m/%Y, %H:%M:%S')
M = M[M.dt <= FOTO]

# 1) média × pico
ev = M[M['Movimentação'].isin(['STOCKENTRY', 'STOCKOUT'])].copy()
ev['delta'] = ev['Movimentação'].map({'STOCKENTRY': 1, 'STOCKOUT': -1})
dia = ev.groupby(ev.dt.dt.date)['delta'].sum().sort_index()
depois = dia[::-1].cumsum()[::-1].shift(-1, fill_value=0)  # saldo líquido dos dias seguintes
cap = pd.DataFrame({'paletes_fim_do_dia': len(B) - depois})
cap['taxa'] = (cap.paletes_fim_do_dia / OPERANTES).round(4)
print(f"Capacidade média usada {cap.taxa.mean():.1%} | pico {cap.taxa.max():.1%} em {cap.taxa.idxmax()} "
      f"| mínimo {cap.taxa.min():.1%} em {cap.taxa.idxmin()} | folga no pico {OPERANTES - cap.paletes_fim_do_dia.max():.0f} posições")

# 2) idade máxima na posição
B['req'] = pd.to_datetime(B['Data Requisição'], format='%d/%m/%Y, %H:%M:%S')
B['dias_na_posicao'] = (FOTO - B.req).dt.days
cod = B['Codigo do produto'].astype(str)
B['dono'] = cod.str[:2].map({'MK': 'Marketing', 'MR': 'Marketing', 'ME': 'Material de embalagem', 'ON': 'Linha ON'}).fillna('Produto')
rev = B[~B.Serial.isin(M.Serial) & (B.dias_na_posicao > LIMITE_DIAS)]
res = rev.groupby('dono').agg(paletes=('Serial', 'count'), unidades=('Quantidade', 'sum'), dias_max=('dias_na_posicao', 'max'))
print(f"Paletes > {LIMITE_DIAS} dias sem movimento: {len(rev)}\n{res.to_string()}")

with pd.ExcelWriter(P + 'laboratorio/armazenagem/lab_repertorio_2026-10-25.xlsx') as w:
    cap.to_excel(w, sheet_name='Capacidade_dia')
    res.to_excel(w, sheet_name='Revisao_resumo')
    rev[['dono', 'origem', 'Codigo do produto', 'Descrição', 'Alocado (Normalizado)', 'Quantidade', 'dias_na_posicao']] \
        .sort_values('dias_na_posicao', ascending=False).to_excel(w, sheet_name='Revisao_lista', index=False)

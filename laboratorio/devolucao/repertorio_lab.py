"""Laboratório 06: três ideias do repertório sobre a base da v4 (só leitura).

Uso: python repertorio_lab.py <controle_devolucao_v4.xlsx>
1. Concentração 80/20 (clientes e SKUs) por unidades recebidas.
2. Procedência: SKU + lote que volta em mais de uma NF/NFD.
3. Prontidão do "tempo de volta ao estoque" (DATA DE CHEGADA → DATA CONFERÊNCIA).
"""
import sys
from collections import Counter, defaultdict

import openpyxl

wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
ws = wb["DEVOLUÇÃO"]
H = next(ws.iter_rows(min_row=4, max_row=4, min_col=2, max_col=19, values_only=True))
C = {h: i for i, h in enumerate(H)}
rows = [r for r in ws.iter_rows(min_row=5, max_row=5000, min_col=2, max_col=19, values_only=True)
        if r[C["CD/ANO"]] not in (None, "")]
num = lambda x: x if isinstance(x, (int, float)) else 0
total = sum(num(r[C["QUANTIDADE RECEBIDA"]]) for r in rows)

def concentracao(chave):
    u = Counter()
    for r in rows:
        u[chave(r)] += num(r[C["QUANTIDADE RECEBIDA"]])
    acum, n = 0, 0
    for _, v in u.most_common():
        acum += v
        n += 1
        if acum >= 0.8 * total:
            break
    return n, len(u)

print(f"Itens {len(rows)} · unidades {total:,.0f}")
for nome, f in [("clientes", lambda r: r[C["CLIENTE"]]), ("SKUs", lambda r: r[C["CÓDIGO"]])]:
    n, tot = concentracao(f)
    print(f"80% das unidades: {n} de {tot} {nome} ({n / tot:.0%})")

lotes = defaultdict(set)
un = Counter()
for r in rows:
    if r[C["CÓDIGO"]] and r[C["LOTE"]]:
        k = (str(r[C["CÓDIGO"]]), str(r[C["LOTE"]]))
        lotes[k].add(r[C["NF/NFD"]])
        un[k] += num(r[C["QUANTIDADE RECEBIDA"]])
rep = sorted(((len(v), un[k], k) for k, v in lotes.items() if len(v) > 1), reverse=True)
print(f"SKU+lote em 2 ou mais NFDs: {len(rep)} de {len(lotes)}")
for nf, u, (cod, lote) in rep[:10]:
    print(f"  {cod} lote {lote}: {nf} NFDs, {u:,.0f} un")

chegada = sum(1 for r in rows if r[C["DATA DE CHEGADA"]] is not None)
print(f"Itens com DATA DE CHEGADA: {chegada} de {len(rows)}")

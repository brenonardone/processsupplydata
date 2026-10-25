"""Varredura de privacidade do post: códigos e nomes de produto reais, empresa, sistema, totais e data reais."""
import json, re, sys
from pathlib import Path
P = Path(__file__).resolve().parents[1]
mapa = json.load(open('/mnt/project-files/posts/_privado/galpao-3d-real/mapa_anonimizacao.json'))
prods = json.load(open('/mnt/project-files/laboratorio/dev/galpao_3d_real/_fonte/posicoes_ladoA.json'))['prods']
termos = [c for c in mapa if len(c) >= 4] + [v[0] for v in prods.values() if len(v[0]) > 8] + \
  ['Integral', 'Integralmedica', 'GLP', 'Bihands', 'CREATIN', 'WHEY', 'CRISP', '8.866', '7.135', '9.920', '7.207', '30/09', '2026-09-30', '20/10/2026']
achados = []
for f in sorted(P.rglob('*')):
    if not f.is_file() or f.suffix not in {'.html', '.md', '.json', '.txt'} or f.name == 'varredura_resultado.txt': continue
    tx = f.read_text(encoding='utf-8')
    tx = re.sub(r'<script>[^<]{100000,}</script>', '', tx)  # ignora a biblioteca three.js embutida
    for t in termos:
        if re.search(r'(?<![\w.])' + re.escape(t) + r'(?![\w])', tx): achados.append((f.name, t))
res = f'{len(list(P.rglob("*")))} itens · {len(termos)} termos · {len(achados)} vazamentos {achados[:10]}'
(P / '_fonte' / 'varredura_resultado.txt').write_text(res + '\n', encoding='utf-8'); print(res)

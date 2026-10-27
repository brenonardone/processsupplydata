"""Gera dados_ficticios.json para o vídeo da maquete Armazenagem 3D.
Usa só a FORMA da maquete (letras das ruas, níveis, profundidade); vagas, ocupação,
produtos, códigos, quantidades e picking são todos inventados (semente fixa).
Uso: python3 gerar_ficticio.py → dados_ficticios.json"""
import json, os, random

random.seed(2710)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dados_ficticios.json')

# rua: (vagas, níveis, profundidade, taxa de ocupação fictícia, picking no nível 1?)
RUAS = {'A': (72, 6, 1, .97, 1), 'B': (72, 6, 1, .71, 1), 'C': (72, 6, 1, .95, 1), 'D': (72, 6, 1, 1.0, 1),
        'E': (72, 6, 1, .86, 1), 'F': (72, 6, 1, .78, 1), 'G': (72, 6, 1, .96, 1), 'H': (72, 6, 1, .80, 1),
        'I': (72, 6, 1, .83, 0), 'J': (72, 6, 1, .98, 0), 'K': (72, 6, 1, .96, 0), 'L': (72, 6, 1, .94, 0),
        'M': (72, 6, 1, .88, 0), 'N': (72, 6, 1, .91, 0), 'O': (72, 6, 1, .74, 0), 'P': (72, 6, 1, 1.0, 0),
        'Q': (36, 6, 1, .99, 0), 'Z': (72, 6, 1, .32, 1), 'R': (28, 5, 4, .55, 0)}

CAT = ['Caixa', 'Fardo', 'Pote', 'Kit', 'Sachê', 'Galão', 'Barra', 'Display']
LIN = ['Aurora', 'Boreal', 'Nébula', 'Órion', 'Vega', 'Lyra', 'Atlas', 'Zênite']
TAM = ['6 un', '12 un', '24 un', '1 kg', '2 kg', '5 L', '900 g', '450 g']
nomes = random.sample([f'{c} {l} {t}' for c in CAT for l in LIN for t in TAM], 60)
prods = [[f'PX{i + 1:04d}', n.upper()] for i, n in enumerate(nomes)]
peso = [1 / (i + 1) ** .9 for i in range(len(prods))]          # poucos produtos ocupam muito (Pareto)

def runs(total, alvo):
    """Distribui 'alvo' posições livres em blocos contíguos (como no galpão real)."""
    livre = [False] * total
    while sum(livre) < alvo:
        i, t = random.randrange(total), random.randint(2, 14)
        for k in range(i, min(total, i + t)):
            if sum(livre) < alvo: livre[k] = True
    return livre

rows = []
for c, (n, l, d, taxa, pk) in RUAS.items():
    c = 'X' + c                                                    # nomes fictícios das ruas: XA, XB, XC...
    tot = n * l * d
    s = []
    for v in range(n):
        for lv in range(l):
            for _ in range(d):
                s.append('P' if pk and lv == 0 else 'T' if random.random() < .015 else 'O')
    oper = [i for i, x in enumerate(s) if x == 'O']
    lv_ = runs(len(oper), round(len(oper) * (1 - taxa)))
    for i, f in zip(oper, lv_):
        if f: s[i] = 'L'
    if c == 'XO':                                                   # uma rua com paletes bloqueados
        for i in random.sample([i for i, x in enumerate(s) if x == 'O'], 40): s[i] = 'K'
    p, q, b, cur, left = [], [], [], 0, 0
    for i, x in enumerate(s):
        if x in 'OK':
            if left <= 0:                                          # produto repete por alguns paletes seguidos
                cur, left = random.choices(range(len(prods)), peso)[0], random.randint(3, 18)
            left -= 1
            p.append(cur); q.append(random.choice([48, 60, 72, 96, 120, 144, 180, 240])); b.append(f'{c}{random.randint(1, 60):02d}')
        else:
            p.append(-1); q.append(0); b.append('')
    np_ = [f'{random.randint(100000, 999999)}' if x >= 0 else '' for x in p]          # nº do palete fictício
    lt = [f'L{random.randint(1, 12):02d}{random.choice("ABCDEFGH")}{random.randint(10, 99)}' if x >= 0 else '' for x in p]
    rows.append(dict(c=c, n=n, l=l, d=d, s=''.join(s), p=p, q=q, b=b, np=np_, lt=lt))

D = dict(fonte='Dados fictícios · demonstração', data='', prods=prods, rows=rows)
json.dump(D, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))

st = ''.join(r['s'] for r in rows)
oper = len(st) - sum(st.count(x) for x in 'PTI')
print(f'posições {len(st)} · operantes {oper} · ocupadas {st.count("O") + st.count("K")} · livres {st.count("L")} '
      f'· ocupação {(st.count("O") + st.count("K")) / oper:.1%} · produtos {len(prods)}')

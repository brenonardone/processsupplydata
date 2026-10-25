"""Gera os HTMLs (1080x1350) do carrossel e das imagens avulsas a partir de dados_anonimizados.json."""
import json
from pathlib import Path

AQUI = Path(__file__).resolve().parent
D = json.loads((AQUI / "dados_anonimizados.json").read_text(encoding="utf-8"))
ruas = [dict(nome=n, op=c - i, oc=o, tx=o / (c - i) * 100) for n, c, i, o in D["ruas"]]
f1 = lambda v: f"{v:.1f}".replace(".", ",")
milhar = lambda n: f"{n:,}".replace(",", ".")
TX = D["oc"] / D["op"] * 100

CSS = """
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;overflow:hidden;font-family:Inter,sans-serif;color:#E6EDF7;
 background:radial-gradient(900px 600px at 90% -5%,rgba(59,130,246,.28),transparent 60%),radial-gradient(700px 500px at -10% 105%,rgba(34,211,238,.14),transparent 60%),#0B0F19}
.s{position:absolute;inset:0;padding:96px 88px 170px;display:flex;flex-direction:column;justify-content:center;gap:40px}
.tag{font-size:28px;font-weight:700;letter-spacing:.08em;color:#22D3EE}
.n{position:absolute;top:96px;right:88px;font-size:28px;font-weight:600;color:#62708C}
h1{font-size:84px;font-weight:800;line-height:1.05;letter-spacing:-.02em}
h2{font-size:64px;font-weight:800;line-height:1.1;letter-spacing:-.015em}
p{font-size:40px;line-height:1.35;color:#B7C3D9}
.big{font-size:200px;font-weight:800;line-height:.95;letter-spacing:-.04em;background:linear-gradient(90deg,#3B82F6,#22D3EE);-webkit-background-clip:text;color:transparent}
.hl{color:#22D3EE}.crit{color:#FB7185}.warn{color:#FBBF24}
.card{background:#151B2B;border:1px solid rgba(154,168,194,.18);border-radius:28px;padding:36px 40px}
.foot{position:absolute;left:88px;right:88px;bottom:56px;display:flex;justify-content:space-between;font-size:28px;color:#62708C;border-top:1px solid rgba(154,168,194,.18);padding-top:24px}
.bars{display:grid;gap:14px}
.row{display:grid;grid-template-columns:170px 1fr 150px;gap:20px;align-items:center;font-size:32px}
.tr{height:34px;background:#1C2438;border-radius:8px;overflow:hidden}.tr i{display:block;height:100%;border-radius:8px}
.row b{text-align:right;font-variant-numeric:tabular-nums}
.flow{display:grid;gap:22px}
.step{display:grid;grid-template-columns:88px 1fr;gap:28px;align-items:center}
.step .k{width:88px;height:88px;border-radius:24px;background:linear-gradient(135deg,#3B82F6,#22D3EE);display:grid;place-items:center;font-size:40px;font-weight:800;color:#0B0F19}
.step b{display:block;font-size:40px}.step span{font-size:32px;color:#9AA8C2}
.br{display:flex;justify-content:space-between;font-size:38px;padding:18px 0;border-bottom:1px solid rgba(154,168,194,.18)}
.br.t{border:0;border-top:3px solid #9AA8C2;font-weight:800}
.shot{border-radius:24px;overflow:hidden;border:1px solid rgba(34,211,238,.35);box-shadow:0 30px 80px -30px rgba(34,211,238,.35)}
.shot img{display:block;width:100%}
.pill{display:inline-block;font-size:30px;font-weight:600;padding:12px 24px;border-radius:999px;background:#151B2B;border:1px solid rgba(154,168,194,.25);margin:0 12px 14px 0}
"""
FOOT = '<div class="foot"><span>[SEU NOME]</span><span>Dados fictícios/anonimizados</span></div>'


def pagina(corpo, num=None):
    n = f'<div class="n">{num}</div>' if num else ""
    return f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>{CSS}</style></head><body>{n}<div class="s">{corpo}</div>{FOOT}</body></html>'


def cor(t):
    return "#FB7185" if t > 95 else "#FBBF24" if t >= 90 else "#3B82F6"


def barras(lista):
    return '<div class="bars">' + "".join(
        f'<div class="row"><span>{r["nome"]}</span><div class="tr"><i style="width:{min(100, r["tx"]):.1f}%;background:{cor(r["tx"])}"></i></div><b>{f1(r["tx"])}%</b></div>'
        for r in lista) + "</div>"


top = sorted(ruas, key=lambda r: -r["tx"])
extremos = top[:3] + [r for r in top if r["nome"] == "Drive-in"] + top[-1:]
cheias = [r for r in ruas if r["tx"] > 95]
minima = top[-1]
ino_pct = D["ino"] / D["cap"] * 100
SERIE = '<div class="tag">DADOS NA PRÁTICA · LOGÍSTICA</div>'

carrossel = [
    SERIE + f'<h1>O armazém estava {f1(TX)}% ocupado.</h1><h2 style="color:#9AA8C2">Mas {len(cheias)} ruas passavam de 95% e uma estava em {round(minima["tx"])}%.</h2><p>Deslize para ver o que a média escondia →</p>',
    '<div class="tag">O PROBLEMA</div><h2>A ocupação era fechada à mão, em um total só.</h2><p>O número existia. O que ninguém via era <span class="hl">onde</span> estava o aperto e onde sobrava espaço.</p>',
    f'<div class="tag">O CONTEXTO</div><h2>{len(ruas)} ruas, 2 setores, {milhar(D["cap"])} posições no setor principal.</h2><p><span class="warn">{round(ino_pct)}% das posições</span> estavam inoperantes, mas entravam no papel como capacidade.</p>',
    '<div class="tag">A ABORDAGEM</div><h2>Cruzei o cadastro de posições com os paletes alocados.</h2><div class="flow">'
    '<div class="step"><div class="k">1</div><div><b>Cadastro de posições</b><span>operante ou inoperante, rua a rua</span></div></div>'
    '<div class="step"><div class="k">2</div><div><b>Paletes no sistema</b><span>cada um precisa cair em endereço válido</span></div></div>'
    '<div class="step"><div class="k">3</div><div><b>Painel por rua</b><span>ocupação, folga e divergências</span></div></div></div>',
    '<div class="tag">O PAINEL</div><h2>Ocupação por rua, por setor e o que precisa de correção.</h2><div class="shot"><img src="painel_barras.png"></div>',
    f'<div class="tag">INSIGHT 1</div><h2>A média de {f1(TX)}% escondia os extremos.</h2>' + barras(extremos),
    f'<div class="tag">INSIGHT 2</div><h2><span class="crit">{D["fora"]} paletes</span> estavam em endereços que não existem.</h2><div class="card">'
    f'<div class="br"><span>Controle manual</span><span>{milhar(D["mapa_manual"])}</span></div>'
    f'<div class="br"><span>Fora do cadastro</span><span class="crit">−{D["fora"]}</span></div>'
    f'<div class="br t"><span>Ocupadas de verdade</span><span>{milhar(D["oc"])}</span></div></div>',
    '<div class="tag">FERRAMENTAS</div><h2>Simples de propósito: roda em qualquer máquina.</h2><div>'
    + "".join(f'<span class="pill">{t}</span>' for t in ["Excel como fonte", "Python · pandas", "openpyxl", "HTML + JavaScript", "Arquivo único offline"])
    + '</div><p>Validação automática: paletes − fora do cadastro − inoperantes − duplicados = ocupadas.</p>',
    '<div class="tag">O APRENDIZADO</div><h1>Média de ocupação é conforto.</h1><h1 class="hl">A decisão está na rua.</h1><p>Onde receber, onde remanejar e o que corrigir no cadastro.</p>',
    '<div class="tag">E NO SEU ARMAZÉM?</div><h2>Como vocês medem ocupação hoje: total geral, por rua ou por posição?</h2><p>Conta nos comentários. Esta é a série <span class="hl">Dados na Prática: Logística</span>. Siga para os próximos.</p>',
]

imagens = {
    "01_capa": SERIE + f'<div class="big">{f1(TX)}%</div><h2>de ocupação no armazém.</h2><p>Parecia sob controle. Até eu abrir rua por rua: <span class="crit">{len(cheias)} acima de 95%</span>, uma em <span class="hl">{round(minima["tx"])}%</span>.</p>',
    "02_painel": '<div class="tag">DO TOTAL À RUA</div><h2>Um painel que mostra onde o espaço aperta e onde sobra.</h2><div class="shot"><img src="painel_barras.png"></div>',
    "03_como_funciona": '<div class="tag">COMO FUNCIONA</div><h2>Três passos, um número em que dá para confiar.</h2><div class="flow">'
    '<div class="step"><div class="k">1</div><div><b>Ler o cadastro</b><span>posições operantes e inoperantes</span></div></div>'
    '<div class="step"><div class="k">2</div><div><b>Validar cada palete</b><span>endereço existe? está liberado? já tem palete?</span></div></div>'
    '<div class="step"><div class="k">3</div><div><b>Publicar o painel</b><span>HTML offline, filtros e exportação CSV</span></div></div></div>'
    f'<div class="card"><p style="font-size:34px">{milhar(D["paletes"])} paletes − {D["fora"]} fora do cadastro − {D["em_inop"]} em inoperante − {D["dup"]} duplicado = <b class="hl">{milhar(D["oc"])} ocupadas</b></p></div>',
}

assert D["paletes"] - D["fora"] - D["em_inop"] - D["dup"] == D["oc"]
for i, corpo in enumerate(carrossel, 1):
    (AQUI / f"slide_{i:02d}.html").write_text(pagina(corpo, f"{i}/{len(carrossel)}"), encoding="utf-8")
for k, corpo in imagens.items():
    (AQUI / f"img_{k}.html").write_text(pagina(corpo), encoding="utf-8")
print(len(carrossel), "slides,", len(imagens), "imagens")

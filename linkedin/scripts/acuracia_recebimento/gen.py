import base64, os
C = os.path.dirname(os.path.abspath(__file__)); F = C + '/../v3/f2/'
ff = lambda fam, fn, w: "@font-face{font-family:'%s';font-weight:%s;src:url(data:font/woff2;base64,%s)}" % (fam, w, base64.b64encode(open(F+fn,'rb').read()).decode())
FONTS = ff('Oswald','oswald.woff2','200 700') + ff('Inter','inter.woff2','100 900') + ff('JBM','jbm.woff2','100 800')
CSS = """*{box-sizing:border-box}body{margin:0;width:1080px;height:1350px;background:#F5F2F0;color:#221A16;font-family:Inter;position:relative;overflow:hidden}
.top{position:absolute;left:72px;right:72px;top:64px;display:flex;justify-content:space-between;font:700 22px JBM;letter-spacing:.16em;text-transform:uppercase;color:#F97316}.top span:last-child{color:#A3978F}
h1{position:absolute;left:72px;right:72px;top:130px;margin:0;font:700 96px/1.02 Oswald}h1 em{font-style:normal;color:#6D28D9}
p.t{position:absolute;left:72px;right:72px;top:400px;margin:0;font-size:36px;line-height:1.4;color:#6B5F58}p.t b{color:#221A16}
.vis{position:absolute;left:72px;right:72px;top:640px;height:500px}
.card{background:#fff;border:1px solid #E0DCD9;border-radius:28px;box-shadow:0 1px 2px rgba(34,26,22,.05),0 18px 40px -20px rgba(34,26,22,.3)}
.lb{font:700 20px JBM;letter-spacing:.14em;text-transform:uppercase;color:#6B5F58}
.big{font:700 128px/1 Oswald;font-variant-numeric:tabular-nums}
.bar{position:absolute;left:72px;bottom:120px;display:flex;gap:10px}.bar i{width:60px;height:6px;border-radius:3px;background:#E0DCD9}.bar i.on{background:linear-gradient(90deg,#FB923C,#F97316,#6D28D9)}
.foot{position:absolute;left:72px;right:72px;bottom:56px;display:flex;justify-content:space-between;font-size:22px;color:#A3978F}
.q{position:absolute;left:72px;right:72px;top:1160px;font:600 32px Inter;color:#221A16}"""
def vs():
    return """<div class="vis" style="display:flex;gap:28px">
<div class="card" style="flex:1;min-width:0;padding:40px"><div class="lb">O painel dizia</div><div class="big" style="color:#A3978F;margin-top:30px">96,4%</div><div style="font-size:26px;color:#6B5F58;margin-top:24px">acurácia pela planilha principal</div></div>
<div class="card" style="flex:1;min-width:0;padding:40px;border:3px solid #F97316"><div class="lb" style="color:#F97316">A realidade era</div><div class="big" style="color:#6D28D9;margin-top:30px">94,1%</div><div style="font-size:26px;color:#6B5F58;margin-top:24px">somando as divergências do controle paralelo</div></div></div>"""
def cruz():
    box = lambda t, s, c: f'<div class="card" style="padding:30px 34px;border-left:8px solid {c}"><div class="lb">{t}</div><div style="font-size:28px;margin-top:10px">{s}</div></div>'
    return f"""<div class="vis" style="display:grid;grid-template-columns:1fr 90px 1fr;align-items:center;gap:0">
<div style="display:flex;flex-direction:column;gap:24px">{box('Planilha principal','cada nota: recebida, OK ou divergente','#6D28D9')}{box('Controle da conferência','caderno à parte, com as divergências contadas','#F97316')}</div>
<div style="font:700 70px Oswald;color:#F97316;text-align:center">→</div>
<div class="card" style="padding:40px;text-align:center"><div class="lb">Cruzamento</div><div style="font:700 64px/1.1 Oswald;margin-top:18px">nota a nota</div><div style="font-size:26px;color:#6B5F58;margin-top:16px">jul · ago · set</div></div></div>"""
def prop():
    return """<div class="vis"><div class="card" style="padding:48px">
<div class="lb">De cada 10 divergências encontradas</div>
<div style="display:flex;gap:10px;margin-top:40px">""" + ''.join(f'<div style="flex:1;height:150px;border-radius:14px;background:{"#6D28D9" if i<6 else "#F97316"}"></div>' for i in range(10)) + """</div>
<div style="display:flex;justify-content:space-between;margin-top:30px;font-size:30px"><span><b style="color:#6D28D9">6</b> estavam no sistema</span><span><b style="color:#F97316">4</b> só no controle paralelo</span></div>
<div style="font-size:24px;color:#A3978F;margin-top:34px">Proporção arredondada · jul a set</div></div></div>"""
def meses():
    rows = [('Jul', 97.6, 95.1), ('Ago', 94.7, 93.5), ('Set', 97.1, 93.2)]
    sc = lambda v: (v-90)/10*100
    r = ''.join(f"""<div style="display:grid;grid-template-columns:90px 1fr;align-items:center;gap:20px;margin-top:34px"><div style="font:700 40px Oswald">{m}</div><div>
<div style="display:flex;align-items:center;gap:16px"><div style="height:30px;width:{sc(a)*.78}%;background:#D9CFCA;border-radius:8px"></div><span style="font:700 26px JBM;color:#A3978F">{str(a).replace('.',',')}%</span></div>
<div style="display:flex;align-items:center;gap:16px;margin-top:10px"><div style="height:30px;width:{sc(b)*.78}%;background:linear-gradient(90deg,#F97316,#6D28D9);border-radius:8px"></div><span style="font:700 26px JBM;color:#6D28D9">{str(b).replace('.',',')}%</span></div></div></div>""" for m, a, b in rows)
    return f"""<div class="vis"><div class="card" style="padding:40px 48px"><div style="display:flex;gap:30px;font-size:24px;color:#6B5F58"><span><i style="display:inline-block;width:18px;height:18px;border-radius:4px;background:#D9CFCA;vertical-align:-2px"></i> painel</span><span><i style="display:inline-block;width:18px;height:18px;border-radius:4px;background:#6D28D9;vertical-align:-2px"></i> realidade</span><span style="margin-left:auto;color:#A3978F">eixo de 90% a 100%</span></div>{r}</div></div>"""
def impacto():
    it = lambda n, t: f'<div class="card" style="padding:30px 36px;display:flex;gap:26px;align-items:center"><div style="font:700 56px Oswald;color:#F97316;width:60px">{n}</div><div style="font-size:30px;line-height:1.35">{t}</div></div>'
    return f"""<div class="vis" style="display:flex;flex-direction:column;gap:22px">{it('1','Quem planeja estoque confia no <b>sistema</b>, não no caderno.')}{it('2','Divergência fora do sistema vira <b>sobra ou ruptura escondida</b>.')}{it('3','E 94% é um <b>piso</b>: o real pode ser pior.')}</div>"""
def acao():
    return """<div class="vis"><div class="card" style="padding:48px;border:3px solid #6D28D9">
<div class="lb" style="color:#6D28D9">A mudança</div>
<div style="font:700 54px/1.15 Oswald;margin-top:22px">Lançar o contado físico e a divergência na própria planilha de recebimento.</div>
<div style="font-size:30px;color:#6B5F58;margin-top:26px">A acurácia passa a ser medida na fonte, e não por cruzamento.</div></div></div>"""
SL = [
 ('O painel dizia 96%.<br><em>A realidade era 94%.</em>', 'Acurácia de recebimento num CD: o que a planilha principal <b>não mostrava</b>.', vs(), None),
 ('Como eu<br><em>medi</em>', 'Cruzei a planilha principal com o controle da conferência, <b>nota a nota</b>, de julho a setembro.', cruz(), None),
 ('O que<br><em>apareceu</em>', 'Quase <b>4 em cada 10</b> divergências estavam só no controle paralelo. No sistema, a nota constava como OK.', prop(), None),
 ('Todo mês,<br><em>a mesma distância</em>', 'Em setembro, o painel mostrava 97,1%. Somando o que ficou de fora, eram <b>93,2%</b>.', meses(), None),
 ('Por que 2 pontos<br><em>importam</em>', 'Parece pouco. Não é, quando a decisão sai do número errado.', impacto(), None),
 ('O que<br><em>muda agora</em>', 'Uma regra simples fecha a distância entre o painel e a doca.', acao(), 'Você mede acurácia na contagem ou no sistema?'),
]
for i, (h, p, v, q) in enumerate(SL, 1):
    html = f"""<!doctype html><html><head><meta charset=utf-8><style>{FONTS}{CSS}</style></head><body>
<div class=top><span>Dados na prática · Logística</span><span>{i}/6</span></div><h1>{h}</h1><p class=t>{p}</p>{v}{f'<div class=q>{q}</div>' if q else ''}
<div class=bar>{''.join(f'<i class={"on" if k<i else ""}></i>' for k in range(6))}</div>
<div class=foot><span>Dados fictícios/anonimizados para fins ilustrativos</span><span>{'arraste →' if i<6 else ''}</span></div></body></html>"""
    open(f'{C}/slide_{i:02d}.html','w').write(html)

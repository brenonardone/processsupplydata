import base64, os
S = os.path.dirname(os.path.abspath(__file__))
def ff(fam, fn, w): return "@font-face{font-family:'%s';font-weight:%s;src:url(data:font/woff2;base64,%s)}" % (fam, w, base64.b64encode(open(f'{S}/f2/{fn}.woff2','rb').read()).decode())
FONTS = ff('Oswald','oswald','200 700') + ff('Inter','inter','100 900') + ff('JBM','jbm','100 800')
SL = [
 ('hi_26.png', 'Devolução<br><em>em 3D</em>', 'Um CD fictício em cinco etapas: doca, conferência, triagem, inspeção e destino.', None),
 ('hi_5.4.png', 'Doca<br><em>de chegada</em>', 'Três transportadoras encostam e descarregam os paletes na área de espera.', None),
 ('hi_9.png', 'Conferência<br><em>no scanner</em>', 'Cada nota passa no scanner: <b>853 registros</b> e <b>47.768 unidades</b> em 50 dias.', None),
 ('hi_13.png', 'Triagem<br><em>por motivo</em>', 'Um corredor por motivo. <b>Divergência comercial</b> soma 634 registros e 92,3% das unidades.', '1 palete na cena = 10 registros'),
 ('hi_17.4.png', 'Inspeção<br><em>de qualidade</em>', 'A qualidade separa o que volta ao estoque do que vai para avaria ou descarte.', None),
 ('hi_21.5.png', '<em>1,6%</em><br>de descarte', 'O restante volta ao estoque ou segue em análise. Responsável principal: Comercial, com 82,2%.', 'Onde a devolução da sua operação mais trava?'),
]
for i, (img, h, p, nota) in enumerate(SL, 1):
    b64 = base64.b64encode(open(f'{S}/dist/{img}','rb').read()).decode()
    html = f"""<!doctype html><html><head><meta charset=utf-8><style>{FONTS}
*{{box-sizing:border-box}}body{{margin:0;width:1080px;height:1350px;background:#F5F2F0;color:#221A16;font-family:Inter;position:relative;overflow:hidden}}
.top{{position:absolute;left:64px;right:64px;top:64px;display:flex;justify-content:space-between;font:700 22px JBM;letter-spacing:.16em;text-transform:uppercase;color:#F97316}}
.top span:last-child{{color:#A3978F}}
h1{{position:absolute;left:64px;right:64px;top:126px;margin:0;font:700 108px/1.0 Oswald;text-transform:none}}
h1 em{{font-style:normal;color:#6D28D9}}
p{{position:absolute;left:64px;right:64px;top:378px;margin:0;font-size:34px;line-height:1.38;color:#6B5F58}}
p b{{color:#221A16}}
.img{{position:absolute;left:40px;right:40px;top:560px;height:563px;border-radius:24px;overflow:hidden;border:1px solid #E0DCD9;box-shadow:0 1px 2px rgba(34,26,22,.05),0 18px 40px -18px rgba(34,26,22,.3)}}
.img img{{width:100%;height:100%;object-fit:cover;display:block}}
.nota{{position:absolute;left:64px;right:64px;top:1150px;font:600 28px Inter;color:#221A16}}
.foot{{position:absolute;left:64px;right:64px;bottom:56px;display:flex;justify-content:space-between;font-size:22px;color:#A3978F}}
.bar{{position:absolute;left:64px;bottom:116px;display:flex;gap:10px}}.bar i{{width:60px;height:6px;border-radius:3px;background:#E0DCD9}}.bar i.on{{background:linear-gradient(90deg,#FB923C,#F97316,#6D28D9)}}
</style></head><body>
<div class=top><span>Dados na prática · Logística</span><span>{i}/6</span></div>
<h1>{h}</h1><p>{p}</p><div class=img><img src="data:image/png;base64,{b64}"></div>
{f'<div class=nota>{nota}</div>' if nota else ''}
<div class=bar>{''.join(f'<i class={"on" if k<i else ""}></i>' for k in range(6))}</div>
<div class=foot><span>Dados fictícios/anonimizados para fins ilustrativos</span><span>{'arraste →' if i<6 else ''}</span></div>
</body></html>"""
    open(f'{S}/dist/slide_{i:02d}.html','w').write(html)
print('ok')

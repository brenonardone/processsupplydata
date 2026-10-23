import base64, json
F='/mnt/project-files/posts/2026-10-20_guia-expedicao/_fonte/fonts/'
def ff(fam,file,w): return "@font-face{font-family:'%s';font-weight:%d;src:url(data:font/ttf;base64,%s)}"%(fam,w,base64.b64encode(open(F+file,'rb').read()).decode())
FONTS=ff('BarlowC','BarlowCondensed-Bold.ttf',700)+ff('Barlow','Barlow-Regular.ttf',400)+ff('Barlow','Barlow-SemiBold.ttf',600)
S0=[
 ('hi_13.png','Inventário cíclico<br><em>em 3D</em>','Simulei uma contagem do dia num armazém de 8 ruas, do começo ao fim.',None),
 ('hi_7.png','A lista do dia<br><em>acende as ruas</em>','8 ruas e 1.669 paletes a contar. O painel já nasce com a lista.',None),
 ('hi_16.png','Cada posição<br><em>muda de cor</em>','O robô passa e lê: <b class=g>verde</b> confere com o sistema, <b class=r>vermelho</b> é divergência.',None),
 ('hi_19.png','O painel<br><em>ao vivo</em>','Paletes contados, divergências e acurácia atualizam a cada leitura.','Acurácia = paletes sem divergência ÷ paletes contados'),
 ('hi_25.6.png','Recontagem<br><em>na hora</em>','A divergência volta para o robô, ele reconta e a posição fica <b class=g>verde</b>.',None),
 ('hi_29.png','<em>98,1%</em><br>de acurácia','1.653 paletes contados em 8 ruas.<br>Você simularia o seu inventário antes de contar?',None),
]
S=[
 ('hi_2.png','Devolução<br><em>em 3D</em>','Uma maquete de CD fictício: da carreta ao destino final de cada caixa.',None),
 ('hi_6.png','Doca<br><em>de chegada</em>','Carretas encostam e descem os paletes. Nos dias de pico, a doca enche.',None),
 ('hi_11.png','Conferência<br><em>nota e lacre</em>','Quatro conferentes checam a NF de devolução e o lacre; o contador sobe a cada registro.',None),
 ('hi_16.png','Triagem<br><em>por motivo</em>','Divergência Comercial responde por 74% dos 853 registros.','Responsável: Comercial 82,2% · Logística 15,2%'),
 ('hi_22.png','Três<br><em>destinos</em>','Inspeção decide: estoque, quarentena ou descarte, com 1,6% das unidades descartadas.',None),
 ('hi_28.png','Onde a devolução<br><em>trava?</em>','Arquivo HTML interativo com linha do tempo, filtros e câmera livre.',None),
]
for i,(img,h,p,nota) in enumerate(S,1):
    b64=base64.b64encode(open('dout/'+img,'rb').read()).decode()
    html=f"""<!doctype html><html><head><meta charset=utf-8><style>{FONTS}
*{{box-sizing:border-box}}body{{margin:0;width:1080px;height:1350px;background:#E9EEF5;color:#0F1E36;font-family:Barlow;position:relative;overflow:hidden}}
.top{{position:absolute;left:64px;right:64px;top:64px;display:flex;justify-content:space-between;font:700 24px BarlowC;letter-spacing:.2em;text-transform:uppercase;color:#2563EB}}
.top span:last-child{{color:#8A97AD}}
h1{{position:absolute;left:64px;right:64px;top:130px;margin:0;font:700 104px/0.98 BarlowC;}}
h1 em{{font-style:normal;color:#2563EB}}
p{{position:absolute;left:64px;right:64px;top:370px;margin:0;font-size:36px;line-height:1.35;color:#4B5B75}}
.img{{position:absolute;left:40px;right:40px;top:560px;height:563px;border-radius:24px;overflow:hidden;border:1px solid #D5DDE8;box-shadow:0 20px 50px -24px rgba(15,30,54,.45)}}
.img img{{width:100%;height:100%;object-fit:cover;display:block}}
.nota{{position:absolute;left:64px;right:64px;top:1150px;font-size:28px;color:#0F1E36}}
.foot{{position:absolute;left:64px;right:64px;bottom:56px;display:flex;justify-content:space-between;font-size:24px;color:#8A97AD}}
.bar{{position:absolute;left:64px;bottom:120px;display:flex;gap:10px}}.bar i{{width:60px;height:6px;border-radius:3px;background:#D5DDE8}}.bar i.on{{background:linear-gradient(90deg,#2563EB,#16A34A)}}
</style></head><body>
<div class=top><span>Dados na prática · Logística</span><span>{i}/6</span></div>
<h1>{h}</h1><p>{p}</p><div class=img><img src="data:image/png;base64,{b64}"></div>
{f'<div class=nota>{nota}</div>' if nota else ''}
<div class=bar>{''.join(f'<i class={"on" if k<i else ""}></i>' for k in range(6))}</div>
<div class=foot><span>Dados fictícios/anonimizados para fins ilustrativos</span><span>{'arraste →' if i<6 else ''}</span></div>
</body></html>"""
    open(f'dout/slide_{i:02d}.html','w').write(html)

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
 ('hi_28.png','Devolução<br><em>em 3D</em>','Um CD fictício inteiro: da carreta ao destino final de cada caixa.',None),
 ('hi_6.png','Doca<br><em>de chegada</em>','Carretas encostam, as portas abrem e as empilhadeiras descem os paletes.',None),
 ('hi_11.png','Conferência<br><em>nota e lacre</em>','O pórtico scanner passa sobre cada palete e o contador sobe.',None),
 ('hi_15.png','Triagem<br><em>por motivo</em>','Divergência Comercial responde por 74% dos 853 registros.','Responsável: Comercial 82,2% · Logística 15,2%'),
 ('hi_19.png','Inspeção<br><em>com laser</em>','Braços robóticos analisam cada caixa antes do destino.',None),
 ('hi_22.5.png','Três<br><em>destinos</em>','Estoque, quarentena ou descarte, com 1,6% das unidades descartadas.',None),
]
for i,(img,h,p,nota) in enumerate(S,1):
    b64=base64.b64encode(open('v2/dist/'+img,'rb').read()).decode()
    html=f"""<!doctype html><html><head><meta charset=utf-8><style>{FONTS}
*{{box-sizing:border-box}}body{{margin:0;width:1080px;height:1350px;background:radial-gradient(1000px 700px at 85% 0%,rgba(34,211,238,.16),transparent 60%),#0B1220;color:#EAF6FF;font-family:Barlow;position:relative;overflow:hidden}}
.top{{position:absolute;left:64px;right:64px;top:64px;display:flex;justify-content:space-between;font:700 24px BarlowC;letter-spacing:.2em;text-transform:uppercase;color:#22D3EE}}
.top span:last-child{{color:#6F84A3}}
h1{{position:absolute;left:64px;right:64px;top:130px;margin:0;font:700 104px/0.98 BarlowC;}}
h1 em{{font-style:normal;color:#22D3EE;text-shadow:0 0 24px rgba(34,211,238,.5)}}
p{{position:absolute;left:64px;right:64px;top:370px;margin:0;font-size:36px;line-height:1.35;color:#A9BBD6}}
.img{{position:absolute;left:40px;right:40px;top:560px;height:563px;border-radius:24px;overflow:hidden;border:1px solid rgba(34,211,238,.35);box-shadow:0 0 50px -14px rgba(34,211,238,.45)}}
.img img{{width:100%;height:100%;object-fit:cover;display:block}}
.nota{{position:absolute;left:64px;right:64px;top:1150px;font-size:28px;color:#EAF6FF}}
.foot{{position:absolute;left:64px;right:64px;bottom:56px;display:flex;justify-content:space-between;font-size:24px;color:#6F84A3}}
.bar{{position:absolute;left:64px;bottom:120px;display:flex;gap:10px}}.bar i{{width:60px;height:6px;border-radius:3px;background:rgba(148,180,220,.2)}}.bar i.on{{background:#22D3EE;box-shadow:0 0 8px #22D3EE}}
</style></head><body>
<div class=top><span>Dados na prática · Logística</span><span>{i}/6</span></div>
<h1>{h}</h1><p>{p}</p><div class=img><img src="data:image/png;base64,{b64}"></div>
{f'<div class=nota>{nota}</div>' if nota else ''}
<div class=bar>{''.join(f'<i class={"on" if k<i else ""}></i>' for k in range(6))}</div>
<div class=foot><span>Dados fictícios/anonimizados para fins ilustrativos</span><span>{'arraste →' if i<6 else ''}</span></div>
</body></html>"""
    open(f'v2/dist/slide_{i:02d}.html','w').write(html)

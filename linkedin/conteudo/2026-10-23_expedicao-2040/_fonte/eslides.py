import base64
def ff(fam,file): return "@font-face{font-family:'%s';font-weight:100 900;src:url(data:font/ttf;base64,%s)}"%(fam,base64.b64encode(open('fonts/'+file,'rb').read()).decode())
FONTS=ff('Orbitron','Orbitron%5Bwght%5D.ttf')+ff('Exo 2','Exo2%5Bwght%5D.ttf')
S=[('hi_2.png','Expedição<br><em>2040</em>','Simulei a expedição de um galpão em 3D, do pedido à carreta lacrada.'),
 ('hi_7.png','Os pedidos<br><em>acendem</em>','Os paletes saem das ruas e descem para a separação.'),
 ('hi_12.png','Câmera<br><em>de trilho</em>','O palete segue pela esteira até a doca.'),
 ('hi_19.png','Lacres<br><em>no HUD</em>','As carretas enchem e cada doca fecha o lacre.'),
 ('hi_23.png','Painel<br><em>holográfico</em>','7.791 pedidos, 1.242 paletes, 73 carretas, B2B × B2C e turnos ao vivo.'),
 ('hi_29.png','<em>98,2%</em><br>faturados','Que indicador da sua expedição você colocaria nesse painel?')]
for i,(img,h,p) in enumerate(S,1):
    b64=base64.b64encode(open('eout/'+img,'rb').read()).decode()
    html=f"""<!doctype html><html><head><meta charset=utf-8><style>{FONTS}
*{{box-sizing:border-box}}body{{margin:0;width:1080px;height:1350px;background:radial-gradient(1100px 700px at 90% 0%,rgba(255,46,151,.22),transparent 60%),radial-gradient(900px 600px at 0% 100%,rgba(0,240,255,.14),transparent 60%),#0B0B1E;color:#F2EEFF;font-family:'Exo 2';position:relative;overflow:hidden}}
body:after{{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.02) 0 1px,transparent 1px 3px)}}
.k{{position:absolute;width:70px;height:70px;border:3px solid #00F0FF;filter:drop-shadow(0 0 6px #00F0FF)}}
.k1{{top:24px;left:24px;border-right:0;border-bottom:0}}.k2{{top:24px;right:24px;border-left:0;border-bottom:0}}.k3{{bottom:24px;left:24px;border-right:0;border-top:0}}.k4{{bottom:24px;right:24px;border-left:0;border-top:0}}
.top{{position:absolute;left:68px;right:68px;top:72px;display:flex;justify-content:space-between;font:600 20px Orbitron;letter-spacing:.24em;text-transform:uppercase;color:#00F0FF}}
.top span:last-child{{color:#A99FD0}}
h1{{position:absolute;left:68px;right:68px;top:136px;margin:0;font:900 88px/1.08 Orbitron;color:#fff;text-shadow:0 0 14px rgba(255,46,151,.85),0 0 40px rgba(255,46,151,.45)}}
h1 em{{font-style:normal;color:#00F0FF;text-shadow:0 0 14px rgba(0,240,255,.85),0 0 40px rgba(0,240,255,.45)}}
p{{position:absolute;left:68px;right:68px;top:378px;margin:0;font-size:38px;line-height:1.3;color:#CFC6F2}}
.img{{position:absolute;left:40px;right:40px;top:570px;height:563px;overflow:hidden;border:2px solid rgba(255,46,151,.6);box-shadow:0 0 50px -10px rgba(255,46,151,.6);clip-path:polygon(0 0,calc(100% - 30px) 0,100% 30px,100% 100%,30px 100%,0 calc(100% - 30px))}}
.img img{{width:100%;height:100%;object-fit:cover;display:block}}
.bar{{position:absolute;left:68px;bottom:130px;display:flex;gap:10px}}.bar i{{width:56px;height:6px;transform:skewX(-20deg);background:rgba(169,159,208,.25)}}.bar i.on{{background:#FF2E97;box-shadow:0 0 8px #FF2E97}}
.foot{{position:absolute;left:68px;right:68px;bottom:66px;display:flex;justify-content:space-between;font-size:24px;color:#6E6596}}
</style></head><body><i class="k k1"></i><i class="k k2"></i><i class="k k3"></i><i class="k k4"></i>
<div class=top><span>Dados na prática · Logística</span><span>{i}/6</span></div>
<h1>{h}</h1><p>{p}</p><div class=img><img src="data:image/png;base64,{b64}"></div>
<div class=bar>{''.join(f'<i class={"on" if k<i else ""}></i>' for k in range(6))}</div>
<div class=foot><span>Dados fictícios/anonimizados para fins ilustrativos</span><span>{'arraste →' if i<6 else ''}</span></div>
</body></html>"""
    open(f'eout/slide_{i:02d}.html','w').write(html)

import base64,sys,os
S=os.path.dirname(os.path.abspath(__file__))
t=open(f'{S}/template.html',encoding='utf-8').read()
ff=''
for fam,fn,w in [('Oswald','oswald','200 700'),('Inter','inter','100 900'),('JetBrains Mono','jbm','100 800')]:
    b=base64.b64encode(open(f'{S}/f2/{fn}.woff2','rb').read()).decode()
    ff+=f"@font-face{{font-family:'{fam}';src:url(data:font/woff2;base64,{b}) format('woff2');font-weight:{w};font-display:swap}}\n"
t=t.replace('/*FONTS*/',ff).replace('@@THREE@@',open(f'{S}/three_inline.html',encoding='utf-8').read().strip()).replace('/*APP*/',open(f'{S}/app.js',encoding='utf-8').read())
os.makedirs(f'{S}/dist',exist_ok=True)
open(f'{S}/dist/devolucao_3d_fluxo.html','w',encoding='utf-8').write(t)
print(len(t))

import base64
def ff(fam,file): return "@font-face{font-family:'%s';font-weight:100 900;src:url(data:font/ttf;base64,%s) format('truetype')}"%(fam,base64.b64encode(open('fonts/'+file,'rb').read()).decode())
fonts=ff('Orbitron','Orbitron%5Bwght%5D.ttf')+ff('Exo 2','Exo2%5Bwght%5D.ttf')
t=open('exp3d_template.html',encoding='utf-8').read().replace('/*FONTS*/',fonts).replace('/*THREE*/',open('three.js',encoding='utf-8').read())
open('eout/expedicao_2040.html','w',encoding='utf-8').write(t); print(len(t))

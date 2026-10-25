import base64
F='/mnt/project-files/posts/2026-10-20_guia-expedicao/_fonte/fonts/'
def ff(fam,file,w): return "@font-face{font-family:'%s';font-weight:%d;src:url(data:font/ttf;base64,%s) format('truetype')}"%(fam,w,base64.b64encode(open(F+file,'rb').read()).decode())
fonts='\n'.join([ff('BarlowC','BarlowCondensed-Bold.ttf',700),ff('BarlowC','BarlowCondensed-SemiBold.ttf',600),ff('Barlow','Barlow-Regular.ttf',400),ff('Barlow','Barlow-SemiBold.ttf',600)])
t=open('inv3d_template.html',encoding='utf-8').read().replace('/*FONTS*/',fonts).replace('/*THREE*/',open('three.js',encoding='utf-8').read())
open('out/inventario_ciclico_3d.html','w',encoding='utf-8').write(t); print(len(t))

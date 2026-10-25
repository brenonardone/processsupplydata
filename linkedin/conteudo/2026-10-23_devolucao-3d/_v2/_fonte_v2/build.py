import base64
F='/mnt/project-files/posts/2026-10-20_guia-expedicao/_fonte/fonts/'
def ff(fam,file,w): return "@font-face{font-family:'%s';font-weight:%d;src:url(data:font/ttf;base64,%s) format('truetype')}"%(fam,w,base64.b64encode(open(F+file,'rb').read()).decode())
fonts='\n'.join([ff('BarlowC','BarlowCondensed-Bold.ttf',700),ff('BarlowC','BarlowCondensed-SemiBold.ttf',600),ff('Barlow','Barlow-Regular.ttf',400),ff('Barlow','Barlow-Medium.ttf',500),ff('Barlow','Barlow-SemiBold.ttf',600)])
app=open('dist/app.js',encoding='utf-8').read().replace('</script','<\\/script')
pre="Promise.all([document.fonts.load('700 30px BarlowC'),document.fonts.load('600 30px BarlowC'),document.fonts.load('500 20px Barlow'),document.fonts.load('600 20px Barlow')]).catch(function(){}).then(function(){\n"
t=open('template.html',encoding='utf-8').read().replace('/*FONTS*/',fonts).replace('/*APP*/',pre+app+"\n});")
open('dist/devolucao_3d_cinematica.html','w',encoding='utf-8').write(t); print(len(t))

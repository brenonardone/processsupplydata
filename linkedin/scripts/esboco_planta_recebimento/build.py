import base64,os
S=os.path.dirname(os.path.abspath(__file__))
F=f'{S}/../v3/f2/jbm.woff2'
ff="@font-face{font-family:'JetBrains Mono';font-weight:100 800;src:url(data:font/woff2;base64,%s)}"%base64.b64encode(open(F,'rb').read()).decode()
h=open(f'{S}/base.html').read()
h=h.replace('<style>','<style>'+ff,1).replace('</body>','<script>'+open(f'{S}/recmode.js').read()+'</script>\n</body>',1)
open(f'{S}/vid.html','w').write(h); print(len(h))

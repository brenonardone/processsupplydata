"""Monta o HTML do post (claro, anonimizado) a partir do template do laboratório + novo.js + dados_anon.json.
Uso: python montar.py <three.min.js>"""
import sys, re
T = open('/mnt/project-files/laboratorio/dev/galpao_3d_real/_fonte/template.html').read()
def entre(a, b): i = T.index(a); return T[i:T.index(b, i)]
geo = entre('(function(){', '// ================= RESUMO DOS DADOS').replace("$('dt').textContent = D.data;\n", '')
cena = entre('// ================= CENA', '// ---------- posições: paletes')
for a, b in [("'#03060C'", "'#EEF3F8'"), ("color:'#060C18'", "color:'#FBFDFF'"), ('0x0f2a48, 0x0a1a30', '0xcbd8e8, 0xe1e9f2'),
             ('0x7FD6FF', '0x2563EB'), ('0x38E1FF', '0x0EA5E9'), ('0xcfe6ff, 0x1a1208, 1.1', '0xffffff, 0xdfe6ee, 1.25'), ('opacity = .55', 'opacity = .7')]:
    cena = cena.replace(a, b)
loop = entre('// ================= LOOP E CONTROLES', '// dica do palete')
loop = re.sub(r"\$\('b-cor'\)\.onclick = .*\n", '', loop)
fim = T[T.index('const inicia'):T.index('</script>', T.index('const inicia'))]
js = open('novo.js').read().replace('/*CENA*/', cena).replace('/*LOOP*/', loop)
CSS = open('estilo.css').read(); HUD = open('hud.html').read()
html = f'''<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Galpão 3D</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600&family=JetBrains+Mono:wght@500;700&display=swap">
<style>{CSS}</style></head><body>
{HUD}
<script type="application/json" id="dados">{open('dados_anon.json').read().replace('</','<\\/')}</script>
<script>{open(sys.argv[1]).read()}</script>
<script>
{geo}{js}
{fim}</script></body></html>'''
open('../anonimizado/galpao_3d_anonimizado.html', 'w').write(html); print(len(html)//1024, 'KB')

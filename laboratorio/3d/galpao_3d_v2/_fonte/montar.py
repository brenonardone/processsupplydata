"""Junta template + posicoes_ladoA.json (do galpão 3D real) + bundle Three.js r160 em ../galpao_3d_v2.html (arquivo único, offline).
Bundle: npm i three@0.160.0 esbuild && npx esbuild bundle_entry.js --bundle --minify --format=iife --outfile=three_bundle.js
Uso: python3 montar.py caminho/three_bundle.js"""
import sys, os
AQUI = os.path.dirname(os.path.abspath(__file__))
JSON = os.path.join(AQUI, '../../../dev/galpao_3d_real/_fonte/posicoes_ladoA.json')
s = open(os.path.join(AQUI, 'template.html'), encoding='utf-8').read()
d = open(JSON, encoding='utf-8').read().replace('</', '<\\/')
t = open(sys.argv[1], encoding='utf-8').read().replace('</script', '<\\/script')
s = s.replace('/*DADOS*/', d, 1).replace('/*THREE*/', t, 1)
open(os.path.join(AQUI, '../galpao_3d_v2.html'), 'w', encoding='utf-8').write(s)
print(len(s)//1024, 'KB')

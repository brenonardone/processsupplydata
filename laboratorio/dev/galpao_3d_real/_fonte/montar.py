"""Junta template + posicoes_ladoA.json + three.min.js (r160) em ../galpao_3d_real.html (arquivo único, offline)."""
import sys
T = sys.argv[1]  # caminho do three.min.js
s = open('template.html').read()
d = open('posicoes_ladoA.json').read().replace('</', '<\\/')
s = s.replace('/*DADOS*/', d, 1).replace('/*THREE*/', open(T).read(), 1)
open('../galpao_3d_real.html', 'w').write(s)
print(len(s)//1024, 'KB')

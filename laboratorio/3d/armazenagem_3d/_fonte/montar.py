"""Monta ../armazenagem_3d.html (arquivo único, offline): template + dados.json + three r128 + OrbitControls.
three.min.js e OrbitControls.js: npm pack three@0.128.0 (build/ e examples/js/controls/).
Uso: python3 gerar_dados.py && python3 montar.py"""
import os
A = os.path.dirname(os.path.abspath(__file__))
rd = lambda f: open(os.path.join(A, f), encoding='utf-8').read()
s = rd('template.html')
s = s.replace('/*DADOS*/', rd('dados.json').replace('</', '<\\/'), 1)
s = s.replace('/*THREE*/', rd('three.min.js').replace('</script', '<\\/script'), 1)
s = s.replace('/*ORBIT*/', rd('OrbitControls.js').replace('</script', '<\\/script'), 1)
open(os.path.join(A, '../armazenagem_3d.html'), 'w', encoding='utf-8').write(s)
print(len(s) // 1024, 'KB')

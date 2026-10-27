"""Monta ../armazenagem_3d_ficticio.html (arquivo único, offline) com dados fictícios. ?rec = modo vídeo."""
import os
A = os.path.dirname(os.path.abspath(__file__))
rd = lambda f: open(os.path.join(A, f), encoding='utf-8').read()
s = rd('template.html')
s = s.replace('/*DADOS*/', rd('dados_ficticios.json').replace('</', '<\\/'), 1)
s = s.replace('/*THREE*/', rd('three.min.js').replace('</script', '<\\/script'), 1)
s = s.replace('/*ORBIT*/', rd('OrbitControls.js').replace('</script', '<\\/script'), 1)
open(os.path.join(A, '../armazenagem_3d_ficticio.html'), 'w', encoding='utf-8').write(s)
print(len(s) // 1024, 'KB')

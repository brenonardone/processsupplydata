# Armazenagem 3D (maquete do Breno, base do 3D a partir de 26/10/2026)

Evolução da maquete "Armazenagem 3D.html": mesma estrutura (malhas instanciadas, entrar no corredor, filtro por nível, modo Produtos, posição de baixa), agora com:
- dados do WMS (armazenagem_.xlsx, aba Capacidade + bases GLP/ARM40/Bloqueados), gerados por `gerar_dados.py`;
- tema Interestelar (fundo quase preto, vidro, âmbar + ciano);
- anel de ocupação no piso: o arco aceso é a taxa de ocupação do galpão, e do corredor quando você entra nele (vermelho a partir de 95%);
- faixa das docas do lado da vaga 1 (assumido);
- arquivo único offline (three r128 + OrbitControls embutidos).

Montar: `python3 _fonte/gerar_dados.py && python3 _fonte/montar.py` (precisa de three.min.js e OrbitControls.js do pacote three@0.128.0 em `_fonte/`).
O HTML final e o dados.json têm dados reais e não sobem para o repositório.

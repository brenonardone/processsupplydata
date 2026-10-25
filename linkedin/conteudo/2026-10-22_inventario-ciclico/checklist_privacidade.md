# Checklist de privacidade · Inventário cíclico (demo ao vivo)

Origem: o dashboard real de contagens (arquivo HTML de 2,8 MB). **O original não pode ser postado.**

A versão para postar é a mesma página do arquivo: mesmo layout, mesmos componentes e as mesmas telas (filtros, 8 KPIs, gráficos por dia e por corredor, conferentes, divergências, produtos e fichas). Mudaram só os nomes, os números e as cores (tema futurista em ciano e roxo, que já existia no próprio arquivo). O vídeo mostra essa página como uma demonstração ao vivo, com cursor, busca e números subindo, e uma simulação de robôs contando as ruas ao lado. Os robôs são ilustração, não fazem parte do sistema real. O mapa de substituição está em `posts/_privado/inventario-ciclico/`.

## O que mudou
| Item | No post |
|---|---|
| Empresa, filial e nome do sistema de saldo | "Empresa X" e "sistema" |
| Conferentes | Conferente 1 a 8 |
| Produtos, códigos, lotes, endereços e posições | Produto NNN, PNNN, LT0NNN e códigos sintéticos (também nos títulos das fichas) |
| Corredores | Rua 01 a 08, em outra ordem |
| Datas da contagem | "dia 1" a "dia 4"; validades deslocadas |
| Contagens, paletes, unidades, divergências e diferença | Fator ×0,42 (o mesmo da série) |
| Acuracidades e tempos | Mantidos |
| Temas de cor da empresa no código | Removidos; só o tema futurista ficou |

## Metadados
MP4 gravado com `-map_metadata -1`. PNG e PDF sem autor. Comentários de código removidos.

## Varredura automática
`python3 _fonte/varredura_privacidade.py <pasta_do_post> ../_privado/inventario-ciclico/mapa_anonimizacao.json`
Resultado: **15 arquivos, 147 termos (nomes, produtos, códigos, lotes e datas originais), 0 vazamentos**. A varredura achou o logo da empresa escondido no código da página; ele foi removido antes da entrega.

## Você precisa confirmar antes de postar
- [ ] Postar o arquivo **novo**, nunca o original.
- [ ] As acuracidades e os tempos são os reais. Se preferir, eu desloco.
- [ ] Política interna da empresa sobre postar trabalhos, mesmo anonimizados.

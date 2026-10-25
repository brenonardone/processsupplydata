# Checklist de privacidade · Resumo do mês (Orbital Twin)

Origem: vídeo de 80 s em 16:9 com o resumo mensal real. **O vídeo original não pode ser postado.**

A versão para postar (`video/resumo_mensal_16x9.mp4`) mantém o mesmo visual do original: cores, layout, as 10 cenas, os tempos de cada cena, o formato 16:9 e a duração de 1min20. Só mudaram números e nomes. Ela foi recriada a partir de um HTML, e nenhum quadro do original foi reaproveitado. O mapa de substituição está em `posts/_privado/resumo-mensal/`.

## O que mudou (números e nomes)
| Item | No post |
|---|---|
| Empresa, filial, mês/ano e data de geração | "CD Norte · Empresa X", "Mês de referência", "Dados fictícios · anonimizados" |
| Volumes (pedidos, unidades, carretas, paletes, notas, movimentações, posições, conferentes) | Fator ×0,42, arredondado. B2B + B2C = total e faturados = 99,6% do total |
| Valor B2B em R$ | Fator próprio ×0,31; nº de clientes ×0,42, então o ticket também muda |
| Canais de venda | Marketplace A/B/C, Canal direto, Canal C, Manual |
| Mapa por estado | Mesmo desenho de blocos, mas as siglas viraram números e os valores foram trocados de lugar. Top 5 aparece como "Região NN" |
| Transportadoras | Transportadora 1 e 2 |
| Conferentes | Conferente 1, 2 e 3 |
| Corredores A–Z | Ruas 01–19, em ordem embaralhada, com o % de cada um mantido |
| Datas nos eixos e na foto do estoque | "dia 1…30" e "foto do fim do mês" |
| Taxas e percentuais | Preservados (99,6%, 98,7%, 89,5%, 82,2%, 11,0%, 22,8%, 90%, 97%, 58/42, 6 d, 12 × 4 d) |

## Metadados
MP4 criado com `-map_metadata -1`. PDF e PNG sem autor ou EXIF. O nome dos arquivos não leva a sigla da empresa.

## Varredura automática
`python3 _fonte/varredura_privacidade.py <pasta_do_post> ../_privado/resumo-mensal/mapa_anonimizacao.json`
Resultado: **47 arquivos, 71 termos (nomes e números originais), 0 vazamentos**.
- Os quadros vêm de `_fonte/orbital_render.html`, que foi varrido.
- Comparei o original e o novo lado a lado em 4 cenas.

## Você precisa confirmar antes de postar
- [ ] Postar o arquivo **novo**, nunca o original.
- [ ] O vermelho do Orbital Twin é parecido com o da marca da empresa. Você pediu para manter, mas vale saber que é uma pista visual.
- [ ] Ficaram iguais ao real as taxas por pessoa (1.159 un por conferente/dia; 3.869, 2.330 e 2.187 un/dia) e todos os percentuais. Se preferir, eu desloco esses valores.
- [ ] "Orbital Twin" é nome seu, sem relação com a empresa.
- [ ] [SEU NOME] e [SEU @/LINK] aparecem só no fim do vídeo.
- [ ] Política interna da empresa sobre postar trabalhos, mesmo anonimizados.
- A versão 4:5 em preto e branco ficou arquivada em `_v1_4x5_preto_e_branco/` e não é para postar.

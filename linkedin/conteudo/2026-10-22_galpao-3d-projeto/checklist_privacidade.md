# Checklist de privacidade · Galpão 3D (projeto de expansão)

Origem: `galpao_3d.html`, a simulação 3D do projeto de extensão, com dados reais. **O arquivo original não pode ser postado.**

A versão para postar (`anonimizado/galpao_3d_projeto.html` e o vídeo gravado dela) mantém o mesmo app, as mesmas cores e formas, as 5 etapas e o mesmo tempo (24 s de montagem, mais 6 s parado no fim, total de 30 s em 720p). Para gravar rápido, o vídeo saiu sem as sombras do piso; o HTML continua com elas. Mudaram nomes, medidas e cores, como você pediu. O mapa de substituição está em `posts/_privado/galpao-3d-projeto/`.

## O que mudou
| Item | No post |
|---|---|
| Empresa | "Empresa X · projeto de expansão" |
| Layout do galpão | Reorganizado: lados A, B, C e D, E-COM no canto direito e marketing no mezanino |
| Letras das ruas e dos drive-ins | Números de 01 a 45 (14 ruas a mais que o real, galpão maior) |
| Salas e áreas | Novas áreas fictícias: refeitório, sala de controle, recebimento, picking, mezanino e esteiras do e-commerce |
| Docas | 1 a 46 (mais docas que o real) |
| Capacidades por rua, vagas por lado, posições inoperantes, drive-in (drives × altura × profundidade), linhas do E-COM e paletes alocados | Fator ×0,42 (o mesmo da série). O drive-in passou a 12 × 5 × 3 |
| Data de atualização | Removida |
| Cores | Vermelho e bordô viraram laranja e roxo. O fundo claro, os paletes e o layout continuam iguais |

Com o galpão maior, os números são outros: 8.254 posições hoje e 14.729 com o projeto, com ocupação de 81,8% para 45,8%.

## Metadados
MP4 gravado com `-map_metadata -1`. PNG e PDF sem autor. Nome dos arquivos sem sigla da empresa.

## Varredura automática
`python3 _fonte/varredura_privacidade.py <pasta_do_post> ../_privado/galpao-3d-projeto/mapa_anonimizacao.json`
Resultado: **0 vazamentos**.

## Você precisa confirmar antes de postar
- [ ] Postar o arquivo **novo**, nunca o original.
- [ ] O galpão foi ampliado (45 ruas, 46 docas, salas novas), então a forma já não é a do real.
- [ ] Política interna da empresa sobre postar trabalhos, mesmo anonimizados.

# Checklist de privacidade · Galpão em 3D (Orbital Twin)

Origem: vídeo de 68 s em 16:9 do Twin com dados reais. **O vídeo original não pode ser postado.**

A versão para postar (`video/galpao_3d_68s.mp4`) foi regravada com o próprio Twin e o mesmo roteiro: mesma câmera, mesmas 7 cenas, mesmos tempos, mesmas cores, 1920×1080, 30 fps, 68 s. A diferença é que o Twin recebeu uma base anonimizada. Nenhum quadro do original foi reaproveitado. O mapa de substituição está em `posts/_privado/galpao-3d/`.

## O que mudou (números e nomes)
| Item | No post |
|---|---|
| Empresa e filial | "CD Norte · Empresa X" |
| Data da foto do estoque e datas da base | Removida da tela; datas da base deslocadas |
| Produtos (código e descrição) | Código sintético e "Lx PRODUTO NNN" |
| Linhas/marcas do produto | L1 a L12 |
| Lotes | LT0001… |
| Operadores, conferentes, motoristas, transportadoras, clientes e empresas | Operador 1…, Conferente 1… etc. |
| Quantidades (un, pedidos, carretas, itens, registros) e contagens de posições/paletes/produtos nas legendas e painéis | Fator ×0,42, o mesmo do post #03 |
| Taxas e percentuais (89,5%, 80% da curva ABC) | Preservados |
| Endereços (rua-vaga-nível) e medidas (nº de vagas e níveis, réguas) | Removidos da tela: o cartão do palete mostra "posição" e a vista do corredor não tem mais réguas nem códigos |
| Forma 3D do galpão | Mantida, para não mudar o visual; só as letras dos corredores aparecem |

## Metadados
MP4 gravado com `-map_metadata -1`. PNG e PDF sem autor. Nome dos arquivos sem sigla da empresa.

## Varredura automática
`python3 _fonte/varredura_privacidade.py <pasta_do_post> ../_privado/galpao-3d/mapa_anonimizacao.json`
Resultado: **20 arquivos, 1.698 termos (nomes, códigos, lotes e datas originais), 0 vazamentos**. A cópia anonimizada do Twin abre sem erros.

## Você precisa confirmar antes de postar
- [ ] Postar o arquivo **novo**, nunca o original.
- [ ] Versão genérica do galpão aplicada (21/10): sem endereços nem medidas. A forma 3D e as letras dos corredores ficaram iguais para manter o visual.
- [ ] "Orbital Twin" é nome seu, sem relação com a empresa.
- [ ] Política interna da empresa sobre postar trabalhos, mesmo anonimizados.

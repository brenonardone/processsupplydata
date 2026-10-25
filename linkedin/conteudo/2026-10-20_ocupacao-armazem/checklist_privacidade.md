# Checklist de privacidade · Ocupação do armazém por rua

Origem: painel interno de mapa e ocupação do galpão (não publicado). Mapa de substituição: `posts/_privado/mapa_anonimizacao.json`, fora desta pasta e listado em `posts/.gitignore`.

## O que foi anonimizado
| Item | Original | No post |
|---|---|---|
| Empresa e filial | nome real | "Empresa X · Centro de Distribuição" |
| Lados do galpão | nomes internos dos lados | Setor A / Setor B |
| Ruas | letras reais em ordem física | Rua 01 a Rua 18 + Drive-in, com ordem embaralhada |
| Quantidades (posições, inoperantes, ocupadas, paletes, divergências) | valores reais | fator de escala ×0,37, arredondado; totais recalculados a partir dos valores escalados |
| Percentuais e ranking | reais | preservados (80,6% de ocupação, 10,6% inoperantes, 2 ruas acima de 95%, 1 em 30%) |
| Endereços de posição, seriais, produtos | presentes na base | removidos |
| Data e hora da base | data exata | "Semana de referência" |
| Nome de arquivo, abas, caminhos, chaves de localStorage | reais | removidos ou genéricos |
| Extensão do galpão, salas, layout físico | presentes no painel original | removidos (painel refeito do zero) |
| Segundo setor | ocupação informada | só o total, escalado |

Coerência conferida: 2.672 paletes − 26 fora do cadastro − 6 em inoperante − 1 duplicado = 2.639 ocupadas; soma das ruas = 2.639; 3.665 posições − 390 inoperantes = 3.275 operantes.

## Metadados
- PNG: sem EXIF nem blocos de texto. PDF: sem autor, criador ou produtor. MP4: gerado com `-map_metadata -1` (só tags técnicas do contêiner).
- HTML: sem comentários, sem caminhos, sem nome de arquivo de origem.

## Varredura automática
`python3 _fonte/varredura_privacidade.py <pasta_do_post> ../_privado/mapa_anonimizacao.json`
Resultado: **40 arquivos varridos, 60 termos, 0 vazamentos** (`_fonte/varredura_resultado.txt`).
Limite: o texto dentro das imagens não passa por OCR (tesseract não instalado). Ele vem dos HTMLs de `_fonte/`, que foram varridos.

## Você precisa confirmar antes de postar
- [ ] Trocar [SEU NOME], [SEU @/LINK] e headline (rodapé dos slides, imagens, vídeo e painel). Me passe e eu regero tudo.
- [ ] Estilo Dark Premium + Inter como padrão da série.
- [ ] Resultado real de impacto na legenda ([CONFIRMAR]). Sem isso, poste a versão curta, que não cita ganho.
- [ ] Ok expor que o armazém tem ~19 ruas e 2 setores (estrutura parecida com a real, números escalados).
- [ ] Política interna da empresa sobre postar trabalhos, mesmo anonimizados.
- [ ] Não publicar a pasta `_fonte/` nem nada de `_privado/`.

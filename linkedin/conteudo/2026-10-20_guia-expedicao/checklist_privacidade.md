# Checklist de privacidade · Guia de Expedição (Falcon)

Origem: carrossel em PDF enviado já marcado como "dados fictícios". Mapa de substituição em `posts/_privado/guia-expedicao/`, fora desta pasta.

## O que foi anonimizado
A auditoria detalhada, com os valores originais, está em `_privado/guia-expedicao/auditoria_original.md`.
| Item | Ação |
|---|---|
| Volumes (pedidos, itens, funil, dia da semana) | Comparados com a base real: não batem, e o período real é outro. Mantidos |
| Datas exatas do período e do pedido parado | Viraram "8 semanas", "no dia 54" e "desde o dia 10" |
| Códigos em formato de SKU | Viraram Produto 01 a 04 |
| Nomes de produto que entregavam o setor | Viraram Categoria A/B, mantendo o par da mesma categoria |
| Número do pedido | Virou "Pedido A" |
| Nome fictício da empresa, que entregava o setor | Virou "Empresa X" |
| Metadados do PDF | PDF refeito a partir das imagens, só com título genérico |

O texto foi corrigido diretamente nas imagens, com a mesma fonte (Barlow), e o PDF novo é gerado a partir delas. Nenhum texto original ficou em camada escondida.

## Varredura automática
`python3 _fonte/varredura_privacidade.py <pasta_do_post> ../_privado/guia-expedicao/mapa_anonimizacao.json`
Resultado: **27 arquivos, 38 termos, 0 vazamentos**.
Limites:
- O PDF e os PNGs são imagens, então o texto deles não passa pela varredura (não há OCR).
- Conferi visualmente os 9 slides depois da correção.

## Você precisa confirmar antes de postar
- [ ] [SEU NOME] e [SEU @/LINK] no rodapé do vídeo. Os slides do carrossel mantêm o rodapé original, agora com "Empresa X".
- [ ] "Falcon" é só o nome do seu modelo de guia e não tem relação com a empresa.
- [ ] O slide 9 diz "Guia interativo completo: me chame que eu envio". O que for enviado precisa passar pela mesma anonimização. Posso gerar essa versão.
- [ ] Resultado real de impacto nas legendas ([CONFIRMAR]).
- [ ] Política interna da empresa sobre postar trabalhos, mesmo anonimizados.

# Modelos da Telemetria

Usados pela aba Telemetria (`GET /api/telemetria`). Cada lacuna precisa
aparecer **exatamente uma vez** (senão a geração falha com erro).

| Modelo | Gerador | Lacunas |
|---|---|---|
| `telemetria.tpl.html` — Resumo mensal, 7 capítulos fixos | `server/export/telemetriaHtml.ts` | `{{TITULO}}`, `{{CODIGO}}`, `{{EXTENSO}}`, `__PERIODO__` (objeto `PER`) e `__DATA__` (objeto `D`: `k`, séries diárias e listas compactas) |
| `telemetria-capitulos.tpl.html` — Controle Geral por áreas e Ritmo por período | `server/export/telemetriaCapitulos.ts` | `{{TITULO}}`, `{{CODIGO}}`, `{{EXTENSO}}` e `__DATA__` (`{ gerado, capitulos: [{ nome, titulo, sub, blocos, leitura, dur }] }`) |

O modelo de capítulos reaproveita o CSS e a animação do modelo mensal
(foguete, estrelas, trilha, transições) e desenha cada bloco pelo `tipo`:
`hero`, `lancamento` (foguete da ignição), `kpi`, `ticker`, `ranking`,
`colunas`, `radial`, `split`, `mapa`, `anel`, `tabela`, `prazos`, `stack`,
`atencao`, `pouso`, `reiniciar`, `vazio`. O primeiro capítulo decola e o
último pousa, para qualquer número de capítulos.

Os dois modelos encaixam cada capítulo na tela (função `encaixar()`: largura
de desenho fixa de 1320 px, ou 760 px com `body.lay-6` em tela estreita/em pé,
escalada para caber entre o topo e a trilha — sem rolagem) e não mostram o
rodapé de leitura (`.leitura` oculto).

Para trocar o visual: edite o modelo mantendo as lacunas e verifique no
navegador (zero erros de console, sem rolagem lateral em 1440×900 e 390×800,
todos os capítulos nos dois sentidos, pouso parando o relógio e o modo de
movimento reduzido).

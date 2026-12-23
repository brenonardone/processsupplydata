# Formatos das planilhas de origem (referência)

Resumo **estrutural** das planilhas que alimentam o sistema (sem dados reais),
conferido em 08/10/2026 com os arquivos mais recentes enviados. Serve de
memória do projeto: o que cada arquivo traz, o que o sistema já lê e o que
ainda não. Períodos abaixo são os do arquivo no dia da conferência.

| Arquivo | Abas lidas | Tipo de upload | Observações |
|---|---|---|---|
| `expedição geral` | BASE B2B, BASE B2C, PROD B2B, PROD B2C | Expedição — Pedidos **e** Itens (enviar o mesmo arquivo nos dois) | Pedidos com ~99–105 colunas. Período do INDICADORES: 01/08–07/10; os pedidos vêm de 01/09. Itens trazem agosto (descartado pela data de corte). |
| `armazenagem_` | Capacidade, base glp, base arm40, base bloqueados | Armazenagem — Capacidade **e** Estoque atual | 9.920 posições; foto do dia (cabeçalho "Atualizado em …"). |
| `arm40_unid` | BASE | ARM40 unidades | Foto completa. |
| `movimentações` | GLP, ARM40, Bloqueados | Movimentação | Uma aba por filial; **todas** são lidas (antes só a GLP). Coluna `Filial` define a área. |
| `avarias_vencidos` | BASE (cabeçalho na linha 4) | Avarias & Vencidos | Colunas novas ainda **não lidas**: LOTE (99% preenchida), CAIXA, OFENSOR e MOTIVO (quase tudo "-"), TRANSF SALDO. |
| `controle_devolucao` | DEVOLUÇÃO | Devolução | Contém datas erradas de 2027 (digitação). |
| `recebimento_terceiros` | BASE | Recebimento — Terceiros | Coluna `QT DE PALETES` existe, mas só ~9% preenchida (não lida; os paletes de Terceiros seguem estimados). |
| `inventário cíclico rua` | BASE | Inventário Cíclico | Cumulativo por período. |
| `condições ambientais` | A-ESTOQUE PA (B-MP/ME é ignorada) | Condições Ambientais | Cumulativo por período e zona. |
| `controle_estoque_marketing_oficial` | Mk - Mkt (ou ESTOQ) e MR | Estoque Marketing | MR traz palete, caixa, observação e linhas sem endereço. |
| `recebimento` (xlsm) | CONTROLE DE TRANSF. EG X GLP (itens) / CONTROLE DE TRANSF - ENVIO (resumo) | Recebimento — Itens e Resumo | Origem BRG = fábrica (Embu-Guaçu). |

## Arquivos que o sistema ainda **não** lê

- **`controle_de_entrada_michele`** — "Controle de entrada interno e externo":
  uma aba por mês (Janeiro–Dezembro) com DATA, NF, FORNECEDOR, DIVERGÊNCIA
  (`SIM(X) NÃO( )` ou `SIM( ) NÃO(X)`), QUAL DIVERGÊNCIA, NUMERO NF CORREÇÃO e
  VALOR. Cerca de 1.700 NFs de janeiro a setembro, ~4% com divergência
  (quantidade física diferente da NF). Fornecedor tem grafias variadas
  (TRANSFERENCIA/TRANSFERNCIA, WBM/WBM ALIMENTOS). Candidato a uma aba de
  divergência de recebimento por fornecedor.
- **`retenção_vaga`** — "RETENÇÃO CQ": ~65 linhas (Endereço, Palete, Ano,
  Outros) de paletes retidos em endereços da rua Z (2025 e 2026; observações
  como "OPS 21", "DEVOLUÇÃO RT 2025"). Candidato a um indicador de vagas
  retidas por CQ e sua idade na Armazenagem.

## Pontos de atenção conhecidos

- Os uploads de Pedidos, Itens, Recebimento, Devolução, Avarias, Terceiros,
  Movimentação, Inventário e Condições são **cumulativos**; Armazenagem,
  Estoque Marketing e ARM40 unidades são foto completa.
- A data de corte do histórico (padrão 01/09/2026) descarta registros mais
  antigos em cada envio.
- Cruzamento Devolução × Pedido: o NF/NFD da planilha de devolução é, na maior
  parte, a **nossa** nota fiscal — bate com `NR. NF` do relatório de pedidos
  (`pedidos.nr_nf`, guardado desde a migration 032). Com pedidos de jul–set carregados,
  42 de 142 documentos (45% das linhas) ligaram por NF, e 98% dessas linhas têm o
  produto devolvido nos itens do pedido. Quando a NF não bate (nota do próprio
  cliente, ou pedido de antes do histórico), cai para nome do cliente normalizado
  (`chaveCliente()`) + produto. Não há código de cliente na planilha de devolução.

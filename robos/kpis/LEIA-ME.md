# Robô de KPIs — Filial GLP

Lê as 13 planilhas operacionais (somente leitura) e gera um relatório em Excel e em HTML (arquivo único, abre offline).

## Instalar (uma vez)
```
pip install -r requirements.txt
```

## Rodar
```
python robo_kpis.py                                   # todo o histórico
python robo_kpis.py --inicio 2026-09-01 --fim 2026-09-30
python robo_kpis.py --entrada "C:\planilhas" --saida "C:\relatorios"
```
No Windows, dá para rodar com dois cliques em `rodar_robo.bat`.

| Parâmetro | Padrão | O que faz |
|---|---|---|
| `--entrada` | pasta do projeto | onde estão as planilhas (nomes iguais aos atuais) |
| `--saida` | `saida/kpis/relatorios` | onde salvar o `.xlsx` e o `.html` |
| `--inicio` / `--fim` | sem filtro | filtra eventos datados (transferência, pedido, devolução…). Ocupação e saldo são sempre a foto atual |
| `--hoje` | data de hoje | referência para aging e validade |

## O que sai
- **Resumo**: um KPI por linha, com valor, unidade, fórmula e fonte.
- **Uma aba por tabela**: Pareto, por turno, por rua, por transportadora, por conferente etc.
- **Validação**: por fonte, mostra as linhas brutas, as válidas, as descartadas, os duplicados e se a soma da entrada bate com a soma usada.
- **Inconsistências**: toda limpeza aplicada e todo dado que faltou, com o número de linhas afetadas.

## Regras
- Os arquivos de entrada nunca são alterados, e a saída não pode ser a mesma pasta da entrada.
- Dado faltante não é preenchido: a linha sai do KPI e entra na contagem de Inconsistências.
- Se um tema der erro, o relatório sai do mesmo jeito, e o erro aparece em Inconsistências.
- Para adicionar um KPI, inclua uma linha `R.kpi(...)` na função do tema correspondente.

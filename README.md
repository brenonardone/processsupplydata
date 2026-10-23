# Process Supply Data

Repositório central do projeto Process Supply Data (Filial GLP). Aqui ficam os scripts, os modelos e as fichas de cada thread. Planilhas e dados reais nunca sobem (veja `.gitignore`).

| Thread | O que faz | Pasta |
|---|---|---|
| 01 · Robô Python | Rotinas sem interface: robô EG x GLP, KPIs, consolidação, limpeza de bases, VBA | `robos/` |
| 02 · Arquiteto e design | Mapas, layout do galpão e estruturas | `threads/02.md` |
| 03 · Assessor LinkedIn | Posts anonimizados: modelos e scripts | `linkedin/` |
| 04 · DashboardX | Dashboards e guia de estilo | `dashboards/` |
| 05 · Dev | Ferramentas e apps com tela (HTML, TypeScript, Streamlit) | `laboratorio/` |
| 09 · Recebimento | Recebimento EG → GLP, MP-ME, terceiros e controle de entrada | `recebimento/` |

- `threads/`: ficha curta de cada thread (feito, arquivos, decisões, pendências).
- `TAREFAS.md`: quadro de pendências.

## Fronteira 01 x 05
- Processa dados sem interface: é do 01 (pandas, openpyxl, xlwings, VBA; roda no PC ou agendado; testado contra a conferência manual).
- Tem tela e interação: é do 05 (roda no navegador; testado por quem abre sem ajuda).
- Precisa dos dois: o 01 entrega CSV/JSON padronizado em `saida/compartilhado/` (pasta do projeto) e o 05 só consome esse arquivo. Um nunca altera o código do outro.

## Regra de trabalho
Nenhuma thread deixa pergunta pendente: assume a opção mais segura, entrega completo e registra a premissa em uma linha no final.

Regras: entrada só leitura, nunca inventar dados, validar linhas, somas e duplicados antes de entregar.

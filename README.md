# Process Supply Data

Repositório central do projeto Process Supply Data (Filial GLP). Aqui ficam os scripts, os modelos e as fichas de cada thread. Planilhas e dados reais nunca sobem (veja `.gitignore`).

| Thread | O que faz | Pasta |
|---|---|---|
| 01 · Robô Python | Rotinas sem interface: robô EG x GLP, KPIs, Vistoria, consolidação, VBA | `robos/` |
| 02 · Arquiteto e design | Mapas, layout do galpão e estruturas | `layout/` |
| 03 · Assessor LinkedIn | Posts anonimizados: modelos, scripts e fontes de cada post | `linkedin/` (`conteudo/`, `templates/`, `scripts/`, `capa/`) |
| 04 · DashboardX | Dashboards, guia de estilo e 60 paletas | `dashboards/` |
| 05 · Dev | Ferramentas e apps com tela (HTML, TypeScript, Streamlit) | `laboratorio/dev/` |
| 06 · Devolução | Logística reversa, NFD, motivo, ofensor, descarte | `devolucao/` |
| 07 · Inventário | Cíclico, contagens, acurácia | `inventario/` |
| 08 · Armazenagem | Ocupação, saldo por armazém, movimentações | `armazenagem/` |
| 09 · Recebimento | TRANSF. EG-GLP, terceiros, fornecedores | `recebimento/` |
| 10 · Melhoria contínua | Lean/Six Sigma, causa raiz, 5W2H | `melhoria/` |
| 11 · Consultor de conteúdo | Estratégia, ganchos e calendário do LinkedIn | `linkedin/consultor/`, `linkedin/referencias/` |
| 12 · Especialista 3D | Galpão 3D / gêmeo digital (Three.js) | `laboratorio/3d/`, `laboratorio/dev/galpao_3d_real/` |

- `threads/`: ficha curta de cada thread (feito, arquivos, decisões, pendências).
- `TAREFAS.md`: quadro de pendências.
- HTML gerado com dados reais não sobe: no repositório ficam só o template e o script que monta (ex.: `_fonte/montar.py` + `template.html`); o JSON/planilha fica na pasta do projeto.

## Fronteira 01 x 05
- Processa dados sem interface: é do 01 (pandas, openpyxl, xlwings, VBA; roda no PC ou agendado; testado contra a conferência manual).
- Tem tela e interação: é do 05 (roda no navegador; testado por quem abre sem ajuda).
- Precisa dos dois: o 01 entrega CSV/JSON padronizado em `saida/compartilhado/` (pasta do projeto) e o 05 só consome esse arquivo. Um nunca altera o código do outro.

## Regra de trabalho
Nenhuma thread deixa pergunta pendente: assume a opção mais segura, entrega completo e registra a premissa em uma linha no final.

Regras: entrada só leitura, nunca inventar dados, validar linhas, somas e duplicados antes de entregar.

## App Controle Geral GLP
Cópia do código do repositório `Controle_Geral`, na raiz deste: `src/` (telas, React + Vite), `server/` (API, Express), `scripts/` e `docs/`. Documentação completa em `docs/README_CONTROLE_GERAL.md`.

- Sem credenciais nem endereço de servidor: o `.env` não veio e está no `.gitignore`.
- O código do servidor ainda lê e grava os dados em MySQL.
- **CI** (`.github/workflows/ci.yml`): em todo push e pull request para a `main`, roda `npm ci`, `npm run typecheck` e `npm run build`. Não usa banco nem secrets.

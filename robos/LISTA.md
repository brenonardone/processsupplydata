# Robôs do projeto (21/10/2026)

Status "agendável" significa que o repositório traz o .bat de agendamento. Não consigo ver do servidor se o agendamento está ativo no seu PC.

## Analogffkt (robôs da rotina diária, Python + Edge/Excel no seu PC)

| Robô | O que faz | Entrada → saída | Como roda | Status |
|---|---|---|---|---|
| **Alfa** | Orquestra Badarasxmen → PROD → PROD2 → Baratheon (+ Espelho) num Edge só e repete o que falhar | Sistemas web/Downloads → planilhas do Controle Geral atualizadas e enviadas | `alfa.bat`; agendável de hora em hora, seg–sex | Pronto |
| **Badarasxmen** | Baixa Posições Ocupadas do Bihands (GLP, ARM 40, Bloqueados) e cola nas abas base da armazenagem_ | Bihands → armazenagem_.xlsx | `badarasxmen.bat`; agendável seg–sex | Pronto |
| **Robô de downloads** (`robo.py` + `rotinas/`) | Repete rotinas gravadas no Playwright: Posições e Movimentação de Estoque (GLP, ARM 40, Bloqueados, 60 dias) | Bihands → .xlsx com nome padrão, uma pasta por dia | `rodar.bat`; `agendar.bat` seg–sex | Pronto (6 rotinas) |
| **PROD** | Trata a base de separação PROD e atualiza a expedição_geral | PROD em Downloads → expedição_geral.xlsx | `prod.bat` (ou via Alfa) | Pronto |
| **PROD2** | Pega o relatório de pedidos (B2B+B2C) e atualiza BASE B2B / BASE B2C | PROD2 em Downloads → expedição_geral.xlsx | `prod2.bat` (ou via Alfa) | Pronto |
| **Baratheon** | Envia as planilhas para o painel Controle Geral (Admin > Upload) | Pasta do Controle Geral → painel web | `baratheon.bat`; agendável seg–sex | Pronto |
| **Espelho** | Copia a TRANSF. EG-GLP original (só leitura) sem macros para o Controle Geral | SharePoint → TRANSF. EG-GLP 2026.xlsx | `espelho.bat` (Alfa já faz de hora em hora) | Revisado OK; falta comparar original x cópia no seu PC |
| **Recebedor** | Cargas, paletes, unidades e volumes recebidos no dia (EG→GLP + Terceiros) | TRANSF. EG-GLP + recebimento_terceiros → tela + .xlsx em Recebimento/ | `recebedor.bat 03/09/2026` (manual) | Pronto; 361 linhas com ano "20026" (01–04/09) ficam fora, corrigir na original |
| **Guio** | Relatório geral do dia anterior do Controle Geral GLP | Planilhas do Controle Geral → relatório HTML | `guio.bat`; agendável seg–sex | Pronto |
| **MrBraulius** | Resume os e-mails recebidos no dia anterior | Outlook → resumo | `mrbraulius.bat`; agendável seg–sex | Pronto |
| **Egberto** | Consolida as planilhas da pasta Downloads | Downloads → planilha consolidada | `egberto.bat`; agendável seg–sex | Pronto |
| **Tratar** | Trata e renomeia as planilhas com a data do tratamento | Downloads\Planilhas Bases → planilhas tratadas | `tratar.bat` (manual) | Pronto |
| **Auditoria** | Audita fórmulas e cálculos das planilhas | Pasta do SharePoint sincronizada → relatório | `auditar.bat`; agendável semanal (seg) | Pronto |
| **Completar cadastro** | Completa cadastros de produto que faltam com dados das próprias planilhas | Planilhas → abas de cadastro completas | `completar_cadastro.bat` (manual) | Pronto |
| **Analista** | Vencimento x giro, giro (k-means), produtividade, anomalias, previsão | Planilhas (só leitura) → análises | `analista.bat` (manual) | Pronto |

## processsupplydata (repositório central)

| Robô | O que faz | Entrada → saída | Como roda | Status |
|---|---|---|---|---|
| **Vistoria** (`robos/vistoria/`) | Varre uma pasta de planilhas: atualização, erros, bugs e sugestões de layout | Pasta de planilhas → .html + .xlsx | `vistoria.bat` ou `python vistoria.py --pasta <pasta>` | Pronto (21/10) |
| **Robô de KPIs** (`robos/kpis/`) | Calcula os KPIs das 13 planilhas, com validação e inconsistências | 13 planilhas → .xlsx + .html em saida/kpis/relatorios | `rodar_robo.bat` ou `python robo_kpis.py --entrada <pasta>` | Pronto (último relatório 20/10) |

## Exx (pipeline Python do dashboard estático)

| Robô | O que faz | Entrada → saída | Como roda | Status |
|---|---|---|---|---|
| **Publish** (`src/publish.py`) | Ingestão → tratamento → KPIs → análises → injeta JSON no dashboard → testes | data/*.xlsx → output/dashboard_data.json, cube_data.json, dashboard HTML | `python3 src/publish.py` (manual) | Pronto; o dashboard web do Controle_Geral substitui este dashboard |
| **Export Power BI** (`src/export_powerbi.py`) | Exporta as tabelas tratadas em CSV, uma por área | data/*.xlsx → CSVs para Power BI | `python3 src/export_powerbi.py` (manual) | Pronto |

## Carretas abaixo de N paletes (26/10)
robos/carretas_paletes/carretas_abaixo_paletes.py: lê a aba ENVIO da TRANSF. EG-GLP e conta viagens (data + placa + lacre) com menos de N paletes (--limite 20). Excel com resumo por mês, lista e base.

## Controle_Geral
Não tem robô: é o app web (TypeScript/Express/MySQL) que recebe as planilhas enviadas pelo Baratheon. É escopo da thread 05.

## VBA
Não achei nenhum módulo VBA (.bas/.cls) nos três repositórios.

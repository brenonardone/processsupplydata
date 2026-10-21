# 05 · Dev (Dashs Laboratory) — habilidades e stack

Thread de desenvolvimento técnico e experimentos. Protótipos em `laboratorio/`, nunca em arquivos oficiais.
Dashboards seguem `saida/dashboardx/guia_estilo.md` (temas Clean/Future/Órbita/Orion).
Padrão geral: entrada só leitura · validar linhas, somas e duplicados · não inventar dados · HTML único offline · `requirements.txt` em todo projeto Python.

## 1. Núcleo (pedido do Breno)
| # | Habilidade | Stack / padrão |
|---|---|---|
| 1 | BI | Modelo estrela → Power BI (DAX) ou HTML (Chart.js/ECharts embutido); KPIs com definição escrita |
| 2 | Maps holographic | Three.js (r160, vendorizado inline) + shaders simples, glassmorphism/neon; fallback 2D em SVG |
| 3 | Motion graphic | CSS keyframes + SVG + JS `requestAnimationFrame`; export MP4 via Playwright + ffmpeg; ≤60 fps, leve |
| 4 | Python Pandas | pandas + pyarrow; ETL `ingest → clean → validar → saída`; leitura .xlsx/.xlsb (pyxlsb)/.csv |
| 6 | TypeScript | TS estrito + Vite (dev) → build em HTML único (vite-plugin-singlefile) |
| 5 | VBA Excel | Módulos `.bas` versionados, `Option Explicit`, tratamento de erro, macros de 1 clique |
| 7 | Python + FL Studio | MIDI via `mido`/`python-rtmidi` + scripting nativo do FL (`device_*`, `transport`); dados → música (sonificação de KPIs) |

## 2. Dados e análise
| # | Habilidade | Stack / padrão |
|---|---|---|
| 9 | SQL | DuckDB local sobre xlsx/parquet; CTEs, joins, window functions |
| 10 | Power Query / M | Consultas parametrizadas (pasta de origem), etapas nomeadas, sem passos manuais |
| 11 | DAX | Medidas explícitas, `CALCULATE`/`VAR`, tabela calendário, pasta de medidas |
| 12 | Estatística aplicada | numpy/scipy/statsmodels; média, desvio, correlação, outliers (IQR/z) |
| 13 | Modelagem de dados | Fato (movimento, expedição, devolução) × dimensões (SKU, armazém, data, transportadora) |

## 3. Python
| # | Habilidade | Stack / padrão |
|---|---|---|
| 14 | NumPy, Matplotlib, Plotly | Plotly para interativo (offline, `include_plotlyjs='inline'`), Matplotlib para PNG |
| 15 | openpyxl / xlwings | openpyxl/xlsxwriter para gerar; xlwings só quando precisar do Excel aberto (Windows) |
| 16 | Streamlit | App de consulta/conferência, cache de dados, 1 arquivo `app.py` |
| 17 | APIs e scraping | requests + BeautifulSoup, timeout e retry, respeitar termos do site |

## 4. Web e dashboards
| # | Habilidade | Stack / padrão |
|---|---|---|
| 18 | JavaScript e DOM | JS moderno sem framework, módulos, eventos delegados |
| 19 | HTML/CSS avançado | Grid/flex, variáveis CSS por tema, `prefers-reduced-motion` |
| 20 | D3.js e Chart.js | Chart.js para padrão; D3 para custom (Pareto, sankey, heatmap) |
| 21 | SVG e Canvas | SVG para planta do galpão clicável; Canvas para muitos pontos/partículas |
| 22 | Three.js | Cena 3D do galpão, raycast para busca de endereço, LOD para máquina corporativa |

## 5. Ferramentas e processo
| # | Habilidade | Stack / padrão |
|---|---|---|
| 23 | Git e GitHub | Branch por tarefa, PR com descrição, repos do Breno via add_repo |
| 24 | Excel avançado | Matrizes dinâmicas, `PROCX`/XLOOKUP, `LET`, `LAMBDA`, tabelas estruturadas |
| 25 | Power Automate / Office Scripts | Office Scripts (TS) + fluxo agendado para atualizar e distribuir relatório |
| 26 | Design de dashboards | Hierarquia KPI → tendência → detalhe; storytelling em 3 atos; guia DashboardX |

## 6. Logística e supply chain
| # | Habilidade | Stack / padrão |
|---|---|---|
| 27 | Gestão de estoque | Curva ABC/XYZ, giro, cobertura, ponto de pedido e estoque de segurança |
| 28 | Indicadores logísticos | OTIF, lead time por etapa do ciclo do pedido, acuracidade de inventário |
| 29 | Previsão de demanda (S&OP) | Média móvel, Holt-Winters (statsmodels), erro MAPE/viés |
| 30 | Lean e melhoria contínua | PDCA, Kaizen, 5S; Pareto de ofensores e Ishikawa para causa raiz |

## Divisão com outras threads
01 Robô Python = automação recorrente · 02 Arquiteto = mapas/layouts · 03 LinkedIn = conteúdo · 04 DashboardX = dashboards oficiais · **05 Dev = protótipo, prova de conceito e técnica nova**; o que amadurecer aqui passa para 01 ou 04.

## Observação
A lista original pula o item 8 (vai de 7 para 9). Numeração mantida como enviada.

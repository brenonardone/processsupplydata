# DashboardX · Guia de estilo (padrão para todo dashboard Excel/HTML)

Extraído em 21/10/2026 de: Exx (Torre de Comando, Pulso Operacional, Nexus 2099), Controle_Geral (webapp, 3 temas), FalconUX_UI (Nexus Command), Digtwin (galpão 3D), portif-lio2026 e saídas do projeto (`saida/kpis`, `saida/mapa_ocupacao`, `posts/*/anonimizado`). Bemidbar (estudos bíblicos) e Analogffkt (robô Python) não têm dashboards.

## 0. Princípio (Breno, 24/10/2026)
Bonito, prático, inovador, simples, minimalista e funcional, pensando lá na frente. Uma ideia forte por tela (ex.: carreta ou palete como barra, galpão no centro), poucos elementos, dado real escrito no gráfico, nada decorativo sem função. Não complicar o simples.

## 1. Regras fixas
- HTML **arquivo único**, offline (`file://`), dados embutidos em `<script>` como JSON (`__DATA_JSON__`). Sem CDN obrigatória: fontes com fallback de sistema ou embutidas em base64 (Barlow já está em `posts/*/_fonte/fonts`).
- **Toda cor via `var(--x)`**, inclusive em SVG gerado por JS (string literal `'var(--x)'`, nunca `getComputedStyle`). Isso permite trocar tema só no CSS.
- `table` declara `color: var(--ink)` explicitamente (não herda).
- Percentuais no cliente = `sum(x)/sum(y)` sobre contagens filtradas, nunca média de médias.
- Abas com dado “foto” (saldo, ocupação) não ganham filtro de período artificial.
- Rodapé: fonte do dado, data de geração, linhas lidas e totais conferidos.

## 2. Temas (ciclo atual: Clean, Future, Órbita; botão único no masthead que **cicla**; rótulo mostra o próximo; `localStorage` chave `glp-theme`; atributo `data-theme` no `<html>`; no Controle_Geral o valor é `orbital`)
Mesmos nomes de variável em todos os temas: `--bg --surface --surface-2 --line --ink --ink-soft --accent --accent-2 --good --warn --crit`.

| Token | Clean (padrão) | Future | Órbita | Orion (proposta, fora do ciclo) |
|---|---|---|---|---|
| --bg | #F5F4F1 | #0A0E17 | #040A09 | #020409 |
| --surface | #FFFFFF | #141B2D | rgba(15,32,29,.55) + blur(14px) | rgba(12,26,48,.46) |
| --line | #E4E1DC | #1E2C48 | rgba(45,227,208,.22) | rgba(60,170,255,.16) |
| --ink / --ink-soft | #1A1A1A / #6B6B6B | #E6F1FF / #7F93B8 | #EAFCFB / #7FADA3 | #E6F2FF / #7D95B4 |
| --accent | #D32B2B | #2DD4EE | #2DE3D0 | #1FB6FF |
| --accent-2 | #7A1414 | #8B5CF6 | #3D9BFF | #2F6BFF |
| --good / --warn / --crit | #1B8A5A / #C98500 / #D32B2B | #39FF9D / #FFB020 / #FF4D6A | #39FF9D / #FFB020 / #FF5577 | #22F59A / #FFD23F / #FF2E45 |
| Títulos | Oswald 600, maiúsculas | Orbitron 700 + glow | Segoe UI/system 600–700 | Barlow Condensed 700 |
| Corpo / números | Inter / Inter 700 | JetBrains Mono | system 300, rótulos uppercase ls 1.1px | Barlow / mono tabular |

- **Clean** = identidade “Torre de Comando” (vermelho/bordô, papel claro). É o tema para liderança e impressão.
- **Future** = linguagem Nexus 2099 / dashfuture (neon, ciano/magenta, grid de fundo).
- **Órbita** = glassmorphism ciano/azul (cards translúcidos, `backdrop-filter`).
- **Orion** (proposta: paleta azul do Digtwin + Barlow) fica só no guia, **fora do ciclo de temas** dos dashboards até o Breno confirmar explicitamente. Ciclo padrão: Clean → Future → Órbita.
- Variante editorial **Falcon** (P&B, Barlow Condensed) e **Dark Premium** (#0B0F19/#151B2B/#3B82F6/#22D3EE) ficam para peças de LinkedIn, não para dashboards operacionais.

- Referências SpaceX (objeto como barra, galpão no centro): seção 8 de `linkedin/referencias/guia_referencia_visual.md`.
- **Catálogo de 60 paletas** (Breno, 23/10/2026): `paletas.md` / `paletas.json`, prévia em `paletas_previa.html`. Servem como tema extra quando pedido (mapear fundo→`--bg`, principal→`--accent`, destaque→`--accent-2`); Clean, Future e Órbita continuam como o ciclo padrão.

## 3. Layout
- **Masthead**: marca pequena (“GLP · Controle”) + `h1` + subtítulo (período, atualização) + pills de status + botão de tema + exportar.
- **Abas** = `section.panel` com `.active` (SPA sem router). Em app grande, rail lateral 78px (Nexus) que vira barra no topo < 820px.
- **Filterbar** fixa abaixo do masthead: período, armazém (01/10/ARM40), canal (B2B/B2C), turno, transportadora. Botão “limpar”.
- Grade: KPI strip 6 col → 3 (≤1200px) → 2 (≤640px); painéis 2/3 col colapsam para 1 em ≤980px.
- Espaço: raio 10–14px, gap 14–16px, padding de card 16–20px.

## 4. Componentes padrão (mesma estrutura em toda aba)
- **kpi-card**: rótulo uppercase pequeno, valor grande (fonte de título, números tabulares, pt-BR `1.234,5`), delta vs período anterior (▲ good / ▼ crit, sentido conforme o KPI), sparkline SVG (`sparkPath`).
- **section-bar**: barra fina de acento + título + nota curta à direita.
- **rank-list** (Pareto/ofensores): nome, barra proporcional, valor, % acumulado; top 10 + “demais”.
- **Gráficos**: SVG puro (barras `barsSvg`, linha, arco de SLA/gauge, heatmap dia×hora). Rótulo de valor dentro do viewBox (padding no topo).
- **Tabela data**: cabeçalho fixo, zebra suave, busca, ordenação por clique, exportar CSV/XLSX.
- **Callout**: caixa `--callout-bg` com 1 frase de leitura (“onde agir”).
- Status: crítico/atenção/normal com as cores good/warn/crit, sempre com texto além da cor.
- Motion leve: contadores e entrada de cards ≤ 600 ms; `prefers-reduced-motion` desliga.

## 5. Excel
- Abas: `Resumo` (KPIs + gráficos), `Base` (tabela estruturada), `Conferência` (linhas entrada × saída, somas, duplicados), `Dicionário`.
- Cores do tema Clean: cabeçalho #7A1414 com texto branco, destaque #D32B2B, ok #1B8A5A, alerta #C98500; fonte Calibri/Aptos (Oswald não é segura no Office).
- Formatos pt-BR, painéis congelados, filtros, larguras ajustadas.

## 6. Arquitetura (pipeline Exx)
`ingest → clean → kpis/cube → build → publish` (template com placeholder → HTML gerado; nunca editar o HTML gerado à mão). Cubo em grão dia × dimensão para filtros no navegador.

## 7. Checklist antes de entregar
1. Playwright: screenshot de todas as abas, nos 4 temas, ida e volta do ciclo, e após reload.
2. Console sem erro; sem rótulo cortado; mobile 390px sem rolagem horizontal.
3. grep sem hex/rgb fora do `<style>`.
4. Totais do HTML = totais do pandas (linhas, soma de quantidades, duplicados); inconsistência sinalizada, nunca preenchida.
5. Fechar com: feito · totais conferidos · inconsistências · próximos passos.

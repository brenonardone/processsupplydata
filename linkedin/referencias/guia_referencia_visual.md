# Guia de referência visual · "dados na logística" (prints do Breno, 24/10)

Fonte: 4 prints de busca no Google (cerca de 26 imagens de banco: eSales, TOTVS, Cargocenter, Magnific, Hublog, CNDL, Dreamstime, Shutterstock e outras). Usar só como **estilo**. Nunca copiar imagem, logo ou foto de banco.

## 1. O que se repete
| Padrão | Frequência | Como aparece |
|---|---|---|
| Tablet/notebook na mão sobre corredor de armazém desfocado | ~60% | tela escura é o ponto mais claro da imagem; fundo com estantes em perspectiva |
| HUD translúcido flutuando | ~25% | painéis de vidro com cantoneiras, gráficos de barra, donuts, linhas finas |
| Rede de ícones conectados | ~15% | círculos com ícone (caminhão, casa, pin, caixa) ligados por linhas finas e pontos |
| Duotone monocromático | 2 casos | tudo em um tom só (magenta ou azul) sobre preto |

## 2. Paleta (hex aproximado)
**Azul (dominante):**
- base `#050A14` · painel `#0B1A33` · borda `#1E3A66`
- destaque `#38E1FF` (ciano) · `#3B82F6` (azul) · texto `#EAF2FF`

**Quente do armazém (contraste com a tela):**
- luz `#F2B66B` · caixa `#B98A5A` · estante `#F28C28` / `#1F5FBF`

**Vermelho/magenta (Cargocenter):**
- `#1A0B12` base · `#E0245E` · `#FF3B5C` · luz `#FFC2CF`

Regra que todas seguem: **fundo quente e desfocado, tela fria e nítida**. É o contraste de temperatura que dá profundidade.

## 3. Tipografia
- Nas imagens o texto quase não aparece; é a UI das telas: sans geométrica fina (tipo Inter Light/Montserrat) e números em mono.
- Para nós: **Oswald 700** (título), **Inter 400–600** (texto), **JetBrains Mono** (rótulos e números, com ligaduras desligadas). Já é a fonte da série.
- Evitar Orbitron e afins: fica "sci-fi genérico".

## 4. Composição
1. Ponto de fuga central (corredor) e o assunto no terço direito.
2. Profundidade em 3 camadas: fundo desfocado → mão/aparelho → HUD na frente com brilho.
3. O brilho (glow) só nos destaques. O resto fica em linhas de 1 px com 30–50% de opacidade.
4. Cantoneiras nos cantos dos painéis no lugar de borda cheia.
5. Muita área escura sem nada: o olho vai direto para a tela.

## 5. Como aplicar, igual ou melhor
**Nos posts (03 e 11)**
- **Mockup real:** nosso dashboard ou o Galpão 3D dentro de um tablet, sobre um corredor desfocado. O corredor sai do nosso próprio 3D renderizado com blur, então não precisa de foto de banco. As imagens de referência mostram números falsos; os nossos são dados reais anonimizados. Esse é o "melhor".
- **Capa de carrossel:** fundo `#050A14`, o print do painel em perspectiva leve (rotateY 8–12°), um número grande em ciano e o título em Oswald.
- **Vídeo:** abrir já na tela iluminada (sem título), com o HUD "saindo" da tela nos 2 primeiros segundos.
- **Rede de ícones:** boa para posts de fluxo (recebimento → guarda → expedição). Usar 5–7 nós, não 20.

**Nos dashboards (04)**
- O tema **Future** já está próximo. Ajustes sugeridos:
  - fundo `#050A14`
  - painéis `rgba(11,26,51,.8)` com borda `#1E3A66` e cantoneiras ciano
  - donuts com anel tracejado interno
  - um único destaque com glow por tela
- Variante "Magenta": `#1A0B12` / `#FF3B5C` / `#FFC2CF`. Serve para alerta ou para um painel de devolução.
- Manter a legibilidade: no mínimo 12 px nos rótulos e contraste AA. Nas referências o texto é ilegível de propósito; no nosso não pode ser.

## 6. Cockpit sci-fi (4º print)
Referências: tela curva panorâmica com mapa orbital, console com fileiras de botões coloridos, HUD ciano com explosão de luz central.

**O que trazer**
- **Tela curva com moldura grossa:** uma tela principal larga (proporção 3:1) com o título em caixa alta nos dois cantos de cima, por exemplo "RECEBIMENTO" à esquerda e "PLANO DO DIA" à direita. É a hierarquia: 1 tela grande + uma fileira de módulos pequenos embaixo.
- **Mapa orbital:** elementos girando em órbitas elípticas em volta de um centro. Leitura nossa: o CD no centro, com docas, ruas e clientes em órbita, e o tamanho do ponto como volume. Encaixa direto no tema **Órbita**.
- **Console de módulos:** 6–8 cartões pequenos e iguais, cada um com um mini-indicador. Os "LEDs" coloridos viram status: verde ok, âmbar atenção, vermelho parado. Funciona bem como linha de KPIs.
- **HUD radial:** anéis concêntricos, réguas com tique, numeração "01/02", rótulos tipo "TARGET 57.15.22" em mono 9–10 px. Usar só como moldura, nunca como dado.

**Paleta cockpit**
- fundo `#03141A` / `#06222B`
- ciano `#2EE6E6` · ciano claro `#9FF7F7` · linhas `rgba(46,230,230,.35)`
- LEDs: verde `#3BE37A` · âmbar `#FFB020` · vermelho `#FF4D4D` · azul `#4DA3FF`
- moldura e cabine (quente): `#3A2A20` · luz do céu `#E8B979`

**Tipografia:** títulos em caixa alta, condensada e com espaçamento (Oswald 500, letter-spacing .12em). Rótulos e números em JetBrains Mono. Evitar fontes "espaciais" decoradas.

**Como usar**
- **Dashboard Future:** cabeçalho em forma de tela curva (borda superior em arco suave via `border-radius:50%/12px` ou um SVG) e uma fileira de cartões-console embaixo com LED de status.
- **Dashboard Órbita:** mapa orbital do CD (Canvas ou Three.js), em que cada órbita é uma etapa (doca → stage → rua → expedição) e as partículas são os paletes. Destaque com brilho só no ponto parado.
- **Posts:** vídeo de 30 s "cockpit do CD", com câmera lenta entrando na tela curva e o painel ganhando vida módulo a módulo. Para carrossel, capa com a tela curva e 1 número grande no centro.
- **Cuidado:** o cockpit puxa para a ficção. Mantenha dados reais anonimizados, rótulos em português e no máximo 3 cores de LED.

## 7. Não fazer
- Usar imagem de banco, mãos ou logos de terceiros.
- Usar mais de 2 cores de destaque.
- Usar números falsos "decorativos".
- Pôr HUD cobrindo o dado principal.

## 8. Dashboards SpaceX (5º print, 24/10)
Referências: painel em Tableau "Vehicle launches" (fundo preto, barras vermelhas, foguetes como barras, donut de órbitas) e o "Vehicle Overview" (Dribbble/Tailwind: cápsula no centro, gauges em arco, menu lateral).

**Prioridade pelo gosto do Breno (24/10): Interestelar, futurista, transparências**
1. **Vidro fosco como padrão** nos temas escuros: cards `rgba(…,.45–.6)` + `backdrop-filter: blur(12–16px)`, borda de 1 px clara a 15–20%, e o objeto central aparecendo por trás dos cards. É o que mais aparece nas referências e no Órbita.
2. **Linguagem Interestelar:** escuro quase preto azulado (`#05070C`), um anel de luz quente em volta do objeto central (gradiente cônico âmbar `#F2B66D` → branco, à la Gargantua) e tipografia mínima, fina e espaçada (rótulos em mono, tipo painel da Endurance). Pouco neon e muito contraste de luz. Combina o "galpão no centro" com a "órbita da frota".
3. **Gráficos futuristas com dado real:** arcos, órbitas e objeto como barra, sempre com o número escrito em cima.
4. Mapa NEXUS e tema Terra ficam como segunda opção.
Proposta de tema: **Interestelar** (fundo `#05070C`, vidro `rgba(18,24,36,.5)`, luz `#F2B66D`, frio `#9FC3E6`, crítico `#FF5A4E`). Entra como 4º tema candidato no lugar do Orion, que segue pendente; só ativo com confirmação.

**Técnicas que funcionam**
- **O objeto vira o gráfico.** Cada foguete tem a altura do número de lançamentos (o objeto é a barra). Lê na hora e fica na memória. Só funciona porque a escala é linear e o rótulo fica em cima de cada objeto.
- **Duas escalas lado a lado:** barras simples por ano à esquerda (tendência) e objetos por modelo à direita (composição). Uma leitura temporal e outra categórica no mesmo quadro.
- **Fundo escuro + 1 cor de dado:** preto com vermelho `#E05555` nas barras e o resto em cinza claro. Tudo que é vermelho é dado.
- **KPI com ícone:** sucesso, falha e lançamentos do ano, cada um com um número grande e um ícone pequeno embaixo. Fica a linha de topo sem precisar de cartão.
- **Objeto central (Vehicle Overview):** a cápsula ocupa o centro e os indicadores ficam em volta, em gauges de arco de 270° com o valor dentro. Do lado esquerdo vai a lista de sistemas com LED de status, e embaixo uma barra de ícones de navegação. Hierarquia: objeto, depois gauges, depois lista.
- **Fontes:** sans geométrica (tipo Montserrat/Inter) em caixa alta e pequena nos rótulos, e números grandes e finos. Sem serifa nem fonte "espacial".

**Como aplicar nos nossos (igual ou melhor)**
- **Palete como barra:** na ocupação por rua, cada barra é uma pilha de paletes em SVG, com 1 palete = N vagas e a altura proporcional. Vermelho nas ruas ≥ 95% e cinza nas livres. O rótulo vai em cima, com a taxa e as vagas livres.
- **Carreta como barra:** na expedição, uma carreta por dia ou por transportadora, com o baú preenchido na proporção de paletes carregados sobre a capacidade (ex.: 28 posições). Mostra ao mesmo tempo o volume e o aproveitamento, que é o "melhor" em relação ao foguete, que só mostra quantidade.
- **Galpão no centro:** a planta do galpão (2D ou o 3D do Digtwin) fica no meio, com as ruas coloridas pela ocupação. Em volta vão 4–6 gauges em arco: ocupação A, ocupação B, cobertura classe A, vencimentos da semana, marketing parado e movimentos do dia. À esquerda entra uma lista de "sistemas" com LED (WMS, ERP, robôs 01, última foto). Clicar numa rua abre o detalhe.
- **Linha de topo:** 4 KPIs com ícone logístico simples (palete, carreta, caixa, alerta), sem cartão, como no Tableau.
- **Cor:** usar a cor semântica dos temas (crítico = `--crit`), não um vermelho fixo. Funciona em Clean, Future e Órbita sem mudar o código.

**Mais 3 referências (6º print)**
- **Starship "Overview" (tons terra e laranja):** o objeto ocupa o centro com uma foto de fundo quente (poeira, fogo), e os cards de vidro fosco ficam dos dois lados, translúcidos (`rgba(40,28,20,.55)` + `blur(12px)`, borda `rgba(255,190,140,.18)`). Paleta: fundo `#1E1410`/`#2B1C14`, laranja `#E8792B`, âmbar `#F2B66D`, texto `#F4E9DF`, e verde `#3BE37A` só no sinal bom. Lição: uma paleta quente e monocromática dá sensação de "operação ao vivo" sem neon. Para nós, vira um **tema Terra** para expedição/doca, partindo do #10 Terra Industrial (Barlow Condensed + Barlow) do catálogo, com o caminhão ou o palete no centro.
- **"NEXUS" com mapa-múndi escuro:** o mapa ocupa ~60% da tela, com pontos e linhas finas em ciano, e as colunas laterais trazem mini-gauges e barras horizontais finas. No rodapé fica uma faixa de avatares da tripulação com status. Para nós: o mapa do Brasil (ou o da região) com os destinos das carretas como pontos (tamanho = paletes) e uma linha da doca até o destino. No rodapé, a faixa "equipe do turno" com os conferentes e operadores e os movimentos de cada um (ex.: os 3 usuários que fazem 87% da armazenagem). Usar nomes só no painel interno; no LinkedIn, iniciais ou "Operador 1".
- **"Satellite Fleet" em órbita:** um planeta no centro com satélites em anéis elípticos e um card lateral com o nome do item ativo. É o mesmo princípio do mapa orbital da seção 6. Para nós: o CD no centro, a frota de carretas do dia em órbita (o anel é o status: no pátio → na doca → carregando → em rota) e o card lateral com a carreta selecionada (placa mascarada, paletes, lacre, horário). Encaixa no tema **Órbita**.

**Regras para não errar**
- O objeto-barra precisa de base zero e escala linear. Nunca escalar o ícone em área (2× altura não pode virar 4× área). Estique só na altura, ou empilhe unidades.
- O número sempre fica escrito no objeto: a forma chama a atenção e o número informa.
- No máximo um objeto central por tela, e gauges só para percentuais com meta (0–100%).
- Fundo de imagem (cápsula/foguete desfocado no Tableau) só se for o nosso próprio 3D, com opacidade ≤ 15% e sem passar por trás de um número.
- Mesmos limites da seção 7: rótulos com no mínimo 12 px, contraste AA e dados reais.

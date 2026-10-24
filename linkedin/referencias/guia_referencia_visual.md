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

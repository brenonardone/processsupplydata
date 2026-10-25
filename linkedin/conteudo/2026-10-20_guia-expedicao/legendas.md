# Legendas · Guia de Expedição (Falcon)

Série: Dados na Prática: Logística · #02
Todos os números são fictícios/anonimizados. Itens com [CONFIRMAR] precisam da sua aprovação antes de postar.

**Recomendada: média**, com o carrossel em PDF como formato principal.

---

## 1. Curta (~500 caracteres)

Só 3.174 pedidos entregues de 19.060 emitidos.
Parece gargalo. Não é.

É corte do período: da emissão à entrega são 11 dias em média, e o que saiu nas últimas semanas ainda não chegou.

Transformei duas exportações do sistema em um guia de expedição de 9 seções. Cada número vem com uma nota dizendo o que ele mede, o que não mede e qual ação pede.

Como vocês apresentam o fechamento do mês para a liderança?

Dados fictícios/anonimizados para fins ilustrativos.

---

## 2. Média (~1000 caracteres) · recomendada

Só 3.174 pedidos entregues de 19.060 emitidos.
Parece gargalo. Não é.

O fechamento da expedição costumava ser uma tabela de números soltos. A liderança via 16,7% de entrega e entendia problema. Mas era só o corte do período: da emissão à entrega são 11 dias em média, e o que saiu nas duas últimas semanas ainda estava a caminho.

Então juntei duas exportações do sistema (pedidos e itens separados) e montei um guia de 9 seções em um único arquivo HTML. A regra: todo número tem uma nota de leitura.

O que o guia mostrou:
• 95% de divergência entre liberado e apontado em 2 itens da mesma categoria. Isso é problema de cadastro, não de conferente.
• Um pedido parado havia 44 dias, que a média escondia.
• O B2B quase para no fim de semana. O B2C não para nunca, e isso muda a escala da equipe.

[CONFIRMAR: o que mudou depois do guia, ex. "o fechamento passou de X horas para Y minutos"]

Como vocês apresentam o fechamento do mês para a liderança?

Dados fictícios/anonimizados para fins ilustrativos.

---

## 3. Longa (~1500 caracteres)

"Só 3.174 entregues de 19.060?"
Essa foi a primeira pergunta quando a liderança viu o fechamento da expedição.

E a resposta não era gargalo. Da emissão à entrega são 11 dias em média, e o recorte terminava antes de as últimas duas semanas de pedidos chegarem ao cliente. Um número sem leitura gera a decisão errada.

Foi isso que me fez mudar o formato. Peguei duas exportações do sistema, pedidos e itens separados, e com Python limpei, padronizei os status e calculei os indicadores. O resultado é um guia em um único arquivo HTML, com 9 seções numeradas como um manual técnico.

As regras de desenho:
• Status mostrado por forma, não só por cor. Funciona impresso e em preto e branco.
• Linha contínua para dado real, tracejada para estimado.
• Todo número com nota: o que mede, o que não mede, que ação pede.

O que apareceu:
• 2 itens da mesma categoria com mais de 94% de divergência entre liberado e apontado. A ação é revisar o cadastro, não cobrar o conferente.
• Um pedido parado havia 44 dias, prendendo estoque faturável e sumindo na média.
• O B2B cai para 8% do pico no fim de semana. O B2C segue forte sete dias por semana.

[CONFIRMAR: impacto real na operação. Só com número que você aprovar.]

Como vocês apresentam o fechamento do mês para a liderança?

Dados fictícios/anonimizados para fins ilustrativos.

---

## 4. Prática · foco no design do dashboard (~1000 caracteres)

5 regras que uso para desenhar um dashboard que a liderança entende sem eu estar na sala:

1. Status por forma, não só por cor.
■ crítico, ◩ atenção, □ normal. Funciona impresso, em preto e branco e para quem não distingue cores.

2. A linha diz a natureza do dado.
Contínua para o real, tracejada para o estimado, pontilhada para o previsto. Ninguém confunde projeção com resultado.

3. Seções numeradas.
§ 01, § 02… Cada gráfico tem número e é citado no texto, como num manual técnico. Na reunião, todo mundo olha para o mesmo lugar.

4. Todo número tem uma nota.
O que ele mede, o que não mede e qual ação pede. "16,7% entregue" sem nota parece gargalo. Com a nota, fica claro que é só o corte do período.

5. Escala comum para comparar.
Gráficos lado a lado usam o mesmo eixo. A cor só identifica área, nunca decora.

Apliquei isso num guia de expedição feito a partir de duas exportações do sistema. É um arquivo HTML único, que abre em qualquer máquina.

Qual regra de design você usa e que não abre mão?

Dados fictícios/anonimizados para fins ilustrativos.

---

## 5. Panorama do Falcon · curta (~450 caracteres)

Falcon é o modelo de guia que uso para fechar a expedição.

Duas exportações do sistema entram. Sai um arquivo HTML com 9 seções, que a liderança lê em poucos minutos.

O design segue 4 regras:
■ status por forma, não só por cor
— linha contínua para o real, tracejada para o estimado
§ seções numeradas, como num manual
✎ todo número com uma nota de leitura

Como vocês apresentam o fechamento do mês?

Dados fictícios/anonimizados.

---

## Hashtags (use 3 a 5)
#Logística #Expedição #SupplyChain #VisualizaçãoDeDados #Python

## Primeiro comentário (sugestão)
As regras de desenho do guia estão no slide 8: status por forma, a linha indica a natureza do dado, as seções são numeradas e todo número tem leitura. [CONFIRMAR: link do portfólio, se quiser incluir.]

## Texto alternativo (alt text)
- **01_capa.png**: Capa preta com o título "54 dias de expedição em 9 seções", os números 19.060 pedidos e 62.557 itens separados e o desenho técnico de um foguete.
- **02_funil_expedicao.png**: Funil em barras: emitido 19.060, faturado 18.779, em transporte 15.244 e entregue 3.174. Abaixo, a nota explica que a queda vem do corte do período.
- **03_dia_da_semana_canal.png**: Mapa de calor de pedidos por dia da semana. O B2B cai para 104 e 57 no sábado e no domingo, e o B2C fica entre 1.678 e 2.443 todos os dias.
- **Carrossel (PDF)**: Nove slides em preto e branco que apresentam o guia de expedição: indicadores, fluxo, divergência por produto, pedido parado, dia da semana e as regras de desenho.
- **Vídeo**: Animação de 34 segundos com legendas na tela: indicadores contando, funil de expedição, barras de divergência e mapa de calor por dia da semana.

## Melhor dia e horário
Terça a quinta, entre 8h e 9h ou 12h e 13h (horário de Brasília). Se o post de ocupação sair na terça, este pode sair na quinta da semana seguinte.

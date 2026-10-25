# Legendas · Ocupação do armazém por rua

Série: Dados na Prática: Logística · #01
Todos os números são fictícios/anonimizados. Itens com [CONFIRMAR] precisam da sua aprovação antes de postar.

**Recomendada: média**, com o carrossel em PDF como formato principal.

---

## 1. Curta (~500 caracteres)

O armazém estava 80,6% ocupado. Parecia sob controle.
Até eu abrir rua por rua.

Duas ruas passavam de 95%. Uma estava em 30%. E 26 paletes estavam em endereços que nem existiam no cadastro.

Montei um painel que cruza o cadastro de posições com os paletes alocados e mostra a ocupação por rua, por setor e o que precisa de correção.

Média de ocupação é conforto. A decisão está na rua.

Como vocês medem ocupação hoje: total geral ou por rua?

Dados fictícios/anonimizados para fins ilustrativos.

---

## 2. Média (~1000 caracteres) · recomendada

O armazém estava 80,6% ocupado. Parecia sob controle.
Até eu abrir o número rua por rua.

O problema: a ocupação era fechada à mão, em um total só. O número existia, mas não dizia onde estava o aperto nem onde sobrava espaço para receber.

O que eu construí:
🔹 Cruzei o cadastro de posições (operantes e inoperantes) com a base de paletes alocados no sistema.
🔹 Validei cada palete: o endereço existe? está liberado? já tem outro palete?
🔹 Publiquei um painel em HTML, que abre offline, com ocupação por rua e por setor, mapa de calor e lista do que corrigir.

O que apareceu:
• 2 ruas acima de 95% e 1 rua em 30%, todas dentro da mesma "média confortável".
• 26 paletes em endereços fora do cadastro, que o controle manual contava como ocupação.
• 1 em cada 10 posições inoperante, mas contada como capacidade no papel.

[CONFIRMAR: resultado real, ex. "o fechamento da ocupação passou de X horas para Y minutos" ou "a equipe passou a remanejar pela rua mais vazia"]

Aprendizado: média de ocupação é conforto. A decisão está na rua.

E no armazém de vocês, ocupação é medida por total, por rua ou por posição?

Dados fictícios/anonimizados para fins ilustrativos.

---

## 3. Longa (~1500 caracteres)

"O armazém está 80,6% ocupado."
Esse número me incomodava, porque ninguém conseguia dizer onde estava o aperto.

A ocupação era fechada à mão, somando um total. Para planejar recebimento e remanejamento, um total não basta: o que importa é qual rua ainda recebe palete e qual já travou.

Então juntei duas fontes que já existiam:
1. O cadastro de posições, com o que está operante e o que está inoperante em cada rua.
2. A base de paletes alocados no sistema.

A regra é simples: cada palete precisa cair em um endereço válido e liberado. Tudo que não cai vira divergência, em vez de virar ocupação. A conta fecha sozinha: paletes alocados − fora do cadastro − em posição inoperante − duplicados = posições ocupadas.

Com isso montei um painel em um único arquivo HTML, que roda offline em qualquer máquina: ocupação por rua e por setor, filtros (acima de 90%, abaixo de 75%), mapa de calor e a lista do que precisa de correção.

O que a média escondia:
• 2 ruas acima de 95%, quase sem posição livre, e 1 rua em 30%.
• 26 paletes em endereços que não existem no cadastro. O controle manual contava todos como ocupação.
• 6 paletes em posições marcadas como inoperantes.
• 1 em cada 10 posições inoperante, mas tratada como capacidade no papel.

[CONFIRMAR: o que mudou na operação depois do painel. Só com número que você aprovar.]

O que levo disso: média de ocupação é um número confortável. A decisão está na rua.

Como vocês medem ocupação no armazém de vocês: total geral, por rua ou por posição?

Dados fictícios/anonimizados para fins ilustrativos.

---

## Hashtags (use 3 a 5)
#Logística #SupplyChain #GestãoDeArmazém #AnáliseDeDados #Python

## Primeiro comentário (sugestão)
Para quem perguntar como funciona: a lógica é cruzar o cadastro de posições com os paletes alocados e tratar todo palete sem endereço válido como divergência, não como ocupação. [CONFIRMAR: link do portfólio/GitHub, se quiser incluir. Links vão aqui, não no corpo do post.]

## Texto alternativo (alt text)
- **01_capa.png**: Texto grande "80,6% de ocupação no armazém" sobre fundo azul-escuro, com a frase "Parecia sob controle. Até eu abrir rua por rua: 2 acima de 95%, uma em 30%."
- **02_painel.png**: Painel com barras horizontais de ocupação por rua, de Rua 01 a Rua 18 e Drive-in. Duas barras em vermelho, acima de 95%, e uma barra curta em 30%.
- **03_como_funciona.png**: Três passos numerados: ler o cadastro de posições, validar cada palete e publicar o painel. Abaixo, a conta 2.672 paletes menos 26 fora do cadastro, 6 em inoperante e 1 duplicado, igual a 2.639 posições ocupadas.
- **Carrossel (PDF)**: Dez slides sobre como a média de ocupação de 80,6% escondia ruas acima de 95% e paletes em endereços inexistentes, terminando com a pergunta "Como vocês medem ocupação hoje?".
- **Vídeo**: Animação de 31 segundos com legendas na tela: indicadores do armazém aparecem, as barras por rua crescem, as ruas extremas são destacadas e a conta de paletes fora do cadastro é mostrada.

## Melhor dia e horário
Terça a quinta, entre 8h e 9h ou 12h e 13h (horário de Brasília). Sugestão: carrossel na terça às 8h30; vídeo como post separado na semana seguinte. Responda os comentários na primeira hora.

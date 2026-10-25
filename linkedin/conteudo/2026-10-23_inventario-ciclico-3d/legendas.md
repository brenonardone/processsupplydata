# Legendas · Inventário cíclico em 3D

Série: Dados na Prática: Logística · #07
Todos os números e nomes são fictícios/anonimizados. Itens com [CONFIRMAR] precisam da sua aprovação antes de postar.
Formato principal: **vídeo** (`video/inventario_ciclico_3d_30s.mp4`, 16:9, 30 s, 720p). Carrossel em PDF (6 telas 4:5) como reforço.

**Recomendada: curta.**

---

## 1. Curta (~550 caracteres) · recomendada

E se desse para ver o inventário cíclico acontecendo dentro do armazém?

Montei uma simulação 3D a partir do painel de contagens: a lista do dia acende as ruas, robôs leem cada posição (verde confere com o sistema, vermelho é divergência) e o painel atualiza ao vivo até fechar em 98,1% de acurácia.

A divergência não espera o fim do dia: vai direto para recontagem.

Você usaria uma simulação assim para planejar a contagem ou para treinar o time?

#Logística #InventárioCíclico #Simulação3D #SupplyChain #Dados

Dados fictícios/anonimizados para fins ilustrativos.

---

## 2. Média (~1.000 caracteres)

Inventário cíclico costuma ser visto em planilha. Quis ver o processo dentro do armazém.

Peguei o painel de contagens e transformei numa simulação 3D de 30 segundos:

▸ A lista do dia acende as 8 ruas a contar (1.669 paletes)
▸ Robôs percorrem cada rua e leem as posições: verde confere com o sistema, vermelho é divergência
▸ O painel recebe cada leitura na hora: paletes contados, divergências e acurácia por rua
▸ A divergência vai para recontagem e a posição fica verde
▸ Fecha com 1.653 paletes contados e 98,1% de acurácia

Acurácia = paletes sem divergência ÷ paletes contados.

O 3D ajuda a explicar o processo para quem não vive o chão do armazém e a enxergar onde a divergência se concentra. [CONFIRMAR: uso real, ex. "uso para treinar novos conferentes"]

Feito com HTML, JavaScript e Three.js, num arquivo único que roda offline.

Qual etapa do seu inventário você colocaria numa simulação primeiro?

#Logística #InventárioCíclico #Simulação3D #SupplyChain #Dados

Dados fictícios/anonimizados para fins ilustrativos.

---

## 1º comentário
O 3D é ilustrativo: cada posição colorida representa um grupo de paletes, e os robôs simulam a leitura. Os números do painel vêm do painel de contagens anonimizado.

## Alt text (vídeo)
Animação 3D de um armazém com 8 ruas de porta-paletes. Robôs percorrem as ruas e as posições ficam verdes ou vermelhas; um painel lateral mostra 1.653 paletes contados, 31 divergências e 98,1% de acurácia.

## Quando postar
Terça a quinta, entre 8h e 9h30.

---

## 0. Básica (~250 caracteres)

Transformei um inventário cíclico em simulação 3D: robôs contam as ruas, o painel atualiza ao vivo e a divergência vai para recontagem. Resultado: 98,1% de acurácia.

#Logística #InventárioCíclico #Simulação3D

Dados fictícios/anonimizados para fins ilustrativos.

# Qui 29/10 · 3 validações no Excel (carrossel tutorial 6 telas)

**Legenda curta**

3 validações no Excel que barram o erro antes de ele entrar no controle.

No controle de devoluções, o histórico tinha validade no ano 2127 e o mesmo motivo escrito de vários jeitos. Três regras, nenhuma macro:
1. Lista suspensa para o motivo
2. Data de validade dentro de uma janela possível
3. Regra entre colunas: descarte nunca vai para venda

Qual validação mais salvou a sua planilha?

#Excel #Logística #LogísticaReversa #Produtividade

Dados fictícios/anonimizados para fins ilustrativos.

**1º comentário**

As fórmulas, para copiar:
• Lista: Dados › Validação de dados › Lista › =L_MOTIVO (aba oculta com nome definido)
• Validade: Personalizado › =E(J5>=P5-730;J5<=P5+1825)
• Destino: Lista › =SE($M5="DESCARTE";L_DESTINO_DESC;L_DESTINO)
Em todas, alerta de erro em "Parar".

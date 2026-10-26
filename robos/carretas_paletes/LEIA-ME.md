# Robô Carretas abaixo de 20 paletes

Conta quantas carretas (viagens) da TRANSF. EG-GLP chegaram com menos de 20 paletes e gera um Excel com resumo por mês, lista das viagens e base.

## Rodar (1 clique)
1. Copie a pasta `carretas_paletes` para o PC (ex.: `Documentos\Robos\carretas_paletes`).
2. Dê dois cliques em `rodar_carretas.bat` e arraste a planilha para a janela, ou arraste a planilha em cima do `.bat`.
3. O Excel abre sozinho. Fica salvo em `Documentos\Relatorios\Carretas`.

Para não perguntar mais a planilha, abra o `.bat` no Bloco de Notas e preencha `set PLANILHA=C:\...\TRANSF. EG-GLP 2026.xlsx`. Para outro limite, troque `set LIMITE=20`.
Na primeira vez o `.bat` instala as bibliotecas (precisa de Python 3.10+ no PC).

## Linha de comando
```
python carretas_abaixo_paletes.py --entrada "C:\...\TRANSF. EG-GLP 2026.xlsx" --limite 20 [--origem BRG] [--inicio 2026-09-01 --fim 2026-09-30]
```

## Regras
- Fonte: aba `CONTROLE DE TRANSF - ENVIO` (QTD PALETES por carreta). A planilha só é lida.
- Viagem = data + placa + lacre. Linha duplicada conta 1 vez; mesma carreta em 2 linhas soma os paletes; soma acima de 26 (`--capacidade`) vira viagens separadas.
- Paletes sem número ficam fora e vão para a aba oculta Inconsistencias.

# Laboratório · Robô Python

Protótipos da thread 01. Não mexem nos robôs oficiais (`robos/`) nem no Analogffkt.

| Arquivo | O que faz |
|---|---|
| `comparar.py` / `comparar.bat` | Confere se a cópia do Espelho bate com a original: linhas, somas por coluna e hash por linha; lista as linhas divergentes. Saída em `Documentos\Relatorios\Comparar`. |
| `test_gabarito.py` | Gabarito de 10 linhas sintéticas (sem dado real) com os erros já vistos (ano "20026", duplicada, número em texto). Rode `python -m pytest laboratorio/robo_python -q` antes de mexer num robô. |

No PC: dê dois cliques em `comparar.bat` e informe o caminho da original (aberta do SharePoint e salva como cópia local, ou a pasta sincronizada) e o da cópia do Controle Geral.

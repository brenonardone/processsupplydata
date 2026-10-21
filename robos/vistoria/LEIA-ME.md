# Vistoria — saúde das planilhas de uma pasta

Lê todas as planilhas de uma pasta (só leitura) e gera um relatório em HTML (arquivo único, abre offline) e em Excel.

## Rodar
```
pip install -r requirements.txt
python vistoria.py --pasta "C:\...\Controle Geral"
python vistoria.py --pasta "C:\...\Controle Geral" --saida "C:\Relatorios" --dias 2
```
Ou edite `PASTA` no `vistoria.bat` e dê dois cliques. Sem `--saida`, salva em `Documentos\Relatorios\Vistoria`.

## O que verifica
| Grupo | Itens |
|---|---|
| Atualização | data de gravação do arquivo, quem salvou por último, dado mais recente lançado em cada aba; desatualizada se não foi salva há mais de `--dias` (padrão 2) |
| Erros | fórmulas com #REF!, nomes definidos quebrados, células com #REF!/#VALUE!/#DIV/0!/#NAME?, datas inválidas (ano 20026, 1026, 1901, data inexistente) |
| Atenção | #N/A, texto em coluna de quantidade/data/hora, linhas duplicadas, coluna sem nome, dado à direita do cabeçalho, cabeçalho repetido, fórmula arrastada sem lançamento, linhas formatadas sobrando no fim, links externos |
| Layout | cabeçalho fora da linha 1, congelar cabeçalho, formatar como Tabela, células mescladas, fórmula com coluna inteira (A:A), excesso de formatação condicional, validação de dados em datas, coluna vazia |

.xlsb e .csv entram só com data e tamanho. Uma planilha aberta ou corrompida não derruba o relatório: aparece como "Não lida".

## Saída
- `vistoria_AAAAMMDD_HHMM.html`: resumo, status por planilha e detalhe por aba, com filtro Erros/Atenções/Sugestões.
- `vistoria_AAAAMMDD_HHMM.xlsx`: abas Resumo, Problemas, Sugestões e Colunas (perfil de cada coluna).

"""Gera controle_devolucao_v2.xlsx a partir da versão de 23/10 (original intocado).

Uso: python -I build.py <entrada.xlsx> <saida.xlsx>
"""
import re
import sys
import unicodedata
import warnings
from collections import Counter, defaultdict
from copy import copy

import openpyxl
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.formatting.rule import DataBarRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Protection, Side
from openpyxl.utils import get_column_letter
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation

warnings.filterwarnings("ignore")
ENT, SAI = sys.argv[1], sys.argv[2]

# ---------------------------------------------------------------- tokens do Controle Geral (tema "im", o padrão do app)
BG, SURF, LINE, INK, INK2 = "F7F7F7", "FFFFFF", "E0DCD9", "221A16", "6B5F58"
PRINC, TITULO = "E60000", "7A1414"          # --red e --maroon
REAP, PERDA = "1B8A5A", "7A1414"            # --good (reaproveitado) e --maroon (perda)
NEUTRO, NEUTRO2 = "B88A00", "CFC8C4"        # --oc-arm40 e sem destino
ALERTA = "FBDADA"                           # --callout-bg (célula a corrigir)
FONTE, FONTE_T = "Segoe UI", "Oswald"       # texto e títulos/números
ULT = 5000  # última linha coberta por fórmulas, listas e travas

def fill(c): return PatternFill("solid", fgColor=c)
def fnt(sz=10, b=False, c=INK, i=False, t=False): return Font(name=FONTE_T if t else FONTE, size=sz, bold=b, color=c, italic=i)
fina = Side(style="thin", color=LINE)

# ---------------------------------------------------------------- listas
MOTIVOS = ["DESACORDO COMERCIAL", "ACORDO COMERCIAL", "ACORDO COMERCIAL-VENCIDOS", "DECURSO DE PRAZO",
           "VALIDADE CURTA", "VENCIMENTO PROXIMO", "VENCIDOS", "ERRO DE SEPARAÇÃO", "ERRO DE EXPEDIÇÃO",
           "INVERSÃO", "FALTA", "AVARIA DE TRANSPORTE", "EXTRAVIO", "SINISTRO - ROUBO", "DIVERGÊNCIA FISCAL",
           "DUPLICIDADE/ SOBRAS", "NO SHOW", "TROCA SAC"]
DEPARA_MOTIVO = {"VENCIMENTO": "VENCIDOS", "PEDIDO VENCIDO": "VENCIDOS", "SINISTRO- ROUBO": "SINISTRO - ROUBO",
                 "AVARIA DE TRANSPÓRTE": "AVARIA DE TRANSPORTE", "DEVOLUÇÃO FALTA": "FALTA"}
OFENSORES = ["COMERCIAL", "LOGISTICA", "TRANSPORTE", "QUALIDADE", "FISCAL"]
CONDICOES = ["BOM", "DESCARTE"]
DESTINOS = ["VENDAS", "ATERRO", "ARM40"]
DESTINO_DESCARTE = ["ATERRO", "ARM40"]
DEPARA_DESTINO = {"ARMA.40": "ARM40", "ARMAZ.40": "ARM40"}
DIVERGENCIA = ["NF ERRADA", "DEVOLUÇÃO PARCIAL", "FALTA FÍSICA", "SOBRA", "OUTRO"]

# ---------------------------------------------------------------- abrir
wb = openpyxl.load_workbook(ENT)
ws = wb["DEVOLUÇÃO"]
COL = {ws.cell(4, c).value: c for c in range(2, 18)}
assert COL["QUANTIDADE    NF"] == 11 and COL["DATA CONFERÊNCIA"] == 16, COL
linhas = [r for r in range(5, ws.max_row + 1) if any(ws.cell(r, c).value not in (None, "") for c in range(2, 18) if c != 8)]
ultima = linhas[-1]
log = []  # (linha, coluna, antes, depois, regra)

def muda(r, c, novo, regra):
    cel = ws.cell(r, c)
    if cel.value != novo:
        log.append((r, ws.cell(4, c).value, cel.value, novo, regra))
        cel.value = novo

# ---------------------------------------------------------------- 1. limpeza de texto
CATEG = {COL[k] for k in ["MOTIVO DA DEVOLUÇÃO", "OFENSOR", "CONDIÇÃO", "OBSERVAÇÃO", "DESTINO DO PRODUTO"]}
for r in linhas:
    for c in range(2, 18):
        if c == 8:  # DESCRIÇÃO é fórmula
            continue
        v = ws.cell(r, c).value
        if not isinstance(v, str):
            continue
        n = re.sub(r"\s+", " ", v).strip()
        if n == "-" or n == "":
            muda(r, c, None, '"-" vira vazio')
            continue
        if c in CATEG:
            n = n.upper()
        if c == 3 and n.isdigit():  # NF/NFD digitada como texto
            muda(r, c, int(n), "NF texto vira número")
            continue
        if n != v:
            muda(r, c, n, "espaço extra / maiúsculas")

# ---------------------------------------------------------------- 2. de-para de motivo e destino
for r in linhas:
    m = ws.cell(r, COL["MOTIVO DA DEVOLUÇÃO"]).value
    if m in DEPARA_MOTIVO:
        muda(r, COL["MOTIVO DA DEVOLUÇÃO"], DEPARA_MOTIVO[m], "de-para de motivo")
    d = ws.cell(r, COL["DESTINO DO PRODUTO"]).value
    if d in DEPARA_DESTINO:
        muda(r, COL["DESTINO DO PRODUTO"], DEPARA_DESTINO[d], "de-para de destino")

# ---------------------------------------------------------------- 3. de-para de cliente
SUFIXOS = {"LTDA", "SA", "ME", "EPP", "EIRELI"}

def chave_cliente(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    s = s.replace("S/A", " SA ").replace("S.A", " SA ").replace(" S A", " SA ")
    s = re.sub(r"[^A-Z0-9 ]", " ", s)
    pal = [p[:-1] if len(p) > 3 and p.endswith("S") else p for p in s.split() if p not in {"E"}]
    return pal

cli_col = COL["CLIENTE"]
freq = Counter(ws.cell(r, cli_col).value for r in linhas if ws.cell(r, cli_col).value)
grupos = defaultdict(list)
for nome in freq:
    pal = chave_cliente(nome)
    base = [p for p in pal if p not in SUFIXOS]
    suf = tuple(p for p in pal if p in SUFIXOS)
    grupos[" ".join(base)].append((nome, suf))
canon, candidatos = {}, []
for base, nomes in grupos.items():
    if len(nomes) < 2:
        continue
    sufs = {s for _, s in nomes if s}
    if len(sufs) <= 1:  # mesma razão social; só pontuação, plural ou sufixo omitido
        alvo = max((n for n, _ in nomes), key=lambda n: (freq[n], len(n)))
        for n, _ in nomes:
            if n != alvo:
                canon[n] = alvo
    else:  # sufixos diferentes (LTDA × SA, FILIAL...) podem ser CNPJs diferentes
        candidatos.append(sorted(n for n, _ in nomes))
for r in linhas:
    v = ws.cell(r, cli_col).value
    if v in canon:
        muda(r, cli_col, canon[v], "de-para de cliente")

# ---------------------------------------------------------------- 4. colunas novas e fórmula de descrição
hdr = ws.cell(4, 17)
for c, titulo in [(18, "MOTIVO DA DIVERGÊNCIA"), (19, "DATA DE CHEGADA")]:
    cel = ws.cell(4, c, titulo)
    cel.font, cel.fill, cel.border, cel.alignment = copy(hdr.font), copy(hdr.fill), copy(hdr.border), copy(hdr.alignment)
ws.column_dimensions["R"].width = 26
ws.column_dimensions["S"].width = 18
ws.column_dimensions["T"].width = 10
modelo = {c: ws.cell(5, c) for c in range(2, 18)}
for r in range(5, ULT + 1):
    # XLOOKUP só existe no 365/2021: troca por ÍNDICE/CORRESP
    ws.cell(r, 8).value = (f'=IF(OR(G{r}="",G{r}="-"),"",IFERROR(INDEX(Produtos!$B:$B,MATCH(G{r},Produtos!$A:$A,0)),'
                           f'IFERROR(INDEX(Produtos!$B:$B,MATCH(G{r}&"",Produtos!$A:$A,0)),"NÃO CADASTRADO")))')
    if r > ultima:
        for c, m in modelo.items():
            cel = ws.cell(r, c)
            if cel.number_format == "General":
                cel.number_format = m.number_format
    ws.cell(r, 19).number_format = ws.cell(5, 16).number_format
ws.auto_filter.ref = f"A4:S{ULT}"
ws.freeze_panes = "A5"

# ---------------------------------------------------------------- 5. aba LISTAS
if "LISTAS" in wb.sheetnames:
    del wb["LISTAS"]
wl = wb.create_sheet("LISTAS")
cols_listas = [("MOTIVO", MOTIVOS), ("OFENSOR", OFENSORES), ("CONDIÇÃO", CONDICOES), ("DESTINO", DESTINOS),
               ("DESTINO SE DESCARTE", DESTINO_DESCARTE), ("MOTIVO DA DIVERGÊNCIA", DIVERGENCIA)]
for j, (t, vals) in enumerate(cols_listas, start=1):
    h = wl.cell(1, j, t)
    h.font, h.fill = fnt(10, True, "FFFFFF"), fill(PRINC)
    for i, v in enumerate(vals, start=2):
        wl.cell(i, j, v).font = fnt()
    wl.column_dimensions[get_column_letter(j)].width = 30
nomes_lista = {"L_MOTIVO": f"$A$2:$A${1+len(MOTIVOS)}", "L_OFENSOR": f"$B$2:$B${1+len(OFENSORES)}",
               "L_CONDICAO": "$C$2:$C$3", "L_DESTINO": "$D$2:$D$4", "L_DESTINO_DESC": "$E$2:$E$3",
               "L_DIVERG": f"$F$2:$F${1+len(DIVERGENCIA)}"}
for n, ref in nomes_lista.items():
    wb.defined_names[n] = DefinedName(n, attr_text=f"LISTAS!{ref}")
wl.freeze_panes = "A2"

# nomes da base (intervalo único até ULT)
BASE = {"D_CD": "B", "D_NF": "C", "D_MOT": "D", "D_OF": "E", "D_CLI": "F", "D_COD": "G", "D_DESC": "H",
        "D_VAL": "J", "D_QNF": "K", "D_QREC": "L", "D_COND": "M", "D_DEST": "O", "D_DATA": "P", "D_DIV": "R"}
for n, c in BASE.items():
    wb.defined_names[n] = DefinedName(n, attr_text=f"'DEVOLUÇÃO'!${c}$5:${c}${ULT}")

# ---------------------------------------------------------------- 6. validação de dados
def dv(tipo, f1, faixa, titulo, msg, f2=None, op=None):
    d = DataValidation(type=tipo, formula1=f1, formula2=f2, operator=op, allow_blank=True,
                       showErrorMessage=True, errorStyle="stop", errorTitle=titulo, error=msg,
                       showInputMessage=False, promptTitle=titulo, prompt=msg[:250])
    d.add(faixa)
    ws.add_data_validation(d)

R = f"5:{ULT}"
dv("list", "=L_MOTIVO", f"D5:D{ULT}", "Motivo", "Escolha um motivo da lista (aba LISTAS).")
dv("list", "=L_OFENSOR", f"E5:E{ULT}", "Ofensor", "Escolha um ofensor da lista.")
dv("custom", "=F5=TRIM(F5)", f"F5:F{ULT}", "Cliente", "Sem espaço no início, no fim ou duplo.")
dv("custom", "=OR(J5=\"\",AND(ISNUMBER(J5),J5>=P5-730,J5<=P5+1825))", f"J5:J{ULT}", "Validade",
   "Validade entre 2 anos antes e 5 anos depois da data de conferência. Sem validade: deixe vazio.")
dv("whole", "0", f"K5:L{ULT}", "Quantidade", "Número inteiro maior ou igual a zero. Sem quantidade: deixe vazio (não use \"-\").",
   f2="1000000", op="between")
dv("list", "=L_CONDICAO", f"M5:M{ULT}", "Condição", "BOM ou DESCARTE.")
dv("list", '=IF($M5="DESCARTE",L_DESTINO_DESC,L_DESTINO)', f"O5:O{ULT}", "Destino",
   "Produto em DESCARTE só vai para ATERRO ou ARM40; nunca para VENDAS.")
dv("date", "DATE(2026,1,1)", f"P5:P{ULT}", "Data de conferência", "Data entre 01/01/2026 e hoje.", f2="TODAY()", op="between")
dv("list", "=L_DIVERG", f"R5:R{ULT}", "Motivo da divergência", "Obrigatório quando QTD RECEBIDA for diferente da QTD NF.")
dv("date", "DATE(2026,1,1)", f"S5:S{ULT}", "Data de chegada", "Data em que a devolução chegou; não pode ser depois de hoje.", f2="TODAY()", op="between")

# ---------------------------------------------------------------- 7. formatação condicional (campos obrigatórios e alertas)
alerta = PatternFill("solid", fgColor=ALERTA, bgColor=ALERTA)
for faixa, f in [
    (f"B5:G{ULT}", 'AND($C5<>"",B5="")'),
    (f"L5:M{ULT}", 'AND($C5<>"",L5="")'),
    (f"O5:Q{ULT}", 'AND($C5<>"",O5="")'),
    (f"R5:R{ULT}", 'AND(ISNUMBER($K5),ISNUMBER($L5),$K5<>$L5,$R5="")'),
    (f"J5:J{ULT}", 'AND(ISNUMBER(J5),ISNUMBER($P5),OR(J5<$P5-730,J5>$P5+1825))'),
    (f"O5:O{ULT}", 'AND($M5="DESCARTE",$O5="VENDAS")'),
    (f"D5:D{ULT}", 'AND(D5<>"",COUNTIF(L_MOTIVO,D5)=0)'),
    (f"P5:P{ULT}", 'AND(ISNUMBER(P5),P5>TODAY())'),
]:
    ws.conditional_formatting.add(faixa, FormulaRule(formula=[f], fill=alerta, stopIfTrue=False))
ws.cell(3, 2).value = None

# ---------------------------------------------------------------- 8. aba LOG_CORRECOES
if "LOG_CORRECOES" in wb.sheetnames:
    del wb["LOG_CORRECOES"]
lg = wb.create_sheet("LOG_CORRECOES")
lg.append(["LINHA", "COLUNA", "ANTES", "DEPOIS", "REGRA"])
for row in log:
    lg.append(list(row))
for c in range(1, 6):
    lg.cell(1, c).font, lg.cell(1, c).fill = fnt(10, True, "FFFFFF"), fill(PRINC)
for c, w in zip("ABCDE", [8, 22, 48, 48, 26]):
    lg.column_dimensions[c].width = w
lg.freeze_panes = "A2"
lg.auto_filter.ref = f"A1:E{len(log)+1}"

# pendências que não dá para corrigir sem consultar a NF
pend = wb.create_sheet("PENDENCIAS")
pend.append(["TIPO", "DETALHE", "O QUE FAZER"])
cdnf = defaultdict(set)
for r in linhas:
    nf = ws.cell(r, 3).value
    if not (isinstance(nf, str) and nf.startswith("=")):
        cdnf[ws.cell(r, 2).value].add(str(nf))
for cd, nfs in cdnf.items():
    if len(nfs) > 1:
        pend.append(["CD/ANO com 2 NFs", f"{cd}: {', '.join(str(x) for x in sorted(nfs, key=str))}", "Conferir a NF certa e corrigir"])
for r in linhas:
    v, p = ws.cell(r, 10).value, ws.cell(r, 16).value
    if hasattr(v, "year") and hasattr(p, "year") and ((v - p).days > 1825 or (p - v).days > 730):
        pend.append(["Validade fora do padrão", f"linha {r}: {v:%d/%m/%Y} (conferência {p:%d/%m/%Y})", "Conferir a validade na etiqueta"])
    if ws.cell(r, 13).value == "DESCARTE" and ws.cell(r, 15).value == "VENDAS":
        pend.append(["DESCARTE com destino VENDAS", f"linha {r}: NF {ws.cell(r, 3).value}", "Confirmar se o produto voltou ao estoque"])
for grupo in candidatos:
    pend.append(["Cliente com grafias parecidas", " | ".join(grupo), "Mantido separado (sufixo diferente pode ser outro CNPJ)"])
for c in range(1, 4):
    pend.cell(1, c).font, pend.cell(1, c).fill = fnt(10, True, "FFFFFF"), fill(PERDA)
for c, w in zip("ABC", [30, 90, 50]):
    pend.column_dimensions[c].width = w

# ---------------------------------------------------------------- 9. aba CALC (apoio do dashboard)
for n in ["Dados_Graf", "CALC", "DASHBOARD"]:
    if n in wb.sheetnames:
        del wb[n]
dash = wb.create_sheet("DASHBOARD", 0)
ca = wb.create_sheet("CALC")
PER = 'D_DATA,">="&INI,D_DATA,"<="&FIM'
wb.defined_names["INI"] = DefinedName("INI", attr_text="'DASHBOARD'!$J$2")
wb.defined_names["FIM"] = DefinedName("FIM", attr_text="'DASHBOARD'!$L$2")

# colunas por linha da base (A..F), alinhadas com DEVOLUÇÃO (linha 5 = linha 5)
for j, t in enumerate(["NO PERÍODO", "1ª DO CD/ANO", "1ª DA NF", "1ª DO CLIENTE", "CHAVE UN. CLIENTE", "ITENS CLIENTE"], 1):
    ca.cell(4, j, t).font = fnt(9, True)
for r in range(5, ULT + 1):
    D = "'DEVOLUÇÃO'!"
    ca[f"A{r}"] = f'=IF(AND({D}$B{r}<>"",ISNUMBER({D}$P{r})),IF(AND({D}$P{r}>=INI,{D}$P{r}<=FIM),1,0),0)'
    ca[f"B{r}"] = f'=IF(A{r}=0,0,IF(COUNTIFS({D}$B$5:$B{r},{D}$B{r},{D}$P$5:$P{r},">="&INI,{D}$P$5:$P{r},"<="&FIM)=1,1,0))'
    ca[f"C{r}"] = f'=IF(A{r}=0,0,IF(COUNTIFS({D}$C$5:$C{r},{D}$C{r},{D}$P$5:$P{r},">="&INI,{D}$P$5:$P{r},"<="&FIM)=1,1,0))'
    ca[f"D{r}"] = f'=IF(OR(A{r}=0,{D}$F{r}=""),0,IF(COUNTIFS({D}$F$5:$F{r},{D}$F{r},{D}$P$5:$P{r},">="&INI,{D}$P$5:$P{r},"<="&FIM)=1,1,0))'
    ca[f"E{r}"] = f'=IF(D{r}=0,0,SUMIFS(D_QREC,D_CLI,{D}$F{r},{PER})+ROW()/10000000)'
    ca[f"F{r}"] = f'=IF(D{r}=0,0,COUNTIFS(D_CLI,{D}$F{r},{PER}))'

# motivos (H..L)
ca["H4"], ca["I4"], ca["J4"], ca["K4"], ca["L4"] = "MOTIVO", "ITENS", "UNIDADES", "CHAVE", "RANK"
mot = MOTIVOS + ["(fora da lista)"]
for i, m in enumerate(mot):
    r = 5 + i
    ca[f"H{r}"] = m
    if m.startswith("("):
        ca[f"I{r}"] = f'=SUMPRODUCT((D_MOT<>"")*(COUNTIF(L_MOTIVO,D_MOT)=0)*(D_DATA>=INI)*(D_DATA<=FIM))'
        ca[f"J{r}"] = f'=SUMPRODUCT((D_MOT<>"")*(COUNTIF(L_MOTIVO,D_MOT)=0)*(D_DATA>=INI)*(D_DATA<=FIM)*N(+D_QREC))'
    else:
        ca[f"I{r}"] = f'=COUNTIFS(D_MOT,H{r},{PER})'
        ca[f"J{r}"] = f'=SUMIFS(D_QREC,D_MOT,H{r},{PER})'
    ca[f"K{r}"] = f"=I{r}+ROW()/1000000"
MOT_FIM = 4 + len(mot)
for k in range(1, len(mot) + 1):
    r = 4 + k
    ca[f"L{r}"] = f"=INDEX($H$5:$H${MOT_FIM},MATCH(LARGE($K$5:$K${MOT_FIM},{k}),$K$5:$K${MOT_FIM},0))"

# ofensores (N..P)
ca["N4"], ca["O4"], ca["P4"] = "OFENSOR", "UNIDADES", "ITENS"
for i, o in enumerate(OFENSORES + ["(sem ofensor)"]):
    r = 5 + i
    ca[f"N{r}"] = o
    if o.startswith("("):
        ca[f"O{r}"] = f'=SUMIFS(D_QREC,D_OF,"",D_CD,"<>",{PER})'
        ca[f"P{r}"] = f'=COUNTIFS(D_OF,"",D_CD,"<>",{PER})'
    else:
        ca[f"O{r}"] = f'=SUMIFS(D_QREC,D_OF,N{r},{PER})'
        ca[f"P{r}"] = f'=COUNTIFS(D_OF,N{r},{PER})'

# semanas (R..V): semanas de segunda a domingo; até 26, as últimas antes de FIM
ca["R4"], ca["S4"], ca["T4"], ca["U4"], ca["V4"] = "SEMANA (INÍCIO)", "FIM", "UNIDADES", "ATERRO", "% ATERRO"
ca["X8"] = "1ª SEGUNDA"
ca["X9"] = "=MAX(INI-WEEKDAY(INI,2)+1,FIM-WEEKDAY(FIM,2)+1-7*25)"
for k in range(1, 27):
    r = 4 + k
    ca[f"S{r}"] = f'=IF($X$9+7*{k-1}>FIM,"",$X$9+7*{k-1}+6)'
    ca[f"R{r}"] = f'=IF(S{r}="","",$X$9+7*{k-1})'
    ca[f"T{r}"] = f'=IF(S{r}="",NA(),SUMIFS(D_QREC,D_DATA,">="&MAX(R{r},INI),D_DATA,"<="&MIN(S{r},FIM)))'
    ca[f"U{r}"] = f'=IF(S{r}="",NA(),SUMIFS(D_QREC,D_DEST,"ATERRO",D_DATA,">="&MAX(R{r},INI),D_DATA,"<="&MIN(S{r},FIM)))'
    ca[f"V{r}"] = f'=IF(S{r}="",NA(),IF(T{r}=0,0,U{r}/T{r}))'
    ca[f"R{r}"].number_format = ca[f"S{r}"].number_format = "dd/mm"
    ca[f"V{r}"].number_format = "0.0%"

# destino (X..Z) – linha 5 rótulos, linha 6 valores (para a barra 100%)
for j, (t, f) in enumerate([("VENDAS", f'=SUMIFS(D_QREC,D_DEST,"VENDAS",{PER})'),
                            ("ATERRO", f'=SUMIFS(D_QREC,D_DEST,"ATERRO",{PER})'),
                            ("ARM40", f'=SUMIFS(D_QREC,D_DEST,"ARM40",{PER})'),
                            ("SEM DESTINO", f'=SUMIFS(D_QREC,D_DEST,"",D_CD,"<>",{PER})')]):
    col = get_column_letter(24 + j)
    ca[f"{col}4"] = t
    ca[f"{col}5"] = f
ca["AB4"] = "OUTRO DESTINO"
ca["AB5"] = "=SUMIFS(D_QREC," + PER + ")-SUM(X5:AA5)"
ca.sheet_state = "hidden"

# ---------------------------------------------------------------- 10. DASHBOARD
d = dash
d.sheet_view.showGridLines = False
d.sheet_view.zoomScale = 90
d.column_dimensions["A"].width = 2
d.column_dimensions["B"].width = 2
for c in range(3, 27):
    d.column_dimensions[get_column_letter(c)].width = 7.2
d.column_dimensions["AA"].width = 2
for r in range(1, 70):
    for c in range(1, 28):
        d.cell(r, c).fill = fill(BG)

def caixa(r1, c1, r2, c2, topo=None):
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            cel = d.cell(r, c)
            cel.fill = fill(SURF)
            cel.border = Border(left=fina if c == c1 else None, right=fina if c == c2 else None,
                                top=fina if r == r1 else None, bottom=fina if r == r2 else None)
    if topo:
        for c in range(c1, c2 + 1):
            d.cell(r1, c).fill = fill(topo)

def mesclar(ref, valor, font, al="left", fmt=None):
    d.merge_cells(ref)
    cel = d[ref.split(":")[0]]
    cel.value = valor
    cel.font = font
    cel.alignment = Alignment(horizontal=al, vertical="center", wrap_text=False)
    if fmt:
        cel.number_format = fmt
    return cel

# cabeçalho: faixa vermelha
for r in range(1, 4):
    for c in range(2, 28):
        d.cell(r, c).fill = fill(PRINC)
d.row_dimensions[1].height = 8
d.row_dimensions[2].height = 34
d.row_dimensions[3].height = 8
mesclar("C2:H2", "CONTROLE DE DEVOLUÇÕES", fnt(20, True, "FFFFFF", t=True))
d["I2"] = "PERÍODO"
d["I2"].font = fnt(9, True, "FFFFFF")
d["I2"].alignment = Alignment(horizontal="right", vertical="center")
for ref, val in [("J2", None), ("L2", "=TODAY()")]:
    cel = d[ref]
    cel.value = val
    cel.number_format = "dd/mm/yyyy"
    cel.font = fnt(11, True, TITULO)
    cel.fill = fill(SURF)
    cel.border = Border()
    cel.alignment = Alignment(horizontal="center", vertical="center")
d.column_dimensions["J"].width = d.column_dimensions["L"].width = 11
d["K2"] = "a"
d["K2"].alignment = Alignment(horizontal="center", vertical="center")
d["K2"].font = fnt(10, True, "FFFFFF")
mesclar("T2:Z2", "=MAX(D_DATA)", fnt(9, c="FFFFFF"), al="right", fmt='"atualizado em "dd/mm/yyyy')

# cartões (linhas 5–9)
d.row_dimensions[5].height = 4
d.row_dimensions[7].height = 34
CARD = [
    ("ITENS CONFERIDOS", f'=COUNTIFS(D_CD,"<>",{PER})', "#,##0", None, None, INK, PRINC),
    ("NFDs (CD/ANO)", "=SUM(CALC!B5:B5000)", "#,##0", "=SUM(CALC!C5:C5000)", '#,##0" NF/NFD distintas"', INK, PRINC),
    ("UNIDADES RECEBIDAS", f"=SUMIFS(D_QREC,{PER})", "#,##0", f"=SUMIFS(D_QNF,{PER})", '"NF: "#,##0" un"', INK, PRINC),
    ("% REAPROVEITADO", "=IFERROR(CALC!X5/SUMIFS(D_QREC," + PER + "),0)", "0.0%", "=CALC!X5", '#,##0" un em VENDAS"', REAP, REAP),
    ("% ATERRO", "=IFERROR(CALC!Y5/SUMIFS(D_QREC," + PER + "),0)", "0.0%", "=CALC!Y5", '#,##0" un descartadas"', PERDA, PERDA),
    ("NF × FÍSICO",
     f'=IFERROR(SUMIFS(D_QREC,D_QNF,">=0",D_QREC,">=0",{PER})/SUMIFS(D_QNF,D_QNF,">=0",D_QREC,">=0",{PER})-1,0)',
     "+0.0%;-0.0%;0.0%",
     "=SUMPRODUCT(ISNUMBER(D_QNF)*ISNUMBER(D_QREC)*(D_QNF<>D_QREC)*(D_DATA>=INI)*(D_DATA<=FIM))",
     '#,##0" itens divergem"', PERDA, PERDA),
]
for i, (rot, f, fmt, nf, nfmt, cor, topo) in enumerate(CARD):
    c1 = 3 + 4 * i
    c2 = c1 + 3
    L1, L2_ = get_column_letter(c1), get_column_letter(c2)
    caixa(5, c1, 9, c2 - 0, topo)
    mesclar(f"{L1}6:{L2_}6", rot, fnt(9, True, INK2))
    mesclar(f"{L1}7:{L2_}7", f, fnt(24, True, cor, t=True), fmt=fmt)
    mesclar(f"{L1}8:{L2_}8", nf, fnt(9, c=INK2), fmt=nfmt)
    for c in range(c1, c2 + 1):  # respiro entre cartões
        pass
d.row_dimensions[9].height = 6

def painel(r1, c1, r2, c2, titulo, nota=None):
    caixa(r1, c1, r2, c2)
    L1, L2_ = get_column_letter(c1), get_column_letter(c2)
    mid = get_column_letter(c1 + 6)
    mesclar(f"{L1}{r1}:{mid}{r1}", titulo, fnt(12, True, TITULO, t=True))
    d.row_dimensions[r1].height = 22
    if nota:
        mesclar(f"{get_column_letter(c1 + 7)}{r1}:{L2_}{r1}", nota, fnt(9, c=INK2), al="right")

# Pareto de motivos (C11:N31)
painel(11, 3, 31, 14, "PARETO DE MOTIVOS")
for j, t in [(3, "MOTIVO"), (12, "ITENS"), (13, "%"), (14, "% ACUM.")]:
    d.cell(12, j, t).font = fnt(8, True, INK2)
for k in range(len(mot)):
    r = 13 + k
    src = 5 + k
    mesclar(f"C{r}:G{r}", f"=CALC!L{src}", fnt(9, c=INK))
    mesclar(f"H{r}:K{r}", f"=INDEX(CALC!$I$5:$I${MOT_FIM},MATCH(C{r},CALC!$H$5:$H${MOT_FIM},0))", fnt(9, c=SURF), fmt=";;;")
    d[f"L{r}"] = f"=H{r}"
    d[f"L{r}"].font, d[f"L{r}"].number_format = fnt(9, True), "#,##0"
    d[f"M{r}"] = f"=IFERROR(L{r}/SUM($L$13:$L${12+len(mot)}),0)"
    d[f"N{r}"] = f"=SUM($M$13:M{r})"
    for c in "MN":
        d[f"{c}{r}"].font, d[f"{c}{r}"].number_format = fnt(9, c=INK2), "0%"
d.conditional_formatting.add(f"H13:H{12+len(mot)}",
                             DataBarRule(start_type="num", start_value=0, end_type="max", color=PRINC, showValue=False))

# Ofensor (O11:Z20)
painel(11, 15, 20, 26, "UNIDADES POR OFENSOR")
for j, t in [(15, "OFENSOR"), (24, "UN."), (25, "%"), (26, "ITENS")]:
    d.cell(12, j, t).font = fnt(8, True, INK2)
for k in range(6):
    r = 13 + k
    mesclar(f"O{r}:R{r}", f"=CALC!N{5+k}", fnt(9))
    mesclar(f"S{r}:W{r}", f"=CALC!O{5+k}", fnt(9, c=SURF), fmt=";;;")
    d[f"X{r}"] = f"=S{r}"
    d[f"Y{r}"] = f"=IFERROR(S{r}/SUM($S$13:$S$18),0)"
    d[f"Z{r}"] = f"=CALC!P{5+k}"
    d[f"X{r}"].font, d[f"X{r}"].number_format = fnt(9, True), "#,##0"
    d[f"Y{r}"].font, d[f"Y{r}"].number_format = fnt(9, c=INK2), "0%"
    d[f"Z{r}"].font, d[f"Z{r}"].number_format = fnt(9, c=INK2), "#,##0"
d.conditional_formatting.add("S13:S18", DataBarRule(start_type="num", start_value=0, end_type="max", color=PRINC, showValue=False))

# Destino (O22:Z31)
painel(22, 15, 31, 26, "DESTINO DAS UNIDADES")
for k, (t, cor, src) in enumerate([("VENDAS", REAP, "X5"), ("ATERRO", PERDA, "Y5"), ("ARM40", NEUTRO, "Z5"),
                                   ("SEM DESTINO", NEUTRO2, "AA5")]):
    r = 27 + k
    d[f"O{r}"] = "■"
    d[f"O{r}"].font = Font(name=FONTE, size=11, color=cor)
    mesclar(f"P{r}:S{r}", t, fnt(9))
    mesclar(f"T{r}:V{r}", f"=CALC!{src}", fnt(9, True), al="right", fmt="#,##0")
    mesclar(f"W{r}:X{r}", f"=IFERROR(T{r}/SUM($T$27:$T$30),0)", fnt(9, c=INK2), al="right", fmt="0.0%")
mesclar("Y27:Z27", "BOM", fnt(8, True, INK2), al="right")
mesclar("Y28:Z28", f'=SUMIFS(D_QREC,D_COND,"BOM",{PER})', fnt(9, True, REAP), al="right", fmt="#,##0")
mesclar("Y29:Z29", "DESCARTE", fnt(8, True, INK2), al="right")
mesclar("Y30:Z30", f'=SUMIFS(D_QREC,D_COND,"DESCARTE",{PER})', fnt(9, True, PERDA), al="right", fmt="#,##0")
ch = BarChart()
ch.type, ch.grouping, ch.overlap = "bar", "percentStacked", 100
for k, cor in enumerate([REAP, PERDA, NEUTRO, NEUTRO2]):
    col = 24 + k
    s = Reference(ca, min_col=col, min_row=4, max_row=5)
    ch.add_data(s, titles_from_data=True)
    ch.series[k].graphicalProperties.solidFill = cor
    ch.series[k].graphicalProperties.line.solidFill = cor
ch.legend = None
ch.y_axis.delete = True
ch.x_axis.delete = True
ch.gapWidth = 20
ch.height, ch.width = 1.9, 15.5
ch.y_axis.majorGridlines = None
d.add_chart(ch, "O23")

# Evolução semanal (C33:N50)
painel(33, 3, 50, 14, "EVOLUÇÃO SEMANAL")
bar = BarChart()
bar.type = "col"
bar.add_data(Reference(ca, min_col=20, min_row=4, max_row=30), titles_from_data=True)
bar.set_categories(Reference(ca, min_col=18, min_row=5, max_row=30))
bar.series[0].graphicalProperties.solidFill = PRINC
bar.series[0].graphicalProperties.line.solidFill = PRINC
bar.y_axis.title = None
bar.y_axis.majorGridlines = None
bar.y_axis.number_format = "#,##0"
bar.x_axis.number_format = "dd/mm"
bar.gapWidth = 40
ln = LineChart()
ln.add_data(Reference(ca, min_col=22, min_row=4, max_row=30), titles_from_data=True)
ln.series[0].graphicalProperties.line.solidFill = PERDA
ln.series[0].graphicalProperties.line.width = 22000
ln.series[0].smooth = False
ln.y_axis.axId = 200
ln.y_axis.number_format = "0%"
ln.y_axis.crosses = "max"
ln.y_axis.majorGridlines = None
bar += ln
bar.legend.position = "b"
bar.height, bar.width = 8.6, 15.5
d.add_chart(bar, "C34")

# Top 10 clientes (O33:Z50)
painel(33, 15, 50, 26, "TOP 10 CLIENTES")
for j, t in [(15, "#"), (16, "CLIENTE"), (24, "UNIDADES"), (25, "%"), (26, "ITENS")]:
    d.cell(35, j, t).font = fnt(8, True, INK2)
for k in range(1, 11):
    r = 35 + k
    d.row_dimensions[r].height = 20
    chave = f"LARGE(CALC!$E$5:$E$5000,{k})"
    lin = f"MATCH({chave},CALC!$E$5:$E$5000,0)"
    d[f"O{r}"] = k
    d[f"O{r}"].font = fnt(10, True, PRINC, t=True)
    d[f"O{r}"].alignment = Alignment(horizontal="center")
    mesclar(f"P{r}:W{r}", f"=IF({chave}<1,\"\",INDEX(D_CLI,{lin}))", fnt(9))
    d[f"X{r}"] = f"=IF({chave}<1,\"\",INT({chave}))"
    d[f"Y{r}"] = f"=IF(X{r}=\"\",\"\",X{r}/SUMIFS(D_QREC,{PER}))"
    d[f"Z{r}"] = f"=IF({chave}<1,\"\",INDEX(CALC!$F$5:$F$5000,{lin}))"
    d[f"X{r}"].font, d[f"X{r}"].number_format = fnt(9, True), "#,##0"
    d[f"Y{r}"].font, d[f"Y{r}"].number_format = fnt(9, c=INK2), "0.0%"
    d[f"Z{r}"].font, d[f"Z{r}"].number_format = fnt(9, c=INK2), "#,##0"
    for c in range(16, 26):
        d.cell(r, c).border = Border(bottom=Side(style="thin", color=BG))

# Pontos de atenção (faixa C52:Z56)
caixa(52, 3, 56, 26)
mesclar("C52:N52", "PONTOS DE ATENÇÃO", fnt(12, True, TITULO, t=True))
d.row_dimensions[52].height = 22
ALERTAS = [
    ("SEM DESTINO", f'=COUNTIFS(D_DEST,"",D_CD,"<>",{PER})'),
    ("DESCARTE → VENDAS", f'=COUNTIFS(D_COND,"DESCARTE",D_DEST,"VENDAS",{PER})'),
    ("DIVERGENTES SEM MOTIVO",
     '=SUMPRODUCT(ISNUMBER(D_QNF)*ISNUMBER(D_QREC)*(D_QNF<>D_QREC)*(D_DIV="")*(D_DATA>=INI)*(D_DATA<=FIM))'),
    ("SEM QTD NF", f'=COUNTIFS(D_QNF,"",D_CD,"<>",{PER})'),
    ("VALIDADE FORA DO PADRÃO",
     "=SUMPRODUCT(ISNUMBER(D_VAL)*ISNUMBER(D_DATA)*((D_VAL<D_DATA-730)+(D_VAL>D_DATA+1825)>0)*(D_DATA>=INI)*(D_DATA<=FIM))"),
    ("PRODUTO NÃO CADASTRADO", f'=COUNTIFS(D_DESC,"NÃO CADASTRADO",{PER})'),
]
for k, (t, f) in enumerate(ALERTAS):
    c1 = 3 + 4 * k
    L1, L2_ = get_column_letter(c1), get_column_letter(c1 + 3)
    mesclar(f"{L1}53:{L2_}53", t, fnt(8, True, INK2), al="center")
    v = mesclar(f"{L1}54:{L2_}55", f, fnt(20, True, INK2, t=True), al="center", fmt="#,##0")
    d.conditional_formatting.add(f"{L1}54", FormulaRule(formula=[f"${L1}$54>0"], font=Font(color=PRINC, bold=True)))
d.row_dimensions[56].height = 8

d.print_area = "B1:AA57"
d.page_setup.orientation = "landscape"
d.page_setup.fitToWidth, d.page_setup.fitToHeight = 1, 1
d.sheet_properties.pageSetUpPr.fitToPage = True
d.sheet_properties.tabColor = PRINC
d.protection.sheet = True
d.protection.formatColumns = False
d.protection.formatRows = False
d["J2"].protection = Protection(locked=False)
d["L2"].protection = Protection(locked=False)

# data inicial padrão = primeiro dia com lançamento (deixa editável)
import datetime as _dt
d["J2"] = _dt.datetime(2026, 6, 1)

# ordem das abas
logwb = openpyxl.Workbook()
logwb.remove(logwb.active)
for n in ["LOG_CORRECOES", "PENDENCIAS"]:
    dst = logwb.create_sheet(n)
    for row in wb[n].iter_rows(values_only=True):
        dst.append(list(row))
    for c in range(1, dst.max_column + 1):
        dst.cell(1, c).font, dst.cell(1, c).fill = fnt(10, True, "FFFFFF"), fill(PRINC)
        dst.column_dimensions[get_column_letter(c)].width = [10, 24, 48, 48, 26][c - 1] if n == "LOG_CORRECOES" else [30, 90, 50][c - 1]
    dst.freeze_panes = "A2"
    del wb[n]
logwb.save(SAI.replace(".xlsx", "_log.xlsx"))
ordem = ["DASHBOARD", "DEVOLUÇÃO", "LISTAS", "Produtos", "CALC"]
wb._sheets = [wb[n] for n in ordem]
for n in ["LISTAS", "Produtos", "CALC"]:
    wb[n].sheet_state = "hidden"
wb.active = 0
wb.calculation.fullCalcOnLoad = True
wb.save(SAI)

print("linhas", len(linhas), "ultima", ultima, "correções", len(log))
print(Counter(x[4] for x in log))
print("clientes unificados", len(canon), "candidatos", len(candidatos))

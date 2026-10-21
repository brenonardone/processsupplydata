#!/usr/bin/env python3
"""
VISTORIA -- varre uma pasta de planilhas e gera um relatorio de saude de cada uma.

Para cada planilha (.xlsx/.xlsm; .xlsb e .csv entram so com data e tamanho):
  - quando foi atualizada (data do arquivo, ultimo a salvar e a data mais recente lancada nas abas)
  - o que esta errado: erros de formula (#REF!, #N/A...), datas invalidas (ex.: ano 20026),
    colunas vazias, cabecalho repetido, linhas duplicadas, texto no meio de coluna numerica
  - possiveis bugs: formulas com #REF!, nomes definidos quebrados, links externos,
    formulas arrastadas alem dos lancamentos, linhas formatadas sobrando no fim
  - sugestoes de layout: cabecalho na linha 1, congelar painel, formatar como Tabela,
    evitar celulas mescladas, trocar A:A por referencia de Tabela, validacao de dados

Saida (nunca grava na pasta das planilhas):
  vistoria_AAAAMMDD_HHMM.html  arquivo unico, abre offline
  vistoria_AAAAMMDD_HHMM.xlsx  abas Resumo, Problemas, Sugestoes, Colunas

Uso:
  python vistoria.py --pasta "C:\\...\\Controle Geral"
  python vistoria.py --pasta "C:\\...\\Controle Geral" --saida "C:\\Relatorios" --dias 2
"""
from __future__ import annotations

import argparse
import html
import re
import sys
import zipfile
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from pathlib import Path, PurePosixPath

EXTENSOES = {".xlsx", ".xlsm", ".xlsb", ".csv"}
ERROS = ("#REF!", "#N/A", "#VALUE!", "#DIV/0!", "#NAME?", "#NUM!", "#NULL!", "#SPILL!", "#CALC!")
PALAVRAS_DATA = ("DATA", "DT", "VENC", "VALIDADE", "FABRIC", "EMISSAO")   # inicio de palavra do cabecalho
PALAVRAS_LANCAMENTO = ("DATA", "DT", "EMISSAO")      # datas de lancamento (nao validade/fabricacao)
PALAVRAS_QTD = ("QTD", "QTDA", "QTDE", "QUANT", "TOTAL", "VALOR", "VLR", "R", "PESO", "SALDO", "DIF", "PRECO", "CUSTO",
                "VOLUME", "UNID", "CAIXAS", "PALETES")   # colunas que entram em soma
LINHAS_CABECALHO = 20       # o cabecalho e procurado nas 20 primeiras linhas
MIN_LINHAS_TABELA = 50      # abaixo disso nao sugere Tabela/filtro
SOBRA_LINHAS = 1000         # linhas formatadas vazias no fim acima disso viram aviso
AMOSTRAS = 3                # exemplos citados por problema

ERRO, ATENCAO, SUGESTAO = "Erro", "Atenção", "Sugestão"


# --------------------------------------------------------------------------- estrutura
@dataclass
class Achado:
    arquivo: str
    aba: str
    nivel: str          # Erro | Atenção | Sugestão
    tipo: str
    detalhe: str
    qtd: int = 0


@dataclass
class Aba:
    nome: str
    oculta: bool = False
    linha_cab: int | None = None
    colunas: int = 0
    linhas_valor: int = 0          # linhas com algum valor abaixo do cabecalho
    registros: int = 0             # linhas com uma das 2 primeiras colunas preenchida
    ultima_linha: int = 0
    dim_linhas: int = 0            # ultima linha que o Excel considera usada
    ultima_data: date | None = None
    col_data: str = ""
    duplicadas: int = 0
    formulas: int = 0
    perfil: list = field(default_factory=list)   # por coluna


@dataclass
class Planilha:
    arquivo: str
    tamanho_kb: int
    modificado: datetime
    salvo_por: str = ""
    salvo_em: datetime | None = None
    abas: list = field(default_factory=list)
    lida: bool = True
    obs: str = ""


# --------------------------------------------------------------------------- utilidades
def _txt(v) -> str:
    return re.sub(r"\s+", " ", str(v)).strip() if v is not None else ""


def _norm(t: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Z0-9]+", " ", t.upper()).strip()


def _tipo(v) -> str:
    if v is None or (isinstance(v, str) and not v.strip()):
        return ""
    if isinstance(v, bool):
        return "bool"
    if isinstance(v, (datetime, date)):
        return "data"
    if isinstance(v, time):
        return "hora"
    if isinstance(v, (int, float)):
        return "num"
    s = str(v).strip()
    return "erro" if s in ERROS else "texto"


RE_DATA_TXT = re.compile(r"^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d+)\s*$")


def _data_invalida(v, hoje: date) -> str | None:
    """Motivo, se o valor parece uma data mas nao e valida."""
    if isinstance(v, (datetime, date)):
        a = v.year
        if a < 2000 or a > hoje.year + 10:
            return f"ano {a}"
        return None
    if isinstance(v, str):
        m = RE_DATA_TXT.match(v)
        if m:
            d, mth, a = m.groups()
            if len(a) not in (2, 4):
                return f"ano com {len(a)} dígitos ('{v.strip()}')"
            if len(a) == 4 and not 2000 <= int(a) <= hoje.year + 10:
                return f"ano {a} ('{v.strip()}')"
            try:
                date(int(a) + (2000 if len(a) == 2 else 0), int(mth), int(d))
            except ValueError:
                return f"data inexistente ('{v.strip()}')"
            return f"data digitada como texto ('{v.strip()}')"
    return None


def _letra(i: int) -> str:
    s = ""
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


# --------------------------------------------------------------------------- leitura do XML
def _varrer(fp, padroes: dict, bloco=8 << 20, sobra=8192) -> dict:
    """Conta ocorrencias de regex num XML grande, em blocos (sem carregar tudo)."""
    cont = {k: 0 for k in padroes}
    resto = ""
    while True:
        pedaco = fp.read(bloco)
        fim = not pedaco
        texto = resto + (pedaco.decode("utf-8", "ignore") if pedaco else "")
        limite = len(texto) if fim else max(0, len(texto) - sobra)
        for k, rx in padroes.items():
            cont[k] += sum(1 for m in rx.finditer(texto) if m.start() < limite)
        if fim:
            return cont
        resto = texto[limite:]


PADROES_ABA = {
    "formulas": re.compile(r"<f[ >]"),
    "f_ref": re.compile(r"<f[^>]*>[^<]*#REF![^<]*</f>"),
    "f_coluna_inteira": re.compile(r"<f[^>]*>[^<]*(?<![A-Z0-9$])\$?[A-Z]{1,3}:\$?[A-Z]{1,3}(?![0-9(])[^<]*</f>"),
    "mescladas": re.compile(r"<mergeCell "),
    "filtro": re.compile(r"<autoFilter "),
    "congelado": re.compile(r'state="frozen"'),
    "tabelas": re.compile(r"<tablePart "),
    "formatacao_cond": re.compile(r"<cfRule "),
    "validacao": re.compile(r"<dataValidation "),
}
RE_DIM = re.compile(rb'<dimension ref="[A-Z]+\d+:?[A-Z]*(\d*)"')


def estrutura(arq: Path) -> tuple[dict, dict]:
    """(por aba: contagens do XML, geral: links externos, VBA, nomes quebrados, salvo por/em)."""
    geral = {"links_externos": 0, "vba": False, "nomes_ref": [], "salvo_por": "", "salvo_em": None}
    abas = {}
    with zipfile.ZipFile(arq) as z:
        nomes = set(z.namelist())
        geral["links_externos"] = sum(1 for n in nomes if n.startswith("xl/externalLinks/externalLink"))
        geral["vba"] = "xl/vbaProject.bin" in nomes
        if "docProps/core.xml" in nomes:
            core = z.read("docProps/core.xml").decode("utf-8", "ignore")
            m = re.search(r"<cp:lastModifiedBy>([^<]*)<", core)
            geral["salvo_por"] = html.unescape(m.group(1)) if m else ""
            m = re.search(r"<dcterms:modified[^>]*>([^<]+)<", core)
            if m:
                try:
                    geral["salvo_em"] = datetime.fromisoformat(m.group(1).replace("Z", "+00:00")).replace(tzinfo=None)
                except ValueError:
                    pass
        wb = z.read("xl/workbook.xml").decode("utf-8", "ignore")
        rels = z.read("xl/_rels/workbook.xml.rels").decode("utf-8", "ignore")
        alvo = {m.group(1): m.group(2) for m in re.finditer(r'<Relationship [^>]*?Id="([^"]+)"[^>]*?Target="([^"]+)"', rels)}
        alvo.update({m.group(2): m.group(1) for m in re.finditer(r'<Relationship [^>]*?Target="([^"]+)"[^>]*?Id="([^"]+)"', rels)})
        for m in re.finditer(r"<definedName ([^>]*)>([^<]*)</definedName>", wb):
            if "#REF!" in m.group(2):
                n = re.search(r'name="([^"]+)"', m.group(1))
                if n and not n.group(1).startswith("_xl"):
                    geral["nomes_ref"].append(html.unescape(n.group(1)))
        for m in re.finditer(r"<sheet ([^>]*)/>", wb):
            at = dict(re.findall(r'([\w:]+)="([^"]*)"', m.group(1)))
            nome = html.unescape(at.get("name", ""))
            t = alvo.get(at.get("r:id", ""), "")
            caminho = t.lstrip("/") if t.startswith("/") else str(PurePosixPath("xl") / t)
            info = {"oculta": at.get("state", "visible") != "visible", "dim_linhas": 0}
            if caminho in nomes:
                with z.open(caminho) as fp:
                    m2 = RE_DIM.search(fp.read(4096))
                    info["dim_linhas"] = int(m2.group(1)) if m2 and m2.group(1) else 0
                with z.open(caminho) as fp:
                    info.update(_varrer(fp, PADROES_ABA))
            abas[nome] = info
    return abas, geral


# --------------------------------------------------------------------------- leitura dos valores
def ler_aba(ws, hoje: date) -> Aba:
    """Perfil de uma aba lendo os valores (data_only: o que a formula mostrou no ultimo calculo)."""
    a = Aba(ws.title)
    try:
        ws.reset_dimensions()
    except Exception:  # noqa: BLE001
        pass
    linhas = ws.iter_rows(values_only=True)
    topo = []
    for row in linhas:
        topo.append(row)
        if len(topo) >= LINHAS_CABECALHO:
            break
    if not topo:
        return a
    pontos = [sum(1 for v in (r or ()) if isinstance(v, str) and v.strip()) for r in topo]
    if max(pontos) == 0:
        return a
    i_cab = pontos.index(max(pontos))
    a.linha_cab = i_cab + 1
    cab = [_txt(v) for v in topo[i_cab]]
    while cab and not cab[-1]:
        cab.pop()
    n = len(cab)
    a.colunas = n
    tipos = [Counter() for _ in range(n)]
    erros = [Counter() for _ in range(n)]
    datas_ruins = [[] for _ in range(n)]
    max_data = [None] * n
    sem_cab = Counter()
    vistos = Counter()
    nlin = a.linha_cab

    def processa(row):
        nonlocal nlin
        nlin += 1
        if not row or all(_tipo(v) == "" for v in row):
            return
        a.linhas_valor += 1
        a.ultima_linha = nlin
        vals = list(row[:n]) + [None] * max(0, n - len(row))
        for j in range(n, len(row)):
            if _tipo(row[j]):
                sem_cab[j] += 1
        if _tipo(vals[0]) or (n > 1 and _tipo(vals[1])):
            a.registros += 1
            vistos[tuple(vals)] += 1
        for j, v in enumerate(vals):
            t = _tipo(v)
            if not t:
                continue
            tipos[j][t] += 1
            if t == "erro":
                erros[j][str(v).strip()] += 1
            motivo = _data_invalida(v, hoje)
            if motivo and (t == "data" or "texto" in motivo or "dígitos" in motivo or "inexistente" in motivo):
                datas_ruins[j].append((nlin, motivo))
            if t == "data":
                d = v.date() if isinstance(v, datetime) else v
                if 2000 <= d.year <= hoje.year + 1 and d <= hoje + timedelta(days=1):
                    if max_data[j] is None or d > max_data[j]:
                        max_data[j] = d

    for row in topo[i_cab + 1:]:
        processa(row)
    for row in linhas:
        processa(row)

    a.duplicadas = sum(c - 1 for c in vistos.values() if c > 1)
    for j in range(n):
        nome = cab[j] or f"(sem nome) {_letra(j)}"
        e_data = any(w.startswith(k) for w in _norm(cab[j]).split() for k in PALAVRAS_DATA) or tipos[j]["data"] > 0.5 * sum(tipos[j].values())
        a.perfil.append({
            "col": _letra(j), "nome": nome, "preenchidas": sum(tipos[j].values()), "tipos": dict(tipos[j]),
            "erros": dict(erros[j]), "datas_ruins": datas_ruins[j] if e_data else [],
            "e_data": e_data, "max_data": max_data[j], "cab_vazio": not cab[j],
        })
    a.perfil.extend({"col": _letra(j), "nome": f"(sem cabeçalho) {_letra(j)}", "preenchidas": q, "tipos": {},
                     "erros": {}, "datas_ruins": [], "e_data": False, "max_data": None, "cab_vazio": True,
                     "fora_cab": True} for j, q in sorted(sem_cab.items()))
    # data mais recente da aba: coluna de data com mais preenchimento
    cands = [p for p in a.perfil if p["max_data"] and p["e_data"]]
    if cands:
        lanc = lambda p: any(w.startswith(k) for w in _norm(p["nome"]).split() for k in PALAVRAS_LANCAMENTO)  # noqa: E731
        p = max(cands, key=lambda p: (lanc(p), p["preenchidas"]))
        a.ultima_data, a.col_data = p["max_data"], f"{p['col']} {p['nome']}"
    return a


# --------------------------------------------------------------------------- regras
def avaliar(pl: Planilha, xml_abas: dict, geral: dict, achados: list, hoje: datetime, dias: int) -> None:
    f = pl.arquivo
    idade = (hoje - pl.modificado).total_seconds() / 86400
    if idade > dias:
        achados.append(Achado(f, "", ATENCAO, "Desatualizada",
                              f"Arquivo não é salvo há {idade:.0f} dias (última gravação {pl.modificado:%d/%m/%Y %H:%M})."))
    if geral["links_externos"]:
        achados.append(Achado(f, "", ATENCAO, "Link externo",
                              f"{geral['links_externos']} vínculo(s) com outras pastas de trabalho: se o arquivo de origem "
                              "mudar de lugar, as fórmulas quebram.", geral["links_externos"]))
    if geral["nomes_ref"]:
        achados.append(Achado(f, "", ERRO, "Nome definido quebrado",
                              f"Nomes com #REF!: {', '.join(geral['nomes_ref'][:5])}.", len(geral["nomes_ref"])))
    for a in pl.abas:
        x = xml_abas.get(a.nome, {})
        ab = a.nome
        if a.linha_cab is None:
            if a.oculta:
                continue
            achados.append(Achado(f, ab, SUGESTAO, "Aba sem tabela",
                                  "Não achei cabeçalho nas 20 primeiras linhas (aba vazia, painel ou capa)."))
            continue
        # ---- erros e bugs
        if x.get("f_ref"):
            achados.append(Achado(f, ab, ERRO, "Fórmula com #REF!",
                                  f"{x['f_ref']} fórmula(s) apontam para célula ou aba apagada.", x["f_ref"]))
        for p in a.perfil:
            for cod, q in p["erros"].items():
                nivel = ATENCAO if cod == "#N/A" else ERRO
                achados.append(Achado(f, ab, nivel, f"Valor de erro {cod}",
                                      f"Coluna {p['col']} ({p['nome']}): {q} célula(s) mostram {cod}.", q))
            if p["datas_ruins"]:
                ex = "; ".join(f"linha {l}: {m}" for l, m in p["datas_ruins"][:AMOSTRAS])
                grave = any("texto" not in m for _, m in p["datas_ruins"])
                achados.append(Achado(f, ab, ERRO if grave else ATENCAO, "Data inválida",
                                      f"Coluna {p['col']} ({p['nome']}): {len(p['datas_ruins'])} célula(s). Ex.: {ex}.",
                                      len(p["datas_ruins"])))
            t = p["tipos"]
            tot = sum(t.values())
            base = max(("num", "data", "hora"), key=lambda k: t.get(k, 0))
            texto = t.get("texto", 0) - sum(1 for _, m in p["datas_ruins"] if "('" in m)   # data em texto ja citada
            soma = any(w in PALAVRAS_QTD for w in _norm(p["nome"]).split())
            if tot >= 20 and t.get(base, 0) >= 0.8 * tot and texto > 0 and (base != "num" or soma):
                nome_base = {"num": "números", "data": "datas", "hora": "horas"}[base]
                achados.append(Achado(f, ab, ATENCAO, "Texto em coluna de " + nome_base,
                                      f"Coluna {p['col']} ({p['nome']}): {texto} célula(s) com texto onde deveria "
                                      f"haver {nome_base}; ficam fora de somas e filtros.", texto))
            if p.get("fora_cab"):
                achados.append(Achado(f, ab, ATENCAO, "Dado sem cabeçalho",
                                      f"Coluna {p['col']}: {p['preenchidas']} valor(es) à direita do cabeçalho.",
                                      p["preenchidas"]))
            elif p["cab_vazio"] and p["preenchidas"]:
                achados.append(Achado(f, ab, ATENCAO, "Coluna sem nome",
                                      f"Coluna {p['col']} tem {p['preenchidas']} valor(es) e cabeçalho vazio.",
                                      p["preenchidas"]))
            elif p["preenchidas"] == 0 and not p["cab_vazio"] and a.registros:
                achados.append(Achado(f, ab, SUGESTAO, "Coluna vazia",
                                      f"Coluna {p['col']} ({p['nome']}) não tem nenhum valor."))
        nomes = Counter(_norm(p["nome"]) for p in a.perfil if not p["cab_vazio"])
        rep = [n for n, c in nomes.items() if c > 1]
        if rep:
            achados.append(Achado(f, ab, ATENCAO, "Cabeçalho repetido",
                                  f"Nomes de coluna repetidos: {', '.join(rep[:5])}. Fórmulas e robôs podem ler a errada.",
                                  len(rep)))
        if a.duplicadas:
            achados.append(Achado(f, ab, ATENCAO, "Linhas duplicadas",
                                  f"{a.duplicadas} linha(s) idênticas a outra em todas as colunas. Confira se é "
                                  "lançamento em dobro.", a.duplicadas))
        fantasmas = a.linhas_valor - a.registros
        if fantasmas > 100 and x.get("formulas"):
            achados.append(Achado(f, ab, ATENCAO, "Fórmula arrastada sem lançamento",
                                  f"{fantasmas} linha(s) só com resultado de fórmula, sem lançamento nas colunas "
                                  f"{a.perfil[0]['col']}/{a.perfil[min(1, len(a.perfil) - 1)]['col']}. Deixa o arquivo "
                                  "pesado e pode somar zeros ou erros.", fantasmas))
        sobra = (x.get("dim_linhas") or 0) - a.ultima_linha
        if sobra > SOBRA_LINHAS:
            achados.append(Achado(f, ab, ATENCAO, "Linhas sobrando no fim",
                                  f"O Excel considera usadas até a linha {_n(x['dim_linhas'])}, mas o último dado está na "
                                  f"{_n(a.ultima_linha)}. Apagar as {_n(sobra)} linhas vazias do fim deixa o arquivo "
                                  "mais leve.", sobra))
        # ---- layout
        if a.linha_cab > 1:
            achados.append(Achado(f, ab, SUGESTAO, "Cabeçalho fora da linha 1",
                                  f"O cabeçalho está na linha {a.linha_cab}. Na linha 1, robôs, filtros e Power Query "
                                  "leem sem ajuste."))
        if a.registros >= MIN_LINHAS_TABELA and not x.get("congelado"):
            achados.append(Achado(f, ab, SUGESTAO, "Congelar cabeçalho",
                                  "Exibir > Congelar Painéis > Congelar Linha Superior, para o cabeçalho não sumir."))
        if a.registros >= MIN_LINHAS_TABELA and not x.get("tabelas"):
            achados.append(Achado(f, ab, SUGESTAO, "Formatar como Tabela",
                                  "Selecione a base e use Ctrl+T: fórmulas e formatação crescem sozinhas com os "
                                  "lançamentos e o filtro fica fixo." + ("" if x.get("filtro") else " Hoje não tem nem filtro.")))
        if x.get("mescladas"):
            achados.append(Achado(f, ab, SUGESTAO, "Células mescladas",
                                  f"{x['mescladas']} mesclagem(ns). Em base de dados, mesclar atrapalha filtro, cópia e "
                                  "leitura por robô; use 'Centralizar na seleção'.", x["mescladas"]))
        if x.get("f_coluna_inteira", 0) > 500:
            achados.append(Achado(f, ab, SUGESTAO, "Fórmula com coluna inteira",
                                  f"{_n(x['f_coluna_inteira'])} fórmulas usam coluna inteira (ex.: A:A). Com Tabela, a "
                                  "referência estruturada calcula só o que tem dado.",
                                  x["f_coluna_inteira"]))
        if x.get("formatacao_cond", 0) > 50:
            achados.append(Achado(f, ab, SUGESTAO, "Formatação condicional demais",
                                  f"{x['formatacao_cond']} regras (normalmente vêm de copiar e colar). Junte em poucas "
                                  "regras aplicadas à coluna inteira da Tabela.", x["formatacao_cond"]))
        if any(p["datas_ruins"] for p in a.perfil) and not x.get("validacao"):
            achados.append(Achado(f, ab, SUGESTAO, "Validação de dados",
                                  "Use Dados > Validação de Dados > Data nas colunas de data para impedir datas "
                                  "digitadas erradas."))


# --------------------------------------------------------------------------- vistoria
def vistoriar(arq: Path, hoje: datetime, dias: int, achados: list) -> Planilha:
    st = arq.stat()
    pl = Planilha(arq.name, round(st.st_size / 1024), datetime.fromtimestamp(st.st_mtime))
    if arq.suffix.lower() not in (".xlsx", ".xlsm"):
        pl.lida, pl.obs = False, f"{arq.suffix} entra só com data e tamanho"
        avaliar(pl, {}, {"links_externos": 0, "nomes_ref": []}, achados, hoje, dias)
        return pl
    try:
        xml_abas, geral = estrutura(arq)
        pl.salvo_por, pl.salvo_em = geral["salvo_por"], geral["salvo_em"]
        from openpyxl import load_workbook
        wb = load_workbook(arq, read_only=True, data_only=True)
        try:
            for ws in wb.worksheets:
                a = ler_aba(ws, hoje.date())
                x = xml_abas.get(ws.title, {})
                a.oculta, a.dim_linhas, a.formulas = x.get("oculta", False), x.get("dim_linhas", 0), x.get("formulas", 0)
                pl.abas.append(a)
        finally:
            wb.close()
        avaliar(pl, xml_abas, geral, achados, hoje, dias)
    except PermissionError:
        pl.lida, pl.obs = False, "arquivo aberto/travado por outra pessoa: feche e rode de novo"
        achados.append(Achado(pl.arquivo, "", ERRO, "Não lida", pl.obs))
    except Exception as e:  # noqa: BLE001 -- uma planilha com problema nao derruba o relatorio
        pl.lida, pl.obs = False, f"não consegui abrir ({type(e).__name__}: {e})"
        achados.append(Achado(pl.arquivo, "", ERRO, "Não lida", pl.obs))
    return pl


def status(pl: Planilha, achados: list) -> str:
    niveis = {a.nivel for a in achados if a.arquivo == pl.arquivo}
    return ERRO if ERRO in niveis else ATENCAO if ATENCAO in niveis else "OK"


# --------------------------------------------------------------------------- saidas
def _d(v, fmt="%d/%m/%Y %H:%M"):
    return v.strftime(fmt) if v else "—"


def _n(v):
    return f"{v:,}".replace(",", ".")


def salvar_excel(planilhas, achados, destino: Path) -> None:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    wb = Workbook()
    ws = wb.active
    ws.title = "Resumo"
    ws.append(["Planilha", "Status", "Modificada em", "Salva por", "Abas", "Registros", "Dado mais recente",
               "Coluna da data", "Erros", "Atenções", "Sugestões", "Tamanho (KB)", "Obs."])
    for pl in planilhas:
        c = Counter(a.nivel for a in achados if a.arquivo == pl.arquivo)
        rec = max((a.ultima_data for a in pl.abas if a.ultima_data), default=None)
        aba_rec = next((a for a in pl.abas if a.ultima_data == rec), None) if rec else None
        ws.append([pl.arquivo, status(pl, achados), pl.modificado, pl.salvo_por, len(pl.abas),
                   sum(a.registros for a in pl.abas), rec,
                   f"{aba_rec.nome} › {aba_rec.col_data}" if aba_rec else "", c[ERRO], c[ATENCAO], c[SUGESTAO],
                   pl.tamanho_kb, pl.obs])
    for r in ws.iter_rows(min_row=2):
        r[2].number_format = "dd/mm/yyyy hh:mm"
        r[6].number_format = "dd/mm/yyyy"
    for nome, niveis in (("Problemas", (ERRO, ATENCAO)), ("Sugestões", (SUGESTAO,))):
        w = wb.create_sheet(nome)
        w.append(["Planilha", "Aba", "Nível", "Tipo", "Detalhe", "Qtd."])
        for a in achados:
            if a.nivel in niveis:
                w.append([a.arquivo, a.aba, a.nivel, a.tipo, a.detalhe, a.qtd or None])
    w = wb.create_sheet("Colunas")
    w.append(["Planilha", "Aba", "Linha do cabeçalho", "Coluna", "Nome", "Preenchidas", "Números", "Textos", "Datas",
              "Horas", "Erros", "Datas inválidas", "Data mais recente"])
    for pl in planilhas:
        for a in pl.abas:
            for p in a.perfil:
                t = p["tipos"]
                w.append([pl.arquivo, a.nome, a.linha_cab, p["col"], p["nome"], p["preenchidas"], t.get("num", 0),
                          t.get("texto", 0), t.get("data", 0), t.get("hora", 0), sum(p["erros"].values()),
                          len(p["datas_ruins"]), p["max_data"]])
    cor = PatternFill("solid", fgColor="1F2937")
    for w in wb.worksheets:
        for c in w[1]:
            c.font, c.fill = Font(bold=True, color="FFFFFF"), cor
        w.freeze_panes = "A2"
        w.auto_filter.ref = w.dimensions
        for col in w.columns:
            larg = max(len(str(c.value or "")) for c in list(col)[:300])
            w.column_dimensions[col[0].column_letter].width = max(9, min(70, larg + 2))
    wb.save(destino)


CSS = """
:root{--bg:#f6f7f9;--card:#fff;--tx:#14171c;--mut:#5b6472;--ln:#e3e6eb;--err:#c0262d;--att:#b26a00;--sug:#2a62c9;--ok:#1d7a46}
@media (prefers-color-scheme:dark){:root{--bg:#0f1216;--card:#171b21;--tx:#e8ebf0;--mut:#98a2b3;--ln:#2a313b;--err:#ff6b6b;--att:#f0b44c;--sug:#7aa7ff;--ok:#4cc38a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:14px/1.45 system-ui,Segoe UI,Roboto,sans-serif}
main{max-width:1180px;margin:0 auto;padding:24px 16px 60px}h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:28px 0 10px}
.mut{color:var(--mut)}.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:18px 0}
.k{background:var(--card);border:1px solid var(--ln);border-radius:10px;padding:12px 14px}.k b{display:block;font-size:24px}
.wrap{overflow-x:auto;background:var(--card);border:1px solid var(--ln);border-radius:10px}
table{border-collapse:collapse;width:100%}th,td{padding:7px 10px;border-bottom:1px solid var(--ln);text-align:left;vertical-align:top}
th{font-size:12px;text-transform:uppercase;letter-spacing:.03em;color:var(--mut);background:var(--card);position:sticky;top:0}
td.n{text-align:right;font-variant-numeric:tabular-nums}.tag{font-size:12px;font-weight:600;padding:2px 8px;border-radius:99px;white-space:nowrap;border:1px solid}
.Erro{color:var(--err)}.Atenção{color:var(--att)}.Sugestão{color:var(--sug)}.OK{color:var(--ok)}
details{background:var(--card);border:1px solid var(--ln);border-radius:10px;margin:10px 0}summary{cursor:pointer;padding:12px 14px;font-weight:600}
details .wrap{border:0;border-top:1px solid var(--ln);border-radius:0}.f{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
.f button{background:var(--card);color:var(--tx);border:1px solid var(--ln);border-radius:99px;padding:5px 12px;cursor:pointer}
.f button.on{border-color:var(--tx)}
"""


def salvar_html(planilhas, achados, destino: Path, pasta: Path, hoje: datetime, dias: int) -> None:
    e = html.escape
    c = Counter(a.nivel for a in achados)
    st = Counter(status(pl, achados) for pl in planilhas)
    linhas = []
    for pl in sorted(planilhas, key=lambda p: ("Erro", "Atenção", "OK").index(status(p, achados))):
        s = status(pl, achados)
        rec = max((a.ultima_data for a in pl.abas if a.ultima_data), default=None)
        cc = Counter(a.nivel for a in achados if a.arquivo == pl.arquivo)
        idade = (hoje - pl.modificado).total_seconds() / 3600
        idade_txt = f"{idade:.0f} h" if idade < 48 else f"{idade / 24:.0f} dias"
        linhas.append(
            f"<tr><td>{e(pl.arquivo)}</td><td><span class='tag {s}'>{s}</span></td>"
            f"<td>{_d(pl.modificado)}<br><span class='mut'>há {idade_txt}"
            f"{' · ' + e(pl.salvo_por) if pl.salvo_por else ''}</span></td><td>{_d(rec, '%d/%m/%Y')}</td>"
            f"<td class='n'>{_n(sum(a.registros for a in pl.abas))}</td><td class='n Erro'>{cc[ERRO]}</td>"
            f"<td class='n Atenção'>{cc[ATENCAO]}</td><td class='n Sugestão'>{cc[SUGESTAO]}</td></tr>")
    blocos = []
    for pl in planilhas:
        meus = [a for a in achados if a.arquivo == pl.arquivo]
        abas = "".join(
            f"<tr><td>{e(a.nome)}{' <span class=mut>(oculta)</span>' if a.oculta else ''}</td><td class='n'>{a.linha_cab or '—'}</td>"
            f"<td class='n'>{a.colunas}</td><td class='n'>{_n(a.registros)}</td><td class='n'>{_n(a.formulas)}</td>"
            f"<td>{_d(a.ultima_data, '%d/%m/%Y')}<br><span class='mut'>{e(a.col_data)}</span></td></tr>" for a in pl.abas)
        ach = "".join(
            f"<tr data-n='{a.nivel}'><td><span class='tag {a.nivel}'>{a.nivel}</span></td><td>{e(a.aba) or '—'}</td>"
            f"<td><b>{e(a.tipo)}</b><br>{e(a.detalhe)}</td></tr>" for a in meus) or \
            "<tr><td colspan=3 class='mut'>Nada a apontar.</td></tr>"
        s = status(pl, achados)
        blocos.append(
            f"<details{' open' if s == ERRO else ''}><summary><span class='tag {s}'>{s}</span> {e(pl.arquivo)} "
            f"<span class='mut'>· {_n(pl.tamanho_kb)} KB{' · ' + e(pl.obs) if pl.obs else ''}</span></summary>"
            f"<div class='wrap'><table><tr><th>Aba</th><th>Cabeçalho na linha</th><th>Colunas</th><th>Registros</th>"
            f"<th>Fórmulas</th><th>Dado mais recente</th></tr>{abas}</table></div>"
            f"<div class='wrap'><table><tr><th>Nível</th><th>Aba</th><th>O que foi encontrado</th></tr>{ach}</table></div>"
            f"</details>")
    pagina = f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Vistoria de Planilhas</title><style>{CSS}</style></head>
<body><main><h1>Vistoria de planilhas</h1>
<div class="mut">{e(str(pasta))} · gerado em {hoje:%d/%m/%Y %H:%M} · desatualizada = sem gravação há mais de {dias} dia(s)</div>
<div class="kpis"><div class="k"><span class="mut">Planilhas</span><b>{len(planilhas)}</b></div>
<div class="k"><span class="mut">Com erro</span><b class="Erro">{st[ERRO]}</b></div>
<div class="k"><span class="mut">Com atenção</span><b class="Atenção">{st[ATENCAO]}</b></div>
<div class="k"><span class="mut">OK</span><b class="OK">{st['OK']}</b></div>
<div class="k"><span class="mut">Sugestões de layout</span><b class="Sugestão">{c[SUGESTAO]}</b></div></div>
<h2>Resumo</h2><div class="wrap"><table><tr><th>Planilha</th><th>Status</th><th>Atualizada (arquivo)</th>
<th>Dado mais recente</th><th>Registros</th><th>Erros</th><th>Atenções</th><th>Sugestões</th></tr>{''.join(linhas)}</table></div>
<h2>Detalhe por planilha</h2><div class="f"><button class="on" data-f="">Tudo</button><button data-f="Erro">Erros</button>
<button data-f="Atenção">Atenções</button><button data-f="Sugestão">Sugestões</button></div>{''.join(blocos)}
<p class="mut">Erro = dado errado ou fórmula quebrada. Atenção = pode distorcer número ou robô. Sugestão = layout.
"Dado mais recente" é a maior data lançada (até amanhã) na coluna de data mais preenchida de cada aba. As planilhas só foram lidas.</p>
</main><script>
document.querySelectorAll('.f button').forEach(b=>b.onclick=()=>{{document.querySelectorAll('.f button').forEach(x=>x.classList.toggle('on',x===b));
const f=b.dataset.f;document.querySelectorAll('tr[data-n]').forEach(r=>r.style.display=!f||r.dataset.n===f?'':'none');
if(f)document.querySelectorAll('details').forEach(d=>d.open=!!d.querySelector('tr[data-n="'+f+'"]'));}});
</script></body></html>"""
    destino.write_text(pagina, encoding="utf-8")


# --------------------------------------------------------------------------- main
def main() -> int:
    ap = argparse.ArgumentParser(description="Vistoria: saúde das planilhas de uma pasta")
    ap.add_argument("--pasta", required=True, help="pasta com as planilhas (só leitura)")
    ap.add_argument("--saida", help="onde salvar o relatório (padrão: Documentos\\Relatorios\\Vistoria)")
    ap.add_argument("--dias", type=float, default=2, help="sem gravação há mais que isso = desatualizada (padrão 2)")
    ap.add_argument("--nao-abrir", action="store_true", help="não abre o relatório no navegador")
    args = ap.parse_args()

    pasta = Path(args.pasta.strip('"')).expanduser().resolve()
    if not pasta.is_dir():
        print(f"Pasta não encontrada: {pasta}")
        return 2
    saida = Path(args.saida.strip('"')).expanduser().resolve() if args.saida else \
        Path.home() / "Documents" / "Relatorios" / "Vistoria"
    if saida == pasta:
        print("A saída não pode ser a mesma pasta das planilhas.")
        return 2
    saida.mkdir(parents=True, exist_ok=True)

    arquivos = sorted(p for p in pasta.iterdir()
                      if p.is_file() and p.suffix.lower() in EXTENSOES and not p.name.startswith("~$"))
    if not arquivos:
        print(f"Nenhuma planilha em {pasta}")
        return 1
    hoje = datetime.now()
    achados, planilhas = [], []
    for i, arq in enumerate(arquivos, 1):
        print(f"[{i}/{len(arquivos)}] {arq.name} ...", flush=True)
        planilhas.append(vistoriar(arq, hoje, args.dias, achados))

    base = saida / f"vistoria_{hoje:%Y%m%d_%H%M}"
    salvar_html(planilhas, achados, base.with_suffix(".html"), pasta, hoje, args.dias)
    salvar_excel(planilhas, achados, base.with_suffix(".xlsx"))
    c = Counter(a.nivel for a in achados)
    print(f"\n{len(planilhas)} planilhas · {c[ERRO]} erros · {c[ATENCAO]} atenções · {c[SUGESTAO]} sugestões")
    print(f"Relatório: {base.with_suffix('.html')}\n           {base.with_suffix('.xlsx')}")
    if not args.nao_abrir and sys.platform.startswith("win"):
        import os
        os.startfile(base.with_suffix(".html"))  # noqa: S606
    return 0


if __name__ == "__main__":
    sys.exit(main())

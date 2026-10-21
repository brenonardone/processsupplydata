#!/usr/bin/env python3
"""
Robô de KPIs — Filial GLP (Integralmedica)

Lê as planilhas operacionais (somente leitura), calcula os KPIs do catálogo
saida/kpis/kpis_combinacoes_colunas.md e gera:
  - relatorio_kpis_AAAAMMDD_HHMM.xlsx  (Resumo, tabelas, Validação, Inconsistências)
  - relatorio_kpis_AAAAMMDD_HHMM.html  (arquivo único, offline, temas Clean/Future)

Uso:
  python3 robo_kpis.py                                  # tudo, pastas padrão
  python3 robo_kpis.py --inicio 2026-09-01 --fim 2026-09-30
  python3 robo_kpis.py --entrada /caminho/planilhas --saida /caminho/relatorios

Regras: nunca grava nas planilhas de entrada; não preenche dado faltante;
toda limpeza aplicada é contada e listada na aba Inconsistências.
"""
from __future__ import annotations

import argparse
import html
import re
import sys
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

import pandas as pd

AQUI = Path(__file__).resolve().parent
ENTRADA_PADRAO = AQUI.parents[2]                 # /mnt/project-files
SAIDA_PADRAO = AQUI.parent / "relatorios"         # saida/kpis/relatorios

ARQ = {
    "transf": "TRANSF. EG-GLP 2026.xlsx",
    "armaz": "armazenagem_.xlsx",
    "mov": "movimentações.xlsx",
    "receb": "recebimento_terceiros.xlsx",
    "entrada": "controle_de_entrada_michele.xlsx",
    "exped": "expedição_geral.xlsx",
    "devol": "controle_devolucao.xlsx",
    "avarias": "avarias_vencidos.xlsx",
    "arm40": "arm40_unid.xlsx",
    "invent": "inventário_ciclico_rua.xlsx",
    "retencao": "retenção_vaga.xlsx",
    "ambiente": "relatório_de_condições_ambientais.xlsx",
    "mkt": "controle_estoque_marketing_oficial.xlsx",
}

# --------------------------------------------------------------------------
# Estrutura de resultado
# --------------------------------------------------------------------------
@dataclass
class Relatorio:
    kpis: list = field(default_factory=list)          # dicts: tema, kpi, valor, unidade, formula, fonte
    tabelas: dict = field(default_factory=dict)       # nome -> (tema, DataFrame)
    validacao: list = field(default_factory=list)     # dicts por fonte
    inconsist: list = field(default_factory=list)     # dicts: tema, fonte, problema, linhas

    def kpi(self, tema, nome, valor, unidade, formula, fonte):
        if valor is not None and pd.isna(valor):
            valor = None
        self.kpis.append(dict(tema=tema, kpi=nome, valor=valor, unidade=unidade, formula=formula, fonte=fonte))

    def tab(self, tema, nome, df):
        self.tabelas[nome] = (tema, df.reset_index(drop=True))

    def val(self, fonte, brutas, validas, duplicados, chave_dup, soma_col=None, soma_entrada=None, soma_usada=None):
        self.validacao.append(dict(fonte=fonte, linhas_brutas=brutas, linhas_validas=validas,
                                   descartadas=brutas - validas, duplicados=duplicados, chave_duplicidade=chave_dup,
                                   coluna_soma=soma_col or "", soma_entrada=soma_entrada, soma_usada=soma_usada,
                                   soma_confere=(None if soma_entrada is None else bool(abs((soma_entrada or 0) - (soma_usada or 0)) < 1e-6))))

    def inc(self, tema, fonte, problema, linhas):
        if linhas:
            self.inconsist.append(dict(tema=tema, fonte=fonte, problema=problema, linhas=int(linhas)))


# --------------------------------------------------------------------------
# Leitura e limpeza
# --------------------------------------------------------------------------
def ler(entrada: Path, chave: str, aba, cabecalho: str | None = None, header: int = 0) -> pd.DataFrame:
    """Lê uma aba. Se `cabecalho` for dado, procura a linha que contém esse nome de coluna."""
    caminho = entrada / ARQ[chave]
    if cabecalho is None:
        df = pd.read_excel(caminho, sheet_name=aba, header=header, engine="calamine")
    else:
        bruto = pd.read_excel(caminho, sheet_name=aba, header=None, engine="calamine")
        i = next(i for i in range(min(20, len(bruto)))
                 if cabecalho in [str(x).strip() for x in bruto.iloc[i].tolist()])
        df = bruto.iloc[i + 1:].copy()
        df.columns = [str(c).strip() for c in bruto.iloc[i]]
    df.columns = [str(c).strip() for c in df.columns]
    df = df.loc[:, [c for c in df.columns if c not in ("nan", "None") and not c.startswith("Unnamed")]]
    return df.dropna(how="all")


_RE_ANO = re.compile(r"(\d{1,2}/\d{1,2}/)200(\d{2})\b")   # 01/09/20026 -> 01/09/2026


def to_dt(s: pd.Series, conta_typo: list | None = None) -> pd.Series:
    """Converte datas mistas (datetime, 'dd/mm/aaaa, hh:mm:ss', '/  /') sem inventar valor."""
    def um(v):
        if v is None or (isinstance(v, float) and pd.isna(v)):
            return pd.NaT
        if isinstance(v, (datetime, pd.Timestamp)):
            return pd.Timestamp(v)
        t = str(v).strip()
        if not re.search(r"\d", t):
            return pd.NaT
        novo = _RE_ANO.sub(r"\g<1>20\g<2>", t)
        if novo != t and conta_typo is not None:
            conta_typo.append(t)
        return pd.to_datetime(novo.replace(",", ""), dayfirst=True, errors="coerce")
    return s.map(um)


def to_num(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s, errors="coerce")


def txt(s: pd.Series) -> pd.Series:
    """Texto padronizado: sem espaços extras, maiúsculo; '-' e vazio viram NaN."""
    t = s.astype("string").str.strip().str.upper().str.replace(r"\s+", " ", regex=True)
    return t.mask(t.isin(["", "-", "NAN", "N/A", "NONE"]))


def hora_para_td(s: pd.Series) -> pd.Series:
    return pd.to_timedelta(s.map(lambda v: str(v) if hasattr(v, "hour") else None), errors="coerce")


def no_periodo(df, col, ini, fim):
    if ini is None and fim is None:
        return df
    m = pd.Series(True, index=df.index)
    if ini is not None:
        m &= df[col] >= ini
    if fim is not None:
        m &= df[col] < fim + timedelta(days=1)
    return df[m]


def pct(a, b):
    return None if not b else a / b


def top(df, por, valor, n=10, nome_valor=None, agg="sum"):
    g = df.groupby(por, dropna=False)[valor].agg(agg).sort_values(ascending=False)
    total = g.sum()
    out = g.reset_index().rename(columns={valor: nome_valor or valor})
    out["% do total"] = out[nome_valor or valor] / total if total else None
    out["% acumulado"] = out["% do total"].cumsum()
    return out.head(n)


# --------------------------------------------------------------------------
# 1. Transferências EG -> GLP
# --------------------------------------------------------------------------
def kpis_transferencias(R: Relatorio, E: Path, ini, fim):
    T = "Transferências"
    f = ARQ["transf"]
    d = ler(E, "transf", "CONTROLE DE TRANSF. EG X GLP")
    brutas = len(d)
    d["_qtd_env"] = to_num(d["QTD. ENVIADA"])
    validas = d["CÓDIGO"].notna() & d["_qtd_env"].notna()
    R.inc(T, f + " › CONTROLE", "Linhas só com fórmula (DIF./STATUS) e sem produto — ignoradas", (~validas & d["CÓDIGO"].isna()).sum())
    R.inc(T, f + " › CONTROLE", "QTD. ENVIADA não numérica (ex.: '28/ 1008', '-') — ignorada", (d["CÓDIGO"].notna() & d["_qtd_env"].isna()).sum())
    d = d[validas].copy()
    typos = []
    d["_data"] = to_dt(d["DATA"], typos)
    R.inc(T, f + " › CONTROLE", "DATA com ano digitado errado ('20026') — lido como 2026", len(typos))
    R.inc(T, f + " › CONTROLE", "DATA vazia ou ilegível", d["_data"].isna().sum())
    d = no_periodo(d, "_data", ini, fim)
    d["_qtd_rec"] = to_num(d["QTDA RECEB."])
    d["_dif"] = d["_qtd_rec"] - d["_qtd_env"]
    d["_receb"] = to_dt(d["DATA RECEBIDA"])
    d["TURNO"] = txt(d["TURNO"])
    d["TRANSPORTADORA"] = txt(d["TRANSPORTADORA"])
    dif_planilha = to_num(d["DIF."])
    R.inc(T, f + " › CONTROLE", "Coluna DIF. diferente de (QTDA RECEB. − QTD. ENVIADA)",
          ((dif_planilha - d["_dif"]).abs() > 0.01).sum())
    dup = d.duplicated(["NFT", "CÓDIGO", "LOTE", "PALETE"]).sum()
    R.val(f + " › CONTROLE DE TRANSF. EG X GLP", brutas, len(d), int(dup), "NFT+CÓDIGO+LOTE+PALETE",
          "QTD. ENVIADA", float(d["_qtd_env"].sum()), float(d["_qtd_env"].sum()))
    R.inc(T, f + " › CONTROLE", "Paletes repetidos (mesma NFT+CÓDIGO+LOTE+PALETE)", dup)

    rec = d[d["_qtd_rec"].notna()]
    src = f + " › CONTROLE DE TRANSF. EG X GLP"
    R.kpi(T, "Paletes transferidos", len(d), "paletes", "nº linhas válidas", src)
    R.kpi(T, "NFs de transferência", d["NFT"].nunique(), "NF", "nº NFT distintas", src)
    R.kpi(T, "Quantidade enviada", d["_qtd_env"].sum(), "un", "Σ QTD. ENVIADA", src)
    R.kpi(T, "Paletes aguardando recebimento", int(d["_qtd_rec"].isna().sum()), "paletes", "linhas sem QTDA RECEB.", src)
    R.kpi(T, "Acuracidade de recebimento", pct(rec["_qtd_rec"].sum(), rec["_qtd_env"].sum()), "%",
          "Σ QTDA RECEB. ÷ Σ QTD. ENVIADA (paletes recebidos)", src)
    R.kpi(T, "Paletes com divergência", pct((rec["_dif"] != 0).sum(), len(rec)), "%", "linhas com DIF. ≠ 0 ÷ linhas recebidas", src)
    R.kpi(T, "Unidades faltantes", -rec.loc[rec["_dif"] < 0, "_dif"].sum(), "un", "Σ DIF. negativos", src)
    R.kpi(T, "Unidades sobrando", rec.loc[rec["_dif"] > 0, "_dif"].sum(), "un", "Σ DIF. positivos", src)
    # DATA RECEBIDA tem datas arrastadas no Excel (meses/anos seguidos); só vale 0 a 15 dias após a saída
    d["_lt"] = (d["_receb"] - d["_data"]).dt.days
    lt_ok = d["_lt"].between(0, 15)
    R.inc(T, f + " › CONTROLE", "DATA RECEBIDA antes da saída ou > 15 dias depois (data arrastada no Excel) — fora do lead time",
          (d["_lt"].notna() & ~lt_ok).sum())
    lt = d[lt_ok].groupby("NFT")["_lt"].max()
    R.kpi(T, "Lead time de transferência", lt.mean() if len(lt) else None, "dias",
          "média por NFT de (DATA RECEBIDA − DATA), só 0–15 dias — sem hora de chegada", src)
    R.kpi(T, "Paletes por carreta", d.groupby("NFT").size().mean(), "paletes", "média de paletes por NFT", src)

    d["Mês"] = d["_data"].dt.to_period("M").astype(str)
    mes = d.groupby("Mês").agg(Paletes=("CÓDIGO", "size"), NFs=("NFT", "nunique"), Enviada=("_qtd_env", "sum"))
    r = rec.assign(Mês=rec["_data"].dt.to_period("M").astype(str)).groupby("Mês").agg(Env_rec=("_qtd_env", "sum"), Recebida=("_qtd_rec", "sum"))
    mes = mes.join(r)
    mes["Acuracidade"] = mes["Recebida"] / mes["Env_rec"]
    R.tab(T, "Transferências por mês", mes.drop(columns="Env_rec").reset_index())
    tur = d.groupby("TURNO", dropna=False).agg(Carretas=("NFT", "nunique"), Paletes=("CÓDIGO", "size"), Enviada=("_qtd_env", "sum")).reset_index()
    R.tab(T, "Transferências por turno", tur)
    tr = d.groupby("TRANSPORTADORA", dropna=False).agg(Carretas=("NFT", "nunique"), Paletes=("CÓDIGO", "size")).reset_index()
    R.tab(T, "Transferências por transportadora", tr)
    d["Hora saída"] = d["HORA SAIDA"].map(lambda v: f"{v.hour:02d}h" if hasattr(v, "hour") else None)
    R.tab(T, "Saídas por hora", d.groupby("Hora saída").agg(Carretas=("NFT", "nunique")).reset_index())
    dv = rec[rec["_dif"] != 0].assign(abs_dif=lambda x: x["_dif"].abs())
    if len(dv):
        p = dv.groupby(["CÓDIGO", "DESCRIÇÃO"]).agg(Paletes=("_dif", "size"), Divergência=("_dif", "sum"), abs_dif=("abs_dif", "sum"))
        p = p.sort_values("abs_dif", ascending=False)
        p["% acumulado"] = p["abs_dif"].cumsum() / p["abs_dif"].sum()
        R.tab(T, "Pareto de divergência por SKU", p.drop(columns="abs_dif").reset_index().head(15))

    # Aba ENVIO (1 linha por NF/carreta)
    e = ler(E, "transf", "CONTROLE DE TRANSF - ENVIO", cabecalho="ORIGEM")
    brutas = len(e)
    e = e[e["N° NF"].notna()].copy()
    e["_data"] = to_dt(e["DATA"])
    e = no_periodo(e, "_data", ini, fim)
    e["_rs"] = to_num(e["TOTAL R$ NF"])
    e["_plt"] = to_num(e["QTD PALETES"])
    R.inc(T, f + " › ENVIO", "TOTAL R$ NF ou QTD PALETES não numérico", (e["_rs"].isna() | e["_plt"].isna()).sum())
    R.inc(T, f + " › ENVIO", "SOLICITANTE CARRO EXTRA sempre vazio — KPI de carro extra indisponível", len(e) if e["SOLICITANTE CARRO EXTRA"].isna().all() else 0)
    dup = e.duplicated(["N° NF"]).sum()
    R.val(f + " › CONTROLE DE TRANSF - ENVIO", brutas, len(e), int(dup), "N° NF", "TOTAL R$ NF", float(e["_rs"].sum()), float(e["_rs"].sum()))
    src = f + " › CONTROLE DE TRANSF - ENVIO"
    R.kpi(T, "Valor transferido", e["_rs"].sum(), "R$", "Σ TOTAL R$ NF", src)
    R.kpi(T, "Valor médio por carreta", e["_rs"].mean(), "R$", "Σ TOTAL R$ NF ÷ nº NF", src)
    R.kpi(T, "Paletes declarados no envio", e["_plt"].sum(), "paletes", "Σ QTD PALETES", src)
    # NF x físico: paletes declarados x linhas no CONTROLE
    e["_nf"] = to_num(e["N° NF"])
    cnt = d.assign(_nf=to_num(d["NFT"])).groupby("_nf").size()
    lac = d.assign(_nf=to_num(d["NFT"])).groupby("_nf")["LACRE"].first()
    x = e.set_index("_nf")[["_plt", "LACRE"]].join(cnt.rename("paletes_controle")).join(lac.rename("lacre_controle"))
    x = x[x["paletes_controle"].notna()]
    R.kpi(T, "NFs com paletes NF ≠ físico", int((x["_plt"] != x["paletes_controle"]).sum()), "NF",
          "QTD PALETES (ENVIO) ≠ nº paletes (CONTROLE PA) — MP/ME não entra", src + " × CONTROLE")
    R.kpi(T, "Conferência de lacre", pct((to_num(x["LACRE"]) == to_num(x["lacre_controle"])).sum(), len(x)), "%",
          "NF com LACRE igual no ENVIO e no CONTROLE ÷ NF cruzadas", src + " × CONTROLE")


# --------------------------------------------------------------------------
# 2. Ocupação e armazenagem
# --------------------------------------------------------------------------
def kpis_ocupacao(R: Relatorio, E: Path, hoje):
    T = "Ocupação"
    f = ARQ["armaz"]
    c = ler(E, "armaz", "Capacidade")
    dup = c.duplicated(["Codigo"]).sum()
    R.val(f + " › Capacidade", len(c), len(c), int(dup), "Codigo (endereço)")
    st = txt(c["Status"])
    inop = st.eq("INOPERANTE")
    ocup = st.eq("OCUPADO")
    oper = len(c) - inop.sum()
    src = f + " › Capacidade"
    R.kpi(T, "Posições cadastradas", len(c), "posições", "nº linhas da aba Capacidade (Lado A)", src)
    R.kpi(T, "Posições inoperantes", int(inop.sum()), "posições", "Status = Inoperante", src)
    R.kpi(T, "Posições ocupadas", int(ocup.sum()), "posições", "Status = Ocupado", src)
    R.kpi(T, "Taxa de ocupação", pct(ocup.sum(), oper), "%", "Ocupadas ÷ (Total − Inoperantes)", src)
    cc = c.assign(_oc=ocup, _op=~inop)
    rua = cc.groupby("Corredor").agg(Operantes=("_op", "sum"), Ocupadas=("_oc", "sum"))
    rua["Ocupação"] = rua["Ocupadas"] / rua["Operantes"]
    R.tab(T, "Ocupação por rua", rua.reset_index())
    niv = cc.groupby("Nivel").agg(Operantes=("_op", "sum"), Ocupadas=("_oc", "sum"))
    niv["Ocupação"] = niv["Ocupadas"] / niv["Operantes"]
    R.tab(T, "Ocupação por nível", niv.reset_index())

    bases = []
    for aba, dep in [("base glp", "GLP"), ("base arm40", "ARM40"), ("base bloqueados", "BLOQUEADO")]:
        b = ler(E, "armaz", aba)
        b["_qtd"] = to_num(b["Quantidade"])
        dup = b.duplicated(["Serial"]).sum()
        R.val(f + " › " + aba, len(b), len(b), int(dup), "Serial", "Quantidade", float(b["_qtd"].sum()), float(b["_qtd"].sum()))
        bases.append(b.assign(_dep=dep))
    b = pd.concat(bases, ignore_index=True)
    srcb = f + " › base glp/arm40/bloqueados"
    end = set(c["Codigo"].astype(str))
    b["_end"] = b["Alocado (Normalizado)"].astype(str).str.strip()
    fora = ~b["_end"].isin(end)
    R.kpi(T, "Paletes no WMS", len(b), "paletes", "nº Serial nas 3 bases", srcb)
    R.kpi(T, "Paletes fora do cadastro de posições", int(fora.sum()), "paletes", "Alocado (Normalizado) sem Codigo na Capacidade", srcb)
    inop_end = set(c.loc[inop, "Codigo"].astype(str))
    R.kpi(T, "Paletes em posição inoperante", int(b["_end"].isin(inop_end).sum()), "paletes", "Alocado em Codigo com Inoperante = X", srcb)
    multi = b.groupby("_end").size()
    R.kpi(T, "Endereços com mais de 1 palete", int((multi > 1).sum()), "endereços", "Alocado com nº Serial > 1", srcb)
    R.kpi(T, "Estoque bloqueado", pct((b["_dep"] == "BLOQUEADO").sum(), len(b)), "%", "paletes base bloqueados ÷ paletes totais", srcb)
    fora_rua = b.loc[fora, "_end"].str.extract(r"^([A-Z]+)")[0].fillna("?").value_counts()
    R.tab(T, "Paletes fora do cadastro (por prefixo)", fora_rua.rename_axis("Prefixo").reset_index(name="Paletes"))

    b["_req"] = to_dt(b["Data Requisição"])
    b["_val"] = to_dt(b["Data Validade"])
    idade = (hoje - b["_req"]).dt.days
    faixas = pd.cut(idade, [-1, 30, 90, 180, 365, 10**6], labels=["0–30 d", "31–90 d", "91–180 d", "181–365 d", "> 365 d"])
    R.tab(T, "Aging do palete", faixas.value_counts().sort_index().rename_axis("Faixa").reset_index(name="Paletes"))
    R.kpi(T, "Paletes com mais de 180 dias", int((idade > 180).sum()), "paletes", "hoje − Data Requisição > 180", srcb)
    dias_val = (b["_val"] - hoje).dt.days
    R.kpi(T, "Paletes vencidos", int((dias_val < 0).sum()), "paletes", "Data Validade < hoje", srcb)
    R.kpi(T, "Paletes vencendo em até 90 dias", int(dias_val.between(0, 90).sum()), "paletes", "0 ≤ Data Validade − hoje ≤ 90", srcb)
    R.kpi(T, "Unidades vencendo em até 90 dias", b.loc[dias_val.between(0, 90), "_qtd"].sum(), "un", "Σ Quantidade com validade ≤ 90 d", srcb)
    sku = b.groupby(["Codigo do produto", "Descrição"]).agg(Vagas=("_end", "nunique"), Quantidade=("_qtd", "sum")).sort_values("Vagas", ascending=False)
    sku["% acumulado vagas"] = sku["Vagas"].cumsum() / sku["Vagas"].sum()
    sku["Curva"] = pd.cut(sku["% acumulado vagas"], [0, .8, .95, 1.0001], labels=["A", "B", "C"])
    R.tab(T, "Curva ABC de espaço (top 20)", sku.reset_index().head(20))
    R.kpi(T, "SKUs curva A de espaço", int((sku["Curva"] == "A").sum()), "SKUs", "SKUs que somam 80% das vagas", srcb)

    # Retenção CQ
    r = ler(E, "retencao", "retenção_", cabecalho="Endereço")
    R.val(ARQ["retencao"], len(r), len(r), int(r.duplicated(["Endereço"]).sum()), "Endereço")
    R.kpi(T, "Vagas retidas pelo CQ", r["Endereço"].nunique(), "vagas", "nº Endereço distintos", ARQ["retencao"])

    # Inventário cíclico
    i = ler(E, "invent", "BASE", cabecalho="RUA")
    brutas = len(i)
    i = i[i["RUA"].notna()].copy()
    for col in ["TOTAL", "DIVERGÊNCIA", "LIMPAR", "DAR ENTRADA"]:
        i[col] = to_num(i[col])
    R.val(ARQ["invent"], brutas, len(i), int(i.duplicated(["DATA", "RUA"]).sum()), "DATA+RUA", "TOTAL", float(i["TOTAL"].sum()), float(i["TOTAL"].sum()))
    R.kpi(T, "Acuracidade do inventário cíclico", 1 - pct(i["DIVERGÊNCIA"].sum(), i["TOTAL"].sum()), "%", "1 − Σ DIVERGÊNCIA ÷ Σ TOTAL", ARQ["invent"])
    R.kpi(T, "Ruas contadas no cíclico", i["RUA"].nunique(), "ruas", "nº RUA distintas", ARQ["invent"])
    inv = i.groupby("RUA").agg(Contagens=("TOTAL", "size"), Posições=("TOTAL", "sum"), Divergência=("DIVERGÊNCIA", "sum"),
                               Limpar=("LIMPAR", "sum"), Dar_entrada=("DAR ENTRADA", "sum"))
    inv["Acuracidade"] = 1 - inv["Divergência"] / inv["Posições"]
    R.tab(T, "Inventário cíclico por rua", inv.reset_index())


# --------------------------------------------------------------------------
# 3. Movimentações WMS
# --------------------------------------------------------------------------
def kpis_movimentacoes(R: Relatorio, E: Path, ini, fim):
    T = "Movimentações"
    f = ARQ["mov"]
    partes = []
    for aba in ["GLP", "ARM40", "Bloqueados"]:
        m = ler(E, "mov", aba)
        m["_qtd"] = to_num(m["Quantidade"])
        R.val(f + " › " + aba, len(m), len(m), int(m.duplicated().sum()), "linha inteira", "Quantidade", float(m["_qtd"].sum()), float(m["_qtd"].sum()))
        R.inc(T, f + " › " + aba, "Linhas idênticas repetidas", m.duplicated().sum())
        partes.append(m.assign(_aba=aba))
    m = pd.concat(partes, ignore_index=True)
    m["_dt"] = to_dt(m["Data criação"])
    m = no_periodo(m, "_dt", ini, fim)
    src = f + " › GLP/ARM40/Bloqueados"
    dias = m["_dt"].dt.date.nunique()
    R.kpi(T, "Movimentos registrados", len(m), "mov.", "nº linhas", src)
    R.kpi(T, "Movimentos por dia", pct(len(m), dias), "mov./dia", "nº linhas ÷ dias com movimento", src)
    R.kpi(T, "Operadores ativos", m["Usuário"].nunique(), "pessoas", "nº Usuário distintos", src)
    tipo = m.groupby(["_aba", "Movimentação"]).agg(Movimentos=("_qtd", "size"), Quantidade=("_qtd", "sum")).reset_index().rename(columns={"_aba": "Depósito"})
    R.tab(T, "Movimentos por tipo", tipo)
    us = m.groupby("Usuário").agg(Movimentos=("_qtd", "size"), Dias=("_dt", lambda s: s.dt.date.nunique()))
    us["Mov. por dia"] = us["Movimentos"] / us["Dias"]
    R.tab(T, "Produtividade por operador", us.sort_values("Movimentos", ascending=False).reset_index().head(15))
    R.tab(T, "Movimentos por hora do dia", m.groupby(m["_dt"].dt.hour).size().rename_axis("Hora").reset_index(name="Movimentos"))


# --------------------------------------------------------------------------
# 4. Recebimento
# --------------------------------------------------------------------------
def kpis_recebimento(R: Relatorio, E: Path, ini, fim):
    T = "Recebimento"
    f = ARQ["receb"]
    r = ler(E, "receb", "BASE", cabecalho="NF")
    brutas = len(r)
    r = r[r["NF"].notna()].copy()
    R.inc(T, f, "Linhas só com fórmula (DESCRIÇÃO = 0) — ignoradas", brutas - len(r))
    r["_dt"] = to_dt(r["DATA DO RECEBIMENTO"])
    r = no_periodo(r, "_dt", ini, fim)
    r["_qtd"] = to_num(r["QUANTIDADE"])
    r["_plt"] = to_num(r["QT DE PALETES"])
    r["TRANSPORTADORA"] = txt(r["TRANSPORTADORA"])
    r["CONFERENTE"] = txt(r["CONFERENTE"])
    dup = r.duplicated(["NF", "CÓDIGO", "LOTE"]).sum()
    R.val(f + " › BASE", brutas, len(r), int(dup), "NF+CÓDIGO+LOTE", "QUANTIDADE", float(r["_qtd"].sum()), float(r["_qtd"].sum()))
    R.inc(T, f, "QT DE PALETES vazio", r["_plt"].isna().sum())
    R.inc(T, f, "NF com mais de um número na célula (ex.: '18006 / 18009')", r["NF"].astype(str).str.contains("/").sum())
    src = f + " › BASE"
    R.kpi(T, "Recebimentos de terceiros (NF)", r["NF"].nunique(), "NF", "nº NF distintas", src)
    R.kpi(T, "Quantidade recebida", r["_qtd"].sum(), "un", "Σ QUANTIDADE", src)
    ch = hora_para_td(r["HORÁRIO CHEGADA"])
    sa = hora_para_td(r["HORÁRIO SAIDA"])
    perm = (sa - ch).dt.total_seconds() / 60
    perm = perm.where(perm >= 0)          # saída antes da chegada = virada de dia ou erro: não usar
    R.inc(T, f, "HORÁRIO SAIDA antes do HORÁRIO CHEGADA — fora do dock time", ((sa - ch).dt.total_seconds() < 0).sum())
    v = r.assign(_perm=perm).drop_duplicates(["NF", "PLACA", "HORÁRIO CHEGADA"])
    R.kpi(T, "Dock time médio", v["_perm"].mean(), "min", "média(HORÁRIO SAIDA − HORÁRIO CHEGADA) por veículo", src)
    tr = v.groupby("TRANSPORTADORA").agg(Veículos=("NF", "size"), Dock_time_min=("_perm", "mean"))
    R.tab(T, "Dock time por transportadora", tr.sort_values("Veículos", ascending=False).reset_index())
    vida = (to_dt(r["VALIDADE"]) - r["_dt"]).dt.days
    R.kpi(T, "Vida útil no recebimento (média)", vida.mean(), "dias", "média(VALIDADE − DATA DO RECEBIMENTO)", src)
    R.kpi(T, "Lotes recebidos com < 365 dias de vida", int((vida < 365).sum()), "lotes", "VALIDADE − DATA < 365", src)
    R.tab(T, "Recebimento por conferente", r.groupby("CONFERENTE").agg(Linhas=("NF", "size"), NFs=("NF", "nunique"), Quantidade=("_qtd", "sum")).reset_index())

    # Controle de entrada (abas mensais)
    f2 = ARQ["entrada"]
    abas = pd.ExcelFile(E / f2, engine="calamine").sheet_names
    e = pd.concat([ler(E, "entrada", a, cabecalho="NF").assign(Mês=a.strip()) for a in abas], ignore_index=True)
    brutas = len(e)
    e = e[e["NF"].notna()].copy()
    e["_dt"] = to_dt(e["DATA"])
    e = no_periodo(e, "_dt", ini, fim)
    e["_valor"] = to_num(e["VALOR"])
    forn = txt(e["FORNECEDOR"])
    norm = forn.str.replace(r"^TRANSFER\w*$", "TRANSFERENCIA", regex=True)
    R.inc(T, f2, "FORNECEDOR com grafia diferente de TRANSFERENCIA (TRANSFERNCIA, espaço no fim) — padronizado", (e["FORNECEDOR"].astype(str) != norm.fillna("")).sum() - norm.isna().sum())
    e["FORNECEDOR"] = norm
    e["_div"] = e["DIVERGÊNCIA"].astype(str).str.upper().str.contains(r"SIM\s*\(\s*X", regex=True)
    R.inc(T, f2, "VALOR não numérico", (e["VALOR"].notna() & e["_valor"].isna()).sum())
    dup = e.duplicated(["NF", "FORNECEDOR"]).sum()
    R.val(f2 + " › JAN–DEZ", brutas, len(e), int(dup), "NF+FORNECEDOR", "VALOR", float(e["_valor"].sum()), float(e["_valor"].sum()))
    R.inc(T, f2, "NF repetida (mesmo número e fornecedor)", dup)
    src = f2 + " › abas mensais"
    R.kpi(T, "NFs de entrada", len(e), "NF", "nº linhas com NF", src)
    R.kpi(T, "Valor de entrada", e["_valor"].sum(), "R$", "Σ VALOR", src)
    R.kpi(T, "NFs com divergência na entrada", pct(e["_div"].sum(), len(e)), "%", "linhas com 'SIM(X)' ÷ linhas", src)
    R.kpi(T, "Valor das NFs divergentes", e.loc[e["_div"], "_valor"].sum(), "R$", "Σ VALOR das NF com divergência", src)
    tem_corr = e["NUMERO NF CORREÇÃO"].notna() if "NUMERO NF CORREÇÃO" in e else pd.Series(False, index=e.index)
    R.kpi(T, "Divergências com tratativa registrada", pct((e["_div"] & tem_corr).sum(), e["_div"].sum()), "%", "divergentes com NUMERO NF CORREÇÃO ÷ divergentes", src)
    mes = e.groupby("Mês", sort=False).agg(NFs=("NF", "size"), Valor=("_valor", "sum"), Divergentes=("_div", "sum"))
    mes["% divergência"] = mes["Divergentes"] / mes["NFs"]
    R.tab(T, "Entrada por mês", mes.reset_index())
    R.tab(T, "Entrada por fornecedor", top(e, "FORNECEDOR", "_valor", 10, "Valor R$"))


# --------------------------------------------------------------------------
# 5. Expedição e ciclo do pedido
# --------------------------------------------------------------------------
def kpis_expedicao(R: Relatorio, E: Path, ini, fim):
    T = "Expedição"
    f = ARQ["exped"]
    for canal in ["B2B", "B2C"]:
        b = ler(E, "exped", f"BASE {canal}")
        brutas = len(b)
        b = b[b["PEDIDO"].notna()].copy()
        b["_emis"] = to_dt(b["PED.EMISSAO"])
        b = no_periodo(b, "_emis", ini, fim)
        b["_nf"] = to_dt(b["NF EMISSAO"])
        b["_ent"] = to_dt(b["DATA.ENTREGA.TRANSP"])
        for c in ["QTD.PEDIDO", "QTD.ENTREGUE", "QTD.BLOQ.EST", "QTD.BLOQ.CRED", "FAT.LIQ", "PESO BRUTO", "VOLUME", "FRETE"]:
            b[c] = to_num(b[c])
        dup = b.duplicated(["PEDIDO"]).sum()
        R.val(f + f" › BASE {canal}", brutas, len(b), int(dup), "PEDIDO", "QTD.PEDIDO", float(b["QTD.PEDIDO"].sum()), float(b["QTD.PEDIDO"].sum()))
        if b["FRETE"].fillna(0).eq(0).all():
            R.inc(T, f + f" › BASE {canal}", "FRETE zerado em todos os pedidos — KPI frete ÷ faturamento indisponível", len(b))
        src = f + f" › BASE {canal}"
        fat = b["STATUS.PEDIDO"].astype(str).str.strip().eq("FATURADO")
        R.kpi(T, f"{canal} · Pedidos", len(b), "pedidos", "nº PEDIDO", src)
        R.kpi(T, f"{canal} · Pedidos faturados", pct(fat.sum(), len(b)), "%", "STATUS.PEDIDO = FATURADO ÷ pedidos", src)
        lt = (b["_nf"] - b["_emis"]).dt.days
        R.kpi(T, f"{canal} · Lead time pedido → NF", lt.mean(), "dias", "média(NF EMISSAO − PED.EMISSAO)", src)
        lte = (b["_ent"] - b["_nf"]).dt.days
        R.kpi(T, f"{canal} · Lead time NF → entrega", lte.mean(), "dias", "média(DATA.ENTREGA.TRANSP − NF EMISSAO)", src)
        R.kpi(T, f"{canal} · Fill rate", pct(b["QTD.ENTREGUE"].sum(), b["QTD.PEDIDO"].sum()), "%", "Σ QTD.ENTREGUE ÷ Σ QTD.PEDIDO", src)
        R.kpi(T, f"{canal} · Bloqueio estoque + crédito", pct(b["QTD.BLOQ.EST"].sum() + b["QTD.BLOQ.CRED"].sum(), b["QTD.PEDIDO"].sum()), "%",
              "Σ (QTD.BLOQ.EST + QTD.BLOQ.CRED) ÷ Σ QTD.PEDIDO", src)
        se = b["STATUS.ENTREGA"].astype(str).str.strip()
        ent = se.isin(["ENTREGUE", "ENTREGUE COM ATRASO"])
        R.kpi(T, f"{canal} · OTD (entregue no prazo)", pct(se.eq("ENTREGUE").sum(), ent.sum()), "%",
              "STATUS.ENTREGA = ENTREGUE ÷ (ENTREGUE + ENTREGUE COM ATRASO)", src)
        R.kpi(T, f"{canal} · Cobertura do OTD", pct(ent.sum(), len(b)), "%", "pedidos com STATUS.ENTREGA entregue ÷ pedidos", src)
        sug = to_dt(b["DT.SUGERIDA.ENTREGA.C5"]).isna()
        if sug.mean() > 0.5:
            R.inc(T, src, "DT.SUGERIDA.ENTREGA.C5 vazia ('/  /') — OTD depende só do STATUS.ENTREGA do ERP; conferir regra de atraso", sug.sum())
        R.kpi(T, f"{canal} · Em transporte atrasado", int(se.eq("EM TRANSPORTE ATRASADO").sum()), "pedidos", "STATUS.ENTREGA = EM TRANSPORTE ATRASADO", src)
        R.kpi(T, f"{canal} · Faturamento líquido", b["FAT.LIQ"].sum(), "R$", "Σ FAT.LIQ", src)
        R.kpi(T, f"{canal} · Peso bruto expedido", b["PESO BRUTO"].sum(), "kg", "Σ PESO BRUTO", src)
        R.kpi(T, f"{canal} · Volumes expedidos", b["VOLUME"].sum(), "vol.", "Σ VOLUME", src)
        b["_ent_ok"] = se.eq("ENTREGUE")
        b["_ent_all"] = ent
        b["_lt"] = lt
        tr = b.groupby("NOME.TRANSP").agg(Pedidos=("PEDIDO", "size"), Entregues=("_ent_all", "sum"), No_prazo=("_ent_ok", "sum"),
                                          Lead_time_NF_dias=("_lt", "mean"), Peso_kg=("PESO BRUTO", "sum"))
        tr["OTD"] = tr["No_prazo"] / tr["Entregues"].where(tr["Entregues"] > 0)
        R.tab(T, f"{canal} · Desempenho por transportadora", tr.sort_values("Pedidos", ascending=False).reset_index().head(15))
        R.tab(T, f"{canal} · Pedidos por canal de venda", top(b.assign(_um=1), "ORIGEM PV", "_um", 12, "Pedidos"))
        cart = b[~fat].groupby("STATUS.PEDIDO").agg(Pedidos=("PEDIDO", "size"), Dias_carteira_médio=("DIAS.CARTEIRA", "mean")).reset_index()
        if len(cart):
            R.tab(T, f"{canal} · Carteira não faturada", cart)
        b["Dia"] = b["_nf"].dt.date
        R.tab(T, f"{canal} · Faturamento por mês", b.groupby(b["_nf"].dt.to_period("M").astype(str)).agg(
            Pedidos=("PEDIDO", "size"), Fat_liq=("FAT.LIQ", "sum"), Peso_kg=("PESO BRUTO", "sum")).rename_axis("Mês").reset_index())

        # Separação / conferência
        p = ler(E, "exped", f"PROD {canal}")
        brutas = len(p)
        p = p[p["Ord. Separac"].notna()].copy()
        p["_gera"] = to_dt(p["Data Geracao"]) + hora_para_td(p["Hora Geracao"])
        p = no_periodo(p, "_gera", ini, fim)
        p["_lib"] = to_num(p["Qtd Liberada"])
        p["_apo"] = to_num(p["Qtd Apontada"])
        p["_apont"] = to_dt(p["Dt Apontamet"]) + hora_para_td(p["Hr Apontamen"])
        dup = p.duplicated(["Ord. Separac", "ITEM"]).sum()
        R.val(f + f" › PROD {canal}", brutas, len(p), int(dup), "Ord. Separac+ITEM", "Qtd Liberada", float(p["_lib"].sum()), float(p["_lib"].sum()))
        R.inc(T, f + f" › PROD {canal}", "Ord. Separac+ITEM repetido", dup)
        src = f + f" › PROD {canal}"
        R.kpi(T, f"{canal} · Linhas separadas", len(p), "linhas", "nº itens de ordem de separação", src)
        R.kpi(T, f"{canal} · Linhas por pedido", pct(len(p), p["Pedido"].nunique()), "linhas", "nº ITEM ÷ nº Pedido", src)
        R.kpi(T, f"{canal} · Conferência concluída (qtd)", pct(p["_apo"].sum(), p["_lib"].sum()), "%", "Σ Qtd Apontada ÷ Σ Qtd Liberada (mesma regra da aba INDICADORES)", src)
        R.kpi(T, f"{canal} · Linhas conferidas", pct(p["_apont"].notna().sum(), len(p)), "%", "linhas com Dt Apontamet ÷ linhas", src)
        cf_ok = p[p["_apont"].notna()]
        R.kpi(T, f"{canal} · Acuracidade de separação", pct((cf_ok["_apo"] == cf_ok["_lib"]).sum(), len(cf_ok)), "%",
              "linhas conferidas com Qtd Apontada = Qtd Liberada ÷ linhas conferidas", src)
        horas = (p["_apont"] - p["_gera"]).dt.total_seconds() / 3600
        R.kpi(T, f"{canal} · Tempo geração → conferência (mediana)", horas.median(), "h", "mediana(Dt/Hr Apontamen − Data/Hora Geracao)", src)
        cf = p.groupby("Conferente").agg(Linhas=("_apo", "size"), Unidades=("_apo", "sum"), Dias=("_apont", lambda s: s.dt.date.nunique()))
        cf["Linhas por dia"] = cf["Linhas"] / cf["Dias"].where(cf["Dias"] > 0)
        R.tab(T, f"{canal} · Produtividade por conferente", cf.sort_values("Linhas", ascending=False).reset_index().head(15))


# --------------------------------------------------------------------------
# 6. Devoluções, avarias e descarte
# --------------------------------------------------------------------------
def kpis_devolucoes(R: Relatorio, E: Path, ini, fim, hoje):
    T = "Devoluções e avarias"
    f = ARQ["devol"]
    d = ler(E, "devol", "DEVOLUÇÃO", cabecalho="NF/NFD")
    brutas = len(d)
    d = d[d["NF/NFD"].notna()].copy()
    d["_dt"] = to_dt(d["DATA CONFERÊNCIA"])
    d = no_periodo(d, "_dt", ini, fim)
    d["_rec"] = to_num(d["QUANTIDADE RECEBIDA"])
    d["_nf"] = to_num(d["QUANTIDADE    NF"]) if "QUANTIDADE    NF" in d else to_num(d.filter(like="QUANTIDADE").iloc[:, 0])
    for c in ["MOTIVO DA DEVOLUÇÃO", "OFENSOR", "CONDIÇÃO", "DESTINO DO PRODUTO", "CLIENTE"]:
        d[c] = txt(d[c]).fillna("NÃO INFORMADO")
    R.inc(T, f, "QUANTIDADE RECEBIDA não numérica — fora das somas", (d["_rec"].isna()).sum())
    R.inc(T, f, "QUANTIDADE NF com '-' (sem quantidade da nota)", d["_nf"].isna().sum())
    R.inc(T, f, "DESTINO/CONDIÇÃO com '-' ou vazio", (d["DESTINO DO PRODUTO"] == "NÃO INFORMADO").sum())
    dup = d.duplicated().sum()
    R.val(f + " › DEVOLUÇÃO", brutas, len(d), int(dup), "linha inteira", "QUANTIDADE RECEBIDA", float(d["_rec"].sum()), float(d["_rec"].sum()))
    src = f + " › DEVOLUÇÃO"
    R.kpi(T, "NFs de devolução", d["NF/NFD"].nunique(), "NFD", "nº NF/NFD distintas", src)
    R.kpi(T, "Unidades devolvidas", d["_rec"].sum(), "un", "Σ QUANTIDADE RECEBIDA", src)
    R.kpi(T, "Clientes que devolveram", d["CLIENTE"].nunique(), "clientes", "nº CLIENTE distintos", src)
    tot = d["_rec"].sum()
    R.kpi(T, "Devolução reaproveitada (VENDAS)", pct(d.loc[d["DESTINO DO PRODUTO"] == "VENDAS", "_rec"].sum(), tot), "%", "Σ qtd destino VENDAS ÷ Σ qtd", src)
    R.kpi(T, "Devolução descartada (ATERRO)", pct(d.loc[d["DESTINO DO PRODUTO"] == "ATERRO", "_rec"].sum(), tot), "%", "Σ qtd destino ATERRO ÷ Σ qtd", src)
    both = d[d["_nf"].notna() & d["_rec"].notna()]
    R.kpi(T, "Divergência NF × físico na devolução", pct((both["_rec"] - both["_nf"]).sum(), both["_nf"].sum()), "%",
          "Σ (RECEBIDA − NF) ÷ Σ NF (linhas com as duas)", src)
    R.kpi(T, "Ofensor principal", d.groupby("OFENSOR")["_rec"].sum().idxmax(), "", "OFENSOR com maior Σ QUANTIDADE RECEBIDA", src)
    R.tab(T, "Pareto de motivos de devolução", top(d, "MOTIVO DA DEVOLUÇÃO", "_rec", 12, "Unidades"))
    R.tab(T, "Pareto de ofensores", top(d, "OFENSOR", "_rec", 10, "Unidades"))
    R.tab(T, "Destino do produto devolvido", top(d, "DESTINO DO PRODUTO", "_rec", 10, "Unidades"))
    R.tab(T, "Clientes que mais devolvem", top(d.assign(_um=1).drop_duplicates(["CLIENTE", "NF/NFD"]), "CLIENTE", "_um", 10, "NFDs"))
    R.tab(T, "Devoluções por mês", d.groupby(d["_dt"].dt.to_period("M").astype(str)).agg(NFDs=("NF/NFD", "nunique"), Unidades=("_rec", "sum")).rename_axis("Mês").reset_index())

    # Avarias e vencidos
    f2 = ARQ["avarias"]
    a = ler(E, "avarias", "BASE")
    brutas = len(a)
    a = a[a["CÓDIGO"].notna()].copy()
    a["_dt"] = to_dt(a["DATA"])
    a = no_periodo(a, "_dt", ini, fim)
    a["_qtd"] = to_num(a["QUANTIDADE"])
    for c in ["OFENSOR", "MOTIVO", "OBS"]:
        a[c] = txt(a[c]).fillna("NÃO INFORMADO")
    R.inc(T, f2, "OFENSOR não informado ('-' ou vazio)", (a["OFENSOR"] == "NÃO INFORMADO").sum())
    R.inc(T, f2, "MOTIVO não informado ('-' ou vazio)", (a["MOTIVO"] == "NÃO INFORMADO").sum())
    R.val(f2 + " › BASE", brutas, len(a), int(a.duplicated(["CÓDIGO", "LOTE", "DATA", "CAIXA", "OBS"]).sum()), "CÓDIGO+LOTE+DATA+CAIXA+OBS",
          "QUANTIDADE", float(a["_qtd"].sum()), float(a["_qtd"].sum()))
    src = f2 + " › BASE"
    R.kpi(T, "Ocorrências de avaria/vencido", len(a), "ocorr.", "nº linhas com CÓDIGO", src)
    R.kpi(T, "Unidades avariadas/vencidas", a["_qtd"].sum(), "un", "Σ QUANTIDADE", src)
    R.kpi(T, "Participação de vencidos", pct(a.loc[a["OBS"] == "VENCIDO", "_qtd"].sum(), a["_qtd"].sum()), "%", "Σ qtd OBS = VENCIDO ÷ Σ qtd", src)
    R.tab(T, "Avarias por tipo (OBS)", top(a, "OBS", "_qtd", 10, "Unidades"))
    R.tab(T, "Avarias por motivo", top(a, "MOTIVO", "_qtd", 10, "Unidades"))
    R.tab(T, "Avarias por ofensor", top(a, "OFENSOR", "_qtd", 10, "Unidades"))
    R.tab(T, "SKUs mais avariados", top(a, ["CÓDIGO", "DESCRIÇÃO"], "_qtd", 10, "Unidades"))

    # ARM40 em unidades
    f3 = ARQ["arm40"]
    u = ler(E, "arm40", "BASE", cabecalho="CÓDIGO")
    brutas = len(u)
    u = u[u["CÓDIGO"].notna()].copy()
    u["_qtd"] = to_num(u["QUANTIDADE"])
    R.val(f3 + " › BASE", brutas, len(u), int(u.duplicated(["CÓDIGO", "LOTE", "CAIXA"]).sum()), "CÓDIGO+LOTE+CAIXA", "QUANTIDADE", float(u["_qtd"].sum()), float(u["_qtd"].sum()))
    semcad = u["DESCRIÇÃO"].astype(str).str.contains("NÃO CADASTRADO")
    R.inc(T, f3, "PRODUTO NÃO CADASTRADO na descrição", semcad.sum())
    dv = (to_dt(u["VALIDADE"]) - hoje).dt.days
    R.kpi(T, "ARM40 · unidades em saldo", u["_qtd"].sum(), "un", "Σ QUANTIDADE", f3)
    R.kpi(T, "ARM40 · unidades vencendo em até 90 dias", u.loc[dv <= 90, "_qtd"].sum(), "un", "Σ QUANTIDADE com VALIDADE − hoje ≤ 90", f3)


# --------------------------------------------------------------------------
# 7. Saldo ERP, marketing e ambiente
# --------------------------------------------------------------------------
def kpis_saldo_outros(R: Relatorio, E: Path):
    T = "Saldo e outros"
    f = ARQ["transf"]
    c = ler(E, "transf", "CODIGOS", cabecalho="CODIGO")
    brutas = len(c)
    c = c[c["CODIGO"].notna()].copy()
    c["_s"] = to_num(c["SALDO EM ESTOQUE"])
    R.val(f + " › CODIGOS", brutas, len(c), int(c.duplicated(["CODIGO", "FL", "ARMZ"]).sum()), "CODIGO+FL+ARMZ", "SALDO EM ESTOQUE", float(c["_s"].sum()), float(c["_s"].sum()))
    arm = c["ARMZ"].astype(str).unique().tolist()
    R.inc(T, f + " › CODIGOS", f"Saldo ERP é de 12/01/2026 e só tem armazém {', '.join(arm)} — saldo fantasma (ERP × WMS) não calculado", len(c))
    src = f + " › CODIGOS (ref. 12/01/2026)"
    R.kpi(T, "Saldo ERP armazém 01", c["_s"].sum(), "un", "Σ SALDO EM ESTOQUE", src)
    R.kpi(T, "SKUs com saldo no ERP", c.loc[c["_s"] > 0, "CODIGO"].nunique(), "SKUs", "CODIGO com saldo > 0", src)
    R.kpi(T, "SKUs a requisitar", int((to_num(c["Requisitar"]) > 0).sum()), "linhas", "Requisitar > 0", src)
    R.tab(T, "Saldo ERP por filial e tipo", c.groupby(["FL", "TP"]).agg(SKUs=("CODIGO", "nunique"), Saldo=("_s", "sum")).reset_index())

    # Marketing
    f2 = ARQ["mkt"]
    partes = []
    for aba in ["Mk - Mkt", "MR"]:
        m = ler(E, "mkt", aba)
        m["_q"] = to_num(m["Quantidade"])
        R.val(f2 + " › " + aba, len(m), len(m), int(m.duplicated().sum()), "linha inteira", "Quantidade", float(m["_q"].sum()), float(m["_q"].sum()))
        partes.append(m.assign(Aba=aba))
    m = pd.concat(partes, ignore_index=True)
    cod = "CODIGO" if "CODIGO" in m else "Código"
    m["_cod"] = m["CODIGO"].fillna(m.get("Código")) if "Código" in m else m[cod]
    R.kpi(T, "Marketing · itens em estoque", m["_q"].sum(), "un", "Σ Quantidade (Mk-Mkt + MR)", f2)
    end_col = "Endereço Prat."
    R.kpi(T, "Marketing · endereços usados", m[end_col].nunique(), "endereços", "nº Endereço Prat. distintos", f2)
    R.tab(T, "Marketing por categoria", m.groupby(["Aba", "Categoria"]).agg(Itens=("_q", "size"), Quantidade=("_q", "sum")).reset_index())

    # Condições ambientais
    f3 = ARQ["ambiente"]
    a = pd.read_excel(E / f3, header=None, engine="calamine")
    i = next(i for i in range(10) if str(a.iloc[i, 0]).strip() == "Data")
    a = a.iloc[i + 2:, :6].copy()
    a.columns = ["Data", "Horário", "Temperatura", "Umidade", "Rua", "Local"]
    brutas = len(a.dropna(how="all"))
    a = a[a["Data"].notna() & a["Temperatura"].notna()]
    a["_t"] = to_num(a["Temperatura"].astype(str).str.replace(",", ".").str.extract(r"(-?\d+(?:\.\d+)?)")[0])
    a["_u"] = to_num(a["Umidade"])
    R.val(f3, brutas, len(a), int(a.duplicated(["Data", "Horário", "Rua", "Local"]).sum()), "Data+Horário+Rua+Local")
    R.inc(T, f3, "Sem faixa-limite de temperatura/umidade (coluna Status vazia) — % fora da faixa não calculado", len(a))
    R.kpi(T, "Temperatura média do galpão", a["_t"].mean(), "°C", "média(Temperatura)", f3)
    R.kpi(T, "Temperatura máxima registrada", a["_t"].max(), "°C", "máx(Temperatura)", f3)
    R.kpi(T, "Umidade relativa média", a["_u"].mean(), "%", "média(Umidade Relativa)", f3)
    R.tab(T, "Condições por ponto de medição", a.groupby(["Rua", "Local"]).agg(Medições=("_t", "size"), Temp_média=("_t", "mean"),
                                                                             Temp_máx=("_t", "max"), Umid_média=("_u", "mean")).reset_index())


# --------------------------------------------------------------------------
# Saídas
# --------------------------------------------------------------------------
def fmt_valor(v, unidade):
    if v is None:
        return "—"
    if isinstance(v, str):
        return v
    if unidade == "%":
        casas = 2 if 0.99 < abs(v) < 1.01 else 1   # evita mostrar 99,96% como 100,0%
        return f"{v * 100:,.{casas}f}%".replace(",", "X").replace(".", ",").replace("X", ".")
    if unidade == "R$":
        return "R$ " + f"{v:,.0f}".replace(",", ".")
    casas = 1 if unidade in ("dias", "h", "min", "°C", "paletes", "mov./dia", "linhas") and abs(v - round(v)) > 1e-9 else 0
    s = f"{v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{s} {unidade}".strip()


def salvar_excel(R: Relatorio, caminho: Path, meta: dict):
    with pd.ExcelWriter(caminho, engine="xlsxwriter") as xw:
        wb = xw.book
        h = wb.add_format({"bold": True, "bg_color": "#1F3A5F", "font_color": "white", "border": 1, "text_wrap": True, "valign": "top"})
        pc = wb.add_format({"num_format": "0.0%"})
        nm = wb.add_format({"num_format": "#,##0.##"})
        tit = wb.add_format({"bold": True, "font_size": 14})

        k = pd.DataFrame(R.kpis)
        k["valor_formatado"] = [fmt_valor(v, u) for v, u in zip(k["valor"], k["unidade"])]
        k = k[["tema", "kpi", "valor_formatado", "valor", "unidade", "formula", "fonte"]]
        k.columns = ["Tema", "KPI", "Valor", "Valor (número)", "Unidade", "Fórmula", "Fonte"]
        k.to_excel(xw, sheet_name="Resumo", index=False, startrow=3)
        ws = xw.sheets["Resumo"]
        ws.write(0, 0, "Relatório de KPIs — Filial GLP", tit)
        ws.write(1, 0, f"Gerado em {meta['gerado']} · Período: {meta['periodo']} · Referência de idade/validade: {meta['hoje']}")
        for j, col in enumerate(k.columns):
            ws.write(3, j, col, h)
        ws.set_column(0, 0, 20); ws.set_column(1, 1, 42); ws.set_column(2, 2, 18); ws.set_column(3, 3, 14, nm)
        ws.set_column(4, 4, 10); ws.set_column(5, 5, 60); ws.set_column(6, 6, 50)
        ws.autofilter(3, 0, 3 + len(k), len(k.columns) - 1)
        ws.freeze_panes(4, 2)

        usados = set()
        for nome, (tema, df) in R.tabelas.items():
            aba = re.sub(r"[\[\]\*\?/\\:]", "", nome)[:31]
            base, n = aba, 2
            while aba in usados:
                aba = f"{base[:28]}_{n}"; n += 1
            usados.add(aba)
            df.to_excel(xw, sheet_name=aba, index=False, startrow=2)
            ws = xw.sheets[aba]
            ws.write(0, 0, f"{tema} · {nome}", tit)
            for j, col in enumerate(df.columns):
                ws.write(2, j, str(col), h)
                largura = max(12, min(55, int(df[col].astype(str).str.len().quantile(.9) if len(df) else 12) + 2, len(str(col)) + 2))
                fmtc = pc if str(col).startswith("%") or col in ("Acuracidade", "Ocupação", "OTD", "% divergência", "% acumulado vagas") else nm
                ws.set_column(j, j, largura, fmtc)

        v = pd.DataFrame(R.validacao)
        v.to_excel(xw, sheet_name="Validação", index=False)
        ws = xw.sheets["Validação"]
        for j, col in enumerate(v.columns):
            ws.write(0, j, col, h); ws.set_column(j, j, 18 if j else 48, nm)
        i = pd.DataFrame(R.inconsist, columns=["tema", "fonte", "problema", "linhas"])
        i.to_excel(xw, sheet_name="Inconsistências", index=False)
        ws = xw.sheets["Inconsistências"]
        for j, col in enumerate(i.columns):
            ws.write(0, j, col, h)
        ws.set_column(0, 0, 20); ws.set_column(1, 1, 45); ws.set_column(2, 2, 90); ws.set_column(3, 3, 10)


def _tabela_html(df: pd.DataFrame) -> str:
    cols = list(df.columns)
    num = [c for c in cols if pd.api.types.is_numeric_dtype(df[c])]
    # barra visual na primeira coluna numérica que não é percentual
    barra = next((c for c in num if not str(c).startswith("%") and c not in ("Acuracidade", "Ocupação", "OTD")), None)
    mx = df[barra].abs().max() if barra is not None and len(df) else 0
    linhas = []
    for _, r in df.iterrows():
        tds = []
        for c in cols:
            v = r[c]
            if pd.isna(v):
                s = "—"
            elif c in num:
                if str(c).startswith("%") or c in ("Acuracidade", "Ocupação", "OTD", "% divergência", "% acumulado vagas"):
                    s = fmt_valor(float(v), "%")
                else:
                    s = fmt_valor(float(v), "")
            else:
                s = html.escape(str(v))
            if c == barra and mx:
                w = abs(float(v)) / mx * 100 if not pd.isna(v) else 0
                s = f'<div class="bar"><span style="width:{w:.1f}%"></span><em>{s}</em></div>'
            tds.append(f'<td class="{"n" if c in num else ""}">{s}</td>')
        linhas.append("<tr>" + "".join(tds) + "</tr>")
    cab = "".join(f"<th>{html.escape(str(c))}</th>" for c in cols)
    return f'<div class="tw"><table><thead><tr>{cab}</tr></thead><tbody>{"".join(linhas)}</tbody></table></div>'


def salvar_html(R: Relatorio, caminho: Path, meta: dict):
    temas = list(dict.fromkeys([k["tema"] for k in R.kpis]))
    abas, paineis = [], []
    for n, t in enumerate(temas):
        tid = f"t{n}"
        abas.append(f'<button class="tab{" on" if n == 0 else ""}" data-t="{tid}">{html.escape(t)}</button>')
        cards = "".join(
            f'<div class="card" title="{html.escape(k["formula"])}&#10;{html.escape(k["fonte"])}"><div class="v">{html.escape(fmt_valor(k["valor"], k["unidade"]))}</div>'
            f'<div class="k">{html.escape(k["kpi"])}</div><div class="f">{html.escape(k["formula"])}</div></div>'
            for k in R.kpis if k["tema"] == t)
        tabs = "".join(f'<section><h3>{html.escape(nome)}</h3>{_tabela_html(df)}</section>'
                       for nome, (tema, df) in R.tabelas.items() if tema == t)
        paineis.append(f'<div class="painel{" on" if n == 0 else ""}" id="{tid}"><div class="cards">{cards}</div>{tabs}</div>')
    tid = f"t{len(temas)}"
    abas.append(f'<button class="tab" data-t="{tid}">Validação</button>')
    paineis.append(f'<div class="painel" id="{tid}"><section><h3>Validação das fontes</h3>{_tabela_html(pd.DataFrame(R.validacao))}</section>'
                   f'<section><h3>Inconsistências sinalizadas</h3>{_tabela_html(pd.DataFrame(R.inconsist))}</section></div>')
    doc = f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>KPIs Filial GLP</title><style>
:root{{--bg:#f5f7fa;--card:#fff;--tx:#1b2a3a;--mu:#60707f;--ac:#1f6feb;--ln:#dde3ea;--bar:#cfe0fb}}
:root[data-tema=future]{{--bg:#070b16;--card:rgba(20,32,60,.75);--tx:#e6f1ff;--mu:#8aa4c8;--ac:#22d3ee;--ln:#1e3a5f;--bar:rgba(34,211,238,.25)}}
*{{box-sizing:border-box}}body{{margin:0;font:14px/1.4 Segoe UI,Roboto,Arial,sans-serif;background:var(--bg);color:var(--tx)}}
header{{padding:16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--ln)}}
h1{{font-size:20px;margin:0}}.meta{{color:var(--mu);font-size:12px}}
nav{{display:flex;flex-wrap:wrap;gap:6px;padding:10px 16px}}.tab{{border:1px solid var(--ln);background:var(--card);color:var(--tx);padding:6px 12px;border-radius:16px;cursor:pointer}}
.tab.on{{background:var(--ac);color:#fff;border-color:var(--ac)}}.painel{{display:none;padding:0 16px 24px}}.painel.on{{display:block}}
.cards{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(170px,100%),1fr));gap:10px;margin:8px 0 16px}}
.card{{background:var(--card);border:1px solid var(--ln);border-radius:10px;padding:12px}}
:root[data-tema=future] .card{{box-shadow:0 0 12px rgba(34,211,238,.15)}}
.v{{font-size:22px;font-weight:700;color:var(--ac)}}.k{{font-weight:600;margin-top:2px}}.f{{color:var(--mu);font-size:11px;margin-top:4px}}
h3{{font-size:15px;margin:18px 0 6px}}.tw{{overflow-x:auto;background:var(--card);border:1px solid var(--ln);border-radius:8px}}
table{{border-collapse:collapse;width:100%;font-size:12.5px}}th,td{{padding:6px 8px;border-bottom:1px solid var(--ln);text-align:left;white-space:nowrap}}
th{{position:sticky;top:0;background:var(--card);color:var(--mu)}}td.n{{text-align:right}}
.bar{{position:relative;min-width:110px}}.bar span{{position:absolute;left:0;top:0;bottom:0;background:var(--bar);border-radius:3px}}.bar em{{position:relative;font-style:normal}}
select{{padding:4px;border-radius:6px}}@media print{{nav,select{{display:none}}.painel{{display:block}}}}
</style></head><body>
<header><div><h1>Relatório de KPIs · Filial GLP</h1><div class="meta">Gerado em {meta['gerado']} · Período: {meta['periodo']} · {len(R.kpis)} KPIs · {len(R.inconsist)} inconsistências sinalizadas</div></div>
<label class="meta">Tema <select id="tema"><option value="clean">Clean</option><option value="future">Future</option></select></label></header>
<nav>{''.join(abas)}</nav>{''.join(paineis)}
<script>
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{{document.querySelectorAll('.tab,.painel').forEach(e=>e.classList.remove('on'));b.classList.add('on');document.getElementById(b.dataset.t).classList.add('on')}});
const s=document.getElementById('tema');s.onchange=()=>{{document.documentElement.dataset.tema=s.value;try{{localStorage.setItem('temaKpi',s.value)}}catch(e){{}}}};
try{{const t=localStorage.getItem('temaKpi');if(t){{s.value=t;s.onchange()}}}}catch(e){{}}
</script></body></html>"""
    caminho.write_text(doc, encoding="utf-8")


# --------------------------------------------------------------------------
def main(argv=None):
    ap = argparse.ArgumentParser(description="Gera o relatório de KPIs da Filial GLP (Excel + HTML).")
    ap.add_argument("--entrada", type=Path, default=ENTRADA_PADRAO, help="pasta com as planilhas (somente leitura)")
    ap.add_argument("--saida", type=Path, default=SAIDA_PADRAO, help="pasta onde salvar os relatórios")
    ap.add_argument("--inicio", type=pd.Timestamp, default=None, help="data inicial AAAA-MM-DD (filtra eventos datados)")
    ap.add_argument("--fim", type=pd.Timestamp, default=None, help="data final AAAA-MM-DD")
    ap.add_argument("--hoje", type=pd.Timestamp, default=pd.Timestamp.today().normalize(), help="data de referência para idade/validade")
    a = ap.parse_args(argv)

    if a.saida.resolve() == a.entrada.resolve():
        sys.exit("A pasta de saída não pode ser a mesma da entrada.")
    a.saida.mkdir(parents=True, exist_ok=True)
    R = Relatorio()
    etapas = [
        ("Transferências", lambda: kpis_transferencias(R, a.entrada, a.inicio, a.fim)),
        ("Ocupação", lambda: kpis_ocupacao(R, a.entrada, a.hoje)),
        ("Movimentações", lambda: kpis_movimentacoes(R, a.entrada, a.inicio, a.fim)),
        ("Recebimento", lambda: kpis_recebimento(R, a.entrada, a.inicio, a.fim)),
        ("Expedição", lambda: kpis_expedicao(R, a.entrada, a.inicio, a.fim)),
        ("Devoluções", lambda: kpis_devolucoes(R, a.entrada, a.inicio, a.fim, a.hoje)),
        ("Saldo e outros", lambda: kpis_saldo_outros(R, a.entrada)),
    ]
    for nome, fn in etapas:
        try:
            fn()
            print(f"ok  {nome}")
        except FileNotFoundError as e:
            R.inc(nome, str(e.filename), "Arquivo não encontrado — tema pulado", 1)
            print(f"--  {nome}: arquivo não encontrado ({e.filename})")
        except Exception as e:  # um tema com problema não derruba o relatório
            R.inc(nome, "-", f"Erro ao calcular: {type(e).__name__}: {e}", 1)
            print(f"ERRO {nome}: {type(e).__name__}: {e}")

    agora = datetime.now()
    per = "todo o histórico" if a.inicio is None and a.fim is None else \
        f"{a.inicio.date() if a.inicio is not None else 'início'} a {a.fim.date() if a.fim is not None else 'hoje'}"
    meta = dict(gerado=agora.strftime("%d/%m/%Y %H:%M"), periodo=per, hoje=a.hoje.strftime("%d/%m/%Y"))
    nome = f"relatorio_kpis_{agora:%Y%m%d_%H%M}"
    salvar_excel(R, a.saida / f"{nome}.xlsx", meta)
    salvar_html(R, a.saida / f"{nome}.html", meta)
    print(f"\n{len(R.kpis)} KPIs · {len(R.tabelas)} tabelas · {len(R.inconsist)} inconsistências")
    print(f"Excel: {a.saida / (nome + '.xlsx')}\nHTML : {a.saida / (nome + '.html')}")


if __name__ == "__main__":
    main()

"""VIGIA DO RECEBIMENTO (laboratório, thread 09) -- três checagens da TRANSF. EG-GLP e do
controle da Michele, só leitura:

  1. First-pass yield (FPY): % de NFT recebidas sem divergência em nenhuma das duas fontes
     (DIF. na TRANSF ou "SIM(X)" no controle da Michele).
  2. Lacre e lotação: lacre usado em mais de uma NFT e carreta com mais de 24 paletes
     (QTD PALETES do ENVIO). É aviso, não bloqueio.
  3. Pendentes: NFT sem QTDA RECEB., com idade em dias até a data de corte.

Uso:
    python vigia_recebimento.py --pasta /mnt/project-files --corte 20/10/2026
Saída: vigia_recebimento_<corte>.xlsx na pasta deste script.
"""
from __future__ import annotations

import argparse
from pathlib import Path

import pandas as pd

LOTACAO = 24


def _data(v):
    """Data da planilha; ano digitado com 5 dígitos ("20026") é lido como 2026 e sinalizado."""
    if isinstance(v, pd.Timestamp) or hasattr(v, "year"):
        return pd.Timestamp(v), False
    s = str(v)
    return pd.to_datetime(s.replace("20026", "2026"), dayfirst=True, errors="coerce"), "20026" in s


def ler(pasta: Path):
    arq = pasta / "TRANSF. EG-GLP 2026.xlsx"
    c = pd.read_excel(arq, sheet_name="CONTROLE DE TRANSF. EG X GLP")
    c = c[c["NFT"].notna() & c["CÓDIGO"].notna()].copy()
    d = c["DATA"].map(_data)
    c["dt"], c["ano5"] = d.str[0], d.str[1]
    c["env"] = pd.to_numeric(c["QTD. ENVIADA"], errors="coerce")
    c["rec"] = pd.to_numeric(c["QTDA RECEB."], errors="coerce")
    e = pd.read_excel(arq, sheet_name="CONTROLE DE TRANSF - ENVIO", header=1)
    e = e[e["N° NF"].notna()].copy()
    abas = pd.read_excel(pasta / "controle_de_entrada_michele.xlsx", sheet_name=None, header=2)
    m = pd.concat([a.iloc[:, :5].set_axis(["DATA", "NF", "FORN", "DIV", "QUAL"], axis=1) for a in abas.values()])
    m = m[m["NF"].notna()]
    m["div"] = m["DIV"].astype(str).str.replace(" ", "").str.upper().str.startswith("SIM(X")
    return c, e, m


def fpy(c, m):
    g = c[c["rec"].notna()].groupby("NFT").agg(dt=("dt", "min"), dif_transf=("rec", "size"))
    g["dif_transf"] = c[c["rec"].notna()].assign(x=lambda x: x.rec != x.env).groupby("NFT")["x"].any()
    div_m = set(pd.to_numeric(m.loc[m["div"], "NF"], errors="coerce").dropna())
    g["dif_michele"] = pd.to_numeric(g.index, errors="coerce").isin(div_m)
    g["primeira_ok"] = ~(g.dif_transf | g.dif_michele)
    mes = g.groupby(g.dt.dt.to_period("M")).agg(NFT=("primeira_ok", "size"), ok=("primeira_ok", "sum"))
    mes["FPY"] = (mes.ok / mes.NFT).round(3)
    return g.reset_index(), mes.reset_index().astype({"dt": str})


def lacre_lotacao(c, e):
    v = c.groupby("NFT").agg(dt=("dt", "min"), lacres=("LACRE", lambda s: sorted({str(x).strip() for x in s.dropna()})))
    lx = v.explode("lacres").dropna(subset=["lacres"])
    lx = lx[~lx.lacres.isin(["", "-", "0", "nan"])]
    rep = lx.groupby("lacres").filter(lambda g: len(g) > 1).reset_index().sort_values(["lacres", "dt"])
    e["paletes"] = pd.to_numeric(e["QTD PALETES"], errors="coerce")
    acima = e[e.paletes > LOTACAO][["DATA ", "N° NF", "PLACA", "paletes"]]
    sem = e[e.paletes.isna()][["DATA ", "N° NF", "PLACA", "QTD PALETES"]]
    return rep, acima, sem


def pendentes(c, corte):
    p = c[c["rec"].isna()].groupby("NFT").agg(dt=("dt", "min"), linhas=("NFT", "size"), un=("env", "sum"),
                                             resp_envio=("RESPONSÁVEL ", "first"))
    p["idade_dias"] = (corte - p.dt).dt.days
    p["faixa"] = pd.cut(p.idade_dias, [-1, 2, 7, 30, 9999], labels=["até 2", "3 a 7", "8 a 30", "> 30"])
    return p.sort_values("idade_dias", ascending=False).reset_index()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pasta", default="/mnt/project-files")
    ap.add_argument("--corte", default=None, help="dd/mm/aaaa; padrão = maior DATA da TRANSF")
    a = ap.parse_args()
    c, e, m = ler(Path(a.pasta))
    corte = pd.to_datetime(a.corte, dayfirst=True) if a.corte else c.dt.max()
    nft, mes = fpy(c, m)
    rep, acima, sem = lacre_lotacao(c, e)
    pend = pendentes(c, corte)
    saida = Path(__file__).with_name(f"vigia_recebimento_{corte:%Y%m%d}.xlsx")
    with pd.ExcelWriter(saida) as w:
        mes.to_excel(w, sheet_name="FPY por mês", index=False)
        nft.to_excel(w, sheet_name="FPY por NFT", index=False)
        rep.to_excel(w, sheet_name="Lacre repetido", index=False)
        acima.to_excel(w, sheet_name=f"Acima de {LOTACAO} paletes", index=False)
        sem.to_excel(w, sheet_name="Sem qtd paletes", index=False)
        pend.to_excel(w, sheet_name="Pendentes", index=False)
    # conferência
    print(f"linhas CONTROLE {len(c)} | NFT {c.NFT.nunique()} | ano '20026' {int(c.ano5.sum())}")
    print(f"FPY geral {nft.primeira_ok.mean():.1%} ({int(nft.primeira_ok.sum())}/{len(nft)})")
    print(mes.to_string(index=False))
    print(f"lacres repetidos {rep.lacres.nunique()} em {rep.NFT.nunique()} NFT | ENVIO > {LOTACAO} paletes: {len(acima)} | sem qtd: {len(sem)}")
    print(f"pendentes {len(pend)} NFT | {pend.faixa.value_counts().sort_index().to_dict()}")
    print("salvo:", saida)


if __name__ == "__main__":
    main()

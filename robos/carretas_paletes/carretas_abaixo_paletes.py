"""Carretas EG x GLP que chegaram com menos de N paletes por viagem.

Fonte: aba "CONTROLE DE TRANSF - ENVIO" da TRANSF. EG-GLP (uma linha por carreta
enviada, com QTD PALETES). A aba de itens (EG X GLP) não serve para isso: a coluna
PALETE ali é o número do palete do item, não o total da carreta.

Chave da viagem: DATA + PLACA + LACRE (o lacre fecha o baú de uma carreta).
- NF sozinha falha: há NFs repetidas em viagens diferentes e viagens com 2 NFs ("431994/431995").
- PLACA + DATA falha: a mesma carreta faz até 3 viagens por dia (uma por turno).
- Linhas com a mesma chave e mesma NF/valor/paletes = digitação dupla -> conta 1 vez.
- Linhas com a mesma chave e conteúdo diferente = mesma carreta lançada em 2 linhas -> soma paletes.

Uso:
    python carretas_abaixo_paletes.py --entrada "TRANSF. EG-GLP 2026.xlsx" [--limite 20]
        [--origem BRG|TERCEIRO] [--inicio 2026-07-01] [--fim 2026-10-31] [--saida pasta]

Robô de 1 clique: rodar_carretas.bat (pede a planilha ou recebe ela arrastada em cima do .bat).

Saída (padrão Documentos/Relatorios/Carretas): carretas_abaixo_<limite>_<AAAAMMDD_HHMM>.xlsx (Resumo, Abaixo, Base; aba oculta Inconsistencias).
A planilha de entrada é aberta só para leitura.
"""
import argparse
import os
import re
from datetime import datetime
from pathlib import Path

import pandas as pd

ABA = "CONTROLE DE TRANSF - ENVIO"
CHAVE = ["DATA", "PLACA", "LACRE"]
MESES = ["", "jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
VERMELHO, VINHO, VERDE, FUNDO, LINHA, TEXTO = "#E60000", "#7A1414", "#1B8A5A", "#F7F7F7", "#E0DCD9", "#221A16"


def ler(entrada):
    df = pd.read_excel(entrada, sheet_name=ABA, header=1, engine="calamine", dtype=object)
    df.columns = [str(c).strip() for c in df.columns]
    df = df[["DATA", "ORIGEM", "DESTINO", "TURNO", "PLACA", "MOTORISTA", "N° NF", "TOTAL R$ NF", "QTD PALETES", "LACRE"]]
    df = df.rename(columns={"N° NF": "NF", "TOTAL R$ NF": "VALOR NF", "QTD PALETES": "PALETES"})
    df.insert(0, "LINHA EXCEL", df.index + 3)  # cabeçalho na linha 2
    return df[df[["DATA", "PLACA", "NF"]].notna().any(axis=1)].copy()


def _data(v):
    """Datas reais ou texto dd/mm/aaaa; ano digitado errado (1026, 20026) vira 2026 e é sinalizado."""
    if isinstance(v, datetime):
        return pd.Timestamp(v), None
    m = re.match(r"^\s*(\d{1,2})/(\d{1,2})/(\d{4,5})\s*$", str(v))
    if not m:
        return pd.NaT, f"data inválida: {v!r}"
    d, mes, ano = map(int, m.groups())
    nota = None
    if ano in (1026, 20026):
        nota, ano = f"ano digitado {m.group(3)} -> 2026", 2026
    return pd.Timestamp(ano, mes, d), nota


def limpar(df, capacidade=26):
    incons = []

    def sinal(linha, tipo, detalhe):
        incons.append({"LINHA EXCEL": linha, "TIPO": tipo, "DETALHE": detalhe})

    datas = df["DATA"].map(_data)
    df["DATA"] = pd.to_datetime(datas.str[0])
    for linha, (_, nota) in zip(df["LINHA EXCEL"], datas):
        if nota:
            sinal(linha, "data corrigida" if "->" in nota else "data inválida", nota)

    pal = pd.to_numeric(df["PALETES"], errors="coerce")
    for linha, bruto in df.loc[pal.isna(), ["LINHA EXCEL", "PALETES"]].values:
        sinal(linha, "paletes sem número (fora da conta)", repr(bruto))
    df["PALETES"] = pal
    for col in ("PLACA", "LACRE", "NF"):
        df[col] = df[col].fillna("").astype(str).str.strip().str.upper()
    for linha in df.loc[df["PLACA"] == "", "LINHA EXCEL"]:
        sinal(linha, "placa vazia (viagem contada pela data + lacre)", "")
    df["MES"] = df["DATA"].dt.to_period("M")

    nf_lacre = df[df["LACRE"] == df["NF"]]
    for linha, nf in nf_lacre[["LINHA EXCEL", "NF"]].values:
        sinal(linha, "lacre igual à NF", f"NF {nf} digitada no lacre")

    base = df.dropna(subset=["DATA", "PALETES"])
    dup = base.duplicated(CHAVE + ["NF", "VALOR NF", "PALETES"], keep="first")
    for linha, nf in base.loc[dup, ["LINHA EXCEL", "NF"]].values:
        sinal(linha, "linha duplicada (contada 1 vez)", f"NF {nf}")
    base = base[~dup]

    # mesma chave somando mais que cabe numa carreta = lacre repetido em viagens diferentes
    soma = base.groupby(CHAVE)["PALETES"].transform("sum")
    base = base.assign(_SUB=base.groupby(CHAVE).cumcount().where(soma > capacidade, 0))
    for chave, g in base[soma > capacidade].groupby(CHAVE):
        sinal(", ".join(map(str, g["LINHA EXCEL"])), f"mesmo lacre em viagens diferentes (soma > {capacidade}; contadas separadas)",
              f"{chave[1]} lacre {chave[2]}: {' + '.join(str(int(x)) for x in g['PALETES'])} paletes")

    viagens = (base.groupby(CHAVE + ["_SUB"], as_index=False, sort=False)
               .agg(MES=("MES", "first"), ORIGEM=("ORIGEM", "first"), TURNO=("TURNO", "first"),
                    MOTORISTA=("MOTORISTA", "first"), NF=("NF", " / ".join),
                    VALOR_NF=("VALOR NF", lambda s: pd.to_numeric(s, errors="coerce").sum()),
                    PALETES=("PALETES", "sum"), LINHAS=("LINHA EXCEL", "count"),
                    LINHA_EXCEL=("LINHA EXCEL", lambda s: ", ".join(map(str, s)))))
    for _, v in viagens[viagens["LINHAS"] > 1].iterrows():
        sinal(v["LINHA_EXCEL"], "mesma carreta em 2+ linhas (paletes somados)",
              f"{v['PLACA']} lacre {v['LACRE']}: {int(v['PALETES'])} paletes")

    nf_rep = base[base["NF"].duplicated(keep=False)]
    for nf, g in nf_rep.groupby("NF"):
        if g[CHAVE].drop_duplicates().shape[0] > 1:
            sinal(", ".join(map(str, g["LINHA EXCEL"])), "NF repetida em viagens diferentes (aviso)", f"NF {nf}")

    viagens = viagens.drop(columns="_SUB").rename(columns={"VALOR_NF": "VALOR NF", "LINHA_EXCEL": "LINHA EXCEL"})
    return df, viagens.sort_values(["DATA", "PLACA"]).reset_index(drop=True), pd.DataFrame(incons)


def resumo_mes(v, limite):
    g = v.groupby("MES")
    r = pd.DataFrame({
        "Viagens": g.size(),
        f"Abaixo de {limite}": g["PALETES"].apply(lambda s: (s < limite).sum()),
        "Paletes": g["PALETES"].sum(),
        f"Paletes faltando p/ {limite}": g["PALETES"].apply(lambda s: (limite - s[s < limite]).sum()),
    })
    r["% abaixo"] = r[f"Abaixo de {limite}"] / r["Viagens"]
    r["Média paletes/viagem"] = r["Paletes"] / r["Viagens"]
    r.index = [f"{MESES[p.month]}/{p.year}" for p in r.index]
    tot = r.sum(numeric_only=True)
    tot["% abaixo"] = tot[f"Abaixo de {limite}"] / tot["Viagens"]
    tot["Média paletes/viagem"] = tot["Paletes"] / tot["Viagens"]
    r.loc["TOTAL"] = tot
    return r.reset_index(names="Mês")


def gravar(caminho, viagens, abaixo, mes, incons, limite, linhas_lidas):
    colunas = ["DATA", "MES", "ORIGEM", "TURNO", "PLACA", "MOTORISTA", "NF", "LACRE", "PALETES", "VALOR NF", "LINHA EXCEL"]
    with pd.ExcelWriter(caminho, engine="xlsxwriter", datetime_format="dd/mm/yyyy") as xw:
        wb = xw.book
        f_tit = wb.add_format({"bold": True, "font_size": 18, "font_color": VINHO, "font_name": "Oswald"})
        f_sub = wb.add_format({"font_color": "#6B5F58"})
        f_kpi = wb.add_format({"bold": True, "font_size": 28, "font_color": VERMELHO, "align": "center", "bg_color": "white", "border": 1, "border_color": LINHA})
        f_kpl = wb.add_format({"font_color": "#6B5F58", "align": "center", "bg_color": "white", "border": 1, "border_color": LINHA})
        f_cab = wb.add_format({"bold": True, "font_color": "white", "bg_color": VERMELHO, "border": 1, "border_color": LINHA})
        f_pct = wb.add_format({"num_format": "0.0%"})
        f_dec = wb.add_format({"num_format": "0.0"})
        f_bg = wb.add_format({"bg_color": FUNDO})

        # Resumo
        ws = wb.add_worksheet("Resumo")
        ws.set_column("A:Z", None, f_bg)
        ws.hide_gridlines(2)
        ws.set_column("A:A", 2, f_bg)
        ws.set_column("B:H", 17, f_bg)
        ws.write("B2", f"Carretas EG x GLP com menos de {limite} paletes", f_tit)
        per = f"{viagens['DATA'].min():%d/%m/%Y} a {viagens['DATA'].max():%d/%m/%Y}"
        ws.write("B3", f"Período {per} · chave da viagem: data + placa + lacre", f_sub)
        t = mes.iloc[-1]
        kpis = [(int(t[f"Abaixo de {limite}"]), f"viagens < {limite} paletes"), (int(t["Viagens"]), "viagens no total"),
                (f"{t['% abaixo']:.1%}", "das viagens"), (f"{t['Média paletes/viagem']:.1f}", "paletes/viagem")]
        for i, (val, rot) in enumerate(kpis):
            c = 1 + i
            ws.set_row(4, 42)
            ws.write(4, c, val, f_kpi)
            ws.write(5, c, rot, f_kpl)
        ini = 8
        for j, col in enumerate(mes.columns):
            ws.write(ini - 1, 1 + j, col, f_cab)
        for i, row in mes.iterrows():
            ult = i == len(mes) - 1
            for j, col in enumerate(mes.columns):
                fmt = f_pct if col == "% abaixo" else f_dec if col.startswith("Média") else None
                if ult:
                    fmt = wb.add_format({"bold": True, "bg_color": FUNDO, "top": 2, "top_color": VINHO,
                                         **({"num_format": "0.0%"} if col == "% abaixo" else {"num_format": "0.0"} if col.startswith("Média") else {})})
                ws.write(ini + i, 1 + j, row[col], fmt)
        n = len(mes) - 1
        ch = wb.add_chart({"type": "column", "subtype": "stacked"})
        ch.add_series({"name": f"< {limite} paletes", "categories": ["Resumo", ini, 1, ini + n - 1, 1],
                       "values": ["Resumo", ini, 3, ini + n - 1, 3], "fill": {"color": VERMELHO}, "data_labels": {"value": True}})
        ws.write_column(ini, 10, (mes["Viagens"] - mes[f"Abaixo de {limite}"]).iloc[:n])
        ws.set_column("K:K", None, None, {"hidden": True})
        ch.add_series({"name": f"{limite}+ paletes", "categories": ["Resumo", ini, 1, ini + n - 1, 1],
                       "values": ["Resumo", ini, 10, ini + n - 1, 10], "fill": {"color": LINHA}})
        ch.set_title({"name": "Viagens por mês", "name_font": {"color": VINHO, "size": 12}})
        ch.set_legend({"position": "bottom"})
        ch.show_hidden_data()
        ch.set_y_axis({"major_gridlines": {"visible": False}})
        ch.set_chartarea({"border": {"none": True}})
        ws.insert_chart(ini + n + 4, 1, ch, {"x_scale": 1.6, "y_scale": 1.1})
        ws.write(ini + n + 2, 1, f"Linhas lidas na aba ENVIO: {linhas_lidas} · inconsistências: {len(incons)} (aba oculta)", f_sub)

        for nome, d in ((f"Abaixo de {limite}", abaixo), ("Base viagens", viagens)):
            d = d[colunas].copy()
            d["MES"] = d["MES"].astype(str)
            d.to_excel(xw, sheet_name=nome, index=False)
            s = xw.sheets[nome]
            for j, c in enumerate(colunas):
                s.write(0, j, c, f_cab)
            s.set_column(0, len(colunas) - 1, 13)
            s.set_column("F:F", 16)
            s.set_column("G:G", 18)
            s.autofilter(0, 0, len(d), len(colunas) - 1)
            s.freeze_panes(1, 0)
            s.conditional_format(1, 8, len(d), 8, {"type": "data_bar", "bar_color": VERMELHO, "bar_solid": True,
                                                   "min_type": "num", "min_value": 0, "max_type": "num", "max_value": max(26, limite)})
        incons.to_excel(xw, sheet_name="Inconsistencias", index=False)
        xw.sheets["Inconsistencias"].set_column("A:C", 40)
        xw.sheets["Inconsistencias"].hide()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--entrada", required=True, help="caminho da TRANSF. EG-GLP .xlsx")
    ap.add_argument("--limite", type=int, default=20, help="conta viagens com MENOS que este nº de paletes (padrão 20)")
    ap.add_argument("--capacidade", type=int, default=26, help="máx. de paletes numa carreta; acima disso a chave repetida vira viagens separadas")
    ap.add_argument("--origem", help="filtra ORIGEM (ex.: BRG ou TERCEIRO); padrão: todas")
    ap.add_argument("--inicio", help="data inicial AAAA-MM-DD")
    ap.add_argument("--fim", help="data final AAAA-MM-DD")
    ap.add_argument("--saida", default=str(Path.home() / "Documents" / "Relatorios" / "Carretas"), help="pasta do Excel de saída")
    ap.add_argument("--abrir", action="store_true", help="abre o Excel no fim (Windows)")
    a = ap.parse_args()

    bruto = ler(a.entrada)
    _, viagens, incons = limpar(bruto, a.capacidade)
    if a.origem:
        viagens = viagens[viagens["ORIGEM"].astype(str).str.upper() == a.origem.upper()]
    if a.inicio:
        viagens = viagens[viagens["DATA"] >= pd.Timestamp(a.inicio)]
    if a.fim:
        viagens = viagens[viagens["DATA"] <= pd.Timestamp(a.fim)]
    abaixo = viagens[viagens["PALETES"] < a.limite]
    mes = resumo_mes(viagens, a.limite)

    # conferência: paletes da base = paletes lidos - duplicadas - sem número
    dup_pal = 0
    if not incons.empty:
        linhas_dup = incons.loc[incons["TIPO"].str.startswith("linha duplicada"), "LINHA EXCEL"]
        dup_pal = pd.to_numeric(bruto.set_index("LINHA EXCEL").loc[linhas_dup, "PALETES"], errors="coerce").sum()
    if not (a.origem or a.inicio or a.fim):
        lidos = pd.to_numeric(bruto["PALETES"], errors="coerce").sum()
        assert lidos - dup_pal == viagens["PALETES"].sum(), "soma de paletes não fecha"
        assert mes.iloc[-1]["Viagens"] == len(viagens) and mes.iloc[-1][f"Abaixo de {a.limite}"] == len(abaixo)

    pasta = Path(a.saida)
    pasta.mkdir(parents=True, exist_ok=True)
    arq = pasta / f"carretas_abaixo_{a.limite}_{datetime.now():%Y%m%d_%H%M}.xlsx"
    gravar(arq, viagens, abaixo, mes, incons, a.limite, len(bruto))

    print(f"Linhas lidas: {len(bruto)} | viagens: {len(viagens)} | abaixo de {a.limite} paletes: {len(abaixo)} "
          f"({len(abaixo) / len(viagens):.1%})")
    print(mes.to_string(index=False))
    if not incons.empty:
        print("\nInconsistências:")
        print(incons.to_string(index=False))
    print(f"\nArquivo: {arq}")
    if a.abrir and hasattr(os, "startfile"):
        os.startfile(arq)


if __name__ == "__main__":
    main()

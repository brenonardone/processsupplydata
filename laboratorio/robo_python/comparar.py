#!/usr/bin/env python3
"""
COMPARAR -- confere se a copia de uma planilha bate com a original (ex.: Espelho da TRANSF. EG-GLP).

Le as duas so para leitura e, aba por aba, compara:
  - numero de linhas com dado
  - soma de cada coluna numerica
  - um hash por linha (valores normalizados: datas, numeros como texto, espacos)
e lista as linhas que estao so numa das duas.

Uso:
  python comparar.py --original "C:\\...\\TRANSF. EG-GLP 2026.xlsm" --copia "C:\\...\\TRANSF. EG-GLP 2026.xlsx"
  python comparar.py --original A.xlsx --copia B.xlsx --abas "CONTROLE DE TRANSF. EG X GLP" --saida C:\\Relatorios

Saida (nunca na pasta das planilhas): comparacao_AAAAMMDD_HHMM.md (bate / nao bate + linhas divergentes). Codigo de saida 0 = bate.
"""
from __future__ import annotations

import argparse
import hashlib
import sys
from collections import Counter
from datetime import date, datetime, time
from pathlib import Path

MAX_EXEMPLOS = 20


def normalizar(v):
    """Mesmo valor escrito de jeitos diferentes vira a mesma coisa."""
    if v is None:
        return ""
    if isinstance(v, datetime):
        return v.strftime("%Y-%m-%d %H:%M:%S") if v.time() != time() else v.strftime("%Y-%m-%d")
    if isinstance(v, (date, time)):
        return v.isoformat()
    if isinstance(v, bool):
        return str(v)
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    if isinstance(v, (int, float)):
        return repr(round(v, 6))
    s = " ".join(str(v).split())
    try:                                   # numero salvo como texto
        f = float(s.replace(",", ".")) if s.count(",") <= 1 and "." not in s else float(s)
        return repr(round(int(f) if f.is_integer() else f, 6))
    except ValueError:
        return s


def ler(arq: Path, abas: list[str] | None) -> dict:
    """{aba: {"linhas": Counter(hash), "exemplo": {hash: (n_linha, valores)}, "somas": {col: soma}}}"""
    from openpyxl import load_workbook
    wb = load_workbook(arq, read_only=True, data_only=True)
    saida = {}
    try:
        for ws in wb.worksheets:
            if abas and ws.title not in abas:
                continue
            linhas, exemplo, somas, cab = Counter(), {}, Counter(), None
            for i, row in enumerate(ws.iter_rows(values_only=True), 1):
                vals = [normalizar(v) for v in (row or ())]
                while vals and vals[-1] == "":
                    vals.pop()
                if not vals:
                    continue
                if cab is None:
                    cab = vals
                    continue
                h = hashlib.md5("\x1f".join(vals).encode()).hexdigest()
                linhas[h] += 1
                exemplo.setdefault(h, (i, vals))
                for j, v in enumerate(row[:len(cab)]):
                    if isinstance(v, (int, float)) and not isinstance(v, bool):
                        somas[cab[j] or f"col{j + 1}"] += v
            saida[ws.title] = {"linhas": linhas, "exemplo": exemplo, "somas": somas, "cab": cab or []}
    finally:
        wb.close()
    return saida


def comparar(orig: dict, copia: dict) -> tuple[bool, list[str]]:
    ok, md = True, []
    for aba in sorted(set(orig) | set(copia)):
        if aba not in copia or aba not in orig:
            ok = False
            md.append(f"## {aba}\n**NÃO BATE:** aba só existe na {'original' if aba in orig else 'cópia'}.\n")
            continue
        a, b = orig[aba], copia[aba]
        na, nb = sum(a["linhas"].values()), sum(b["linhas"].values())
        so_a, so_b = a["linhas"] - b["linhas"], b["linhas"] - a["linhas"]
        somas = [(c, a["somas"].get(c, 0), b["somas"].get(c, 0)) for c in sorted(set(a["somas"]) | set(b["somas"]))]
        dif_somas = [(c, x, y) for c, x, y in somas if round(x - y, 6) != 0]
        bate = na == nb and not so_a and not so_b and not dif_somas and a["cab"] == b["cab"]
        ok &= bate
        md.append(f"## {aba}: {'BATE' if bate else 'NÃO BATE'}\n")
        md.append("| Conferência | Original | Cópia |\n|---|---|---|")
        md.append(f"| Linhas com dado | {na:,} | {nb:,} |".replace(",", "."))
        md.append(f"| Linhas só nesta planilha | {sum(so_a.values())} | {sum(so_b.values())} |")
        if a["cab"] != b["cab"]:
            md.append(f"| Cabeçalho | {' / '.join(a['cab'])} | {' / '.join(b['cab'])} |")
        for c, x, y in dif_somas:
            md.append(f"| Soma de {c} | {x:,.2f} | {y:,.2f} |")
        md.append(f"\nColunas somadas: {len(somas)} ({len(somas) - len(dif_somas)} batem).\n")
        for nome, so, d in (("original", so_a, a), ("cópia", so_b, b)):
            if so:
                md.append(f"Linhas só na {nome} (até {MAX_EXEMPLOS}):\n")
                for h in list(so)[:MAX_EXEMPLOS]:
                    n, vals = d["exemplo"][h]
                    md.append(f"- linha {n}: {' | '.join(vals)[:300]}")
                md.append("")
    return ok, md


def main() -> int:
    ap = argparse.ArgumentParser(description="Compara a cópia de uma planilha com a original")
    ap.add_argument("--original", required=True)
    ap.add_argument("--copia", required=True)
    ap.add_argument("--abas", nargs="*", help="só estas abas (padrão: todas)")
    ap.add_argument("--saida", help="pasta do relatório (padrão: Documentos\\Relatorios\\Comparar)")
    args = ap.parse_args()
    o, c = Path(args.original.strip('"')), Path(args.copia.strip('"'))
    if o.resolve() == c.resolve():
        print("Original e cópia são o mesmo arquivo.")
        return 2
    print(f"Lendo a original: {o.name} ...", flush=True)
    orig = ler(o, args.abas)
    print(f"Lendo a cópia:    {c.name} ...", flush=True)
    copia = ler(c, args.abas)
    ok, md = comparar(orig, copia)
    agora = datetime.now()
    topo = [f"# Comparação original × cópia: {'BATE' if ok else 'NÃO BATE'}\n",
            f"- Original: `{o}`\n- Cópia: `{c}`\n- Gerado em {agora:%d/%m/%Y %H:%M}\n"]
    pasta = Path(args.saida) if args.saida else Path.home() / "Documents" / "Relatorios" / "Comparar"
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / f"comparacao_{agora:%Y%m%d_%H%M}.md"
    destino.write_text("\n".join(topo + md), encoding="utf-8")
    print(f"\n{'BATE' if ok else 'NÃO BATE'} · relatório: {destino}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

"""
Gera o painel unificado Mapa + Ocupação do galpão GLP (HTML único, offline).

Fontes:
  - armazenagem_.xlsx (somente leitura): aba Capacidade (cadastro de posições WMS)
    e bases glp / arm40 / bloqueados (paletes alocados).
  - Geometria e capacidades do Mapa do Galpão (projeto de extensão), embutidas no template.
  - Ocupação do Lado B: valor informado (não existe base do Lado B nos arquivos).

Uso:
  python3 gerar_mapa_ocupacao.py [caminho_armazenagem.xlsx] [ocupadas_lado_B]

Saída: mapa_ocupacao_glp.html na mesma pasta deste script.
Dependência: openpyxl.
"""
import collections
import json
import sys
from datetime import datetime
from pathlib import Path

import openpyxl

AQUI = Path(__file__).resolve().parent
ENTRADA = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/mnt/project-files/armazenagem_.xlsx")
OCUP_B = int(sys.argv[2]) if len(sys.argv) > 2 else 4061  # informado no Mapa do Galpão (20/10/2026)
OCUP_A_MAPA = 7205  # valor que estava digitado no Mapa do Galpão
TEMPLATE = AQUI / "template_mapa_ocupacao.html"
SAIDA = AQUI / "mapa_ocupacao_glp.html"
BASES = ["base glp", "base arm40", "base bloqueados"]


def linhas(ws):
    return [r for r in ws.iter_rows(min_row=2, values_only=True) if any(v is not None for v in r)]


def main():
    wb = openpyxl.load_workbook(ENTRADA, read_only=True, data_only=True)

    # Data do último cálculo da planilha (aba Indicadores, linha 2)
    calc = None
    for r in wb["Indicadores"].iter_rows(max_row=3, values_only=True):
        for v in r:
            if isinstance(v, datetime):
                calc = v
    data_base = calc.strftime("%d/%m/%Y %H:%M") if calc else "sem data"

    # Cadastro de posições
    cap = {}
    for r in linhas(wb["Capacidade"]):
        if r[4]:
            cap[str(r[4]).strip()] = r
    inoperantes = {k for k, r in cap.items() if str(r[9] or "").strip().upper() == "X"}

    ruas = collections.OrderedDict()
    for k, r in cap.items():
        a = ruas.setdefault(r[0], {"cap": 0, "ino": 0})
        a["cap"] += 1
        a["ino"] += k in inoperantes

    # Paletes alocados -> posições ocupadas
    paletes = {}
    fora = collections.Counter()
    em_inop, uso, seriais = [], collections.Counter(), collections.Counter()
    for s in BASES:
        rs = linhas(wb[s])
        paletes[s] = len(rs)
        for r in rs:
            seriais[r[11]] += 1
            end = str(r[13]).strip() if r[13] else ""
            if end not in cap:
                tipo = "Rua Y" if end.startswith("Y") else "Chão" if end.startswith("CHAO") else "Teste" if "TESTE" in end.upper() else "Outro"
                fora[tipo] += 1
            elif end in inoperantes:
                em_inop.append(end)
            else:
                uso[end] += 1
    ocup_rua = collections.Counter(e[0] for e in uso)
    for k, a in ruas.items():
        a["oc"] = ocup_rua.get(k, 0)
    duplicados = sorted(e for e, n in uso.items() if n > 1)

    # Conferência contra o próprio painel da planilha
    flag = {k for k, r in cap.items() if r[7] == 1 and k not in inoperantes}
    total_pal = sum(paletes.values())
    ocupadas = len(uso)
    assert total_pal - sum(fora.values()) - len(em_inop) - sum(n - 1 for n in uso.values()) == ocupadas
    assert sum(a["oc"] for a in ruas.values()) == ocupadas
    assert len(cap) == sum(a["cap"] for a in ruas.values())

    dados = {
        "data_base": data_base,
        "fonte": ENTRADA.name,
        "ruas": [[k, a["cap"], a["ino"], a["oc"]] for k, a in ruas.items()],
        "paletes": paletes,
        "fora": dict(fora),
        "em_inop": sorted(em_inop),
        "duplicados": duplicados,
        "seriais_repetidos": sorted(str(s) for s, n in seriais.items() if n > 1),
        "ocupadas": ocupadas,
        "flag_planilha": len(flag),
        "flag_bate": flag == set(uso),
        "ocup_b": OCUP_B,
        "ocup_a_mapa": OCUP_A_MAPA,
        "gerado": datetime.now().strftime("%d/%m/%Y %H:%M"),
    }
    html = TEMPLATE.read_text(encoding="utf-8").replace("/*__DADOS__*/{}", json.dumps(dados, ensure_ascii=False))
    SAIDA.write_text(html, encoding="utf-8")

    cap_t = sum(a["cap"] for a in ruas.values())
    ino_t = sum(a["ino"] for a in ruas.values())
    print(f"Base {data_base} | posições {cap_t} | inoperantes {ino_t} | operantes {cap_t - ino_t} | ocupadas {ocupadas}")
    print(f"Paletes {paletes} = {total_pal} | fora do cadastro {dict(fora)} | em inoperante {len(em_inop)} | duplicados {duplicados}")
    print(f"Flag 'Ocupado' da planilha = {len(flag)} ({'bate' if dados['flag_bate'] else 'NÃO bate'})")
    print(f"Gerado: {SAIDA}")


if __name__ == "__main__":
    main()

"""Gabarito dos robos: planilhas sinteticas de 10 linhas (sem dado real) com os erros que ja apareceram.

Rodar antes de mexer num robo:  python -m pytest laboratorio/robo_python -q
"""
import sys
from datetime import datetime
from pathlib import Path

import pytest
from openpyxl import Workbook

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "robos" / "vistoria"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import comparar  # noqa: E402
import vistoria  # noqa: E402


def _base(caminho: Path, mexer=None) -> Path:
    wb = Workbook()
    ws = wb.active
    ws.title = "BASE"
    ws.append(["DATA", "CÓDIGO", "QTD. ENVIADA", "NFT"])
    for i in range(10):
        ws.append([datetime(2026, 9, 1 + i), 1000 + i, 100 * (i + 1), 430000 + i])
    if mexer:
        mexer(ws)
    wb.save(caminho)
    return caminho


def test_vistoria_acha_ano_20026_e_duplicada(tmp_path):
    def erros(ws):
        ws["A3"] = "01/09/20026"          # o erro real da TRANSF. EG-GLP
        ws.append(list(c.value for c in ws[11]))   # linha duplicada
    arq = _base(tmp_path / "gabarito.xlsx", erros)
    achados = []
    vistoria.vistoriar(arq, datetime(2026, 9, 12), 2, achados)
    tipos = {(a.nivel, a.tipo) for a in achados}
    assert ("Erro", "Data inválida") in tipos
    assert ("Atenção", "Linhas duplicadas") in tipos


def test_vistoria_planilha_limpa_sem_erro(tmp_path):
    achados = []
    vistoria.vistoriar(_base(tmp_path / "limpa.xlsx"), datetime(2026, 9, 12), 2, achados)
    assert not [a for a in achados if a.nivel == "Erro"]


def test_comparar_numero_em_texto(tmp_path):
    """Mesmo valor como texto: a linha bate, mas a soma acusa (texto fica fora da soma no Excel)."""
    a = _base(tmp_path / "a.xlsx")
    b = _base(tmp_path / "b.xlsx", lambda ws: ws.__setitem__("C2", "100"))
    ok, md = comparar.comparar(comparar.ler(a, None), comparar.ler(b, None))
    assert not ok
    assert "| Linhas só nesta planilha | 0 | 0 |" in md
    assert any(l.startswith("| Soma de QTD. ENVIADA") for l in md)


@pytest.mark.parametrize("mexer", [
    lambda ws: ws.__setitem__("C5", 999),          # quantidade alterada
    lambda ws: ws.delete_rows(8),                  # linha perdida
])
def test_comparar_nao_bate(tmp_path, mexer):
    a = _base(tmp_path / "a.xlsx")
    b = _base(tmp_path / "b.xlsx", mexer)
    ok, md = comparar.comparar(comparar.ler(a, None), comparar.ler(b, None))
    assert not ok and any("NÃO BATE" in l for l in md)

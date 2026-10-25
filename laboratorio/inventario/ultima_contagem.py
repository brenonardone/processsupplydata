"""Laboratório 07 · Inventário: acurácia das fichas com a regra vazio × 0 e recontagem.

Lê o JSON embutido no HTML exportado do Dashboard geral das contagens (Controle_Geral)
e recalcula a acurácia em duas versões:
  - atual: toda linha de palete contada entra (igual ao ivdCalcular() do painel);
  - última contagem: o mesmo palete (endereço + lote) contado em mais de uma ficha
    vale só pela ficha mais recente (data, id). Palete em "CHAO" não tem endereço
    único e fica como está.
Regra: contado vazio = não contado (pendente, fora da conta); 0 = contado e não achado.
Também classifica cada palete divergente para o Pareto de causa.
Só lê o arquivo; não altera nada. Uso: python ultima_contagem.py <arquivo.html>
"""
import collections
import json
import re
import sys

DIF_MIN = 1e-9


def ler_dados(caminho):
    t = open(caminho, encoding="utf8").read()
    s = re.search(r'"contagens"\s*:\s*\[', t).start() - 1
    while t[s] != "{":
        s -= 1
    d, _ = json.JSONDecoder().raw_decode(t[s:])
    cols = d["itens"]["c"]
    return d["contagens"], [dict(zip(cols, r)) for r in d["itens"]["r"]]


def acuracia(paletes):
    contados = [p for p in paletes if p["contado"] is not None]
    div = [p for p in contados if abs(p["contado"] - (p["sistema"] or 0)) > DIF_MIN]
    return len(contados), len(div), (1 - len(div) / len(contados)) if contados else None


def main(caminho):
    cabs, itens = ler_dados(caminho)
    ordem = {c["id"]: (c["data"], c["id"]) for c in cabs}
    paletes = [i for i in itens if i["tipo"] == "PALETE"]
    pendentes = sum(p["contado"] is None for p in paletes)

    # última contagem de cada endereço + lote (CHAO fica com todas as linhas)
    ultima, chao = {}, []
    for p in paletes:
        if p["contado"] is None:
            continue
        if "CHAO" in str(p["endereco"]).upper():
            chao.append(p)
            continue
        k = (p["endereco"], p["lote"])
        if k not in ultima or ordem[p["contagem_id"]] > ordem[ultima[k]["contagem_id"]]:
            ultima[k] = p
    validos = list(ultima.values()) + chao

    # causa provável de cada divergente da versão atual
    contagens_por_chave = collections.defaultdict(list)
    for p in paletes:
        if p["contado"] is not None:
            contagens_por_chave[(p["endereco"], p["lote"])].append(p)
    causa = collections.Counter()
    for p in paletes:
        if p["contado"] is None or abs(p["contado"] - (p["sistema"] or 0)) <= DIF_MIN:
            continue
        outras = contagens_por_chave[(p["endereco"], p["lote"])]
        if "CHAO" in str(p["endereco"]).upper():
            causa["Endereço genérico (CHAO)"] += 1
        elif any(abs(o["contado"] - (o["sistema"] or 0)) <= DIF_MIN for o in outras):
            causa["Achado em outra ficha (recontagem)"] += 1
        elif p["contado"] == 0:
            causa["Não achado, sem recontagem"] += 1
        else:
            causa["Diferença de quantidade"] += 1

    n1, d1, a1 = acuracia([p for p in paletes])
    n2, d2, a2 = acuracia(validos)
    print(f"Fichas: {len(cabs)} · paletes na ficha: {len(paletes)} · pendentes (vazio): {pendentes}")
    print(f"Atual:            {n1} contados, {d1} divergentes, acurácia {a1:.2%}")
    print(f"Última contagem:  {n2} contados, {d2} divergentes, acurácia {a2:.2%}")
    print("Causa provável dos divergentes (versão atual):")
    for k, v in causa.most_common():
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main(sys.argv[1])

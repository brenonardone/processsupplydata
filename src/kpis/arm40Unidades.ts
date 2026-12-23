import { linhas } from "../dados/tabelas";
import { porTexto } from "./grupo";

/** Aba "Arm40 unidades": a base é pequena (uma linha por caixa × produto ×
 * lote), então vai inteira no bundle e o cliente agrega/filtra (busca,
 * caixa selecionada, faixas de validade relativas à data de quem abre). */
export async function kpiArm40Unidades() {
  const n = (v: unknown) => parseInt(String(v ?? "0"), 10) || 0;
  const rows = linhas("arm40_unidades").sort((a, b) =>
    n(a.caixa) - n(b.caixa) || porTexto((r: any) => r.caixa)(a, b) || porTexto((r: any) => r.validade)(a, b) || porTexto((r: any) => r.codigo)(a, b));
  return {
    linhas: rows.map((r) => ({
      caixa: r.caixa,
      codigo: r.codigo,
      descricao: r.descricao,
      lote: r.lote,
      validade: r.validade,
      quantidade: Number(r.quantidade ?? 0),
      data_entrada: r.data_entrada,
      obs: r.obs,
    })),
  };
}

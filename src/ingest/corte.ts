import type { Base } from "../dados/tabelas";
import type { UploadKind } from "./registry";

/** Tabelas "de movimento" (têm uma data de negócio) e a coluna usada no
 * corte. Snapshots (estoque, capacidade, estoque de marketing, ARM40
 * unidades) ficam de fora: são a foto de agora, não histórico. Linhas sem
 * data (NULL) nunca são removidas. */
export const TABELAS_COM_DATA: { table: string; col: string; kinds: UploadKind[] }[] = [
  { table: "pedidos", col: "ped_emissao", kinds: ["expedicao_pedidos"] },
  { table: "itens_separacao", col: "data_geracao", kinds: ["expedicao_itens"] },
  { table: "movimentos", col: "data_valor", kinds: ["movimentacao"] },
  { table: "carretas", col: "data", kinds: ["recebimento"] },
  { table: "recebimento_resumo", col: "data", kinds: ["recebimento_resumo"] },
  { table: "devolucoes", col: "data_conferencia", kinds: ["devolucao"] },
  { table: "avarias", col: "data", kinds: ["avarias"] },
  { table: "recebimento_terceiros", col: "data_recebimento", kinds: ["recebimento_terceiros"] },
  { table: "inventario_ciclico", col: "data", kinds: ["inventario_ciclico"] },
  { table: "condicoes_ambientais", col: "data", kinds: ["condicoes_ambientais"] },
];

/** Remove registros datados antes de `inicio` (vazio = sem corte) nas tabelas
 * daquele tipo de envio, ou em todas. No recebimento, itens e produtos seguem
 * as NFs que restaram em `carretas`. Devolve quantas linhas saíram. */
export function aplicarCorte(b: Base, inicio: string | null, kind?: UploadKind): number {
  if (!inicio) return 0;
  let total = 0;
  for (const t of TABELAS_COM_DATA) {
    if (kind && !t.kinds.includes(kind)) continue;
    total += b.apagar(t.table, (l) => l[t.col] !== null && l[t.col] < inicio);
    if (t.table === "carretas") {
      const nfs = new Set(b.linhas("carretas").map((c) => c.nf));
      for (const dep of ["recebimento_itens", "recebimento_produtos"]) b.apagar(dep, (l) => !nfs.has(l.nf));
    }
  }
  return total;
}

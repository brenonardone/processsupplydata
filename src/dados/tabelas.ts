/** Base de dados do app: tabelas em memória (arrays de objetos), guardadas no
 * próprio navegador (IndexedDB). Não existe servidor nem banco SQL. */
export type Linha = Record<string, any>;

/** Casas decimais guardadas por coluna (as demais numéricas: 4). */
const CASAS: Record<string, number> = {
  ciclo_emissao_romaneio_dias: 3, ciclo_emissao_entrega_dias: 3, tempo_separacao_horas: 3, aging_horas: 3,
  valor_pedido: 2, valor_nf: 2, temperatura: 2,
  paletes: 0, qtd_paletes: 0, total: 0, limpar: 0, dar_entrada: 0, divergencia: 0, vaga: 0, nivel: 0,
};

function normalizar(coluna: string, v: unknown): unknown {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return null;
    const f = 10 ** (CASAS[coluna] ?? 4);
    return Math.sign(v) * (Math.round(Math.abs(v) * f + 1e-9) / f);
  }
  return v;
}

export class Base {
  tabelas: Record<string, Linha[]> = {};

  linhas(tabela: string): Linha[] {
    return (this.tabelas[tabela] ??= []);
  }

  /** `colunas` no formato "(a, b, c)", na ordem dos valores de cada linha. */
  inserir(tabela: string, colunas: string, valores: unknown[][]): number {
    const cols = colunas.replace(/[()\s]/g, "").split(",");
    const destino = this.linhas(tabela);
    for (const v of valores) {
      const l: Linha = {};
      cols.forEach((c, i) => { l[c] = normalizar(c, v[i]); });
      destino.push(l);
    }
    return valores.length;
  }

  /** Troca campos das linhas que passam no teste (linha nova no lugar da
   * antiga, para a alteração poder ser desfeita). Devolve quantas mudaram. */
  atualizar(tabela: string, teste: (l: Linha) => boolean, campos: (l: Linha) => Linha): number {
    let n = 0;
    this.tabelas[tabela] = this.linhas(tabela).map((l) => (teste(l) ? (n++, { ...l, ...campos(l) }) : l));
    return n;
  }

  /** Próximo número de uma numeração que nunca se repete. */
  proximo(nome: string): number {
    const s = { ...this.linhas("numeracao")[0] };
    s[nome] = (s[nome] ?? 0) + 1;
    this.tabelas["numeracao"] = [s];
    return s[nome];
  }

  /** Remove as linhas que passam no teste e devolve quantas saíram. */
  apagar(tabela: string, teste: (l: Linha) => boolean): number {
    const antes = this.linhas(tabela);
    this.tabelas[tabela] = antes.filter((l) => !teste(l));
    return antes.length - this.tabelas[tabela]!.length;
  }
}

/** Base em uso pelos cálculos (src/kpis). */
export const base = new Base();

/** Cópia rasa das linhas: os cálculos padronizam nomes nelas sem mexer na base. */
export const linhas = (tabela: string): Linha[] => base.linhas(tabela).map((l) => ({ ...l }));

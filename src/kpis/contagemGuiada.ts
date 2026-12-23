import { base, linhas } from "../dados/tabelas";
import { quandoBR } from "./texto";

/**
 * Contagem guiada por rua (aba Controles > Contagem guiada): o conferente
 * anda a rua um endereço por vez (lado ímpar e lado par, em ordem de módulo e
 * nível) e confirma ou registra a quantidade encontrada de cada palete do
 * estoque atual (origem PRINCIPAL). O resultado fica guardado neste aparelho.
 */

export const RUA_RE = /^[A-Z]$/;
const ENDERECO_RE = /^[A-Z][0-9]{4}$/;

export interface ItemGuiado { k: string; a: string; m: number; n: number; c: string; d: string; l: string; p: string; q: number }
export interface ResultadoGuiado { s: "ok" | "div"; f: number; by: string; t: string }

const noEstoque = (e: any) => e.origem === "PRINCIPAL" && ENDERECO_RE.test(String(e.alocado));

export async function listarRuasGuiada() {
  const rows = new Map<string, number>(), feitos = new Map<string, number>();
  for (const e of linhas("estoque")) if (noEstoque(e)) rows.set(e.alocado[0], (rows.get(e.alocado[0]) ?? 0) + 1);
  for (const c of linhas("contagem_guiada")) feitos.set(c.rua, (feitos.get(c.rua) ?? 0) + 1);
  return [...rows].sort(([a], [b]) => a.localeCompare(b)).map(([rua, itens]) => ({ rua, itens, contados: feitos.get(rua) ?? 0 }));
}

export async function dadosDaRua(rua: string) {
  const bruto = linhas("estoque")
    .filter((r) => noEstoque(r) && String(r.alocado).startsWith(rua))
    .map((r) => ({ a: String(r.alocado), m: Number(String(r.alocado).slice(1, 3)), n: Number(String(r.alocado).slice(3, 5)),
      c: String(r.codigo_produto ?? ""), d: String(r.descricao ?? ""), l: String(r.lote ?? ""), p: String(r.posicao_baixa ?? ""), q: Number(r.quantidade ?? 0) }))
    .sort((x, y) => x.m - y.m || x.n - y.n || x.c.localeCompare(y.c) || x.l.localeCompare(y.l));
  const vistos = new Map<string, number>();
  const itens: ItemGuiado[] = bruto.map((x) => {
    const base = `${x.a}|${x.c}|${x.l}`, n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return { k: n > 1 ? `${base}#${n}` : base, ...x };
  });
  const resultados: Record<string, ResultadoGuiado> = {};
  for (const r of linhas("contagem_guiada")) if (r.rua === rua) resultados[String(r.chave)] = { s: r.situacao, f: Number(r.contado), by: r.conferente ?? "", t: r.hora };
  const carga = linhas("uploads").filter((u) => u.kind === "armazenagem_estoque" && u.status === "ok").at(-1);
  return { rua, itens, resultados, estoque_em: carga ? quandoBR(carga.em) : null };
}

export interface LancamentoGuiado { k: string; s: "ok" | "div"; f: number; by?: string; t?: string }

/** Grava (ou regrava) os resultados; vale o lançamento mais recente de cada palete. */
export async function gravarResultados(rua: string, lista: LancamentoGuiado[], padrao: string) {
  let n = 0;
  for (const x of lista) {
    if (typeof x.k !== "string" || !x.k.startsWith(rua) || x.k.length > 140) continue;
    if (x.s !== "ok" && x.s !== "div") continue;
    const f = Math.trunc(Number(x.f));
    if (!Number.isFinite(f) || f < 0) continue;
    const hora = x.t && !Number.isNaN(Date.parse(x.t)) ? new Date(x.t) : new Date();
    const novo = { rua, chave: x.k, situacao: x.s, contado: f, conferente: (x.by || padrao).slice(0, 80), hora: hora.toISOString() };
    const achou = base.atualizar("contagem_guiada", (l) => l.chave === x.k, (l) => (novo.hora >= l.hora ? novo : {}));
    if (!achou) base.linhas("contagem_guiada").push(novo);
    n++;
  }
  return n;
}

export async function zerarRua(rua: string) {
  return base.apagar("contagem_guiada", (l) => l.rua === rua);
}

/** Resumo da contagem guiada para o Dashboard geral das contagens: por rua, por
 * conferente e os paletes com divergência. Só conta resultados de paletes que
 * ainda existem no estoque atual (sistema = quantidade de hoje). */
export async function resumoGuiada() {
  const ruasComResultado = [...new Set(linhas("contagem_guiada").map((c) => String(c.rua)))].sort();
  const ruas: any[] = [], divergentes: any[] = [];
  const conf = new Map<string, { contados: number; ok: number; div: number }>();
  let atualizado: string | null = null;
  for (const rua of ruasComResultado) {
    const d = await dadosDaRua(String(rua));
    atualizado ??= d.estoque_em;
    const r = { rua: String(rua), paletes: d.itens.length, contados: 0, ok: 0, div: 0, falta: 0, sobra: 0, unidades: 0 };
    for (const it of d.itens) {
      const x = d.resultados[it.k];
      if (!x) continue;
      r.contados++; r.unidades += x.f;
      const nome = x.by || "—", c = conf.get(nome) ?? { contados: 0, ok: 0, div: 0 };
      c.contados++;
      const dif = x.f - it.q;
      if (x.s === "ok" && dif === 0) { r.ok++; c.ok++; }
      else {
        r.div++; c.div++;
        if (dif < 0) r.falta += -dif; else r.sobra += dif;
        divergentes.push({ rua: r.rua, a: it.a, c: it.c, d: it.d, l: it.l, sis: it.q, cont: x.f, dif, by: x.by, t: x.t });
      }
      conf.set(nome, c);
    }
    ruas.push(r);
  }
  divergentes.sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif));
  return {
    ruas,
    conferentes: [...conf.entries()].map(([by, c]) => ({ by, ...c })).sort((a, b) => b.contados - a.contados),
    divergentes: divergentes.slice(0, 200), total_divergentes: divergentes.length, estoque_em: atualizado,
  };
}

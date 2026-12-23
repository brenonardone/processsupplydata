import { pool } from "../db/pool.js";

/**
 * Contagem guiada por rua (aba Controles > Contagem guiada): o conferente
 * anda a rua um endereço por vez (lado ímpar e lado par, em ordem de módulo e
 * nível) e confirma ou registra a quantidade encontrada de cada palete do
 * estoque atual (origem GLP). O resultado fica no servidor, compartilhado
 * entre os conferentes e aparelhos.
 */

export const RUA_RE = /^[A-Z]$/;
const ENDERECO_RE = /^[A-Z][0-9]{4}$/;

export interface ItemGuiado { k: string; a: string; m: number; n: number; c: string; d: string; l: string; p: string; q: number }
export interface ResultadoGuiado { s: "ok" | "div"; f: number; by: string; t: string }

export async function listarRuasGuiada() {
  const [rows] = await pool.query<any[]>(
    `SELECT LEFT(alocado, 1) AS rua, COUNT(*) AS itens FROM estoque
     WHERE origem = 'GLP' AND alocado REGEXP '^[A-Z][0-9]{4}$' GROUP BY LEFT(alocado, 1) ORDER BY rua`,
  );
  const [feitos] = await pool.query<any[]>("SELECT rua, COUNT(*) AS n FROM contagem_guiada GROUP BY rua");
  const nFeitos = new Map(feitos.map((r) => [String(r.rua), Number(r.n)]));
  return rows.map((r) => ({ rua: String(r.rua), itens: Number(r.itens), contados: nFeitos.get(String(r.rua)) ?? 0 }));
}

export async function dadosDaRua(rua: string) {
  const [rows] = await pool.query<any[]>(
    `SELECT alocado, codigo_produto, descricao, lote, posicao_baixa, quantidade FROM estoque
     WHERE origem = 'GLP' AND alocado LIKE ? AND alocado REGEXP '^[A-Z][0-9]{4}$'`,
    [`${rua}%`],
  );
  const bruto = rows
    .filter((r) => ENDERECO_RE.test(String(r.alocado)))
    .map((r) => ({ a: String(r.alocado), m: Number(String(r.alocado).slice(1, 3)), n: Number(String(r.alocado).slice(3, 5)),
      c: String(r.codigo_produto ?? ""), d: String(r.descricao ?? ""), l: String(r.lote ?? ""), p: String(r.posicao_baixa ?? ""), q: Number(r.quantidade ?? 0) }))
    .sort((x, y) => x.m - y.m || x.n - y.n || x.c.localeCompare(y.c) || x.l.localeCompare(y.l));
  const vistos = new Map<string, number>();
  const itens: ItemGuiado[] = bruto.map((x) => {
    const base = `${x.a}|${x.c}|${x.l}`, n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return { k: n > 1 ? `${base}#${n}` : base, ...x };
  });
  const [res] = await pool.query<any[]>(
    "SELECT chave, situacao, contado, conferente, hora FROM contagem_guiada WHERE rua = ?", [rua],
  );
  const resultados: Record<string, ResultadoGuiado> = {};
  for (const r of res) resultados[String(r.chave)] = { s: r.situacao, f: Number(r.contado), by: r.conferente ?? "", t: new Date(r.hora).toISOString() };
  const [[carga]] = await pool.query<any[]>(
    "SELECT DATE_FORMAT(uploaded_at, '%d/%m/%Y %H:%i') AS em FROM uploads WHERE kind = 'armazenagem_estoque' AND status = 'ok' ORDER BY id DESC LIMIT 1",
  );
  return { rua, itens, resultados, estoque_em: carga?.em ?? null };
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
    await pool.query(
      `INSERT INTO contagem_guiada (rua, chave, situacao, contado, conferente, hora) VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE situacao = IF(VALUES(hora) >= hora, VALUES(situacao), situacao),
         contado = IF(VALUES(hora) >= hora, VALUES(contado), contado),
         conferente = IF(VALUES(hora) >= hora, VALUES(conferente), conferente), hora = GREATEST(hora, VALUES(hora))`,
      [rua, x.k, x.s, f, (x.by || padrao).slice(0, 80), hora],
    );
    n++;
  }
  return n;
}

export async function zerarRua(rua: string) {
  const [r] = await pool.query<any>("DELETE FROM contagem_guiada WHERE rua = ?", [rua]);
  return Number(r.affectedRows ?? 0);
}

/** Resumo da contagem guiada para o Dashboard geral das contagens: por rua, por
 * conferente e os paletes com divergência. Só conta resultados de paletes que
 * ainda existem no estoque atual (sistema = quantidade de hoje). */
export async function resumoGuiada() {
  const [ruasComResultado] = await pool.query<any[]>("SELECT DISTINCT rua FROM contagem_guiada ORDER BY rua");
  const ruas: any[] = [], divergentes: any[] = [];
  const conf = new Map<string, { contados: number; ok: number; div: number }>();
  let atualizado: string | null = null;
  for (const { rua } of ruasComResultado) {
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

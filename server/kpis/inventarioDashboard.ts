import { pool } from "../db/pool.js";
import { padronizarNome, rotulosNomes } from "../nomes.js";
import { resumoGuiada } from "./contagemGuiada.js";

/**
 * Dados do Dashboard geral das contagens (aba Controles > Dashboard geral das
 * contagens): as fichas de inventarioContagem.ts em forma bruta -- cabeçalho
 * de cada contagem e o snapshot/contado de cada linha. As contas (paletes
 * contados, divergência, acuracidade, diferença, conferentes, corredores,
 * produtos) ficam num lugar só, em ivdCalcular() no dashboard.html, para o
 * mesmo cálculo valer ao vivo e no HTML exportado (offline, com os filtros
 * funcionando). Regras das contas: ver o comentário de ivdCalcular().
 */
export async function dadosDashboardContagens() {
  const [[cabs], [rows]] = await Promise.all([
    pool.query<any[]>(
      `SELECT id, titulo, DATE_FORMAT(COALESCE(data_contagem, DATE(created_at)), '%Y-%m-%d') AS data, status, conferente,
         TIME_FORMAT(hora_inicio, '%H:%i') AS hora_inicio, TIME_FORMAT(hora_termino, '%H:%i') AS hora_termino
       FROM inventario_contagens ORDER BY data, id`,
    ),
    pool.query<any[]>(
      `SELECT contagem_id, posicao_baixa, codigo_produto, descricao, tipo, endereco, lote,
         DATE_FORMAT(validade, '%Y-%m-%d') AS validade, origem, sistema, contado, obs
       FROM inventario_itens ORDER BY contagem_id, ordem, id`,
    ),
  ]);
  const guiada = await resumoGuiada();
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  const produtos: Record<string, string> = {};
  for (const r of rows) if (r.codigo_produto && !(r.codigo_produto in produtos)) produtos[r.codigo_produto] = r.descricao ?? "";
  // conferente digitado na ficha: "johnata" e "Johnata" são a mesma pessoa (server/nomes.ts)
  for (const c of cabs) c.conferente = c.conferente && String(c.conferente).trim() ? padronizarNome(c.conferente) : null;
  const conferentes = [...new Set(cabs.map((c) => String(c.conferente ?? "").trim()).filter(Boolean))];
  return {
    contagens: cabs.map((c) => ({
      id: Number(c.id), titulo: c.titulo, data: c.data, status: c.status, conferente: c.conferente ?? null,
      hora_inicio: c.hora_inicio ?? null, hora_termino: c.hora_termino ?? null,
    })),
    // colunar: uma linha por item da ficha (descrição do produto vai à parte, em `produtos`)
    itens: {
      // `obs` só serve para abrir a ficha inteira no HTML exportado (lá não existe a aba Contagem)
      c: ["contagem_id", "posicao", "codigo", "tipo", "endereco", "lote", "validade", "origem", "sistema", "contado", "obs"],
      r: rows.map((r) => [Number(r.contagem_id), String(r.posicao_baixa), r.codigo_produto ?? null, String(r.tipo), r.endereco ?? null,
        r.lote ?? null, r.validade ?? null, r.origem ?? null, num(r.sistema), num(r.contado), r.obs ? String(r.obs) : null]),
    },
    produtos,
    // conferentes sempre pelo primeiro nome (server/nomes.ts); o agrupamento é pelo nome padronizado
    nomes: rotulosNomes(conferentes),
    // Contagem guiada por rua (aba Contagem guiada): resumo por rua/conferente e paletes divergentes
    guiada: { ...guiada, nomes: rotulosNomes(guiada.conferentes.map((c) => c.by).filter((n) => n && n !== "—")) },
  };
}

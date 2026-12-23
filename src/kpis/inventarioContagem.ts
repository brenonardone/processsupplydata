import { base, linhas } from "../dados/tabelas";
import { minimo, soma } from "./grupo";
import { quando } from "./texto";

/**
 * Inventário por posição de baixa (aba Controles > Contagem). Uma contagem
 * é a ficha de uma faixa de posições de baixa (ex. A01–A05), montada do
 * estoque atual no momento em que é criada: por posição, o produto, a linha
 * de PICKING (endereço da posição de baixa no nível 01, ex. A0101), a de
 * GRANEL (o picking do B2C) -- os dois sem saldo no relatório de estoque,
 * por isso "X" no sistema -- e cada palete do produto (endereço, lote,
 * validade, quantidade). As contas:
 *   - palete: dif = contado − sistema;
 *   - produto: sistema = soma dos paletes; contado = picking + granel +
 *     paletes; dif = contado − sistema -- no resumo e na tela, só quando a
 *     posição está completa (picking, granel e todos os paletes lançados;
 *     vazio se lança 0), senão a diferença de uma contagem pela metade
 *     assusta à toa;
 *   - acuracidade = paletes contados sem divergência ÷ paletes contados.
 */

export const POSICAO_RE = /^[A-Z][0-9]{2}$/;
const MAX_POSICOES = 100;

export interface PosicaoBaixa { posicao: string; codigo: string | null; descricao: string | null; paletes: number; unidades: number }

const naturalPos = (a: string, b: string) => a.localeCompare(b, "pt-BR", { numeric: true });

/** Posições de baixa do estoque atual (formato letra + 2 dígitos), com o
 * produto e quantos paletes/unidades ele tem no estoque. */
export async function listarPosicoesBaixa(): Promise<PosicaoBaixa[]> {
  const porPos = new Map<string, any[]>();
  for (const e of linhas("estoque")) {
    if (e.posicao_baixa === null || !e.alocado) continue;
    const g = porPos.get(e.posicao_baixa) ?? []; g.push(e); porPos.set(e.posicao_baixa, g);
  }
  return [...porPos].map(([posicao, g]) => ({ posicao, codigo: minimo(g, "codigo_produto"), descricao: minimo(g, "descricao"), paletes: g.length, unidades: soma(g, "quantidade") }))
    .filter((r) => POSICAO_RE.test(String(r.posicao)))
    .map((r) => ({ posicao: String(r.posicao), codigo: r.codigo === null ? null : String(r.codigo), descricao: r.descricao ?? null,
      paletes: Number(r.paletes ?? 0), unidades: Number(r.unidades ?? 0) }))
    .sort((a, b) => naturalPos(a.posicao, b.posicao));
}

export class ErroInventario extends Error { status = 400; }

/** Posições de uma faixa [de, ate] inclusiva na ordem natural (A01 < A02 <
 * … < A10 < B01); as pontas não precisam existir: "B01 a B10" pega as
 * posições com estoque entre elas. */
export async function posicoesDaFaixa(de: string, ate: string) {
  const [lo, hi] = naturalPos(de, ate) <= 0 ? [de, ate] : [ate, de];
  const faixa = (await listarPosicoesBaixa()).filter((p) => naturalPos(p.posicao, lo) >= 0 && naturalPos(p.posicao, hi) <= 0);
  if (!faixa.length) throw new ErroInventario(`Nenhuma posição de baixa com estoque entre ${lo} e ${hi}.`);
  return faixa.map((p) => p.posicao);
}

/** "Inventário A01–A05" quando as posições são seguidas; senão a lista
 * ("Inventário A01, A07, B15" / "… +9"). */
function tituloDe(sel: string[], todas: string[]) {
  if (sel.length === 1) return `Inventário ${sel[0]}`;
  const idx = sel.map((p) => todas.indexOf(p));
  if (idx.every((v, k) => k === 0 || v === idx[k - 1] + 1)) return `Inventário ${sel[0]}–${sel[sel.length - 1]}`;
  return `Inventário ${sel.slice(0, 4).join(", ")}${sel.length > 4 ? ` +${sel.length - 4}` : ""}`;
}

/** Cria a contagem com as posições de baixa escolhidas (avulsas, em
 * qualquer ordem -- a ficha sai na ordem natural) a partir do estoque
 * atual. Devolve o id. */
export async function criarContagem(escolhidas: string[], dataContagem: string | null, usuario: string) {
  const todasPos = await listarPosicoesBaixa();
  const todas = todasPos.map((p) => p.posicao);
  const pedidas = [...new Set(escolhidas.map((p) => p.trim().toUpperCase()))];
  const sem = pedidas.filter((p) => !todas.includes(p));
  if (sem.length) throw new ErroInventario(`Sem estoque nesta(s) posição(ões) de baixa: ${sem.slice(0, 10).join(", ")}${sem.length > 10 ? "…" : ""}.`);
  if (!pedidas.length) throw new ErroInventario("Escolha pelo menos uma posição de baixa.");
  if (pedidas.length > MAX_POSICOES) throw new ErroInventario(`Escolha até ${MAX_POSICOES} posições por ficha (vieram ${pedidas.length}).`);
  const faixa = todasPos.filter((p) => pedidas.includes(p.posicao)); // já na ordem natural
  const posicoes = faixa.map((p) => p.posicao);

  const paletes = linhas("estoque").filter((e) => posicoes.includes(e.posicao_baixa) && e.alocado);
  const carga = linhas("uploads").filter((u) => u.kind === "armazenagem_estoque" && u.status === "ok").at(-1);

  const titulo = tituloDe(posicoes, todas);
  const id = base.proximo("contagem"), agora = quando();
  base.linhas("inventario_contagens").push({
    id, titulo, faixa_de: faixa[0]!.posicao, faixa_ate: faixa.at(-1)!.posicao, data_contagem: dataContagem, status: "aberta", conferente: null,
    hora_inicio: null, hora_termino: null, estoque_em: carga ? quando(carga.em) : null, criado_por: usuario, finalizado_por: null, finalizado_em: null,
    criado_em: agora, atualizado_em: agora,
  });
  const novas: unknown[][] = [];
  let ordem = 0;
  for (const p of faixa) {
    const doProduto = paletes
      .filter((r) => r.posicao_baixa === p.posicao)
      .sort((x, y) => naturalPos(String(x.alocado), String(y.alocado)) || String(x.lote ?? "").localeCompare(String(y.lote ?? "")));
    const produto = doProduto[0];
    const codigo = produto?.codigo_produto ?? p.codigo, descricao = produto?.descricao ?? p.descricao;
    // picking: a própria posição de baixa no nível 01 (A01 -> A0101)
    novas.push([id, ordem++, p.posicao, codigo, descricao, "PICKING", `${p.posicao}01`, null, null, null, null]);
    // granel: o picking do B2C, contado à parte (sem endereço no estoque)
    novas.push([id, ordem++, p.posicao, codigo, descricao, "GRANEL", null, null, null, null, null]);
    for (const r of doProduto) {
      novas.push([id, ordem++, p.posicao, r.codigo_produto ?? codigo, r.descricao ?? descricao, "PALETE", r.alocado, r.lote ?? null,
        r.data_validade ?? null, r.origem ?? null, r.quantidade === null ? null : Number(r.quantidade)]);
    }
  }
  base.inserir("inventario_itens", "(id, contagem_id, ordem, posicao_baixa, codigo_produto, descricao, tipo, endereco, lote, validade, origem, sistema, contado, obs, contado_por, contado_em)",
    novas.map((l) => [base.proximo("item_contagem"), ...l, null, null, null, null]));
  return id;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export interface ItemInventario {
  id: number; ordem: number; posicao: string; codigo: string | null; descricao: string | null; tipo: "PICKING" | "GRANEL" | "PALETE";
  endereco: string | null; lote: string | null; validade: string | null; origem: string | null;
  sistema: number | null; contado: number | null; obs: string | null; contado_por: string | null; contado_em: string | null;
}

/** Resumo de uma contagem (mesmas contas da ficha). */
export function resumir(itens: ItemInventario[]) {
  const paletes = itens.filter((i) => i.tipo === "PALETE");
  const contados = paletes.filter((i) => i.contado !== null);
  const divergentes = contados.filter((i) => Math.abs((i.contado ?? 0) - (i.sistema ?? 0)) > 1e-9);
  const posicoes = [...new Set(itens.map((i) => i.posicao))];
  let difTotal = 0, posicoesContadas = 0, posicoesDivergentes = 0;
  for (const p of posicoes) {
    const doP = itens.filter((i) => i.posicao === p);
    const pk = doP.find((i) => i.tipo === "PICKING"), gn = doP.find((i) => i.tipo === "GRANEL"), gr = doP.filter((i) => i.tipo === "PALETE");
    const completa = (!pk || pk.contado !== null) && (!gn || gn.contado !== null) && gr.every((i) => i.contado !== null);
    if (!completa) continue;
    posicoesContadas++;
    const sistema = gr.reduce((s, i) => s + (i.sistema ?? 0), 0);
    const contado = (pk?.contado ?? 0) + (gn?.contado ?? 0) + gr.reduce((s, i) => s + (i.contado ?? 0), 0);
    const dif = contado - sistema;
    difTotal += dif;
    if (Math.abs(dif) > 1e-9) posicoesDivergentes++;
  }
  return {
    posicoes: posicoes.length, posicoes_contadas: posicoesContadas, posicoes_divergentes: posicoesDivergentes,
    paletes: paletes.length, paletes_contados: contados.length, paletes_divergentes: divergentes.length,
    acuracidade: contados.length ? (contados.length - divergentes.length) / contados.length : null,
    sistema_total: paletes.reduce((s, i) => s + (i.sistema ?? 0), 0),
    dif_total: difTotal,
  };
}

export async function itensDa(id: number): Promise<ItemInventario[]> {
  const rows = linhas("inventario_itens").filter((i) => i.contagem_id === id).sort((a, b) => a.ordem - b.ordem || a.id - b.id);
  return rows.map((r) => ({
    id: Number(r.id), ordem: Number(r.ordem), posicao: String(r.posicao_baixa), codigo: r.codigo_produto ?? null, descricao: r.descricao ?? null,
    tipo: r.tipo === "PICKING" || r.tipo === "GRANEL" ? r.tipo : "PALETE", endereco: r.endereco ?? null, lote: r.lote ?? null, validade: r.validade?.slice(0, 10) ?? null,
    origem: r.origem ?? null, sistema: num(r.sistema), contado: num(r.contado), obs: r.obs ?? null,
    contado_por: r.contado_por ?? null, contado_em: r.contado_em ?? null,
  }));
}

export async function listarContagens() {
  const cabs = linhas("inventario_contagens").sort((a, b) => b.id - a.id).slice(0, 200);
  const itens = linhas("inventario_itens");
  return cabs.map((c) => {
    const doC = itens.filter((i) => i.contagem_id === c.id).map((r) => ({
      id: r.id, ordem: r.ordem, posicao: r.posicao_baixa, tipo: r.tipo, sistema: num(r.sistema), contado: num(r.contado),
    })) as unknown as ItemInventario[];
    return { ...c, resumo: resumir(doC) };
  });
}

export async function obterContagem(id: number) {
  const cab: any = linhas("inventario_contagens").find((c) => c.id === id);
  if (!cab) return null;
  const itens = await itensDa(id);
  return { ...cab, itens, resumo: resumir(itens) };
}

export async function exigirAberta(id: number) {
  const c = linhas("inventario_contagens").find((x) => x.id === id);
  if (!c) { const e = new ErroInventario("Contagem não encontrada."); e.status = 404; throw e; }
  if (c.status !== "aberta") throw new ErroInventario("Contagem finalizada: reabra (administrador) para alterar.");
}

export interface LancamentoItem { id: number; contado?: number | null; obs?: string | null }
export interface DadosContagem { conferente?: string | null; hora_inicio?: string | null; hora_termino?: string | null }

/** "08:30", "8h30", "8:30:00", Date (célula de hora do Excel) ou fração do
 * dia (número) -> "HH:MM"; vazio -> null; inválido -> undefined. */
export function lerHora(v: unknown): string | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return `${String(v.getUTCHours()).padStart(2, "0")}:${String(v.getUTCMinutes()).padStart(2, "0")}`;
  if (typeof v === "object" && v && "result" in (v as any)) return lerHora((v as any).result);
  if (typeof v === "number") {
    const min = Math.round((v % 1) * 1440) % 1440;
    return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  }
  const m = String(v).trim().match(/^(\d{1,2})\s*[:hH.]\s*(\d{2})?(?::\d{2})?\s*(?:h|hs)?$/);
  if (!m) return String(v).trim() ? undefined : null;
  const h = Number(m[1]), mi = Number(m[2] ?? 0);
  if (h > 23 || mi > 59) return undefined;
  return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
}

/** Grava conferente / hora de início / hora de término (só os campos que
 * vieram; null limpa). */
export async function salvarDados(id: number, d: DadosContagem) {
  await exigirAberta(id);
  const campos: Record<string, unknown> = {};
  if ("conferente" in d) campos.conferente = d.conferente ? String(d.conferente).trim().slice(0, 150) || null : null;
  if ("hora_inicio" in d) campos.hora_inicio = d.hora_inicio || null;
  if ("hora_termino" in d) campos.hora_termino = d.hora_termino || null;
  if (Object.keys(campos).length) base.atualizar("inventario_contagens", (c) => c.id === id, () => ({ ...campos, atualizado_em: quando() }));
}

/** Grava contado/obs dos itens enviados (só os que vieram; `contado: null`
 * limpa). Itens de outra contagem são ignorados. */
export async function lancarContagem(id: number, itens: LancamentoItem[], usuario: string) {
  await exigirAberta(id);
  const novos = new Map(itens.map((i) => [i.id, i]));
  const alterados = base.atualizar("inventario_itens", (l) => l.contagem_id === id && novos.has(l.id), (l) => {
    const it = novos.get(l.id)!, campos: Record<string, unknown> = {};
    if ("contado" in it) campos.contado = it.contado ?? null;
    if ("obs" in it) campos.obs = it.obs ? String(it.obs).slice(0, 255) : null;
    return Object.keys(campos).length ? { ...campos, contado_por: usuario, contado_em: quando() } : {};
  });
  base.atualizar("inventario_contagens", (c) => c.id === id, () => ({ atualizado_em: quando() }));
  return alterados;
}

export async function mudarStatus(id: number, status: "aberta" | "finalizada", usuario: string) {
  const fim = status === "finalizada";
  return base.atualizar("inventario_contagens", (c) => c.id === id,
    () => ({ status, finalizado_por: fim ? usuario : null, finalizado_em: fim ? quando() : null, atualizado_em: quando() })) > 0;
}

export async function excluirContagem(id: number) {
  base.apagar("inventario_itens", (i) => i.contagem_id === id);
  return base.apagar("inventario_contagens", (c) => c.id === id) > 0;
}

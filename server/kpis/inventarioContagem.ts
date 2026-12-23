import ExcelJS from "exceljs";
import { pool } from "../db/pool.js";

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
  const [rows] = await pool.query<any[]>(
    `SELECT posicao_baixa AS posicao, MIN(codigo_produto) AS codigo, MIN(descricao) AS descricao,
       COUNT(*) AS paletes, SUM(COALESCE(quantidade, 0)) AS unidades
     FROM estoque
     WHERE posicao_baixa IS NOT NULL AND alocado IS NOT NULL AND alocado <> ''
     GROUP BY posicao_baixa`,
  );
  return rows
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

  const [paletes] = await pool.query<any[]>(
    `SELECT posicao_baixa, codigo_produto, descricao, alocado, lote, data_validade, quantidade, origem
     FROM estoque WHERE posicao_baixa IN (?) AND alocado IS NOT NULL AND alocado <> ''`,
    [posicoes],
  );
  const [[carga]] = await pool.query<any[]>(
    "SELECT uploaded_at FROM uploads WHERE kind = 'armazenagem_estoque' AND status = 'ok' ORDER BY id DESC LIMIT 1",
  );

  const titulo = tituloDe(posicoes, todas);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [ins] = await conn.query<any>(
      `INSERT INTO inventario_contagens (titulo, faixa_de, faixa_ate, data_contagem, estoque_em, criado_por) VALUES (?, ?, ?, ?, ?, ?)`,
      [titulo, faixa[0].posicao, faixa[faixa.length - 1].posicao, dataContagem, carga?.uploaded_at ?? null, usuario],
    );
    const id = Number(ins.insertId);
    const linhas: unknown[][] = [];
    let ordem = 0;
    for (const p of faixa) {
      const doProduto = paletes
        .filter((r) => r.posicao_baixa === p.posicao)
        .sort((x, y) => naturalPos(String(x.alocado), String(y.alocado)) || String(x.lote ?? "").localeCompare(String(y.lote ?? "")));
      const produto = doProduto[0];
      const codigo = produto?.codigo_produto ?? p.codigo, descricao = produto?.descricao ?? p.descricao;
      // picking: a própria posição de baixa no nível 01 (A01 -> A0101)
      linhas.push([id, ordem++, p.posicao, codigo, descricao, "PICKING", `${p.posicao}01`, null, null, null, null]);
      // granel: o picking do B2C, contado à parte (sem endereço no estoque)
      linhas.push([id, ordem++, p.posicao, codigo, descricao, "GRANEL", null, null, null, null, null]);
      for (const r of doProduto) {
        linhas.push([id, ordem++, p.posicao, r.codigo_produto ?? codigo, r.descricao ?? descricao, "PALETE", r.alocado, r.lote ?? null,
          r.data_validade ?? null, r.origem ?? null, r.quantidade === null ? null : Number(r.quantidade)]);
      }
    }
    await conn.query(
      `INSERT INTO inventario_itens (contagem_id, ordem, posicao_baixa, codigo_produto, descricao, tipo, endereco, lote, validade, origem, sistema) VALUES ?`,
      [linhas],
    );
    await conn.commit();
    return id;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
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

async function itensDa(id: number): Promise<ItemInventario[]> {
  const [rows] = await pool.query<any[]>(
    `SELECT id, ordem, posicao_baixa, codigo_produto, descricao, tipo, endereco, lote,
       DATE_FORMAT(validade, '%Y-%m-%d') AS validade, origem, sistema, contado, obs, contado_por,
       DATE_FORMAT(contado_em, '%Y-%m-%d %H:%i') AS contado_em
     FROM inventario_itens WHERE contagem_id = ? ORDER BY ordem, FIELD(tipo, 'PICKING', 'GRANEL', 'PALETE'), id`,
    [id],
  );
  return rows.map((r) => ({
    id: Number(r.id), ordem: Number(r.ordem), posicao: String(r.posicao_baixa), codigo: r.codigo_produto ?? null, descricao: r.descricao ?? null,
    tipo: r.tipo === "PICKING" || r.tipo === "GRANEL" ? r.tipo : "PALETE", endereco: r.endereco ?? null, lote: r.lote ?? null, validade: r.validade ?? null,
    origem: r.origem ?? null, sistema: num(r.sistema), contado: num(r.contado), obs: r.obs ?? null,
    contado_por: r.contado_por ?? null, contado_em: r.contado_em ?? null,
  }));
}

const CAB_SQL = `SELECT id, titulo, faixa_de, faixa_ate, DATE_FORMAT(data_contagem, '%Y-%m-%d') AS data_contagem, status,
  conferente, TIME_FORMAT(hora_inicio, '%H:%i') AS hora_inicio, TIME_FORMAT(hora_termino, '%H:%i') AS hora_termino,
  DATE_FORMAT(estoque_em, '%Y-%m-%d %H:%i') AS estoque_em, criado_por, finalizado_por,
  DATE_FORMAT(finalizado_em, '%Y-%m-%d %H:%i') AS finalizado_em, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS criado_em,
  DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') AS atualizado_em
  FROM inventario_contagens`;

export async function listarContagens() {
  const [cabs] = await pool.query<any[]>(`${CAB_SQL} ORDER BY id DESC LIMIT 200`);
  if (!cabs.length) return [];
  const [itens] = await pool.query<any[]>(
    `SELECT contagem_id, id, ordem, posicao_baixa, tipo, sistema, contado FROM inventario_itens WHERE contagem_id IN (?)`,
    [cabs.map((c) => c.id)],
  );
  return cabs.map((c) => {
    const doC = itens.filter((i) => i.contagem_id === c.id).map((r) => ({
      id: r.id, ordem: r.ordem, posicao: r.posicao_baixa, tipo: r.tipo, sistema: num(r.sistema), contado: num(r.contado),
    })) as unknown as ItemInventario[];
    return { ...c, resumo: resumir(doC) };
  });
}

export async function obterContagem(id: number) {
  const [[cab]] = await pool.query<any[]>(`${CAB_SQL} WHERE id = ?`, [id]);
  if (!cab) return null;
  const itens = await itensDa(id);
  return { ...cab, itens, resumo: resumir(itens) };
}

async function exigirAberta(id: number) {
  const [[c]] = await pool.query<any[]>("SELECT status FROM inventario_contagens WHERE id = ?", [id]);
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
  const sets: string[] = [], args: unknown[] = [];
  if ("conferente" in d) { sets.push("conferente = ?"); args.push(d.conferente ? String(d.conferente).trim().slice(0, 150) || null : null); }
  if ("hora_inicio" in d) { sets.push("hora_inicio = ?"); args.push(d.hora_inicio || null); }
  if ("hora_termino" in d) { sets.push("hora_termino = ?"); args.push(d.hora_termino || null); }
  if (!sets.length) return;
  await pool.query(`UPDATE inventario_contagens SET ${sets.join(", ")} WHERE id = ?`, [...args, id]);
}

/** Grava contado/obs dos itens enviados (só os que vieram; `contado: null`
 * limpa). Itens de outra contagem são ignorados. */
export async function lancarContagem(id: number, itens: LancamentoItem[], usuario: string) {
  await exigirAberta(id);
  let alterados = 0;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const it of itens) {
      const sets: string[] = [], args: unknown[] = [];
      if ("contado" in it) { sets.push("contado = ?"); args.push(it.contado === null || it.contado === undefined ? null : it.contado); }
      if ("obs" in it) { sets.push("obs = ?"); args.push(it.obs ? String(it.obs).slice(0, 255) : null); }
      if (!sets.length) continue;
      sets.push("contado_por = ?", "contado_em = NOW()"); args.push(usuario);
      const [r] = await conn.query<any>(`UPDATE inventario_itens SET ${sets.join(", ")} WHERE id = ? AND contagem_id = ?`, [...args, it.id, id]);
      alterados += Number(r.affectedRows ?? 0);
    }
    await conn.query("UPDATE inventario_contagens SET updated_at = NOW() WHERE id = ?", [id]);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
  return alterados;
}

export async function mudarStatus(id: number, status: "aberta" | "finalizada", usuario: string) {
  const [r] = status === "finalizada"
    ? await pool.query<any>("UPDATE inventario_contagens SET status = 'finalizada', finalizado_por = ?, finalizado_em = NOW() WHERE id = ?", [usuario, id])
    : await pool.query<any>("UPDATE inventario_contagens SET status = 'aberta', finalizado_por = NULL, finalizado_em = NULL WHERE id = ?", [id]);
  return Number(r.affectedRows ?? 0) > 0;
}

export async function excluirContagem(id: number) {
  const [r] = await pool.query<any>("DELETE FROM inventario_contagens WHERE id = ?", [id]);
  return Number(r.affectedRows ?? 0) > 0;
}

/* ---------------- ficha em Excel (mesmo layout da ficha do time) ---------------- */

const AZUL = "FF1F4E78", AZUL_CLARO = "FFD9E1F2", AMARELO = "FFFFF2CC", SALMAO = "FFF8CBAD", CINZA = "FFEDEDED";
const borda: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
const dataBR = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : null);

export async function fichaXlsx(id: number): Promise<{ buffer: Buffer; arquivo: string } | null> {
  const c = await obterContagem(id);
  if (!c) return null;
  const itensC: ItemInventario[] = c.itens;
  const wb = new ExcelJS.Workbook();
  wb.calcProperties.fullCalcOnLoad = true;
  const nomeAba = String(c.titulo).replace(/[\\/*?:[\]]/g, "-").slice(0, 31);
  const ws = wb.addWorksheet(nomeAba, {
    views: [{ state: "frozen", ySplit: 3 }],
    pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9,
      margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 }, printTitlesRow: "1:3" },
    headerFooter: { oddFooter: `&L${c.titulo} · ficha #${c.id}&RPágina &P de &N` },
  });
  ws.columns = [
    { width: 10 }, { width: 12 }, { width: 15 }, { width: 11 }, { width: 10 }, { width: 13 }, { width: 9 }, { width: 22 },
    { width: 8, hidden: true }, // I: id do item (a importação da ficha preenchida usa)
  ];
  const fonte = (bold = false, size = 12, cor?: string): Partial<ExcelJS.Font> => ({ name: "Calibri", size, bold, ...(cor ? { color: { argb: cor } } : {}) });
  const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
  const centro: Partial<ExcelJS.Alignment> = { horizontal: "center", vertical: "middle" };

  ws.getCell("A1").value = String(c.titulo).toUpperCase();
  ws.getCell("A1").font = fonte(true, 16);
  ws.getCell("D1").value = c.data_contagem ? `Data: ${dataBR(c.data_contagem)}` : "Data: ____/____/______";
  ws.getCell("D1").font = fonte(false, 12);
  ws.getCell("H1").value = `Ficha #${c.id}`;
  ws.getCell("H1").font = fonte(false, 10, "FF6B5F58");
  ws.getCell("H1").alignment = { horizontal: "right" };
  ws.getCell("I1").value = `INV#${c.id}`;
  ws.getRow(1).height = 21;

  // linha 2: quem contou e o horário (preenchidos no papel ou já lançados)
  const horaExcel = (hhmm: string | null) => { if (!hhmm) return null; const [h, m] = hhmm.split(":").map(Number); return (h * 60 + m) / 1440; };
  const rotulo = (ref: string, t: string) => { const cell = ws.getCell(ref); cell.value = t; cell.font = fonte(true, 11); cell.alignment = { horizontal: "right", vertical: "middle" }; };
  const campo = (ref: string, v: string | number | null, fmt?: string) => {
    const cell = ws.getCell(ref); if (v !== null && v !== "") cell.value = v;
    cell.fill = fill(AMARELO); cell.border = borda; cell.font = fonte(false, 12); cell.alignment = { horizontal: fmt ? "center" : "left", vertical: "middle" };
    if (fmt) cell.numFmt = fmt;
  };
  rotulo("A2", "Conferente:");
  ws.mergeCells("B2:D2");
  campo("B2", c.conferente ?? null);
  rotulo("E2", "Início:");
  campo("F2", horaExcel(c.hora_inicio), "hh:mm");
  rotulo("G2", "Término:");
  campo("H2", horaExcel(c.hora_termino), "hh:mm");
  ws.getRow(2).height = 22;

  const cab = ["Tipo", "Endereço", "Lote", "Validade", "BIHANDS", "Contado", "Dif.", "Obs."]; // BIHANDS = saldo do sistema (WMS)
  cab.forEach((t, k) => {
    const cell = ws.getCell(3, k + 1);
    cell.value = t; cell.font = fonte(true, 12, "FFFFFFFF"); cell.fill = fill(AZUL); cell.alignment = centro; cell.border = borda;
  });

  const estilo = (row: ExcelJS.Row, opts: { negrito?: boolean; fundo?: string } = {}) => {
    for (let k = 1; k <= 8; k++) {
      const cell = row.getCell(k);
      cell.border = borda;
      if (!cell.font || !cell.font.name) cell.font = fonte(!!opts.negrito, 12);
      if (opts.fundo) cell.fill = fill(opts.fundo);
    }
  };

  let r = 4;
  const linhasProduto: number[] = [];
  const posicoes = [...new Set(itensC.map((i) => i.posicao))];
  for (const p of posicoes) {
    const doP = itensC.filter((i) => i.posicao === p);
    const pk = doP.find((i) => i.tipo === "PICKING"), gn = doP.find((i) => i.tipo === "GRANEL"), gr = doP.filter((i) => i.tipo === "PALETE");
    const rp = r, rk = r + 1, rg = r + 2, r1 = r + 3, rN = r + 2 + Math.max(gr.length, 1);
    linhasProduto.push(rp);
    // linha do produto
    const lp = ws.getRow(rp);
    lp.getCell(1).value = p;
    lp.getCell(2).value = `${doP[0].codigo ?? ""} – ${doP[0].descricao ?? ""}`.trim();
    lp.getCell(5).value = { formula: `SUM(E${r1}:E${rN})` };
    lp.getCell(6).value = { formula: `IF(COUNT(F${rk},F${rg},F${r1}:F${rN})=0,"",N(F${rk})+N(F${rg})+SUM(F${r1}:F${rN}))` };
    lp.getCell(7).value = { formula: `IF(F${rp}="","",F${rp}-E${rp})` };
    estilo(lp, { negrito: true, fundo: AZUL_CLARO });
    ws.mergeCells(rp, 2, rp, 4);
    lp.getCell(2).font = fonte(true, 10); lp.getCell(2).alignment = { vertical: "middle" };
    [5, 6, 7].forEach((k) => { lp.getCell(k).numFmt = "#,##0"; lp.getCell(k).alignment = centro; });
    // picking e granel (o picking do B2C): tipo na coluna A, endereço na B;
    // não têm lote nem validade (C:D em cinza) -- só o contado e a obs.
    const linhaSemLote = (n: number, tipo: "PICKING" | "GRANEL", it: ItemInventario | undefined, endereco: string | null) => {
      const l = ws.getRow(n);
      l.getCell(1).value = tipo; l.getCell(5).value = "X";
      if (endereco) l.getCell(2).value = endereco;
      if (it && it.contado !== null) l.getCell(6).value = it.contado;
      if (it && it.obs) l.getCell(8).value = it.obs;
      if (it) l.getCell(9).value = it.id;
      estilo(l);
      ws.mergeCells(n, 3, n, 4);
      l.getCell(3).value = "—"; l.getCell(3).fill = fill(CINZA); l.getCell(3).font = fonte(false, 11, "FF8A8A8A"); l.getCell(3).alignment = centro;
      l.getCell(1).font = fonte(true, 11); l.getCell(5).alignment = centro;
      l.getCell(6).fill = fill(AMARELO); l.getCell(6).numFmt = "#,##0"; l.getCell(6).alignment = centro; l.getCell(8).fill = fill(AMARELO);
      return l;
    };
    linhaSemLote(rk, "PICKING", pk, pk?.endereco ?? `${p}01`);
    linhaSemLote(rg, "GRANEL", gn, "picking B2C").getCell(2).font = fonte(false, 10, "FF6B5F58");
    // paletes
    gr.forEach((it, k) => {
      const lr = ws.getRow(r1 + k);
      lr.getCell(2).value = it.endereco;
      lr.getCell(3).value = it.lote;
      if (it.validade) { lr.getCell(4).value = new Date(`${it.validade}T00:00:00Z`); lr.getCell(4).numFmt = "dd/mm/yy"; }
      lr.getCell(5).value = it.sistema;
      if (it.contado !== null) lr.getCell(6).value = it.contado;
      lr.getCell(7).value = { formula: `IF(F${r1 + k}="","",F${r1 + k}-E${r1 + k})` };
      const obs = [it.origem && it.origem !== "GLP" ? it.origem : null, it.obs].filter(Boolean).join(" · ");
      if (obs) lr.getCell(8).value = obs;
      lr.getCell(9).value = it.id;
      estilo(lr);
      [4, 5, 6, 7].forEach((k2) => { lr.getCell(k2).alignment = centro; });
      [5, 6, 7].forEach((k2) => { lr.getCell(k2).numFmt = "#,##0"; });
      lr.getCell(6).fill = fill(AMARELO); lr.getCell(8).fill = fill(AMARELO);
    });
    r = rN + 1;
  }
  // total
  const lt = ws.getRow(r);
  const refs = (col: string) => linhasProduto.map((n) => `${col}${n}`).join(",");
  lt.getCell(1).value = "TOTAL";
  lt.getCell(5).value = { formula: `SUM(${refs("E")})` };
  lt.getCell(6).value = { formula: `IF(COUNT(${refs("F")})=0,"",SUM(${refs("F")}))` };
  lt.getCell(7).value = { formula: `IF(F${r}="","",F${r}-E${r})` };
  for (let k = 1; k <= 8; k++) { const cell = lt.getCell(k); cell.font = fonte(true, 12, "FFFFFFFF"); cell.fill = fill(AZUL); cell.border = borda; }
  [5, 6, 7].forEach((k) => { lt.getCell(k).numFmt = "#,##0"; lt.getCell(k).alignment = centro; });
  for (let n = 3; n <= r; n++) if (!ws.getRow(n).height) ws.getRow(n).height = 15.5;
  // divergência em salmão (igual à ficha original)
  ws.addConditionalFormatting({
    ref: `G4:G${r}`,
    rules: [{ type: "expression", formulae: ["AND(ISNUMBER(G4),G4<>0)"], priority: 1, style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: SALMAO } } } }],
  });

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  const arquivo = `ficha${c.id}.xlsx`; // só o número da ficha (as posições já estão dentro)
  return { buffer, arquivo };
}

/* ---------------- importar a ficha preenchida ---------------- */

const valorNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "object" && v && "result" in (v as any)) return valorNum((v as any).result);
  const n = Number(String(v).replace(/\./g, "").replace(",", ".").trim());
  return Number.isFinite(n) ? n : null;
};
const texto = (v: unknown) => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && v && "richText" in (v as any)) return (v as any).richText.map((t: any) => t.text).join("");
  if (typeof v === "object" && v && "result" in (v as any)) return String((v as any).result ?? "");
  return String(v);
};

/** Lê a ficha preenchida (Excel gerado aqui ou no mesmo layout) e lança o
 * Contado (coluna F) e a Obs. (H) de cada linha de PICKING/GRANEL/palete,
 * mais o Conferente e os horários de Início/Término do topo. Casa a linha
 * pelo id escondido na coluna I; sem ele (ficha montada fora do sistema),
 * pela posição de baixa + tipo (PICKING/GRANEL, na coluna A ou B) ou
 * endereço + lote (palete). Campo em branco não apaga o que já foi lançado. */
export async function importarFicha(id: number, arquivo: Buffer, usuario: string) {
  await exigirAberta(id);
  const itens = await itensDa(id);
  const porId = new Map(itens.map((i) => [i.id, i]));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(arquivo as any);
  const ws = wb.worksheets[0];
  if (!ws) throw new ErroInventario("Planilha vazia.");
  const marca = texto(ws.getCell("I1").value);
  if (/^INV#\d+$/.test(marca) && marca !== `INV#${id}`) throw new ErroInventario(`Esta ficha é da contagem ${marca.replace("INV", "")}, não da #${id}.`);

  // cabeçalho (Tipo | Endereço | ...): linha 3 na ficha atual, 2 nas antigas
  let linhaCab = 2;
  for (let n = 1; n <= 8; n++) if (texto(ws.getCell(n, 1).value).trim().toUpperCase() === "TIPO") { linhaCab = n; break; }
  // conferente / início / término: o valor fica na célula logo depois do rótulo
  const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const dados: DadosContagem = {};
  let horaInvalida = false;
  for (let n = 1; n < linhaCab; n++) {
    for (let k = 1; k <= 8; k++) {
      const rot = semAcento(texto(ws.getCell(n, k).value).trim());
      const prox = () => ws.getCell(n, k + 1).value;
      if (rot.startsWith("CONFERENTE")) { const v = texto(prox()).trim(); if (v) dados.conferente = v.slice(0, 150); }
      else if (rot.startsWith("INICIO") || rot.startsWith("TERMINO")) {
        const h = lerHora(prox());
        if (h === undefined) horaInvalida = true;
        else if (h) dados[rot.startsWith("INICIO") ? "hora_inicio" : "hora_termino"] = h;
      }
    }
  }

  const lanc: LancamentoItem[] = [];
  let posAtual: string | null = null, semPar = 0, vazias = 0;
  const usados = new Set<number>();
  ws.eachRow((row, n) => {
    if (n <= linhaCab) return;
    const a = texto(row.getCell(1).value).trim().toUpperCase();
    if (POSICAO_RE.test(a)) { posAtual = a; return; }
    if (a === "TOTAL") return;
    const b = texto(row.getCell(2).value).trim().toUpperCase();
    // PICKING/GRANEL na coluna A (ficha atual) ou na B (fichas antigas e a do
    // time); senão é palete, com o endereço na B
    const tipo = a === "PICKING" || a === "GRANEL" ? a : b === "PICKING" || b === "GRANEL" ? b : b ? "PALETE" : null;
    if (!tipo) return;
    // ficha antiga: o GRANEL era fórmula (soma dos paletes) -- não é contagem, ignora
    if (tipo === "GRANEL") { const v = row.getCell(6).value as any; if (v && typeof v === "object" && ("formula" in v || "sharedFormula" in v)) return; }
    let item: ItemInventario | undefined;
    const idCol = valorNum(row.getCell(9).value);
    if (idCol !== null && porId.has(idCol)) item = porId.get(idCol);
    else if (posAtual) {
      const lote = texto(row.getCell(3).value).trim().replace(/^0+/, "");
      item = itens.find((i) => !usados.has(i.id) && i.posicao === posAtual && (tipo !== "PALETE"
        ? i.tipo === tipo
        : i.tipo === "PALETE" && String(i.endereco ?? "").toUpperCase() === b && String(i.lote ?? "").replace(/^0+/, "") === lote));
    }
    if (!item) { semPar++; return; }
    usados.add(item.id);
    const contado = valorNum(row.getCell(6).value);
    const obsBruta = texto(row.getCell(8).value).trim();
    const obs = obsBruta.split(" · ").filter((x: string) => !["ARM40", "BLOQUEADOS"].includes(x)).join(" · ");
    if (contado === null) { vazias++; if (obs && obs !== (item.obs ?? "")) lanc.push({ id: item.id, obs }); return; }
    lanc.push({ id: item.id, contado, ...(obs ? { obs } : {}) });
  });
  const lancados = lanc.filter((l) => "contado" in l).length;
  if (lanc.length) await lancarContagem(id, lanc, usuario);
  if (Object.keys(dados).length) await salvarDados(id, dados);
  return { lancados, em_branco: vazias, sem_correspondencia: semPar, dados, hora_invalida: horaInvalida };
}

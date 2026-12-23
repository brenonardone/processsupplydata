/** Ficha da contagem em Excel: gerar para imprimir e ler a preenchida. */
import ExcelJS from "exceljs";
import {
  ErroInventario, POSICAO_RE, exigirAberta, itensDa, lancarContagem, lerHora, obterContagem, salvarDados,
  type DadosContagem, type ItemInventario, type LancamentoItem,
} from "../kpis/inventarioContagem";

/* ---------------- ficha em Excel (mesmo layout da ficha do time) ---------------- */

const AZUL = "FF1F4E78", AZUL_CLARO = "FFD9E1F2", AMARELO = "FFFFF2CC", SALMAO = "FFF8CBAD", CINZA = "FFEDEDED";
const borda: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
const dataBR = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : null);

export async function fichaXlsx(id: number): Promise<{ buffer: Uint8Array; arquivo: string } | null> {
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

  const cab = ["Tipo", "Endereço", "Lote", "Validade", "Sistema", "Contado", "Dif.", "Obs."]; // saldo do relatório de estoque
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
      const obs = [it.origem && it.origem !== "PRINCIPAL" ? it.origem : null, it.obs].filter(Boolean).join(" · ");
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

  const buffer = new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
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
export async function importarFicha(id: number, arquivo: ArrayBuffer, usuario: string) {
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

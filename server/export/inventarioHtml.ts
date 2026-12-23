/**
 * Relatório de uma contagem de inventário finalizada (aba Controles >
 * Contagem, botão "Baixar relatório (HTML)"): um HTML único, sem nada
 * externo, que abre em qualquer navegador sem login -- para guardar ou
 * mandar a quem não usa o sistema. Mostra o cabeçalho da ficha
 * (conferente, horários), os mesmos indicadores da tela e a ficha inteira
 * com sistema, contado e diferença, com versão de impressão.
 */
import { obterContagem, type ItemInventario } from "../kpis/inventarioContagem.js";
import { primeiroNome } from "../nomes.js";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const nf = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const num = (v: number | null | undefined) => (v === null || v === undefined ? "" : nf.format(v));
const sinal = (v: number) => (v > 0 ? "+" : "") + nf.format(v);
const pct = (v: number | null) => (v === null ? "—" : `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(v * 100)}%`);
const dd = (n: number) => String(n).padStart(2, "0");
/** "2026-10-15" -> "15/10/2026"; "2026-10-15 17:20" -> "15/10/2026 17:20" */
const dataBR = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}${iso.slice(10)}` : "—");
const validadeBR = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : "");
const DIF_MIN = 1e-9;

function duracao(ini: string | null, fim: string | null) {
  if (!ini || !fim) return "—";
  const m = (t: string) => { const [h, mi] = t.split(":").map(Number); return h * 60 + mi; };
  let d = m(fim) - m(ini); if (d < 0) d += 1440;
  return d < 60 ? `${d} min` : `${Math.floor(d / 60)}h${dd(d % 60)}`;
}

const lancado = (i: ItemInventario) => (i.contado_por ? ` title="lançado por ${esc(i.contado_por)}${i.contado_em ? ` em ${esc(dataBR(i.contado_em))}` : ""}"` : "");
const difCel = (d: number | null) =>
  d === null ? '<td class="num"></td>' : `<td class="num ${Math.abs(d) > DIF_MIN ? "dv" : "ok"}">${sinal(d)}</td>`;

/** Linhas da ficha, uma <tbody> por posição de baixa. */
function corpo(itens: ItemInventario[]) {
  const posicoes = [...new Set(itens.map((i) => i.posicao))];
  return posicoes.map((p) => {
    const d = itens.filter((i) => i.posicao === p);
    const pk = d.find((i) => i.tipo === "PICKING"), gn = d.find((i) => i.tipo === "GRANEL"), gr = d.filter((i) => i.tipo === "PALETE");
    const sis = gr.reduce((s, i) => s + (i.sistema ?? 0), 0);
    const algum = d.some((i) => i.contado !== null);
    const cont = algum ? d.reduce((s, i) => s + (i.contado ?? 0), 0) : null;
    const completa = d.every((i) => i.contado !== null);
    const naoCont = d.filter((i) => i.contado === null);
    let h = "<tbody>";
    h += `<tr class="prod"><td><b>${esc(p)}</b></td><td colspan="3">${esc(d[0].codigo ?? "")} – ${esc(d[0].descricao ?? "")}</td>`
      + `<td class="num">${num(sis)}</td><td class="num">${cont === null ? "" : num(cont)}${cont !== null && !completa ? ` <span class="parcial" title="Faltou lançar ${naoCont.length} linha(s) desta posição">parcial</span>` : ""}</td>`
      + `${difCel(completa && cont !== null ? cont - sis : null)}<td></td></tr>`;
    // picking e granel: sem lote nem validade, sem saldo no sistema ("X")
    const semLote = (tipo: string, it: ItemInventario | undefined, end: string) => !it ? "" :
      `<tr><td class="tp">${tipo}</td><td class="${tipo === "PICKING" ? "end" : "nota"}">${esc(end)}</td><td colspan="2" class="na">—</td>`
      + `<td class="num x">X</td><td class="num"${lancado(it)}>${num(it.contado)}</td><td></td><td>${esc(it.obs ?? "")}</td></tr>`;
    h += semLote("PICKING", pk, pk?.endereco ?? `${p}01`);
    h += semLote("GRANEL", gn, "picking B2C");
    for (const i of gr) {
      const dif = i.contado === null ? null : i.contado - (i.sistema ?? 0);
      h += `<tr><td></td>`
        + `<td class="end">${esc(i.endereco ?? "")}${i.origem && i.origem !== "GLP" ? ` <span class="org">${esc(i.origem)}</span>` : ""}</td>`
        + `<td>${esc(i.lote ?? "")}</td><td>${esc(validadeBR(i.validade))}</td><td class="num">${num(i.sistema)}</td>`
        + `<td class="num"${lancado(i)}>${num(i.contado)}</td>${difCel(dif)}<td>${esc(i.obs ?? "")}</td></tr>`;
    }
    return h + "</tbody>";
  }).join("");
}

/** O relatório da contagem `id` (null se não existe). */
export async function relatorioContagemHtml(id: number) {
  const c = await obterContagem(id);
  if (!c) return null;
  const r = c.resumo;
  const info: [string, string][] = [
    ["Conferente", c.conferente ? primeiroNome(c.conferente) : "—"], ["Início", c.hora_inicio || "—"], ["Término", c.hora_termino || "—"],
    ["Duração", duracao(c.hora_inicio, c.hora_termino)],
  ];
  const kpis: [string, string, string, string][] = [
    ["Posições completas", `${num(r.posicoes_contadas)} / ${num(r.posicoes)}`, "picking, granel e paletes lançados", ""],
    ["Paletes contados", `${num(r.paletes_contados)} / ${num(r.paletes)}`, r.paletes ? `${pct(r.paletes_contados / r.paletes)} da ficha` : "", ""],
    ["Paletes com divergência", num(r.paletes_divergentes), "", r.paletes_divergentes ? "bad" : ""],
    ["Acuracidade", pct(r.acuracidade), "paletes sem divergência ÷ contados", "good"],
    ["Diferença (un.)", r.posicoes_contadas ? sinal(r.dif_total) : "—", "contado − BIHANDS das posições completas", ""],
  ];
  const titulo = `Ficha #${c.id} · ${c.titulo}`;
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<style>
  :root { --bg: #f6f7f9; --panel: #fff; --ink: #1f2328; --soft: #667085; --line: #e3e6ec; --accent: #1c3e6e; --accent2: #2f5fa8;
    --good: #1b8a5a; --bad: #c0392b; --prod: #edf2fa; --na: #f1f2f4; --dv: #fbe1dc; --warn: #b7791f; --head: #1c3e6e; }
  @media screen and (prefers-color-scheme: dark) {
    :root { --bg: #12161c; --panel: #1a2029; --ink: #e7eaee; --soft: #9aa4b2; --line: #2c3440; --accent: #8fb4ec; --accent2: #5b8fd8;
      --good: #4cc38a; --bad: #ff7a6b; --prod: #1f2a3a; --na: #222a35; --dv: #4a2620; --warn: #e0b04f; --head: #26446f; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; -webkit-font-smoothing: antialiased; }
  .wrap { max-width: 1120px; margin: 0 auto; padding: 28px 16px 48px; }
  .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--soft); }
  h1 { margin: 2px 0 4px; font-size: 26px; line-height: 1.2; color: var(--accent); }
  .st { display: inline-block; vertical-align: 4px; margin-left: 6px; font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: color-mix(in srgb, var(--good) 16%, transparent); color: var(--good); }
  .st.ab { background: color-mix(in srgb, var(--warn) 18%, transparent); color: var(--warn); }
  .meta { color: var(--soft); font-size: 13px; }
  .info { display: flex; flex-wrap: wrap; gap: 1px; margin: 18px 0 14px; background: var(--line); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
  .info div { flex: 1 1 150px; background: var(--panel); padding: 8px 12px; }
  .info span { display: block; font-size: 11px; font-weight: 700; color: var(--soft); text-transform: uppercase; letter-spacing: .04em; }
  .info b { font-size: 15px; }
  .kpis { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
  .kpi { flex: 1 1 160px; background: var(--panel); border: 1px solid var(--line); border-top: 3px solid var(--accent2); border-radius: 8px; padding: 10px 12px; }
  .kpi span { display: block; font-size: 12px; font-weight: 600; color: var(--soft); }
  .kpi b { display: block; font-size: 24px; line-height: 1.25; font-variant-numeric: tabular-nums; }
  .kpi small { color: var(--soft); font-size: 11px; }
  .kpi.bad b { color: var(--bad); } .kpi.good b { color: var(--good); }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 12px; }
  .scroll { overflow-x: auto; }
  table { width: 100%; min-width: 760px; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #fff; background: var(--head); padding: 7px 8px; position: sticky; top: 0; }
  td { padding: 5px 8px; border-bottom: 1px solid var(--line); white-space: nowrap; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  tr.prod td { background: var(--prod); font-weight: 700; border-top: 2px solid var(--line); }
  tr.prod td:nth-child(2) { white-space: normal; }
  .tp { font-size: 12px; font-weight: 700; letter-spacing: .03em; }
  .end { font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; font-weight: 700; }
  .nota { font-size: 11px; font-style: italic; color: var(--soft); }
  td.na { text-align: center; color: var(--soft); background: var(--na); }
  .x { color: var(--soft); }
  td.dv { background: var(--dv); color: var(--bad); font-weight: 700; }
  td.ok { color: var(--good); }
  .org { font-family: system-ui, sans-serif; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 999px; background: color-mix(in srgb, var(--bad) 15%, transparent); color: var(--bad); }
  .parcial { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 999px; background: color-mix(in srgb, var(--ink) 10%, transparent); color: var(--soft); }
  @media (max-width: 480px) { h1 { font-size: 21px; } .kpi b { font-size: 20px; } }
  @media print {
    body { background: #fff; font-size: 11px; } .wrap { max-width: none; padding: 0; }
    .card { border: 0; padding: 0; } .scroll { overflow: visible; }
    .info div, .kpi { flex-basis: 0; } .kpi b { font-size: 18px; }
    table { min-width: 0; font-size: 10.5px; } th { position: static; }
    tr { break-inside: avoid; }
    th, tr.prod td, td.na, td.dv, .kpi { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="eyebrow">Inventário · contagem por posição de baixa</div>
  <h1>${esc(c.titulo)}<span class="st${c.status === "finalizada" ? "" : " ab"}">${c.status === "finalizada" ? "Finalizada" : "Aberta"}</span></h1>
  <div class="meta">Ficha #${c.id}</div>
  <div class="info">${info.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>
  <div class="kpis">${kpis.map(([k, v, s, cl]) => `<div class="kpi ${cl}"><span>${esc(k)}</span><b>${esc(v)}</b>${s ? `<small>${esc(s)}</small>` : ""}</div>`).join("")}</div>
  <div class="card">
    <div class="scroll"><table>
      <thead><tr><th>Tipo</th><th>Endereço</th><th>Lote</th><th>Validade</th><th class="num">BIHANDS</th><th class="num">Contado</th><th class="num">Dif.</th><th>Obs.</th></tr></thead>
      ${corpo(c.itens)}
    </table></div>
  </div>
</div>
</body>
</html>
`;
  return { html, arquivo: `ficha${c.id}.html`, status: c.status as string };
}

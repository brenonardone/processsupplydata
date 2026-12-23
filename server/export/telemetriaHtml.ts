/**
 * Telemetria do mês: o resultado do mês contado como uma missão espacial, em 7
 * capítulos (Ignição, Trajetória, Pulso, Canais, Tripulação, Alcance,
 * Retorno), gerada direto do Resumo Mensal e Anual. O modelo
 * (server/views/motion/telemetria.tpl.html) tem o mês e os dados trocados por
 * lacunas (__DATA__, __PERIODO__, {{TITULO}}, {{CODIGO}}, {{EXTENSO}}); os
 * dados saem de resumoDoMes() -- os mesmos números da página /resumo.
 */
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { nomeMes, resumoDoMes, type MesRef } from "../kpis/resumo.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MODELO = join(__dirname, "..", "views", "motion", "telemetria.tpl.html");

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const dd = (n: number) => String(n).padStart(2, "0");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
// JSON embutido em <script>: "<" escapado não deixa um nome fechar a tag.
const LS = new RegExp(String.fromCharCode(0x2028), "g"), PS = new RegExp(String.fromCharCode(0x2029), "g");
const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(LS, "\\u2028").replace(PS, "\\u2029");
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
/** Frações (< 1,5) com 4 casas; demais números quebrados com 1 casa. */
const arred = (v: unknown) => (typeof v !== "number" || Number.isInteger(v) ? v ?? null : Math.abs(v) < 1.5 ? r4(v) : Math.round(v * 10) / 10);

function agoraBR() {
  const a = new Date();
  return `${dd(a.getDate())}/${dd(a.getMonth() + 1)}/${a.getFullYear()} ${dd(a.getHours())}:${dd(a.getMinutes())}`;
}

/** Troca uma lacuna que precisa existir exatamente uma vez no modelo. */
function preencher(html: string, lacuna: string, valor: string) {
  const partes = html.split(lacuna);
  if (partes.length !== 2) throw new Error(`Modelo da telemetria inválido: lacuna ${lacuna} aparece ${partes.length - 1} vezes.`);
  return partes.join(valor);
}

type Resumo = Awaited<ReturnType<typeof resumoDoMes>>;

/* O resumo só traz a chave de uma área quando o mês tem registro dela; na
 * telemetria, contagem ausente vale 0 e taxa ausente vale null ("—"). */
const CONTAGENS = ["pedidos", "pedidos_b2b", "pedidos_b2c", "unidades_pedidas", "faturados", "incompletos", "clientes_b2b",
  "linhas_separadas", "unidades_liberadas", "conferentes", "unidades_apontadas", "linhas_apontadas", "conferente_dias",
  "unidades_apontadas_b2b", "unidades_apontadas_b2c", "linhas_apontadas_b2b", "linhas_apontadas_b2c", "carretas_transf",
  "unidades_transf", "paletes_transf", "nfs_transf", "carretas_fabrica", "km_fabrica", "nfs_terceiros", "unidades_terceiros",
  "devol_linhas", "devol_unidades", "devol_clientes", "avarias_registros", "avarias_unidades", "avarias_produtos", "movimentacoes",
  "mov_entradas", "mov_saidas", "mov_transf_un", "mov_n_entradas", "mov_n_saidas", "mov_n_transf", "mov_operadores",
  "mov_com_operador", "mov_operador_dias", "inventario_auditorias", "despachados_b2b", "transportadoras"];
const TAXAS = ["pct_faturados", "pct_incompletos", "pct_b2b", "valor_b2b", "ticket_medio_b2b", "ciclo_emissao_romaneio_mediana",
  "clientes_novos", "un_por_conferente_dia", "tempo_medio_separacao_h", "valor_transf", "taxa_descarte", "pct_ofensor_logistica",
  "mov_por_operador_dia", "inventario_acuracia", "prazo_entrega_mediana", "cobertura_prazo", "ate_dia"];
export const completar = (ind: Record<string, unknown>) => ({
  ...Object.fromEntries(TAXAS.map((k) => [k, null])), ...Object.fromEntries(CONTAGENS.map((k) => [k, 0])),
  ...Object.fromEntries(Object.entries(ind).filter(([, v]) => v !== undefined)),
});

function periodo(m: MesRef, r: Resumo) {
  const ate = Number(r.indicadores.ate_dia ?? 0) || Number(r.periodo.hoje.slice(8, 10));
  return { ano: m.ano, mes: m.mes, nome: nomeMes(m), mesNome: MESES[m.mes - 1]!, Mes: cap(MESES[m.mes - 1]!), parcial: r.periodo.parcial, ate_dia: dd(ate) };
}

/** O "D" da telemetria (listas compactas por seção). */
function dadosTelemetria(r: Resumo) {
  const d = r.detalhes;
  const v = (serie: { v: number }[]) => serie.map((p) => Math.round(p.v));
  return {
    gerado: agoraBR(),
    k: Object.fromEntries(Object.entries(completar(r.indicadores)).map(([k, x]) => [k, arred(x)])),
    dias: d.diario.pedidos.map((p) => p.dia.slice(8, 10)),
    pedidos: v(d.diario.pedidos),
    receb: v(d.diario.recebimento),
    sep: v(d.diario.separacao),
    devol: v(d.diario.devolucao),
    avar: v(d.diario.avarias),
    mov: d.movimentacao.dias.map((x) => x.total),
    canalDia: d.separacao_canal.map((x) => [Math.round(x.b2b), Math.round(x.b2c)]),
    horas: d.movimentacao.horas.map((h) => [h.hora, h.v]),
    ufs: d.ufs.map((u) => [u.uf, u.pedidos, u.b2b, u.prazo_mediana]),
    canais: d.canais.map((c) => [c.base, c.origem, c.pedidos]),
    conf: d.conferentes.map((c) => [c.nome.replace(/^integral\./i, ""), Math.round(c.v), c.dias, Math.round(c.por_dia ?? 0)]),
    oper: d.movimentacao.operadores.map((o) => [o.nome, o.v, o.dias, Math.round(o.por_dia ?? 0)]),
    devMot: d.devolucao_motivos.map((x) => [x.nome, x.linhas, Math.round(x.v)]),
    devOf: d.devolucao_ofensores.map((x) => [x.nome, x.linhas, x.pct === null ? null : r4(x.pct)]),
    avMot: d.avarias_motivos.map((x) => [x.nome, x.registros, Math.round(x.v)]),
    transp: d.transportadoras.map((t) => [t.nome, t.pedidos, t.prazo_mediana, t.com_prazo]),
    clientes: d.clientes.map((c) => [c.nome, c.pedidos, Math.round(c.unidades), Math.round(c.valor ?? 0)]),
    produtos: d.produtos_expedidos.map((p) => [p.nome.slice(0, 38), Math.round(p.v)]),
  };
}

/** HTML pronto (arquivo único, abre sem sistema e sem internet). */
export async function buildTelemetriaHtml(m: MesRef): Promise<{ html: string; arquivo: string }> {
  const r = await resumoDoMes(m);
  const per = periodo(m, r);
  const codigo = `${m.ano}-${dd(m.mes)}`;
  const parcial = per.parcial ? ` · parcial até ${per.ate_dia}/${dd(m.mes)}` : "";
  let html = await readFile(MODELO, "utf-8");
  html = preencher(html, "{{TITULO}}", escHtml(`Telemetria · ${per.Mes} ${m.ano}${parcial} · IM`));
  html = preencher(html, "{{CODIGO}}", codigo);
  html = preencher(html, "{{EXTENSO}}", escHtml(per.nome + (per.parcial ? " (parcial)" : "")));
  html = preencher(html, "__PERIODO__", json(per));
  html = preencher(html, "__DATA__", json(dadosTelemetria(r))); // por último: o JSON traz nomes vindos do banco
  return { html, arquivo: `telemetria-${codigo}-im${per.parcial ? "-parcial" : ""}.html` };
}

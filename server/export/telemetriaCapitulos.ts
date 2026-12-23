/**
 * Telemetria por capítulos (aba Telemetria): o mesmo visual da telemetria do
 * mês, mas com os capítulos montados a partir do que o usuário escolhe:
 * - Controle Geral: uma ou mais áreas de um mês do histórico (os números
 *   saem de resumoDoMes(), os mesmos do Resumo Mensal e Anual; Armazenagem
 *   usa sempre a ÚLTIMA foto da armazenagem -- estoque e capacidade são
 *   substituídos a cada envio, não acumulam por mês; migrations 033/034);
 * - Ritmo Operacional: um intervalo de datas (consultas diárias, mesmas bases
 *   das abas do Ritmo).
 * Estrutura: Ignição (destaques + foguete) → um capítulo por área → Pouso
 * (pontos de atenção + pouso). O modelo é server/views/motion/telemetria-capitulos.tpl.html;
 * aqui só se monta o objeto D (capítulos com blocos) e os textos de leitura,
 * já com os nomes escapados.
 */
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../db/pool.js";
import { mesValido, nomeMes, periodosResumo, resumoDoMes, sincronizarFotoArmazenagem, type MesRef } from "../kpis/resumo.js";
import { completar } from "./telemetriaHtml.js";
import { rotulosNomes } from "../nomes.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MODELO = join(__dirname, "..", "views", "motion", "telemetria-capitulos.tpl.html");

export const AREAS_CG = [
  { id: "recebimento", nome: "Recebimento" },
  { id: "expedicao", nome: "Expedição" },
  { id: "conferentes", nome: "Conferentes" },
  { id: "movimentacao", nome: "Movimentação" },
  { id: "armazenagem", nome: "Armazenagem" },
  { id: "devolucao", nome: "Devolução" },
  { id: "avarias", nome: "Avarias" },
  { id: "transportadoras", nome: "Transportadoras" },
  { id: "clientes", nome: "Clientes" },
] as const;
export const AREAS_RITMO = [
  { id: "conferencia", nome: "Conferência" },
  { id: "expedicao", nome: "Expedição" },
  { id: "recebimento", nome: "Recebimento" },
  { id: "devolucao", nome: "Devolução" },
  { id: "movimentacao", nome: "Movimentação" },
] as const;
export const MAX_DIAS_RITMO = 92;

/* ------------------------------------------------------------------ */
/* formatos (pt-BR, iguais aos do modelo)                               */
/* ------------------------------------------------------------------ */

const ok = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const fmt = (v: unknown, dec = 0) => (ok(v) ? v.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : "—");
const pct = (v: unknown, dec = 1) => (ok(v) ? fmt(v * 100, dec) + "%" : "—");
const compact = (v: unknown) => (!ok(v) ? "—" : v >= 1e6 ? fmt(v / 1e6, 2) + " mi" : v >= 1e4 ? fmt(v / 1e3, 1) + " mil" : fmt(v));
const money = (v: unknown) => (!ok(v) ? "—" : "R$ " + (v >= 1e6 ? fmt(v / 1e6, 1) + " mi" : fmt(v / 1e3, 1) + " mil"));
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const titulo = (s: unknown) => String(s ?? "").toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase())
  .replace(/\bLogistica\b/g, "Logística").replace(/\bServicos\b/g, "Serviços").replace(/ (Ltda|Sa|S\.a)\.?$/i, "");
const dd = (n: number) => String(n).padStart(2, "0");
const dBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dia1 = (v: unknown) => (v === 1 ? "dia" : "dias");
const n0 = (v: unknown) => (ok(v) ? v : 0);
const razao = (a: number, b: number) => (b > 0 ? a / b : null);
const soma = (a: number[]) => a.reduce((s, x) => s + x, 0);
const LS = new RegExp(String.fromCharCode(0x2028), "g"), PS = new RegExp(String.fromCharCode(0x2029), "g");
const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(LS, "\\u2028").replace(PS, "\\u2029");
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function agoraBR() {
  const a = new Date();
  return `${dd(a.getDate())}/${dd(a.getMonth() + 1)}/${a.getFullYear()} ${dd(a.getHours())}:${dd(a.getMinutes())}`;
}

/* ------------------------------------------------------------------ */
/* blocos (o modelo sabe desenhar cada "tipo")                          */
/* ------------------------------------------------------------------ */

type Bloco = { tipo: string; col?: number; rows?: number; [k: string]: unknown };
interface Capitulo { nome: string; titulo: string; sub?: string; blocos: Bloco[]; leitura: string; dur?: number }
interface Atencao { titulo: string; valor: string; texto: string; cor?: string }
interface Area {
  nome: string;
  destaque: { valor: number | null; dec?: number; suf?: string; rotulo: string; txt?: string; semPeriodo?: boolean }; // semPeriodo: o rótulo já traz a data (foto)
  tele: [string, string];
  kpis: Bloco[]; // os 4 primeiros vão para a ignição quando a telemetria tem uma área só
  capitulos: Capitulo[];
  resumo: string; // uma frase (HTML) para a leitura da ignição
  atencao: Atencao[];
}

const kpi = (rotulo: string, valor: number | null, o: { dec?: number; suf?: string; pre?: string; txt?: string; sub?: string; barra?: number | null; col?: number } = {}): Bloco =>
  ({ tipo: "kpi", rotulo, valor: ok(valor) ? valor : null, col: 3, ...o });
const ranking = (tit: string, itens: [string, number, string, string?][], o: { tag?: string; col?: number; rows?: number } = {}): Bloco =>
  ({ tipo: "ranking", titulo: tit, itens, col: 6, ...o });
const colunas = (tit: string, itens: [string, number, string?, boolean?][], o: { tag?: string; col?: number; dec?: number; suf?: string } = {}): Bloco =>
  ({ tipo: "colunas", titulo: tit, itens, col: 12, ...o });
const vazio = (tit: string, texto: string, col = 12): Bloco => ({ tipo: "vazio", titulo: tit, texto, col });
const pico = (dias: string[], vals: number[]) => {
  let i = -1, mx = 0;
  vals.forEach((v, k) => { if (v > mx) { mx = v; i = k; } });
  return i < 0 ? null : { dia: dias[i]!, v: mx };
};
/** Colunas diárias: rótulo = dia do mês; dica = dd/mm + valor. */
const diarias = (dias: string[], vals: number[], unidade: string, extra?: (k: number) => string) =>
  dias.map((d, k) => [String(Number(d.slice(8, 10))), vals[k] ?? 0, `${dBR(d)} · ${fmt(vals[k] ?? 0)} ${unidade}${extra ? " · " + extra(k) : ""}`] as [string, number, string]);
/** Nome do canal sem o código: "01-WebServices/DIRETO" → "WebServices/DIRETO"; "35-" → "Canal 35". */
const nomeCanal = (o: string) => { const m = o.match(/^(\d+|\.+)-(.*)$/); return !m ? o : m[2]!.trim() || `Canal ${m[1]}`; };

/* ------------------------------------------------------------------ */
/* Controle Geral: áreas de um mês                                      */
/* ------------------------------------------------------------------ */

type Resumo = Awaited<ReturnType<typeof resumoDoMes>>;
type Ind = Record<string, number | null | undefined>;

function areaRecebimento(i: Ind, d: Resumo["detalhes"]): Area {
  const fab = n0(i.unidades_transf), ter = n0(i.unidades_terceiros), tot = fab + ter;
  const rd = d.recebimento_dia.dias, dias = rd.map((x) => x.dia);
  const cx = soma(rd.map((x) => x.cx)), pal = soma(rd.map((x) => x.pal));
  const p = pico(dias, rd.map((x) => x.un));
  const kpis = [
    kpi("Unidades recebidas", tot, { sub: `${pct(razao(fab, tot), 0)} da fábrica · ${pct(razao(ter, tot), 0)} de terceiros`, barra: razao(fab, tot) }),
    kpi("Carretas da fábrica", n0(i.carretas_transf), { sub: `${fmt(i.paletes_transf)} paletes · ${fmt(i.nfs_transf)} NFs` }),
    kpi("NFs de terceiros", n0(i.nfs_terceiros), { sub: `${compact(ter)} un` }),
    kpi("Volumes (caixas)", cx, { pre: d.recebimento_dia.caixas_estimadas ? "≈ " : "", sub: `${fmt(pal)} paletes${d.recebimento_dia.cobertura_paletes_terceiros !== null ? " (terceiros ≈)" : ""}` }),
  ];
  const leitura = tot
    ? `Entraram <b>${compact(tot)} un</b>: ${pct(razao(fab, tot), 0)} por transferência da fábrica (${fmt(i.carretas_transf)} carretas${n0(i.carretas_transf) ? `, média de <b>${fmt(fab / n0(i.carretas_transf))} un por carreta</b>` : ""}) e ${pct(razao(ter, tot), 0)} de terceiros em ${fmt(i.nfs_terceiros)} NFs.${p ? ` Maior dia: <b>${dBR(p.dia)}</b>, com ${fmt(p.v)} un.` : ""}`
    : "Sem recebimento registrado no período.";
  return {
    nome: "Recebimento", destaque: { valor: tot, rotulo: "unidades recebidas" }, tele: ["Recebimento", `${compact(tot)} un`], kpis,
    capitulos: [{
      nome: "Recebimento", titulo: "O que chegou", sub: "Transferências da fábrica e recebimento de terceiros, dia a dia.",
      blocos: [
        ...kpis,
        colunas("Unidades recebidas por dia", diarias(dias, rd.map((x) => x.un), "un", (k) => `fábrica ${fmt(rd[k]!.fab_un)} · terceiros ${fmt(rd[k]!.ter_un)}`), { col: 8, tag: "fábrica + terceiros" }),
        { tipo: "split", col: 4, nomes: ["Fábrica", "Terceiros"], titulo: "Fábrica × terceiros",
          linhas: [["Unidades", fab, ter, compact(fab), compact(ter)], ["Volumes (caixas)", soma(rd.map((x) => x.fab_cx)), soma(rd.map((x) => x.ter_cx)), compact(soma(rd.map((x) => x.fab_cx))), compact(soma(rd.map((x) => x.ter_cx)))],
            ["Paletes", soma(rd.map((x) => x.fab_pal)), soma(rd.map((x) => x.ter_pal)), fmt(soma(rd.map((x) => x.fab_pal))), fmt(soma(rd.map((x) => x.ter_pal)))]] },
        ranking("Terceiros · empresas", d.terceiros_empresas.map((e) => [e.nome, e.v, `${compact(e.v)} un`, `${fmt(e.nfs)} NFs`]), { tag: "unidades" }),
        ranking("Terceiros · transportadoras", d.terceiros_transportadoras.map((e) => [e.nome, e.nfs, `${fmt(e.nfs)} NFs`, `${compact(e.v)} un`]), { tag: "NFs" }),
      ],
      leitura,
    }],
    resumo: tot ? `Recebimento: <b>${compact(tot)} un</b> (${pct(razao(fab, tot), 0)} da fábrica).` : "",
    atencao: [],
  };
}

function areaExpedicao(i: Ind, d: Resumo["detalhes"]): Area {
  const dias = d.diario.pedidos.map((x) => x.dia), ped = d.diario.pedidos.map((x) => x.v), sep = d.diario.separacao.map((x) => x.v);
  const p = pico(dias, ped);
  const b2bUn = razao(n0(i.unidades_apontadas_b2b), n0(i.unidades_apontadas));
  const canais = d.canais.map((c) => [`${nomeCanal(c.origem)}`, c.pedidos, fmt(c.pedidos), `BASE ${c.base} · ${fmt(c.pedidos)} pedidos`] as [string, number, string, string])
    .sort((a, b) => b[1] - a[1]).slice(0, 8);
  const ufs = [...d.ufs].sort((a, b) => b.pedidos - a.pedidos), uf0 = ufs[0];
  const totUf = soma(d.ufs.map((u) => u.pedidos));
  const kpis = [
    kpi("Pedidos emitidos", n0(i.pedidos), { sub: `B2B ${fmt(i.pedidos_b2b)} · B2C ${fmt(i.pedidos_b2c)}`, barra: razao(n0(i.pedidos_b2b), n0(i.pedidos)) }),
    kpi("Faturados", ok(i.pct_faturados) ? i.pct_faturados * 100 : null, { dec: 1, suf: "%", sub: `${fmt(i.faturados)} de ${fmt(i.pedidos)} pedidos`, barra: i.pct_faturados ?? null }),
    kpi("Faturados incompletos", ok(i.pct_incompletos) ? i.pct_incompletos * 100 : null, { dec: 1, suf: "%", sub: `${fmt(i.incompletos)} pedidos com quantidade menor que a pedida`, barra: i.pct_incompletos ?? null }),
    kpi("Emissão → romaneio", i.ciclo_emissao_romaneio_mediana ?? null, { suf: ` ${dia1(i.ciclo_emissao_romaneio_mediana)}`, sub: "mediana" }),
  ];
  const atencao: Atencao[] = n0(i.pct_incompletos) >= 0.05
    ? [{ titulo: "Completude", valor: fmt(i.incompletos), texto: `pedidos faturados <b>incompletos</b> (${pct(i.pct_incompletos)}): saíram com quantidade menor que a pedida.` }] : [];
  return {
    nome: "Expedição", destaque: { valor: n0(i.pedidos), rotulo: "pedidos emitidos" }, tele: ["Expedição", `${fmt(i.pedidos)} pedidos`], kpis,
    capitulos: [
      {
        nome: "Expedição", titulo: `${dias.length} dias em órbita`, sub: "Cada raio é um dia: pedidos emitidos por fora, unidades separadas por dentro.", dur: 16000,
        blocos: [
          { tipo: "radial", dias, series: [{ nome: "Pedidos emitidos", valores: ped }, { nome: "Unidades separadas", valores: sep }] },
          ...kpis,
        ],
        leitura: n0(i.pedidos)
          ? `<b>${fmt(i.pedidos)} pedidos</b> emitidos e ${pct(i.pct_faturados)} faturados.${p ? ` Pico em <b>${dBR(p.dia)}</b> (${fmt(p.v)} pedidos).` : ""} ${n0(i.pct_incompletos) >= 0.05 ? `O ponto de atenção é a completude: <b>${fmt(i.incompletos)} pedidos (${pct(i.pct_incompletos)})</b> saíram incompletos.` : `Incompletos: ${fmt(i.incompletos)} (${pct(i.pct_incompletos)}).`}`
          : "Sem pedidos emitidos no período.",
      },
      {
        nome: "Canais", titulo: "Canais, produtos e destinos", sub: "B2B × B2C, de onde vêm os pedidos, o que mais sai e para onde vai.",
        blocos: [
          { tipo: "split", col: 7, linhas: [
            ["Pedidos emitidos", n0(i.pedidos_b2b), n0(i.pedidos_b2c), fmt(i.pedidos_b2b), fmt(i.pedidos_b2c)],
            ["Linhas apontadas", n0(i.linhas_apontadas_b2b), n0(i.linhas_apontadas_b2c), fmt(i.linhas_apontadas_b2b), fmt(i.linhas_apontadas_b2c)],
            ["Unidades apontadas", n0(i.unidades_apontadas_b2b), n0(i.unidades_apontadas_b2c), compact(i.unidades_apontadas_b2b), compact(i.unidades_apontadas_b2c)]] },
          ranking("Canais de venda", canais, { col: 5, tag: "pedidos" }),
          ranking("Produtos mais expedidos", d.produtos_expedidos.map((x) => [x.nome, x.v, `${compact(x.v)} un`]), { col: 7, tag: "unidades liberadas" }),
          { tipo: "mapa", col: 5, titulo: "Pedidos por UF", tag: `${d.ufs.length} destinos`, ufs: d.ufs.map((u) => [u.uf, u.pedidos, `${u.uf} · ${fmt(u.pedidos)} pedidos · ${fmt(u.b2b)} B2B`]) },
        ],
        leitura: n0(i.pedidos)
          ? `B2C responde por <b>${pct(razao(n0(i.pedidos_b2c), n0(i.pedidos)), 0)} dos pedidos</b> e ${pct(b2bUn === null ? null : 1 - b2bUn, 0)} das unidades apontadas.${canais[0] ? ` Maior canal: <b>${esc(canais[0][0])}</b> (${fmt(canais[0][1])} pedidos).` : ""}${uf0 ? ` <b>${esc(uf0.uf)}</b> concentra ${pct(razao(uf0.pedidos, totUf), 0)} dos pedidos.` : ""}`
          : "Sem pedidos emitidos no período.",
      },
    ],
    resumo: n0(i.pedidos) ? `Expedição: <b>${fmt(i.pedidos)} pedidos</b>, ${pct(i.pct_faturados)} faturados.` : "",
    atencao,
  };
}

function areaConferentes(i: Ind, d: Resumo["detalhes"]): Area {
  const sc = d.separacao_canal, dias = sc.map((x) => x.dia), un = sc.map((x) => x.b2b + x.b2c);
  const top = d.conferentes[0], ritmo = [...d.conferentes].sort((a, b) => n0(b.por_dia) - n0(a.por_dia))[0];
  // conferentes sempre pelo primeiro nome (server/nomes.ts; o Resumo já manda o rótulo pronto)
  const nome = (s: string) => rotulosNomes([s])[s] ?? s;
  const kpis = [
    kpi("Unidades separadas", n0(i.unidades_apontadas), { sub: `B2B ${pct(razao(n0(i.unidades_apontadas_b2b), n0(i.unidades_apontadas)), 0)} · B2C ${pct(razao(n0(i.unidades_apontadas_b2c), n0(i.unidades_apontadas)), 0)}`, barra: razao(n0(i.unidades_apontadas_b2b), n0(i.unidades_apontadas)) }),
    kpi("Conferentes ativos", n0(i.conferentes), { sub: `${fmt(i.conferente_dias)} conferente-dias` }),
    kpi("Un por conferente/dia", i.un_por_conferente_dia ?? null, { sub: `${fmt(i.linhas_apontadas)} linhas apontadas` }),
    kpi("Tempo médio de separação", i.tempo_medio_separacao_h ?? null, { dec: 1, suf: " h", sub: "da geração à conclusão" }),
  ];
  const atencao: Atencao[] = n0(i.tempo_medio_separacao_h) > 24
    ? [{ titulo: "Tempo de separação", valor: `${fmt(i.tempo_medio_separacao_h, 1)} h`, texto: "em média entre a geração da separação e a conclusão do item." }] : [];
  return {
    nome: "Conferentes", destaque: { valor: n0(i.unidades_apontadas), rotulo: "unidades separadas" }, tele: ["Conferência", `${compact(i.unidades_apontadas)} un`], kpis,
    capitulos: [{
      nome: "Conferentes", titulo: "Quem separa", sub: "Unidades apontadas por conferente e por dia, B2B e B2C.",
      blocos: [
        ...kpis,
        ranking("Conferentes · unidades apontadas", d.conferentes.map((c) => [nome(c.nome), c.v, compact(c.v), `${fmt(c.dias)} dias · ${fmt(c.por_dia)} un/dia · B2B ${fmt(c.b2b)} · B2C ${fmt(c.b2c)}`]), { col: 5, rows: 2, tag: "total" }),
        colunas("Unidades separadas por dia", diarias(dias, un, "un", (k) => `B2B ${fmt(sc[k]!.b2b)} · B2C ${fmt(sc[k]!.b2c)}`), { col: 7 }),
        { tipo: "split", col: 7, linhas: [
          ["Linhas apontadas", n0(i.linhas_apontadas_b2b), n0(i.linhas_apontadas_b2c), fmt(i.linhas_apontadas_b2b), fmt(i.linhas_apontadas_b2c)],
          ["Unidades apontadas", n0(i.unidades_apontadas_b2b), n0(i.unidades_apontadas_b2c), compact(i.unidades_apontadas_b2b), compact(i.unidades_apontadas_b2c)]] },
      ],
      leitura: n0(i.unidades_apontadas)
        ? `<b>${fmt(i.conferentes)} conferentes</b> apontaram ${fmt(i.unidades_apontadas)} un em ${fmt(i.conferente_dias)} conferente-dias: <b>${fmt(i.un_por_conferente_dia)} un por conferente-dia</b>.${top ? ` <b>${esc(nome(top.nome))}</b> lidera no total (${fmt(top.v)} un em ${fmt(top.dias)} ${dia1(top.dias)})` : ""}${ritmo && top ? (ritmo.nome === top.nome ? " e também tem o maior ritmo." : `; o maior ritmo é de <b>${esc(nome(ritmo.nome))}</b>: ${fmt(ritmo.por_dia)} un/dia.`) : ""}`
        : "Sem apontamentos de separação no período.",
    }],
    resumo: n0(i.unidades_apontadas) ? `Conferência: <b>${compact(i.unidades_apontadas)} un</b> separadas por ${fmt(i.conferentes)} conferentes.` : "",
    atencao,
  };
}

function areaMovimentacao(i: Ind, d: Resumo["detalhes"]): Area {
  const mv = d.movimentacao, dias = mv.dias.map((x) => x.dia);
  const pk = mv.horas.reduce<{ hora: number; v: number } | null>((m, h) => (!m || h.v > m.v ? h : m), null);
  const top3 = razao(soma(mv.operadores.slice(0, 3).map((o) => o.v)), n0(i.movimentacoes));
  const kpis = [
    kpi("Movimentações", n0(i.movimentacoes), { sub: `${fmt(i.mov_operadores)} operadores · ${fmt(i.mov_por_operador_dia)} por operador-dia` }),
    kpi("Entradas no estoque", n0(i.mov_n_entradas), { sub: `${compact(i.mov_entradas)} un` }),
    kpi("Saídas do estoque", n0(i.mov_n_saidas), { sub: `${compact(i.mov_saidas)} un` }),
    kpi("Transferências", n0(i.mov_n_transf), { sub: `${compact(i.mov_transf_un)} un · entre endereços` }),
  ];
  const atencao: Atencao[] = top3 !== null && top3 >= 0.8 && mv.operadores.length > 3
    ? [{ titulo: "Concentração", valor: pct(top3, 0), texto: "das movimentações com os 3 operadores que mais movimentam." }] : [];
  return {
    nome: "Movimentação", destaque: { valor: n0(i.movimentacoes), rotulo: "movimentações no WMS" }, tele: ["Movimentação", `${fmt(i.movimentacoes)} mov.`], kpis,
    capitulos: [{
      nome: "Movimentação", titulo: "Quem move o estoque", sub: "Operadores do WMS, movimentações por hora e por dia.",
      blocos: [
        ...kpis,
        ranking("Operadores · movimentações", mv.operadores.map((o) => [o.nome, o.v, fmt(o.v), `${fmt(o.dias)} dias · ${fmt(o.por_dia)}/dia · E ${fmt(o.entradas)} · S ${fmt(o.saidas)} · T ${fmt(o.transferencias)}`]), { col: 5, rows: 2, tag: `${fmt(i.mov_operadores)} no período` }),
        colunas("Movimentações por hora", mv.horas.map((h) => [`${h.hora}`, h.v, `${h.hora}h · ${fmt(h.v)} movimentações`]), { col: 7, tag: pk ? `pico ${pk.hora}h · ${fmt(pk.v)}` : undefined }),
        colunas("Movimentações por dia", diarias(dias, mv.dias.map((x) => x.total), "mov.", (k) => `${fmt(mv.dias[k]!.operadores)} operadores`), { col: 7 }),
      ],
      leitura: n0(i.movimentacoes)
        ? `${fmt(i.mov_operadores)} operadores fizeram <b>${fmt(i.movimentacoes)} movimentações</b> em ${fmt(i.mov_operador_dias)} operador-dias: <b>${fmt(i.mov_por_operador_dia)} por operador-dia</b>. ${n0(i.mov_n_saidas) >= n0(i.mov_n_entradas) ? `Saídas (${fmt(i.mov_n_saidas)}) superaram entradas (${fmt(i.mov_n_entradas)})` : `Entradas (${fmt(i.mov_n_entradas)}) superaram saídas (${fmt(i.mov_n_saidas)})`}.${pk ? ` Pico às <b>${pk.hora}h</b> (${fmt(pk.v)}).` : ""}`
        : "Sem movimentações no período.",
    }],
    resumo: n0(i.movimentacoes) ? `Movimentação: <b>${fmt(i.movimentacoes)}</b> registros no WMS.` : "",
    atencao,
  };
}

/** Última foto da armazenagem (033/034): a armazenagem é uma foto do momento
 * -- cada envio substitui o estoque e a capacidade --, então a telemetria
 * mostra sempre a mais recente, qualquer que seja o mês escolhido. */
export async function ultimaFotoArmazenagem() {
  await sincronizarFotoArmazenagem();
  const [[f]] = await pool.query<any[]>(
    `SELECT DATE_FORMAT(data, '%Y-%m-%d') AS data, posicoes_total, posicoes_inoperantes, posicoes_ocupadas, posicoes_picking, corredores,
       skus, unidades, paletes, lotes, unidades_vencendo_90d, unidades_bloqueadas
     FROM armazenagem_fotos ORDER BY data DESC LIMIT 1`);
  if (!f) return null;
  let corredores: { corredor: string; total: number; inoperantes: number; ocupadas: number }[] = [];
  try { corredores = f.corredores ? JSON.parse(f.corredores) : []; } catch { corredores = []; }
  return {
    data: String(f.data), total: Number(f.posicoes_total), inop: Number(f.posicoes_inoperantes), ocupadas: Number(f.posicoes_ocupadas),
    picking: f.posicoes_picking === null ? null : Number(f.posicoes_picking), corredores,
    skus: Number(f.skus), unidades: Number(f.unidades), paletes: Number(f.paletes), lotes: Number(f.lotes),
    vencendo: Number(f.unidades_vencendo_90d), bloqueadas: Number(f.unidades_bloqueadas),
  };
}

function areaArmazenagem(i: Ind, foto: Awaited<ReturnType<typeof ultimaFotoArmazenagem>>): Area {
  const acur = kpi("Acurácia do inventário", ok(i.inventario_acuracia) ? i.inventario_acuracia * 100 : null, { dec: 1, suf: "%", sub: `${fmt(i.inventario_auditorias)} auditorias no período`, barra: i.inventario_acuracia ?? null });
  if (!foto) {
    return {
      nome: "Armazenagem", destaque: { valor: null, txt: "sem foto", rotulo: "armazenagem: planilha ainda não enviada", semPeriodo: true }, tele: ["Armazenagem", "sem foto"], kpis: [acur],
      capitulos: [{ nome: "Armazenagem", titulo: "O armazém", sub: "Ocupação e estoque vêm da última foto da planilha de armazenagem.",
        blocos: [vazio("Sem foto da armazenagem", "Nenhuma planilha de armazenagem foi enviada ainda, então não há ocupação nem estoque para mostrar.", 8), { ...acur, col: 4 }],
        leitura: "Sem foto da armazenagem: envie a planilha em Administração para registrar a ocupação." }],
      resumo: "", atencao: [],
    };
  }
  const oper = foto.total - foto.inop, ocup = razao(foto.ocupadas, oper), livres = oper - foto.ocupadas;
  const cor = foto.corredores.filter((c) => c.total - c.inoperantes > 0).map((c) => ({ ...c, oc: c.ocupadas / (c.total - c.inoperantes) }));
  const quentes = cor.filter((c) => c.oc > 0.92).sort((a, b) => b.oc - a.oc);
  const kpis = [
    kpi("Ocupação", ok(ocup) ? ocup * 100 : null, { dec: 1, suf: "%", sub: `${fmt(foto.ocupadas)} de ${fmt(oper)} posições operacionais`, barra: ocup }),
    kpi("Posições livres", livres, { sub: "para armazenar" }),
    kpi("Picking", foto.picking, { txt: "—", sub: "nível 1 (Z, A–H)" }),
    acur,
  ];
  const atencao: Atencao[] = [];
  const muito = cor.filter((c) => c.oc >= 0.95);
  if (muito.length) atencao.push({ titulo: "Espaço", valor: `${muito.length} ${muito.length === 1 ? "corredor" : "corredores"}`, texto: `acima de 95% de ocupação: <b>${muito.map((c) => `${esc(c.corredor)} ${Math.round(c.oc * 100)}%`).join(" · ")}</b>.` });
  if (foto.vencendo > 0) atencao.push({ titulo: "Validade", valor: `${compact(foto.vencendo)} un`, texto: `vencem em até 90 dias (foto de ${dBR(foto.data)}).` });
  return {
    nome: "Armazenagem", destaque: { valor: ok(ocup) ? ocup * 100 : null, dec: 1, suf: "%", rotulo: `de ocupação do armazém · última foto ${dBR(foto.data)}/${foto.data.slice(0, 4)}`, semPeriodo: true },
    tele: ["Armazenagem", `${pct(ocup)} ocupado`], kpis,
    capitulos: [{
      nome: "Armazenagem", titulo: "O armazém", sub: `Última foto (${dBR(foto.data)}/${foto.data.slice(0, 4)}): a armazenagem não acumula por mês — é o estado do último envio da planilha.`,
      blocos: [
        ...kpis,
        cor.length
          ? colunas("Ocupação por corredor", cor.map((c) => [c.corredor, Math.round(c.oc * 1000) / 10, `${c.corredor} · ${fmt(c.oc * 100, 1)}% · ${fmt(c.ocupadas)} de ${fmt(c.total - c.inoperantes)} posições`, c.oc > 0.92]), { col: 8, suf: "%", tag: "acima de 92% em destaque" })
          : vazio("Ocupação por corredor", "Esta foto foi gravada antes do registro por corredor.", 8),
        { tipo: "anel", col: 4, titulo: "Posições", v: ocup, sub: `${fmt(foto.total)} no total · ${fmt(foto.inop - n0(foto.picking))} inoperantes · ${fmt(foto.picking)} picking` },
        kpi("Produtos (SKUs)", foto.skus, { sub: `${fmt(foto.lotes)} lotes` }),
        kpi("Unidades em estoque", foto.unidades, { sub: `${fmt(foto.paletes)} paletes` }),
        kpi("Vencem em até 90 dias", foto.vencendo, { sub: "unidades" }),
        kpi("Bloqueadas", foto.bloqueadas, { sub: "unidades" }),
      ],
      leitura: `Última foto, de <b>${dBR(foto.data)}/${foto.data.slice(0, 4)}</b>: <b>${pct(ocup)} de ocupação</b> (${fmt(foto.ocupadas)} de ${fmt(oper)} posições operacionais), ${fmt(livres)} livres${foto.picking !== null ? ` e ${fmt(foto.picking)} de picking` : ""}.${quentes.length ? ` Acima de 92%: <b>${quentes.map((c) => esc(c.corredor)).join(", ")}</b>.` : ""} Estoque de ${fmt(foto.skus)} SKUs e ${compact(foto.unidades)} un em ${fmt(foto.paletes)} paletes${foto.vencendo ? `; ${compact(foto.vencendo)} un vencem em até 90 dias` : ""}.`,
    }],
    resumo: `Armazenagem: <b>${pct(ocup)}</b> de ocupação (última foto, ${dBR(foto.data)}).`,
    atencao,
  };
}

function areaDevolucao(i: Ind, d: Resumo["detalhes"]): Area {
  const dias = d.diario.devolucao.map((x) => x.dia), un = d.diario.devolucao.map((x) => x.v);
  const of0 = d.devolucao_ofensores[0], mot0 = d.devolucao_motivos[0];
  const sep = d.devolucao_motivos.find((m) => /SEPARA/i.test(m.nome));
  const kpis = [
    kpi("Unidades devolvidas", n0(i.devol_unidades), { sub: `${fmt(i.devol_linhas)} linhas` }),
    kpi("Clientes que devolveram", n0(i.devol_clientes)),
    kpi("Ofensor logística", ok(i.pct_ofensor_logistica) ? i.pct_ofensor_logistica * 100 : null, { dec: 1, suf: "%", sub: "das linhas devolvidas", barra: i.pct_ofensor_logistica ?? null }),
    kpi("Taxa de descarte", ok(i.taxa_descarte) ? i.taxa_descarte * 100 : null, { dec: 1, suf: "%", sub: "das unidades devolvidas", barra: i.taxa_descarte ?? null }),
  ];
  const atencao: Atencao[] = [];
  if (n0(i.pct_ofensor_logistica) >= 0.1) atencao.push({ titulo: "Devolução", valor: pct(i.pct_ofensor_logistica), texto: `das linhas devolvidas por falha <b>logística</b>${sep ? ` (erro de separação: ${fmt(sep.linhas)} linhas)` : ""}.` });
  return {
    nome: "Devolução", destaque: { valor: n0(i.devol_unidades), rotulo: "unidades devolvidas" }, tele: ["Devolução", `${compact(i.devol_unidades)} un`], kpis,
    capitulos: [{
      nome: "Devolução", titulo: "O que volta para a base", sub: "Ofensores, motivos e clientes das devoluções conferidas.",
      blocos: [
        ...kpis,
        { tipo: "stack", col: 5, titulo: "Ofensores", itens: d.devolucao_ofensores.map((o) => [o.nome, o.linhas, o.pct]) },
        ranking("Motivos", d.devolucao_motivos.map((m) => [titulo(m.nome), m.linhas, `${fmt(m.linhas)} lin.`, `${fmt(m.v)} un`]), { col: 7, tag: "linhas" }),
        ranking("Clientes que mais devolveram", d.devolucao_clientes.map((c) => [titulo(c.nome), c.v, `${compact(c.v)} un`, `${fmt(c.linhas)} linhas`]), { col: 6, tag: "unidades" }),
        colunas("Unidades devolvidas por dia", diarias(dias, un, "un"), { col: 6 }),
      ],
      leitura: n0(i.devol_linhas)
        ? `${fmt(i.devol_linhas)} linhas devolvidas (<b>${fmt(i.devol_unidades)} un</b>) por ${fmt(i.devol_clientes)} clientes.${of0 ? ` <b>${pct(of0.pct, 0)}</b> têm origem ${esc(titulo(of0.nome).toLowerCase())}; a parcela logística é de ${pct(i.pct_ofensor_logistica)}.` : ""}${mot0 ? ` Maior motivo: <b>${esc(titulo(mot0.nome))}</b> (${fmt(mot0.linhas)} linhas).` : ""}`
        : "Sem devoluções conferidas no período.",
    }],
    resumo: n0(i.devol_unidades) ? `Devolução: <b>${compact(i.devol_unidades)} un</b> (${pct(i.pct_ofensor_logistica)} por falha logística).` : "",
    atencao,
  };
}

function areaAvarias(i: Ind, d: Resumo["detalhes"]): Area {
  const dias = d.diario.avarias.map((x) => x.dia), un = d.diario.avarias.map((x) => x.v);
  const m0 = d.avarias_motivos[0], share = m0 ? razao(m0.v, n0(i.avarias_unidades)) : null;
  const kpis = [
    kpi("Unidades avariadas", n0(i.avarias_unidades), { sub: "sem vencidos" }),
    kpi("Registros de avaria", n0(i.avarias_registros)),
    kpi("Produtos afetados", n0(i.avarias_produtos)),
    kpi("Maior motivo", ok(share) ? share * 100 : null, { dec: 0, suf: "%", sub: m0 ? `${titulo(m0.nome)} · ${fmt(m0.v)} un` : "—", barra: share }),
  ];
  return {
    nome: "Avarias", destaque: { valor: n0(i.avarias_unidades), rotulo: "unidades avariadas (sem vencidos)" }, tele: ["Avarias", `${fmt(i.avarias_unidades)} un`], kpis,
    capitulos: [{
      nome: "Avarias", titulo: "Avarias físicas", sub: "Amassados, furados, vazamentos… vencidos não entram.",
      blocos: [
        ...kpis,
        ranking("Motivos", d.avarias_motivos.map((m) => [titulo(m.nome), m.v, `${fmt(m.v)} un`, `${fmt(m.registros)} registros`]), { tag: "unidades" }),
        ranking("Produtos mais afetados", d.avarias_produtos.map((p) => [p.nome, p.v, `${fmt(p.v)} un`]), { tag: "unidades" }),
        colunas("Unidades avariadas por dia", diarias(dias, un, "un")),
      ],
      leitura: n0(i.avarias_registros)
        ? `<b>${fmt(i.avarias_unidades)} un</b> avariadas em ${fmt(i.avarias_registros)} registros (${fmt(i.avarias_produtos)} produtos).${m0 ? ` Maior motivo: <b>${esc(titulo(m0.nome))}</b>, ${pct(share, 0)} das unidades.` : ""}`
        : "Sem avarias registradas no período (vencidos não entram).",
    }],
    resumo: n0(i.avarias_unidades) ? `Avarias: <b>${fmt(i.avarias_unidades)} un</b>.` : "",
    atencao: m0 && n0(i.avarias_unidades) && n0(share) >= 0.4
      ? [{ titulo: "Avarias", valor: `${fmt(i.avarias_unidades)} un`, texto: `maior motivo: <b>${esc(titulo(m0.nome))}</b> (${pct(share, 0)} das unidades).` }] : [],
  };
}

function areaTransportadoras(i: Ind, d: Resumo["detalhes"]): Area {
  const comPrazo = d.transportadoras.filter((t) => t.prazo_mediana !== null).sort((a, b) => n0(a.prazo_mediana) - n0(b.prazo_mediana));
  const rapida = comPrazo[0], lenta = comPrazo[comPrazo.length - 1];
  const kpis = [
    kpi("Prazo de entrega B2B", i.prazo_entrega_mediana ?? null, { suf: ` ${dia1(i.prazo_entrega_mediana)}`, sub: "mediana, romaneio → entrega" }),
    kpi("Pedidos B2B despachados", n0(i.despachados_b2b)),
    kpi("Transportadoras", n0(i.transportadoras)),
    kpi("Com data de entrega", ok(i.cobertura_prazo) ? i.cobertura_prazo * 100 : null, { dec: 1, suf: "%", barra: i.cobertura_prazo ?? null }),
  ];
  return {
    nome: "Transportadoras", destaque: { valor: i.prazo_entrega_mediana ?? null, txt: "—", suf: ` ${dia1(i.prazo_entrega_mediana)}`, rotulo: "prazo mediano de entrega B2B" },
    tele: ["Transporte", `${fmt(i.prazo_entrega_mediana)} ${dia1(i.prazo_entrega_mediana)}`], kpis,
    capitulos: [{
      nome: "Transportadoras", titulo: "Para onde a carga voa", sub: "Prazo mediano por transportadora (30+ pedidos com data) e por estado (10+).",
      blocos: [
        ...kpis,
        { tipo: "prazos", col: 7, titulo: "Transportadoras · prazo mediano", itens: d.transportadoras.map((t) => [t.nome, t.pedidos, t.prazo_mediana]) },
        { tipo: "mapa", col: 5, titulo: "Prazo mediano por UF", tag: "dias", ufs: d.ufs.filter((u) => u.prazo_mediana !== null).map((u) => [u.uf, u.prazo_mediana, `${u.uf} · ${fmt(u.prazo_mediana)} ${dia1(u.prazo_mediana)} · ${fmt(u.com_prazo)} pedidos com data`]) },
      ],
      leitura: n0(i.despachados_b2b)
        ? `${fmt(i.transportadoras)} transportadoras levaram <b>${fmt(i.despachados_b2b)} pedidos B2B</b>; prazo mediano de <b>${fmt(i.prazo_entrega_mediana)} ${dia1(i.prazo_entrega_mediana)}</b>, apurado em ${pct(i.cobertura_prazo)} dos pedidos.${rapida && lenta && rapida !== lenta ? ` Mais rápida: <b>${esc(titulo(rapida.nome))}</b> (${fmt(rapida.prazo_mediana)} d); mais lenta: <b>${esc(titulo(lenta.nome))}</b> (${fmt(lenta.prazo_mediana)} d).` : ""}`
        : "Sem pedidos B2B despachados no período.",
    }],
    resumo: ok(i.prazo_entrega_mediana) ? `Transporte: prazo mediano de <b>${fmt(i.prazo_entrega_mediana)} ${dia1(i.prazo_entrega_mediana)}</b>.` : "",
    atencao: lenta && n0(lenta.prazo_mediana) > 8
      ? [{ titulo: "Prazo B2B", valor: `${fmt(lenta.prazo_mediana)} d`, texto: `<b>${esc(titulo(lenta.nome))}</b> leva ${fmt(lenta.prazo_mediana)} dias na mediana${rapida && rapida !== lenta ? `; ${esc(titulo(rapida.nome))}, ${fmt(rapida.prazo_mediana)}` : ""}.` }] : [],
  };
}

function areaClientes(i: Ind, d: Resumo["detalhes"]): Area {
  const c0 = d.clientes[0], share = c0 && ok(c0.valor) ? razao(c0.valor, n0(i.valor_b2b)) : null;
  const kpis = [
    kpi("Clientes B2B atendidos", n0(i.clientes_b2b)),
    kpi("Clientes novos", i.clientes_novos ?? null, { sub: "1º pedido B2B no período" }),
    kpi("Valor dos pedidos B2B", null, { txt: money(i.valor_b2b) }),
    kpi("Ticket médio B2B", null, { txt: money(i.ticket_medio_b2b) }),
  ];
  return {
    nome: "Clientes", destaque: { valor: n0(i.clientes_b2b), rotulo: "clientes B2B atendidos" }, tele: ["Clientes", `${fmt(i.clientes_b2b)} B2B`], kpis,
    capitulos: [{
      nome: "Clientes", titulo: "Quem compra", sub: "Maiores clientes B2B por valor e clientes por estado.",
      blocos: [
        ...kpis,
        { tipo: "tabela", col: 7, titulo: "Maiores clientes B2B · valor", cols: ["Cliente", "Pedidos", "Unidades", "Valor"],
          linhas: d.clientes.map((c) => [titulo(c.nome), fmt(c.pedidos), compact(c.unidades), money(c.valor)]), barras: d.clientes.map((c) => n0(c.valor)) },
        { tipo: "mapa", col: 5, titulo: "Clientes B2B por UF", tag: "clientes", ufs: d.ufs.filter((u) => u.clientes).map((u) => [u.uf, u.clientes, `${u.uf} · ${fmt(u.clientes)} clientes B2B`]) },
      ],
      leitura: n0(i.clientes_b2b)
        ? `<b>${fmt(i.clientes_b2b)} clientes B2B</b> atendidos${ok(i.clientes_novos) ? `, ${fmt(i.clientes_novos)} novos` : ""}${ok(i.valor_b2b) ? `, somando ${money(i.valor_b2b)} em pedidos (ticket médio de ${money(i.ticket_medio_b2b)})` : ""}.${c0 ? ` Maior cliente: <b>${esc(titulo(c0.nome))}</b>${ok(c0.valor) ? ` (${money(c0.valor)}${ok(share) ? `, ${pct(share, 0)} do valor B2B` : ""})` : ""}.` : ""}`
        : "Sem pedidos B2B no período.",
    }],
    resumo: n0(i.clientes_b2b) ? `Clientes: <b>${fmt(i.clientes_b2b)}</b> B2B atendidos.` : "",
    atencao: c0 && n0(share) >= 0.2
      ? [{ titulo: "Concentração", valor: pct(share, 0), texto: `do valor B2B em um só cliente: <b>${esc(titulo(c0.nome))}</b>.` }] : [],
  };
}

/* ------------------------------------------------------------------ */
/* Ritmo Operacional: intervalo de datas                                */
/* ------------------------------------------------------------------ */

function diasEntre(de: string, ate: string) {
  const out: string[] = [];
  for (let d = new Date(`${de}T12:00:00`); ; d.setDate(d.getDate() + 1)) {
    const iso = `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
    if (iso > ate) break;
    out.push(iso);
  }
  return out;
}
const porDia = (rows: any[], dias: string[], campo = "v") => { const m = new Map(rows.map((r) => [String(r.dia), Number(r[campo] ?? 0)])); return dias.map((d) => m.get(d) ?? 0); };

/** Capítulo padrão do Ritmo: total, média por dia com registro, melhor dia, dias com registro + colunas diárias + ranking. */
function areaRitmo(nome: string, unidade: string, rotulo: string, dias: string[], vals: number[], rank: [string, number, string, string?][], rankTit: string,
  extra: { kpi?: Bloco; resumoUn?: string; sub?: string } = {}): Area {
  const total = soma(vals), com = vals.filter((v) => v > 0).length, media = com ? total / com : null;
  const p = pico(dias, vals);
  const uteis = dias.map((d, k) => [new Date(`${d}T12:00:00`).getDay(), vals[k]!] as const);
  const mU = (() => { const a = uteis.filter(([w, v]) => w > 0 && w < 6 && v > 0).map(([, v]) => v); return a.length ? soma(a) / a.length : null; })();
  const mF = (() => { const a = uteis.filter(([w, v]) => (w === 0 || w === 6) && v > 0).map(([, v]) => v); return a.length ? soma(a) / a.length : null; })();
  const hojeIso = new Date().toISOString().slice(0, 10);
  const uteisSem = dias.filter((d, k) => { const w = new Date(`${d}T12:00:00`).getDay(); return w > 0 && w < 6 && d < hojeIso && !(vals[k]! > 0); });
  const kpis = [
    kpi(`${cap(rotulo)} no período`, total, { sub: `${dBR(dias[0]!)} a ${dBR(dias[dias.length - 1]!)}` }),
    kpi("Média por dia", media, { sub: "dias com registro" }),
    kpi("Melhor dia", p ? p.v : null, { sub: p ? `${dBR(p.dia)}` : "—" }),
    extra.kpi ?? kpi("Dias com registro", com, { sub: `de ${dias.length} no período`, barra: razao(com, dias.length) }),
  ];
  return {
    nome, destaque: { valor: total, rotulo: `${rotulo} no período` }, tele: [nome, `${compact(total)} ${unidade}`], kpis,
    capitulos: [{
      nome, titulo: nome, sub: extra.sub ?? `${cap(rotulo)} por dia no período.`,
      blocos: [
        ...kpis,
        colunas(`${cap(rotulo)} por dia`, diarias(dias, vals, unidade), { col: rank.length ? 8 : 12 }),
        ...(rank.length ? [ranking(rankTit, rank, { col: 4 })] : []),
      ],
      leitura: total
        ? `<b>${fmt(total)} ${esc(rotulo)}</b> em ${fmt(com)} dias com registro — média de <b>${fmt(media)} por dia</b>.${p ? ` Melhor dia: <b>${dBR(p.dia)}</b> (${fmt(p.v)}).` : ""}${mU !== null && mF !== null ? ` Dias úteis têm média de ${fmt(mU)} contra ${fmt(mF)} nos fins de semana.` : ""}${rank[0] ? ` Maior volume: <b>${esc(rank[0][0])}</b> (${esc(rank[0][2])}).` : ""}`
        : `Sem registros de ${esc(rotulo)} no período.`,
    }],
    resumo: total ? `${esc(nome)}: <b>${compact(total)} ${esc(extra.resumoUn ?? unidade)}</b>.` : "",
    atencao: uteisSem.length >= 2
      ? [{ titulo: nome, valor: `${uteisSem.length} dias úteis`, texto: `sem registro de ${esc(rotulo)} (${uteisSem.slice(0, 6).map(dBR).join(", ")}${uteisSem.length > 6 ? "…" : ""}) — confira se a planilha foi enviada.` }] : [],
  };
}

async function areasRitmo(ids: string[], de: string, ate: string, dias: string[]) {
  const p = [de, `${ate} 23:59:59`];
  const out: Area[] = [];
  for (const id of ids) {
    if (id === "conferencia") {
      const [[dia], [conf], [[qtd]]] = await Promise.all([
        pool.query<any[]>(`SELECT DATE_FORMAT(data_geracao, '%Y-%m-%d') AS dia, SUM(COALESCE(qtd_apontada, 0)) AS v FROM itens_separacao
          WHERE conferente IS NOT NULL AND data_geracao >= ? AND data_geracao <= ? GROUP BY dia`, p),
        pool.query<any[]>(`SELECT conferente AS nome, SUM(COALESCE(qtd_apontada, 0)) AS v, COUNT(DISTINCT DATE(data_geracao)) AS dias FROM itens_separacao
          WHERE conferente IS NOT NULL AND data_geracao >= ? AND data_geracao <= ? GROUP BY conferente ORDER BY v DESC, nome LIMIT 8`, p),
        pool.query<any[]>(`SELECT COUNT(DISTINCT conferente) AS n FROM itens_separacao WHERE conferente IS NOT NULL AND data_geracao >= ? AND data_geracao <= ?`, p),
      ]);
      const rotConf = rotulosNomes(conf.map((c) => c.nome)); // conferentes pelo primeiro nome (server/nomes.ts)
      out.push(areaRitmo("Conferência", "un", "unidades apontadas", dias, porDia(dia, dias),
        conf.map((c) => [rotConf[String(c.nome)] ?? String(c.nome), Number(c.v), compact(Number(c.v)), `${fmt(Number(c.dias))} dias · ${fmt(Number(c.v) / Math.max(1, Number(c.dias)))} un/dia`]),
        "Conferentes", { kpi: kpi("Conferentes", Number(qtd?.n ?? 0), { sub: "com apontamento no período" }) }));
    } else if (id === "expedicao") {
      const [[dia], [can]] = await Promise.all([
        pool.query<any[]>(`SELECT DATE_FORMAT(ped_emissao, '%Y-%m-%d') AS dia, COUNT(*) AS v, SUM(status_pedido IN ('FATURADO','FATURADO-PARCIAL')) AS fat
          FROM pedidos WHERE ped_emissao >= ? AND ped_emissao <= ? GROUP BY dia`, p),
        pool.query<any[]>(`SELECT COALESCE(canal, '—') AS nome, COUNT(*) AS v FROM pedidos WHERE ped_emissao >= ? AND ped_emissao <= ? GROUP BY nome ORDER BY v DESC, nome`, p),
      ]);
      const fat = soma(dia.map((r) => Number(r.fat ?? 0))), tot = soma(dia.map((r) => Number(r.v)));
      out.push(areaRitmo("Expedição", "pedidos", "pedidos emitidos", dias, porDia(dia, dias), can.map((c) => [String(c.nome), Number(c.v), fmt(Number(c.v))]), "Canal",
        { kpi: kpi("Faturados", tot ? (fat / tot) * 100 : null, { dec: 1, suf: "%", sub: `${fmt(fat)} pedidos`, barra: razao(fat, tot) }) }));
    } else if (id === "recebimento") {
      const [[fab], [ter], [ttr]] = await Promise.all([
        pool.query<any[]>(`SELECT DATE_FORMAT(data, '%Y-%m-%d') AS dia, SUM(COALESCE(qtd_total, 0)) AS v, COUNT(*) AS carretas FROM carretas WHERE data >= ? AND data <= ? GROUP BY dia`, p),
        pool.query<any[]>(`SELECT DATE_FORMAT(data_recebimento, '%Y-%m-%d') AS dia, SUM(COALESCE(quantidade, 0)) AS v FROM recebimento_terceiros WHERE data_recebimento >= ? AND data_recebimento <= ? GROUP BY dia`, p),
        pool.query<any[]>(`SELECT COALESCE(NULLIF(empresa, ''), '(sem empresa)') AS nome, SUM(COALESCE(quantidade, 0)) AS v FROM recebimento_terceiros
          WHERE data_recebimento >= ? AND data_recebimento <= ? GROUP BY nome ORDER BY v DESC, nome LIMIT 6`, p),
      ]);
      const f = porDia(fab, dias), t = porDia(ter, dias), carretas = soma(fab.map((r) => Number(r.carretas)));
      const rank: [string, number, string][] = [["Fábrica (transferência)", soma(f), `${compact(soma(f))} un`], ...ter.length ? ttr.map((e) => [`Terceiro · ${e.nome}`, Number(e.v), `${compact(Number(e.v))} un`] as [string, number, string]) : []];
      out.push(areaRitmo("Recebimento", "un", "unidades recebidas", dias, dias.map((_, k) => f[k]! + t[k]!), rank.filter((r) => r[1] > 0).sort((a, b) => b[1] - a[1]), "Origem",
        { kpi: kpi("Carretas da fábrica", carretas, { sub: `${compact(soma(t))} un de terceiros` }), sub: "Fábrica + terceiros, por dia." }));
    } else if (id === "devolucao") {
      const [[dia], [mot]] = await Promise.all([
        pool.query<any[]>(`SELECT DATE_FORMAT(data_conferencia, '%Y-%m-%d') AS dia, SUM(COALESCE(quantidade_recebida, 0)) AS v, COUNT(*) AS linhas FROM devolucoes
          WHERE data_conferencia >= ? AND data_conferencia <= ? GROUP BY dia`, p),
        pool.query<any[]>(`SELECT COALESCE(NULLIF(motivo, ''), '(sem motivo)') AS nome, COUNT(*) AS linhas, SUM(COALESCE(quantidade_recebida, 0)) AS v FROM devolucoes
          WHERE data_conferencia >= ? AND data_conferencia <= ? GROUP BY nome ORDER BY linhas DESC, nome LIMIT 6`, p),
      ]);
      out.push(areaRitmo("Devolução", "un", "unidades devolvidas", dias, porDia(dia, dias), mot.map((m) => [titulo(m.nome), Number(m.linhas), `${fmt(Number(m.linhas))} lin.`, `${fmt(Number(m.v))} un`]), "Motivos",
        { kpi: kpi("Linhas devolvidas", soma(dia.map((r) => Number(r.linhas))), { sub: "no período" }) }));
    } else if (id === "movimentacao") {
      const [[dia], [op], [[qtd]]] = await Promise.all([
        pool.query<any[]>(`SELECT DATE_FORMAT(data_valor, '%Y-%m-%d') AS dia, COUNT(*) AS v FROM movimentos WHERE data_valor >= ? AND data_valor <= ? GROUP BY dia`, [de, ate]),
        pool.query<any[]>(`SELECT usuario AS nome, COUNT(*) AS v, COUNT(DISTINCT data_valor) AS dias FROM movimentos
          WHERE usuario IS NOT NULL AND data_valor >= ? AND data_valor <= ? GROUP BY usuario ORDER BY v DESC, nome LIMIT 8`, [de, ate]),
        pool.query<any[]>(`SELECT COUNT(DISTINCT usuario) AS n FROM movimentos WHERE usuario IS NOT NULL AND data_valor >= ? AND data_valor <= ?`, [de, ate]),
      ]);
      const rotOp = rotulosNomes(op.map((o) => o.nome)); // operadores pelo primeiro nome (server/nomes.ts)
      out.push(areaRitmo("Movimentação", "mov.", "movimentações", dias, porDia(dia, dias),
        op.map((o) => [rotOp[String(o.nome)] ?? String(o.nome), Number(o.v), fmt(Number(o.v)), `${fmt(Number(o.dias))} dias · ${fmt(Number(o.v) / Math.max(1, Number(o.dias)))}/dia`]), "Operadores",
        { kpi: kpi("Operadores", Number(qtd?.n ?? 0), { sub: "com movimentação no período" }) }));
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* montagem: Ignição → áreas → Pouso                                     */
/* ------------------------------------------------------------------ */

function montar(areas: Area[], per: { nome: string; parcial: boolean; rotulo: string; fonte: string }): Capitulo[] {
  const a0 = areas[0]!;
  const ign: Bloco[] = [
    { tipo: "hero", col: 7, valor: a0.destaque.valor, dec: a0.destaque.dec ?? 0, suf: a0.destaque.suf ?? "", txt: a0.destaque.txt ?? "—", rotulo: a0.destaque.semPeriodo ? a0.destaque.rotulo : `${a0.destaque.rotulo} · ${per.rotulo}` },
    { tipo: "lancamento", col: 5, rows: 4, tele: areas.slice(0, 5).map((a) => a.tele) },
  ];
  // Uma área só: os 4 primeiros indicadores dela; várias: o destaque de cada uma das seguintes.
  const cards: Bloco[] = areas.length === 1
    ? a0.kpis.slice(1, 5)
    : areas.slice(1, 5).map((a) => kpi(a.nome, a.destaque.valor, { dec: a.destaque.dec, suf: a.destaque.suf, txt: a.destaque.txt, sub: a.destaque.rotulo }));
  const larg = ({ 1: [7], 2: [4, 3], 3: [4, 3, 7], 4: [4, 3, 3, 4] } as Record<number, number[]>)[cards.length] ?? [];
  cards.forEach((c, k) => ign.push({ ...c, col: larg[k] ?? 3 }));
  ign.push({ tipo: "ticker", col: 7, itens: [
    ...areas.map((a) => `<b>${esc(a.nome)}</b> ${esc(a.tele[1])}`),
    `período <b>${esc(per.rotulo)}</b>`, `fonte <b>${esc(per.fonte)}</b>`] });
  const resumos = areas.length > 1 ? areas.map((a) => a.resumo).filter(Boolean).slice(0, 3) : [];
  const capitulos: Capitulo[] = [{
    nome: "Ignição", titulo: "", blocos: ign, dur: 10000,
    leitura: `Telemetria de <b>${esc(per.nome)}</b>${per.parcial ? " (parcial)" : ""} — ${areas.map((a) => esc(a.nome)).join(", ")}, ${areas.length + 2} capítulos. ${resumos.join(" ")}`.trim(),
  }];
  for (const a of areas) capitulos.push(...a.capitulos);
  const atencao = areas.flatMap((a) => a.atencao).slice(0, 4);
  let pouso: Bloco[];
  if (atencao.length) {
    pouso = atencao.map((t, k) => ({ tipo: "atencao", col: k % 2 ? 4 : 5, ...t, cor: t.cor ?? ["var(--orange)", "var(--red)", "var(--amber)", "var(--cyan)"][k % 4] }));
    pouso.splice(Math.min(2, pouso.length), 0, { tipo: "pouso", col: 3, rows: 2 });
  } else {
    // Sem alertas: o pouso mostra o resumo da missão (o destaque de cada área).
    pouso = areas.length === 1
      ? a0.kpis.slice(0, 4).map((k) => ({ ...k, col: 3 }))
      : areas.slice(0, 6).map((a) => kpi(a.nome, a.destaque.valor, { dec: a.destaque.dec, suf: a.destaque.suf, txt: a.destaque.txt, sub: a.destaque.rotulo }));
    pouso.splice(Math.min(3, pouso.length), 0, { tipo: "pouso", col: 3, rows: 2 });
  }
  pouso.push({ tipo: "reiniciar", col: 3 });
  capitulos.push({
    nome: "Pouso", titulo: atencao.length ? "Pontos de atenção" : "Resumo da missão", sub: atencao.length ? "Onde agir primeiro — e o pouso da missão." : "Sem alertas pelas regras de cada área — o destaque de cada uma e o pouso.",
    blocos: pouso, dur: 13000,
    leitura: atencao.length ? `${atencao.length} ${atencao.length === 1 ? "ponto" : "pontos"} para acompanhar: ${atencao.map((t) => `<b>${esc(t.titulo)}</b>`).join(", ")}.` : "Missão sem alertas pelas regras de cada área.",
  });
  return capitulos;
}

function preencher(html: string, lacuna: string, valor: string) {
  const partes = html.split(lacuna);
  if (partes.length !== 2) throw new Error(`Modelo da telemetria inválido: lacuna ${lacuna} aparece ${partes.length - 1} vezes.`);
  return partes.join(valor);
}

async function gerar(areas: Area[], titulo: string, codigo: string, extenso: string, per: { nome: string; parcial: boolean; rotulo: string; fonte: string }) {
  let html = await readFile(MODELO, "utf-8");
  html = preencher(html, "{{TITULO}}", esc(titulo));
  html = preencher(html, "{{CODIGO}}", esc(codigo));
  html = preencher(html, "{{EXTENSO}}", esc(extenso));
  html = preencher(html, "__DATA__", json({ gerado: agoraBR(), capitulos: montar(areas, per) }));
  return html;
}

const sufixoArquivo = (ids: string[], todas: number, base: string) =>
  ids.length === todas ? base : ids.length <= 3 ? ids.join("-") : `${base}-${ids.length}-areas`;

/** Controle Geral: áreas escolhidas de um mês do histórico. Só Armazenagem
 * não depende do mês (última foto): sem mês, usa o mês da foto para a
 * acurácia do inventário. */
export async function buildTelemetriaAreas(ids: string[], mesPedido: MesRef | null) {
  const foto = ids.includes("armazenagem") ? await ultimaFotoArmazenagem() : null;
  const soArm = ids.length === 1 && ids[0] === "armazenagem";
  let m = mesPedido;
  if (!m) {
    const mf = foto ? { ano: Number(foto.data.slice(0, 4)), mes: Number(foto.data.slice(5, 7)) } : null;
    m = mf && mesValido(mf) ? mf : periodosResumo().atual;
  }
  const r = await resumoDoMes(m);
  const i = completar(r.indicadores) as Ind, d = r.detalhes; // contagem ausente = 0, taxa ausente = null
  const montadores: Record<string, () => Area> = {
    recebimento: () => areaRecebimento(i, d), expedicao: () => areaExpedicao(i, d), conferentes: () => areaConferentes(i, d),
    movimentacao: () => areaMovimentacao(i, d), armazenagem: () => areaArmazenagem(i, foto), devolucao: () => areaDevolucao(i, d),
    avarias: () => areaAvarias(i, d), transportadoras: () => areaTransportadoras(i, d), clientes: () => areaClientes(i, d),
  };
  const ordem = AREAS_CG.map((a) => a.id as string).filter((id) => ids.includes(id));
  const areas = ordem.map((id) => montadores[id]!());
  const mes = MESES[m.mes - 1]!, parcial = r.periodo.parcial;
  const nomes = areas.map((a) => a.nome);
  if (soArm && foto) {
    const quando = `${dBR(foto.data)}/${foto.data.slice(0, 4)}`;
    const html = await gerar(areas, `Telemetria · Armazenagem · última foto ${quando} · IM`, foto.data, `Armazenagem · última foto ${quando}`,
      { nome: `${quando} (última foto)`, parcial: false, rotulo: `última foto ${quando}`, fonte: "Controle Geral" });
    return { html, arquivo: `telemetria-armazenagem-${foto.data}-im.html` };
  }
  const codigo = `${m.ano}-${dd(m.mes)}`;
  const html = await gerar(areas, `Telemetria · ${nomes.length > 3 ? "Controle Geral" : nomes.join(" + ")} · ${cap(mes)} ${m.ano}${parcial ? " (parcial)" : ""} · IM`,
    codigo, `${nomes.length > 3 ? "Controle Geral" : nomes.join(" + ")} · ${nomeMes(m)}${parcial ? " (parcial)" : ""}`,
    { nome: nomeMes(m), parcial, rotulo: `${mes} ${m.ano}${parcial ? " (parcial)" : ""}`, fonte: "Controle Geral" });
  return { html, arquivo: `telemetria-${sufixoArquivo(ordem, AREAS_CG.length, "controle-geral")}-${codigo}-im${parcial ? "-parcial" : ""}.html` };
}

/** Ritmo Operacional: áreas escolhidas num intervalo de datas (até MAX_DIAS_RITMO dias). */
export async function buildTelemetriaRitmo(ids: string[], de: string, ate: string) {
  const dias = diasEntre(de, ate);
  const ordem = AREAS_RITMO.map((a) => a.id as string).filter((id) => ids.includes(id));
  const areas = await areasRitmo(ordem, de, ate, dias);
  const rotulo = `${dBR(de)} a ${dBR(ate)}/${ate.slice(0, 4)}`;
  const html = await gerar(areas, `Telemetria · Ritmo Operacional · ${rotulo} · IM`, `${de} → ${ate}`,
    `Ritmo Operacional · ${areas.map((a) => a.nome).join(", ")} · ${rotulo}`, { nome: rotulo, parcial: false, rotulo, fonte: "Ritmo Operacional" });
  return { html, arquivo: `telemetria-ritmo-${sufixoArquivo(ordem, AREAS_RITMO.length, "geral")}-${de}_${ate}-im.html` };
}

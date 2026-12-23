/** Resumo Mensal e Anual: anos → meses (a partir de 09/2026). Cada mês é um
 * conjunto de painéis no estilo "torre de controle" (visão geral + um painel
 * por área): faixa de indicadores com ícones e uma grade de velocímetros,
 * colunas, rankings e mapa por UF. Barra lateral com ano/mês; modo
 * apresentação (um painel por slide, ajustado à tela) e impressão/PDF.
 * Dados em /api/resumo (server/kpis/resumo.ts). */
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { BarrasH, Colunas, FaixaKpi, MapaUF, Seletor, StatTile, Velocimetro, VerDados, formatar, type Formato, type ItemFaixa, type SerieInfo, type Variacao } from "../components/ResumoGraficos";

type Ind = Record<string, number | null | undefined>;
interface MesRef { ano: number; mes: number }
interface Periodos {
  inicio: string; atual: MesRef;
  anos: { ano: number; meses: (MesRef & { parcial: boolean })[]; semVisaoAno?: boolean }[];
  geradoEm?: string; // só no HTML exportado
}
interface Nomeado { nome: string; v: number; [k: string]: unknown }
interface Detalhes {
  diario: Record<"pedidos" | "recebimento" | "devolucao" | "separacao" | "avarias", { dia: string; v: number }[]>;
  ufs: { uf: string; pedidos: number; b2b: number; clientes: number; prazo_mediana: number | null; com_prazo: number }[];
  canais: { base: string; origem: string; pedidos: number }[];
  terceiros_empresas: { nome: string; nfs: number; v: number }[];
  terceiros_transportadoras: { nome: string; nfs: number; v: number }[];
  produtos_expedidos: Nomeado[];
  conferentes: (Nomeado & { b2b: number; b2c: number; dias: number; por_dia: number | null })[];
  separacao_canal: { dia: string; b2b: number; b2c: number }[];
  recebimento_dia: {
    dias: { dia: string; carretas: number; nfs_terceiros: number; fab_un: number; fab_cx: number; fab_pal: number; ter_un: number; ter_cx: number; ter_pal: number; un: number; cx: number; pal: number }[];
    caixas_estimadas: boolean; cobertura_paletes_terceiros: number | null;
  };
  devolucao_motivos: (Nomeado & { linhas: number })[];
  devolucao_ofensores: { nome: string; linhas: number; pct: number | null }[];
  devolucao_clientes: (Nomeado & { linhas: number })[];
  avarias_motivos: (Nomeado & { registros: number })[];
  avarias_produtos: Nomeado[];
  transportadoras: { nome: string; pedidos: number; prazo_mediana: number | null; com_prazo: number }[];
  clientes: { nome: string; codigo: string; pedidos: number; unidades: number; valor: number | null }[];
  movimentacao: {
    operadores: { nome: string; v: number; dias: number; entradas: number; saidas: number; transferencias: number; por_dia: number | null }[];
    dias: { dia: string; total: number; entradas: number; saidas: number; transferencias: number; operadores: number }[];
    horas: { hora: number; v: number }[];
    tipos: { tipo: string; nome: string; registros: number; un: number }[];
  };
  // opcionais: arquivos exportados antes destes painéis não trazem
  financeiro?: {
    dias: { dia: string; b2b: number; b2c: number }[];
    clientes: { nome: string; codigo: string; pedidos: number; valor: number; interno: boolean }[];
    ufs: { uf: string; pedidos: number; valor: number }[];
    transportadoras: { nome: string; pedidos: number; valor: number }[];
  };
  inventario?: {
    dias: { dia: string; ok: number; div: number }[];
    conferentes: { nome: string; fichas: number; paletes_contados: number; paletes_divergentes: number; acuracidade: number | null; unidades: number; minutos: number }[];
    produtos: { codigo: string; descricao: string; paletes_contados: number; paletes_divergentes: number; dif_paletes: number }[];
    fichas: { id: number; titulo: string; data: string; status: string; conferente: string | null; minutos: number | null; paletes: number;
      paletes_contados: number; paletes_divergentes: number; acuracidade: number | null; dif_paletes: number | null }[];
  };
}
interface ResumoMes {
  periodo: MesRef & { nome: string; inicio: string; parcial: boolean; hoje: string };
  anterior: (MesRef & { nome: string; indicadores: Ind }) | null;
  indicadores: Ind;
  detalhes: Detalhes;
}
interface ResumoAno { ano: number; meses: (MesRef & { nome: string; parcial: boolean; indicadores: Ind })[]; totais: Ind; mesesComDados: number }

const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MES_LONGO = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const curto = (m: MesRef) => `${MES_CURTO[m.mes - 1]}/${String(m.ano).slice(2)}`;
const diasNoMes = (m: MesRef) => new Date(m.ano, m.mes, 0).getDate();

/* ---------------- fonte de dados ----------------
   Ao vivo: /api/resumo. No HTML exportado (Administração › Exportar), os dados
   dos meses escolhidos vêm embutidos em window.__RESUMO_EXPORT__ e a página
   funciona sem servidor (ver src/export/resumoOffline.tsx). */
interface ResumoOffline { periodos: Periodos; meses: Record<string, ResumoMes>; anos: Record<string, ResumoAno> }
const OFFLINE = typeof window !== "undefined" ? (window as unknown as { __RESUMO_EXPORT__?: ResumoOffline }).__RESUMO_EXPORT__ : undefined;

function buscar<T>(caminho: string): Promise<T> {
  if (!OFFLINE) return api.get<T>(caminho);
  const p = caminho.split("/").filter(Boolean); // resumo, periodos | resumo, mes, 2026, 9 | resumo, ano, 2026
  const dado = p[1] === "periodos" ? OFFLINE.periodos : p[1] === "mes" ? OFFLINE.meses[`${p[2]}-${p[3]}`] : OFFLINE.anos[p[2] ?? ""];
  return dado ? Promise.resolve(dado as T) : Promise.reject(new Error("Este período não foi incluído no arquivo exportado."));
}

/* ---------------- catálogo de indicadores ---------------- */

/** volume = soma no mês (no mês em andamento compara pelo ritmo diário); distinto =
 * contagem de distintos (não escala com os dias -- sem comparação em mês parcial). */
interface KpiDef { rotulo: string; f: Formato; melhor: "maior" | "menor" | null; volume: boolean; distinto?: boolean }
const K: Record<string, KpiDef> = {
  pedidos: { rotulo: "Pedidos emitidos", f: "n", melhor: null, volume: true },
  pedidos_b2b: { rotulo: "Pedidos B2B", f: "n", melhor: null, volume: true },
  pedidos_b2c: { rotulo: "Pedidos B2C", f: "n", melhor: null, volume: true },
  unidades_pedidas: { rotulo: "Unidades pedidas", f: "n", melhor: null, volume: true },
  pct_faturados: { rotulo: "Pedidos faturados", f: "pct", melhor: "maior", volume: false },
  pct_incompletos: { rotulo: "Faturados incompletos", f: "pct", melhor: "menor", volume: false },
  ciclo_emissao_romaneio_mediana: { rotulo: "Emissão → romaneio (mediana)", f: "dias", melhor: "menor", volume: false },
  linhas_separadas: { rotulo: "Linhas de separação geradas", f: "n", melhor: null, volume: true },
  conferentes: { rotulo: "Conferentes ativos", f: "n", melhor: null, volume: false, distinto: true },
  unidades_apontadas: { rotulo: "Unidades separadas", f: "n", melhor: null, volume: true },
  unidades_apontadas_b2b: { rotulo: "Separadas B2B", f: "n", melhor: null, volume: true },
  unidades_apontadas_b2c: { rotulo: "Separadas B2C", f: "n", melhor: null, volume: true },
  linhas_apontadas: { rotulo: "Linhas apontadas", f: "n", melhor: null, volume: true },
  un_por_conferente_dia: { rotulo: "Unidades por conferente/dia", f: "n", melhor: "maior", volume: false },
  unidades_transf: { rotulo: "Unidades recebidas da fábrica", f: "n", melhor: null, volume: true },
  carretas_transf: { rotulo: "Carretas de transferência", f: "n", melhor: null, volume: true },
  nfs_transf: { rotulo: "NFs de transferência", f: "n", melhor: null, volume: true },
  unidades_terceiros: { rotulo: "Unidades de terceiros", f: "n", melhor: null, volume: true },
  nfs_terceiros: { rotulo: "NFs de terceiros", f: "n", melhor: null, volume: true },
  devol_linhas: { rotulo: "Linhas de devolução", f: "n", melhor: "menor", volume: true },
  devol_unidades: { rotulo: "Unidades devolvidas", f: "n", melhor: "menor", volume: true },
  devol_clientes: { rotulo: "Clientes que devolveram", f: "n", melhor: "menor", volume: true, distinto: true },
  taxa_descarte: { rotulo: "Taxa de descarte", f: "pct", melhor: "menor", volume: false },
  pct_ofensor_logistica: { rotulo: "Devoluções por falha logística", f: "pct", melhor: "menor", volume: false },
  ocupacao: { rotulo: "Ocupação do armazém", f: "pct", melhor: null, volume: false },
  posicoes_ocupadas: { rotulo: "Posições ocupadas", f: "n", melhor: null, volume: false },
  skus: { rotulo: "Produtos (SKUs) em estoque", f: "n", melhor: null, volume: false },
  estoque_unidades: { rotulo: "Unidades em estoque", f: "n", melhor: null, volume: false },
  paletes: { rotulo: "Paletes em estoque", f: "n", melhor: null, volume: false },
  vencendo_90d: { rotulo: "Vencem em até 90 dias (un.)", f: "n", melhor: "menor", volume: false },
  bloqueadas: { rotulo: "Unidades bloqueadas", f: "n", melhor: "menor", volume: false },
  movimentacoes: { rotulo: "Movimentações no WMS", f: "n", melhor: null, volume: true },
  mov_operadores: { rotulo: "Operadores ativos", f: "n", melhor: null, volume: false, distinto: true },
  mov_por_operador_dia: { rotulo: "Movimentações por operador/dia", f: "n", melhor: "maior", volume: false },
  mov_n_entradas: { rotulo: "Entradas no estoque", f: "n", melhor: null, volume: true },
  mov_n_saidas: { rotulo: "Saídas do estoque", f: "n", melhor: null, volume: true },
  mov_n_transf: { rotulo: "Transferências de endereço", f: "n", melhor: null, volume: true },
  inventario_acuracia: { rotulo: "Acurácia do inventário cíclico", f: "pct", melhor: "maior", volume: false },
  avarias_registros: { rotulo: "Registros de avaria", f: "n", melhor: "menor", volume: true },
  avarias_unidades: { rotulo: "Unidades avariadas", f: "n", melhor: "menor", volume: true },
  avarias_produtos: { rotulo: "Produtos afetados", f: "n", melhor: "menor", volume: true, distinto: true },
  despachados_b2b: { rotulo: "Pedidos B2B despachados", f: "n", melhor: null, volume: true },
  transportadoras: { rotulo: "Transportadoras ativas", f: "n", melhor: null, volume: false, distinto: true },
  prazo_entrega_mediana: { rotulo: "Prazo de entrega B2B (mediana)", f: "dias", melhor: "menor", volume: false },
  cobertura_prazo: { rotulo: "Pedidos com data de entrega", f: "pct", melhor: "maior", volume: false },
  carretas_fabrica: { rotulo: "Carretas fábrica → CD", f: "n", melhor: null, volume: true },
  km_fabrica: { rotulo: "Km rodados fábrica ↔ CD", f: "km", melhor: null, volume: true },
  clientes_b2b: { rotulo: "Clientes B2B atendidos", f: "n", melhor: "maior", volume: true, distinto: true },
  clientes_novos: { rotulo: "Clientes novos", f: "n", melhor: "maior", volume: true },
  valor_b2b: { rotulo: "Valor dos pedidos B2B", f: "brl", melhor: "maior", volume: true },
  ticket_medio_b2b: { rotulo: "Ticket médio B2B", f: "brl", melhor: "maior", volume: false },
  recebidas_total: { rotulo: "Unidades recebidas", f: "n", melhor: null, volume: true },
  // Financeiro (mesmas definições da aba Financeiro; intercompany incluído)
  fin_faturado: { rotulo: "Faturamento", f: "brl", melhor: "maior", volume: true },
  fin_ticket: { rotulo: "Ticket médio faturado", f: "brl", melhor: "maior", volume: false },
  fin_aberto: { rotulo: "Carteira a faturar", f: "brl", melhor: null, volume: true },
  fin_expedido: { rotulo: "Cargas expedidas (valor)", f: "brl", melhor: null, volume: true },
  fin_interno: { rotulo: "Intercompany (BRG)", f: "brl", melhor: null, volume: true },
  fin_transf_valor: { rotulo: "Transferências da fábrica (valor)", f: "brl", melhor: null, volume: true },
  fin_clientes_faturados: { rotulo: "Clientes B2B faturados", f: "n", melhor: "maior", volume: true, distinto: true },
  // Contagens de inventário (fichas da aba Contagem; mesmas contas do Dashboard geral das contagens)
  inv_fichas: { rotulo: "Fichas de contagem", f: "n", melhor: null, volume: true },
  inv_paletes_contados: { rotulo: "Paletes contados", f: "n", melhor: null, volume: true },
  inv_acuracidade: { rotulo: "Acuracidade das contagens", f: "pct", melhor: "maior", volume: false },
  inv_paletes_divergentes: { rotulo: "Paletes com divergência", f: "n", melhor: "menor", volume: true },
  inv_unidades: { rotulo: "Unidades contadas", f: "n", melhor: null, volume: true },
  inv_dif_paletes: { rotulo: "Diferença nos paletes (un.)", f: "n", melhor: null, volume: false },
};

interface Contexto { atual: Ind; anterior: Ind | null; nomeAnt: string; parcial: boolean; diasDecorridos: number; diasAnt: number }

function variacao(k: string, c: Contexto): Variacao | null {
  const d = K[k];
  const a = c.atual[k], b = c.anterior?.[k];
  if (!d || !c.anterior || a === null || a === undefined || b === null || b === undefined) return null;
  if (d.distinto && c.parcial) return null;
  if (d.f === "pct") {
    const pp = (a - b) * 100;
    return { delta: a - b, melhor: d.melhor, texto: `${pp >= 0 ? "+" : "−"}${formatar(Math.abs(pp), "dec")} p.p. vs ${c.nomeAnt}` };
  }
  let x = a, y = b, sufixo = `vs ${c.nomeAnt}`;
  if (d.volume && c.parcial) { x = a / Math.max(1, c.diasDecorridos); y = b / Math.max(1, c.diasAnt); sufixo = `no ritmo diário vs ${c.nomeAnt}`; }
  if (y === 0) return null;
  const rel = (x - y) / y;
  return { delta: rel, melhor: d.melhor, texto: `${rel >= 0 ? "+" : "−"}${formatar(Math.abs(rel) * 100, "n")}% ${sufixo}` };
}


const tem = (ind: Ind, ...ks: string[]) => ks.some((k) => ind[k] !== null && ind[k] !== undefined && ind[k] !== 0);
const dd = (n: number | null | undefined) => String(n ?? "—").padStart(2, "0");

/** Item da faixa de indicadores a partir do catálogo. */
function kpi(k: string, c: Contexto, icone: string, sub?: string): ItemFaixa {
  const d = K[k]!;
  return { icone, rotulo: d.rotulo, valor: formatar(c.atual[k], d.f, { compacto: true }), variacao: variacao(k, c), sub };
}

/* ---------------- moldura dos painéis ---------------- */

/** Um painel (= um slide): cabeçalho, faixa de indicadores e grade com áreas nomeadas. */
function Board({ id, sobre, titulo, fonte, status, faixa, areas, colunas, nota, children }: {
  id: string; sobre: string; titulo: string; fonte?: string; status?: ReactNode; faixa: ItemFaixa[];
  areas: string[]; colunas: string; nota?: ReactNode; children: ReactNode;
}) {
  const estilo = {
    gridTemplateAreas: areas.map((a) => `"${a}"`).join(" "),
    gridTemplateColumns: colunas,
    "--rs-linhas": `repeat(${areas.length}, minmax(0, 1fr))`,
  } as CSSProperties;
  return (
    <section className="rs-board" id={`rs-${id}`} aria-labelledby={`rs-${id}-t`}>
      <header className="rs-board-head">
        <div><div className="rs-sobre">{sobre}</div><h2 id={`rs-${id}-t`}>{titulo}</h2></div>
        <div className="rs-board-dir">{status}{fonte ? <span className="rs-fonte">{fonte}</span> : null}</div>
      </header>
      <FaixaKpi itens={faixa} />
      <div className="rs-board-grid" style={estilo}>{children}</div>
      {nota}
    </section>
  );
}

function Painel({ area, titulo, meta, dados, acao, children }: { area: string; titulo: string; meta?: string; dados?: ReactNode; acao?: ReactNode; children: ReactNode }) {
  return (
    <div className="rs-painel" style={{ gridArea: area }}>
      {acao ? <div className="rs-painel-topo"><h3>{titulo}</h3>{acao}</div> : <h3>{titulo}</h3>}
      {meta ? <div className="rs-meta">{meta}</div> : null}
      <div className="rs-painel-corpo">{children}</div>
      {dados}
    </div>
  );
}

function Vazio({ texto }: { texto: string }) { return <div className="rs-vazio">{texto}</div>; }

const colunasDiarias = (serie: { dia: string; v: number }[]) =>
  serie.map((p) => ({ rotulo: String(Number(p.dia.slice(8, 10))), dica: p.dia.slice(8, 10) + "/" + p.dia.slice(5, 7), v: p.v }));

function Diario({ area, titulo, serie, vazio = "Sem registros no mês." }: { area: string; titulo: string; serie: { dia: string; v: number }[]; vazio?: string }) {
  const total = serie.reduce((s, p) => s + p.v, 0);
  return (
    <Painel area={area} titulo={titulo} meta={total ? `Total no mês: ${formatar(total)}` : undefined}
      dados={total ? <VerDados colunas={["Dia", "Valor"]} linhas={serie.map((p) => [p.dia.split("-").reverse().join("/"), formatar(p.v)])} /> : undefined}>
      {total ? <Colunas dados={colunasDiarias(serie)} altura="preencher" ariaLabel={titulo} /> : <Vazio texto={vazio} />}
    </Painel>
  );
}

function Ranking({ area, titulo, meta, itens, colunas, vazio }: {
  area: string; titulo: string; meta?: string; itens: { nome: string; v: number; valor: string; sub?: string }[]; colunas: string[]; vazio?: string;
}) {
  return (
    <Painel area={area} titulo={titulo} meta={meta}
      dados={<VerDados colunas={colunas} linhas={itens.map((i) => (i.sub ? [i.nome, i.valor, i.sub] : [i.nome, i.valor]))} />}>
      <BarrasH dados={itens} vazio={vazio} />
    </Painel>
  );
}

function Mapa({ area, titulo, meta, dados, formato = "n" }: { area: string; titulo: string; meta?: string; dados: { uf: string; v: number | null; extra?: string }[]; formato?: Formato }) {
  const ok = dados.some((d) => d.v);
  const ord = [...dados].filter((d) => d.v).sort((a, b) => (b.v ?? 0) - (a.v ?? 0));
  return (
    <Painel area={area} titulo={titulo} meta={meta}
      dados={ok ? <VerDados colunas={["UF", "Valor"]} linhas={ord.map((d) => [d.uf, formatar(d.v, formato)])} /> : undefined}>
      {ok ? <MapaUF dados={dados} formato={formato} rotulo={titulo} /> : <Vazio texto="Sem dados por UF no mês." />}
    </Painel>
  );
}

/** "BASE B2B / BASE B2C → canal de venda (ORIGEM PV)", no formato do relatório
 * que a operação usa (igual à aba Expedição do Controle Geral). */
function TabelaCanais({ area, linhas }: { area: string; linhas: Detalhes["canais"] }) {
  const porBase = new Map<string, { origem: string; pedidos: number }[]>();
  for (const l of linhas) porBase.set(l.base, [...(porBase.get(l.base) ?? []), l]);
  const total = linhas.reduce((s, l) => s + l.pedidos, 0);
  const ordem = (b: string) => (b === "B2B" ? 0 : b === "B2C" ? 1 : 2);
  return (
    <Painel area={area} titulo="Pedidos por canal de venda" meta="% da base nas linhas de canal; % do total nas linhas BASE">
      {!total ? <Vazio texto="Sem pedidos no mês." /> : (
        <div className="rs-dados-scroll">
          <table className="rank rs-canais">
            <thead><tr><th>Canal</th><th className="num">Pedidos</th><th className="num">%</th></tr></thead>
            <tbody>
              {[...porBase.entries()].sort((a, b) => ordem(a[0]) - ordem(b[0])).flatMap(([base, itens]) => {
                const totBase = itens.reduce((s, i) => s + i.pedidos, 0);
                return [
                  <tr key={base} className="rs-canal-base"><td>BASE {base}</td><td className="num">{formatar(totBase)}</td><td className="num">{formatar(totBase / total, "pct")}</td></tr>,
                  ...[...itens].sort((a, b) => b.pedidos - a.pedidos).map((i) => (
                    <tr key={`${base}|${i.origem}`}><td className="rs-canal-origem">{i.origem}</td><td className="num">{formatar(i.pedidos)}</td><td className="num">{formatar(i.pedidos / totBase, "pct")}</td></tr>
                  )),
                ];
              })}
            </tbody>
            <tfoot><tr className="rs-canal-base"><td>Total</td><td className="num">{formatar(total)}</td><td className="num">100,0%</td></tr></tfoot>
          </table>
        </div>
      )}
    </Painel>
  );
}

/* ---------------- painéis do mês ---------------- */

interface PropsPainel { r: ResumoMes; c: Contexto; sobre: string }

function PainelGeral({ r, c, sobre }: PropsPainel) {
  const i = r.indicadores, d = r.detalhes;
  const recebidas = (i.unidades_transf ?? 0) + (i.unidades_terceiros ?? 0);
  const recAnt = c.anterior ? ((c.anterior.unidades_transf ?? 0) + (c.anterior.unidades_terceiros ?? 0)) || null : null;
  const completos = i.pct_incompletos === null || i.pct_incompletos === undefined ? null : 1 - i.pct_incompletos;
  const status = (
    <span className={`rs-status ${r.periodo.parcial ? "andamento" : "fechado"}`}>
      {r.periodo.parcial ? `Mês em andamento · pedidos até ${dd(i.ate_dia)}/${dd(r.periodo.mes)}` : "Mês fechado"}
    </span>
  );
  return (
    <Board id="geral" sobre={sobre} titulo={`${MES_LONGO[r.periodo.mes - 1]} de ${r.periodo.ano}`} status={status}
      faixa={[
        kpi("pedidos", c, "pedido", `B2B ${formatar(i.pedidos_b2b)} · B2C ${formatar(i.pedidos_b2c)}`),
        kpi("unidades_pedidas", c, "caixa"),
        kpi("unidades_apontadas", c, "separacao"),
        { icone: "caminhao", rotulo: K.recebidas_total!.rotulo, valor: recebidas ? formatar(recebidas, "n", { compacto: true }) : "—",
          variacao: variacao("recebidas_total", { ...c, atual: { recebidas_total: recebidas || null }, anterior: c.anterior ? { recebidas_total: recAnt } : null }) },
        kpi("clientes_b2b", c, "clientes"),
        kpi("devol_unidades", c, "devolucao"),
        kpi("avarias_unidades", c, "avaria", "sem vencidos"),
        ...(tem(i, "fin_faturado") ? [kpi("fin_faturado", c, "dinheiro", "pela data da NF")] : []),
      ]}
      areas={["vel dia mapa", "vel sep mapa"]} colunas="minmax(0, 1fr) minmax(0, 1.7fr) minmax(0, 1.1fr)"
      nota={<>
        {r.periodo.parcial && <p className="rs-nota">Mês em andamento: volumes comparados pelo ritmo diário com {r.anterior ? r.anterior.nome : "o mês anterior"}.</p>}
        {!r.anterior && <p className="rs-nota">Primeiro mês do histórico — sem mês anterior para comparar.</p>}
      </>}>
      <Painel area="vel" titulo="Indicadores de serviço">
        <div className="rs-vels">
          <Velocimetro rotulo="Pedidos faturados" valor={i.pct_faturados} />
          <Velocimetro rotulo="Faturados completos" valor={completos} sub="qtd. entregue = pedida" />
          <Velocimetro rotulo="Com data de entrega (B2B)" valor={i.cobertura_prazo} sub={r.periodo.parcial ? "mês em andamento: entregas ainda chegando" : undefined} />
        </div>
      </Painel>
      <Diario area="dia" titulo="Pedidos emitidos por dia" serie={d.diario.pedidos} />
      <Diario area="sep" titulo="Unidades separadas por dia" serie={d.diario.separacao} />
      <Mapa area="mapa" titulo="Pedidos por UF de entrega" meta="Todos os canais"
        dados={d.ufs.map((u) => ({ uf: u.uf, v: u.pedidos, extra: `${formatar(u.b2b)} B2B` }))} />
    </Board>
  );
}

const FONTES: SerieInfo[] = [{ nome: "Fábrica", classe: "s1" }, { nome: "Terceiros", classe: "s2" }];
const CANAIS: SerieInfo[] = [{ nome: "B2B", classe: "s1" }, { nome: "B2C", classe: "s2" }];
type MetricaReceb = "un" | "cx" | "pal";
const METRICAS_RECEB: { id: MetricaReceb; nome: string; titulo: string }[] = [
  { id: "un", nome: "Unidades", titulo: "Unidades recebidas" }, { id: "cx", nome: "Volumes", titulo: "Volumes (caixas) recebidos" }, { id: "pal", nome: "Paletes", titulo: "Paletes recebidos" },
];

function PainelRecebimento({ r, c, sobre }: PropsPainel) {
  const i = r.indicadores, d = r.detalhes, rd = d.recebimento_dia;
  const [met, setMet] = useState<MetricaReceb>("un");
  const soma = (k: keyof (typeof rd.dias)[number]) => rd.dias.reduce((s, x) => s + Number(x[k] ?? 0), 0);
  const tot = { un: soma("un"), cx: soma("cx"), pal: soma("pal"), fab_un: soma("fab_un"), ter_un: soma("ter_un"), fab_pal: soma("fab_pal"), ter_pal: soma("ter_pal") };
  const fabrica = tem(i, "unidades_transf", "carretas_transf", "nfs_transf");
  const comDados = rd.dias.filter((x) => x.un || x.cx || x.pal);
  const metSel = METRICAS_RECEB.find((m) => m.id === met)!;
  const colunas = rd.dias.map((x) => {
    const fab = met === "un" ? x.fab_un : met === "cx" ? x.fab_cx : x.fab_pal;
    const ter = met === "un" ? x.ter_un : met === "cx" ? x.ter_cx : x.ter_pal;
    return { rotulo: String(Number(x.dia.slice(8, 10))), dica: `${x.dia.slice(8, 10)}/${x.dia.slice(5, 7)}`, v: fab + ter, partes: [fab, ter] };
  });
  const faixa: ItemFaixa[] = [
    { icone: "caixa", rotulo: "Unidades recebidas", valor: formatar(tot.un, "n", { compacto: true }), sub: `fábrica ${formatar(tot.fab_un, "n", { compacto: true })} · terceiros ${formatar(tot.ter_un, "n", { compacto: true })}` },
    { icone: "separacao", rotulo: "Volumes (caixas)", valor: `${rd.caixas_estimadas ? "≈ " : ""}${formatar(tot.cx, "n", { compacto: true })}`, sub: rd.caixas_estimadas ? "produto sem fator pela média un/cx" : undefined },
    { icone: "armazem", rotulo: "Paletes", valor: formatar(tot.pal, "n", { compacto: true }), sub: `fábrica ${formatar(tot.fab_pal)} · terceiros ≈ ${formatar(tot.ter_pal)}` },
    ...(fabrica ? [kpi("carretas_transf", c, "caminhao")] : []),
    kpi("nfs_terceiros", c, "nota"),
  ];
  return (
    <Board id="recebimento" sobre={sobre} titulo="Recebimento" fonte="Transferências fábrica → CD e recebimento de terceiros" faixa={faixa}
      areas={["dia dia tab", "emp transp tab"]} colunas="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.9fr)"
      nota={<p className="rs-nota">
        {!fabrica ? "Sem transferências da fábrica registradas neste mês (planilha de recebimento não enviada para o período). " : ""}
        Paletes de terceiros ≈ estimados pelo palete padrão de cada produto{rd.cobertura_paletes_terceiros !== null ? ` (cobrem ${formatar(rd.cobertura_paletes_terceiros, "pct")} das unidades de terceiros)` : ""}; volumes pelas caixas do produto (Qtd. Embalag.).
      </p>}>
      <Painel area="dia" titulo={`${metSel.titulo} por dia`} meta={`Total no mês: ${formatar(met === "un" ? tot.un : met === "cx" ? tot.cx : tot.pal)}`}
        acao={<Seletor rotulo="Métrica do gráfico" opcoes={METRICAS_RECEB.map((m) => ({ id: m.id, nome: m.nome }))} valor={met} aoMudar={setMet} />}>
        {comDados.length ? <Colunas dados={colunas} altura="preencher" series={FONTES} ariaLabel={`${metSel.titulo} por dia`} /> : <Vazio texto="Sem recebimentos no mês." />}
      </Painel>
      <Painel area="tab" titulo="Recebimento por dia" meta="Fábrica + terceiros · só dias com recebimento">
        {comDados.length ? (
          <div className="rs-dias-wrap">
            <table className={`rank rs-dias${comDados.length > 18 ? " densa" : ""}`}>
              <thead><tr><th>Dia</th><th className="num">Paletes</th><th className="num">Volumes</th><th className="num">Unidades</th></tr></thead>
              <tbody>{comDados.map((x) => (
                <tr key={x.dia}><td>{x.dia.slice(8, 10)}/{x.dia.slice(5, 7)}</td><td className="num">{formatar(x.pal)}</td><td className="num">{formatar(x.cx)}</td><td className="num">{formatar(x.un)}</td></tr>
              ))}</tbody>
              <tfoot><tr><td>Total</td><td className="num">{formatar(tot.pal)}</td><td className="num">{formatar(tot.cx)}</td><td className="num">{formatar(tot.un)}</td></tr></tfoot>
            </table>
          </div>
        ) : <Vazio texto="Sem recebimentos no mês." />}
      </Painel>
      <Ranking area="emp" titulo="Terceiros: empresas" meta="Unidades recebidas" colunas={["Empresa", "Unidades", "NFs"]}
        itens={d.terceiros_empresas.map((e) => ({ nome: e.nome, v: e.v, valor: `${formatar(e.v, "n", { compacto: true })} un`, sub: `${formatar(e.nfs)} NFs` }))} />
      <Ranking area="transp" titulo="Terceiros: transportadoras" meta="NFs recebidas" colunas={["Transportadora", "NFs", "Unidades"]}
        itens={d.terceiros_transportadoras.map((e) => ({ nome: e.nome, v: e.nfs, valor: `${formatar(e.nfs)} NFs`, sub: `${formatar(e.v, "n", { compacto: true })} un` }))} />
    </Board>
  );
}

function PainelExpedicao({ r, c, sobre }: PropsPainel) {
  const i = r.indicadores, d = r.detalhes;
  return (
    <Board id="expedicao" sobre={sobre} titulo="Expedição" fonte="Relatório de pedidos (data de emissão) e itens de separação"
      faixa={[
        kpi("pedidos", c, "pedido", `B2B ${formatar(i.pedidos_b2b)} · B2C ${formatar(i.pedidos_b2c)}`),
        kpi("unidades_pedidas", c, "caixa"),
        kpi("pct_faturados", c, "nota", `${formatar(i.faturados)} pedidos`),
        kpi("pct_incompletos", c, "percentual", `${formatar(i.incompletos)} com qtd. menor que a pedida`),
        kpi("ciclo_emissao_romaneio_mediana", c, "relogio"),
        kpi("linhas_separadas", c, "linhas"),
      ]}
      areas={["dia dia canal", "prod mapa canal"]} colunas="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.95fr)">
      <Diario area="dia" titulo="Pedidos emitidos por dia" serie={d.diario.pedidos} />
      <Ranking area="prod" titulo="Produtos mais expedidos" meta="Unidades liberadas para separação" colunas={["Produto", "Unidades"]}
        itens={d.produtos_expedidos.map((p) => ({ nome: p.nome, v: p.v, valor: `${formatar(p.v, "n", { compacto: true })} un` }))} />
      <Mapa area="mapa" titulo="Pedidos por UF de entrega" dados={d.ufs.map((u) => ({ uf: u.uf, v: u.pedidos, extra: `${formatar(u.b2b)} B2B` }))} />
      <TabelaCanais area="canal" linhas={d.canais} />
    </Board>
  );
}

function PainelConferentes({ r, c, sobre }: PropsPainel) {
  const i = r.indicadores, d = r.detalhes;
  const totB2b = d.separacao_canal.reduce((s, x) => s + x.b2b, 0), totB2c = d.separacao_canal.reduce((s, x) => s + x.b2c, 0);
  return (
    <Board id="conferentes" sobre={sobre} titulo="Conferentes" fonte="Itens de separação (data do apontamento) · B2B e B2C"
      faixa={[
        kpi("conferentes", c, "pessoa"),
        kpi("unidades_apontadas", c, "separacao", totB2b + totB2c ? `B2B ${formatar(totB2b / (totB2b + totB2c), "pct")} · B2C ${formatar(totB2c / (totB2b + totB2c), "pct")}` : undefined),
        kpi("unidades_apontadas_b2b", c, "caixa"),
        kpi("unidades_apontadas_b2c", c, "caixa"),
        kpi("linhas_apontadas", c, "linhas", `B2B ${formatar(i.linhas_apontadas_b2b, "n", { compacto: true })} · B2C ${formatar(i.linhas_apontadas_b2c, "n", { compacto: true })}`),
        kpi("un_por_conferente_dia", c, "relogio", `${formatar(i.conferente_dias)} conferente-dias`),
      ]}
      areas={["rank dia"]} colunas="minmax(0, 1fr) minmax(0, 1.3fr)">
      <Painel area="rank" titulo="Conferentes com mais unidades separadas" meta="Unidades apontadas por canal e média por dia trabalhado"
        dados={<VerDados colunas={["Conferente", "Total", "B2B", "B2C", "Média/dia"]} linhas={d.conferentes.map((x) => [x.nome, formatar(x.v), formatar(x.b2b), formatar(x.b2c), formatar(x.por_dia)])} />}>
        <BarrasH series={CANAIS} vazio="Sem apontamentos de separação no mês."
          dados={d.conferentes.map((x) => ({ nome: x.nome, v: x.v, partes: [x.b2b, x.b2c], valor: `${formatar(x.v, "n", { compacto: true })} un`,
            sub: `B2B ${formatar(x.b2b, "n", { compacto: true })} · B2C ${formatar(x.b2c, "n", { compacto: true })} · ${formatar(x.por_dia)} un/dia` }))} />
      </Painel>
      <Painel area="dia" titulo="Unidades separadas por dia" meta={`Total no mês: ${formatar(totB2b + totB2c)} · B2B ${formatar(totB2b)} · B2C ${formatar(totB2c)}`}
        dados={<VerDados colunas={["Dia", "B2B", "B2C"]} linhas={d.separacao_canal.filter((x) => x.b2b || x.b2c).map((x) => [x.dia.split("-").reverse().join("/"), formatar(x.b2b), formatar(x.b2c)])} />}>
        {totB2b + totB2c ? <Colunas altura="preencher" series={CANAIS} ariaLabel="Unidades separadas por dia, B2B e B2C"
          dados={d.separacao_canal.map((x) => ({ rotulo: String(Number(x.dia.slice(8, 10))), dica: `${x.dia.slice(8, 10)}/${x.dia.slice(5, 7)}`, v: x.b2b + x.b2c, partes: [x.b2b, x.b2c] }))} />
          : <Vazio texto="Sem apontamentos de separação no mês." />}
      </Painel>
    </Board>
  );
}

type MetricaMov = "total" | "entradas" | "saidas" | "transferencias";
const METRICAS_MOV: { id: MetricaMov; nome: string; titulo: string }[] = [
  { id: "total", nome: "Todas", titulo: "Movimentações" }, { id: "entradas", nome: "Entradas", titulo: "Entradas no estoque" },
  { id: "saidas", nome: "Saídas", titulo: "Saídas do estoque" }, { id: "transferencias", nome: "Transf.", titulo: "Transferências de endereço" },
];

/** Operadores do WMS (relatório de movimentação, data do movimento): mesmas
 * contagens da aba Movimentação -- movimentações = registros; cada
 * transferência de endereço gera 2 registros e é contada uma vez nas
 * "operações por tipo". */
function PainelMovimentacao({ r, c, sobre }: PropsPainel) {
  const i = r.indicadores, mv = r.detalhes.movimentacao;
  const [met, setMet] = useState<MetricaMov>("total");
  if (!mv) return null;
  const metSel = METRICAS_MOV.find((m) => m.id === met)!;
  const totalMet = mv.dias.reduce((s, x) => s + x[met], 0);
  const un = (k: string) => `${formatar(i[k], "n", { compacto: true })} un`;
  const ops = [
    { nome: "Saídas do estoque", v: i.mov_n_saidas ?? 0, un: i.mov_saidas ?? 0 },
    { nome: "Entradas no estoque", v: i.mov_n_entradas ?? 0, un: i.mov_entradas ?? 0 },
    { nome: "Transferências de endereço", v: i.mov_n_transf ?? 0, un: i.mov_transf_un ?? 0 },
  ].filter((x) => x.v).sort((a, b) => b.v - a.v);
  const pico = mv.horas.reduce<{ hora: number; v: number } | null>((m, h) => (!m || h.v > m.v ? h : m), null);
  const horas = mv.horas.length ? Array.from({ length: Math.max(...mv.horas.map((h) => h.hora)) - Math.min(...mv.horas.map((h) => h.hora)) + 1 }, (_, k) => {
    const hora = Math.min(...mv.horas.map((h) => h.hora)) + k;
    return { hora, v: mv.horas.find((h) => h.hora === hora)?.v ?? 0 };
  }) : [];
  return (
    <Board id="movimentacao" sobre={sobre} titulo="Operadores e Movimentação" fonte="Relatório de movimentação do WMS (data do movimento)"
      faixa={[
        kpi("movimentacoes", c, "linhas"),
        kpi("mov_operadores", c, "pessoa"),
        kpi("mov_por_operador_dia", c, "relogio", `${formatar(i.mov_operador_dias)} operador-dias`),
        kpi("mov_n_entradas", c, "entrada", un("mov_entradas")),
        kpi("mov_n_saidas", c, "saida", un("mov_saidas")),
        kpi("mov_n_transf", c, "troca", un("mov_transf_un")),
      ]}
      areas={["rank dia dia", "rank tipo hora"]} colunas="minmax(0, 1.05fr) minmax(0, 1fr) minmax(0, 1fr)"
      nota={<p className="rs-nota">Movimentações = registros do WMS, como na aba Movimentação; cada transferência de endereço gera 2 registros (saída e entrada no endereço) e conta uma vez em "Operações por tipo".</p>}>
      <Painel area="rank" titulo="Operadores com mais movimentações" meta="E = entradas · S = saídas · T = transferências · média por dia trabalhado"
        dados={<VerDados colunas={["Operador", "Movimentações", "Entradas", "Saídas", "Transferências", "Dias", "Média/dia"]}
          linhas={mv.operadores.map((x) => [x.nome, formatar(x.v), formatar(x.entradas), formatar(x.saidas), formatar(x.transferencias), formatar(x.dias), formatar(x.por_dia)])} />}>
        <BarrasH vazio="Sem movimentações no mês."
          dados={mv.operadores.map((x) => ({ nome: x.nome, v: x.v, valor: `${formatar(x.v)} mov.`,
            sub: `E ${formatar(x.entradas)} · S ${formatar(x.saidas)} · T ${formatar(x.transferencias)} · ${formatar(x.por_dia)}/dia` }))} />
      </Painel>
      <Painel area="dia" titulo={`${metSel.titulo} por dia`} meta={`Total no mês: ${formatar(totalMet)}`}
        acao={<Seletor rotulo="Tipo de movimentação do gráfico" opcoes={METRICAS_MOV.map((m) => ({ id: m.id, nome: m.nome }))} valor={met} aoMudar={setMet} />}
        dados={totalMet ? <VerDados colunas={["Dia", "Todas", "Entradas", "Saídas", "Transferências", "Operadores"]}
          linhas={mv.dias.filter((x) => x.total).map((x) => [x.dia.split("-").reverse().join("/"), formatar(x.total), formatar(x.entradas), formatar(x.saidas), formatar(x.transferencias), formatar(x.operadores)])} /> : undefined}>
        {totalMet ? <Colunas altura="preencher" ariaLabel={`${metSel.titulo} por dia`}
          dados={mv.dias.map((x) => ({ rotulo: String(Number(x.dia.slice(8, 10))), dica: `${x.dia.slice(8, 10)}/${x.dia.slice(5, 7)} · ${formatar(x.operadores)} operadores`, v: x[met] }))} />
          : <Vazio texto="Sem movimentações no mês." />}
      </Painel>
      <Ranking area="tipo" titulo="Operações por tipo" meta="Transferência contada uma vez" colunas={["Tipo", "Operações", "Unidades"]}
        itens={ops.map((x) => ({ nome: x.nome, v: x.v, valor: formatar(x.v), sub: `${formatar(x.un, "n", { compacto: true })} un` }))} vazio="Sem movimentações no mês." />
      <Painel area="hora" titulo="Movimentações por hora do dia" meta={pico ? `Pico às ${pico.hora}h · ${formatar(pico.v)} registros no mês` : undefined}
        dados={horas.length ? <VerDados colunas={["Hora", "Registros"]} linhas={horas.map((h) => [`${h.hora}h`, formatar(h.v)])} /> : undefined}>
        {horas.length ? <Colunas altura="preencher" ariaLabel="Movimentações por hora do dia"
          dados={horas.map((h) => ({ rotulo: `${h.hora}h`, dica: `${h.hora}h–${h.hora + 1}h`, v: h.v }))} />
          : <Vazio texto="Sem horário registrado." />}
      </Painel>
    </Board>
  );
}

function PainelDevolucao({ r, c, sobre }: PropsPainel) {
  const d = r.detalhes;
  return (
    <Board id="devolucao" sobre={sobre} titulo="Devolução" fonte="Controle de devolução (data da conferência)"
      faixa={[
        kpi("devol_linhas", c, "linhas"), kpi("devol_unidades", c, "devolucao"), kpi("devol_clientes", c, "clientes"),
        kpi("taxa_descarte", c, "avaria"), kpi("pct_ofensor_logistica", c, "percentual"),
      ]}
      areas={["mot cli ofe", "dia dia dia"]} colunas="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.8fr)">
      <Ranking area="mot" titulo="Principais motivos" meta="Linhas devolvidas por motivo" colunas={["Motivo", "Linhas", "Unidades"]}
        itens={d.devolucao_motivos.map((m) => ({ nome: m.nome, v: m.linhas, valor: `${formatar(m.linhas)} linhas`, sub: `${formatar(m.v, "n", { compacto: true })} un` }))} />
      <Ranking area="cli" titulo="Clientes que mais devolveram" meta="Unidades · detalhe em Devolução › Cruzamento" colunas={["Cliente", "Unidades", "Linhas"]}
        itens={d.devolucao_clientes.map((m) => ({ nome: m.nome, v: m.v, valor: `${formatar(m.v, "n", { compacto: true })} un`, sub: `${formatar(m.linhas)} linhas` }))} />
      <Ranking area="ofe" titulo="Quem causou (ofensor)" meta="Participação nas linhas devolvidas" colunas={["Ofensor", "%", "Linhas"]}
        itens={d.devolucao_ofensores.map((o) => ({ nome: o.nome, v: o.linhas, valor: formatar(o.pct, "pct"), sub: `${formatar(o.linhas)} linhas` }))} />
      <Diario area="dia" titulo="Unidades devolvidas por dia" serie={d.diario.devolucao} />
    </Board>
  );
}

function PainelAvarias({ r, c, sobre }: PropsPainel) {
  const d = r.detalhes;
  return (
    <Board id="avarias" sobre={sobre} titulo="Avarias" fonte="Avarias físicas (data do registro) · vencidos não entram"
      faixa={[kpi("avarias_registros", c, "nota"), kpi("avarias_unidades", c, "avaria", "sem vencidos"), kpi("avarias_produtos", c, "caixa")]}
      areas={["mot prod", "dia dia"]} colunas="minmax(0, 1fr) minmax(0, 1fr)">
      <Ranking area="mot" titulo="Motivos" meta="Unidades avariadas por motivo" colunas={["Motivo", "Unidades", "Registros"]}
        itens={d.avarias_motivos.map((m) => ({ nome: m.nome, v: m.v, valor: `${formatar(m.v)} un`, sub: `${formatar(m.registros)} registros` }))} />
      <Ranking area="prod" titulo="Produtos mais afetados" meta="Unidades avariadas" colunas={["Produto", "Unidades"]}
        itens={d.avarias_produtos.map((p) => ({ nome: p.nome, v: p.v, valor: `${formatar(p.v)} un` }))} />
      <Diario area="dia" titulo="Unidades avariadas por dia" serie={d.diario.avarias} />
    </Board>
  );
}

function PainelTransportadoras({ r, c, sobre }: PropsPainel) {
  const i = r.indicadores, d = r.detalhes;
  return (
    <Board id="transportadoras" sobre={sobre} titulo="Transportadoras" fonte="Pedidos B2B (data do romaneio) e carretas da fábrica"
      faixa={[
        kpi("despachados_b2b", c, "caminhao"), kpi("transportadoras", c, "rota"),
        kpi("prazo_entrega_mediana", c, "relogio", "romaneio → entrega informada"), kpi("cobertura_prazo", c, "percentual"),
        ...(tem(i, "carretas_fabrica") ? [kpi("carretas_fabrica", c, "caminhao"), kpi("km_fabrica", c, "rota", "ida e volta")] : []),
      ]}
      areas={["rank mapa"]} colunas="minmax(0, 1.4fr) minmax(0, 1fr)">
      <Ranking area="rank" titulo="Transportadoras com mais pedidos B2B" meta="Prazo mediano só com 30+ pedidos com data de entrega" colunas={["Transportadora", "Pedidos", "Prazo"]}
        itens={d.transportadoras.map((t) => ({ nome: t.nome, v: t.pedidos, valor: `${formatar(t.pedidos)} pedidos`, sub: t.prazo_mediana === null ? "baixa amostra" : `mediana ${formatar(t.prazo_mediana, "dias")}` }))}
        vazio="Sem pedidos B2B despachados no mês." />
      <Mapa area="mapa" titulo="Prazo mediano de entrega por UF" meta="B2B · dias do romaneio à entrega · UFs com 10+ pedidos com data" formato="dias"
        dados={d.ufs.map((u) => ({ uf: u.uf, v: u.prazo_mediana, extra: `${formatar(u.com_prazo)} pedidos com data` }))} />
    </Board>
  );
}

function PainelClientes({ r, c, sobre }: PropsPainel) {
  const i = r.indicadores, d = r.detalhes;
  const porValor = d.clientes.some((x) => x.valor !== null && x.valor > 0);
  return (
    <Board id="clientes" sobre={sobre} titulo="Clientes" fonte="Pedidos B2B (data de emissão) · no B2C os clientes são marketplaces"
      faixa={[
        kpi("clientes_b2b", c, "clientes"),
        kpi("clientes_novos", c, "pessoa", i.clientes_novos === null ? "a partir do 2º mês do histórico" : "1º pedido no mês"),
        ...(i.valor_b2b !== null && i.valor_b2b !== undefined ? [kpi("valor_b2b", c, "dinheiro")] : []),
        ...(i.ticket_medio_b2b !== null && i.ticket_medio_b2b !== undefined ? [kpi("ticket_medio_b2b", c, "dinheiro")] : []),
        kpi("devol_clientes", c, "devolucao"),
      ]}
      areas={["top dev mapa"]} colunas="minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr)">
      <Ranking area="top" titulo={porValor ? "Maiores clientes por valor" : "Maiores clientes por pedidos"} meta="Pedidos B2B emitidos no mês"
        colunas={["Cliente", porValor ? "Valor" : "Pedidos", porValor ? "Pedidos" : "Unidades"]}
        itens={d.clientes.map((x) => ({
          nome: x.nome, v: porValor ? x.valor ?? 0 : x.pedidos,
          valor: porValor ? formatar(x.valor, "brl") : `${formatar(x.pedidos)} pedidos`,
          sub: porValor ? `${formatar(x.pedidos)} pedidos` : `${formatar(x.unidades, "n", { compacto: true })} un`,
        }))} vazio="Sem pedidos B2B no mês." />
      <Ranking area="dev" titulo="Clientes que mais devolveram" meta="Unidades devolvidas no mês" colunas={["Cliente", "Unidades", "Linhas"]}
        itens={d.devolucao_clientes.map((m) => ({ nome: m.nome, v: m.v, valor: `${formatar(m.v, "n", { compacto: true })} un`, sub: `${formatar(m.linhas)} linhas` }))} />
      <Mapa area="mapa" titulo="Clientes B2B por UF" dados={d.ufs.map((u) => ({ uf: u.uf, v: u.clientes || null, extra: `${formatar(u.b2b)} pedidos B2B` }))} />
    </Board>
  );
}

const sinal = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${formatar(v)}`);
const tempoMin = (m: number | null | undefined) => (!m ? "—" : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, "0")}`);

/** Financeiro: os valores em R$ do relatório de expedição e das NFs de
 * transferência, com as definições da aba Financeiro do Controle Geral
 * (faturado pela data da NF; carteira a faturar pela emissão; cargas
 * expedidas pelo romaneio; intercompany incluído e mostrado à parte). */
function PainelFinanceiro({ r, c, sobre }: PropsPainel) {
  const i = r.indicadores, f = r.detalhes.financeiro;
  if (!f) return null;
  const temValor = tem(i, "fin_faturado");
  const brl = (v: number | null | undefined) => formatar(v, "brl");
  const totB2b = f.dias.reduce((s, x) => s + x.b2b, 0), totB2c = f.dias.reduce((s, x) => s + x.b2c, 0);
  const semValor = "Sem valores em R$ neste mês (a maioria dos pedidos veio sem VALOR.PEDIDO).";
  return (
    <Board id="financeiro" sobre={sobre} titulo="Financeiro" fonte="Valores dos pedidos (relatório de expedição) e NFs de transferência"
      faixa={[
        kpi("fin_faturado", c, "dinheiro", temValor ? `${formatar(i.fin_faturados_n)} pedidos · B2B ${brl(i.fin_faturado_b2b)} · B2C ${brl(i.fin_faturado_b2c)}` : "sem valores no mês"),
        kpi("fin_ticket", c, "nota", "faturado ÷ pedidos faturados"),
        kpi("fin_aberto", c, "relogio", tem(i, "fin_aberto_n") ? `${formatar(i.fin_aberto_n)} pedidos do mês ainda sem NF` : undefined),
        kpi("fin_expedido", c, "caminhao", tem(i, "fin_expedido_n") ? `${formatar(i.fin_expedido_n)} pedidos com romaneio (mercadoria)` : undefined),
        kpi("fin_interno", c, "troca", i.fin_pct_interno !== null && i.fin_pct_interno !== undefined ? `${formatar(i.fin_pct_interno, "pct")} do faturado (incluído)` : undefined),
        ...(tem(i, "fin_transf_valor") ? [kpi("fin_transf_valor", c, "armazem", `${formatar(i.fin_transf_nfs)} NFs BRG → GLP`)] : []),
      ]}
      areas={["dia dia mapa", "cli transp mapa"]} colunas="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.95fr)"
      nota={<p className="rs-nota">Faturamento = pedidos FATURADO / FATURADO-PARCIAL pela data da NF; valor = VALOR.PEDIDO do relatório de expedição. Intercompany (pedidos para a própria BRG Suplementos) entra nos totais, como na aba Financeiro. Frete: não calculável — nenhuma planilha traz o valor do frete.</p>}>
      <Painel area="dia" titulo="Faturamento por dia" meta={temValor ? `Total no mês: ${brl(totB2b + totB2c)} · B2B ${brl(totB2b)} · B2C ${brl(totB2c)}` : undefined}
        dados={temValor ? <VerDados colunas={["Dia", "B2B", "B2C", "Total"]} linhas={f.dias.filter((x) => x.b2b || x.b2c).map((x) => [x.dia.split("-").reverse().join("/"), brl(x.b2b), brl(x.b2c), brl(x.b2b + x.b2c)])} /> : undefined}>
        {temValor && totB2b + totB2c ? <Colunas altura="preencher" series={CANAIS} formato="brl" ariaLabel="Faturamento por dia, B2B e B2C"
          dados={f.dias.map((x) => ({ rotulo: String(Number(x.dia.slice(8, 10))), dica: `${x.dia.slice(8, 10)}/${x.dia.slice(5, 7)}`, v: x.b2b + x.b2c, partes: [x.b2b, x.b2c] }))} />
          : <Vazio texto={temValor ? "Sem pedidos faturados no mês." : semValor} />}
      </Painel>
      <Mapa area="mapa" titulo="Faturamento por UF de entrega" meta="Pedidos faturados no mês" formato="brl"
        dados={temValor ? f.ufs.map((u) => ({ uf: u.uf, v: u.valor || null, extra: `${formatar(u.pedidos)} pedidos` })) : []} />
      <Ranking area="cli" titulo="Maiores clientes faturados (B2B)" meta="Faturamento no mês" colunas={["Cliente", "Faturamento", "Pedidos"]}
        vazio={temValor ? "Sem clientes B2B faturados no mês." : semValor}
        itens={temValor ? f.clientes.map((x) => ({ nome: x.interno ? `${x.nome} (intercompany)` : x.nome, v: x.valor, valor: brl(x.valor), sub: `${formatar(x.pedidos)} pedidos` })) : []} />
      <Ranking area="transp" titulo="Valor transportado por transportadora" meta="Mercadoria dos pedidos com romaneio (não é o frete)" colunas={["Transportadora", "Valor", "Pedidos"]}
        vazio={temValor ? "Sem cargas expedidas no mês." : semValor}
        itens={temValor ? f.transportadoras.map((x) => ({ nome: x.nome, v: x.valor, valor: brl(x.valor), sub: `${formatar(x.pedidos)} pedidos` })) : []} />
    </Board>
  );
}

const SERIES_DIV: SerieInfo[] = [{ nome: "Sem divergência", classe: "ok" }, { nome: "Com divergência", classe: "div" }];

/** Contagens de inventário (fichas da aba Controles › Contagem), pela data da
 * contagem: as mesmas contas do Dashboard geral das contagens. A acurácia do
 * inventário cíclico (planilha de auditoria) aparece junto quando houver. */
function PainelInventario({ r, c, sobre }: PropsPainel) {
  const i = r.indicadores, v = r.detalhes.inventario;
  if (!v) return null;
  const temFichas = tem(i, "inv_fichas");
  const totOk = v.dias.reduce((s, x) => s + x.ok, 0), totDiv = v.dias.reduce((s, x) => s + x.div, 0);
  const prods = v.produtos.filter((x) => x.paletes_divergentes > 0 || x.dif_paletes);
  const semFichas = "Nenhuma ficha de contagem neste mês.";
  return (
    <Board id="inventario" sobre={sobre} titulo="Inventário — contagens" fonte="Fichas de contagem por posição de baixa (data da contagem)"
      faixa={[
        kpi("inv_fichas", c, "nota", temFichas ? `${formatar(i.inv_finalizadas)} finalizada(s) · ${formatar(i.inv_abertas)} aberta(s)` : undefined),
        kpi("inv_paletes_contados", c, "armazem", temFichas ? `de ${formatar(i.inv_paletes)} paletes nas fichas` : undefined),
        kpi("inv_acuracidade", c, "percentual", "paletes sem divergência ÷ contados"),
        kpi("inv_paletes_divergentes", c, "avaria", temFichas ? `falta ${formatar(i.inv_falta)} un · sobra ${formatar(i.inv_sobra)} un` : undefined),
        kpi("inv_unidades", c, "caixa", temFichas ? `com picking ${formatar(i.inv_picking)} e granel ${formatar(i.inv_granel)}` : undefined),
        { icone: "troca", rotulo: K.inv_dif_paletes!.rotulo, valor: sinal(i.inv_dif_paletes), sub: "contado − BIHANDS dos paletes contados" },
        ...(tem(i, "inventario_acuracia") ? [kpi("inventario_acuracia", c, "separacao")] : []),
      ]}
      areas={["dia dia conf", "fichas fichas prod"]} colunas="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)"
      nota={<p className="rs-nota">Picking e granel não têm saldo no BIHANDS: entram nas unidades contadas, nunca na divergência nem na diferença. Detalhe em Controle Geral › Controles › Dashboard geral das contagens.</p>}>
      <Painel area="dia" titulo="Paletes contados por dia" meta={totOk + totDiv ? `Total no mês: ${formatar(totOk + totDiv)} · ${formatar(totDiv)} com divergência` : undefined}
        dados={totOk + totDiv ? <VerDados colunas={["Dia", "Sem divergência", "Com divergência"]} linhas={v.dias.filter((x) => x.ok || x.div).map((x) => [x.dia.split("-").reverse().join("/"), formatar(x.ok), formatar(x.div)])} /> : undefined}>
        {totOk + totDiv ? <Colunas altura="preencher" series={SERIES_DIV} ariaLabel="Paletes contados por dia, sem e com divergência"
          dados={v.dias.map((x) => ({ rotulo: String(Number(x.dia.slice(8, 10))), dica: `${x.dia.slice(8, 10)}/${x.dia.slice(5, 7)}`, v: x.ok + x.div, partes: [x.ok, x.div] }))} />
          : <Vazio texto={temFichas ? "Nenhum palete contado ainda." : semFichas} />}
      </Painel>
      <Ranking area="conf" titulo="Conferentes" meta="Paletes contados nas fichas do mês" colunas={["Conferente", "Paletes", "Detalhe"]} vazio={semFichas}
        itens={v.conferentes.map((x) => ({ nome: x.nome, v: x.paletes_contados, valor: `${formatar(x.paletes_contados)} pal.`,
          sub: `${formatar(x.fichas)} ficha(s) · acuracidade ${formatar(x.acuracidade, "pct")} · ${tempoMin(x.minutos)}` }))} />
      <Ranking area="prod" titulo="Produtos com maior diferença" meta="Contado − BIHANDS nos paletes contados" colunas={["Produto", "Diferença", "Paletes"]}
        vazio={temFichas ? "Nenhuma divergência nos paletes contados." : semFichas}
        itens={prods.map((x) => ({ nome: `${x.codigo} · ${x.descricao}`, v: Math.abs(x.dif_paletes), valor: `${sinal(x.dif_paletes)} un`,
          sub: `${formatar(x.paletes_divergentes)} de ${formatar(x.paletes_contados)} paletes com divergência` }))} />
      <Painel area="fichas" titulo="Fichas de contagem do mês" meta="Pela data da contagem">
        {v.fichas.length ? (
          <div className="rs-dias-wrap">
            <table className="rank rs-dias rs-fichas">
              <thead><tr><th>Ficha</th><th>Data</th><th>Conferente</th><th>Status</th><th className="num">Paletes contados</th><th className="num">Acuracidade</th><th className="num">Dif. (un.)</th></tr></thead>
              <tbody>{v.fichas.map((x) => (
                <tr key={x.id}><td><b>#{x.id}</b> {x.titulo}</td><td>{x.data.slice(8, 10)}/{x.data.slice(5, 7)}</td><td>{x.conferente ?? "—"}</td>
                  <td>{x.status === "finalizada" ? "Finalizada" : "Aberta"}</td><td className="num">{formatar(x.paletes_contados)} / {formatar(x.paletes)}</td>
                  <td className="num">{formatar(x.acuracidade, "pct")}</td><td className="num">{sinal(x.dif_paletes)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : <Vazio texto={semFichas} />}
      </Painel>
    </Board>
  );
}

const PAINEIS = [
  { id: "geral", titulo: "Visão geral", C: PainelGeral },
  { id: "recebimento", titulo: "Recebimento", C: PainelRecebimento },
  { id: "expedicao", titulo: "Expedição", C: PainelExpedicao },
  { id: "conferentes", titulo: "Conferentes", C: PainelConferentes },
  { id: "movimentacao", titulo: "Operadores e Movimentação", C: PainelMovimentacao },
  { id: "inventario", titulo: "Inventário — contagens", C: PainelInventario },
  { id: "devolucao", titulo: "Devolução", C: PainelDevolucao },
  { id: "avarias", titulo: "Avarias", C: PainelAvarias },
  { id: "transportadoras", titulo: "Transportadoras", C: PainelTransportadoras },
  { id: "clientes", titulo: "Clientes", C: PainelClientes },
  { id: "financeiro", titulo: "Financeiro", C: PainelFinanceiro },
];

function contextoDe(r: ResumoMes): Contexto {
  const hojeDia = Number(r.periodo.hoje.slice(8, 10));
  return {
    atual: r.indicadores,
    anterior: r.anterior?.indicadores ?? null,
    nomeAnt: r.anterior ? curto(r.anterior) : "",
    parcial: r.periodo.parcial,
    diasDecorridos: r.periodo.parcial ? Number(r.indicadores.ate_dia ?? hojeDia) || hojeDia : diasNoMes(r.periodo),
    diasAnt: r.anterior ? diasNoMes(r.anterior) : 30,
  };
}

function VisaoMes({ r, slide }: { r: ResumoMes; slide: number | null }) {
  const c = contextoDe(r);
  const sobre = `Resumo mensal · ${MES_LONGO[r.periodo.mes - 1]} de ${r.periodo.ano}`;
  if (slide !== null) { const P = PAINEIS[slide]!; return <P.C r={r} c={c} sobre={sobre} />; }
  return <>{PAINEIS.map((P) => <P.C key={P.id} r={r} c={c} sobre={sobre} />)}</>;
}

/* ---------------- slide ajustado à tela ---------------- */

const LARGURA_SLIDE = 1600; // o painel é desenhado nessa largura e escalado para caber na tela

function PalcoSlide({ children }: { children: ReactNode }) {
  const fora = useRef<HTMLDivElement>(null), dentro = useRef<HTMLDivElement>(null);
  const [esc, setEsc] = useState(1);
  const [alt, setAlt] = useState(900);
  useLayoutEffect(() => {
    const calc = () => {
      const f = fora.current, d = dentro.current;
      if (!f || !d) return;
      const h = d.offsetHeight; // altura natural (transform não altera o layout)
      setAlt(h);
      setEsc(Math.min(f.clientWidth / LARGURA_SLIDE, f.clientHeight / h));
    };
    calc();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(calc);
    if (fora.current) ro.observe(fora.current);
    if (dentro.current) ro.observe(dentro.current);
    return () => ro.disconnect();
  }, [children]);
  // Motion do slide: os números da faixa e dos velocímetros sobem de 0 até o valor
  // (o texto final é sempre restaurado; sem animação se o usuário pediu menos movimento).
  useEffect(() => {
    const d = dentro.current;
    if (!d || (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    const alvos: { no: Text; final: string; ini: number; fim: number; casas: number; antes: string; depois: string }[] = [];
    d.querySelectorAll(".rs-faixa-valor, .rs-vel-num").forEach((el) => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
        const m = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/.exec(n.data);
        if (!m) continue;
        const fim = parseFloat(m[0].replace(/\./g, "").replace(",", "."));
        if (!isFinite(fim)) continue;
        alvos.push({ no: n, final: n.data, ini: 0, fim, casas: (m[0].split(",")[1] ?? "").length, antes: n.data.slice(0, m.index), depois: n.data.slice(m.index + m[0].length) });
        break;
      }
    });
    let raf = 0;
    const t0 = performance.now() + 350, DUR = 1100;
    const passo = (agora: number) => {
      const t = Math.min(1, Math.max(0, (agora - t0) / DUR)), e = 1 - Math.pow(1 - t, 3);
      for (const a of alvos) a.no.data = t >= 1 ? a.final : a.antes + (a.fim * e).toLocaleString("pt-BR", { minimumFractionDigits: a.casas, maximumFractionDigits: a.casas }) + a.depois;
      if (t < 1) raf = requestAnimationFrame(passo);
    };
    for (const a of alvos) a.no.data = a.antes + (0).toLocaleString("pt-BR", { minimumFractionDigits: a.casas }) + a.depois;
    raf = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(raf); for (const a of alvos) a.no.data = a.final; };
  }, [children]);
  return (
    <div className="rs-palco" ref={fora}>
      <div style={{ width: LARGURA_SLIDE * esc, height: alt * esc }}>
        <div ref={dentro} className="rs-slide" style={{ width: LARGURA_SLIDE, transform: `scale(${esc})`, transformOrigin: "top left" }}>{children}</div>
      </div>
    </div>
  );
}

/* ---------------- visão do ano ---------------- */

const SERIES_ANO: { k: string; titulo?: string }[] = [
  { k: "pedidos" }, { k: "unidades_pedidas" }, { k: "unidades_apontadas" }, { k: "un_por_conferente_dia" },
  { k: "recebidas_total" }, { k: "devol_unidades" }, { k: "avarias_unidades" }, { k: "ocupacao", titulo: "Ocupação do armazém (última foto do mês)" },
  { k: "clientes_b2b" }, { k: "prazo_entrega_mediana" }, { k: "movimentacoes" }, { k: "mov_por_operador_dia" },
  { k: "fin_faturado", titulo: "Faturamento (R$)" }, { k: "inv_acuracidade" },
];
const TABELA_ANO = ["pedidos", "pedidos_b2b", "pedidos_b2c", "unidades_pedidas", "pct_incompletos", "unidades_apontadas", "un_por_conferente_dia",
  "unidades_transf", "unidades_terceiros", "devol_linhas", "devol_unidades", "taxa_descarte", "avarias_unidades", "ocupacao",
  "movimentacoes", "mov_n_entradas", "mov_n_saidas", "mov_n_transf", "mov_operadores", "mov_por_operador_dia",
  "despachados_b2b", "prazo_entrega_mediana", "carretas_fabrica", "km_fabrica", "clientes_b2b", "clientes_novos", "valor_b2b",
  "fin_faturado", "fin_ticket", "fin_aberto", "fin_expedido", "fin_interno",
  "inv_fichas", "inv_paletes_contados", "inv_paletes_divergentes", "inv_acuracidade", "inv_unidades"];

function VisaoAno({ a, abrirMes, podeAbrir }: { a: ResumoAno; abrirMes: (m: MesRef) => void; podeAbrir: (m: MesRef) => boolean }) {
  const meses = a.meses.map((m) => ({ ...m, indicadores: { ...m.indicadores, recebidas_total: ((m.indicadores.unidades_transf ?? 0) + (m.indicadores.unidades_terceiros ?? 0)) || null } as Ind }));
  const t = a.totais;
  const recebidasAno = (t.unidades_transf ?? 0) + (t.unidades_terceiros ?? 0);
  const faixa: ItemFaixa[] = [
    { icone: "pedido", rotulo: "Pedidos emitidos", valor: formatar(t.pedidos, "n", { compacto: true }), sub: `B2B ${formatar(t.pedidos_b2b)} · B2C ${formatar(t.pedidos_b2c)}` },
    { icone: "caixa", rotulo: "Unidades pedidas", valor: formatar(t.unidades_pedidas, "n", { compacto: true }) },
    { icone: "separacao", rotulo: "Unidades separadas", valor: formatar(t.unidades_apontadas, "n", { compacto: true }), sub: `${formatar(t.un_por_conferente_dia)} un por conferente/dia` },
    { icone: "caminhao", rotulo: "Unidades recebidas", valor: recebidasAno ? formatar(recebidasAno, "n", { compacto: true }) : "—" },
    { icone: "devolucao", rotulo: "Unidades devolvidas", valor: formatar(t.devol_unidades, "n", { compacto: true }), sub: `${formatar(t.devol_linhas)} linhas` },
    { icone: "avaria", rotulo: "Unidades avariadas", valor: formatar(t.avarias_unidades, "n", { compacto: true }) },
    ...(t.valor_b2b !== null && t.valor_b2b !== undefined ? [{ icone: "dinheiro", rotulo: "Valor dos pedidos B2B", valor: formatar(t.valor_b2b, "brl") }] : []),
    { icone: "armazem", rotulo: "Ocupação (última foto)", valor: formatar(t.ocupacao, "pct") },
    ...(t.fin_faturado !== null && t.fin_faturado !== undefined ? [{ icone: "dinheiro", rotulo: "Faturamento", valor: formatar(t.fin_faturado, "brl"), sub: `ticket médio ${formatar(t.fin_ticket, "brl")}` }] : []),
    ...(t.inv_fichas ? [{ icone: "percentual", rotulo: "Acuracidade das contagens", valor: formatar(t.inv_acuracidade, "pct"), sub: `${formatar(t.inv_paletes_contados)} paletes em ${formatar(t.inv_fichas)} fichas` }] : []),
  ];
  return (
    <section className="rs-board rs-board-ano" aria-labelledby="rs-ano-t">
      <header className="rs-board-head">
        <div><div className="rs-sobre">Resumo anual · Controle Geral GLP</div><h2 id="rs-ano-t">{a.ano}</h2></div>
        <div className="rs-board-dir"><span className="rs-status fechado">{a.meses.length} {a.meses.length === 1 ? "mês" : "meses"} no histórico{a.meses.some((m) => m.parcial) ? " · inclui o mês em andamento" : ""}</span></div>
      </header>
      <FaixaKpi itens={faixa} />
      <div className="rs-multiplos">
        {SERIES_ANO.map(({ k, titulo }) => {
          const d = K[k]!;
          const dados = meses.map((m) => ({ rotulo: MES_CURTO[m.mes - 1]!, dica: `${MES_LONGO[m.mes - 1]}${m.parcial ? " (parcial)" : ""}`, v: (m.indicadores[k] ?? null) as number | null, atenuada: m.parcial }));
          if (!dados.some((x) => x.v)) return null;
          return (
            <div className="rs-painel" key={k}>
              <h3>{titulo ?? d.rotulo}</h3>
              <div className="rs-painel-corpo"><Colunas dados={dados} formato={d.f === "brl" ? "n" : d.f} altura={150} ariaLabel={titulo ?? d.rotulo} /></div>
            </div>
          );
        })}
      </div>
      <div className="rs-painel rs-quadro-painel">
        <h3>Quadro do ano</h3>
        <div className="rs-meta">Clique no mês para abrir os painéis dele · mês em andamento aparece mais claro nos gráficos</div>
        <div className="rs-dados-scroll">
          <table className="rank rs-quadro">
            <thead><tr><th>Indicador</th>{meses.map((m) => (
              <th key={m.mes} className="num">{podeAbrir(m)
                ? <button type="button" className="rs-link" onClick={() => abrirMes(m)}>{curto(m)}{m.parcial ? "*" : ""}</button>
                : <>{curto(m)}{m.parcial ? "*" : ""}</>}</th>
            ))}</tr></thead>
            <tbody>{TABELA_ANO.map((k) => {
              const d = K[k]!;
              return <tr key={k}><td>{d.rotulo}</td>{meses.map((m) => <td key={m.mes} className="num">{formatar(m.indicadores[k] as number | null, d.f, { compacto: true })}</td>)}</tr>;
            })}</tbody>
          </table>
        </div>
        {meses.some((m) => m.parcial) && <p className="rs-nota">* mês em andamento (parcial).</p>}
      </div>
    </section>
  );
}

/** Um erro de desenho num mês não derruba a página inteira (nem a navegação). */
class Protecao extends Component<{ chave: string; children: ReactNode }, { erro: string | null }> {
  state = { erro: null as string | null };
  static getDerivedStateFromError(e: Error) { return { erro: e.message }; }
  componentDidUpdate(prev: { chave: string }) { if (prev.chave !== this.props.chave && this.state.erro) this.setState({ erro: null }); }
  render() { return this.state.erro ? <div className="error-box">Não foi possível montar este painel: {this.state.erro}</div> : this.props.children; }
}

/* ---------------- página ---------------- */

export default function Resumo() {
  const [params, setParams] = useSearchParams();
  const [periodos, setPeriodos] = useState<Periodos | null>(null);
  const [mes, setMes] = useState<ResumoMes | null>(null);
  const [ano, setAno] = useState<ResumoAno | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [slide, setSlide] = useState<number | null>(null);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    buscar<Periodos>("/resumo/periodos").then(setPeriodos).catch((e) => setErro(e.message));
  }, []);

  // Seleção pela URL (?ano=2026&mes=9 ou só ?ano=2026 para a visão do ano). Padrão: último mês fechado.
  const sel = useMemo(() => {
    if (!periodos) return null;
    const todos = periodos.anos.flatMap((a) => a.meses);
    const pa = Number(params.get("ano")), pm = Number(params.get("mes"));
    const anoPedido = periodos.anos.find((a) => a.ano === pa);
    if (anoPedido) {
      if (!params.get("mes") && !anoPedido.semVisaoAno) return { ano: pa, mes: null as number | null };
      if (todos.some((m) => m.ano === pa && m.mes === pm)) return { ano: pa, mes: pm as number | null };
    }
    const fechados = todos.filter((m) => !m.parcial);
    const padrao = fechados[fechados.length - 1] ?? todos[todos.length - 1];
    if (!padrao) return { ano: periodos.anos[0]!.ano, mes: null as number | null }; // arquivo exportado só com a visão do ano
    return { ano: padrao.ano, mes: padrao.mes as number | null };
  }, [periodos, params]);

  useEffect(() => {
    if (!sel) return;
    setCarregando(true); setErro(null);
    const req = sel.mes ? buscar<ResumoMes>(`/resumo/mes/${sel.ano}/${sel.mes}`).then((r) => { setMes(r); setAno(null); })
      : buscar<ResumoAno>(`/resumo/ano/${sel.ano}`).then((r) => { setAno(r); setMes(null); });
    req.catch((e) => setErro(e.message)).finally(() => setCarregando(false));
  }, [sel?.ano, sel?.mes]); // eslint-disable-line react-hooks/exhaustive-deps

  const ir = useCallback((a: number, m: number | null) => { setSlide(null); setParams(m ? { ano: String(a), mes: String(m) } : { ano: String(a) }); }, [setParams]);

  // Modo apresentação: um painel por slide, teclado e tela cheia.
  const apresentar = () => {
    setSlide(0);
    const el = raiz.current;
    if (el && el.requestFullscreen) el.requestFullscreen().catch(() => {});
  };
  const sair = useCallback(() => { setSlide(null); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }, []);
  useEffect(() => {
    if (slide === null) return;
    const tecla = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); setSlide((s) => (s === null ? s : Math.min(PAINEIS.length - 1, s + 1))); }
      else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); setSlide((s) => (s === null ? s : Math.max(0, s - 1))); }
      else if (e.key === "Escape") sair();
    };
    const fs = () => { if (!document.fullscreenElement) setSlide(null); };
    window.addEventListener("keydown", tecla);
    document.addEventListener("fullscreenchange", fs);
    return () => { window.removeEventListener("keydown", tecla); document.removeEventListener("fullscreenchange", fs); };
  }, [slide, sair]);

  if (!periodos || !sel) return <div className="empty-state">{erro ? `Erro: ${erro}` : "Carregando…"}</div>;
  const anoSel = periodos.anos.find((a) => a.ano === sel.ano)!;

  return (
    <div className="resumo" ref={raiz} data-apresentando={slide !== null ? "1" : undefined}>
      {slide === null && (
        <aside className="rs-lateral" aria-label="Período do resumo">
          <div className="rs-lateral-tit">Resumo</div>
          <div className="rs-lateral-sec">Ano</div>
          <div className="rs-anos" role="tablist" aria-label="Ano">
            {periodos.anos.map((a) => (
              <button key={a.ano} type="button" role="tab" aria-selected={a.ano === sel.ano} className={a.ano === sel.ano ? "on" : ""}
                onClick={() => ir(a.ano, a.ano === sel.ano ? sel.mes : a.semVisaoAno ? a.meses[a.meses.length - 1]?.mes ?? null : null)}>{a.ano}</button>
            ))}
          </div>
          <div className="rs-lateral-sec">Mês</div>
          <nav className="rs-meses">
            {!anoSel.semVisaoAno && <button type="button" className={`rs-mes${sel.mes === null ? " on" : ""}`} onClick={() => ir(sel.ano, null)}>Visão do ano</button>}
            {anoSel.meses.map((m) => (
              <button key={m.mes} type="button" className={`rs-mes${sel.mes === m.mes ? " on" : ""}`} onClick={() => ir(m.ano, m.mes)}
                aria-current={sel.mes === m.mes ? "page" : undefined}>
                <span>{MES_LONGO[m.mes - 1]}</span>{m.parcial && <small>em andamento</small>}
              </button>
            ))}
          </nav>
          <div className="rs-lateral-acoes">
            {mes && sel.mes && <button type="button" className="btn btn-primary" onClick={apresentar}>Apresentar</button>}
            <button type="button" className="btn" onClick={() => window.print()}>Imprimir / PDF</button>
          </div>
          <p className="rs-lateral-nota">{periodos.geradoEm ? `Arquivo exportado em ${periodos.geradoEm} — foto dos dados daquele momento.` : "Histórico a partir de setembro de 2026."}</p>
        </aside>
      )}

      {slide === null && (
        <main className={`rs-principal${carregando ? " carregando" : ""}`} aria-busy={carregando}>
          {erro && <div className="error-box">{erro}</div>}
          <Protecao chave={`${sel.ano}-${sel.mes}`}>
            {mes && sel.mes && <VisaoMes r={mes} slide={null} />}
            {ano && !sel.mes && <VisaoAno a={ano} abrirMes={(m) => ir(m.ano, m.mes)} podeAbrir={(m) => anoSel.meses.some((x) => x.mes === m.mes)} />}
            {!mes && !ano && carregando && <div className="empty-state">Carregando…</div>}
          </Protecao>
        </main>
      )}

      {slide !== null && mes && (
        <>
          <PalcoSlide key={slide}><Protecao chave={`slide-${slide}`}><VisaoMes r={mes} slide={slide} /></Protecao></PalcoSlide>
          <div className="rs-slide-ctl">
            <button type="button" className="btn" onClick={() => setSlide((s) => Math.max(0, (s ?? 0) - 1))} disabled={slide === 0} aria-label="Slide anterior">←</button>
            <span>{PAINEIS[slide]!.titulo} · {slide + 1}/{PAINEIS.length} · {MES_LONGO[mes.periodo.mes - 1]} de {mes.periodo.ano}</span>
            <button type="button" className="btn" onClick={() => setSlide((s) => Math.min(PAINEIS.length - 1, (s ?? 0) + 1))} disabled={slide === PAINEIS.length - 1} aria-label="Próximo slide">→</button>
            <button type="button" className="btn" onClick={sair}>Sair (Esc)</button>
          </div>
        </>
      )}
    </div>
  );
}

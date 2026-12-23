/** Peças visuais do Resumo Mensal e Anual (layout de painel/"torre de
 * controle"): faixa de indicadores com ícones, velocímetro, colunas (série
 * diária/mensal), barras horizontais (rankings), mapa por UF e a tabela "ver
 * dados" de cada gráfico. Tudo em SVG/HTML com as cores do tema (custom
 * properties) -- uma série por gráfico, na cor de destaque do tema; o mapa usa
 * uma rampa sequencial dessa mesma cor; nada de paleta categórica. */
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MAPA_BR, MAPA_BR_VIEWBOX, UF_NOMES } from "../lib/mapaBrasil";

/* ---------------- formatação ---------------- */

const nf = (casas: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

export type Formato = "n" | "pct" | "dias" | "brl" | "dec" | "km";

export function formatar(v: number | null | undefined, f: Formato = "n", opts: { compacto?: boolean } = {}): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  switch (f) {
    case "pct": return `${nf(1).format(v * 100)}%`;
    case "dias": return `${nf(v < 10 ? 1 : 0).format(v)} d`;
    case "dec": return nf(1).format(v);
    case "km": return `${(opts.compacto && Math.abs(v) >= 10000 ? compacto : nf(0)).format(v)} km`;
    case "brl": return `R$ ${(Math.abs(v) >= 10000 ? compacto : nf(2)).format(v)}`;
    default: return (opts.compacto && Math.abs(v) >= 100000 ? compacto : nf(0)).format(v);
  }
}

/* ---------------- tile de indicador ---------------- */

export interface Variacao { delta: number | null; texto: string; melhor: "maior" | "menor" | null }

/** Variação vs mês anterior: ▲/▼ + texto, cor só reforça (status: bom/ruim/neutro). */
export function DeltaBadge({ v }: { v: Variacao | null }) {
  if (!v || v.delta === null) return null;
  const sobe = v.delta > 0, igual = Math.abs(v.delta) < 0.005;
  const bom = igual || v.melhor === null ? null : sobe === (v.melhor === "maior");
  const cls = bom === null ? "neutro" : bom ? "bom" : "ruim";
  return (
    <span className={`rs-delta ${cls}`} title={v.texto}>
      <span aria-hidden="true">{igual ? "＝" : sobe ? "▲" : "▼"}</span> {v.texto}
    </span>
  );
}

export function StatTile({ rotulo, valor, sub, variacao, destaque }: {
  rotulo: string; valor: string; sub?: ReactNode; variacao?: Variacao | null; destaque?: boolean;
}) {
  return (
    <div className={`rs-tile${destaque ? " hero" : ""}`}>
      <div className="rs-tile-rotulo">{rotulo}</div>
      <div className="rs-tile-valor">{valor}</div>
      {variacao ? <DeltaBadge v={variacao} /> : null}
      {sub ? <div className="rs-tile-sub">{sub}</div> : null}
    </div>
  );
}

/* ---------------- tabela "ver dados" ---------------- */

export function VerDados({ colunas, linhas }: { colunas: string[]; linhas: (string | number)[][] }) {
  if (!linhas.length) return null;
  return (
    <details className="rs-dados">
      <summary>Ver dados</summary>
      <div className="rs-dados-scroll">
        <table className="rank">
          <thead><tr>{colunas.map((c, i) => <th key={i} className={i ? "num" : ""}>{c}</th>)}</tr></thead>
          <tbody>{linhas.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j} className={j ? "num" : ""}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

/* ---------------- colunas (uma série) ---------------- */

function ticksLimpos(max: number): number[] {
  if (max <= 0) return [0];
  const bruto = max / 3;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto) ?? bruto;
  const out: number[] = [];
  for (let t = 0; t <= max + passo * 0.001; t += passo) out.push(t);
  if (out[out.length - 1]! < max) out.push(out[out.length - 1]! + passo);
  return out;
}

export interface Coluna { rotulo: string; dica: string; v: number | null; atenuada?: boolean; partes?: number[] }
/** Séries empilhadas (até 2): a 1ª na cor de destaque, a 2ª na cor secundária do tema. */
/** s1/s2 = cores de destaque do tema; ok/div = sem / com divergência (neutro × crítico). */
export interface SerieInfo { nome: string; classe: "s1" | "s2" | "ok" | "div" }

export function Legenda({ series }: { series: SerieInfo[] }) {
  return (
    <div className="rs-legenda">
      {series.map((s) => <span key={s.nome}><i className={`rs-sw ${s.classe}`} aria-hidden="true" />{s.nome}</span>)}
    </div>
  );
}

/** Colunas de uma série só. `rotuloACada` controla quantos rótulos do eixo X
 * aparecem (ex.: dia sim, dia não). Hover/foco mostra o valor da coluna. */
/** `altura="preencher"`: ocupa a altura que sobrar no painel (mínimo 160px). */
export function Colunas({ dados, formato = "n", altura = 180, ariaLabel, series }: {
  dados: Coluna[]; formato?: Formato; altura?: number | "preencher"; ariaLabel: string; series?: SerieInfo[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  // Desenha no tamanho real do cartão (texto do eixo sempre no mesmo tamanho).
  const caixa = useRef<HTMLDivElement>(null);
  const preenche = altura === "preencher";
  const [w, setW] = useState(640);
  const [hMedida, setHMedida] = useState(180);
  useEffect(() => {
    const el = caixa.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      setW(Math.max(200, Math.round(e!.contentRect.width)));
      if (preenche) setHMedida(Math.max(120, Math.round(e!.contentRect.height)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [preenche]);
  const ml = 46, mr = 8, mt = 10, mb = 26;
  const valores = dados.map((d) => d.v ?? 0);
  const ticks = ticksLimpos(Math.max(...valores, 0));
  const yMax = ticks[ticks.length - 1] || 1;
  const banda = (w - ml - mr) / Math.max(dados.length, 1);
  const rotuloACada = Math.max(1, Math.ceil(30 / banda));
  const larg = Math.min(24, Math.max(4, banda - 2));
  const h = preenche ? hMedida : (altura as number);
  const Y = (v: number) => mt + (1 - v / yMax) * (h - mt - mb);
  const fmtEixo = (v: number) => formatar(v, formato === "pct" ? "pct" : "n", { compacto: true });
  const sel = hover !== null ? dados[hover] : null;
  return (
    <>
    {series ? <Legenda series={series} /> : null}
    <div className={`rs-chart${preenche ? " preenche" : ""}`} ref={caixa} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={ariaLabel}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ml} x2={w - mr} y1={Y(t)} y2={Y(t)} className="rs-grid" />
            <text x={ml - 6} y={Y(t) + 3.5} textAnchor="end" className="rs-eixo">{fmtEixo(t)}</text>
          </g>
        ))}
        {dados.map((d, i) => {
          const x = ml + i * banda + (banda - larg) / 2;
          const v = d.v ?? 0;
          const y = Y(v), base = Y(0);
          const alt = Math.max(0, base - y);
          const r = Math.min(4, alt, larg / 2);
          const cls = `${d.atenuada ? " atenuada" : ""}${hover === i ? " ativa" : ""}`;
          // Empilhada: segmentos de baixo para cima, 2px de folga entre eles, só o topo arredondado.
          const partes = series && d.partes ? d.partes : null;
          let acum = 0;
          const segs = partes ? partes.map((pv, k) => {
            const y0 = Y(acum), y1 = Y(acum + pv);
            acum += pv;
            const topo = partes.slice(k + 1).every((q) => q <= 0);
            const a = Math.max(0, y0 - y1 - (k > 0 ? 2 : 0));
            if (a <= 0) return null;
            const yb = y0 - (k > 0 ? 2 : 0), yt = yb - a, rr = topo ? Math.min(4, a, larg / 2) : 0;
            return <path key={k} className={`rs-col ${series![k]?.classe ?? "s1"}${cls}`}
              d={`M${x},${yb} V${yt + rr} Q${x},${yt} ${x + rr},${yt} H${x + larg - rr} Q${x + larg},${yt} ${x + larg},${yt + rr} V${yb} Z`} />;
          }) : null;
          return (
            <g key={i} style={{ "--i": i } as CSSProperties}>
              {segs}
              {!partes && alt > 0 && (
                <path
                  className={`rs-col${cls}`}
                  d={`M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + larg - r} Q${x + larg},${y} ${x + larg},${y + r} V${base} Z`}
                />
              )}
              {i % rotuloACada === 0 && <text x={x + larg / 2} y={h - 8} textAnchor="middle" className="rs-eixo">{d.rotulo}</text>}
              <rect
                x={ml + i * banda} y={mt} width={banda} height={h - mt - mb} fill="transparent" tabIndex={0}
                aria-label={`${d.dica}: ${formatar(d.v, formato)}`} aria-describedby={id}
                onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              />
            </g>
          );
        })}
        <line x1={ml} x2={w - mr} y1={Y(0)} y2={Y(0)} className="rs-base" />
      </svg>
      <div id={id} className={`rs-tip${sel ? " on" : ""}`} role="status"
        style={hover !== null ? { left: `${((ml + hover * banda + banda / 2) / w) * 100}%` } : undefined}>
        {sel ? <>
          <strong>{formatar(sel.v, formato)}</strong><span>{sel.dica}</span>
          {series && sel.partes ? series.map((sr, k) => <span key={sr.nome}><i className={`rs-sw ${sr.classe}`} aria-hidden="true" />{sr.nome}: {formatar(sel.partes![k], formato)}</span>) : null}
        </> : null}
      </div>
    </div>
    </>
  );
}

/* ---------------- barras horizontais (ranking) ---------------- */

export interface Barra { nome: string; v: number; valor: string; sub?: string; partes?: number[] }

export function BarrasH({ dados, vazio = "Sem registros no mês.", series }: { dados: Barra[]; vazio?: string; series?: SerieInfo[] }) {
  if (!dados.length) return <div className="rs-vazio">{vazio}</div>;
  const max = Math.max(...dados.map((d) => d.v), 1);
  return (
    <>
    {series ? <Legenda series={series} /> : null}
    <ul className={`rs-barras${dados.length >= 4 ? " espalha" : ""}`}>
      {dados.map((d, i) => (
        <li key={i} title={`${d.nome}: ${d.valor}${d.sub ? ` · ${d.sub}` : ""}`}>
          <div className="rs-barra-topo">
            <span className="rs-barra-nome">{d.nome}</span>
            <span className="rs-barra-valor">{d.valor}{d.sub ? <small> · {d.sub}</small> : null}</span>
          </div>
          <div className="rs-barra-trilho">
            {series && d.partes ? (
              <div className="rs-barra-pilha" style={{ width: `${Math.max(1.5, (d.v / max) * 100)}%` }}>
                {d.partes.map((pv, k) => pv > 0 ? <div key={k} className={`rs-barra ${series[k]?.classe ?? "s1"}`} style={{ flexGrow: pv }} /> : null)}
              </div>
            ) : <div className="rs-barra" style={{ width: `${Math.max(1.5, (d.v / max) * 100)}%` }} />}
          </div>
        </li>
      ))}
    </ul>
    </>
  );
}

/* ---------------- seletor (segmentado) ---------------- */

export function Seletor<T extends string>({ opcoes, valor, aoMudar, rotulo }: { opcoes: { id: T; nome: string }[]; valor: T; aoMudar: (v: T) => void; rotulo: string }) {
  return (
    <div className="rs-seg" role="group" aria-label={rotulo}>
      {opcoes.map((o) => <button key={o.id} type="button" className={o.id === valor ? "on" : ""} aria-pressed={o.id === valor} onClick={() => aoMudar(o.id)}>{o.nome}</button>)}
    </div>
  );
}

/* ---------------- medidor (proporção contra um limite) ---------------- */

export function Medidor({ rotulo, valor, faixa, legenda }: {
  rotulo: string; valor: number | null | undefined; faixa?: { ini: number; fim: number; texto: string }; legenda?: string;
}) {
  if (valor === null || valor === undefined) return null;
  const pct = Math.max(0, Math.min(1, valor));
  const fora = faixa ? valor > faixa.fim : false;
  return (
    <div className="rs-medidor">
      <div className="rs-barra-topo"><span className="rs-barra-nome">{rotulo}</span><span className="rs-barra-valor">{formatar(valor, "pct")}</span></div>
      <div className="rs-medidor-trilho" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)} aria-label={rotulo}>
        {faixa && <div className="rs-medidor-faixa" style={{ left: `${faixa.ini * 100}%`, width: `${(faixa.fim - faixa.ini) * 100}%` }} title={faixa.texto} />}
        <div className={`rs-medidor-valor${fora ? " alerta" : ""}`} style={{ width: `${pct * 100}%` }} />
      </div>
      {legenda || faixa ? <div className="rs-tile-sub">{legenda ?? ""}{faixa ? `${legenda ? " · " : ""}faixa ideal ${faixa.texto}` : ""}{fora ? " · acima da faixa" : ""}</div> : null}
    </div>
  );
}

/* ---------------- ícones (traço, 24×24) ---------------- */

const ICONES: Record<string, ReactNode> = {
  pedido: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h4" /></>,
  caixa: <><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7M12 11v10" /></>,
  separacao: <><path d="M3 7l9-4 9 4v10l-9 4-9-4z" /><path d="M8 12l3 3 5-6" /></>,
  caminhao: <><path d="M2 6h11v10H2zM13 9h4l4 4v3h-8" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  clientes: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 5.2a3 3 0 010 5.6M18 14.5c1.8.8 3 2.6 3 4.5" /></>,
  devolucao: <><path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 010 10h-3" /></>,
  avaria: <><path d="M12 3l9.5 17h-19z" /><path d="M12 10v4M12 17.5v.5" /></>,
  armazem: <><path d="M3 10l9-6 9 6v10H3z" /><path d="M7 20v-6h10v6M7 17h10" /></>,
  nota: <><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4M9 12h7M9 16h7" /></>,
  dinheiro: <><circle cx="12" cy="12" r="9" /><path d="M15 9.2c-.5-1-1.6-1.6-3-1.6-1.8 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.3-3 2.3-1.5 0-2.7-.7-3.1-1.8M12 6v1.6M12 16.7v1.5" /></>,
  relogio: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  rota: <><circle cx="6" cy="18" r="2.2" /><circle cx="18" cy="6" r="2.2" /><path d="M8 18h7a3 3 0 000-6H9a3 3 0 010-6h7" /></>,
  pessoa: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7" /></>,
  percentual: <><path d="M19 5L5 19" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></>,
  linhas: <><path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></>,
  entrada: <><path d="M4 20h16M12 3v12M7 10l5 5 5-5" /></>,
  saida: <><path d="M4 20h16M12 15V3M7 8l5-5 5 5" /></>,
  troca: <><path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" /></>,
};

export function Icone({ nome }: { nome: string }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONES[nome] ?? ICONES.linhas}
    </svg>
  );
}

/* ---------------- faixa de indicadores (topo de cada painel) ---------------- */

export interface ItemFaixa { icone: string; rotulo: string; valor: string; variacao?: Variacao | null; sub?: string }

export function FaixaKpi({ itens }: { itens: ItemFaixa[] }) {
  return (
    <div className="rs-faixa" style={{ "--rs-n": itens.length } as CSSProperties}>
      {itens.map((it, i) => (
        <div className="rs-faixa-item" key={i}>
          <span className="rs-faixa-ico"><Icone nome={it.icone} /></span>
          <div className="rs-faixa-txt">
            <div className="rs-faixa-rotulo">{it.rotulo}</div>
            <div className="rs-faixa-valor">{it.valor}</div>
            {it.variacao ? <DeltaBadge v={it.variacao} /> : null}
            {it.sub ? <div className="rs-tile-sub">{it.sub}</div> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- velocímetro (proporção contra um limite) ---------------- */

export function Velocimetro({ rotulo, valor, faixa, sub }: {
  rotulo: string; valor: number | null | undefined; faixa?: { ini: number; fim: number }; sub?: string;
}) {
  const cx = 80, cy = 82, r = 62;
  const pt = (f: number) => { const a = Math.PI * (1 - f); return [cx + r * Math.cos(a), cy - r * Math.sin(a)] as const; };
  const arco = (f0: number, f1: number) => { const [x0, y0] = pt(f0), [x1, y1] = pt(f1); return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)}`; };
  const v = valor === null || valor === undefined ? null : Math.max(0, Math.min(1, valor));
  const fora = faixa && v !== null ? v < faixa.ini || v > faixa.fim : false;
  const marca = (f: number) => { const a = Math.PI * (1 - f); return <line x1={cx + (r - 11) * Math.cos(a)} y1={cy - (r - 11) * Math.sin(a)} x2={cx + (r + 11) * Math.cos(a)} y2={cy - (r + 11) * Math.sin(a)} className="rs-vel-marca" />; };
  return (
    <div className="rs-vel" role="meter" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v === null ? undefined : Math.round(v * 100)}>
      <svg viewBox="0 0 160 100" width="100%" aria-hidden="true">
        <path d={arco(0, 1)} className="rs-vel-trilho" />
        {v !== null && v > 0.001 && <path d={arco(0, v)} pathLength={1} className={`rs-vel-valor${fora ? " alerta" : ""}`} />}
        {faixa && <>{marca(faixa.ini)}{marca(faixa.fim)}</>}
        <text x={cx} y={cy - 6} textAnchor="middle" className="rs-vel-num">{formatar(valor, "pct")}</text>
      </svg>
      <div className="rs-vel-rotulo">{rotulo}</div>
      {sub ? <div className="rs-tile-sub">{sub}</div> : null}
    </div>
  );
}

/* ---------------- mapa do Brasil por UF (rampa sequencial) ---------------- */

const PASSOS = [24, 42, 60, 80, 100]; // % da cor de destaque misturada à superfície

export function MapaUF({ dados, formato = "n", rotulo }: {
  dados: { uf: string; v: number | null; extra?: string }[]; formato?: Formato; rotulo: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const porUf = new Map(dados.filter((d) => d.v !== null && d.v !== undefined).map((d) => [d.uf.toLowerCase(), d]));
  const max = Math.max(...[...porUf.values()].map((d) => d.v ?? 0), 0);
  const passo = (v: number) => Math.min(PASSOS.length - 1, Math.max(0, Math.ceil((v / (max || 1)) * PASSOS.length) - 1));
  const sel = hover ? porUf.get(hover) : null;
  return (
    <div className="rs-mapa">
      <div className="rs-mapa-svg" onPointerLeave={() => setHover(null)}>
        <svg viewBox={MAPA_BR_VIEWBOX} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label={rotulo}>
          {Object.entries(MAPA_BR).map(([id, d], idx) => {
            const dado = porUf.get(id);
            const fill = dado && dado.v ? `color-mix(in srgb, var(--red) ${PASSOS[passo(dado.v)]}%, var(--surface-2))` : "var(--surface-2)";
            return (
              <path key={id} d={d} style={{ fill, "--i": idx } as CSSProperties} className={`rs-uf${hover === id ? " ativa" : ""}`} tabIndex={0}
                aria-label={`${UF_NOMES[id]}: ${dado ? formatar(dado.v, formato) : "sem registros"}`}
                onPointerEnter={() => setHover(id)} onFocus={() => setHover(id)} onBlur={() => setHover(null)} />
            );
          })}
        </svg>
        <div className={`rs-tip rs-mapa-tip${hover ? " on" : ""}`} role="status">
          {hover ? <><strong>{sel ? formatar(sel.v, formato) : "—"}</strong><span>{UF_NOMES[hover]}{sel?.extra ? ` · ${sel.extra}` : ""}</span></> : null}
        </div>
      </div>
      <div className="rs-mapa-leg" aria-hidden="true">
        <span>menos</span>
        {PASSOS.map((p) => <i key={p} style={{ background: `color-mix(in srgb, var(--red) ${p}%, var(--surface-2))` }} />)}
        <span>mais{max ? ` (até ${formatar(max, formato, { compacto: true })})` : ""}</span>
      </div>
      <div className="rs-mapa-cred">Mapa: © <a href="https://github.com/VictorCazanave/svg-maps" target="_blank" rel="noopener noreferrer">@svg-maps/brazil</a>, CC BY 4.0</div>
    </div>
  );
}

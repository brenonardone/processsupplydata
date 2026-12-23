import type { Linha } from "../dados/tabelas";

const cache = new Map<string, string>();
/** Chave de comparação de textos: ignora caixa, acento e espaço no fim. */
export function chave(v: unknown): string {
  if (v === null || v === undefined) return "\u0000";
  if (typeof v !== "string") return String(v);
  let k = cache.get(v);
  if (k === undefined) {
    if (cache.size > 200000) cache.clear();
    cache.set(v, (k = v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trimEnd()));
  }
  return k;
}

/** Agrupa pelas dimensões e devolve, para cada grupo, os valores delas (os da
 * primeira linha) e as linhas do grupo. */
export function agrupar<D extends Record<string, unknown>>(rows: Linha[], dims: (r: Linha) => D): { d: D; g: Linha[] }[] {
  const m = new Map<string, { d: D; g: Linha[] }>();
  for (const r of rows) {
    const d = dims(r);
    const k = Object.values(d).map(chave).join("\u0001");
    const e = m.get(k);
    if (e) e.g.push(r); else m.set(k, { d, g: [r] });
  }
  return [...m.values()];
}

export const soma = (g: Linha[], f: string | ((r: Linha) => number | null)) => {
  let s = 0;
  for (const r of g) s += (typeof f === "string" ? r[f] : f(r)) ?? 0;
  return Math.round(s * 1e6) / 1e6; // tira o ruído de ponto flutuante das somas
};
export const conta = (g: Linha[], teste: (r: Linha) => unknown) => g.reduce((n, r) => n + (teste(r) ? 1 : 0), 0);
export const distintos = (g: Linha[], f: (r: Linha) => unknown) => {
  const s = new Set<string>();
  for (const r of g) { const v = f(r); if (v !== null && v !== undefined) s.add(chave(v)); }
  return s.size;
};
const compara = (a: unknown, b: unknown) => { const x = chave(a), y = chave(b); return x < y ? -1 : x > y ? 1 : 0; };
export const porTexto = <T>(f: (r: T) => unknown) => (a: T, b: T) => compara(f(a), f(b));
export function extremo(g: Linha[], col: string, sinal: 1 | -1): any {
  let m: any = null;
  for (const r of g) if (r[col] !== null && (m === null || compara(r[col], m) * sinal > 0)) m = r[col];
  return m;
}
export const maximo = (g: Linha[], col: string) => extremo(g, col, 1);
export const minimo = (g: Linha[], col: string) => extremo(g, col, -1);

export const dia = (v: string | null) => (v === null ? null : v.slice(0, 10));
export const difDias = (fim: string, ini: string) => Math.round((Date.parse(fim.slice(0, 10)) - Date.parse(ini.slice(0, 10))) / 86400000);
export const incompleto = (p: Linha) => p.qtd_pedido > 0 && p.qtd_entregue !== null && p.qtd_entregue / p.qtd_pedido < 0.999;
/** Dias do romaneio à entrega; null sem data ou com data inconsistente. */
export const prazo = (p: Linha): number | null =>
  p.data_entrega_transp !== null && p.dt_romaneio !== null && p.data_entrega_transp >= p.dt_romaneio ? difDias(p.data_entrega_transp, p.dt_romaneio) : null;
export const semEspacos = (v: string) => v.replace(/ /g, "").toUpperCase();

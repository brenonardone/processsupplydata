import { base, linhas, type Linha } from "../dados/tabelas";
import { fatorCaixa } from "./caixas";
import { quandoBR } from "./texto";

/** Situação de cada posição: O ocupada, K bloqueada, L livre, I inoperante, X não existe. */
export interface CorredorTesseract {
  c: string; n: number; l: number; d: number; s: string;
  p: number[]; q: number[]; b: string[]; np: string[]; lt: string[]; vd: string[]; cod: string[];
}
const dataBR = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : "");

/** Dados do Tesseract 3D: a grade vaga → nível → profundidade de cada corredor
 * (planilha de Capacidade), o palete de cada posição (Estoque atual) e a ficha
 * de paletização do produto, quando enviada. */
export async function dadosTesseract() {
  const paletes = new Map<string, Linha>();
  for (const e of linhas("estoque")) {
    if (!e.alocado) continue;
    const a = paletes.get(e.alocado);
    if (!a || (e.quantidade ?? 0) > (a.quantidade ?? 0)) paletes.set(e.alocado, e);
  }
  const corredores = new Map<string, Linha[]>();
  for (const c of linhas("capacidade")) {
    if (!c.corredor || !(c.vaga > 0) || !(c.nivel > 0)) continue;
    (corredores.get(c.corredor) ?? corredores.set(c.corredor, []).get(c.corredor)!).push(c);
  }

  const prods: [string, string][] = [], idx = new Map<string, number>(), baixas = new Map<string, Map<string, number>>();
  const rows: CorredorTesseract[] = [...corredores.keys()].sort().map((c) => {
    const lista = corredores.get(c)!, celulas = new Map<string, Linha[]>();
    for (const x of lista) { const k = `${x.vaga}-${x.nivel}`; (celulas.get(k) ?? celulas.set(k, []).get(k)!).push(x); }
    const n = Math.max(...lista.map((x) => x.vaga)), l = Math.max(...lista.map((x) => x.nivel)), d = Math.max(...[...celulas.values()].map((x) => x.length));
    const r: CorredorTesseract = { c, n, l, d, s: "", p: [], q: [], b: [], np: [], lt: [], vd: [], cod: [] };
    for (let v = 1; v <= n; v++) for (let nv = 1; nv <= l; nv++) {
      const cel = (celulas.get(`${v}-${nv}`) ?? []).sort((a, b) => String(a.posicao).localeCompare(String(b.posicao)));
      for (let k = 0; k < d; k++) {
        const x = cel[k], e = x && !x.inoperante ? paletes.get(x.posicao) : undefined, codigo = e?.codigo_produto ?? null;
        r.s += !x ? "X" : x.inoperante ? "I" : e ? (e.origem === "BLOQUEADOS" ? "K" : "O") : x.ocupado ? "O" : "L";
        let p = -1;
        if (codigo) {
          p = idx.get(codigo) ?? -1;
          if (p < 0) { p = prods.push([codigo, e!.descricao ?? "(sem descrição)"]) - 1; idx.set(codigo, p); }
          if (e!.posicao_baixa) { const m = baixas.get(codigo) ?? baixas.set(codigo, new Map()).get(codigo)!; m.set(e!.posicao_baixa, (m.get(e!.posicao_baixa) ?? 0) + 1); }
        }
        r.p.push(p); r.q.push(p < 0 ? 0 : e!.quantidade ?? 0); r.b.push(e?.posicao_baixa ?? ""); r.np.push(e?.numero_palete ?? "");
        r.lt.push(e?.lote ?? ""); r.vd.push(dataBR(e?.data_validade ?? null)); r.cod.push(x?.posicao ?? "");
      }
    }
    return r;
  });

  // [un/caixa, lastro, camadas, picking, sinais] -- sinal 4: picking inferido da posição de baixa mais comum
  const fichas = new Map(linhas("fichas_palete").map((f) => [f.codigo as string, f])), caixa = fatorCaixa();
  const fi: Record<string, [number | null, number | null, number | null, string | null, number]> = {};
  for (const [codigo] of prods) {
    const f = fichas.get(codigo), un = f?.un_caixa ?? caixa.get(codigo.replace(/\s+/g, "")) ?? null;
    const comum = [...(baixas.get(codigo) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    if (f || un) fi[codigo] = [un, f?.lastro ?? null, f?.camadas ?? null, f?.picking ?? comum, f?.picking ? 0 : comum ? 4 : 0];
  }
  const carga = base.linhas("uploads").filter((u) => u.kind === "armazenagem_estoque" && u.status === "ok").at(-1);
  return { fonte: carga ? `${carga.arquivo} (Capacidade + Estoque atual)` : "", fonte_lote: carga?.arquivo ?? "", data: carga ? quandoBR(carga.em).slice(0, 10) : "", prods, rows, fi };
}

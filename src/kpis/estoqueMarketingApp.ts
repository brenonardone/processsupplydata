import { linhas } from "../dados/tabelas";
import { quandoBR } from "./texto";

const p2 = (n: string | number) => String(Number(n)).padStart(2, "0");

/** Mesma regra do `normAddr` do app Marketing App: "A.MK.A.001.1" e "A0101" -> A0101,
 * "W.012.1" / "CHÃO 12" -> W12, "R3401B" -> R340102, "CHÃO FORA" -> FORA; vazio -> SEMEND. */
export function enderecoDoApp(t: string | null): string {
  let s = String(t ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!s) return "SEMEND";
  s = s
    .replace(/^(?:A\.MK\.)?W\.(\d{1,3})\.1$/, (_, n) => `W${p2(n)}`)
    .replace(/^(?:A\.MK\.)?([A-F])\.?(\d{1,3})\.(\d{1,2})$/, (_, r, m, n) => `${r}${p2(m)}${p2(n)}`)
    .replace(/^A\.MK\./, "")
    .replace(/^([A-Z])(\d\d)-(\d\d)$/, "$1$2$3")
    .replace(/^[WZ](CH[ÃA]O)/, "$1");
  const m = s.match(/^R(\d\d)(\d\d)([A-H])$/);
  if (m) return `R${m[1]}${m[2]}${p2(m[3]!.charCodeAt(0) - 64)}`;
  if (s === "CHÃOFORA" || s === "CHAOFORA") return "FORA";
  const p = s.match(/^CH[ÃA]O\(?PLT(\d{1,2})\)?$/);
  if (p) return `PLT${p2(p[1]!)}`;
  const w = s.match(/^(?:CH[ÃA]O|W)(\d{1,2})$/);
  if (w) return `W${p2(w[1]!)}`;
  if (s === "CHÃO" || s === "CHAO") return "CHAO";
  if (/^PLT\d{1,2}$/.test(s)) return `PLT${p2(s.slice(3))}`;
  return s;
}

/** Endereço do relatório "Endereços" do sistema -> endereço do app. Igual ao do app, mais
 * CF## (chão fora da área) -> W.CHAO.FORA.##, que é como o mapa do app chama essas posições. */
function enderecoDoRelatorio(t: string | null): string {
  const s = String(t ?? "").trim().toUpperCase().replace(/\s+/g, "");
  const f = s.match(/^CF(\d{1,2})$/);
  return f ? `W.CHAO.FORA.${p2(f[1]!)}` : enderecoDoApp(s);
}

export interface LoteApp {
  c: string; d: string; g: string; m: string; q: number; e: string | null; a: string; o: "MK" | "MR";
  x: [string, string, string, string] | 0;
}
export interface MovApp { dt: string; tp: "E" | "S"; c: string; d: string; q: number; doc: string; a: string }


/** Identificador curto de um texto (muda quando o texto muda). */
function resumoTexto(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/** Dados do app "Marketing App" (aba Marketing App). Fonte preferida: os relatórios do
 * sistema (Endereços + Estoque atual + Entradas/Saídas). Sem o relatório de Endereços,
 * cai no upload "Estoque — Material de Marketing" (planilha oficial). Do upload da
 * planilha oficial vêm também entrada, palete, caixa e NF quando o lote bate por
 * código + endereço. `base` muda a cada envio novo -- é o que faz o app recarregar
 * o saldo sozinho. */
export async function dadosAppMarketing() {
  const plan = linhas("estoque_marketing").filter((r) => r.codigo !== null && r.quantidade > 0).map((r) => ({ ...r, entrada: r.data_entrada?.slice(0, 10) ?? null }));
  const ends = linhas("mkt_enderecos").filter((r) => r.quantidade > 0);
  const movs = linhas("mkt_movimentos").map((r) => ({ ...r, dt: r.data }) as any).sort((a, b) => String(a.dt ?? "").localeCompare(String(b.dt ?? "")));
  const cargas = ["estoque_marketing", "mkt_enderecos", "mkt_estoque_atual", "mkt_movimentos"].flatMap((kind) => {
    const u = linhas("uploads").map((r, i) => ({ ...r, id: i + 1 }) as any).filter((r) => r.kind === kind && r.status === "ok").at(-1);
    return u ? [{ id: `${u.id}@${u.em}`, kind, em: quandoBR(u.em), arquivo: u.arquivo, linhas: u.linhas }] : [];
  });
  const med = Object.fromEntries(linhas("mkt_medidas").map((m) => [String(m.codigo).toUpperCase(), [m.peso_g, m.altura_cm, m.largura_cm, m.comprimento_cm]]));
  return { ...montarDadosApp(plan, ends, linhas("mkt_estoque_atual"), movs, cargas), med };
}

/** Parte pura de `dadosAppMarketing` (sem banco): recebe as linhas das tabelas e monta o JSON do app. */
export function montarDadosApp(plan: any[], ends: any[], atual: any[], movsDb: any[], cargas: any[]) {
  const cargaDe = (k: string) => cargas.find((c) => c.kind === k) ?? null;
  const usaRelatorio = ends.length > 0;

  const items: LoteApp[] = [];
  const somaEnd = new Map<string, number>();
  if (!usaRelatorio) {
    for (const r of plan) {
      const x: [string, string, string, string] = [r.palete ?? "", r.caixa ?? "", r.observacao ?? "", r.nf ?? ""];
      items.push({
        c: String(r.codigo).trim().toUpperCase(), d: r.descricao ?? "", g: r.categoria ?? "", m: r.marca ?? "",
        q: Number(r.quantidade), e: r.entrada ?? null, a: enderecoDoApp(r.endereco), o: String(r.aba).toUpperCase() === "MR" ? "MR" : "MK",
        x: x.some(Boolean) ? x : 0,
      });
    }
  } else {
    // planilha oficial por código+endereço (entrada/palete/caixa/NF) e por código (marca, categoria)
    const lotesPlan = new Map<string, any[]>(), porCodigo = new Map<string, any>();
    for (const r of plan) {
      const c = String(r.codigo).trim().toUpperCase(), k = `${c}|${enderecoDoApp(r.endereco)}`;
      (lotesPlan.get(k) ?? lotesPlan.set(k, []).get(k)!).push(r);
      if (!porCodigo.has(c)) porCodigo.set(c, r);
    }
    const catAtual = new Map<string, any>(atual.map((r) => [String(r.codigo).trim().toUpperCase(), r]));
    const ultimaEntrada = new Map<string, string>();
    for (const m of movsDb) if (m.tipo === "Entrada" && m.dt) ultimaEntrada.set(String(m.codigo).toUpperCase(), m.dt);
    for (const r of ends) {
      const c = String(r.codigo).trim().toUpperCase(), a = enderecoDoRelatorio(r.endereco);
      const q = Number(r.quantidade);
      somaEnd.set(c, (somaEnd.get(c) ?? 0) + q);
      const lp = (lotesPlan.get(`${c}|${a}`) ?? []).slice().sort((p, q2) => String(p.entrada ?? "9").localeCompare(String(q2.entrada ?? "9")));
      const um = lp.length === 1 ? lp[0] : null;
      const x: [string, string, string, string] = [um?.palete ?? "", um?.caixa ?? "", um?.observacao ?? "", um?.nf ?? ""];
      const ref = lp[0] ?? porCodigo.get(c), at = catAtual.get(c);
      items.push({
        c, d: r.descricao || ref?.descricao || at?.descricao || "", g: at?.categoria || ref?.categoria || "", m: porCodigo.get(c)?.marca ?? "",
        q, e: lp[0]?.entrada ?? ultimaEntrada.get(c) ?? null, a,
        o: String(lp[0]?.aba ?? (a.startsWith("Y") ? "MR" : "MK")).toUpperCase() === "MR" ? "MR" : "MK",
        x: x.some(Boolean) ? x : 0,
      });
    }
    // saldo do Estoque atual que não está em nenhum endereço -> "Sem endereço"
    for (const r of atual) {
      const c = String(r.codigo ?? "").trim().toUpperCase(), falta = Number(r.saldo ?? 0) - (somaEnd.get(c) ?? 0);
      if (!c || falta <= 0) continue;
      const ref = porCodigo.get(c);
      items.push({
        c, d: r.descricao || ref?.descricao || "", g: r.categoria || ref?.categoria || "", m: ref?.marca ?? "",
        q: falta, e: ultimaEntrada.get(c) ?? null, a: "SEMEND", o: ref && String(ref.aba).toUpperCase() === "MR" ? "MR" : "MK", x: 0,
      });
    }
  }

  const movs: MovApp[] = movsDb
    .filter((m) => m.dt && m.codigo && (m.tipo === "Entrada" || m.tipo === "Saída"))
    .map((m) => ({
      dt: m.dt, tp: m.tipo === "Entrada" ? "E" as const : "S" as const, c: String(m.codigo).trim().toUpperCase(),
      d: m.descricao ?? "", q: Number(m.quantidade ?? 0), doc: m.documento ?? "",
      a: m.endereco ? enderecoDoRelatorio(m.endereco) : "",
    }));

  const usadas = (usaRelatorio ? ["mkt_enderecos", "mkt_estoque_atual", "mkt_movimentos"] : ["estoque_marketing", "mkt_movimentos"])
    .map(cargaDe).filter(Boolean);
  const base = resumoTexto(`${usaRelatorio ? "r" : "p"}:${usadas.map((c) => `${c.id}`).join(",")}:${items.length}:${movs.length}`);
  // Planilha x sistema: saldo somado dos lotes (relatório de Endereços) x Estoque atual do sistema
  // (só o que está em endereço: o "Sem endereço" calculado pela diferença não entra, senão nunca haveria diferença)
  const soma = usaRelatorio ? somaEnd : new Map<string, number>(), desc = new Map<string, string>();
  for (const i of items) if (!desc.has(i.c)) desc.set(i.c, i.d);
  const sis = new Map<string, any>(atual.map((r) => [String(r.codigo ?? "").trim().toUpperCase(), r]));
  const codigos = new Set<string>([...soma.keys(), ...[...sis].filter(([, r]) => Number(r.saldo) > 0).map(([c]) => c)]);
  const cAtual = cargaDe("mkt_estoque_atual");
  const pro = usaRelatorio && atual.length ? {
    data: cAtual?.em?.slice(0, 10) ?? "", fonte: cAtual?.arquivo ?? "estoque atual", av: {} as Record<string, string>,
    rows: [...codigos].sort().map((c) => [c, desc.get(c) || sis.get(c)?.descricao || "", soma.get(c) ?? null, sis.has(c) ? Number(sis.get(c).saldo ?? 0) : null]),
  } : null;
  const datas = items.map((i) => i.e).filter((e): e is string => !!e).sort();
  return {
    base, items, movs, pro,
    fonte: usadas.length ? usadas.map((c) => `${c.arquivo} (${c.em})`).join(" + ") : null,
    ent: datas.length ? [datas[0]!, datas[datas.length - 1]!] : null,
  };
}

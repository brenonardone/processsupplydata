/**
 * Contagens de inventário (fichas da aba Controles > Contagem) no Resumo
 * Mensal e Anual, pela data da contagem (ficha sem data: o dia em que foi
 * criada). MESMAS regras do Dashboard geral das contagens (ivdCalcular, em
 * server/views/dashboard.html) -- ao mudar uma, mude a outra:
 *   - palete contado = contado lançado; divergente = contado ≠ BIHANDS;
 *     acuracidade = paletes sem divergência ÷ paletes contados;
 *   - diferença nos paletes = contado − BIHANDS só dos paletes contados
 *     (falta = soma das negativas, sobra = das positivas); picking e granel
 *     não têm saldo no BIHANDS: entram nas unidades contadas, nunca na
 *     diferença;
 *   - posição completa = picking, granel e todos os paletes lançados;
 *   - tempo = término − início da ficha (passa da meia-noite: +24h).
 * Os dados vêm brutos de dadosDashboardContagens (o mesmo do dashboard).
 */
import { dadosDashboardContagens } from "./inventarioDashboard.js";
import { primeiroNome } from "../nomes.js";

export type DadosContagens = Awaited<ReturnType<typeof dadosDashboardContagens>>;
interface Item { contagem_id: number; posicao: string; codigo: string | null; tipo: string; sistema: number | null; contado: number | null }

const SEM = "Sem conferente", DIF_MIN = 1e-9;

function minutos(ini: string | null, fim: string | null) {
  if (!ini || !fim) return null;
  const m = (t: string) => { const [h, mi] = t.split(":").map(Number); return h! * 60 + mi!; };
  let d = m(fim) - m(ini);
  if (d < 0) d += 1440;
  return d;
}

const novo = () => ({ paletes: 0, paletes_contados: 0, paletes_divergentes: 0, bihands: 0, contado_paletes: 0, falta: 0, sobra: 0, unidades: 0 });
type Acum = ReturnType<typeof novo>;
function somaPalete(a: Acum, it: Item) {
  a.paletes++;
  if (it.contado === null) return;
  a.paletes_contados++;
  const dif = it.contado - (it.sistema ?? 0);
  a.bihands += it.sistema ?? 0; a.contado_paletes += it.contado;
  if (Math.abs(dif) > DIF_MIN) { a.paletes_divergentes++; if (dif < 0) a.falta -= dif; else a.sobra += dif; }
}
const fechar = <T extends Acum>(a: T) => ({
  ...a, dif_paletes: a.contado_paletes - a.bihands,
  acuracidade: a.paletes_contados ? (a.paletes_contados - a.paletes_divergentes) / a.paletes_contados : null,
});

/** As contas das fichas com data em [de, ate) ("AAAA-MM-DD"). */
export function calcularContagens(raw: DadosContagens, de: string, ate: string) {
  const cabs = raw.contagens.filter((c) => c.data >= de && c.data < ate);
  const ids = new Set(cabs.map((c) => c.id));
  const cols = raw.itens.c;
  const porC = new Map<number, Item[]>();
  for (const a of raw.itens.r) {
    if (!ids.has(a[0] as number)) continue;
    const it = Object.fromEntries(cols.map((n, i) => [n, a[i]])) as unknown as Item;
    porC.set(it.contagem_id, [...(porC.get(it.contagem_id) ?? []), it]);
  }
  const rotulo = (n: string) => (n === SEM ? SEM : raw.nomes[n] ?? primeiroNome(n));
  const total = novo();
  let posicoes = 0, completas = 0, picking = 0, granel = 0, minTotal = 0, comTempo = 0;
  const dias = new Map<string, { ok: number; div: number }>();
  const conf = new Map<string, Acum & { conferente: string; fichas: number; minutos: number }>();
  const prod = new Map<string, Acum & { codigo: string }>();
  const fichas = [];
  for (const c of cabs) {
    const doC = porC.get(c.id) ?? [];
    const nome = String(c.conferente ?? "").trim() || SEM;
    const min = minutos(c.hora_inicio, c.hora_termino);
    if (min !== null) { minTotal += min; comTempo++; }
    const dia = dias.get(c.data) ?? { ok: 0, div: 0 }; dias.set(c.data, dia);
    const cf = conf.get(nome) ?? { ...novo(), conferente: nome, fichas: 0, minutos: 0 }; conf.set(nome, cf);
    cf.fichas++; if (min !== null) cf.minutos += min;
    const daC = novo();
    for (const p of [...new Set(doC.map((i) => i.posicao))]) {
      const doP = doC.filter((i) => i.posicao === p);
      posicoes++;
      if (doP.every((i) => i.contado !== null)) completas++;
      const cod = String(doP[0]!.codigo ?? "—");
      const pr = prod.get(cod) ?? { ...novo(), codigo: cod }; prod.set(cod, pr);
      for (const it of doP) {
        if (it.contado !== null) { total.unidades += it.contado; daC.unidades += it.contado; cf.unidades += it.contado; pr.unidades += it.contado; }
        if (it.tipo === "PICKING") { if (it.contado !== null) picking += it.contado; continue; }
        if (it.tipo === "GRANEL") { if (it.contado !== null) granel += it.contado; continue; }
        [total, daC, cf, pr].forEach((a) => somaPalete(a, it));
        if (it.contado === null) continue;
        if (Math.abs(it.contado - (it.sistema ?? 0)) > DIF_MIN) dia.div++; else dia.ok++;
      }
    }
    const r = fechar(daC);
    fichas.push({
      id: c.id, titulo: c.titulo, data: c.data, status: c.status, conferente: nome === SEM ? null : rotulo(nome), minutos: min,
      paletes: r.paletes, paletes_contados: r.paletes_contados, paletes_divergentes: r.paletes_divergentes, acuracidade: r.acuracidade,
      dif_paletes: r.paletes_contados ? r.dif_paletes : null,
    });
  }
  const t = fechar(total);
  return {
    resumo: {
      fichas: cabs.length, finalizadas: cabs.filter((c) => c.status === "finalizada").length, abertas: cabs.filter((c) => c.status !== "finalizada").length,
      posicoes, posicoes_completas: completas, paletes: t.paletes, paletes_contados: t.paletes_contados, paletes_divergentes: t.paletes_divergentes,
      acuracidade: t.acuracidade, dif_paletes: t.dif_paletes, falta: t.falta, sobra: t.sobra, unidades: t.unidades, picking, granel,
      conferentes: [...conf.keys()].filter((k) => k !== SEM).length, minutos: minTotal, fichas_com_tempo: comTempo,
    },
    por_dia: dias,
    // ficha sem conferente não vira linha "Sem conferente" (igual ao dashboard; segue nos totais)
    conferentes: [...conf.values()].filter((c) => c.conferente !== SEM).map((c) => {
      const f = fechar(c);
      return { nome: rotulo(c.conferente), fichas: c.fichas, paletes_contados: f.paletes_contados, paletes_divergentes: f.paletes_divergentes,
        acuracidade: f.acuracidade, unidades: f.unidades, minutos: c.minutos };
    }).sort((a, b) => b.paletes_contados - a.paletes_contados || a.nome.localeCompare(b.nome, "pt-BR")),
    produtos: [...prod.values()].map((p) => {
      const f = fechar(p);
      return { codigo: p.codigo, descricao: raw.produtos[p.codigo] ?? "", paletes_contados: f.paletes_contados, paletes_divergentes: f.paletes_divergentes,
        dif_paletes: f.paletes_contados ? f.dif_paletes : 0 };
    }).sort((a, b) => Math.abs(b.dif_paletes) - Math.abs(a.dif_paletes) || b.paletes_divergentes - a.paletes_divergentes || b.paletes_contados - a.paletes_contados),
    fichas: fichas.sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id),
  };
}

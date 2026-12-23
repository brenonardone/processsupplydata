/** Aba Telemetria: um HTML único (abre sem o app) a partir da fonte escolhida:
 * Resumo do mês, áreas do Controle Geral ou Ritmo Operacional por período. */
import { mesValido, periodosResumo } from "../kpis/resumo";
import { quando } from "../kpis/texto";
import { AREAS_CG, AREAS_RITMO, MAX_DIAS_RITMO, buildTelemetriaAreas, buildTelemetriaRitmo, ultimaFotoArmazenagem } from "./telemetriaCapitulos";
import { buildTelemetriaHtml } from "./telemetriaHtml";

const hoje = () => quando().slice(0, 10);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export async function opcoesTelemetria() {
  return {
    meses: periodosResumo().anos.flatMap((a) => a.meses).map((m) => ({ id: `${m.ano}-${String(m.mes).padStart(2, "0")}`, ano: m.ano, mes: m.mes, parcial: m.parcial })),
    areas: AREAS_CG, ritmo: AREAS_RITMO, maxDiasRitmo: MAX_DIAS_RITMO, hoje: hoje(),
    ultimaFotoArmazenagem: (await ultimaFotoArmazenagem())?.data ?? null, // a armazenagem usa sempre a última foto, não o mês
  };
}

export async function gerarTelemetria(q: URLSearchParams, falha: (status: number, msg: string) => never): Promise<{ html: string; arquivo: string }> {
  const fonte = q.get("fonte"), pedidas = (q.get("areas") ?? "").split(",");
  const lista = (validas: readonly { id: string }[]) => validas.map((a) => a.id).filter((id) => pedidas.includes(id));
  if (fonte === "ritmo") {
    const de = q.get("de") ?? "", ate = q.get("ate") ?? "", ids = lista(AREAS_RITMO);
    if (!ISO.test(de) || !ISO.test(ate) || de > ate) falha(400, "Período inválido: informe as datas De e Até.");
    if (ate > hoje()) falha(400, "A data final não pode ser depois de hoje.");
    if (Math.round((Date.parse(ate) - Date.parse(de)) / 86400000) + 1 > MAX_DIAS_RITMO) falha(400, `Período máximo de ${MAX_DIAS_RITMO} dias.`);
    if (!ids.length) falha(400, "Escolha pelo menos uma área do Ritmo.");
    return buildTelemetriaRitmo(ids, de, ate);
  }
  if (fonte !== "resumo" && fonte !== "areas") falha(400, "Fonte inválida (resumo, areas ou ritmo).");
  const s = q.get("mes") ?? "", m = { ano: Number(s.slice(0, 4)), mes: Number(s.slice(5, 7)) }, ids = lista(AREAS_CG);
  const soArmazenagem = fonte === "areas" && ids.length === 1 && ids[0] === "armazenagem"; // última foto: o mês é opcional
  if (fonte === "areas" && !ids.length) falha(400, "Escolha pelo menos uma área.");
  if (!mesValido(m) && !(soArmazenagem && !s)) falha(400, "Escolha um mês do histórico.");
  return fonte === "resumo" ? buildTelemetriaHtml(m) : buildTelemetriaAreas(ids, mesValido(m) ? m : null);
}

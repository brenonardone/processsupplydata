/** Aba Telemetria: escolhe a fonte (Resumo, Controle Geral por áreas
 * ou Ritmo Operacional por período), o que entra e o período, e gera a
 * telemetria — um HTML único que abre sem sistema (src/exportar/telemetria.ts). */
import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";

type Fonte = "resumo" | "areas" | "ritmo";
interface Opcoes {
  meses: { id: string; ano: number; mes: number; parcial: boolean }[];
  areas: { id: string; nome: string }[];
  ritmo: { id: string; nome: string }[];
  maxDiasRitmo: number;
  hoje: string;
  ultimaFotoArmazenagem: string | null;
}

const MES_LONGO = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const FONTES: { id: Fonte; titulo: string; desc: string }[] = [
  { id: "resumo", titulo: "Resumo", desc: "O mês inteiro em 7 capítulos: Ignição, Trajetória, Pulso, Canais, Tripulação, Alcance e Retorno." },
  { id: "areas", titulo: "Controle Geral", desc: "Só as áreas que você marcar, de um mês. Cada área vira um capítulo — de uma só (ex.: Armazenagem) até todas." },
  { id: "ritmo", titulo: "Ritmo Operacional", desc: "Um intervalo de datas: total, média por dia, melhor dia e o ritmo diário de cada área." },
];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const br = (s: string) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : "");
const nomeMesId = (id: string, parcial?: boolean) => `${MES_LONGO[Number(id.slice(5, 7)) - 1]} de ${id.slice(0, 4)}${parcial ? " (em andamento)" : ""}`;
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00`) - Date.parse(`${de}T12:00:00`)) / 86400000) + 1;

function Check() {
  return (
    <span className="aba-check" aria-hidden="true">
      <svg viewBox="0 0 16 16" width="12" height="12"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

export default function Telemetria() {
  const [op, setOp] = useState<Opcoes | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [fonte, setFonte] = useState<Fonte>("areas");
  const [mes, setMes] = useState<string | null>(null);
  const [areas, setAreas] = useState<Set<string>>(new Set(["armazenagem"]));
  const [ritmo, setRitmo] = useState<Set<string>>(new Set());
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    api.get<Opcoes>("/telemetria/opcoes").then((o) => {
      setOp(o);
      setRitmo(new Set(o.ritmo.map((a) => a.id)));
      // Ritmo começa no mês corrente até hoje.
      setDe(`${o.hoje.slice(0, 8)}01`);
      setAte(o.hoje);
    }).catch(() => setErro("Não foi possível carregar as opções da telemetria."));
  }, []);

  // Mês padrão: o último fechado (o em andamento sai como parcial).
  const mesAtual = mes ?? (op ? ([...op.meses].reverse().find((m) => !m.parcial) ?? op.meses[op.meses.length - 1])?.id ?? null : null);
  const mesInfo = op?.meses.find((m) => m.id === mesAtual);
  // Armazenagem é foto do momento (não acumula por mês): sempre a última foto; sozinha, nem pede mês.
  const soArmazenagem = fonte === "areas" && areas.size === 1 && areas.has("armazenagem");
  const fotoBR = op?.ultimaFotoArmazenagem ? br(op.ultimaFotoArmazenagem) : null;

  const validacao = useMemo(() => {
    if (!op) return "Carregando…";
    if (fonte !== "ritmo" && !mesAtual && !soArmazenagem) return "Nenhum mês no histórico ainda.";
    if (fonte === "areas" && !areas.size) return "Marque pelo menos uma área.";
    if (fonte === "ritmo") {
      if (!de || !ate || de > ate) return "Informe o período (De até Até).";
      if (ate > op.hoje) return "A data final não pode ser depois de hoje.";
      if (diasEntre(de, ate) > op.maxDiasRitmo) return `Período máximo de ${op.maxDiasRitmo} dias.`;
      if (!ritmo.size) return "Marque pelo menos uma área do Ritmo.";
    }
    return null;
  }, [op, fonte, mesAtual, soArmazenagem, areas, ritmo, de, ate]);

  const url = useMemo(() => {
    if (validacao || !op) return "";
    const q = new URLSearchParams({ fonte });
    if (fonte === "resumo" || (fonte === "areas" && !soArmazenagem)) q.set("mes", mesAtual!);
    if (fonte === "areas") q.set("areas", op.areas.filter((a) => areas.has(a.id)).map((a) => a.id).join(","));
    if (fonte === "ritmo") { q.set("areas", op.ritmo.filter((a) => ritmo.has(a.id)).map((a) => a.id).join(",")); q.set("de", de); q.set("ate", ate); }
    return `/api/telemetria?${q.toString()}`;
  }, [validacao, op, fonte, mesAtual, soArmazenagem, areas, ritmo, de, ate]);

  const resumo = useMemo(() => {
    if (!op || validacao) return null;
    if (fonte === "resumo") return { titulo: `Resumo · ${nomeMesId(mesAtual!, mesInfo?.parcial)}`, caps: 7 };
    if (soArmazenagem) return { titulo: `Armazenagem · ${fotoBR ? `última foto ${fotoBR}` : "sem foto ainda"}`, caps: 3 };
    if (fonte === "areas") {
      const nomes = op.areas.filter((a) => areas.has(a.id)).map((a) => a.nome);
      const caps = nomes.length + (areas.has("expedicao") ? 1 : 0) + 2;
      return { titulo: `${nomes.length === op.areas.length ? "Controle Geral (todas as áreas)" : nomes.join(" + ")} · ${nomeMesId(mesAtual!, mesInfo?.parcial)}`, caps };
    }
    const nomes = op.ritmo.filter((a) => ritmo.has(a.id)).map((a) => a.nome);
    return { titulo: `Ritmo Operacional · ${nomes.join(", ")} · ${br(de)} a ${br(ate)} (${diasEntre(de, ate)} dias)`, caps: nomes.length + 2 };
  }, [op, validacao, fonte, mesAtual, mesInfo, soArmazenagem, fotoBR, areas, ritmo, de, ate]);

  function alternar(set: Set<string>, id: string, aplicar: (s: Set<string>) => void) {
    const n = new Set(set);
    if (n.has(id)) n.delete(id); else n.add(id);
    aplicar(n);
  }

  function atalho(tipo: "mes" | "anterior" | "7" | "30") {
    if (!op) return;
    const hoje = new Date(`${op.hoje}T12:00:00`);
    if (tipo === "mes") { setDe(`${op.hoje.slice(0, 8)}01`); setAte(op.hoje); return; }
    if (tipo === "anterior") {
      const ini = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1), fim = new Date(hoje.getFullYear(), hoje.getMonth(), 0);
      setDe(iso(ini)); setAte(iso(fim)); return;
    }
    const n = Number(tipo), ini = new Date(hoje); ini.setDate(ini.getDate() - (n - 1));
    setDe(iso(ini)); setAte(op.hoje);
  }

  async function baixar() {
    if (!url) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`${url}&baixar=1`, { credentials: "include" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Erro ${res.status} ao gerar a telemetria.`);
      }
      const obj = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = obj;
      a.download = (res.headers.get("Content-Disposition") ?? "").match(/filename="([^"]+)"/)?.[1] ?? "telemetria.html";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(obj);
      setMsg({ type: "ok", text: `Arquivo gerado: ${a.download}` });
    } catch (err) {
      setMsg({ type: "error", text: err instanceof Error ? err.message : "Falha ao gerar a telemetria." });
    } finally {
      setBusy(false);
    }
  }

  if (erro) return <div className="error-box">{erro}</div>;

  return (
    <div className="tl">
      <header className="tl-head">
        <h1>Telemetria</h1>
        <p>Gere a telemetria animada (missão espacial: ignição, capítulos e pouso) de qualquer parte do BI. Arquivo único: abre sem sistema e sem internet. Leva os dados da operação: não publique em link aberto.</p>
      </header>

      <section className="tl-passo" aria-labelledby="tl-p1">
        <h2 id="tl-p1"><span>1</span>Fonte</h2>
        <div className="tl-fontes" role="radiogroup" aria-label="Fonte da telemetria">
          {FONTES.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={fonte === f.id} className={`tl-fonte${fonte === f.id ? " on" : ""}`} onClick={() => { setFonte(f.id); setMsg(null); }}>
              <b>{f.titulo}</b><span>{f.desc}</span>
            </button>
          ))}
        </div>
      </section>

      {fonte !== "resumo" && op && (
        <section className="tl-passo" aria-labelledby="tl-p2">
          <h2 id="tl-p2"><span>2</span>{fonte === "areas" ? "Áreas do Controle Geral" : "Áreas do Ritmo Operacional"}</h2>
          <div className="export-actions">
            <button type="button" className="link-btn" onClick={() => (fonte === "areas" ? setAreas(new Set(op.areas.map((a) => a.id))) : setRitmo(new Set(op.ritmo.map((a) => a.id))))}>Marcar todas</button>
            <span aria-hidden="true">·</span>
            <button type="button" className="link-btn" onClick={() => (fonte === "areas" ? setAreas(new Set()) : setRitmo(new Set()))}>Limpar</button>
          </div>
          <div className="aba-chips" role="group" aria-label="Áreas">
            {(fonte === "areas" ? op.areas : op.ritmo).map((a) => {
              const set = fonte === "areas" ? areas : ritmo, on = set.has(a.id);
              return (
                <button key={a.id} type="button" role="checkbox" aria-checked={on} className={`aba-chip${on ? " on" : ""}`}
                  onClick={() => alternar(set, a.id, fonte === "areas" ? setAreas : setRitmo)}>
                  <Check />{a.nome}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {op && (
        <section className="tl-passo" aria-labelledby="tl-p3">
          <h2 id="tl-p3"><span>{fonte === "resumo" ? 2 : 3}</span>Período</h2>
          {fonte === "ritmo" ? (
            <div className="tl-datas">
              <label>De <input type="date" value={de} max={op.hoje} onChange={(e) => setDe(e.target.value)} /></label>
              <label>Até <input type="date" value={ate} max={op.hoje} onChange={(e) => setAte(e.target.value)} /></label>
              <div className="tl-atalhos">
                <button type="button" className="btn" onClick={() => atalho("mes")}>Mês atual</button>
                <button type="button" className="btn" onClick={() => atalho("anterior")}>Mês passado</button>
                <button type="button" className="btn" onClick={() => atalho("7")}>Últimos 7 dias</button>
                <button type="button" className="btn" onClick={() => atalho("30")}>Últimos 30 dias</button>
              </div>
            </div>
          ) : soArmazenagem ? (
            <p className="tl-nota">A armazenagem não acumula por mês — cada envio da planilha substitui o estoque. A telemetria usa a <b>última foto</b>{fotoBR ? ` (${fotoBR})` : " (nenhuma planilha enviada ainda)"}, então não precisa escolher mês.</p>
          ) : (
            <div className="aba-chips" role="radiogroup" aria-label="Mês">
              {op.meses.map((m) => {
                const on = m.id === mesAtual;
                return (
                  <button key={m.id} type="button" role="radio" aria-checked={on} className={`aba-chip${on ? " on" : ""}`} onClick={() => setMes(m.id)}>
                    <Check />{nomeMesId(m.id, m.parcial)}
                  </button>
                );
              })}
            </div>
          )}
          {fonte === "areas" && !soArmazenagem && areas.has("armazenagem") && (
            <p className="tl-nota">Armazenagem usa a <b>última foto</b>{fotoBR ? ` (${fotoBR})` : ""}, não o mês: a planilha substitui o estoque a cada envio. As demais áreas usam o mês escolhido.</p>
          )}
        </section>
      )}

      <section className="tl-gerar" aria-live="polite">
        <div>
          <span className="tl-rotulo">Vai gerar</span>
          <b>{resumo ? `Telemetria · ${resumo.titulo}` : validacao}</b>
          {resumo && <small>{resumo.caps} capítulos · Ignição → {fonte === "resumo" ? "Retorno" : "Pouso"}</small>}
        </div>
        <div className="tl-botoes">
          <a className="btn" href={url || undefined} target="_blank" rel="noopener" aria-disabled={!url} onClick={(e) => { if (!url) e.preventDefault(); }}>Abrir</a>
          <button type="button" className="btn btn-primary" disabled={!url || busy} onClick={baixar}>{busy ? "Gerando…" : "Baixar telemetria"}</button>
        </div>
      </section>
      {msg && <p className={`export-msg ${msg.type}`}>{msg.text}</p>}
    </div>
  );
}

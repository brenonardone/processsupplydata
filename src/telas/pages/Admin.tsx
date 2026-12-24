import { useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import type { UploadKind } from "../../ingest/registry";
import { MANUAL_ENTRY_COLUMNS } from "../lib/manualEntryColumns";
import { EditableGrid, type GridRow } from "../components/EditableGrid";

interface UploadKindInfo {
  kind: UploadKind;
  label: string;
  hint: string;
  replace: boolean;
}

export default function Admin() {
  const [tab, setTab] = useState<"users" | "uploads" | "manual" | "export" | "config">("manual");
  return (
    <div>
      <h1>Administração</h1>
      <nav className="tabs">
        <button className={tab === "uploads" ? "active" : ""} onClick={() => setTab("uploads")}>
          Histórico de envios
        </button>
        <button className={tab === "manual" ? "active" : ""} onClick={() => setTab("manual")}>
          Preenchimento manual
        </button>
        <button className={tab === "export" ? "active" : ""} onClick={() => setTab("export")}>
          Exportar dados
        </button>
        <button className={tab === "config" ? "active" : ""} onClick={() => setTab("config")}>
          Configurações
        </button>
        <button className={tab === "users" ? "active" : ""} onClick={() => setTab("users")}>
          Usuários
        </button>
      </nav>
      {tab === "uploads" && <HistoricoPanel />}
      {tab === "manual" && <ManualEntryPanel />}
      {tab === "export" && <ExportPanel />}
      {tab === "config" && <ConfigPanel />}
      {tab === "users" && <UsersPanel />}
    </div>
  );
}

interface ExportKindInfo {
  kind: UploadKind;
  label: string;
  hasDate: boolean;
}

function ExportPanel() {
  const [kinds, setKinds] = useState<ExportKindInfo[]>([]);
  const [kind, setKind] = useState<UploadKind | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    api.get<{ kinds: ExportKindInfo[] }>("/uploads/export-kinds").then((r) => {
      setKinds(r.kinds);
      if (r.kinds[0]) setKind(r.kinds[0].kind);
    });
  }, []);

  const current = kinds.find((k) => k.kind === kind);

  async function onExport() {
    if (!kind) return;
    setBusy(true);
    setMessage(null);
    try {
      const params = new URLSearchParams();
      if (current?.hasDate && from) params.set("from", from);
      if (current?.hasDate && to) params.set("to", to);
      const qs = params.toString();
      const res = await fetch(`/api/uploads/${kind}/export${qs ? `?${qs}` : ""}`, { credentials: "include" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Erro ${res.status} ao exportar.`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${kind}${current?.hasDate && (from || to) ? `_${from || "inicio"}_a_${to || "fim"}` : ""}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMessage({ type: "ok", text: "Planilha gerada com sucesso." });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Falha ao exportar." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <p className="muted">
        Escolha o tipo de dado e, se fizer sentido pra ele, um período — gera um Excel com os dados já tratados
        exatamente como estão guardados neste navegador.
      </p>
      <div className="form-row">
        <div className="field">
          <label>Tipo de dado</label>
          <select value={kind} onChange={(e) => setKind(e.target.value as UploadKind)}>
            {kinds.map((k) => (
              <option key={k.kind} value={k.kind}>{k.label}</option>
            ))}
          </select>
        </div>
        {current?.hasDate && (
          <>
            <div className="field">
              <label>De</label>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="field">
              <label>Até</label>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </>
        )}
        <button className="btn btn-primary" disabled={busy || !kind} onClick={onExport}>
          {busy ? "Gerando…" : "Exportar Excel"}
        </button>
      </div>
      {!current?.hasDate && kind && (
        <p className="muted">Este tipo não tem coluna de data para filtrar — a exportação sempre traz tudo.</p>
      )}
      {message && (
        <div
          className="error-box"
          style={message.type === "ok" ? { background: "color-mix(in srgb, var(--good) 12%, transparent)", borderColor: "var(--good)", color: "var(--good)" } : undefined}
        >
          {message.text}
        </div>
      )}
      <hr style={{ margin: "24px 0", border: "none", borderTop: "1px solid var(--line)" }} />
      <ExportHtmlSection />
    </div>
  );
}

/** Gera um HTML estático (dados atuais já embutidos, funciona offline sem
 * login) das páginas do dashboard -- pra guardar uma foto do momento ou
 * mandar pra alguém sem acesso ao sistema. Diferente da exportação de
 * Excel acima (1 tipo de dado por vez): aqui é a página, pronta pra abrir
 * no navegador, com as abas que o usuário escolher (todas, algumas ou uma
 * só) -- um cartão por página, cada aba um "chip" marcável. */
type Aba = { id: string; label: string };
type PaginaExport = "controle_geral" | "ritmo" | "resumo";

const PAGINAS: { id: PaginaExport; titulo: string; descricao: string; rota: string; unidade?: [string, string] }[] = [
  {
    id: "controle_geral",
    titulo: "Controle Geral",
    descricao: "Indicadores de todas as áreas. Armazenagem e Estoque Marketing levam os mapas completos.",
    rota: "controle-geral.html",
  },
  {
    id: "ritmo",
    titulo: "Ritmo Operacional",
    descricao: "Evolução diária de conferência, expedição, recebimento, devolução e movimentação.",
    rota: "ritmo-operacional.html",
  },
  {
    id: "resumo",
    titulo: "Resumo",
    descricao: "Painéis de cada mês para a diretoria (visão geral + 8 áreas) e a visão do ano, com apresentação e impressão. Escolha os meses.",
    rota: "resumo-mensal.html",
    unidade: ["período", "períodos"],
  },
];

function ExportHtmlSection() {
  const [abas, setAbas] = useState<Record<PaginaExport, Aba[]>>({ controle_geral: [], ritmo: [], resumo: [] });

  useEffect(() => {
    api.get<Record<PaginaExport, Aba[]>>("/export/abas").then(setAbas);
  }, []);

  return (
    <div>
      <h3 style={{ marginTop: 0 }}>HTML das páginas (offline)</h3>
      <p className="muted" style={{ maxWidth: 760 }}>
        Gera um arquivo .html com os dados atuais já embutidos — abre em qualquer navegador, sem o app. Escolha as abas de cada página: todas, algumas ou só uma.
      </p>
      <div className="export-grid">
        {PAGINAS.map((p) => (
          <ExportCard key={p.id} pagina={p} abas={abas[p.id]} />
        ))}
      </div>
      <p className="muted" style={{ marginTop: 12 }}>
        As buscas, a contagem, os painéis 3D e o Marketing App não entram no arquivo: dependem do app aberto. Links públicos não existem aqui porque precisam de um servidor; para compartilhar, envie o arquivo gerado.
      </p>
    </div>
  );
}

function ExportCard({ pagina, abas }: { pagina: (typeof PAGINAS)[number]; abas: Aba[] }) {
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  // Começa com todas marcadas assim que a lista chega do servidor.
  useEffect(() => {
    setMarcadas(new Set(abas.map((a) => a.id)));
  }, [abas]);

  const todas = abas.length > 0 && marcadas.size === abas.length;

  function alternar(id: string) {
    setMarcadas((prev) => {
      const nova = new Set(prev);
      if (nova.has(id)) nova.delete(id);
      else nova.add(id);
      return nova;
    });
  }

  async function onExport() {
    setBusy(true);
    setMessage(null);
    try {
      // Só manda a lista quando é um recorte -- todas marcadas = página completa.
      const query = todas ? "" : `?abas=${encodeURIComponent(abas.filter((a) => marcadas.has(a.id)).map((a) => a.id).join(","))}`;
      const res = await fetch(`/api/export/${pagina.rota}${query}`, { credentials: "include" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Erro ${res.status} ao gerar o HTML.`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const match = (res.headers.get("Content-Disposition") ?? "").match(/filename="([^"]+)"/);
      a.download = match?.[1] ?? pagina.rota;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMessage({ type: "ok", text: `Arquivo gerado: ${a.download}` });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Falha ao gerar o HTML." });
    } finally {
      setBusy(false);
    }
  }

  const rotuloBotao = busy
    ? "Gerando…"
    : todas
      ? `Exportar ${pagina.titulo} completo`
      : `Exportar ${marcadas.size} ${marcadas.size === 1 ? (pagina.unidade?.[0] ?? "aba") : (pagina.unidade?.[1] ?? "abas")}`;

  return (
    <section className="export-card">
      <header className="export-card-head">
        <div>
          <h4>{pagina.titulo}</h4>
          <p>{pagina.descricao}</p>
        </div>
        <span className={`export-count${marcadas.size === 0 ? " zero" : ""}`}>
          {marcadas.size}/{abas.length}
        </span>
      </header>

      <div className="export-actions">
        <button type="button" className="link-btn" onClick={() => setMarcadas(new Set(abas.map((a) => a.id)))} disabled={todas}>
          Marcar todas
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" className="link-btn" onClick={() => setMarcadas(new Set())} disabled={marcadas.size === 0}>
          Limpar
        </button>
      </div>

      <div className="aba-chips" role="group" aria-label={`${pagina.unidade ? "Períodos" : "Abas"} do ${pagina.titulo}`}>
        {abas.map((a) => {
          const on = marcadas.has(a.id);
          return (
            <button
              key={a.id}
              type="button"
              role="checkbox"
              aria-checked={on}
              className={`aba-chip${on ? " on" : ""}`}
              onClick={() => alternar(a.id)}
            >
              <span className="aba-check" aria-hidden="true">
                <svg viewBox="0 0 16 16" width="12" height="12"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
              {a.label}
            </button>
          );
        })}
      </div>

      <button className="btn btn-primary export-go" disabled={busy || marcadas.size === 0} onClick={onExport}>
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 2v8m0 0L4.5 6.5M8 10l3.5-3.5M2.5 13.5h11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {rotuloBotao}
      </button>
      {marcadas.size === 0 && <p className="export-hint">Marque pelo menos {pagina.unidade ? `um ${pagina.unidade[0]}` : "uma aba"}.</p>}
      {message && <p className={`export-msg ${message.type}`}>{message.text}</p>}
    </section>
  );
}

interface UploadLog {
  id: number; kind: string; original_filename: string; rows_inserted: number; status: "ok" | "error";
  error_message: string | null; uploaded_at: string; uploaded_by_name: string | null;
}

const dataHoraBR = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Envios feitos neste navegador, com os que falharam e o motivo. */
function HistoricoPanel() {
  const [kinds, setKinds] = useState<UploadKindInfo[]>([]);
  const [logs, setLogs] = useState<UploadLog[]>([]);
  useEffect(() => {
    api.get<{ kinds: UploadKindInfo[] }>("/uploads/kinds").then((r) => setKinds(r.kinds));
    api.get<{ uploads: UploadLog[] }>("/uploads").then((r) => setLogs(r.uploads));
  }, []);
  return (
    <div>
      <p className="muted">As planilhas são enviadas em <a href="./index.html#uploads" target="_top">Uploads</a>. Aqui ficam os últimos 100 envios.</p>
      {logs.length === 0 ? <div className="empty-state">Nenhuma planilha enviada ainda.</div> : (
        <div className="grid-scroll">
          <table className="rank">
            <thead><tr><th>Quando</th><th>Tipo</th><th>Arquivo</th><th>Linhas</th><th>Situação</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td>{dataHoraBR(l.uploaded_at)}</td>
                  <td>{kinds.find((k) => k.kind === l.kind)?.label ?? l.kind}</td>
                  <td>{l.original_filename}</td>
                  <td>{l.rows_inserted.toLocaleString("pt-BR")}</td>
                  <td>{l.status === "ok" ? "Carregada" : <span style={{ color: "var(--crit)" }}>Falhou: {l.error_message}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Expedição não tem nenhuma coluna 100% confiável pra inferir B2B/B2C
 * automaticamente (ver investigação da coluna "Tipo OS") -- em vez de uma
 * coluna "Canal" editável linha a linha (arriscado), o usuário escolhe a
 * ÁREA (B2B ou B2C) antes de preencher, e ela é aplicada a todas as linhas
 * daquele envio. */
const KINDS_WITH_CHANNEL = new Set<UploadKind>(["expedicao_pedidos", "expedicao_itens"]);

function ManualEntryPanel() {
  const [kinds, setKinds] = useState<UploadKindInfo[]>([]);
  const [kind, setKind] = useState<UploadKind>("avarias");
  const [channel, setChannel] = useState<"B2B" | "B2C">("B2B");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [gridKey, setGridKey] = useState(0);

  useEffect(() => {
    api.get<{ kinds: UploadKindInfo[] }>("/uploads/kinds").then((r) => setKinds(r.kinds));
  }, []);

  const current = kinds.find((k) => k.kind === kind);
  const columns = MANUAL_ENTRY_COLUMNS[kind];
  const usaCanal = KINDS_WITH_CHANNEL.has(kind);

  async function onSubmit(rows: GridRow[]) {
    setBusy(true);
    setMessage(null);
    try {
      const payload = usaCanal ? rows.map((r) => ({ ...r, CANAL: channel })) : rows;
      const r = await api.post<{ ok: boolean; rowsInserted: number }>(`/uploads/manual/${kind}`, { rows: payload });
      setMessage({ type: "ok", text: `${r.rowsInserted} linha(s) enviada(s) com sucesso.` });
      setGridKey((k) => k + 1);
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Falha ao enviar os dados." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <p className="muted">
        Preencha as células digitando ou colando (Ctrl+V) um bloco copiado do Excel — as mesmas colunas e
        regras de tratamento do upload de planilha se aplicam aqui.
      </p>
      <div className="form-row">
        <div className="field">
          <label>Tipo de dado</label>
          <select value={kind} onChange={(e) => { setKind(e.target.value as UploadKind); setMessage(null); setGridKey((k) => k + 1); }}>
            {kinds.map((k) => (
              <option key={k.kind} value={k.kind}>{k.label}</option>
            ))}
          </select>
        </div>
      </div>
      {usaCanal && (
        <nav className="tabs">
          <button className={channel === "B2B" ? "active" : ""} onClick={() => { setChannel("B2B"); setMessage(null); setGridKey((k) => k + 1); }}>
            Área B2B
          </button>
          <button className={channel === "B2C" ? "active" : ""} onClick={() => { setChannel("B2C"); setMessage(null); setGridKey((k) => k + 1); }}>
            Área B2C
          </button>
        </nav>
      )}
      {current && !current.replace && (
        <p className="muted"><strong>Cumulativo:</strong> este tipo de dado soma ao histórico. O que já existe e reaparece no envio é atualizado, o que é novo entra, e o resto (os registros antigos) fica como está — não precisa reenviar tudo.</p>
      )}
      {message && (
        <div
          className="error-box"
          style={message.type === "ok" ? { background: "color-mix(in srgb, var(--good) 12%, transparent)", borderColor: "var(--good)", color: "var(--good)" } : undefined}
        >
          {message.text}
        </div>
      )}
      <EditableGrid key={gridKey} columns={columns} onSubmit={onSubmit} busy={busy} />

      <h2 className="section-title">Linhas já enviadas</h2>
      <SentRowsBrowser kind={kind} channel={usaCanal ? channel : undefined} reloadToken={gridKey} />
    </div>
  );
}

interface SentRow {
  id: number;
  [key: string]: unknown;
}

/** Lista as linhas já gravadas do tipo/canal selecionado, pra apagar
 * seletivamente em vez de zerar a tabela inteira (pedido explícito: "quero
 * escolher os dados que enviei para apagar"). */
function SentRowsBrowser({ kind, channel, reloadToken }: { kind: UploadKind; channel?: "B2B" | "B2C"; reloadToken: number }) {
  const [rows, setRows] = useState<SentRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);

  async function reload() {
    setSelected(new Set());
    setError(null);
    try {
      const query = channel ? `?channel=${channel}` : "";
      const r = await api.get<{ rows: SentRow[]; total: number }>(`/uploads/${kind}/rows${query}`);
      setRows(r.rows);
      setTotal(r.total);
      setSupported(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setSupported(false);
      } else {
        setError(err instanceof ApiError ? err.message : "Falha ao carregar as linhas enviadas.");
      }
    }
  }

  useEffect(() => {
    setRows(null);
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, channel, reloadToken]);

  if (!supported) {
    return <p className="muted">Este tipo não tem visualização de linhas individuais.</p>;
  }
  if (error) {
    return <div className="error-box">{error}</div>;
  }
  if (!rows) {
    return <p className="muted">Carregando…</p>;
  }
  if (rows.length === 0) {
    return <div className="empty-state">Nenhuma linha enviada ainda.</div>;
  }

  const columns = Object.keys(rows[0]).filter((c) => c !== "upload_id" && c !== "created_at");
  const allSelected = selected.size > 0 && selected.size === rows.length;

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(rows!.map((r) => r.id)));
  }

  function toggleOne(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function onDeleteSelected() {
    if (selected.size === 0) return;
    if (!window.confirm(`Apagar ${selected.size} linha(s) selecionada(s)? Essa ação não pode ser desfeita.`)) return;
    setBusy(true);
    setError(null);
    try {
      await api.delete(`/uploads/${kind}/rows`, { ids: [...selected] });
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Falha ao apagar as linhas.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="grid-toolbar">
        <button type="button" className="btn btn-danger" disabled={busy || selected.size === 0} onClick={onDeleteSelected}>
          Apagar selecionadas ({selected.size})
        </button>
        <span className="muted">
          {total > rows.length ? `Mostrando as ${rows.length} mais recentes de ${total} no total.` : `${total} linha(s) no total.`}
        </span>
      </div>
      <div className="grid-scroll">
        <table className="edit-grid">
          <thead>
            <tr>
              <th><input type="checkbox" checked={allSelected} onChange={toggleAll} /></th>
              {columns.map((c) => <th key={c}>{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><input type="checkbox" checked={selected.has(r.id)} onChange={() => toggleOne(r.id)} /></td>
                {columns.map((c) => <td key={c}>{r[c] === null || r[c] === undefined ? "" : String(r[c])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Sem servidor não há contas nem senhas: só o nome que assina as contagens. */
function UsersPanel() {
  const [nome, setNome] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { api.get<{ nome_usuario: string }>("/config").then((c) => setNome(c.nome_usuario)); }, []);
  return (
    <div>
      <form className="form-row" onSubmit={(e) => { e.preventDefault(); api.put("/config/empresa", { nome_usuario: nome }).then(() => setMsg("Nome salvo."), (x: Error) => setMsg(x.message)); }}>
        <div className="field"><label htmlFor="us-nome">Quem usa este aparelho</label><input id="us-nome" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></div>
        <button className="btn btn-primary" type="submit">Salvar nome</button>
      </form>
      {msg && <p className="muted" role="status">{msg}</p>}
      <p className="muted" style={{ maxWidth: 720 }}>
        O nome assina as contagens feitas aqui. Contas com senha, perfis de acesso e o chat entre pessoas não existem nesta versão:
        eles precisam de um servidor, e este app guarda tudo neste navegador (e no seu GitHub, se a sincronização estiver ligada).
      </p>
    </div>
  );
}

/** Configurações gerais -- hoje: data de corte do histórico. Só admin altera
 * (a rota já exige); salvar JÁ remove o que está antes da data. */
function ConfigPanel() {
  const [data, setData] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<{ data_inicio_historico: string | null }>("/config").then((c) => setData(c.data_inicio_historico ?? ""));
  }, []);

  async function salvar() {
    const rotulo = data ? `a partir de ${data.split("-").reverse().join("/")}` : "sem data de corte (tudo)";
    if (!window.confirm(`Aplicar o histórico ${rotulo}?\n\nRegistros datados antes disso serão REMOVIDOS agora e ignorados nos próximos envios. Para recuperar, é preciso reenviar as planilhas com a data de corte alterada.`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.put<{ total: number }>("/config/data-inicio", { data });
            setMsg({ type: "ok", text: `Histórico ${rotulo}. ${r.total ? `${r.total} registro(s) removido(s).` : "Nada a remover."}` });
    } catch (err) {
      setMsg({ type: "error", text: err instanceof ApiError ? err.message : "Falha ao salvar." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h3 style={{ marginTop: 0 }}>Início do histórico</h3>
      <p className="muted" style={{ maxWidth: 720 }}>
        O app ignora registros datados <strong>antes</strong> desta data (pedidos, itens, recebimento, devolução, avarias,
        movimentação, terceiros, inventário e condições ambientais). Vale para os próximos envios e, ao salvar, também remove o que já estava
        gravado antes da data. Estoque atual (Armazenagem, Marketing, ARM40) não é afetado. Deixe vazio para não cortar nada.
      </p>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <label className="muted">Dados a partir de <input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        <button className="btn btn-primary" disabled={busy} onClick={salvar}>{busy ? "Aplicando…" : "Salvar e aplicar"}</button>
      </div>
      {msg && <p className={`export-msg ${msg.type}`}>{msg.text}</p>}
    </div>
  );
}

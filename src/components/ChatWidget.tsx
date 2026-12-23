/** Chat interno 1:1 (balão flutuante no canto da tela, em todas as telas
 * logadas). Sem WebSocket: faz polling — total de não lidas a cada 15 s com o
 * chat fechado, lista de contatos a cada 8 s e conversa aberta a cada 4 s;
 * pausa enquanto a aba do navegador está em segundo plano. API em
 * server/routes/chat.ts. */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { api } from "../lib/api";

interface Ultima { id: number; texto: string; minha: boolean; criadaEm: string }
interface Contato { id: number; name: string; role: "admin" | "viewer"; naoLidas: number; ultima: Ultima | null }
interface Mensagem { id: number; minha: boolean; texto: string; criadaEm: string }

const MAX_TEXTO = 2000;

/** "2026-10-08 14:32:05" -> "14:32" (hoje) ou "08/10 14:32". Sem fuso: a hora vem do próprio servidor. */
function quando(criadaEm: string): string {
  const [dia, hora] = criadaEm.split(/[ T]/);
  const hhmm = (hora ?? "").slice(0, 5);
  const hoje = new Date();
  const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  if (dia === hojeIso) return hhmm;
  const [, mm, dd] = (dia ?? "").split("-");
  return `${dd}/${mm} ${hhmm}`;
}

const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

export function ChatWidget() {
  const [aberto, setAberto] = useState(false);
  const [contatos, setContatos] = useState<Contato[]>([]);
  const [naoLidas, setNaoLidas] = useState(0);
  const [busca, setBusca] = useState("");
  const [atual, setAtual] = useState<Contato | null>(null);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [lidasAte, setLidasAte] = useState(0);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const ultimoId = useRef(0);
  const colar = useRef(true);

  const carregaContatos = useCallback(async () => {
    try {
      const r = await api.get<{ contatos: Contato[] }>("/chat/contatos");
      setContatos(r.contatos);
      setNaoLidas(r.contatos.reduce((s, c) => s + c.naoLidas, 0));
    } catch { /* sessão expirada etc.: o resto do app trata */ }
  }, []);

  const carregaConversa = useCallback(async (id: number, desde: number) => {
    try {
      const r = await api.get<{ mensagens: Mensagem[]; minhasLidasAte: number }>(`/chat/conversa/${id}?depois=${desde}`);
      setLidasAte(r.minhasLidasAte);
      if (r.mensagens.length) {
        ultimoId.current = r.mensagens[r.mensagens.length - 1]!.id;
        setMensagens((atuais) => (desde === 0 ? r.mensagens : [...atuais, ...r.mensagens.filter((m) => !atuais.some((a) => a.id === m.id))]));
      }
    } catch { /* tenta de novo no próximo ciclo */ }
  }, []);

  // Polling conforme o que está na tela.
  useEffect(() => {
    const tick = () => {
      if (document.hidden) return;
      if (!aberto) {
        api.get<{ naoLidas: number }>("/chat/resumo").then((r) => setNaoLidas(r.naoLidas)).catch(() => {});
      } else if (atual) {
        void carregaConversa(atual.id, ultimoId.current);
      } else {
        void carregaContatos();
      }
    };
    const ms = !aberto ? 15000 : atual ? 4000 : 8000;
    tick();
    const t = setInterval(tick, ms);
    return () => clearInterval(t);
  }, [aberto, atual, carregaConversa, carregaContatos]);

  // Rola pro fim quando chega mensagem (se a pessoa já estava no fim).
  useEffect(() => {
    const el = listaRef.current;
    if (el && colar.current) el.scrollTop = el.scrollHeight;
  }, [mensagens, atual]);

  function abrirConversa(c: Contato) {
    setAtual(c); setMensagens([]); setLidasAte(0); setErro(null); setTexto("");
    ultimoId.current = 0; colar.current = true;
    void carregaConversa(c.id, 0);
    setContatos((cs) => cs.map((x) => (x.id === c.id ? { ...x, naoLidas: 0 } : x)));
  }

  function voltar() {
    setAtual(null); setErro(null);
    void carregaContatos();
  }

  async function enviar() {
    const t = texto.trim();
    if (!atual || !t || enviando) return;
    setEnviando(true); setErro(null);
    try {
      const r = await api.post<{ mensagem: Mensagem }>(`/chat/conversa/${atual.id}`, { texto: t });
      ultimoId.current = r.mensagem.id;
      colar.current = true;
      setMensagens((ms) => [...ms, r.mensagem]);
      setTexto("");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar.");
    } finally {
      setEnviando(false);
    }
  }

  function aoDigitar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void enviar(); }
  }

  const filtrados = contatos.filter((c) => c.name.toLowerCase().includes(busca.trim().toLowerCase()));

  return (
    <>
      <button
        type="button" className="chat-fab" aria-label={naoLidas ? `Abrir chat, ${naoLidas} mensagens não lidas` : "Abrir chat"}
        onClick={() => setAberto((a) => !a)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-4.6 3.7A.7.7 0 0 1 3.3 21V18H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>
        {naoLidas > 0 && <span className="chat-badge">{naoLidas > 99 ? "99+" : naoLidas}</span>}
      </button>

      {aberto && (
        <section className="chat-panel" role="dialog" aria-label="Chat entre usuários">
          <header className="chat-head">
            {atual ? (
              <>
                <button type="button" className="chat-icon-btn" onClick={voltar} aria-label="Voltar para a lista">←</button>
                <span className="chat-avatar">{iniciais(atual.name)}</span>
                <div className="chat-head-nome">{atual.name}<small>{atual.role === "admin" ? "Administrador" : "Usuário"}</small></div>
              </>
            ) : (
              <div className="chat-head-nome">Mensagens<small>Conversa direta entre usuários</small></div>
            )}
            <button type="button" className="chat-icon-btn" onClick={() => setAberto(false)} aria-label="Fechar chat">✕</button>
          </header>

          {!atual ? (
            <>
              <div className="chat-busca"><input type="search" placeholder="Buscar usuário…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar usuário" /></div>
              <ul className="chat-contatos">
                {filtrados.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="chat-contato" onClick={() => abrirConversa(c)}>
                      <span className="chat-avatar">{iniciais(c.name)}</span>
                      <span className="chat-contato-txt">
                        <span className="chat-contato-nome">{c.name}{c.ultima && <time>{quando(c.ultima.criadaEm)}</time>}</span>
                        <span className={`chat-contato-previa${c.naoLidas ? " nova" : ""}`}>{c.ultima ? `${c.ultima.minha ? "Você: " : ""}${c.ultima.texto}` : "Iniciar conversa"}</span>
                      </span>
                      {c.naoLidas > 0 && <span className="chat-badge inline">{c.naoLidas}</span>}
                    </button>
                  </li>
                ))}
                {!filtrados.length && <li className="chat-vazio">{contatos.length ? "Nenhum usuário encontrado." : "Nenhum outro usuário cadastrado."}</li>}
              </ul>
            </>
          ) : (
            <>
              <div
                className="chat-msgs" ref={listaRef} role="log" aria-live="polite"
                onScroll={(e) => { const el = e.currentTarget; colar.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}
              >
                {!mensagens.length && <div className="chat-vazio">Nenhuma mensagem ainda. Escreva abaixo para {atual.name.split(" ")[0]}.</div>}
                {mensagens.map((m) => (
                  <div key={m.id} className={`chat-msg ${m.minha ? "minha" : "outra"}`}>
                    <div className="chat-bolha">{m.texto}</div>
                    <div className="chat-hora">{quando(m.criadaEm)}{m.minha && <span title={m.id <= lidasAte ? "Lida" : "Enviada"}> {m.id <= lidasAte ? "✓✓" : "✓"}</span>}</div>
                  </div>
                ))}
              </div>
              {erro && <div className="chat-erro" role="alert">{erro}</div>}
              <div className="chat-entrada">
                <textarea
                  rows={1} value={texto} maxLength={MAX_TEXTO} placeholder="Escreva uma mensagem…" title="Enter envia · Shift+Enter quebra linha"
                  onChange={(e) => setTexto(e.target.value)} onKeyDown={aoDigitar} aria-label="Mensagem"
                />
                <button type="button" className="btn btn-primary" onClick={() => void enviar()} disabled={enviando || !texto.trim()}>Enviar</button>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}

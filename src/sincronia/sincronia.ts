import { esquecerRascunhos, gravarLocais, lerLocais } from "../dados/locais";
import type { Acoes } from "../trabalhador";
import { ErroGitHub, garantirBranch, gravarRemoto, verificarRepo, versaoRemota, type Conexao } from "./github";

/** Mantém a base igual ao dados.json do GitHub. O token fica numa chave só dele:
 * não entra no estado, nas cópias, no backup nem no arquivo enviado. */
const CHAVE = "cg-sincronia", CHAVE_TOKEN = "cg-sincronia-token", ESPERA = 4000, NOVA_TENTATIVA = 60000;

interface Estado {
  repo: string; branch: string; privado: boolean; aceitouPublico: boolean;
  /** Última versão sincronizada: sha do arquivo e impressão do conteúdo. */
  sha: string | null; hash: string | null;
  /** Versões que já substituímos: se a API devolver uma delas, é resposta atrasada. */
  antigas: string[];
  pendente: boolean; alteradoEm: string | null; mudanca: number; ultima: string | null;
}
type Pedir = <A extends keyof Acoes>(acao: A, arg?: Parameters<Acoes[A]>[0]) => Promise<Awaited<ReturnType<Acoes[A]>>>;
export type Situacao = { tipo: "desligado" | "dia" | "pendente" | "sincronizando" | "erro"; msg?: string };
export type Passo = { passo: "pronto" } | { passo: "publico" } | { passo: "escolher"; github: string; aparelho: string };

export function criarSincronia(op: { pedir: Pedir; aoMudar: () => void; antes: () => Promise<void>; trocarDados: (f: () => Promise<void>) => Promise<void> }) {
  const { pedir } = op;
  let gravando = 0, rodando: Promise<void> | null = null, denovo = false, conferido = false, erro: string | null = null, relogio = 0;

  const estado = (): Estado | null => { try { return localStorage.getItem(CHAVE_TOKEN) ? JSON.parse(localStorage.getItem(CHAVE)!) : null; } catch { return null; } };
  const token = () => localStorage.getItem(CHAVE_TOKEN)!;
  /** Só altera uma conexão que ainda existe: quem desconectou no meio não volta. */
  const anotar = (m: Partial<Estado>) => { const e = estado(); if (e) localStorage.setItem(CHAVE, JSON.stringify({ ...e, ...m })); };
  const con = (e: Estado): Conexao => ({ repo: e.repo, branch: e.branch, token: token() });
  const agora = () => new Date().toISOString();
  const agendar = (ms = ESPERA) => { clearTimeout(relogio); relogio = window.setTimeout(() => void sincronizar(), ms); };
  const semGravacao = async () => { while (gravando) await new Promise((r) => setTimeout(r, 50)); };
  /** Uma aba de cada vez. */
  const exclusivo = (f: () => Promise<void>): Promise<void> => (navigator.locks ? navigator.locks.request("cg-sincronia", f) as unknown as Promise<void> : f());

  function marcar(agendarEnvio = true) {
    const e = estado();
    if (!e) return;
    anotar({ pendente: true, alteradoEm: agora(), mudanca: e.mudanca + 1 });
    if (agendarEnvio) agendar();
    op.aoMudar();
  }
  /** Envolve toda gravação: marca antes (se o app fechar no meio, nada se perde) e depois. */
  async function aoGravar<T>(f: () => Promise<T>, valeu: (r: T) => boolean = () => true): Promise<T> {
    const antes = estado();
    gravando++;
    marcar(false);
    let ok = false;
    try { const r = await f(); ok = valeu(r); return r; }
    finally {
      gravando--;
      if (ok) marcar();
      else if (antes && !antes.pendente && !gravando && estado()?.mudanca === antes.mudanca + 1) { anotar({ pendente: false, alteradoEm: antes.alteradoEm }); op.aoMudar(); }
      else if (estado()?.pendente) agendar();
    }
  }

  async function enviar(sha: string | null) {
    const e = estado();
    if (!e) return;
    const v = await pedir("envio", { local: lerLocais(), atualizadoEm: e.alteradoEm ?? agora() });
    if (sha === null || v.hash !== e.hash || sha !== e.sha) {
      const novo = await gravarRemoto(con(e), v.base64, sha);
      anotar({ sha: novo, hash: v.hash, antigas: [...e.antigas, e.sha, sha].filter((x): x is string => !!x && x !== novo).slice(-20) });
    }
    anotar({ ultima: agora(), pendente: estado()?.mudanca !== e.mudanca });
  }

  /** Põe a versão do GitHub no aparelho. A daqui já tem de estar guardada. */
  async function aplicar(texto: string, sha: string, hash: string, mudanca: number) {
    await op.trocarDados(async () => {
      const r = await pedir("ler", { texto }), antes = lerLocais();
      if (r.local) gravarLocais(r.local);
      try { await pedir("restaurar", { texto, manterNome: true }); } catch (e) { gravarLocais(antes); throw e; }
      esquecerRascunhos();
    });
    const e = estado();
    if (e) anotar({ sha, hash, antigas: [...e.antigas, e.sha].filter((x): x is string => !!x && x !== sha).slice(-20), ultima: agora(), pendente: e.mudanca !== mudanca });
  }

  async function passo(): Promise<void> {
    let e = estado();
    if (!e) return;
    if (!conferido) {
      const r = await verificarRepo(con(e));
      if (!r.privado && !e.aceitouPublico) throw new ErroGitHub("outro", "O repositório ficou público. Nada mais foi enviado. Desconecte e conecte de novo se quiser continuar assim.");
      anotar({ privado: r.privado });
      conferido = true;
    }
    const remoto = await versaoRemota(con(e));
    if (!remoto) { conferido = false; const r = await verificarRepo(con(e)); await garantirBranch(con(e), r.padrao); conferido = true; } // apagaram o arquivo ou a branch
    await semGravacao();
    const local = await pedir("situacao", { local: lerLocais() });
    e = estado();
    if (!e) return;
    if (local.exemplo && e.pendente) { anotar({ pendente: false }); e = { ...e, pendente: false }; } // dado fictício não sobe
    if (!remoto) { if (!local.exemplo && !local.vazio) await enviar(null); else anotar({ ultima: agora() }); return; }
    if (remoto.sha === e.sha || e.antigas.includes(remoto.sha)) {
      if (e.pendente) await enviar(e.sha); else anotar({ ultima: agora() });
      return;
    }
    const texto = await remoto.ler(), r = await pedir("ler", { texto });
    const { mudanca } = e, mudou = () => gravando > 0 || estado()?.mudanca !== mudanca;
    if (mudou()) return passo();
    if (!local.exemplo && local.hash === r.hash) return anotar({ sha: remoto.sha, hash: r.hash, ultima: agora(), pendente: false });
    if (e.pendente && (e.alteradoEm ?? "") > (r.atualizadoEm ?? "")) {
      await pedir("guardar", { texto, origem: "GitHub" });
      return enviar(remoto.sha);
    }
    await pedir("guardar", { local: lerLocais(), origem: "Este aparelho" });
    if (mudou()) return passo();
    await aplicar(texto, remoto.sha, r.hash, mudanca);
  }

  /** Sha desatualizado: busca de novo e repete uma vez. */
  async function comRepeticao(f: () => Promise<void>) {
    try { await f(); } catch (e) { if (e instanceof ErroGitHub && e.tipo === "conflito") await f(); else throw e; }
  }

  function sincronizar(): Promise<void> {
    if (!estado()) return Promise.resolve();
    if (rodando) { denovo = true; return rodando; }
    clearTimeout(relogio);
    rodando = (async () => {
      op.aoMudar();
      try { await exclusivo(async () => { await op.antes(); await comRepeticao(passo); }); erro = null; }
      catch (e) {
        erro = (e as Error).message;
        if (e instanceof ErroGitHub && ["rede", "limite", "conflito"].includes(e.tipo)) agendar(NOVA_TENTATIVA);
      }
      rodando = null;
      if (!erro && estado()?.pendente) agendar(); else if (denovo && !erro) agendar(500);
      denovo = false;
      op.aoMudar();
    })();
    return rodando;
  }

  /** Nada é enviado nem trocado sem as respostas de que a conexão precisa. */
  async function conectar(c: Conexao, resp: { aceitaPublico?: boolean; manter?: "github" | "aparelho" }): Promise<Passo> {
    let saida: Passo = { passo: "pronto" };
    await exclusivo(async () => {
      await op.antes();
      const repo = await verificarRepo(c);
      if (!repo.privado && !resp.aceitaPublico) { saida = { passo: "publico" }; return; }
      await garantirBranch(c, repo.padrao);
      const remoto = await versaoRemota(c), texto = remoto && await remoto.ler(), r = texto === null ? null : await pedir("ler", { texto });
      await semGravacao();
      const local = await pedir("situacao", { local: lerLocais() });
      const temLocal = !local.vazio, temRemoto = !!r && !r.vazio, iguais = !!r && temLocal && local.hash === r.hash;
      if (temLocal && temRemoto && !iguais && !resp.manter) { saida = { passo: "escolher", github: r.descricao, aparelho: local.descricao }; return; }
      const usarGitHub = temRemoto && (!temLocal || (!iguais && resp.manter === "github")), enviarDaqui = temLocal && !iguais && !usarGitHub;
      if (usarGitHub) await pedir("guardar", { local: lerLocais(), origem: "Este aparelho" });
      else if (enviarDaqui && temRemoto) await pedir("guardar", { texto: texto!, origem: "GitHub" });
      localStorage.setItem(CHAVE_TOKEN, c.token);
      const novo: Estado = { repo: c.repo, branch: c.branch, privado: repo.privado, aceitouPublico: !!resp.aceitaPublico, sha: usarGitHub ? null : remoto?.sha ?? null, hash: iguais ? r.hash : null, antigas: [],
        pendente: enviarDaqui, alteradoEm: enviarDaqui ? agora() : null, mudanca: 0, ultima: agora() };
      localStorage.setItem(CHAVE, JSON.stringify(novo));
      conferido = true; erro = null;
      try {
        if (usarGitHub) await aplicar(texto!, remoto!.sha, r.hash, 0);
        else if (enviarDaqui) await enviar(remoto?.sha ?? null);
      } catch (e) {
        // só fica conectado se for questão de tentar de novo; aí o que falta segue pendente
        if (enviarDaqui && e instanceof ErroGitHub && (e.tipo === "rede" || e.tipo === "limite" || e.tipo === "conflito")) { erro = e.message; agendar(e.tipo === "conflito" ? ESPERA : NOVA_TENTATIVA); }
        else { desconectar(); throw e; }
      }
      if (estado()?.pendente && !erro) agendar();
    });
    op.aoMudar();
    return saida;
  }
  function desconectar() {
    clearTimeout(relogio);
    localStorage.removeItem(CHAVE_TOKEN); localStorage.removeItem(CHAVE);
    erro = null; conferido = false;
    op.aoMudar();
  }

  return {
    estado, marcar, aoGravar, sincronizar, conectar, desconectar,
    conferirRepo: () => { conferido = false; return sincronizar(); },
    situacao(): Situacao {
      const e = estado();
      if (!e) return { tipo: "desligado" };
      if (rodando) return { tipo: "sincronizando" };
      if (erro) return { tipo: "erro", msg: erro };
      return { tipo: e.pendente ? "pendente" : "dia" };
    },
    /** Busca ao abrir, ao voltar e quando a internet volta; envia o pendente ao sair. */
    iniciar() {
      void sincronizar();
      document.addEventListener("visibilitychange", () => { if (!document.hidden || estado()?.pendente) void sincronizar(); });
      window.addEventListener("online", () => void sincronizar());
      window.addEventListener("pagehide", () => { if (estado()?.pendente) void sincronizar(); });
    },
  };
}

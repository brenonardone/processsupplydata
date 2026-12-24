/** Conversa com a API REST do GitHub: só o arquivo dados.json, numa branch à parte. */
export type TipoErro = "token" | "permissao" | "limite" | "repositorio" | "rede" | "conflito" | "outro";
export class ErroGitHub extends Error { constructor(public tipo: TipoErro, msg: string) { super(msg); } }
export interface Conexao { repo: string; branch: string; token: string }

export const ARQUIVO = "dados.json";
const MSG = {
  token: "Token inválido ou expirado.",
  permissao: "O token não tem permissão de escrita neste repositório.",
  limite: "Limite de uso da API do GitHub atingido. Tento de novo depois.",
  repositorio: "Repositório não encontrado ou sem acesso.",
  rede: "Sem conexão. Tento de novo depois.",
};
const erro = (t: keyof typeof MSG) => new ErroGitHub(t, MSG[t]);

async function chamar(c: Conexao, caminho: string, op: { metodo?: string; corpo?: unknown; aceita?: string; aceitos?: number[] } = {}): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(`https://api.github.com/repos/${c.repo}${caminho}`, {
      method: op.metodo ?? "GET", cache: "no-store", body: op.corpo === undefined ? undefined : JSON.stringify(op.corpo),
      headers: { Authorization: `Bearer ${c.token}`, Accept: op.aceita ?? "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(op.corpo === undefined ? {} : { "Content-Type": "application/json" }) },
    });
  } catch { throw erro("rede"); }
  if (r.ok || op.aceitos?.includes(r.status)) return r;
  if (r.status === 401) throw erro("token");
  if (r.status === 429 || (r.status === 403 && (r.headers.get("x-ratelimit-remaining") === "0" || r.headers.has("retry-after")))) throw erro("limite");
  if (r.status === 403) throw erro("permissao");
  if (r.status === 404) throw erro("repositorio");
  if (r.status === 409 || r.status === 422) throw new ErroGitHub("conflito", "O GitHub recusou o envio porque o arquivo mudou. Tento de novo depois.");
  if (r.status === 413) throw new ErroGitHub("outro", "Os dados passaram do tamanho que o GitHub aceita.");
  throw new ErroGitHub("outro", `O GitHub respondeu com erro (${r.status}). Tento de novo depois.`);
}
/** Corpo cortado no meio do caminho também é falha de rede. */
const corpo = async <T>(f: () => Promise<T>): Promise<T> => { try { return await f(); } catch { throw erro("rede"); } };
const seg = (b: string) => b.split("/").map(encodeURIComponent).join("/");

/** Lê o repositório e recusa a branch que publica o site. */
export async function verificarRepo(c: Conexao): Promise<{ privado: boolean; padrao: string }> {
  const r = await chamar(c, ""), j = await corpo(() => r.json());
  if (c.branch === j.default_branch || c.branch === "gh-pages") {
    throw new ErroGitHub("outro", `"${c.branch}" é a branch principal ou a que publica o site. Use outra, como "dados", para os dados não se misturarem com o app.`);
  }
  return { privado: j.private === true, padrao: j.default_branch };
}

export async function garantirBranch(c: Conexao, padrao: string): Promise<void> {
  const vazio = () => new ErroGitHub("outro", "O repositório está vazio. Crie um arquivo README nele e tente de novo.");
  const r = await chamar(c, `/git/ref/heads/${seg(c.branch)}`, { aceitos: [404, 409] });
  if (r.ok) return;
  if (r.status === 409) throw vazio();
  const p = await chamar(c, `/git/ref/heads/${seg(padrao)}`, { aceitos: [404, 409] });
  if (!p.ok) throw vazio();
  const sha = (await corpo(() => p.json())).object.sha;
  await chamar(c, "/git/refs", { metodo: "POST", corpo: { ref: `refs/heads/${c.branch}`, sha }, aceitos: [422] }); // 422: outro aparelho acabou de criar
}

const alvo = (c: Conexao) => `/contents/${ARQUIVO}?ref=${encodeURIComponent(c.branch)}`;

/** Versão que está no GitHub; null se o arquivo ainda não existe. `ler` baixa o conteúdo. */
export async function versaoRemota(c: Conexao): Promise<{ sha: string; ler: () => Promise<string> } | null> {
  const r = await chamar(c, alvo(c), { aceitos: [404] });
  if (r.status === 404) return null;
  const j = await corpo(() => r.json());
  return {
    sha: j.sha,
    ler: async () => {
      if (j.encoding === "base64" && j.content) return new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\s/g, "")), (x) => x.charCodeAt(0)));
      const cru = await chamar(c, alvo(c), { aceita: "application/vnd.github.raw" }); // acima de 1 MB o conteúdo não vem no JSON
      return corpo(() => cru.text());
    },
  };
}

export async function gravarRemoto(c: Conexao, base64: string, sha: string | null): Promise<string> {
  const r = await chamar(c, `/contents/${ARQUIVO}`, { metodo: "PUT", corpo: { message: "Sincroniza os dados do app", content: base64, branch: c.branch, ...(sha ? { sha } : {}) } });
  return (await corpo(() => r.json())).content.sha;
}

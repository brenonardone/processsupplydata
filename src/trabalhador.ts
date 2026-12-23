import { ErroApi, atender, type Pedido, type Resposta } from "./api";
import { carregarTudo, salvarTudo } from "./dados/armazenamento";
import { apagarCopias, guardarCopia, lerCopiaGuardada, listarCopias } from "./dados/copias";
import type { Locais } from "./dados/locais";
import { base } from "./dados/tabelas";
import { soLeitura } from "./leitura";
import * as motor from "./motor";

/** Web Worker: lê planilhas e calcula fora da tela, para ela não travar. */
const acoes = {
  resumo: () => motor.resumo(),
  copia: (a: { local: Locais }) => motor.exportarCopia(a.local),
  /** Outra aba gravou: lê de novo o que está no navegador. */
  reler: async () => { base.tabelas = await carregarTudo(); },
  situacao: (a: { local: Locais }) => motor.situacaoDos({ tabelas: base.tabelas, local: a.local }),
  ler: (a: { texto: string }) => { const c = motor.lerCopia(a.texto); return { ...motor.situacaoDos(c), local: c.local, atualizadoEm: c.atualizadoEm }; },
  envio: (a: { local: Locais; atualizadoEm: string }) => ({ base64: emBase64(motor.exportarCopia(a.local, a.atualizadoEm)), hash: motor.situacaoDos({ tabelas: base.tabelas, local: a.local }).hash }),
  /** Sem `texto`, guarda o que está no aparelho. Versão vazia ou de exemplo não ocupa a lista. */
  guardar: async (a: { texto?: string; local?: Locais; origem: string }) => {
    const c = a.texto === undefined ? { tabelas: base.tabelas, local: a.local } : motor.lerCopia(a.texto), s = motor.situacaoDos(c);
    if (!s.vazio) await guardarCopia(a.texto ?? motor.exportarCopia(a.local), a.origem, s.descricao);
  },
  copias: () => listarCopias(),
  copiaGuardada: (a: { id: number }) => lerCopiaGuardada(a.id),
  apagarCopias: async () => { await apagarCopias(); },
  api,
  exemplo: (a: { em: string }) => alterar(() => motor.carregarExemplo(a.em)),
  restaurar: (a: { texto: string; manterNome?: boolean }) => alterar(() => motor.restaurarCopia(a.texto, a.manterNome)),
  config: (a: Parameters<typeof motor.salvarConfig>[0]) => alterar(async () => motor.salvarConfig(a)),
  apagar: () => alterar(async () => { base.tabelas = { config: motor.configPessoal() }; }),
};
export type Acoes = typeof acoes;

async function api(p: Pedido): Promise<Resposta> {
  try {
    return soLeitura(p) ? await atender(p) : await alterar(() => atender(p));
  } catch (e) {
    const kind = p.metodo === "POST" && /^\/api\/uploads\/(?:manual\/)?([a-z0-9_]+)$/.exec(p.url)?.[1], erro = e instanceof Error ? e.message : String(e);
    if (kind && e instanceof ErroApi && e.status === 422) {
      await alterar(async () => motor.registrarFalha(kind, p.arquivo?.nome ?? "Preenchimento manual", new Date().toLocaleString("sv-SE").slice(0, 16), erro));
    }
    return { status: e instanceof ErroApi ? e.status : 500, json: { error: erro } };
  }
}

/** Base64 de UTF-8, em blocos para não estourar a pilha. */
function emBase64(texto: string): string {
  const b = new TextEncoder().encode(texto);
  let s = "";
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return btoa(s);
}

/** Ou a mudança entra e fica gravada, ou a base volta ao que era. */
async function alterar<T>(f: () => Promise<T>): Promise<T> {
  const antes = Object.fromEntries(Object.entries(base.tabelas).map(([k, v]) => [k, [...v]]));
  try {
    const r = await f();
    await salvarTudo(base.tabelas);
    return r;
  } catch (e) {
    base.tabelas = antes;
    throw e;
  }
}

let fila: Promise<unknown> = carregarTudo().then((t) => { base.tabelas = t; });
self.onmessage = (e: MessageEvent<{ id: number; acao: keyof Acoes; arg: never }>) => {
  const { id, acao, arg } = e.data;
  const tarefa = fila.then((): unknown => acoes[acao](arg));
  tarefa.then((ok) => postMessage({ id, ok }), (err) => postMessage({ id, erro: err instanceof Error ? err.message : String(err) }));
  fila = tarefa.catch(() => {});
};

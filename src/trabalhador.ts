import { ErroApi, atender, soLeitura, type Pedido, type Resposta } from "./api";
import { carregarTudo, salvarTudo } from "./dados/armazenamento";
import { base } from "./dados/tabelas";
import * as motor from "./motor";

/** Web Worker: lê planilhas e calcula fora da tela, para ela não travar. */
const acoes = {
  resumo: () => motor.resumo(),
  copia: () => motor.exportarCopia(),
  api,
  exemplo: (a: { em: string }) => alterar(() => motor.carregarExemplo(a.em)),
  restaurar: (a: { texto: string }) => alterar(async () => motor.restaurarCopia(a.texto)),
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

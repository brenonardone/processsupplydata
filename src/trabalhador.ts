import { carregarTudo, salvarTudo } from "./dados/armazenamento";
import { base } from "./dados/tabelas";
import * as motor from "./motor";
import type { UploadKind } from "./ingest/registry";

/** Web Worker: lê planilhas e calcula fora da tela, para ela não travar. */
const acoes = {
  resumo: () => motor.resumo(),
  controle: () => motor.dadosControleGeral(),
  ritmo: () => motor.dadosRitmo(),
  copia: () => motor.exportarCopia(),
  importar: (a: { kind: UploadKind; nome: string; dados: ArrayBuffer; em: string }) => alterar(() => motor.importar(a.kind, a.nome, new Uint8Array(a.dados), a.em)),
  exemplo: (a: { em: string }) => alterar(() => motor.carregarExemplo(a.em)),
  restaurar: (a: { texto: string }) => alterar(async () => motor.restaurarCopia(a.texto)),
  config: (a: Parameters<typeof motor.salvarConfig>[0]) => alterar(async () => motor.salvarConfig(a)),
  apagar: () => alterar(async () => { base.tabelas = { config: base.linhas("config") }; }),
};
export type Acoes = typeof acoes;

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

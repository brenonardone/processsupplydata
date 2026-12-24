import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";

/** Últimas versões substituídas, compactadas. Ficam no IndexedDB, num banco à
 * parte: a base passa fácil dos 5 MB que o localStorage aceita. */
const BANCO = "controle-geral-copias", LOJA = "copias", MAXIMO = 8;
export interface CopiaGuardada { id: number; em: string; origem: string; descricao: string }

async function com<T>(modo: IDBTransactionMode, f: (loja: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, erro) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA, { keyPath: "id", autoIncrement: true });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
  try {
    return await new Promise<T>((ok, erro) => {
      const tx = db.transaction(LOJA, modo), r = f(tx.objectStore(LOJA));
      tx.oncomplete = () => ok(r.result);
      tx.onabort = tx.onerror = () => erro(new Error("Não consegui guardar a cópia de segurança neste navegador. Nada foi substituído."));
    });
  } finally { db.close(); }
}

export async function guardarCopia(texto: string, origem: string, descricao: string): Promise<void> {
  await com("readwrite", (l) => l.add({ em: new Date().toISOString(), origem, descricao, dados: gzipSync(strToU8(texto), { level: 4 }) }));
  const ids = await com("readonly", (l) => l.getAllKeys());
  for (const id of ids.slice(0, -MAXIMO)) await com("readwrite", (l) => l.delete(id));
}
export async function listarCopias(): Promise<CopiaGuardada[]> {
  return (await com<(CopiaGuardada & { dados: unknown })[]>("readonly", (l) => l.getAll())).map(({ id, em, origem, descricao }) => ({ id, em, origem, descricao })).reverse();
}
export async function lerCopiaGuardada(id: number): Promise<string> {
  const c = await com<{ dados: Uint8Array } | undefined>("readonly", (l) => l.get(id));
  if (!c) throw new Error("Esta cópia não existe mais.");
  return strFromU8(gunzipSync(c.dados));
}
export const apagarCopias = () => com("readwrite", (l) => l.clear());

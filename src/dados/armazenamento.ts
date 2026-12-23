import type { Linha } from "./tabelas";

/** Guarda a base no IndexedDB deste navegador, uma chave por tabela. */
const BANCO = "controle-geral-glp", LOJA = "tabelas";

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}

export async function carregarTudo(): Promise<Record<string, Linha[]>> {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const saida: Record<string, Linha[]> = {};
    const tx = db.transaction(LOJA, "readonly");
    const c = tx.objectStore(LOJA).openCursor();
    c.onsuccess = () => {
      if (!c.result) return;
      saida[String(c.result.key)] = c.result.value;
      c.result.continue();
    };
    tx.oncomplete = () => { db.close(); ok(saida); };
    tx.onerror = () => { db.close(); erro(tx.error); };
  });
}

/** Troca tudo de uma vez: ou grava o conjunto inteiro, ou nada. */
export async function salvarTudo(tabelas: Record<string, Linha[]>): Promise<void> {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const tx = db.transaction(LOJA, "readwrite");
    const loja = tx.objectStore(LOJA);
    loja.clear();
    for (const [nome, l] of Object.entries(tabelas)) loja.put(l, nome);
    tx.oncomplete = () => { db.close(); ok(); };
    tx.onabort = tx.onerror = () => { db.close(); erro(tx.error ?? new Error("Não foi possível gravar neste navegador.")); };
  });
}

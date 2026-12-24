/** O que as páginas guardam no localStorage e também é dado da pessoa: entra no
 * backup e na sincronização. Só estas chaves: preferências do aparelho (tema,
 * animações) e o token do GitHub ficam de fora. */
const CHAVES = ["cg-marketing-app", "cg-marketing-app.anterior", "cg-projeto"];
const CONTAGEM = "pa_inv_v2_";
export type Locais = Record<string, string>;

export const ehDadoLocal = (chave: string | null) => chave !== null && CHAVES.includes(chave);

export function filtrarLocais(o: unknown): Locais | undefined {
  if (!o || typeof o !== "object") return undefined;
  return Object.fromEntries(CHAVES.flatMap((k) => { const v = (o as Record<string, unknown>)[k]; return typeof v === "string" ? [[k, v]] : []; }));
}
export function lerLocais(): Locais {
  const r: Locais = {};
  try { for (const k of CHAVES) { const v = localStorage.getItem(k); if (v !== null) r[k] = v; } } catch { /* navegador sem armazenamento */ }
  return r;
}
/** Troca tudo por `novos`; se não couber, volta ao que era. */
export function gravarLocais(novos: Locais) {
  const antes = lerLocais();
  const por = (l: Locais) => { for (const k of CHAVES) if (k in l) localStorage.setItem(k, l[k]!); else localStorage.removeItem(k); };
  try { por(novos); } catch { try { por(antes); } catch { /* já não cabia */ } throw new Error("Este navegador não tem espaço para guardar os dados."); }
}
/** A contagem guiada mantém um rascunho por rua; o resultado está na base. Quando
 * a base é trocada, o rascunho já gravado sai, para não ressuscitar a contagem antiga. */
export function esquecerRascunhos() {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(CONTAGEM)) continue;
      try { if (JSON.parse(localStorage.getItem(k)!)?.pend?.length) continue; } catch { continue; }
      localStorage.removeItem(k);
    }
  } catch { /* navegador sem armazenamento */ }
}

/** Só GET deixa a base como está; o resto grava (ver trabalhador.ts). */
export const soLeitura = (p: { metodo: string; url: string }) => p.metodo === "GET" || p.url === "/api/planilha";

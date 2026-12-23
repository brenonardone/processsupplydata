/** Comparação de texto das buscas: sem diferenciar maiúsculas nem acentos. */
export const normal = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const contem = (v: unknown, termo: string) => v !== null && v !== undefined && normal(v).includes(normal(termo));
export const comeca = (v: unknown, termo: string) => v !== null && v !== undefined && normal(v).startsWith(normal(termo));

const dd = (n: number) => String(n).padStart(2, "0");
/** "AAAA-MM-DD HH:MM" no horário do aparelho. */
export const quando = (d: Date | string = new Date()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${dd(x.getMonth() + 1)}-${dd(x.getDate())} ${dd(x.getHours())}:${dd(x.getMinutes())}`;
};
/** "DD/MM/AAAA HH:MM" no horário do aparelho. */
export const quandoBR = (d: Date | string) => { const q = quando(d); return `${q.slice(8, 10)}/${q.slice(5, 7)}/${q.slice(0, 4)}${q.slice(10)}`; };

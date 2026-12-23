import { unzipSync, strFromU8 } from "fflate";

/** Leitor de .xlsx/.xlsm para o navegador: abre o zip uma vez e só interpreta
 * a aba pedida. Fórmulas valem pelo último resultado gravado, células com
 * formato de data viram Date (em UTC) e erros viram null. */
export type Celula = string | number | boolean | Date | null;
export interface LinhaPlanilha { numero: number; celulas: Celula[] } // celulas[1] = coluna A

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const texto = (s: string) => s
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1]!.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m)
  .replace(/_x([0-9A-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const attr = (tag: string, nome: string) => {
  const m = new RegExp(`(?:^|\\s)${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
  return m ? texto(m[1] ?? m[2] ?? "") : null;
};
/** Junta os <t> de um texto (inclusive rich text), sem a leitura fonética. */
const textos = (xml: string) => [...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => texto(m[1]!)).join("");

const FORMATOS_DATA = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
const ehFormatoData = (f: string) => /[ymdhs]/i.test(f.replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]|_.|\*./gi, "").replace(/general|standard/gi, ""));

export class Planilha {
  private arq: Record<string, Uint8Array>;
  private strings: string[] | null = null;
  private estiloData: boolean[] | null = null;
  private base1904 = false;
  abas: { nome: string; caminho: string }[] = [];

  constructor(dados: Uint8Array) {
    try {
      this.arq = unzipSync(dados, { filter: (f) => /^\/?xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/i.test(f.name) });
    } catch {
      throw new Error("Não consegui abrir o arquivo. Envie a planilha em .xlsx ou .xlsm (sem senha).");
    }
    const wb = this.ler("xl/workbook.xml"), rels = this.ler("xl/_rels/workbook.xml.rels");
    if (!wb || !rels) throw new Error("O arquivo não parece ser uma planilha do Excel (.xlsx ou .xlsm).");
    this.base1904 = /date1904\s*=\s*["'](1|true)/i.test(wb);
    const alvo = new Map([...rels.matchAll(/<(?:\w+:)?Relationship\b([^>]*)>/g)].map((m) => [attr(m[1]!, "Id"), attr(m[1]!, "Target") ?? ""]));
    for (const m of wb.matchAll(/<(?:\w+:)?sheet\b([^>]*)>/g)) {
      const t = alvo.get(attr(m[1]!, "\\w+:id"));
      if (t) this.abas.push({ nome: attr(m[1]!, "name") ?? "", caminho: t.startsWith("/") ? t.slice(1) : `xl/${t.replace(/^\.\//, "")}` });
    }
  }

  private ler(caminho: string): string | null {
    const k = Object.keys(this.arq).find((n) => n.replace(/^\//, "").toLowerCase() === caminho.toLowerCase());
    return k ? strFromU8(this.arq[k]!) : null;
  }

  private preparar() {
    if (this.strings) return;
    this.strings = [...(this.ler("xl/sharedStrings.xml") ?? "").matchAll(/<(?:\w+:)?si\s*(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)].map((m) => textos(m[1] ?? ""));
    const st = this.ler("xl/styles.xml") ?? "";
    const fmts = new Map([...st.matchAll(/<(?:\w+:)?numFmt\b([^>]*)>/g)].map((m) => [Number(attr(m[1]!, "numFmtId")), attr(m[1]!, "formatCode") ?? ""]));
    const xfs = /<(?:\w+:)?cellXfs\b[\s\S]*?<\/(?:\w+:)?cellXfs>/.exec(st)?.[0] ?? "";
    this.estiloData = [...xfs.matchAll(/<(?:\w+:)?xf\b([^>]*)>/g)].map((m) => {
      const id = Number(attr(m[1]!, "numFmtId") ?? 0);
      return fmts.has(id) ? ehFormatoData(fmts.get(id)!) : FORMATOS_DATA.has(id);
    });
  }

  /** Linhas da aba, na ordem; um gerador, para parar cedo quando a aba não serve. */
  *linhas(nome: string): Generator<LinhaPlanilha> {
    const aba = this.abas.find((a) => a.nome === nome);
    const xml = aba && this.ler(aba.caminho);
    if (!xml) return;
    this.preparar();
    const reRow = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
    let atual = 0;
    for (let m = reRow.exec(xml); m; m = reRow.exec(xml)) {
      atual = Number(attr(m[1]!, "r") ?? atual + 1);
      const celulas: Celula[] = [];
      let col = 0;
      for (const c of (m[2] ?? "").matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const letras = /^[A-Z]+/.exec(attr(c[1]!, "r") ?? "")?.[0];
        col = letras ? [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) : col + 1;
        celulas[col] = this.valor(c[1]!, c[2] ?? "");
      }
      yield { numero: atual, celulas };
    }
  }

  private valor(tag: string, corpo: string): Celula {
    if (!corpo) return null;
    const tipo = attr(tag, "t");
    if (tipo === "inlineStr") return textos(corpo);
    const v = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(corpo)?.[1];
    if (v === undefined || v === "") return tipo === "str" ? "" : null;
    if (tipo === "s") return this.strings![Number(v)] ?? null;
    if (tipo === "str") return texto(v);
    if (tipo === "b") return v === "1";
    if (tipo === "e") return null;
    if (tipo === "d") return new Date(/[zZ]$|[+-]\d\d:\d\d$/.test(v) || v.length <= 10 ? v : `${v}Z`);
    const n = Number(v);
    if (!Number.isFinite(n)) return texto(v);
    if (this.estiloData![Number(attr(tag, "s") ?? 0)]) {
      return new Date(Math.round((n - 25569 + (this.base1904 ? 1462 : 0)) * 86400) * 1000);
    }
    return n;
  }
}

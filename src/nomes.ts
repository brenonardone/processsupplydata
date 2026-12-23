/**
 * Operadores e conferentes são sempre mostrados pelo PRIMEIRO NOME (regra da
 * operação: "Joao", "Maria"...), venha o nome cru como
 * vier dos relatórios:
 *   - "Ana.lima", "Nome.Sobrenome@empresa.com" -> "Ana", "Nome"
 *   - "JOAO OLIVEIRA", "Maria silva", "PEDRO"       -> "Joao", "Maria", "Pedro"
 *   - login do WMS "empresa.anars" (nome + iniciais) -> "Ana"
 *     (a lista NOMES_COMUNS separa o nome das iniciais grudadas; nome fora
 *     da lista fica o login inteiro, como antes: "empresa.xyzk" -> "Xyzk")
 * Quando duas pessoas da mesma lista caem no mesmo primeiro nome, ganham a
 * inicial do sobrenome ("Ana L." / "Ana S.") -- rotulosNomes().
 * Antes de agrupar, cada nome cru passa por padronizarNome() (mesma pessoa
 * escrita com outra caixa = um nome só); rotulosNomes/primeiroNome dão só o
 * rótulo exibido.
 */
import { lerConfig } from "./kpis/config";

// primeiros nomes comuns (sem acento, minúsculos) -- só usada nos logins
// "empresa.<nome><iniciais>", onde o nome e as iniciais vêm grudados
const NOMES_COMUNS = new Set((
  "adao adriana adriano adriel agata agatha aline alessandra alessandro alex alexandre alice alisson amanda ana anderson andre andrea andreia andressa " +
  "angela angelica anselmo antonio aparecida ariane arthur artur augusto aurea barbara beatriz benedito bernardo bianca brenda breno " +
  "brian bruna bruno caio camila carla carlos carolina caroline cassia cassio catarina cecilia celia celso cesar charles cicero " +
  "cintia claudia claudio cleber cleide cristiane cristiano cristina daiane daniel daniela danielle danilo davi david davy debora " +
  "denis denise diana diego diogo dorval douglas edson eduarda eduardo elaine elias eliane elisa elisangela eloa emanuel emanuelly " +
  "emerson enzo erica erick erik ester evandro evelyn everton fabiana fabiano fabio fabricio felipe fernanda fernando flavia flavio " +
  "francisca francisco gabriel gabriela gabrielle geovana geovane geraldo gilberto gilmar gilson giovana giovanna giovani gisele " +
  "glauco graziela guilherme gustavo heitor helena helio helton henrique herbert hugo iago igor ingrid iris isaac isabel isabela " +
  "isabella isadora isaias israel italo ivan jackson jaqueline janaina jefferson jessica joana joao joaquim joel johnata jonas " +
  "jonatan jonathan jorge jose josiane josue juan julia juliana juliano julio kaique kaio karen karina kelly kevin laila lara larissa " +
  "larisse larise laura leandro leila leonardo leticia lia lidia lilian livia lorena lorenzo luan luana lucas lucia luciana luciano " +
  "luis luisa luiz luiza manoel manuela marcela marcelo marcia marcio marco marcos maria mariana marilza marina mario marisa marta " +
  "mateus matheus mauricio mauro max michael michele michelle miguel milena milene miriam monica murilo natalia natan nathalia " +
  "nelson nicolas nicole otavio pablo paloma patricia paula paulo pedro pietra priscila rafael rafaela raimundo raquel rebeca " +
  "regina reinaldo renan renata renato ricardo rita roberta roberto robson rodolfo rodrigo rogerio romario ronaldo rosa rosana " +
  "rosangela rose rubens ruth samuel samara sandra sara sarah sebastiao sergio silvana silvia simone sofia solange sonia stefany " +
  "suelen tais talita tamires tatiana tatiane thais thalita thiago tiago valdir valeria vanessa vera victor vinicius vitor vitoria " +
  "viviane wagner walter washington wellington wesley willian william wilson yago yasmin yuri"
).split(" "));

const NAO_PESSOA = /^(sem conferente|sem operador|sem usu[aá]rio|n[aã]o (informado|apontado)|—|-)/i;
const PARTICULAS = new Set(["da", "de", "do", "das", "dos", "e"]);
const cap = (w: string) => (w ? w.charAt(0).toLocaleUpperCase("pt-BR") + w.slice(1).toLocaleLowerCase("pt-BR") : w);

interface Partes { primeiro: string; sobrenomes: string[]; iniciais: string }

/** Primeiro nome + sobrenomes (sem "da/de/dos") ou as iniciais grudadas do login. */
export function partesNome(bruto: unknown): Partes {
  const s = String(bruto ?? "").replace(/\s+/g, " ").trim();
  const so = (primeiro: string): Partes => ({ primeiro, sobrenomes: [], iniciais: "" });
  if (!s) return so("—");
  if (NAO_PESSOA.test(s)) return so(cap(s));
  // prefixo que o WMS põe antes do nome no login (ex.: "empresa."), de Dados e ajustes
  const prefixo = lerConfig().prefixo_login.trim().toLowerCase();
  const login = prefixo !== "" && s.toLowerCase().startsWith(prefixo);
  const tokens = (login ? s.slice(prefixo.length) : s).replace(/@.*$/, "").split(/[\s._-]+/).filter(Boolean);
  if (!tokens.length) return so(cap(s));
  if (tokens.length > 1) {
    return { primeiro: cap(tokens[0]!), sobrenomes: tokens.slice(1).filter((t) => !PARTICULAS.has(t.toLowerCase())), iniciais: "" };
  }
  const t = tokens[0]!.toLocaleLowerCase("pt-BR");
  if (login && !NOMES_COMUNS.has(t)) {
    // "anars" -> "ana" + "RS": o nome conhecido mais longo, sobrando 1 a 3 letras de iniciais
    for (let k = t.length - 1; k >= Math.max(2, t.length - 3); k--) {
      if (NOMES_COMUNS.has(t.slice(0, k))) return { primeiro: cap(t.slice(0, k)), sobrenomes: [], iniciais: t.slice(k).toUpperCase() };
    }
  }
  return so(cap(t));
}

/** Chave de comparação de um nome: sem diferença de maiúscula/minúscula,
 * acento ou espaços repetidos ("JOAO", " joao ", "João" -> "joao"). */
export const chaveNome = (bruto: unknown) =>
  String(bruto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR");

/** Forma única de um nome cru, para AGRUPAR: "johnata", "JOAO" e
 * "Johnata" viram o mesmo "Johnata" (cada palavra com só a 1ª letra
 * maiúscula, espaços normalizados; logins/e-mails seguem iguais fora a
 * caixa). Variações só de acento caem na primeira forma vista (o MySQL, com
 * collation _ci, já junta essas variações num GROUP BY e devolve qualquer
 * uma delas -- sem isto, dias diferentes podiam vir com formas diferentes e o
 * painel separava a mesma pessoa em duas linhas). Use em todo nome de
 * conferente/operador ANTES de agrupar ou de montar o mapa de rótulos. */
const formaVista = new Map<string, string>();
export function padronizarNome<T>(bruto: T): T | string {
  if (bruto === null || bruto === undefined) return bruto;
  const s = String(bruto).replace(/\s+/g, " ").trim();
  if (!s) return s;
  const k = chaveNome(s);
  let f = formaVista.get(k);
  if (f === undefined) {
    f = s.split(" ").map(cap).join(" ");
    if (formaVista.size < 50000) formaVista.set(k, f);
  }
  return f;
}

/** "Nome.Sobrenome@empresa.com" -> "Nome". */
export const primeiroNome = (bruto: unknown) => partesNome(bruto).primeiro;

/** Rótulo de cada nome cru de UMA lista (um ranking, um filtro): o primeiro
 * nome; se nomes diferentes caem no mesmo primeiro nome, desempata com a
 * inicial do (último) sobrenome -- "Ana L." / "Ana S." --, depois com
 * todas as iniciais ("Ana RS."), depois com o sobrenome inteiro. */
export function rotulosNomes(nomes: Iterable<unknown>): Record<string, string> {
  const todos = [...new Set([...nomes].filter((n) => n !== null && n !== undefined && String(n).trim() !== "").map(String))];
  // variações só de caixa/acento/espaço ("johnata" / "Johnata") são a mesma
  // pessoa: um representante por chave, e todas recebem o rótulo dele
  const rep = new Map<string, string>();
  for (const n of todos) if (!rep.has(chaveNome(n))) rep.set(chaveNome(n), n);
  const crus = [...rep.values()];
  const partes = new Map(crus.map((n) => [n, partesNome(n)]));
  const grupos = new Map<string, string[]>();
  for (const n of crus) {
    const k = partes.get(n)!.primeiro.toLocaleLowerCase("pt-BR");
    grupos.set(k, [...(grupos.get(k) ?? []), n]);
  }
  const ultimo = (p: Partes) => p.sobrenomes[p.sobrenomes.length - 1] ?? "";
  const niveis: ((p: Partes) => string)[] = [
    (p) => { const x = p.iniciais ? p.iniciais.charAt(0) : ultimo(p).charAt(0).toUpperCase(); return x ? `${p.primeiro} ${x}.` : p.primeiro; },
    (p) => { const x = p.iniciais || p.sobrenomes.map((y) => y.charAt(0).toUpperCase()).join(""); return x ? `${p.primeiro} ${x}.` : p.primeiro; },
    (p) => (ultimo(p) ? `${p.primeiro} ${cap(ultimo(p))}` : p.primeiro),
  ];
  const out: Record<string, string> = {};
  for (const grupo of grupos.values()) {
    if (grupo.length === 1) { out[grupo[0]!] = partes.get(grupo[0]!)!.primeiro; continue; }
    let rot = grupo;
    for (const f of niveis) {
      rot = grupo.map((n) => f(partes.get(n)!));
      if (new Set(rot).size === rot.length) break;
    }
    if (new Set(rot).size !== rot.length) rot = grupo; // último recurso: o nome cru
    grupo.forEach((n, i) => { out[n] = rot[i]!; });
  }
  for (const n of todos) out[n] = out[rep.get(chaveNome(n))!]!;
  return out;
}

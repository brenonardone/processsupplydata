import type { UploadKind } from "./ingest/registry";
import type { Row } from "./ingest/xlsxUtil";

/** Planilhas FICTÍCIAS (mesmas colunas das reais), para conhecer o app sem
 * dados de verdade e para os testes. Sempre iguais: o sorteio tem semente fixa. */
export type PlanilhasExemplo = { kind: UploadKind; aba: string; rows: Row[] }[];

export function gerarExemplo(dias = 45, fim = Date.UTC(2026, 10, 30)): PlanilhasExemplo {
  let s = 20261130;
  const al = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const int = (a: number, b: number) => a + Math.floor(al() * (b - a + 1));
  const um = <T>(l: readonly T[]) => l[Math.floor(al() * l.length)]!;
  const p2 = (n: number) => String(n).padStart(2, "0");
  const data = (d: Date) => `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  const soma = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
  const hora = (a = 6, b = 21) => `${p2(int(a, b))}:${p2(int(0, 59))}`;

  const produtos = ["WHEY MODELO 900G", "CREATINA MODELO 300G", "BCAA MODELO 120 CAPS", "PRE TREINO MODELO 300G", "COLAGENO MODELO 250G", "OMEGA MODELO 60 CAPS",
    "BARRA MODELO CX 12", "GLUTAMINA MODELO 300G", "MULTI MODELO 90 CAPS", "HIPER MODELO 3KG", "CAFEINA MODELO 60 CAPS", "ISOLADO MODELO 907G",
    "ALBUMINA MODELO 500G", "PASTA MODELO 1KG", "WAFER MODELO CX 10", "ISOTONICO MODELO 500G"].map((desc, i) => ({ cod: String(70101 + i * 37), desc, cx: um([6, 12, 24, 48]), palete: um([480, 600, 720, 960]) }));
  const clientes = ["LOJA MODELO ALFA LTDA", "SUPLEMENTOS BETA ME", "MERCADO GAMA S.A.", "FARMACIA DELTA LTDA", "ACADEMIA EPSILON", "ATACADO ZETA LTDA", "NUTRI ETA COMERCIO", "EMPORIO TETA LTDA"];
  const transps = ["TRANSPORTADORA NORTE", "RODO EXEMPLO", "EXPRESSO FICTICIO", "LOG MODELO"];
  const conferentes = ["Ana Exemplo", "BRUNO MODELO", "Carla Teste", "diego amostra", "Bruno modelo"];
  const operadores = ["empresa.anaex@exemplo.com", "empresa.brunomo@exemplo.com", "empresa.carlate@exemplo.com", "empresa.diegoam@exemplo.com"];
  const destinos = [["SP", "SAO PAULO"], ["SP", "CAMPINAS"], ["RJ", "RIO DE JANEIRO"], ["MG", "BELO HORIZONTE"], ["PR", "CURITIBA"], ["BA", "SALVADOR"], ["RS", "PORTO ALEGRE"], ["PE", "RECIFE"]] as const;

  const pedidos: Row[] = [], itens: Row[] = [], mov: Row[] = [], rec: Row[] = [], resumo: Row[] = [], dev: Row[] = [], ava: Row[] = [], ter: Row[] = [], inv: Row[] = [], cond: Row[] = [];
  let nPed = 500100, nOs = 90000, nNf = 30000, nNfFab = 8000;
  for (let i = dias - 1; i >= 0; i--) {
    const d = soma(new Date(fim), -i);
    const semana = d.getUTCDay();
    if (semana === 0) continue;
    const ritmo = semana === 6 ? 0.4 : 1;
    for (let k = 0; k < Math.round(int(14, 26) * ritmo); k++) {
      const b2b = al() < 0.45, [uf, mun] = um(destinos), c = int(0, clientes.length - 1);
      const interno = b2b && al() < 0.08;
      const qtd = b2b ? int(24, 900) : int(1, 8), pedido = String(nPed++);
      const faturado = al() < 0.9, rom = faturado && al() < 0.95 ? soma(d, int(0, 3)) : null;
      const entrega = rom && b2b && al() < 0.8 ? soma(rom, int(1, 9)) : null;
      const vol = Math.max(1, Math.round(qtd / 12));
      pedidos.push({
        PEDIDO: pedido, CLIENTE: b2b ? (interno ? "999" : String(1001 + c)) : "0", LOJA: "01", "CLI NOME": interno ? "EMPRESA MODELO LTDA" : b2b ? clientes[c] : "NAO LOCALIZADO",
        "ORIGEM PV": b2b ? um(["..-Manual", "03-WEBTRADE"]) : um(["20-SHOPEE", "21-MERCADO LIVRE", "22-AMAZON"]),
        "STATUS.PEDIDO": faturado ? um(["FATURADO", "FATURADO", "FATURADO-PARCIAL"]) : "LIBERADO",
        "STATUS.ENTREGA": rom ? um(["ENTREGUE", "ENTREGUE", "ENTREGUE COM ATRASO", "EM TRANSPORTE", "EM TRANSPORTE ATRASADO"]) : null, "STATUS.TRANSP": rom ? "ENTREGA REALIZADA" : null,
        "QTD.PEDIDO": qtd, "QTD.ENTREGUE": faturado ? (al() < 0.93 ? qtd : Math.floor(qtd * 0.8)) : 0, VOLUME: vol,
        "PED.EMISSAO": data(d), "DT.LIB.PED.": data(d), "NF EMISSAO": faturado ? data(rom ?? d) : null, "DT.ROMANEIO": rom && data(rom), "DATA.ENTREGA.TRANSP": entrega && data(entrega),
        "AGENDA ENTREGA?": al() < 0.2 ? "SIM" : "NAO", UF_ENTREGA: uf, MUNICIPIO: mun, "NOME.TRANSP": rom ? um(transps) : null, "PED.VALOR": Math.round(qtd * (30 + al() * 60) * 100) / 100,
        "REP.NOME": b2b ? um(["REPRESENTANTE A", "REPRESENTANTE B", "REPRESENTANTE C"]) : null, "Descri Segmento": b2b ? um(["LOJA ESPECIALIZADA", "FARMA", "VAREJO"]) : "MARKETPLACE", "NR. NF": faturado ? `1  -000${nNf++}` : null,
      });
      const os = String(nOs++), n = b2b ? int(1, 4) : 1;
      for (let j = 0; j < n; j++) {
        const p = um(produtos), q = Math.max(1, Math.round(qtd / n)), feito = al() < 0.94;
        itens.push({
          Pedido: pedido, "Ord. Separac": os, ITEM: p2(j + 1), Produto: p.cod, "Desc Prod": p.desc, "Qtd Liberada": q, "Qtd Apontada": feito ? (al() < 0.97 ? q : q - 1) : 0,
          Conferente: feito ? um(conferentes) : null, Status: feito ? 2 : 1, "Data Geracao": `${data(d)} ${hora(6, 11)}`, "Data Liberac": `${data(d)} ${hora(6, 11)}`,
          "Dt Apontamet": feito ? data(soma(d, int(0, 1))) : null, "Hr Apontamen": feito ? `${hora(12, 21)}:00` : null, "Qtd.Embalag.": p.cod === "70656" ? null : p.cx,
        });
      }
    }
    for (let k = 0; k < Math.round(int(50, 90) * ritmo); k++) {
      const p = um(produtos), tipo = um(["STOCKENTRY", "STOCKOUT", "STOCKOUT", "TRANSFERLOCATION_OUT", "TRANSFERLOCATION_ENTRY"]);
      const q = al() < 0.75 ? p.palete : int(20, p.palete);
      mov.push({ "Data criação": `${data(d)} ${hora()}:${p2(int(0, 59))}`, Produto: `${p.cod} - ${p.desc}`, Quantidade: /OUT/.test(tipo) ? -q : q, Locação: `${um(["A", "B", "C", "D"])}${p2(int(1, 12))}${p2(int(1, 5))}`, Usuário: um(operadores), Movimentação: tipo, Filial: um(["PRINCIPAL", "PRINCIPAL", "PRINCIPAL", "ARM 40"]) });
    }
    for (let k = 0; k < Math.round(int(2, 5) * ritmo); k++) {
      const nf = String(nNfFab++), turno = um(["1º TURNO", "2º TURNO", "3º TURNO"]), placa = `EXE${int(1, 9)}A${p2(int(10, 99))}`, transp = um(["FROTA MODELO", "RODO EXEMPLO"]), h = hora(6, 22), lacre = String(int(100000, 999999));
      const n = int(2, 5); let pal = 0;
      for (let j = 0; j < n; j++) {
        const p = um(produtos), np = int(2, 6); pal += np;
        rec.push({ NFT: nf, DATA: data(d), TURNO: turno, PLACA: placa, MOTORISTA: `Motorista ${int(1, 4)}`, TRANSPORTADORA: transp, "HORA SAIDA": h, "CÓDIGO": p.cod, "DESCRIÇÃO": p.desc, "QTD. ENVIADA": np * p.palete, "QTDA RECEB.": np * p.palete, PALETE: np, LACRE: lacre, "RESPONSÁVEL": "Expedição", "RESPONSÁVEL RECEB.": um(conferentes) });
      }
      resumo.push({ "N° NF": nf, DATA: data(d), ORIGEM: "FABRICA", DESTINO: "CD", VEICULO: "CARRETA", TURNO: turno, PLACA: placa, MOTORISTA: "Motorista 1", "TOTAL R$ NF": int(80000, 420000), "QTD PALETES": pal, LACRE: lacre, "RESPONSÁVEL": "Expedição" });
    }
    for (let k = 0; k < int(0, 4); k++) {
      const p = um(produtos), q = int(1, 60);
      dev.push({ "CD/ANO": `${dev.length + 1}/26`, "NF/NFD": al() < 0.5 ? String(int(30000, Math.max(30001, nNf - 1))) : String(int(1000, 9999)), "CÓDIGO": p.cod, "DESCRIÇÃO": p.desc, LOTE: `0${int(80000, 89999)}`, CLIENTE: um(clientes), "DATA CONFERÊNCIA": data(d), "QUANTIDADE    NF": q, "QUANTIDADE RECEBIDA": q - (al() < 0.1 ? 1 : 0), "CONDIÇÃO": um(["BOM", "BOM", "DESCARTE"]), "DESTINO DO PRODUTO": um(["ESTOQUE", "DESCARTE"]), "MOTIVO DA DEVOLUÇÃO": um(["RECUSA DO CLIENTE", "AVARIA NO TRANSPORTE", "PEDIDO EM DUPLICIDADE", "VALIDADE CURTA"]), OFENSOR: um(["COMERCIAL", "LOGISTICA", "TRANSPORTADORA"]), CONFERENTE: um(conferentes) });
    }
    if (al() < 0.6) { const p = um(produtos); ava.push({ "CÓDIGO": p.cod, "DESCRIÇÃO": p.desc, DATA: data(d), VALIDADE: data(soma(d, 200)), QUANTIDADE: int(1, 40), OBS: um(["EMBALAGEM DANIFICADA", "VENCIDO", "QUEDA DE PALETE"]) }); }
    if (al() < 0.5) {
      const nf = String(int(100, 999)) + i, empresa = um(["FORNECEDOR MODELO", "TERCEIRO EXEMPLO"]);
      for (let j = 0; j < int(1, 3); j++) { const p = um(produtos); ter.push({ NF: nf, EMPRESA: empresa, TRANSPORTADORA: um(transps), VEICULO: "TRUCK", PLACA: "EXE1B23", MOTORISTA: "Motorista 9", "DATA DO RECEBIMENTO": data(d), "HORÁRIO CHEGADA": hora(7, 12), "HORÁRIO SAIDA": hora(13, 17), "CÓDIGO": p.cod, "DESCRIÇÃO": p.desc, LOTE: `00${int(1000, 9999)}`, QUANTIDADE: p.palete * int(1, 4), VALIDADE: data(soma(d, 365)), DOCA: String(int(53, 88)), CONFERENTE: um(conferentes) }); }
    }
    if (al() < 0.6) { const t = int(40, 120), v = int(0, 4); inv.push({ DATA: data(d), RUA: um(["A", "B", "C", "D"]), TOTAL: t, LIMPAR: int(0, 2), "DAR ENTRADA": int(0, 2), "DIVERGÊNCIA": v, ACURACIDADE: Math.round((1 - v / t) * 10000) / 10000, CONFERENTE: um(conferentes), STATUS: "CONCLUIDO" }); }
    for (const z of ["PA", "MP_ME"]) cond.push({ ZONA: z, DATA: data(d), "HORÁRIO": "08:00", TEMPERATURA: Math.round((21 + al() * 7) * 10) / 10, UMIDADE: Math.round((0.45 + al() * 0.2) * 1000) / 1000, RUA: um(["A", "B"]), LOCAL: um(["INICIO", "FIM"]) });
  }

  const cap: Row[] = [], est: Row[] = [], mkt: Row[] = [], arm: Row[] = [];
  let palete = 700000;
  const hojeEst = new Date(fim);
  for (const c of ["A", "B", "C", "D", "E", "R"]) for (let v = 1; v <= 24; v++) for (let n = 1; n <= 5; n++) {
    const cod = `${c}${p2(v)}${p2(n)}`, inop = n === 1 && v <= 6, ocup = !inop && al() < (c === "E" ? 0.55 : 0.86);
    cap.push({ Corredor: c, Vaga: v, Nivel: n, Codigo: cod, Ocupado: ocup ? 1 : 0, "Inoperante (marque X)": inop ? "X" : null });
    if (ocup) { const p = um(produtos); est.push({ "Codigo do produto": p.cod, "Descrição": p.desc, Quantidade: al() < 0.8 ? p.palete : int(20, p.palete), "Posição de baixa": `${c}${p2(int(1, 40))}`, "Depósito": "01", "Data Requisição": data(soma(hojeEst, -int(1, 120))), "Data Validade": data(soma(hojeEst, int(30, 500))), Alocado: cod, Lote: `0${int(80000, 89999)}`, "Número Palete": String(palete++), AREA: c === "R" ? "ARM40" : al() < 0.03 ? "BLOQUEADOS" : "PRINCIPAL" }); }
  }
  for (let i = 0; i < 60; i++) mkt.push({ "Data entrada": data(soma(hojeEst, -int(1, 90))), "Código": `MK${1000 + i}`, "Descrição": `${um(["CAMISETA", "SACOLA", "DISPLAY", "COQUETELEIRA", "BANNER"])} MODELO ${i + 1}`, Categoria: um(["VESTUARIO", "PDV", "BRINDE"]), Marca: um(["MARCA A", "MARCA B"]), Quantidade: int(5, 900), "Endereço Prat.": i % 15 === 14 ? null : `${um(["A", "B", "C"])}${p2(int(1, 8))}${p2(int(1, 4))}`, NF: String(int(1000, 9999)) });
  for (let i = 0; i < 40; i++) { const p = um(produtos); arm.push({ CAIXA: String(1 + (i % 14)), "CÓDIGO": p.cod, "DESCRIÇÃO": p.desc, LOTE: `0${int(80000, 89999)}`, VALIDADE: data(soma(hojeEst, int(-30, 400))), QUANTIDADE: int(3, 90), DATA: data(soma(hojeEst, -int(1, 60))), OBS: null }); }

  // Marketing App: relatórios de endereços, saldo e movimentos; medidas; e a ficha de paletização
  const mktEnd: Row[] = [], mktSaldo: Row[] = [], mktMov: Row[] = [], mktMed: Row[] = [];
  for (const [i, m] of mkt.entries()) {
    const q = Number(m["Quantidade"]), item = { "Código": m["Código"], "Descrição": m["Descrição"] }, onde = i % 15 === 14 ? null : i % 7 === 6 ? `CF${p2(i)}` : i % 6 === 5 ? `CHÃO ${p2(int(1, 12))}` : m["Endereço Prat."];
    if (onde) mktEnd.push({ "Endereço": onde, WMS: null, ...item, Quantidade: q });
    mktSaldo.push({ ...item, Categoria: m["Categoria"], "Saldo Atual": i % 11 === 10 ? q + 3 : q, Status: "Ativo" });
    mktMed.push({ "Código": m["Código"], "Peso (g)": int(20, 900), "Altura (cm)": int(2, 40), "Largura (cm)": int(5, 30), "Comprimento (cm)": int(5, 45) });
    for (let k = 0; k < 3; k++) mktMov.push({ Data: data(soma(hojeEst, -int(0, dias))), Tipo: k ? "Saída" : "Entrada", ...item, Quantidade: int(1, 40), Documento: String(int(1000, 9999)), "Endereço": onde });
  }
  const fichas: Row[] = produtos.map((p, i) => { const camadas = um([4, 5, 6]); return { "Código": p.cod, "Un/caixa": p.cx, Lastro: Math.max(4, Math.round(p.palete / p.cx / camadas)), Camadas: camadas, Picking: `${"ABCD"[i % 4]}${p2(i % 6 + 1)}01` }; });

  return [
    { kind: "expedicao_pedidos", aba: "Planilha1", rows: pedidos },
    { kind: "expedicao_itens", aba: "Planilha1", rows: itens },
    { kind: "movimentacao", aba: "Movimentação de estoque", rows: mov },
    { kind: "recebimento", aba: "Planilha1", rows: rec },
    { kind: "recebimento_resumo", aba: "CONTROLE DE TRANSF - ENVIO", rows: resumo },
    { kind: "recebimento_terceiros", aba: "BASE", rows: ter },
    { kind: "devolucao", aba: "DEVOLUÇÃO", rows: dev },
    { kind: "avarias", aba: "BASE", rows: ava },
    { kind: "armazenagem_capacidade", aba: "Capacidade", rows: cap },
    ...(["PRINCIPAL", "ARM40", "BLOQUEADOS"] as const).map((o) => ({ kind: "armazenagem_estoque" as const, aba: o, rows: est.filter((e) => e["AREA"] === o) })),
    { kind: "estoque_marketing", aba: "Mk - Mkt", rows: mkt },
    { kind: "mkt_enderecos", aba: "Endereços", rows: mktEnd },
    { kind: "mkt_estoque_atual", aba: "Estoque atual", rows: mktSaldo },
    { kind: "mkt_movimentos", aba: "Movimentos", rows: mktMov },
    { kind: "mkt_medidas", aba: "Medidas", rows: mktMed },
    { kind: "fichas_palete", aba: "Fichas", rows: fichas },
    { kind: "arm40_unidades", aba: "BASE", rows: arm },
    { kind: "inventario_ciclico", aba: "BASE", rows: inv },
    { kind: "condicoes_ambientais", aba: "", rows: cond },
  ];
}

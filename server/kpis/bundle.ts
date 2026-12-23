/**
 * Monta o objeto DATA consumido pela página original dashboard.html --
 * sempre o período COMPLETO dos dados atualmente no banco (a filtragem por
 * data é feita inteiramente no cliente, em cima do CUBE granular; ver
 * cube.ts e o comentário de kpi_conferentes_aging em src/kpis.py sobre por
 * que esses números estáticos não são recalculáveis por filtro).
 */
import { pool } from "../db/pool.js";
import { kpiExpedicao, kpiConferentesAging } from "./expedicao.js";
import { kpiArmazenagem } from "./armazenagem.js";
import { kpiMovimentacao } from "./movimentacao.js";
import { kpiRecebimento } from "./recebimento.js";
import { kpiDevolucao, kpiAvarias } from "./devolucaoAvarias.js";
import { kpiQualidade } from "./qualidade.js";
import { indiceArmazenagem } from "./eficiencia.js";
import { kpiEstoqueMarketing } from "./estoqueMarketing.js";
import { kpiArm40Unidades } from "./arm40Unidades.js";
import { kpiRecebimentoTerceiros } from "./recebimentoTerceiros.js";
import { kpiInventarioCiclico } from "./inventarioCiclico.js";
import { kpiCondicoesAmbientais } from "./condicoesAmbientais.js";
import { lerConfig } from "./config.js";
import { mapaNomesOperadores } from "./nomesOperadores.js";

async function periodo(table: string, column: string): Promise<[string, string] | null> {
  const [[row]] = await pool.query<any[]>(
    `SELECT MIN(${column}) AS mn, MAX(${column}) AS mx FROM ${table} WHERE ${column} IS NOT NULL`
  );
  if (!row?.mn || !row?.mx) return null;
  return [String(row.mn).slice(0, 10), String(row.mx).slice(0, 10)];
}

export async function buildDashboardBundle() {
  const range = {};
  const [
    expedicao,
    qualidade,
    armazenagem,
    movimentacao,
    recebimento,
    devolucao,
    avarias,
    estoqueMarketing,
    arm40Unidades,
    recebimentoTerceiros,
    conferentesAging,
    inventarioCiclico,
    condicoesAmbientais,
    periodoExpedicao,
    periodoMovimentacao,
    config,
    nomes,
  ] = await Promise.all([
    kpiExpedicao(range),
    kpiQualidade(),
    kpiArmazenagem(),
    kpiMovimentacao(range),
    kpiRecebimento(range),
    kpiDevolucao(range),
    kpiAvarias(range),
    kpiEstoqueMarketing(),
    kpiArm40Unidades(),
    kpiRecebimentoTerceiros(range),
    kpiConferentesAging(range),
    kpiInventarioCiclico(range),
    kpiCondicoesAmbientais(range),
    periodo("pedidos", "ped_emissao"),
    periodo("movimentos", "data_valor"),
    lerConfig(),
    mapaNomesOperadores(),
  ]);

  return {
    meta: {
      gerado_em: new Date().toISOString(),
      periodo_expedicao: periodoExpedicao ?? ["", ""],
      periodo_movimentacao: periodoMovimentacao ?? ["", ""],
    },
    expedicao,
    qualidade,
    armazenagem,
    movimentacao,
    recebimento,
    devolucao,
    avarias,
    estoque_marketing: estoqueMarketing,
    arm40_unidades: arm40Unidades,
    recebimento_terceiros: recebimentoTerceiros,
    inventario_ciclico: inventarioCiclico,
    condicoes_ambientais: condicoesAmbientais,
    indices_eficiencia: {
      armazenagem: indiceArmazenagem(armazenagem),
    },
    config,
    aging_conferentes_mediano: conferentesAging.aging_por_canal,
    // operadores/conferentes sempre pelo primeiro nome: nome cru -> rótulo (server/nomes.ts)
    nomes,
  };
}

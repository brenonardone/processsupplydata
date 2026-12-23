/**
 * Monta o objeto DATA consumido pela página original dashboard.html --
 * sempre o período COMPLETO dos dados atualmente no banco (a filtragem por
 * data é feita inteiramente no cliente, em cima do CUBE granular; ver
 * cube.ts e o comentário de kpi_conferentes_aging em src/kpis.py sobre por
 * que esses números estáticos não são recalculáveis por filtro).
 */
import { linhas } from "../dados/tabelas";
import { maximo, minimo } from "./grupo";
import { kpiExpedicao, kpiConferentesAging } from "./expedicao";
import { kpiArmazenagem } from "./armazenagem";
import { kpiMovimentacao } from "./movimentacao";
import { kpiRecebimento } from "./recebimento";
import { kpiDevolucao, kpiAvarias } from "./devolucaoAvarias";
import { kpiQualidade } from "./qualidade";
import { indiceArmazenagem } from "./eficiencia";
import { kpiEstoqueMarketing } from "./estoqueMarketing";
import { kpiArm40Unidades } from "./arm40Unidades";
import { kpiRecebimentoTerceiros } from "./recebimentoTerceiros";
import { kpiInventarioCiclico } from "./inventarioCiclico";
import { kpiCondicoesAmbientais } from "./condicoesAmbientais";
import { lerConfig } from "./config";
import { mapaNomesOperadores } from "./nomesOperadores";

function periodo(tabela: string, coluna: string): [string, string] | null {
  const mn = minimo(linhas(tabela), coluna), mx = maximo(linhas(tabela), coluna);
  return mn && mx ? [String(mn).slice(0, 10), String(mx).slice(0, 10)] : null;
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

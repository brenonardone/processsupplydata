/**
 * Dados extras (além de DATA/CUBE, já carregados pelas outras abas) que o
 * Digital Twin 3D precisa: grade posição-a-posição de cada corredor, mapa
 * de estoque de marketing por endereço e o RUA_JSON do Ritmo Operacional.
 * Tudo reaproveitado dos mesmos módulos usados pelo Mapa do Galpão / Mapa
 * das Prateleiras / Exportar HTML -- nenhuma consulta SQL nova aqui.
 */
import { listarCorredores, mapaDoCorredor } from "./mapaArmazenagem.js";
import { listarEnderecosMarketing, produtosDoEnderecoMarketing } from "./mapaEstoqueMarketing.js";
import { buildRitmoBundle } from "./ritmoBundle.js";

export interface TwinProduto {
  codigo: string | null;
  descricao: string | null;
  quantidade: number;
  lote: string | null;
}

/** [vaga, nivel, flag, produtos] -- flag: 0 vazio, 1 ocupado, 2 inoperante.
 * O protótipo original distinguia um flag 3 (picking) que não existe no
 * nosso schema real (não há coluna que marque uma posição como picking),
 * então aqui toda posição inoperante fica só com flag 2. */
type PosicaoCompacta = [number, number, number, TwinProduto[]];

async function buildGrades() {
  const corredores = await listarCorredores();
  const grades: Record<string, { deep: number; vagas: number; niveis: number; pos: PosicaoCompacta[] }> = {};

  await Promise.all(
    corredores.map(async (c) => {
      const posicoes = await mapaDoCorredor(c.corredor);
      const validas = posicoes.filter((p) => p.vaga !== null && p.nivel !== null);
      if (validas.length === 0) return;

      const vagas = Math.max(...validas.map((p) => p.vaga as number));
      const niveis = Math.max(...validas.map((p) => p.nivel as number));

      // profundidade: quantas posições reais compartilham o mesmo par vaga/nível
      // (corredores drive-in, ex. R, têm várias posições com o mesmo vaga/nível).
      const porVagaNivel = new Map<string, number>();
      for (const p of validas) {
        const k = `${p.vaga}-${p.nivel}`;
        porVagaNivel.set(k, (porVagaNivel.get(k) ?? 0) + 1);
      }
      const deep = Math.max(1, ...porVagaNivel.values());

      const pos: PosicaoCompacta[] = validas.map((p) => {
        const flag = p.ocupado ? 1 : p.inoperante ? 2 : 0;
        const produtos: TwinProduto[] = p.paletes.map((pl) => ({
          codigo: pl.codigo_produto,
          descricao: pl.descricao,
          quantidade: pl.quantidade,
          lote: pl.lote,
        }));
        return [p.vaga as number, p.nivel as number, flag, produtos];
      });

      grades[c.corredor] = { deep, vagas, niveis, pos };
    })
  );

  return grades;
}

async function buildMktProdutos(enderecos: { endereco: string }[]) {
  const produtos: Record<string, Awaited<ReturnType<typeof produtosDoEnderecoMarketing>>> = {};
  await Promise.all(
    enderecos.map(async (e) => {
      produtos[e.endereco] = await produtosDoEnderecoMarketing(e.endereco);
    })
  );
  return produtos;
}

/** Monta o payload extra consumido pelo Digital Twin 3D (aba "Torre de
 * Controle 3D") -- DATA e CUBE já chegam ao cliente via /bundle e /cube
 * (mesmas rotas das outras abas), então não são duplicados aqui. */
export async function buildDigitalTwinExtra() {
  const [GRADES, MKT, RUA_BUNDLE] = await Promise.all([
    buildGrades(),
    listarEnderecosMarketing(),
    buildRitmoBundle(),
  ]);
  const MKTP = await buildMktProdutos(MKT);
  return { GRADES, MKT, MKTP, RUA: RUA_BUNDLE.rua };
}

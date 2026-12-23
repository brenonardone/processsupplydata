import { linhas } from "../dados/tabelas";

export const CONFIG_PADRAO = { km_fabrica_cd: 15, km_fabrica_cd_confirmado: false, data_inicio_historico: null as string | null,
  /** Como cada empresa aparece nas planilhas: definido pela pessoa e salvo só no aparelho. */
  codigo_fabrica: "FABRICA", codigo_cd: "CD", cliente_interno: "", prefixo_login: "" };

/** Configurações do app (uma linha só na tabela `config`). */
export function lerConfig(): typeof CONFIG_PADRAO {
  return { ...CONFIG_PADRAO, ...linhas("config")[0] };
}

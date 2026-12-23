import { pool } from "../db/pool.js";

/** Configurações da tela (tabela `configuracoes`). Hoje: distância de ida
 * fábrica (Embu-Guaçu) -> CD GLP (Itapecerica da Serra), em km. */
export async function lerConfig() {
  const [rows] = await pool.query<any[]>("SELECT chave, valor FROM configuracoes");
  const m = new Map(rows.map((r) => [r.chave, r.valor]));
  const km = Number(m.get("km_fabrica_cd"));
  return {
    km_fabrica_cd: Number.isFinite(km) && km > 0 ? km : 15,
    km_fabrica_cd_confirmado: m.get("km_fabrica_cd_confirmado") === "1",
    data_inicio_historico: /^\d{4}-\d{2}-\d{2}$/.test(String(m.get("data_inicio_historico") ?? "")) ? String(m.get("data_inicio_historico")) : null,
  };
}

export async function salvarKmFabricaCd(km: number) {
  await pool.query(
    "INSERT INTO configuracoes (chave, valor) VALUES ('km_fabrica_cd', ?), ('km_fabrica_cd_confirmado', '1') ON DUPLICATE KEY UPDATE valor = VALUES(valor)",
    [String(km)],
  );
}

export async function salvarDataInicio(data: string | null) {
  await pool.query(
    "INSERT INTO configuracoes (chave, valor) VALUES ('data_inicio_historico', ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)",
    [data ?? ""],
  );
}

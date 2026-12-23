-- Configurações simples (chave/valor) editáveis na tela por admin. Primeira:
-- distância de ida entre a fábrica (Embu-Guaçu) e o CD GLP (Itapecerica da
-- Serra), usada na medição de km rodados pelas carretas. O valor inicial (15
-- km) é uma ESTIMATIVA -- confirme no mapa e ajuste na aba Transportadoras.
CREATE TABLE IF NOT EXISTS configuracoes (
  chave VARCHAR(60) NOT NULL PRIMARY KEY,
  valor VARCHAR(255) NOT NULL,
  atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO configuracoes (chave, valor) VALUES ('km_fabrica_cd', '15'), ('km_fabrica_cd_confirmado', '0');

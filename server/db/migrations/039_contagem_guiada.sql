-- Contagem guiada por rua (aba Controles > Contagem guiada): resultado de cada palete conferido.
-- A chave é "endereço|código|lote" (+ "#n" se repetir), estável entre envios do estoque.
CREATE TABLE IF NOT EXISTS contagem_guiada (
  id INT AUTO_INCREMENT PRIMARY KEY,
  rua CHAR(1) NOT NULL,
  chave VARCHAR(140) NOT NULL,
  situacao ENUM('ok', 'div') NOT NULL,
  contado INT NOT NULL,
  conferente VARCHAR(80) NULL,
  hora DATETIME NOT NULL,
  UNIQUE KEY uq_cg_rua_chave (rua, chave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

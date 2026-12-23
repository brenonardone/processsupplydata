-- Inventário por posição de baixa (aba Controles > Contagem): cada contagem
-- é uma "ficha" de uma faixa de posições de baixa (ex. A01–A05) montada a
-- partir do estoque no momento em que foi criada -- o snapshot fica em
-- inventario_itens (sistema = quantidade do palete naquele momento), então
-- a divergência é sempre contra o que a ficha mostrou, mesmo que o estoque
-- mude depois. Contado/obs são lançados na tela ou pela ficha preenchida.
CREATE TABLE IF NOT EXISTS inventario_contagens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(80) NOT NULL,
  faixa_de VARCHAR(20) NOT NULL,
  faixa_ate VARCHAR(20) NOT NULL,
  data_contagem DATE NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'aberta',
  estoque_em DATETIME NULL,
  criado_por VARCHAR(150) NULL,
  finalizado_por VARCHAR(150) NULL,
  finalizado_em DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_inv_contagens_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inventario_itens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  contagem_id INT NOT NULL,
  ordem INT NOT NULL,
  posicao_baixa VARCHAR(20) NOT NULL,
  codigo_produto VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  tipo VARCHAR(8) NOT NULL,
  endereco VARCHAR(60) NULL,
  lote VARCHAR(60) NULL,
  validade DATE NULL,
  origem VARCHAR(20) NULL,
  sistema DECIMAL(18,4) NULL,
  contado DECIMAL(18,4) NULL,
  obs VARCHAR(255) NULL,
  contado_por VARCHAR(150) NULL,
  contado_em DATETIME NULL,
  INDEX idx_inv_itens_contagem (contagem_id, ordem),
  CONSTRAINT fk_inv_itens_contagem FOREIGN KEY (contagem_id) REFERENCES inventario_contagens(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

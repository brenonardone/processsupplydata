-- Chat interno entre usuários (mensagens diretas 1:1). Só remetente e
-- destinatário enxergam a conversa -- nem admin lê mensagens de terceiros.
-- Excluir um usuário apaga as mensagens dele (ON DELETE CASCADE).
CREATE TABLE IF NOT EXISTS chat_mensagens (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  de_id INT NOT NULL,
  para_id INT NOT NULL,
  texto VARCHAR(2000) NOT NULL,
  criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lida_em DATETIME NULL,
  KEY idx_chat_conversa (de_id, para_id, id),
  KEY idx_chat_nao_lidas (para_id, lida_em),
  CONSTRAINT fk_chat_de FOREIGN KEY (de_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_chat_para FOREIGN KEY (para_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

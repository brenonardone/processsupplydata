CREATE TABLE IF NOT EXISTS uploads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(60) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  uploaded_by INT NULL,
  rows_inserted INT NOT NULL DEFAULT 0,
  status ENUM('ok', 'error') NOT NULL DEFAULT 'ok',
  error_message TEXT NULL,
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_uploads_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

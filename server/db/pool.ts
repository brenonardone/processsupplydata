import mysql from "mysql2/promise";
import "../env.js";

export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  // Sem isso, colunas DECIMAL voltam como string (mysql2 evita perda de
  // precisão por padrão) -- quebra silenciosamente qualquer média/soma em
  // JS (Number.isFinite("5.2") é false). Nenhum valor deste projeto precisa
  // de precisão arbitrária, então convertemos direto para number.
  decimalNumbers: true,
});

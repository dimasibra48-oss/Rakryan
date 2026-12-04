import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// Pool koneksi MySQL untuk phpMyAdmin / MySQL Server
export const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'arenalapang_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// Helper untuk eksekusi query SQL dengan prepared statement
export const query = async (sql, params = []) => {
  const [results] = await pool.execute(sql, params);
  return results;
};

// Cek koneksi saat server pertama kali dijalankan
export const testConnection = async () => {
  try {
    const connection = await pool.getConnection();
    console.log(`[Database] Terhubung ke MySQL/phpMyAdmin (Database: ${process.env.DB_NAME || 'arenalapang_db'})`);
    connection.release();
    return true;
  } catch (error) {
    console.error('[Database] Gagal terhubung ke MySQL:', error.message);
    console.error('Pastikan Apache & MySQL di XAMPP sudah berjalan (Start) dan database sudah dibuat.');
    return false;
  }
};

export default {
  pool,
  query,
  testConnection,
};

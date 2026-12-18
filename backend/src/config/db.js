import mysql from 'mysql2/promise';
import env from './env.js';

export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  connectionLimit: 10,
  waitForConnections: true,
  queueLimit: 0,
  timezone: '+07:00',
  charset: 'utf8mb4',
});

/**
 * Menjalankan raw SQL terparameterisasi melalui pool atau koneksi transaksi aktif.
 * @param {string} sql
 * @param {Array<unknown>} [params=[]]
 * @param {import('mysql2/promise').PoolConnection | null} [conn=null]
 */
export async function query(sql, params = [], conn = null) {
  const executor = conn || pool;
  const [rows] = await executor.query(sql, params);
  return rows;
}

/**
 * Memeriksa konektivitas pool MySQL dengan query ringan SELECT 1.
 * @returns {Promise<boolean>}
 */
export async function pingDatabase() {
  const [rows] = await pool.query('SELECT 1 AS ok');
  return Array.isArray(rows) && rows.length > 0 && Number(rows[0].ok) === 1;
}

/**
 * Membungkus mutasi multi-tabel dalam transaksi ACID eksplisit.
 * @template T
 * @param {(conn: import('mysql2/promise').PoolConnection) => Promise<T>} callback
 * @returns {Promise<T>}
 */
export async function withTransaction(callback) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // Abaikan error sekunder saat rollback agar error asli tetap dilempar.
    }
    throw error;
  } finally {
    conn.release();
  }
}

/**
 * Menutup seluruh koneksi dalam pool MySQL saat graceful shutdown.
 */
export async function closePool() {
  await pool.end();
}

export default pool;


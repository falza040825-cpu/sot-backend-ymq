import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import env from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEMO_ACCOUNTS = Object.freeze([
  { email: 'ketua@tim.com', password: 'ketua123' },
  { email: 'copywriter@tim.com', password: 'copy123' },
  { email: 'dendi@ymq.demo', password: 'demo123' },
  { email: 'talent@tim.com', password: 'talent123' },
  { email: 'editor@tim.com', password: 'editor123' },
  { email: 'desain@tim.com', password: 'desain123' },
  { email: 'siti@ymq.demo', password: 'demo123' },
]);

const BCRYPT_COST = 10;

async function resolveDemoSqlPath() {
  const candidates = [
    path.resolve(__dirname, '../../../database/demoData.sql'),
    path.resolve(__dirname, '../../../sot_backend/database/demoData.sql'),
  ];

  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Coba kandidat path berikutnya.
    }
  }

  throw new Error(
    `File demoData.sql tidak ditemukan. Lokasi yang dicari:\n- ${candidates.join('\n- ')}`,
  );
}

async function runSeed() {
  const sqlPath = await resolveDemoSqlPath();
  const sqlContent = await fs.readFile(sqlPath, 'utf8');

  let conn;
  try {
    conn = await mysql.createConnection({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      multipleStatements: true,
      timezone: '+07:00',
      charset: 'utf8mb4',
    });

    console.log(`[db:seed] Menjalankan skema & data awal dari: ${sqlPath}`);
    await conn.query(sqlContent);

    console.log('[db:seed] Memperbarui hash bcrypt (cost=10) untuk 7 akun demo...');
    let updatedUsers = 0;
    for (const account of DEMO_ACCOUNTS) {
      const passwordHash = await bcrypt.hash(account.password, BCRYPT_COST);
      const [result] = await conn.query(
        'UPDATE users SET password_hash = ? WHERE email = ?',
        [passwordHash, account.email],
      );
      updatedUsers += result.affectedRows;
    }

    const [tables] = await conn.query(
      'SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME',
      [env.db.name],
    );
    const [[usersCount]] = await conn.query('SELECT COUNT(*) AS total FROM users');
    const [[contentsCount]] = await conn.query('SELECT COUNT(*) AS total FROM content_items');
    const [[slotsCount]] = await conn.query('SELECT COUNT(*) AS total FROM content_division_slots');
    const [[assetsCount]] = await conn.query('SELECT COUNT(*) AS total FROM media_assets');
    const [[notifsCount]] = await conn.query('SELECT COUNT(*) AS total FROM notifications');
    const [[roomsCount]] = await conn.query('SELECT COUNT(*) AS total FROM chat_rooms');
    const [[messagesCount]] = await conn.query('SELECT COUNT(*) AS total FROM chat_messages');

    console.log(`[db:seed] Selesai! Total tabel pada "${env.db.name}": ${tables.length}`);
    console.log(
      `[db:seed] Ringkasan data: users=${usersCount.total} (bcrypt updated=${updatedUsers}), content_items=${contentsCount.total}, content_division_slots=${slotsCount.total}, media_assets=${assetsCount.total}, notifications=${notifsCount.total}, chat_rooms=${roomsCount.total}, chat_messages=${messagesCount.total}`,
    );
  } finally {
    if (conn) {
      await conn.end();
    }
  }
}

runSeed().catch((error) => {
  console.error('[db:seed] Gagal menjalankan seed database:', error.message);
  process.exit(1);
});


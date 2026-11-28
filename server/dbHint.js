// Pesan bantuan yang jelas untuk setiap jenis kegagalan database.
export const DB_CODES = ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ER_NO_SUCH_TABLE']

export function dbHint(code, env = process.env) {
  const db = env.DB_DATABASE || 'basreng_ibua3prabumulih'
  switch (code) {
    case 'ECONNREFUSED':
    case 'ETIMEDOUT':
    case 'PROTOCOL_CONNECTION_LOST':
      return `MySQL belum menyala. Buka XAMPP lalu klik Start pada MySQL (cek juga port-nya sama dengan DB_PORT=${env.DB_PORT || 3306} di .env).`
    case 'ER_ACCESS_DENIED_ERROR':
      return 'Username/password MySQL salah. Cocokkan DB_USERNAME dan DB_PASSWORD di .env (XAMPP bawaan: root dan password kosong).'
    case 'ER_BAD_DB_ERROR':
      return `Database "${db}" belum ada. Buka http://localhost/phpmyadmin, buat database itu, lalu Import database/sql/basreng_ibua3prabumulih.sql.`
    case 'ER_NO_SUCH_TABLE':
      return `Database "${db}" ada tetapi tabelnya kosong. Import database/sql/basreng_ibua3prabumulih.sql lewat phpMyAdmin.`
    case 'ENOTFOUND':
      return 'DB_HOST di .env tidak ditemukan. Untuk XAMPP isi 127.0.0.1.'
    default:
      return ''
  }
}

// Diagnosa koneksi:  npm run cek
// Mengecek Node, file .env, MySQL XAMPP, database + tabel, dan port API. Menunjukkan langkah perbaikan yang tepat.
import './loadEnv.js'
import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'
import mysql from 'mysql2/promise'
import { ROOT } from './loadEnv.js'
import { dbHint } from './dbHint.js'

const env = process.env
const OK = '\u2714', NO = '\u2718', WARN = '!'
let bad = 0
const ok = (m) => console.log(`  ${OK} ${m}`)
const no = (m, fix) => { bad++; console.log(`  ${NO} ${m}`); if (fix) console.log(`      \u2192 ${fix}`) }
const warn = (m) => console.log(`  ${WARN} ${m}`)
const portOpen = (port, host = '127.0.0.1') => new Promise((res) => {
  const s = net.connect({ port, host }); s.setTimeout(1500)
  s.once('connect', () => { s.destroy(); res(true) }); s.once('error', () => res(false)); s.once('timeout', () => { s.destroy(); res(false) })
})

const TABLES = ['users', 'categories', 'products', 'product_sizes', 'carts', 'cart_items', 'orders', 'order_items', 'payments', 'personal_access_tokens']
const host = env.DB_HOST || '127.0.0.1', port = +(env.DB_PORT || 3306), dbName = env.DB_DATABASE || 'basreng_ibua3prabumulih'
const apiPort = +(env.API_PORT || 8000)

console.log('\nDiagnosa Basreng Ibu A3\n')

console.log('1. Node.js')
const major = +process.versions.node.split('.')[0]
major >= 18 ? ok(`Node ${process.versions.node}`) : no(`Node ${process.versions.node} terlalu lama`, 'Pasang Node.js 20 atau lebih baru dari https://nodejs.org')

console.log('2. File .env')
fs.existsSync(path.join(ROOT, '.env')) ? ok('.env ditemukan') : warn('.env tidak ada, memakai nilai bawaan XAMPP (root, tanpa password). Salin .env.example menjadi .env bila perlu.')
console.log(`     DB_HOST=${host}  DB_PORT=${port}  DB_DATABASE=${dbName}  DB_USERNAME=${env.DB_USERNAME || 'root'}  DB_PASSWORD=${env.DB_PASSWORD ? '(terisi)' : '(kosong)'}`)

console.log('3. MySQL XAMPP')
if (await portOpen(port, host)) ok(`MySQL menjawab di ${host}:${port}`)
else no(`Tidak ada MySQL di ${host}:${port}`, dbHint('ECONNREFUSED', env))

console.log('4. Login & database')
let conn
try {
  conn = await mysql.createConnection({ host, port, user: env.DB_USERNAME || 'root', password: env.DB_PASSWORD || '', database: dbName, connectTimeout: 4000 })
  ok(`Berhasil login dan membuka database "${dbName}"`)
} catch (e) { no(`Gagal terhubung (${e.code || e.message})`, dbHint(e.code, env)) }

if (conn) {
  console.log('5. Tabel')
  const [rows] = await conn.query('SHOW TABLES')
  const have = new Set(rows.map((r) => Object.values(r)[0]))
  const missing = TABLES.filter((t) => !have.has(t))
  if (missing.length) no(`Tabel belum ada: ${missing.join(', ')}`, dbHint('ER_NO_SUCH_TABLE', env))
  else {
    ok(`Semua ${TABLES.length} tabel ada`)
    const [[a]] = await conn.query("SELECT COUNT(*) n FROM users WHERE role='admin'")
    const [[p]] = await conn.query('SELECT COUNT(*) n FROM products')
    a.n ? ok(`Akun admin: ${a.n}`) : no('Belum ada akun admin', 'Import ulang database/sql/basreng_ibua3prabumulih.sql')
    p.n ? ok(`Produk: ${p.n}`) : warn('Belum ada produk (isi lewat panel admin)')
  }
  await conn.end()
}

console.log('6. API Node')
if (await portOpen(apiPort)) {
  try {
    const j = await (await fetch(`http://127.0.0.1:${apiPort}/api/health`)).json()
    j.ok ? ok(`API Basreng sudah menyala di port ${apiPort}`) : no(`Port ${apiPort} menjawab tapi database bermasalah: ${j.message}`)
  } catch {
    no(`Port ${apiPort} dipakai program LAIN, bukan API Basreng`, `Cari dan tutup: netstat -ano | findstr :${apiPort}  lalu taskkill /PID <nomor> /F  (sering sisa "php artisan serve")`)
  }
} else ok(`Port ${apiPort} kosong. API akan menyala otomatis bersama "npm run dev".`)

console.log(bad ? `\n${NO} Ada ${bad} masalah, perbaiki sesuai tanda panah di atas.\n` : `\n${OK} Semua siap. Jalankan: npm run dev\n`)
process.exit(bad ? 1 : 0)

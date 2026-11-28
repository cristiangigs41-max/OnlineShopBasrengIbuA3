// Backend Node.js untuk Basreng Ibu A3 -> terhubung langsung ke database MySQL `basreng_ibua3prabumulih`.
// Pengganti backend Laravel: rute & bentuk jawabannya sama, jadi tampilan React tidak perlu diubah.
//   npm run api        (http://localhost:8000/api)
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import multer from 'multer'
import bcrypt from 'bcryptjs'
import mysql from 'mysql2/promise'
import './loadEnv.js'
import { handleChat } from './chat.js'
import { DB_CODES, dbHint } from './dbHint.js'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const STORAGE = path.join(ROOT, 'storage')
const env = process.env

const pool = mysql.createPool({
  host: env.DB_HOST || '127.0.0.1', port: +(env.DB_PORT || 3306),
  user: env.DB_USERNAME || 'root', password: env.DB_PASSWORD || '',
  database: env.DB_DATABASE || 'basreng_ibua3prabumulih',
  timezone: 'Z', dateStrings: false, decimalNumbers: true, connectionLimit: 10,
})

const FLAVORS = ['Original', 'Original Daun Jeruk', 'Pedas', 'Pedas Daun Jeruk']
const DEFAULT_SIZES = [['Pack 5K', 5000], ['Pack 10K', 10000], ['1/2 Kg', 45000], ['1 Kg', 90000]]
const STATUSES = ['Pending', 'Diproses', 'Dikirim', 'Selesai', 'Dibatalkan']
const NEXT = { Pending: 'Diproses', Diproses: 'Dikirim', Dikirim: 'Selesai' }
const COD = 'COD (Bayar di Tempat)'
const MIN_ORDER = 20000
const PHONE = /^[0-9+]{9,15}$/

class HttpError extends Error { constructor(status, message) { super(message); this.status = status } }
const abort = (status, message) => { throw new HttpError(status, message) }
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
const q = async (sql, params = []) => (await pool.query(sql, params))[0]
const one = async (sql, params = []) => (await q(sql, params))[0] || null
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex')
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const iso = (d) => (d ? new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z') : null)
const int = (v) => (v !== undefined && v !== null && v !== '' && /^-?\d+$/.test(String(v)) ? parseInt(v, 10) : NaN)
const bool = (v) => ['1', 'true', 1, true, 'on'].includes(v)

/* ---------- unggah file (storage/proofs, storage/products, ...) ---------- */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024 } })
const isImage = (f) => f && /^image\/(jpeg|png|gif|webp|bmp|svg\+xml)$/.test(f.mimetype)
const saveFile = (dir, f) => {
  const ext = (path.extname(f.originalname) || '.jpg').toLowerCase().replace(/[^.a-z0-9]/g, '')
  const name = crypto.randomBytes(16).toString('hex') + ext
  fs.mkdirSync(path.join(STORAGE, dir), { recursive: true })
  fs.writeFileSync(path.join(STORAGE, dir, name), f.buffer)
  return dir + '/' + name
}

const app = express()
app.use((req, res, next) => { // CORS (React di port lain)
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})
app.use(express.json({ limit: '1mb' }))
app.use('/storage', express.static(STORAGE))

/* ---------- autentikasi (token disimpan di tabel personal_access_tokens) ---------- */
const outUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role })
async function newToken(userId) {
  const plain = crypto.randomBytes(32).toString('hex')
  await q('INSERT INTO personal_access_tokens (tokenable_type, tokenable_id, name, token, abilities, created_at, updated_at) VALUES (?,?,?,?,?,NOW(),NOW())',
    ['App\\Models\\User', userId, 'web', sha(plain), '["*"]'])
  return plain
}
const auth = wrap(async (req, res, next) => {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '')
  if (!m) abort(401, 'Unauthenticated.')
  const tok = await one('SELECT * FROM personal_access_tokens WHERE token=?', [sha(m[1])])
  if (!tok || (tok.expires_at && new Date(tok.expires_at) < new Date())) abort(401, 'Unauthenticated.')
  const user = await one('SELECT * FROM users WHERE id=?', [tok.tokenable_id])
  if (!user) abort(401, 'Unauthenticated.')
  req.user = user; req.tokenId = tok.id
  q('UPDATE personal_access_tokens SET last_used_at=NOW() WHERE id=?', [tok.id]).catch(() => {})
  next()
})
const adminOnly = (req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).json({ message: 'Akses khusus admin.' }))

/* ---------- bentuk pesanan (sama dengan Order::toApi) ---------- */
async function loadOrders(where = '1=1', params = [], tail = 'ORDER BY o.created_at DESC, o.id DESC', limit = '') {
  const rows = await q(`SELECT o.*, u.name AS customer, p.method, p.status AS pstatus, p.proof, p.delivery_proof
    FROM orders o LEFT JOIN users u ON u.id=o.user_id LEFT JOIN payments p ON p.order_id=o.id WHERE ${where} ${tail} ${limit}`, params)
  if (!rows.length) return []
  const items = await q('SELECT * FROM order_items WHERE order_id IN (?) ORDER BY id', [rows.map((r) => r.id)])
  return rows.map((o) => ({
    id: o.id, code: o.code, status: o.status, total: Number(o.total),
    latitude: o.latitude !== null ? Number(o.latitude) : null, longitude: o.longitude !== null ? Number(o.longitude) : null,
    phone: o.phone, address: o.address, created_at: iso(o.created_at),
    customer: o.customer, customer_id: o.user_id,
    payment_method: o.method, payment_status: o.pstatus, proof: o.proof, delivery_proof: o.delivery_proof,
    items: items.filter((i) => i.order_id === o.id).map((i) => ({
      product_name: i.product_name, size_label: i.size_label, flavor: i.flavor, qty: i.qty, price: i.price, subtotal: Number(i.subtotal),
    })),
  }))
}

/* ================= PUBLIK ================= */
app.get('/api/health', wrap(async (req, res) => { await q('SELECT 1'); res.json({ ok: true, database: env.DB_DATABASE || 'basreng_ibua3prabumulih' }) }))

app.get('/api/products', wrap(async (req, res) => {
  const products = await q('SELECT p.*, c.slug AS category FROM products p LEFT JOIN categories c ON c.id=p.category_id ORDER BY p.id')
  const sizes = await q('SELECT * FROM product_sizes ORDER BY price, id')
  res.json({
    flavors: FLAVORS,
    categories: await q('SELECT id, name, slug FROM categories ORDER BY name'),
    products: products.map((p) => ({
      id: p.id, name: p.name, description: p.description, image: p.image, is_active: !!p.is_active,
      category_id: p.category_id, category: p.category,
      sizes: sizes.filter((s) => s.product_id === p.id).map((s) => ({ id: s.id, label: s.label, price: s.price, stock: s.stock })),
    })),
  })
}))

app.post('/api/chat', wrap(async (req, res) => { const r = await handleChat(req.body, env); res.status(r.status || 200).json(r.json) }))

app.post('/api/register', wrap(async (req, res) => {
  const b = req.body || {}
  const name = String(b.name || '').trim(), email = String(b.email || '').trim().toLowerCase(), phone = String(b.phone || ''), pw = String(b.password || '')
  if (name.length < 3 || name.length > 100) abort(422, 'Nama minimal 3 karakter.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) abort(422, 'Email tidak valid.')
  if (!PHONE.test(phone)) abort(422, 'Nomor WhatsApp tidak valid.')
  if (pw.length < 6) abort(422, 'Password minimal 6 karakter.')
  if (pw !== String(b.password_confirmation || '')) abort(422, 'Konfirmasi password tidak sama.')
  if (await one('SELECT id FROM users WHERE email=?', [email])) abort(422, 'Email sudah terdaftar.')
  const [r] = await pool.query("INSERT INTO users (name,email,phone,role,password,created_at,updated_at) VALUES (?,?,?,'customer',?,NOW(),NOW())", [name, email, phone, await bcrypt.hash(pw, 10)])
  const user = await one('SELECT * FROM users WHERE id=?', [r.insertId])
  res.status(201).json({ token: await newToken(user.id), user: outUser(user) })
}))

app.post('/api/login', wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase(), pw = String(req.body?.password || '')
  if (!email || !pw) abort(422, 'Email dan password wajib diisi.')
  const user = await one('SELECT * FROM users WHERE email=?', [email])
  // hash dari Laravel berawalan $2y$; bcryptjs mendukungnya
  if (!user || !(await bcrypt.compare(pw, user.password))) abort(422, 'Email atau password salah.')
  res.json({ token: await newToken(user.id), user: outUser(user) })
}))

/* ================= WAJIB LOGIN ================= */
app.post('/api/logout', auth, wrap(async (req, res) => { await q('DELETE FROM personal_access_tokens WHERE id=?', [req.tokenId]); res.json({ message: 'ok' }) }))
app.get('/api/me', auth, (req, res) => res.json(outUser(req.user)))
app.put('/api/me', auth, wrap(async (req, res) => {
  const name = String(req.body?.name || '').trim(), phone = String(req.body?.phone || '')
  if (name.length < 3 || name.length > 100) abort(422, 'Nama minimal 3 karakter.')
  if (!PHONE.test(phone)) abort(422, 'Nomor WhatsApp tidak valid.')
  await q('UPDATE users SET name=?, phone=?, updated_at=NOW() WHERE id=?', [name, phone, req.user.id])
  res.json(outUser(await one('SELECT * FROM users WHERE id=?', [req.user.id])))
}))

/* ---------- keranjang (harga selalu dari database) ---------- */
async function cartPayload(userId) {
  const items = (await q(`SELECT ci.id, ci.product_size_id, ci.flavor, ci.qty, p.name AS product_name, s.label AS size_label, s.price, s.stock
    FROM carts c JOIN cart_items ci ON ci.cart_id=c.id JOIN product_sizes s ON s.id=ci.product_size_id JOIN products p ON p.id=s.product_id
    WHERE c.user_id=? ORDER BY ci.id`, [userId])).map((i) => ({ ...i, subtotal: i.price * i.qty }))
  return { items, total: items.reduce((a, i) => a + i.subtotal, 0), count: items.reduce((a, i) => a + i.qty, 0) }
}
app.get('/api/cart', auth, wrap(async (req, res) => res.json(await cartPayload(req.user.id))))

app.post('/api/cart', auth, wrap(async (req, res) => {
  const sid = int(req.body?.product_size_id), flavor = req.body?.flavor, qty = int(req.body?.qty)
  if (!(sid > 0)) abort(422, 'Ukuran produk tidak valid.')
  if (!FLAVORS.includes(flavor)) abort(422, 'Rasa tidak valid.')
  if (!(qty >= 1 && qty <= 99)) abort(422, 'Jumlah harus 1-99.')
  const size = await one('SELECT s.*, p.is_active FROM product_sizes s JOIN products p ON p.id=s.product_id WHERE s.id=?', [sid])
  if (!size) abort(422, 'Ukuran produk tidak ditemukan.')
  if (!size.is_active) abort(422, 'Produk tidak tersedia.')
  let cart = await one('SELECT * FROM carts WHERE user_id=?', [req.user.id])
  if (!cart) { const [r] = await pool.query('INSERT INTO carts (user_id,created_at,updated_at) VALUES (?,NOW(),NOW())', [req.user.id]); cart = { id: r.insertId } }
  const item = await one('SELECT * FROM cart_items WHERE cart_id=? AND product_size_id=? AND flavor=?', [cart.id, sid, flavor])
  const newQty = Math.min((item?.qty || 0) + qty, 99)
  if (newQty > size.stock) abort(422, 'Stok tidak cukup.')
  if (item) await q('UPDATE cart_items SET qty=?, updated_at=NOW() WHERE id=?', [newQty, item.id])
  else await q('INSERT INTO cart_items (cart_id,product_size_id,flavor,qty,created_at,updated_at) VALUES (?,?,?,?,NOW(),NOW())', [cart.id, sid, flavor, newQty])
  res.status(201).json(await cartPayload(req.user.id))
}))

const ownItem = async (req) => {
  const it = await one('SELECT ci.*, c.user_id, s.stock FROM cart_items ci JOIN carts c ON c.id=ci.cart_id JOIN product_sizes s ON s.id=ci.product_size_id WHERE ci.id=?', [req.params.item])
  if (!it) abort(404, 'Data tidak ditemukan.')
  if (it.user_id !== req.user.id) abort(403, 'Tidak diizinkan.')
  return it
}
app.patch('/api/cart/:item', auth, wrap(async (req, res) => {
  const it = await ownItem(req), qty = int(req.body?.qty)
  if (!(qty >= 1 && qty <= 99)) abort(422, 'Jumlah harus 1-99.')
  if (qty > it.stock) abort(422, 'Stok tidak cukup.')
  await q('UPDATE cart_items SET qty=?, updated_at=NOW() WHERE id=?', [qty, it.id])
  res.json(await cartPayload(req.user.id))
}))
app.delete('/api/cart/:item', auth, wrap(async (req, res) => {
  const it = await ownItem(req)
  await q('DELETE FROM cart_items WHERE id=?', [it.id])
  res.json(await cartPayload(req.user.id))
}))

/* ---------- pesanan & checkout ---------- */
app.get('/api/orders', auth, wrap(async (req, res) => res.json(await loadOrders('o.user_id=?', [req.user.id]))))

app.post('/api/checkout', auth, upload.single('proof'), wrap(async (req, res) => {
  const b = req.body || {}
  const phone = String(b.phone || ''), address = String(b.address || '').trim(), method = b.payment_method
  const lat = b.latitude === undefined || b.latitude === '' || b.latitude === 'null' ? null : Number(b.latitude)
  const lng = b.longitude === undefined || b.longitude === '' || b.longitude === 'null' ? null : Number(b.longitude)
  if (!PHONE.test(phone)) abort(422, 'Nomor WhatsApp tidak valid.')
  if (address.length < 10 || address.length > 500) abort(422, 'Alamat minimal 10 karakter.')
  const areaMsg = 'Lokasi antar harus berada di Kota Prabumulih, Sumatera Selatan.'
  if (lat !== null && !(lat >= -3.56 && lat <= -3.30)) abort(422, areaMsg)
  if (lng !== null && !(lng >= 104.08 && lng <= 104.38)) abort(422, areaMsg)
  if (!['Transfer Bank', 'QRIS', COD].includes(method)) abort(422, 'Metode pembayaran tidak valid.')
  const file = req.file
  if (method !== COD) {
    if (!file) abort(422, 'Bukti pembayaran wajib diunggah.')
    if (!isImage(file)) abort(422, 'Bukti pembayaran harus berupa gambar.')
  }

  const conn = await pool.getConnection()
  let orderId
  try {
    await conn.beginTransaction()
    const [[cart]] = await conn.query('SELECT * FROM carts WHERE user_id=?', [req.user.id])
    const [cis] = cart ? await conn.query('SELECT * FROM cart_items WHERE cart_id=?', [cart.id]) : [[]]
    if (!cis.length) abort(422, 'Keranjang kosong.')
    let total = 0; const lines = []
    for (const ci of cis) {
      const [[s]] = await conn.query('SELECT s.*, p.name AS pname, p.is_active FROM product_sizes s JOIN products p ON p.id=s.product_id WHERE s.id=? FOR UPDATE', [ci.product_size_id])
      if (!s || !s.is_active) abort(422, 'Ada produk yang sudah tidak tersedia.')
      if (s.stock < ci.qty) abort(422, `Stok ${s.pname} ${s.label} tidak cukup.`)
      await conn.query('UPDATE product_sizes SET stock=stock-?, updated_at=NOW() WHERE id=?', [ci.qty, s.id])
      const sub = s.price * ci.qty; total += sub
      lines.push([s.id, s.pname, s.label, ci.flavor, ci.qty, s.price, sub])
    }
    if (total < MIN_ORDER) abort(422, 'Minimum belanja Rp' + MIN_ORDER.toLocaleString('id-ID') + '.')
    const [o] = await conn.query("INSERT INTO orders (code,user_id,phone,address,latitude,longitude,status,total,created_at,updated_at) VALUES ('TMP',?,?,?,?,?,'Pending',?,NOW(),NOW())",
      [req.user.id, phone, address, lat, lng, total])
    orderId = o.insertId
    await conn.query('UPDATE orders SET code=? WHERE id=?', ['A3-' + String(orderId).padStart(4, '0'), orderId])
    for (const l of lines) await conn.query('INSERT INTO order_items (order_id,product_size_id,product_name,size_label,flavor,qty,price,subtotal,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,NOW(),NOW())', [orderId, ...l])
    const proofPath = file && method !== COD ? saveFile('proofs', file) : null
    await conn.query("INSERT INTO payments (order_id,method,amount,status,proof,created_at,updated_at) VALUES (?,?,?,'Belum Dibayar',?,NOW(),NOW())", [orderId, method, total, proofPath])
    await conn.query('DELETE FROM cart_items WHERE cart_id=?', [cart.id])
    await conn.commit()
  } catch (e) { await conn.rollback(); throw e } finally { conn.release() }
  res.status(201).json((await loadOrders('o.id=?', [orderId]))[0])
}))

/* ================= ADMIN ================= */
const admin = express.Router()
admin.use(auth, adminOnly)
app.use('/api/admin', admin)

admin.get('/stats', wrap(async (req, res) => {
  const day = (d) => d.toISOString().slice(0, 10)
  const days = [...Array(7)].map((_, i) => day(new Date(Date.now() - (6 - i) * 864e5)))
  const byDay = await q("SELECT DATE(created_at) AS d, SUM(total) AS t FROM orders WHERE status<>'Dibatalkan' AND created_at >= ? GROUP BY DATE(created_at)", [days[0] + ' 00:00:00'])
  const map = Object.fromEntries(byDay.map((r) => [day(new Date(r.d)), Number(r.t)]))
  const top = await q(`SELECT oi.product_name, oi.size_label, SUM(oi.qty) AS qty FROM order_items oi JOIN orders o ON o.id=oi.order_id
    WHERE o.status<>'Dibatalkan' GROUP BY oi.product_name, oi.size_label ORDER BY qty DESC LIMIT 5`)
  res.json({
    products: (await one('SELECT COUNT(*) n FROM products')).n,
    customers: (await one("SELECT COUNT(*) n FROM users WHERE role='customer'")).n,
    orders: (await one('SELECT COUNT(*) n FROM orders')).n,
    revenue: Number((await one("SELECT COALESCE(SUM(total),0) t FROM orders WHERE status<>'Dibatalkan'")).t),
    sales: days.map((d) => ({ date: d, total: map[d] || 0 })),
    latest: await loadOrders('1=1', [], 'ORDER BY o.created_at DESC, o.id DESC', 'LIMIT 5'),
    top: top.map((t) => ({ name: `${t.product_name} ${t.size_label}`, qty: Number(t.qty) })),
  })
}))

admin.get('/orders', wrap(async (req, res) => res.json(await loadOrders())))

admin.post('/orders/:id/delivery-proof', upload.single('proof'), wrap(async (req, res) => {
  const o = (await loadOrders('o.id=?', [req.params.id]))[0] || abort(404, 'Data tidak ditemukan.')
  if (o.payment_method !== COD) abort(422, 'Hanya pesanan COD yang memerlukan bukti ini.')
  if (o.status !== 'Dikirim') abort(422, 'Bukti bayar COD bisa diunggah saat pesanan sedang dikirim.')
  if (!req.file) abort(422, 'Pilih foto bukti pembayaran.')
  if (!isImage(req.file)) abort(422, 'Bukti harus berupa gambar.')
  await q('UPDATE payments SET delivery_proof=?, updated_at=NOW() WHERE order_id=?', [saveFile('delivery-proofs', req.file), o.id])
  res.json((await loadOrders('o.id=?', [o.id]))[0])
}))

admin.patch('/orders/:id/status', wrap(async (req, res) => {
  const to = req.body?.status
  if (!STATUSES.includes(to)) abort(422, 'Status tidak valid.')
  const o = (await loadOrders('o.id=?', [req.params.id]))[0] || abort(404, 'Data tidak ditemukan.')
  if (to !== o.status) {
    if (o.status === 'Selesai') abort(422, 'Pesanan yang sudah selesai tidak bisa diubah.')
    if (o.status === 'Dibatalkan') abort(422, 'Pesanan yang dibatalkan tidak bisa dibuka kembali.')
    if (to !== 'Dibatalkan' && NEXT[o.status] !== to) abort(422, 'Urutan status: Pending → Diproses → Dikirim → Selesai.')
    if (to === 'Selesai' && o.payment_method === COD && !o.delivery_proof) abort(422, 'Admin wajib mengunggah bukti pembayaran COD dulu.')
  }
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    if (to === 'Dibatalkan' && o.status !== 'Dibatalkan') { // kembalikan stok
      const [its] = await conn.query('SELECT product_size_id, qty FROM order_items WHERE order_id=? AND product_size_id IS NOT NULL', [o.id])
      for (const it of its) await conn.query('UPDATE product_sizes SET stock=stock+? WHERE id=?', [it.qty, it.product_size_id])
    }
    await conn.query('UPDATE orders SET status=?, updated_at=NOW() WHERE id=?', [to, o.id])
    if (to === 'Selesai') await conn.query("UPDATE payments SET status='Dibayar', paid_at=NOW(), updated_at=NOW() WHERE order_id=?", [o.id])
    await conn.commit()
  } catch (e) { await conn.rollback(); throw e } finally { conn.release() }
  res.json((await loadOrders('o.id=?', [o.id]))[0])
}))

admin.get('/customers', wrap(async (req, res) => res.json(await q(`SELECT u.id, u.name, u.email, u.phone, u.created_at,
  (SELECT COUNT(*) FROM orders o WHERE o.user_id=u.id) AS orders_count FROM users u WHERE u.role='customer' ORDER BY u.created_at DESC, u.id DESC`))))

admin.get('/report', wrap(async (req, res) => {
  const { from, to } = req.query
  if (!from || !to || isNaN(Date.parse(from)) || isNaN(Date.parse(to))) abort(422, 'Tanggal tidak valid.')
  if (to < from) abort(422, 'Tanggal akhir harus sama atau setelah tanggal awal.')
  const orders = await loadOrders("o.status='Selesai' AND DATE(o.created_at)>=? AND DATE(o.created_at)<=?", [from, to])
  res.json({ count: orders.length, total: orders.reduce((a, o) => a + o.total, 0), orders })
}))

/* ---- kategori ---- */
admin.get('/categories', wrap(async (req, res) => res.json(await q(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id=c.id) AS products_count FROM categories c ORDER BY c.name`))))
const catName = async (req, ignoreId = 0) => {
  const name = String(req.body?.name || '').trim()
  if (!name || name.length > 80) abort(422, 'Nama kategori wajib diisi (maks. 80 karakter).')
  if (await one('SELECT id FROM categories WHERE name=? AND id<>?', [name, ignoreId])) abort(422, 'Nama kategori sudah dipakai.')
  return name
}
admin.post('/categories', wrap(async (req, res) => {
  const name = await catName(req)
  const [r] = await pool.query('INSERT INTO categories (name,slug,created_at,updated_at) VALUES (?,?,NOW(),NOW())', [name, slug(name)])
  res.status(201).json(await one('SELECT * FROM categories WHERE id=?', [r.insertId]))
}))
admin.put('/categories/:id', wrap(async (req, res) => {
  const c = await one('SELECT * FROM categories WHERE id=?', [req.params.id]) || abort(404, 'Data tidak ditemukan.')
  const name = await catName(req, c.id)
  await q('UPDATE categories SET name=?, slug=?, updated_at=NOW() WHERE id=?', [name, slug(name), c.id])
  res.json(await one('SELECT * FROM categories WHERE id=?', [c.id]))
}))
admin.delete('/categories/:id', wrap(async (req, res) => {
  const c = await one('SELECT * FROM categories WHERE id=?', [req.params.id]) || abort(404, 'Data tidak ditemukan.')
  if (await one('SELECT id FROM products WHERE category_id=? LIMIT 1', [c.id])) abort(422, 'Kategori masih memiliki produk.')
  await q('DELETE FROM categories WHERE id=?', [c.id])
  res.json({ message: 'ok' })
}))

/* ---- produk ---- */
const productInput = async (req) => {
  const b = req.body || {}
  const name = String(b.name || '').trim(), description = b.description ? String(b.description) : null
  if (!name || name.length > 120) abort(422, 'Nama produk wajib diisi (maks. 120 karakter).')
  if (description && description.length > 1000) abort(422, 'Deskripsi maksimal 1000 karakter.')
  const cid = int(b.category_id)
  if (!(cid > 0) || !(await one('SELECT id FROM categories WHERE id=?', [cid]))) abort(422, 'Kategori tidak valid.')
  if (req.file && !isImage(req.file)) abort(422, 'Foto harus berupa gambar.')
  const d = { name, description, category_id: cid }
  if (b.is_active !== undefined) d.is_active = bool(b.is_active) ? 1 : 0
  if (req.file) d.image = saveFile('products', req.file)
  return d
}
const productOut = async (id) => ({ ...(await one('SELECT * FROM products WHERE id=?', [id])), sizes: await q('SELECT * FROM product_sizes WHERE product_id=? ORDER BY price', [id]) })
admin.post('/products', upload.single('image'), wrap(async (req, res) => {
  const d = await productInput(req), cols = Object.keys(d)
  const [r] = await pool.query(`INSERT INTO products (${cols.join(',')},created_at,updated_at) VALUES (${cols.map(() => '?').join(',')},NOW(),NOW())`, cols.map((c) => d[c]))
  for (const [label, price] of DEFAULT_SIZES) await q('INSERT INTO product_sizes (product_id,label,price,stock,created_at,updated_at) VALUES (?,?,?,0,NOW(),NOW())', [r.insertId, label, price])
  res.status(201).json(await productOut(r.insertId))
}))
admin.post('/products/:id', upload.single('image'), wrap(async (req, res) => {
  const p = await one('SELECT id FROM products WHERE id=?', [req.params.id]) || abort(404, 'Data tidak ditemukan.')
  const d = await productInput(req), cols = Object.keys(d)
  await q(`UPDATE products SET ${cols.map((c) => c + '=?').join(',')}, updated_at=NOW() WHERE id=?`, [...cols.map((c) => d[c]), p.id])
  res.json(await productOut(p.id))
}))
admin.delete('/products/:id', wrap(async (req, res) => {
  const p = await one('SELECT id FROM products WHERE id=?', [req.params.id]) || abort(404, 'Data tidak ditemukan.')
  await q('DELETE FROM products WHERE id=?', [p.id]) // ukuran ikut terhapus; riwayat pesanan tetap
  res.json({ message: 'ok' })
}))
admin.put('/sizes/:id', wrap(async (req, res) => {
  const s = await one('SELECT id FROM product_sizes WHERE id=?', [req.params.id]) || abort(404, 'Data tidak ditemukan.')
  const price = int(req.body?.price), stock = int(req.body?.stock)
  if (!(price >= 0 && price <= 100000000)) abort(422, 'Harga tidak valid.')
  if (!(stock >= 0 && stock <= 1000000)) abort(422, 'Stok tidak valid.')
  await q('UPDATE product_sizes SET price=?, stock=?, updated_at=NOW() WHERE id=?', [price, stock, s.id])
  res.json(await one('SELECT * FROM product_sizes WHERE id=?', [s.id]))
}))

/* ---------- penanganan error ---------- */
app.use('/api', (req, res) => res.status(404).json({ message: 'Rute tidak ditemukan.' }))
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message })
  if (err instanceof multer.MulterError) return res.status(422).json({ message: err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran file maksimal 3 MB.' : err.message })
  console.error(err)
  const dbDown = DB_CODES.includes(err.code)
  res.status(500).json({ message: dbDown ? 'Database bermasalah (' + err.code + '). ' + dbHint(err.code, env) : 'Terjadi kesalahan server.' })
})

process.on('unhandledRejection', (e) => console.error('Kesalahan tak tertangani:', e?.message || e)) // server tidak ikut mati
process.on('uncaughtException', (e) => console.error('Kesalahan:', e?.message || e))
const PORT = +(env.API_PORT || 8000)
pool.query('SELECT 1 FROM users LIMIT 1').then(
  () => console.log('✔ Terhubung ke database MySQL:', env.DB_DATABASE || 'basreng_ibua3prabumulih'),
  (e) => console.error('✘ GAGAL terhubung ke MySQL (' + e.code + '). ' + (dbHint(e.code, env) || e.message)),
)
app.listen(PORT, () => console.log(`API berjalan di http://localhost:${PORT}/api`)).on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `✘ Port ${PORT} sudah dipakai program lain (mungkin API yang sama sudah jalan). Tutup dulu, atau ganti API_PORT di .env` : e)
  process.exit(1)
})

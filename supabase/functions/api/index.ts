// @ts-nocheck
// Backend Basreng Ibu A3 sebagai Supabase Edge Function (Postgres, skema `shop`).
// Rute & bentuk jawaban sama dengan server/api.js (versi MySQL), jadi tampilan React tidak berubah.
import postgres from 'npm:postgres@3.4.5'
import bcrypt from 'npm:bcryptjs@3.0.2'
import { buildSystem, fallbackReply, askFree } from './chatCore.js'

const env = Deno.env.toObject()
const num = (x) => Number(x)
const sql = postgres(env.SUPABASE_DB_URL, {
  max: 3, prepare: false, idle_timeout: 20,
  types: {
    bigint: { to: 20, from: [20], serialize: (x) => '' + x, parse: num },
    numeric: { to: 1700, from: [1700], serialize: (x) => '' + x, parse: num },
  },
})

const FLAVORS = ['Original', 'Original Daun Jeruk', 'Pedas', 'Pedas Daun Jeruk']
const DEFAULT_SIZES = [['Pack 5K', 5000], ['Pack 10K', 10000], ['1/2 Kg', 45000], ['1 Kg', 90000]]
const STATUSES = ['Pending', 'Diproses', 'Dikirim', 'Selesai', 'Dibatalkan']
const NEXT = { Pending: 'Diproses', Diproses: 'Dikirim', Dikirim: 'Selesai' }
const COD = 'COD (Bayar di Tempat)'
const MIN_ORDER = 20000
const PHONE = /^[0-9+]{9,15}$/
const BUCKET = 'uploads'

class HttpError extends Error { constructor(status, message) { super(message); this.status = status } }
const abort = (status, message) => { throw new HttpError(status, message) }
const q = (text, params = [], db = sql) => db.unsafe(text, params)
const one = async (text, params = [], db = sql) => (await q(text, params, db))[0] || null
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')
const randHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('')
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const iso = (d) => (d ? new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z') : null)
const int = (v) => (v !== undefined && v !== null && v !== '' && /^-?\d+$/.test(String(v)) ? parseInt(v, 10) : NaN)
const bool = (v) => ['1', 'true', 1, true, 'on'].includes(v)
const isImage = (f) => f && /^image\/(jpeg|png|gif|webp|bmp)$/.test(f.type)
const fixTs = (o) => { for (const k of ['created_at', 'updated_at', 'paid_at']) if (o && k in o) o[k] = iso(o[k]); return o }

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
}
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

/* ---------- unggah foto ke Supabase Storage ---------- */
async function saveFile(dir, f) {
  const ext = ((f.name || '').match(/\.[A-Za-z0-9]+$/)?.[0] || '.jpg').toLowerCase()
  const name = dir + '/' + randHex(16) + ext
  const r = await fetch(`${env.SUPABASE_URL}/storage/v1/object/${BUCKET}/${name}`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': f.type || 'image/jpeg', 'x-upsert': 'false' },
    body: await f.arrayBuffer(),
  })
  if (!r.ok) throw new Error('Upload gagal: ' + r.status)
  return name
}

async function readBody(req) {
  const ct = req.headers.get('content-type') || ''
  if (ct.includes('multipart/form-data')) {
    const fd = await req.formData(), body = {}; let file = null
    for (const [k, v] of fd.entries()) {
      if (typeof v === 'string') body[k] = v
      else { if (v.size > 3 * 1024 * 1024) abort(422, 'Ukuran file maksimal 3 MB.'); file = v; body[k] = v }
    }
    return { body, file }
  }
  if (ct.includes('json')) { try { return { body: await req.json(), file: null } } catch { /* kosong */ } }
  return { body: {}, file: null }
}

/* ---------- autentikasi ---------- */
const outUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role })
async function newToken(userId) {
  const plain = randHex(32)
  await q("INSERT INTO shop.personal_access_tokens (tokenable_type, tokenable_id, name, token, abilities) VALUES ($1,$2,'web',$3,'[\"*\"]')", ['App\\Models\\User', userId, await sha(plain)])
  return plain
}
async function authenticate(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.get('x-user-token') || req.headers.get('authorization') || '')
  if (!m) abort(401, 'Unauthenticated.')
  const tok = await one('SELECT * FROM shop.personal_access_tokens WHERE token=$1', [await sha(m[1])])
  if (!tok || (tok.expires_at && new Date(tok.expires_at) < new Date())) abort(401, 'Unauthenticated.')
  const user = await one('SELECT * FROM shop.users WHERE id=$1', [tok.tokenable_id])
  if (!user) abort(401, 'Unauthenticated.')
  q('UPDATE shop.personal_access_tokens SET last_used_at=now() WHERE id=$1', [tok.id]).catch(() => {})
  return { user, tokenId: tok.id }
}

/* ---------- bentuk pesanan ---------- */
async function loadOrders(where = 'true', params = [], tail = 'ORDER BY o.created_at DESC, o.id DESC', limit = '') {
  const rows = await q(`SELECT o.*, u.name AS customer, p.method, p.status AS pstatus, p.proof, p.delivery_proof
    FROM shop.orders o LEFT JOIN shop.users u ON u.id=o.user_id LEFT JOIN shop.payments p ON p.order_id=o.id WHERE ${where} ${tail} ${limit}`, params)
  if (!rows.length) return []
  const items = await q('SELECT * FROM shop.order_items WHERE order_id = ANY($1::bigint[]) ORDER BY id', [rows.map((r) => r.id)])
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

async function cartPayload(userId) {
  const items = (await q(`SELECT ci.id, ci.product_size_id, ci.flavor, ci.qty, p.name AS product_name, s.label AS size_label, s.price, s.stock
    FROM shop.carts c JOIN shop.cart_items ci ON ci.cart_id=c.id JOIN shop.product_sizes s ON s.id=ci.product_size_id JOIN shop.products p ON p.id=s.product_id
    WHERE c.user_id=$1 ORDER BY ci.id`, [userId])).map((i) => ({ ...i, subtotal: i.price * i.qty }))
  return { items, total: items.reduce((a, i) => a + i.subtotal, 0), count: items.reduce((a, i) => a + i.qty, 0) }
}

/* ---------- chatbot & peta ---------- */
async function handleChat(body) {
  const msgs = Array.isArray(body?.messages) ? body.messages : []
  const clean = msgs.filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }))
  while (clean.length && clean[0].role !== 'user') clean.shift()
  if (!clean.length || clean[clean.length - 1].role !== 'user') return json({ message: 'Pesan kosong.' }, 400)
  const last = clean[clean.length - 1].content, shop = body.shop || {}, key = env.ANTHROPIC_API_KEY, system = buildSystem(shop)
  if (key) {
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 1500, system, messages: clean }), signal: AbortSignal.timeout(45000),
      })
      if (!res.ok) throw new Error('AI ' + res.status)
      const data = await res.json()
      const reply = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim()
      if (reply) return json({ reply, mode: 'ai' })
    } catch { /* lanjut */ }
  }
  try { return json({ reply: await askFree(system, clean), mode: 'ai' }) } catch { return json({ reply: fallbackReply(last, shop), mode: 'offline', needKey: !key }) }
}
const COORD = [/@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/, /!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/, /[?&](?:q|ll|query|destination|center)=(-?\d{1,3}\.\d+)(?:,|%2C)(-?\d{1,3}\.\d+)/]
async function resolveMap(link) {
  let u
  try { u = new URL(String(link)) } catch { return json({ message: 'Link tidak valid.' }, 400) }
  if (u.protocol !== 'https:' || !/^((www|maps)\.)?google\.(com|co\.id)$|^(maps\.app\.)?goo\.gl$/.test(u.hostname)) return json({ message: 'Hanya link Google Maps.' }, 400)
  try {
    const res = await fetch(u, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; A3Maps/1.0)', 'accept-language': 'id' }, signal: AbortSignal.timeout(15000) })
    const html = (await res.text()).slice(0, 400000)
    for (const re of COORD) { const m = res.url.match(re) || html.match(re); if (m) return json({ url: res.url, lat: +m[1], lng: +m[2] }) }
    return json({ url: res.url })
  } catch { return json({ message: 'Gagal membuka link.' }, 502) }
}

/* ================= ROUTER ================= */
async function route(req, method, path, ctx) {
  const { body, file } = ctx
  const m = (re) => re.exec(path)
  let r

  if (method === 'GET' && path === '/health') { await q('SELECT 1'); return json({ ok: true, database: 'supabase' }) }

  if (method === 'GET' && path === '/products') {
    const products = await q('SELECT p.*, c.slug AS category FROM shop.products p LEFT JOIN shop.categories c ON c.id=p.category_id ORDER BY p.id')
    const sizes = await q('SELECT * FROM shop.product_sizes ORDER BY price, id')
    return json({
      flavors: FLAVORS,
      categories: await q('SELECT id, name, slug FROM shop.categories ORDER BY name'),
      products: products.map((p) => ({
        id: p.id, name: p.name, description: p.description, image: p.image, is_active: !!p.is_active,
        category_id: p.category_id, category: p.category,
        sizes: sizes.filter((s) => s.product_id === p.id).map((s) => ({ id: s.id, label: s.label, price: s.price, stock: s.stock })),
      })),
    })
  }
  if (method === 'POST' && path === '/chat') return handleChat(body)
  if (method === 'POST' && path === '/maps-resolve') return resolveMap(body?.url)

  if (method === 'POST' && path === '/register') {
    const b = body || {}
    const name = String(b.name || '').trim(), email = String(b.email || '').trim().toLowerCase(), phone = String(b.phone || ''), pw = String(b.password || '')
    if (name.length < 3 || name.length > 100) abort(422, 'Nama minimal 3 karakter.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) abort(422, 'Email tidak valid.')
    if (!PHONE.test(phone)) abort(422, 'Nomor WhatsApp tidak valid.')
    if (pw.length < 6) abort(422, 'Password minimal 6 karakter.')
    if (pw !== String(b.password_confirmation || '')) abort(422, 'Konfirmasi password tidak sama.')
    if (await one('SELECT id FROM shop.users WHERE email=$1', [email])) abort(422, 'Email sudah terdaftar.')
    const user = await one("INSERT INTO shop.users (name,email,phone,role,password) VALUES ($1,$2,$3,'customer',$4) RETURNING *", [name, email, phone, await bcrypt.hash(pw, 10)])
    return json({ token: await newToken(user.id), user: outUser(user) }, 201)
  }
  if (method === 'POST' && path === '/login') {
    const email = String(body?.email || '').trim().toLowerCase(), pw = String(body?.password || '')
    if (!email || !pw) abort(422, 'Email dan password wajib diisi.')
    const user = await one('SELECT * FROM shop.users WHERE email=$1', [email])
    if (!user || !(await bcrypt.compare(pw, user.password))) abort(422, 'Email atau password salah.')
    return json({ token: await newToken(user.id), user: outUser(user) })
  }

  /* ---- wajib login ---- */
  const { user, tokenId } = await authenticate(req)

  if (method === 'POST' && path === '/logout') { await q('DELETE FROM shop.personal_access_tokens WHERE id=$1', [tokenId]); return json({ message: 'ok' }) }
  if (method === 'GET' && path === '/me') return json(outUser(user))
  if (method === 'PUT' && path === '/me') {
    const name = String(body?.name || '').trim(), phone = String(body?.phone || '')
    if (name.length < 3 || name.length > 100) abort(422, 'Nama minimal 3 karakter.')
    if (!PHONE.test(phone)) abort(422, 'Nomor WhatsApp tidak valid.')
    return json(outUser(await one('UPDATE shop.users SET name=$1, phone=$2, updated_at=now() WHERE id=$3 RETURNING *', [name, phone, user.id])))
  }

  if (method === 'GET' && path === '/cart') return json(await cartPayload(user.id))
  if (method === 'POST' && path === '/cart') {
    const sid = int(body?.product_size_id), flavor = body?.flavor, qty = int(body?.qty)
    if (!(sid > 0)) abort(422, 'Ukuran produk tidak valid.')
    if (!FLAVORS.includes(flavor)) abort(422, 'Rasa tidak valid.')
    if (!(qty >= 1 && qty <= 99)) abort(422, 'Jumlah harus 1-99.')
    const size = await one('SELECT s.*, p.is_active FROM shop.product_sizes s JOIN shop.products p ON p.id=s.product_id WHERE s.id=$1', [sid])
    if (!size) abort(422, 'Ukuran produk tidak ditemukan.')
    if (!size.is_active) abort(422, 'Produk tidak tersedia.')
    let cart = await one('SELECT * FROM shop.carts WHERE user_id=$1', [user.id])
    if (!cart) cart = await one('INSERT INTO shop.carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET updated_at=now() RETURNING *', [user.id])
    const item = await one('SELECT * FROM shop.cart_items WHERE cart_id=$1 AND product_size_id=$2 AND flavor=$3', [cart.id, sid, flavor])
    const newQty = Math.min((item?.qty || 0) + qty, 99)
    if (newQty > size.stock) abort(422, 'Stok tidak cukup.')
    if (item) await q('UPDATE shop.cart_items SET qty=$1, updated_at=now() WHERE id=$2', [newQty, item.id])
    else await q('INSERT INTO shop.cart_items (cart_id,product_size_id,flavor,qty) VALUES ($1,$2,$3,$4)', [cart.id, sid, flavor, newQty])
    return json(await cartPayload(user.id), 201)
  }
  if ((r = m(/^\/cart\/(\d+)$/)) && (method === 'PATCH' || method === 'DELETE')) {
    const it = await one('SELECT ci.*, c.user_id, s.stock FROM shop.cart_items ci JOIN shop.carts c ON c.id=ci.cart_id JOIN shop.product_sizes s ON s.id=ci.product_size_id WHERE ci.id=$1', [r[1]])
    if (!it) abort(404, 'Data tidak ditemukan.')
    if (it.user_id !== user.id) abort(403, 'Tidak diizinkan.')
    if (method === 'PATCH') {
      const qty = int(body?.qty)
      if (!(qty >= 1 && qty <= 99)) abort(422, 'Jumlah harus 1-99.')
      if (qty > it.stock) abort(422, 'Stok tidak cukup.')
      await q('UPDATE shop.cart_items SET qty=$1, updated_at=now() WHERE id=$2', [qty, it.id])
    } else await q('DELETE FROM shop.cart_items WHERE id=$1', [it.id])
    return json(await cartPayload(user.id))
  }

  if (method === 'GET' && path === '/orders') return json(await loadOrders('o.user_id=$1', [user.id]))

  if (method === 'POST' && path === '/checkout') {
    const b = body || {}
    const phone = String(b.phone || ''), address = String(b.address || '').trim(), method_ = b.payment_method
    const lat = b.latitude === undefined || b.latitude === '' || b.latitude === 'null' ? null : Number(b.latitude)
    const lng = b.longitude === undefined || b.longitude === '' || b.longitude === 'null' ? null : Number(b.longitude)
    if (!PHONE.test(phone)) abort(422, 'Nomor WhatsApp tidak valid.')
    if (address.length < 10 || address.length > 500) abort(422, 'Alamat minimal 10 karakter.')
    const areaMsg = 'Lokasi antar harus berada di Kota Prabumulih, Sumatera Selatan.'
    if (lat !== null && !(lat >= -3.56 && lat <= -3.30)) abort(422, areaMsg)
    if (lng !== null && !(lng >= 104.08 && lng <= 104.38)) abort(422, areaMsg)
    if (!['Transfer Bank', 'QRIS', COD].includes(method_)) abort(422, 'Metode pembayaran tidak valid.')
    if (method_ !== COD) {
      if (!file) abort(422, 'Bukti pembayaran wajib diunggah.')
      if (!isImage(file)) abort(422, 'Bukti pembayaran harus berupa gambar.')
    }
    const proofPath = file && method_ !== COD ? await saveFile('proofs', file) : null
    const orderId = await sql.begin(async (tx) => {
      const cart = await one('SELECT * FROM shop.carts WHERE user_id=$1', [user.id], tx)
      const cis = cart ? await q('SELECT * FROM shop.cart_items WHERE cart_id=$1', [cart.id], tx) : []
      if (!cis.length) abort(422, 'Keranjang kosong.')
      let total = 0; const lines = []
      for (const ci of cis) {
        const s = await one('SELECT s.*, p.name AS pname, p.is_active FROM shop.product_sizes s JOIN shop.products p ON p.id=s.product_id WHERE s.id=$1 FOR UPDATE OF s', [ci.product_size_id], tx)
        if (!s || !s.is_active) abort(422, 'Ada produk yang sudah tidak tersedia.')
        if (s.stock < ci.qty) abort(422, `Stok ${s.pname} ${s.label} tidak cukup.`)
        await q('UPDATE shop.product_sizes SET stock=stock-$1, updated_at=now() WHERE id=$2', [ci.qty, s.id], tx)
        const sub = s.price * ci.qty; total += sub
        lines.push([s.id, s.pname, s.label, ci.flavor, ci.qty, s.price, sub])
      }
      if (total < MIN_ORDER) abort(422, 'Minimum belanja Rp' + MIN_ORDER.toLocaleString('id-ID') + '.')
      const o = await one("INSERT INTO shop.orders (code,user_id,phone,address,latitude,longitude,status,total) VALUES ($1,$2,$3,$4,$5,$6,'Pending',$7) RETURNING id",
        ['TMP' + randHex(6), user.id, phone, address, lat, lng, total], tx)
      await q('UPDATE shop.orders SET code=$1 WHERE id=$2', ['A3-' + String(o.id).padStart(4, '0'), o.id], tx)
      for (const l of lines) await q('INSERT INTO shop.order_items (order_id,product_size_id,product_name,size_label,flavor,qty,price,subtotal) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [o.id, ...l], tx)
      await q("INSERT INTO shop.payments (order_id,method,amount,status,proof) VALUES ($1,$2,$3,'Belum Dibayar',$4)", [o.id, method_, total, proofPath], tx)
      await q('DELETE FROM shop.cart_items WHERE cart_id=$1', [cart.id], tx)
      return o.id
    })
    return json((await loadOrders('o.id=$1', [orderId]))[0], 201)
  }

  /* ================= ADMIN ================= */
  if (!path.startsWith('/admin/')) return json({ message: 'Rute tidak ditemukan.' }, 404)
  if (user.role !== 'admin') return json({ message: 'Akses khusus admin.' }, 403)
  const a = path.slice(6)

  if (method === 'GET' && a === '/stats') {
    const day = (d) => d.toISOString().slice(0, 10)
    const days = [...Array(7)].map((_, i) => day(new Date(Date.now() - (6 - i) * 864e5)))
    const byDay = await q("SELECT to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS d, SUM(total) AS t FROM shop.orders WHERE status<>'Dibatalkan' AND created_at >= $1::timestamptz GROUP BY 1", [days[0] + 'T00:00:00Z'])
    const map = Object.fromEntries(byDay.map((x) => [x.d, Number(x.t)]))
    const top = await q(`SELECT oi.product_name, oi.size_label, SUM(oi.qty) AS qty FROM shop.order_items oi JOIN shop.orders o ON o.id=oi.order_id
      WHERE o.status<>'Dibatalkan' GROUP BY oi.product_name, oi.size_label ORDER BY qty DESC LIMIT 5`)
    return json({
      products: (await one('SELECT COUNT(*) n FROM shop.products')).n,
      customers: (await one("SELECT COUNT(*) n FROM shop.users WHERE role='customer'")).n,
      orders: (await one('SELECT COUNT(*) n FROM shop.orders')).n,
      revenue: Number((await one("SELECT COALESCE(SUM(total),0) t FROM shop.orders WHERE status<>'Dibatalkan'")).t),
      sales: days.map((d) => ({ date: d, total: map[d] || 0 })),
      latest: await loadOrders('true', [], 'ORDER BY o.created_at DESC, o.id DESC', 'LIMIT 5'),
      top: top.map((t) => ({ name: `${t.product_name} ${t.size_label}`, qty: Number(t.qty) })),
    })
  }
  if (method === 'GET' && a === '/orders') return json(await loadOrders())

  if (method === 'POST' && (r = /^\/orders\/(\d+)\/delivery-proof$/.exec(a))) {
    const o = (await loadOrders('o.id=$1', [r[1]]))[0] || abort(404, 'Data tidak ditemukan.')
    if (o.payment_method !== COD) abort(422, 'Hanya pesanan COD yang memerlukan bukti ini.')
    if (o.status !== 'Dikirim') abort(422, 'Bukti bayar COD bisa diunggah saat pesanan sedang dikirim.')
    if (!file) abort(422, 'Pilih foto bukti pembayaran.')
    if (!isImage(file)) abort(422, 'Bukti harus berupa gambar.')
    await q('UPDATE shop.payments SET delivery_proof=$1, updated_at=now() WHERE order_id=$2', [await saveFile('delivery-proofs', file), o.id])
    return json((await loadOrders('o.id=$1', [o.id]))[0])
  }
  if (method === 'PATCH' && (r = /^\/orders\/(\d+)\/status$/.exec(a))) {
    const to = body?.status
    if (!STATUSES.includes(to)) abort(422, 'Status tidak valid.')
    const o = (await loadOrders('o.id=$1', [r[1]]))[0] || abort(404, 'Data tidak ditemukan.')
    if (to !== o.status) {
      if (o.status === 'Selesai') abort(422, 'Pesanan yang sudah selesai tidak bisa diubah.')
      if (o.status === 'Dibatalkan') abort(422, 'Pesanan yang dibatalkan tidak bisa dibuka kembali.')
      if (to !== 'Dibatalkan' && NEXT[o.status] !== to) abort(422, 'Urutan status: Pending → Diproses → Dikirim → Selesai.')
      if (to === 'Selesai' && o.payment_method === COD && !o.delivery_proof) abort(422, 'Admin wajib mengunggah bukti pembayaran COD dulu.')
    }
    await sql.begin(async (tx) => {
      if (to === 'Dibatalkan' && o.status !== 'Dibatalkan') {
        const its = await q('SELECT product_size_id, qty FROM shop.order_items WHERE order_id=$1 AND product_size_id IS NOT NULL', [o.id], tx)
        for (const it of its) await q('UPDATE shop.product_sizes SET stock=stock+$1 WHERE id=$2', [it.qty, it.product_size_id], tx)
      }
      await q('UPDATE shop.orders SET status=$1, updated_at=now() WHERE id=$2', [to, o.id], tx)
      if (to === 'Selesai') await q("UPDATE shop.payments SET status='Dibayar', paid_at=now(), updated_at=now() WHERE order_id=$1", [o.id], tx)
    })
    return json((await loadOrders('o.id=$1', [o.id]))[0])
  }

  if (method === 'GET' && a === '/customers') return json((await q(`SELECT u.id, u.name, u.email, u.phone, u.created_at,
    (SELECT COUNT(*) FROM shop.orders o WHERE o.user_id=u.id) AS orders_count FROM shop.users u WHERE u.role='customer' ORDER BY u.created_at DESC, u.id DESC`)).map(fixTs))

  if (method === 'GET' && a === '/report') {
    const u = new URL(req.url), from = u.searchParams.get('from'), to = u.searchParams.get('to')
    if (!from || !to || isNaN(Date.parse(from)) || isNaN(Date.parse(to))) abort(422, 'Tanggal tidak valid.')
    if (to < from) abort(422, 'Tanggal akhir harus sama atau setelah tanggal awal.')
    const orders = await loadOrders("o.status='Selesai' AND (o.created_at AT TIME ZONE 'UTC')::date>=$1::date AND (o.created_at AT TIME ZONE 'UTC')::date<=$2::date", [from, to])
    return json({ count: orders.length, total: orders.reduce((x, o) => x + o.total, 0), orders })
  }

  /* ---- kategori ---- */
  if (method === 'GET' && a === '/categories') return json((await q('SELECT c.*, (SELECT COUNT(*) FROM shop.products p WHERE p.category_id=c.id) AS products_count FROM shop.categories c ORDER BY c.name')).map(fixTs))
  const catName = async (ignoreId = 0) => {
    const name = String(body?.name || '').trim()
    if (!name || name.length > 80) abort(422, 'Nama kategori wajib diisi (maks. 80 karakter).')
    if (await one('SELECT id FROM shop.categories WHERE name=$1 AND id<>$2', [name, ignoreId])) abort(422, 'Nama kategori sudah dipakai.')
    return name
  }
  if (method === 'POST' && a === '/categories') {
    const name = await catName()
    return json(fixTs(await one('INSERT INTO shop.categories (name,slug) VALUES ($1,$2) RETURNING *', [name, slug(name)])), 201)
  }
  if ((r = /^\/categories\/(\d+)$/.exec(a))) {
    const c = await one('SELECT * FROM shop.categories WHERE id=$1', [r[1]]) || abort(404, 'Data tidak ditemukan.')
    if (method === 'PUT') {
      const name = await catName(c.id)
      return json(fixTs(await one('UPDATE shop.categories SET name=$1, slug=$2, updated_at=now() WHERE id=$3 RETURNING *', [name, slug(name), c.id])))
    }
    if (method === 'DELETE') {
      if (await one('SELECT id FROM shop.products WHERE category_id=$1 LIMIT 1', [c.id])) abort(422, 'Kategori masih memiliki produk.')
      await q('DELETE FROM shop.categories WHERE id=$1', [c.id])
      return json({ message: 'ok' })
    }
  }

  /* ---- produk ---- */
  const productInput = async () => {
    const b = body || {}
    const name = String(b.name || '').trim(), description = b.description ? String(b.description) : null
    if (!name || name.length > 120) abort(422, 'Nama produk wajib diisi (maks. 120 karakter).')
    if (description && description.length > 1000) abort(422, 'Deskripsi maksimal 1000 karakter.')
    const cid = int(b.category_id)
    if (!(cid > 0) || !(await one('SELECT id FROM shop.categories WHERE id=$1', [cid]))) abort(422, 'Kategori tidak valid.')
    if (file && !isImage(file)) abort(422, 'Foto harus berupa gambar.')
    const d = { name, description, category_id: cid }
    if (b.is_active !== undefined) d.is_active = bool(b.is_active) ? 1 : 0
    if (file) d.image = await saveFile('products', file)
    return d
  }
  const productOut = async (id) => ({ ...fixTs(await one('SELECT * FROM shop.products WHERE id=$1', [id])), sizes: (await q('SELECT * FROM shop.product_sizes WHERE product_id=$1 ORDER BY price', [id])).map(fixTs) })
  if (method === 'POST' && a === '/products') {
    const d = await productInput(), cols = Object.keys(d)
    const p = await one(`INSERT INTO shop.products (${cols.join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING id`, cols.map((c) => d[c]))
    for (const [label, price] of DEFAULT_SIZES) await q('INSERT INTO shop.product_sizes (product_id,label,price,stock) VALUES ($1,$2,$3,0)', [p.id, label, price])
    return json(await productOut(p.id), 201)
  }
  if ((r = /^\/products\/(\d+)$/.exec(a))) {
    const p = await one('SELECT id FROM shop.products WHERE id=$1', [r[1]]) || abort(404, 'Data tidak ditemukan.')
    if (method === 'POST') {
      const d = await productInput(), cols = Object.keys(d)
      await q(`UPDATE shop.products SET ${cols.map((c, i) => `${c}=$${i + 1}`).join(',')}, updated_at=now() WHERE id=$${cols.length + 1}`, [...cols.map((c) => d[c]), p.id])
      return json(await productOut(p.id))
    }
    if (method === 'DELETE') { await q('DELETE FROM shop.products WHERE id=$1', [p.id]); return json({ message: 'ok' }) }
  }
  if (method === 'PUT' && (r = /^\/sizes\/(\d+)$/.exec(a))) {
    const s = await one('SELECT id FROM shop.product_sizes WHERE id=$1', [r[1]]) || abort(404, 'Data tidak ditemukan.')
    const price = int(body?.price), stock = int(body?.stock)
    if (!(price >= 0 && price <= 100000000)) abort(422, 'Harga tidak valid.')
    if (!(stock >= 0 && stock <= 1000000)) abort(422, 'Stok tidak valid.')
    return json(fixTs(await one('UPDATE shop.product_sizes SET price=$1, stock=$2, updated_at=now() WHERE id=$3 RETURNING *', [price, stock, s.id])))
  }
  return json({ message: 'Rute tidak ditemukan.' }, 404)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  try {
    const path = new URL(req.url).pathname.replace(/^\/(functions\/v1\/)?api(?=\/|$)/, '').replace(/\/+$/, '') || '/'
    const ctx = req.method === 'GET' || req.method === 'DELETE' ? { body: {}, file: null } : await readBody(req)
    return await route(req, req.method, path, ctx)
  } catch (e) {
    if (e instanceof HttpError) return json({ message: e.message }, e.status)
    console.error(e)
    return json({ message: 'Terjadi kesalahan server.' }, 500)
  }
})

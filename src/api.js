// Alamat backend API Node.js (database MySQL: basreng_ibua3prabumulih). Mode demo/penyimpanan lokal sudah dihapus:
// semua data WAJIB lewat backend + database. '/api' diteruskan Vite ke http://127.0.0.1:8000 (lihat vite.config.js).
export const API = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')
export const FILES = import.meta.env.VITE_FILES_URL || API.replace(/\/api\/?$/, '') + '/storage/'
export const mediaUrl = (img) => (img.startsWith('/media/') ? import.meta.env.BASE_URL + img.slice(1) : /^(data:|https?:|\/)/.test(img) ? img : FILES + img)

const KEY = 'a3_token'
// Sesi login disimpan di sessionStorage: otomatis keluar saat tab/browser ditutup, jadi halaman awal selalu menampilkan Masuk/Daftar.
export const getToken = () => { try { return sessionStorage.getItem(KEY) } catch { return null } }
export const setToken = (t) => { try { localStorage.removeItem(KEY); localStorage.removeItem('a3_refresh'); if (t) sessionStorage.setItem(KEY, t); else { sessionStorage.removeItem(KEY); sessionStorage.removeItem('a3_refresh') } } catch { /* abaikan */ } }

export async function api(path, opts = {}) {
  let { method = 'GET', body } = opts
  if (body && !(body instanceof FormData) && Object.values(body).some((v) => v instanceof File)) { // ada unggahan file
    const fd = new FormData(); Object.entries(body).forEach(([k, v]) => v != null && fd.append(k, v)); body = fd
  }
  const headers = { Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = 'Bearer ' + token
  const isForm = body instanceof FormData
  if (body && !isForm) headers['Content-Type'] = 'application/json'
  const init = { method, headers, body: body ? (isForm ? body : JSON.stringify(body)) : undefined }
  // Permintaan GET diulang beberapa kali: saat web baru dibuka, API otomatis masih butuh beberapa detik untuk siap.
  const tries = method === 'GET' ? 8 : 1
  let res, data
  for (let i = 1; ; i++) {
    let problem = null
    try {
      res = await fetch(API + path, init)
      data = await res.json().catch(() => null)
      // 502/503/504, atau 500 tanpa JSON = proxy Vite tidak bisa menjangkau API (API mati / belum siap)
      if ([502, 503, 504].includes(res.status) || (res.status >= 500 && data === null)) problem = 'api'
    } catch {
      problem = 'web' // fetch gagal total: server web (Vite) sendiri tidak terjangkau
    }
    if (!problem) break
    if (i >= tries) {
      throw Object.assign(new Error(problem === 'api'
        ? 'API belum menyala. Jalankan ulang web (JALANKAN.bat atau npm run dev) lalu cek http://localhost:8000/api/health. Kalau masih gagal, jalankan: npm run cek'
        : 'Tidak bisa menghubungi server web. Pastikan jendela JALANKAN.bat / npm run dev masih terbuka.'), { status: 0 })
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  if (!res.ok) {
    const first = data?.errors && Object.values(data.errors)[0]?.[0]
    throw Object.assign(new Error(first || data?.message || 'Terjadi kesalahan (' + res.status + ')'), { status: res.status })
  }
  return data
}

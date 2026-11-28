import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'
import { spawn } from 'node:child_process'
import net from 'node:net'
import { chatMiddleware } from './server/chat.js'

// Endpoint chatbot AI (/ai-chat) ikut berjalan di `npm run dev` dan `npm run preview`.
const aiChat = (env) => ({
  name: 'ai-chat',
  configureServer(s) { s.middlewares.use(chatMiddleware(env)) }, // jangan di-return (Vite menganggap fungsi balikan sebagai hook)
  configurePreviewServer(s) { s.middlewares.use(chatMiddleware(env)) },
})


// ---- API Node ikut menyala otomatis bersama `npm run dev` / `npm run preview` ----
// Jadi tidak perlu lagi menyalakan API di terminal terpisah. Kalau API sudah jalan, dipakai ulang.
// Matikan dengan API_AUTOSTART=0 di .env.
const portOpen = (port) => new Promise((resolve) => {
  const s = net.connect({ port, host: '127.0.0.1' })
  s.setTimeout(800)
  s.once('connect', () => { s.destroy(); resolve(true) })
  s.once('error', () => resolve(false))
  s.once('timeout', () => { s.destroy(); resolve(false) })
})

let apiChild = null
let apiStopping = false
let apiRestarts = 0
const stopApi = () => { apiStopping = true; if (apiChild) { apiChild.kill(); apiChild = null } }
process.on('exit', stopApi)
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stopApi(); process.exit(0) })

async function launchApi(env) {
  const port = +(env.API_PORT || 8000)
  if (apiChild || apiStopping) return
  if (await portOpen(port)) {
    try {
      const j = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json()
      if (j?.ok) console.log(`[API] sudah berjalan di port ${port}, dipakai ulang.`)
      else throw new Error('bukan API Basreng')
    } catch {
      console.error(`[API] \u2718 Port ${port} dipakai program LAIN (bukan API Basreng, mungkin sisa "php artisan serve"). Tutup program itu atau ganti API_PORT di .env, lalu jalankan ulang.`)
    }
    return
  }
  console.log(`[API] menyalakan API Node di port ${port} ...`)
  apiChild = spawn(process.execPath, ['server/api.js'], { cwd: process.cwd(), env, stdio: 'inherit', windowsHide: true })
  apiChild.on('exit', (code) => {
    apiChild = null
    if (apiStopping) return
    if (++apiRestarts > 10) return console.error('[API] \u2718 berhenti berulang kali, tidak dinyalakan lagi. Jalankan `npm run cek` untuk diagnosa.')
    console.error(`[API] berhenti (kode ${code}), dinyalakan lagi dalam 2 detik...`)
    setTimeout(() => launchApi(env), 2000)
  })
}
const apiAutoStart = (env) => ({
  name: 'api-autostart',
  configureServer() { if (env.API_AUTOSTART !== '0') launchApi(env) },
  configurePreviewServer() { if (env.API_AUTOSTART !== '0') launchApi(env) },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') } // baca ANTHROPIC_API_KEY dari .env
  const proxy = { // API Node (server/api.js) + file unggahan, lewat satu alamat -> tanpa masalah CORS/port
    '/api': { target: 'http://127.0.0.1:' + (env.API_PORT || 8000), changeOrigin: true },
    '/storage': { target: 'http://127.0.0.1:' + (env.API_PORT || 8000), changeOrigin: true },
  }
  return {
    server: { proxy },
    preview: { proxy },
    base: env.BASE_PATH || '/', // GitHub Pages: diisi otomatis oleh workflow (/nama-repo/)
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      aiChat(env),
      apiAutoStart(env),
    ],
  }
})

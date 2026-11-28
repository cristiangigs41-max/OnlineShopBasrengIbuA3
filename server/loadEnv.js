// Membaca file .env sendiri (tanpa flag --env-file), jadi API tetap jalan di Node versi lama
// dan tidak crash kalau .env belum ada. Nilai yang sudah ada di environment tidak ditimpa.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

export function loadEnv(file = path.join(ROOT, '.env')) {
  let text
  try { text = fs.readFileSync(file, 'utf8') } catch { return false }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const i = line.indexOf('=')
    if (i < 1) continue
    const key = line.slice(0, i).trim()
    let val = line.slice(i + 1).trim()
    if (/^(['"]).*\1$/.test(val)) val = val.slice(1, -1)
    if (process.env[key] === undefined) process.env[key] = val
  }
  return true
}

loadEnv()

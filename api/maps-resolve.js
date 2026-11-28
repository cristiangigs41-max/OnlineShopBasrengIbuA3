// Fungsi serverless Vercel: ubah link pendek Google Maps menjadi koordinat.
import { resolveMap } from '../server/chat.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  let body = req.body
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
  const { status, json } = await resolveMap(body?.url)
  res.status(status).json(json)
}

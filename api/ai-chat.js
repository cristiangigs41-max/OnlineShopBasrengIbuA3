/* global process */
// Fungsi serverless Vercel untuk chatbot. Kunci ANTHROPIC_API_KEY dibaca dari Environment Variables Vercel (opsional).
import { handleChat } from '../server/chat.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  let body = req.body
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
  const { status, json } = await handleChat(body || {}, process.env)
  res.status(status).json(json)
}

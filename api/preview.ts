import type { VercelRequest, VercelResponse } from '@vercel/node'

/** Prévia de referências via oEmbed público (TikTok e YouTube não pedem token). */
const PROVEDORES: { teste: RegExp; endpoint: string }[] = [
  { teste: /(^|\.)tiktok\.com$/, endpoint: 'https://www.tiktok.com/oembed?url=' },
  { teste: /(^|\.)(youtube\.com|youtu\.be)$/, endpoint: 'https://www.youtube.com/oembed?format=json&url=' },
]

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const url = String(req.query.url ?? '')
  let host: string
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return res.status(400).json({ erro: 'url inválida' })
  }
  const provedor = PROVEDORES.find((p) => p.teste.test(host))
  if (!provedor) return res.status(200).json({ titulo: null, thumbnail_url: null })

  try {
    const r = await fetch(provedor.endpoint + encodeURIComponent(url), { headers: { 'user-agent': 'mi-content-manager' } })
    if (!r.ok) return res.status(200).json({ titulo: null, thumbnail_url: null })
    const j = (await r.json()) as { title?: string; thumbnail_url?: string }
    res.setHeader('cache-control', 's-maxage=86400')
    return res.status(200).json({ titulo: j.title?.slice(0, 200) ?? null, thumbnail_url: j.thumbnail_url ?? null })
  } catch {
    return res.status(200).json({ titulo: null, thumbnail_url: null })
  }
}

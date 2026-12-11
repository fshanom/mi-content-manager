import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

/**
 * Galeria compartilhada por link (/g/<código>), sem login.
 *   GET /api/galeria-publica?token=… → { titulo, tipo, briefing, encontro, capa_ref_id, referencias }
 * Só entrega o necessário pra ver: nada de quem criou, integrantes ou conteúdo ligado.
 * Imagens enviadas (bucket privado "anexos") saem com link temporário de 2 h.
 */
const VALIDADE_IMAGEM = 2 * 60 * 60

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-robots-tag', 'noindex, nofollow')
  if (req.method !== 'GET') return res.status(405).json({ erro: 'use GET' })

  const token = String(req.query.token ?? '')
  if (token.length < 20) return res.status(404).json({ erro: 'Esse link não vale mais.' })

  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  const { data: g } = await supabase
    .from('galerias')
    .select('id, titulo, tipo, briefing, capa_ref_id, encontro_id')
    .eq('link_publico', token)
    .maybeSingle()
  if (!g) return res.status(404).json({ erro: 'Esse link não vale mais.' })

  const [{ data: refs }, { data: encontro }] = await Promise.all([
    supabase
      .from('referencias')
      .select('id, url, arquivo_path, plataforma, titulo, nota, etiquetas, embed_url, thumbnail_url')
      .eq('galeria_id', g.id)
      .order('created_at', { ascending: false }),
    g.encontro_id ? supabase.from('encontros').select('titulo, inicio').eq('id', g.encontro_id).maybeSingle() : Promise.resolve({ data: null }),
  ])

  const caminhos = (refs ?? []).map((r) => r.arquivo_path).filter((x): x is string => !!x)
  const assinados: Record<string, string> = {}
  if (caminhos.length) {
    const { data } = await supabase.storage.from('anexos').createSignedUrls(caminhos, VALIDADE_IMAGEM)
    for (const d of data ?? []) if (d.path && d.signedUrl) assinados[d.path] = d.signedUrl
  }

  return res.status(200).json({
    titulo: g.titulo,
    tipo: g.tipo,
    briefing: g.briefing,
    encontro: encontro ? { titulo: encontro.titulo, inicio: encontro.inicio } : null,
    capa_ref_id: g.capa_ref_id,
    referencias: (refs ?? []).map((r) => ({
      id: r.id,
      url: r.url,
      plataforma: r.plataforma,
      titulo: r.titulo,
      nota: r.nota,
      etiquetas: r.etiquetas ?? [],
      embed_url: r.embed_url,
      imagem: r.arquivo_path ? (assinados[r.arquivo_path] ?? null) : r.thumbnail_url,
    })),
  })
}

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

/**
 * Captura de ideias pelo Atalho do iPhone (menu de compartilhar do Insta/TikTok).
 * Autenticação: token pessoal do integrante (RPC meu_token_captura) em `Authorization: Bearer <token>`.
 *
 *   GET  /api/captura?url=…  → { titulo, plataforma }   (sugestão de título pro Atalho mostrar)
 *   POST /api/captura        → { url, titulo?, formato?, redes? } cria a ideia e a referência
 */

const FORMATOS: Record<string, string> = {
  video_curto: 'video_curto', 'video curto': 'video_curto',
  video_longo: 'video_longo', 'video longo': 'video_longo',
  carrossel: 'carrossel', foto: 'foto', story: 'story', outro: 'outro',
}
const REDES = ['instagram', 'tiktok', 'youtube']
const REDES_PADRAO = ['instagram', 'tiktok']

const OEMBED: { teste: RegExp; endpoint: string }[] = [
  { teste: /(^|\.)tiktok\.com$/, endpoint: 'https://www.tiktok.com/oembed?url=' },
  { teste: /(^|\.)(youtube\.com|youtu\.be)$/, endpoint: 'https://www.youtube.com/oembed?format=json&url=' },
]

/** minúsculas, sem acento e sem espaços nas pontas ("Vídeo curto " → "video curto") */
const normalizar = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

function plataformaDe(url: string): 'instagram' | 'tiktok' | 'youtube' | 'outro' {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    if (host.endsWith('instagram.com')) return 'instagram'
    if (host.endsWith('tiktok.com')) return 'tiktok'
    if (host.endsWith('youtube.com') || host === 'youtu.be') return 'youtube'
  } catch { /* url inválida */ }
  return 'outro'
}

/** O compartilhamento costuma mandar "texto + link": pega a primeira URL. */
function extrairUrl(entrada: unknown): string | null {
  const m = String(entrada ?? '').match(/https?:\/\/[^\s]+/)
  return m ? m[0] : null
}

async function previa(url: string): Promise<{ titulo: string | null; thumbnail_url: string | null }> {
  const vazio = { titulo: null, thumbnail_url: null }
  let host: string
  try { host = new URL(url).hostname.replace(/^www\./, '') } catch { return vazio }
  const provedor = OEMBED.find((p) => p.teste.test(host))
  if (!provedor) return vazio
  try {
    const r = await fetch(provedor.endpoint + encodeURIComponent(url), { headers: { 'user-agent': 'mi-content-manager' } })
    if (!r.ok) return vazio
    const j = (await r.json()) as { title?: string; thumbnail_url?: string }
    return { titulo: j.title?.slice(0, 200) ?? null, thumbnail_url: j.thumbnail_url ?? null }
  } catch {
    return vazio
  }
}

/** Atalhos mandam a lista como array, ou como texto separado por linha/vírgula. */
function listaDeRedes(entrada: unknown): string[] {
  const bruto = Array.isArray(entrada) ? entrada : String(entrada ?? '').split(/[\n,;]+/)
  const redes = bruto.map(normalizar).filter((r) => REDES.includes(r))
  return redes.length ? [...new Set(redes)] : REDES_PADRAO
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('cache-control', 'no-store')

  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return res.status(401).json({ erro: 'faltou o token' })

  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  const { data: dono } = await supabase.from('tokens_captura').select('membro_id').eq('token', token).maybeSingle()
  if (!dono) return res.status(401).json({ erro: 'token inválido' })

  if (req.method === 'GET') {
    // Se o Atalho não codificar o link, o "&" dele quebra a query: tenta também a query crua.
    const queryCrua = String(req.url ?? '').split('?').slice(1).join('?')
    const url = extrairUrl(req.query.url) ?? extrairUrl(decodificar(queryCrua))
    // `recebido` ajuda a ver no celular o que o Atalho mandou (a rota já exige o token)
    if (!url) return res.status(400).json({ erro: 'url inválida', recebido: req.query.url ?? null, bruto: req.url ?? null })
    const { titulo } = await previa(url)
    return res.status(200).json({ url, titulo, plataforma: plataformaDe(url) })
  }

  if (req.method !== 'POST') return res.status(405).json({ erro: 'use GET ou POST' })

  const corpo = (typeof req.body === 'string' ? safeJson(req.body) : req.body) ?? {}
  const url = extrairUrl(corpo.url)
  if (!url) return res.status(400).json({ erro: 'url inválida', recebido: corpo.url ?? null })

  const formato = corpo.formato ? FORMATOS[normalizar(corpo.formato)] : 'video_curto'
  if (!formato) return res.status(400).json({ erro: `formato inválido: ${corpo.formato}` })
  const redes = listaDeRedes(corpo.redes)

  const plataforma = plataformaDe(url)
  const sugestao = await previa(url)
  const titulo = String(corpo.titulo ?? '').trim().slice(0, 200) || sugestao.titulo || 'Ideia sem título'

  const { data: conteudo, error } = await supabase
    .from('conteudos')
    .insert({ titulo, formato, redes, status: 'ideia', criado_por: dono.membro_id })
    .select('id, titulo')
    .single()
  if (error || !conteudo) return res.status(500).json({ erro: error?.message ?? 'não salvou' })

  const { error: erroRef } = await supabase
    .from('referencias')
    .insert({ conteudo_id: conteudo.id, url, plataforma, titulo: sugestao.titulo, thumbnail_url: sugestao.thumbnail_url })
  if (erroRef) {
    await supabase.from('conteudos').delete().eq('id', conteudo.id)
    return res.status(500).json({ erro: erroRef.message })
  }

  return res.status(200).json({ ok: true, id: conteudo.id, titulo: conteudo.titulo })
}

function decodificar(s: string) {
  try { return decodeURIComponent(s) } catch { return s }
}

function safeJson(s: string) {
  try { return JSON.parse(s) } catch { return null }
}

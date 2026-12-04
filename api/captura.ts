import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

/**
 * Captura de ideias pelo Atalho do iPhone (menu de compartilhar do Insta/TikTok).
 * Autenticação: token pessoal do integrante (RPC meu_token_captura) em `Authorization: Bearer <token>`.
 *
 *   GET  /api/captura?url=…  → { titulo, plataforma }   (sugestão de título pro Atalho mostrar)
 *   POST /api/captura        → { url, titulo?, formato?, redes? } cria a ideia e a referência
 *
 * Vídeo (compartilhado do Fotos, pra análise completa sem depender de baixar do Insta):
 *   POST { acao: 'preparar_video', nome? } → { upload_url, caminho }  (o Atalho faz PUT do arquivo no upload_url)
 *   POST { video: caminho, url?, titulo?, formato?, redes? } → cria a ideia com o vídeo e já pede a análise
 */

const FORMATOS: Record<string, string> = {
  video_curto: 'video_curto', 'video curto': 'video_curto',
  video_longo: 'video_longo', 'video longo': 'video_longo',
  carrossel: 'carrossel', foto: 'foto', story: 'story', outro: 'outro',
}
const REDES = ['instagram', 'tiktok', 'youtube']
const REDES_PADRAO = ['instagram', 'tiktok']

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

/** Base do próprio app (pra chamar /api/previa, que tem a lógica de capa/título/player). */
const base = (req: VercelRequest) => `${req.headers['x-forwarded-proto'] ?? 'http'}://${req.headers.host}`

type Previa = { titulo: string | null; embed_url: string | null }

/** Sugestão de título e player, pela /api/previa (mesmo token). Nunca derruba a captura. */
async function previa(req: VercelRequest, token: string, url: string): Promise<Previa> {
  try {
    const r = await fetch(`${base(req)}/api/previa?url=${encodeURIComponent(url)}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(9000) })
    if (!r.ok) return { titulo: null, embed_url: null }
    const j = (await r.json()) as Previa
    return { titulo: j.titulo ?? null, embed_url: j.embed_url ?? null }
  } catch {
    return { titulo: null, embed_url: null }
  }
}

/** Guarda a capa da referência (baixa e grava no app). */
async function guardarCapa(req: VercelRequest, token: string, referenciaId: string) {
  try {
    await fetch(`${base(req)}/api/previa`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ referencia_id: referenciaId }),
      signal: AbortSignal.timeout(12000),
    })
  } catch {
    /* sem capa: o app oferece "Trocar capa" */
  }
}

/** Acorda o agente de análise (a fila já foi criada). Nunca derruba a captura. */
async function acordarAnalise(req: VercelRequest, token: string, conteudoId: string) {
  try {
    await fetch(`${base(req)}/api/analisar`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ conteudo_id: conteudoId }),
      signal: AbortSignal.timeout(9000),
    })
  } catch {
    /* fica na fila: a varredura de hora em hora pega */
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
    if (!url) return res.status(400).json({ erro: 'url inválida', recebido: req.query.url ?? null })
    const { titulo } = await previa(req, token, url)
    return res.status(200).json({ url, titulo, plataforma: plataformaDe(url) })
  }

  if (req.method !== 'POST') return res.status(405).json({ erro: 'use GET ou POST' })

  const corpo = (typeof req.body === 'string' ? safeJson(req.body) : req.body) ?? {}

  // 1º passo do vídeo: endereço temporário pro Atalho mandar o arquivo direto pro Storage
  // (a Vercel só aceita corpo de até ~4 MB; um Reel passa disso fácil)
  if (corpo.acao === 'preparar_video') {
    const ext = String(corpo.nome ?? '').match(/\.(mp4|mov|m4v|webm)$/i)?.[1]?.toLowerCase() ?? 'mov'
    const caminho = `atalho/${dono.membro_id}/${crypto.randomUUID()}.${ext}`
    const { data, error } = await supabase.storage.from('videos').createSignedUploadUrl(caminho)
    if (error || !data) return res.status(500).json({ erro: error?.message ?? 'não deu pra preparar o envio' })
    return res.status(200).json({ upload_url: data.signedUrl, caminho })
  }

  const video = corpo.video ? String(corpo.video) : null
  if (video && !video.startsWith(`atalho/${dono.membro_id}/`)) return res.status(400).json({ erro: 'vídeo inválido' })
  const url = extrairUrl(corpo.url)
  if (!url && !video) return res.status(400).json({ erro: 'url inválida', recebido: corpo.url ?? null })

  const formato = corpo.formato ? FORMATOS[normalizar(corpo.formato)] : 'video_curto'
  if (!formato) return res.status(400).json({ erro: `formato inválido: ${corpo.formato}` })
  const redes = listaDeRedes(corpo.redes)

  const plataforma = url ? plataformaDe(url) : null
  const sugestao = url ? await previa(req, token, url) : { titulo: null, embed_url: null }
  const titulo = String(corpo.titulo ?? '').trim().slice(0, 200) || sugestao.titulo || 'Ideia sem título'

  const { data: conteudo, error } = await supabase
    .from('conteudos')
    .insert({ titulo, formato, redes, status: 'ideia', criado_por: dono.membro_id })
    .select('id, titulo')
    .single()
  if (error || !conteudo) return res.status(500).json({ erro: error?.message ?? 'não salvou' })

  if (video) {
    // o vídeo passa pra pasta do conteúdo e entra na fila ANTES da referência (o gatilho vê a fila e não duplica)
    const destino = `conteudos/${conteudo.id}/${video.split('/').pop()}`
    const { error: erroMover } = await supabase.storage.from('videos').move(video, destino)
    if (erroMover) {
      await supabase.from('conteudos').delete().eq('id', conteudo.id)
      return res.status(400).json({ erro: 'o vídeo não chegou: tenta de novo' })
    }
    await supabase.from('analises').insert({ conteudo_id: conteudo.id, video_path: destino, pedido_por: dono.membro_id })
  }

  if (!url) {
    await acordarAnalise(req, token, conteudo.id)
    return res.status(200).json({ ok: true, id: conteudo.id, titulo: conteudo.titulo })
  }

  const { data: ref, error: erroRef } = await supabase
    .from('referencias')
    .insert({ conteudo_id: conteudo.id, url, plataforma, titulo: sugestao.titulo, embed_url: sugestao.embed_url })
    .select('id')
    .single()
  if (erroRef || !ref) {
    await supabase.from('conteudos').delete().eq('id', conteudo.id)
    return res.status(500).json({ erro: erroRef?.message ?? 'não salvou a referência' })
  }

  // a capa vem antes de responder: numa função serverless, trabalho depois da resposta pode ser cortado
  await guardarCapa(req, token, ref.id)
  await acordarAnalise(req, token, conteudo.id)

  return res.status(200).json({ ok: true, id: conteudo.id, titulo: conteudo.titulo })
}

function decodificar(s: string) {
  try { return decodeURIComponent(s) } catch { return s }
}

function safeJson(s: string) {
  try { return JSON.parse(s) } catch { return null }
}

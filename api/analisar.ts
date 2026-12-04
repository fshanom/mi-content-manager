import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Despachante do agente de análise: põe na fila (tabela `analises`) e acorda a tarefa do GitHub
 * (.github/workflows/analisar.yml), que é quem baixa o vídeo, chama o Gemini e grava o resultado.
 * Não analisa nada aqui: responde rápido e cabe no limite de tempo da Vercel.
 *
 * Autenticação: `Authorization: Bearer <token>` com o login do app (JWT) ou o token do Atalho.
 *
 *   POST { conteudo_id }                     → só acorda a tarefa se já tem fila (ideia nova: o gatilho do banco enfileirou)
 *   POST { conteudo_id, forcar: true }       → "Analisar" / "Analisar de novo"
 *   POST { conteudo_id, video_path }         → analisar o vídeo enviado (bucket "videos")
 *   POST { pendentes: true }                 → enfileira todos os conteúdos em andamento que nunca foram analisados
 *
 * Resposta: { fila, despachado } — `despachado` é false enquanto o token do GitHub não estiver configurado.
 */

const LIMITE_PENDENTES = 60

type Dono = { membro_id: string }

async function autenticar(supabase: SupabaseClient, token: string): Promise<Dono | null> {
  if (!token) return null
  // token do Atalho
  const { data: captura } = await supabase.from('tokens_captura').select('membro_id').eq('token', token).maybeSingle()
  if (captura) return captura
  // login do app
  const { data: u } = await supabase.auth.getUser(token)
  if (!u.user) return null
  const { data: membro } = await supabase.from('membros').select('id').eq('user_id', u.user.id).maybeSingle()
  return membro ? { membro_id: membro.id } : null
}

/** Acorda a tarefa do GitHub. A tarefa processa a fila inteira, então um disparo basta. */
async function despachar(): Promise<boolean> {
  const token = process.env.GITHUB_TOKEN_ANALISE
  const repo = process.env.GITHUB_REPO_ANALISE ?? 'fshanom/mi-content-manager'
  if (!token) return false
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/analisar.yml/dispatches`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'mi-content-manager', 'content-type': 'application/json' },
      body: JSON.stringify({ ref: 'main' }),
      signal: AbortSignal.timeout(8000),
    })
    return r.status === 204
  } catch {
    return false
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('cache-control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' })

  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  const dono = await autenticar(supabase, (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim())
  if (!dono) return res.status(401).json({ erro: 'sem acesso' })

  const corpo = (typeof req.body === 'string' ? safeJson(req.body) : req.body) ?? {}

  /* ---------- todas as que nunca foram analisadas ---------- */
  if (corpo.pendentes) {
    const { data: conteudos } = await supabase.from('conteudos').select('id').not('status', 'in', '(publicada,descartada)').order('created_at', { ascending: false })
    const { data: ja } = await supabase.from('analises').select('conteudo_id')
    const analisados = new Set((ja ?? []).map((a) => a.conteudo_id))
    const novos = (conteudos ?? []).filter((c) => !analisados.has(c.id)).slice(0, LIMITE_PENDENTES)
    if (novos.length) {
      const { error } = await supabase.from('analises').insert(novos.map((c) => ({ conteudo_id: c.id, pedido_por: dono.membro_id })))
      if (error) return res.status(500).json({ erro: error.message })
    }
    const { count } = await supabase.from('analises').select('id', { count: 'exact', head: true }).eq('status', 'na_fila')
    return res.status(200).json({ fila: count ?? 0, despachado: count ? await despachar() : false })
  }

  /* ---------- um conteúdo ---------- */
  const conteudoId = String(corpo.conteudo_id ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(conteudoId)) return res.status(400).json({ erro: 'faltou o conteudo_id' })
  const { data: conteudo } = await supabase.from('conteudos').select('id').eq('id', conteudoId).maybeSingle()
  if (!conteudo) return res.status(404).json({ erro: 'conteúdo não encontrado' })

  const videoPath = corpo.video_path ? String(corpo.video_path) : null
  if (videoPath && !videoPath.startsWith(`conteudos/${conteudoId}/`)) return res.status(400).json({ erro: 'vídeo fora da pasta do conteúdo' })

  const { data: pendente } = await supabase.from('analises').select('id, status').eq('conteudo_id', conteudoId).in('status', ['na_fila', 'analisando']).maybeSingle()

  if (pendente?.status === 'analisando' && (videoPath || corpo.forcar)) {
    return res.status(409).json({ erro: 'Já tá analisando esse. Espera terminar e tenta de novo.' })
  }
  if (pendente && videoPath) {
    // ainda na fila: passa a usar o vídeo enviado
    await supabase.from('analises').update({ video_path: videoPath }).eq('id', pendente.id)
  } else if (!pendente && (corpo.forcar || videoPath)) {
    // "Tentar de novo" depois de falhar: o vídeo enviado ainda está lá (só é apagado quando dá certo)
    const { data: ultima } = await supabase.from('analises').select('status, video_path').eq('conteudo_id', conteudoId).order('created_at', { ascending: false }).limit(1).maybeSingle()
    const video = videoPath ?? (ultima?.status === 'falhou' ? ultima.video_path : null)
    const { error } = await supabase.from('analises').insert({ conteudo_id: conteudoId, video_path: video, pedido_por: dono.membro_id })
    if (error) return res.status(500).json({ erro: error.message })
  } else if (!pendente) {
    // aviso de ideia nova sem fila (link acrescentado num conteúdo antigo): nada a fazer
    return res.status(200).json({ fila: 0, despachado: false })
  }

  return res.status(200).json({ fila: 1, despachado: await despachar() })
}

function safeJson(s: string) {
  try { return JSON.parse(s) } catch { return null }
}

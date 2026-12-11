import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Prévia de links (referências e posts publicados): capa, título, autor e player.
 * A capa é BAIXADA e guardada no Storage (bucket público "miniaturas"): os links de imagem
 * do TikTok e do Instagram são assinados e vencem em poucos dias.
 *
 * Autenticação: `Authorization: Bearer <token>` com o login do app (JWT do Supabase)
 * ou o token pessoal do Atalho (tokens_captura).
 *
 *   GET  /api/previa?url=…                 → { url, plataforma, titulo, autor, embed_url, imagem } (não guarda nada)
 *   POST { referencia_id }                 → busca e guarda a capa da referência
 *   POST { publicacao_id }                 → idem pro post publicado (link da publicação)
 *   POST { lote: true }                    → processa um lote das que ainda não têm capa guardada
 *   POST { resetar_falhas: true }          → as que falharam voltam pra fila ("tentar de novo")
 *
 * Como o TikTok e o Instagram só entregam a imagem de prévia (og:image) pra robôs de prévia
 * de link, o pedido se identifica como um deles. É frágil: se falhar, o app oferece "Trocar capa".
 */

const UA_ROBO = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
const UA_NAVEGADOR = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const LOTE = 4
const TEMPO = 7000

type Plataforma = 'instagram' | 'tiktok' | 'youtube' | 'pinterest' | 'vimeo' | 'outro'
interface Previa {
  url: string
  plataforma: Plataforma
  titulo: string | null
  autor: string | null
  embed_url: string | null
  imagem: string | null
}

/* ---------------- utilidades ---------------- */
const comTempo = (ms: number) => AbortSignal.timeout(ms)

function plataformaDe(url: string): Plataforma {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    if (host.endsWith('instagram.com')) return 'instagram'
    if (host.endsWith('tiktok.com')) return 'tiktok'
    if (host.endsWith('youtube.com') || host === 'youtu.be') return 'youtube'
    if (host === 'pin.it' || /(^|\.)pinterest\.[a-z.]+$/.test(host)) return 'pinterest'
    if (host.endsWith('vimeo.com')) return 'vimeo'
  } catch { /* url inválida */ }
  return 'outro'
}

/** Link relativo da og:image vira absoluto. */
const absoluto = (img: string | null, base: string) => {
  if (!img) return null
  try {
    return new URL(img, base).toString()
  } catch {
    return null
  }
}

const tituloDaPagina = (html: string) => {
  const t = html.match(/<title[^>]*>([^<]{1,300})<\/title>/i)?.[1]
  return t ? decodificarHtml(t).trim() || null : null
}

const decodificarHtml = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

function meta(html: string, prop: string): string | null {
  const m =
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']+)["']`, 'i')) ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${prop}["']`, 'i'))
  return m ? decodificarHtml(m[1]) : null
}

async function pagina(url: string, ua = UA_ROBO): Promise<{ html: string; final: string } | null> {
  try {
    const r = await fetch(url, { headers: { 'user-agent': ua, 'accept-language': 'pt-BR,pt;q=0.9' }, redirect: 'follow', signal: comTempo(TEMPO) })
    if (!r.ok) return null
    return { html: await r.text(), final: r.url }
  } catch {
    return null
  }
}

/** Segue redirecionamentos (vt.tiktok.com, youtu.be…) e devolve o link final, sem rastreadores. */
async function linkFinal(url: string): Promise<string> {
  try {
    const r = await fetch(url, { method: 'GET', headers: { 'user-agent': UA_ROBO }, redirect: 'follow', signal: comTempo(TEMPO) })
    r.body?.cancel()
    return r.url || url
  } catch {
    return url
  }
}

const tirarRastreio = (url: string) => {
  try {
    const u = new URL(url)
    for (const p of ['igsh', 'igshid', 'utm_source', 'utm_medium', 'utm_campaign', 'is_from_webapp', 'sender_device', '_r', '_t', 'share_app_id', 'si']) u.searchParams.delete(p)
    return u.toString()
  } catch {
    return url
  }
}

/* ---------------- por plataforma ---------------- */
async function previaTikTok(original: string): Promise<Previa> {
  const url = tirarRastreio(await linkFinal(original))
  const id = url.match(/\/(?:video|photo)\/(\d+)/)?.[1] ?? null
  const autor = url.match(/\/@([\w.-]+)/)?.[1] ?? null
  let imagem: string | null = null
  let titulo: string | null = null
  // oEmbed: hoje só devolve o player e o id (sem título/capa), mas ajuda se o link não tiver o id
  let embedId = id
  try {
    const r = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, { signal: comTempo(TEMPO) })
    if (r.ok) {
      const j = (await r.json()) as { title?: string; thumbnail_url?: string; embed_product_id?: string; author_unique_id?: string }
      embedId = embedId ?? j.embed_product_id ?? null
      imagem = j.thumbnail_url ?? null
      titulo = j.title?.trim() || null
    }
  } catch { /* segue sem oEmbed */ }
  if (!imagem) {
    const p = await pagina(url)
    if (p) imagem = meta(p.html, 'og:image')
  }
  return {
    url,
    plataforma: 'tiktok',
    titulo: titulo ?? (autor ? `@${autor}` : null),
    autor: autor ? `@${autor}` : null,
    embed_url: embedId ? `https://www.tiktok.com/player/v1/${embedId}?description=1&music_info=1` : null,
    imagem,
  }
}

async function previaInstagram(original: string): Promise<Previa> {
  const url = tirarRastreio(await linkFinal(original))
  const codigo = url.match(/instagram\.com\/(?:[\w.]+\/)?(?:p|reel|reels|tv)\/([\w-]+)/)?.[1] ?? null
  const canonica = codigo ? `https://www.instagram.com/p/${codigo}/` : url
  let imagem: string | null = null
  let titulo: string | null = null
  let autor: string | null = null
  const p = await pagina(canonica)
  if (p) {
    imagem = meta(p.html, 'og:image')
    const ogTitulo = meta(p.html, 'og:title')
    // ex.: 'Fulano on Instagram: "legenda…"' / 'Fulano no Instagram: "…"'
    const m = ogTitulo?.match(/^(.*?)\s+(?:on|no)\s+Instagram:\s*["“](.*)["”]?\s*$/s)
    if (m) {
      autor = m[1].replace(/^.*?@/, '@').trim()
      titulo = m[2].replace(/["”]$/, '').trim().split('\n')[0].slice(0, 140) || null
    } else titulo = ogTitulo
  }
  if (!imagem && codigo) {
    // segunda tentativa: página pública de embed
    const e = await pagina(`https://www.instagram.com/p/${codigo}/embed/captioned/`, UA_NAVEGADOR)
    const src = e?.html.match(/class="EmbeddedMediaImage"[^>]*src="([^"]+)"/)?.[1]
    if (src) imagem = decodificarHtml(src)
  }
  return {
    url: canonica,
    plataforma: 'instagram',
    titulo,
    autor,
    embed_url: codigo ? `https://www.instagram.com/p/${codigo}/embed/` : null,
    imagem,
  }
}

async function previaYouTube(original: string): Promise<Previa> {
  const url = tirarRastreio(await linkFinal(original))
  let id: string | null = null
  try {
    const u = new URL(url)
    id = u.searchParams.get('v') ?? u.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1] ?? (u.hostname === 'youtu.be' ? u.pathname.slice(1) : null)
  } catch { /* url inválida */ }
  let titulo: string | null = null
  let autor: string | null = null
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: comTempo(TEMPO) })
    if (r.ok) {
      const j = (await r.json()) as { title?: string; author_name?: string }
      titulo = j.title ?? null
      autor = j.author_name ?? null
    }
  } catch { /* sem título */ }
  return {
    url,
    plataforma: 'youtube',
    titulo,
    autor,
    embed_url: id ? `https://www.youtube-nocookie.com/embed/${id}` : null,
    imagem: id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null,
  }
}

/** Pinterest: o pin.it redireciona pro pin; a imagem vem da og:image (já em boa resolução). */
async function previaPinterest(original: string): Promise<Previa> {
  const url = tirarRastreio(await linkFinal(original)).replace(/\/sent\/?\?.*$/, '/')
  let p = await pagina(url, UA_NAVEGADOR)
  let imagem = p ? meta(p.html, 'og:image') : null
  if (!imagem) {
    p = await pagina(url)
    imagem = p ? meta(p.html, 'og:image') : null
  }
  const titulo = p ? meta(p.html, 'og:title') ?? meta(p.html, 'og:description') : null
  return {
    url,
    plataforma: 'pinterest',
    // o título padrão do Pinterest não diz nada
    titulo: titulo && !/^pinterest$/i.test(titulo.trim()) ? titulo.trim().slice(0, 140) : null,
    autor: null,
    embed_url: null,
    // pin que não existe devolve a imagem genérica de compartilhar do Pinterest: melhor sem capa
    imagem: imagem && !/facebook_share_image|default_share/i.test(imagem) ? absoluto(imagem, url) : null,
  }
}

async function previaVimeo(original: string): Promise<Previa> {
  const url = tirarRastreio(await linkFinal(original))
  try {
    const r = await fetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url)}&width=1280`, { signal: comTempo(TEMPO) })
    if (r.ok) {
      const j = (await r.json()) as { title?: string; author_name?: string; thumbnail_url?: string; video_id?: number }
      return {
        url,
        plataforma: 'vimeo',
        titulo: j.title ?? null,
        autor: j.author_name ?? null,
        embed_url: j.video_id ? `https://player.vimeo.com/video/${j.video_id}?dnt=1` : null,
        imagem: j.thumbnail_url ?? null,
      }
    }
  } catch { /* sem oEmbed */ }
  return previaGenerica(url, 'vimeo')
}

/**
 * Qualquer site: imagem de prévia do link (og:image) e título. Se o link já é uma imagem, usa ela.
 * Melhor esforço: muito site grande recusa pedido automático (aí o app oferece "Pôr imagem").
 */
async function previaGenerica(url: string, plataforma: Plataforma = 'outro'): Promise<Previa> {
  const comNavegador = await previaGenericaCom(url, plataforma, UA_NAVEGADOR)
  if (comNavegador.imagem) return comNavegador
  // segunda tentativa: como robô de prévia de link (alguns sites só entregam a prévia pra ele)
  const comRobo = await previaGenericaCom(url, plataforma, UA_ROBO)
  return comRobo.imagem || comRobo.titulo ? comRobo : comNavegador
}

async function previaGenericaCom(url: string, plataforma: Plataforma, ua: string): Promise<Previa> {
  const vazio: Previa = { url, plataforma, titulo: null, autor: null, embed_url: null, imagem: null }
  try {
    const r = await fetch(url, { headers: { 'user-agent': ua, 'accept-language': 'pt-BR,pt;q=0.9' }, redirect: 'follow', signal: comTempo(TEMPO) })
    if (!r.ok) return vazio
    const tipo = (r.headers.get('content-type') ?? '').split(';')[0]
    if (tipo.startsWith('image/')) {
      r.body?.cancel()
      return { ...vazio, url: r.url || url, imagem: r.url || url }
    }
    if (!tipo.includes('html')) {
      r.body?.cancel()
      return vazio
    }
    const html = await r.text()
    return {
      ...vazio,
      url: r.url || url,
      titulo: (meta(html, 'og:title') ?? tituloDaPagina(html))?.slice(0, 140) ?? null,
      imagem: absoluto(meta(html, 'og:image') ?? meta(html, 'twitter:image'), r.url || url),
    }
  } catch {
    return vazio
  }
}

export async function previa(url: string): Promise<Previa> {
  const p = plataformaDe(url)
  if (p === 'tiktok') return previaTikTok(url)
  if (p === 'instagram') return previaInstagram(url)
  if (p === 'youtube') return previaYouTube(url)
  if (p === 'pinterest') return previaPinterest(url)
  if (p === 'vimeo') return previaVimeo(url)
  return previaGenerica(url)
}

/* ---------------- guardar a capa ---------------- */
async function guardarImagem(supabase: SupabaseClient, imagem: string, pasta: string): Promise<string | null> {
  try {
    const r = await fetch(imagem, { headers: { 'user-agent': UA_ROBO }, signal: comTempo(TEMPO) })
    const tipo = (r.headers.get('content-type') ?? '').split(';')[0]
    if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(tipo)) return null
    const dados = Buffer.from(await r.arrayBuffer())
    if (dados.length > 2 * 1024 * 1024) return null
    const ext = tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg'
    const caminho = `${pasta}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from('miniaturas').upload(caminho, dados, { contentType: tipo })
    if (error) return null
    return supabase.storage.from('miniaturas').getPublicUrl(caminho).data.publicUrl
  } catch {
    return null
  }
}

const ehNossa = (url: string | null) => !!url && url.includes('/storage/v1/object/public/miniaturas/')

async function processarReferencia(supabase: SupabaseClient, id: string) {
  const { data: r } = await supabase.from('referencias').select('id, url, titulo, thumbnail_url').eq('id', id).maybeSingle()
  if (!r) return { id, ok: false, erro: 'referência não encontrada' }
  // imagem enviada: não tem o que buscar
  if (!r.url) return { id, ok: false, erro: 'referência sem link' }
  const pv = await previa(r.url)
  const guardada = pv.imagem ? await guardarImagem(supabase, pv.imagem, `ref/${id}`) : null
  await supabase
    .from('referencias')
    .update({
      embed_url: pv.embed_url,
      titulo: r.titulo || pv.titulo,
      // não troca uma capa já guardada (ex.: print manual) por nada
      thumbnail_url: guardada ?? (ehNossa(r.thumbnail_url) ? r.thumbnail_url : null),
      miniatura_status: guardada || ehNossa(r.thumbnail_url) ? 'ok' : 'falhou',
    })
    .eq('id', id)
  return { id, ok: !!guardada, plataforma: pv.plataforma }
}

async function processarPublicacao(supabase: SupabaseClient, id: string) {
  const { data: p } = await supabase.from('publicacoes').select('id, link, miniatura_url').eq('id', id).maybeSingle()
  if (!p?.link) return { id, ok: false, erro: 'publicação sem link' }
  const pv = await previa(p.link)
  const guardada = pv.imagem ? await guardarImagem(supabase, pv.imagem, `pub/${id}`) : null
  await supabase
    .from('publicacoes')
    .update({ miniatura_url: guardada ?? p.miniatura_url, miniatura_status: guardada || p.miniatura_url ? 'ok' : 'falhou' })
    .eq('id', id)
  return { id, ok: !!guardada, plataforma: pv.plataforma }
}

/* ---------------- autenticação ---------------- */
async function autorizado(supabase: SupabaseClient, token: string): Promise<boolean> {
  if (!token) return false
  // token do Atalho
  const { data: dono } = await supabase.from('tokens_captura').select('membro_id').eq('token', token).maybeSingle()
  if (dono) return true
  // login do app
  const { data } = await supabase.auth.getUser(token)
  if (!data.user) return false
  const { data: m } = await supabase.from('membros').select('id').eq('user_id', data.user.id).maybeSingle()
  return !!m
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('cache-control', 'no-store')
  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!(await autorizado(supabase, token))) return res.status(401).json({ erro: 'não autorizado' })

  if (req.method === 'GET') {
    const url = String(req.query.url ?? '').match(/https?:\/\/[^\s]+/)?.[0]
    if (!url) return res.status(400).json({ erro: 'url inválida' })
    return res.status(200).json(await previa(url))
  }
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use GET ou POST' })

  const corpo = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) ?? {}
  if (corpo.referencia_id) return res.status(200).json(await processarReferencia(supabase, String(corpo.referencia_id)))
  if (corpo.publicacao_id) return res.status(200).json(await processarPublicacao(supabase, String(corpo.publicacao_id)))

  if (corpo.resetar_falhas) {
    await Promise.all([
      supabase.from('referencias').update({ miniatura_status: null }).eq('miniatura_status', 'falhou'),
      supabase.from('publicacoes').update({ miniatura_status: null }).eq('miniatura_status', 'falhou'),
    ])
    return res.status(200).json({ ok: true })
  }

  if (corpo.lote) {
    // pendentes: sem capa guardada no app e que ainda não falharam
    // das ideias, só as redes conhecidas; das galerias, qualquer link (site qualquer usa a og:image)
    const refsQ = supabase
      .from('referencias')
      .select('id, thumbnail_url, miniatura_status')
      .not('url', 'is', null)
      .or('plataforma.in.(instagram,tiktok,youtube,pinterest,vimeo),galeria_id.not.is.null')
    const pubsQ = supabase.from('publicacoes').select('id, miniatura_url, miniatura_status').eq('status', 'publicada').not('link', 'is', null)
    const [{ data: refs }, { data: pubs }] = await Promise.all([refsQ, pubsQ])
    const pendRefs = (refs ?? []).filter((r) => !ehNossa(r.thumbnail_url) && r.miniatura_status !== 'falhou')
    const pendPubs = (pubs ?? []).filter((p) => !p.miniatura_url && p.miniatura_status !== 'falhou')
    const fila = [...pendRefs.map((r) => ({ tipo: 'ref' as const, id: r.id })), ...pendPubs.map((p) => ({ tipo: 'pub' as const, id: p.id }))]
    const agora = fila.slice(0, LOTE)
    const resultados = await Promise.all(agora.map((x) => (x.tipo === 'ref' ? processarReferencia(supabase, x.id) : processarPublicacao(supabase, x.id))))
    // sem capa = já tentou e não conseguiu (dá pra subir print ou tentar de novo)
    const [{ count: refsSem }, { count: pubsSem }] = await Promise.all([
      supabase.from('referencias').select('id', { count: 'exact', head: true }).eq('miniatura_status', 'falhou'),
      supabase.from('publicacoes').select('id', { count: 'exact', head: true }).eq('miniatura_status', 'falhou'),
    ])
    return res.status(200).json({
      processadas: resultados.length,
      ok: resultados.filter((r) => r.ok).length,
      restantes: fila.length - agora.length,
      sem_capa: (refsSem ?? 0) + (pubsSem ?? 0),
    })
  }
  return res.status(400).json({ erro: 'diz o que fazer: referencia_id, publicacao_id ou lote' })
}

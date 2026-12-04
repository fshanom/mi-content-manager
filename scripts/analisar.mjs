// Agente de análise: processa a fila da tabela `analises` (roda na tarefa do GitHub, .github/workflows/analisar.yml).
// Para cada análise: pega o melhor material (vídeo enviado → link do YouTube → yt-dlp → serviço pago →
// legenda e capa → só o texto da ideia), manda pro Gemini com o guia da banda, confere a resposta,
// grava e preenche os campos que estavam vazios. Apaga o vídeo no fim.
//
// ⚠️ O repositório é público e o registro da tarefa também: o log só mostra o número da análise.
// Nada de links, títulos ou respostas no console (os erros vão pro banco, não pro log).
//
// Uso local: node --env-file=.env.local scripts/analisar.mjs
//   ANALISE_FALSA=1  → não baixa nem chama o Gemini (resposta de exemplo), pros testes
import { spawn } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const FALSA = process.env.ANALISE_FALSA === '1'
const MODELO = process.env.GEMINI_MODEL || 'gemini-flash-latest'
const CHAVE = process.env.GEMINI_API_KEY
const GEMINI = 'https://generativelanguage.googleapis.com'
const MAX_POR_RODADA = 40
const PRESA_MIN = 20 // "analisando" há mais que isso = a tarefa caiu no meio

if (!FALSA && !CHAVE) {
  console.log('GEMINI_API_KEY ausente: nada a fazer.')
  process.exit(0)
}
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })

const FORMATOS = ['video_curto', 'video_longo', 'carrossel', 'foto', 'story', 'outro']
const REDES = ['instagram', 'tiktok', 'youtube']
const SITUACOES = {
  show: 'no palco, ao vivo',
  estudio: 'ensaio no estúdio, com os instrumentos',
  informal: 'encontro informal (bastidor, casa, rolê)',
  individual: 'um integrante sozinho',
  externo: 'em algum lugar, sem os instrumentos (rua, locação)',
  sem_gravacao: 'não precisa gravar: clipes, material que já existe ou só edição',
}
const UA_ROBO = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'

const log = (id, msg) => console.log(`análise ${id.slice(0, 8)}: ${msg}`)
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

/* ============================== fila ============================== */
async function principal() {
  // devolve pra fila as que ficaram presas (tarefa caiu no meio)
  await db
    .from('analises')
    .update({ status: 'na_fila' })
    .eq('status', 'analisando')
    .lt('updated_at', new Date(Date.now() - PRESA_MIN * 60000).toISOString())
    .lt('tentativas', 3)

  let feitas = 0
  while (feitas < MAX_POR_RODADA) {
    const { data: proxima } = await db.from('analises').select('*').eq('status', 'na_fila').order('created_at').limit(1).maybeSingle()
    if (!proxima) break
    // pega pra si (se outra tarefa pegou antes, a linha não casa)
    const { data: minha } = await db
      .from('analises')
      .update({ status: 'analisando', tentativas: proxima.tentativas + 1, erro: null })
      .eq('id', proxima.id)
      .eq('status', 'na_fila')
      .select()
      .maybeSingle()
    if (!minha) continue
    feitas++
    try {
      await analisar(minha)
    } catch (e) {
      const erro = String(e?.message ?? e).slice(0, 500)
      const { error: erroFalha } = await db.from('analises').update({ status: 'falhou', erro }).eq('id', minha.id)
      // o motivo fica no banco (o log é público); aqui só a etapa
      log(minha.id, erroFalha ? 'falhou e nem o erro foi gravado' : 'falhou')
      if (erroFalha) process.exitCode = 1
    }
  }
  console.log(`${feitas} análise(s) nesta rodada.`)
}

/* ============================== uma análise ============================== */
async function analisar(a) {
  const { data: c, error } = await db.from('conteudos').select('*, referencias(*)').eq('id', a.conteudo_id).single()
  if (error || !c) throw new Error('conteúdo não existe mais')
  const refs = (c.referencias ?? []).sort((x, y) => x.created_at.localeCompare(y.created_at))
  const ref = refs.find((r) => r.id === a.referencia_id) ?? refs[0] ?? null

  const pasta = await mkdtemp(join(tmpdir(), 'analise-'))
  try {
    const material = await pegarMaterial(a, ref, pasta)
    log(a.id, `modo ${material.modo}${material.origem ? ` (${material.origem})` : ''}`)
    const guia = await guiaDaBanda()
    const bruto = FALSA ? respostaFalsa(c) : await perguntarAoGemini(material, montarPedido(c, ref, material, guia))
    const resultado = conferir(bruto)
    const aplicados = await preencherVazios(c, resultado)
    const status = material.modo === 'legenda_capa' ? 'parcial' : 'pronta'
    const { data: gravada, error: erroGravar } = await db
      .from('analises')
      .update({ status, modo: material.modo, origem_video: material.origem ?? null, resultado, aplicados, modelo: FALSA ? 'falso' : MODELO, erro: material.aviso ?? null })
      .eq('id', a.id)
      .select('id')
    // sem isso, um erro na gravação deixava a análise presa em "analisando"
    if (erroGravar || !gravada?.length) throw new Error(`não deu pra gravar o resultado: ${erroGravar?.message ?? 'nenhuma linha'}`)
    // vídeo enviado: só servia pra análise
    if (a.video_path) await db.storage.from('videos').remove([a.video_path])
    log(a.id, status)
  } finally {
    await rm(pasta, { recursive: true, force: true })
  }
}

/* ============================== material ============================== */
/** O melhor material disponível, nesta ordem. */
async function pegarMaterial(a, ref, pasta) {
  // 1. vídeo enviado (Atalho ou "Enviar vídeo")
  if (a.video_path) {
    if (FALSA) return { modo: 'video', origem: 'arquivo' }
    const { data, error } = await db.storage.from('videos').download(a.video_path)
    if (error || !data) throw new Error('não achei o vídeo enviado')
    const arquivo = join(pasta, `enviado.${a.video_path.split('.').pop()}`)
    await writeFile(arquivo, Buffer.from(await data.arrayBuffer()))
    return { modo: 'video', origem: 'arquivo', arquivo, mime: mimeDe(arquivo) }
  }
  if (ref) {
    // 2. YouTube: o Gemini assiste pelo link
    if (ref.plataforma === 'youtube') return { modo: 'youtube', origem: 'youtube', url: ref.url }
    // 3. yt-dlp (3 tentativas)
    const baixado = FALSA ? (ref.plataforma === 'instagram' ? null : 'falso') : await baixarComYtDlp(ref.url, pasta)
    if (baixado === 'falso') return { modo: 'video', origem: 'yt_dlp' }
    if (baixado) return { modo: 'video', origem: 'yt_dlp', arquivo: baixado, mime: mimeDe(baixado) }
    // 4. serviço pago (só se configurado)
    const pago = FALSA ? null : await baixarPorServico(ref.url, pasta)
    if (pago) return { modo: 'video', origem: 'servico_pago', arquivo: pago, mime: mimeDe(pago) }
    // 5. só legenda e capa
    const pagina = FALSA ? { texto: '' } : await lerPagina(ref.url)
    const capa = FALSA ? null : await baixarCapa(ref.thumbnail_url)
    return { modo: 'legenda_capa', legenda: pagina.texto, capa, aviso: 'Não consegui pegar o vídeo: analisei só a legenda e a capa.' }
  }
  // 6. ideia escrita à mão: título, roteiro e imagens do material
  return { modo: 'texto', imagens: FALSA ? [] : await imagensDoMaterial(a.conteudo_id) }
}

function rodar(cmd, args, ms) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'ignore'] })
    const t = setTimeout(() => p.kill('SIGKILL'), ms)
    p.on('close', (code) => { clearTimeout(t); resolve(code === 0) })
    p.on('error', () => { clearTimeout(t); resolve(false) })
  })
}

async function baixarComYtDlp(url, pasta) {
  for (let i = 0; i < 3; i++) {
    if (i) await esperar(i * 8000)
    const ok = await rodar(
      'yt-dlp',
      ['--quiet', '--no-warnings', '--no-progress', '--no-playlist', '-f', 'bv*[height<=720]+ba/b[height<=720]/b', '--merge-output-format', 'mp4', '--max-filesize', '200M', '-o', join(pasta, 'baixado.%(ext)s'), url],
      150000,
    )
    if (ok) {
      const nome = (await readdir(pasta)).find((f) => f.startsWith('baixado.') && !f.endsWith('.part'))
      if (nome) return join(pasta, nome)
    }
  }
  return null
}

/** Camada 3, pronta pra ligar: APIFY_TOKEN + APIFY_ATOR (um ator que recebe a URL e devolve o link do vídeo). */
async function baixarPorServico(url, pasta) {
  const token = process.env.APIFY_TOKEN
  const ator = process.env.APIFY_ATOR
  if (!token || !ator) return null
  try {
    const r = await fetch(`https://api.apify.com/v2/acts/${ator.replace('/', '~')}/run-sync-get-dataset-items`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ urls: [url], startUrls: [{ url }], directUrls: [url], resultsLimit: 1 }),
      signal: AbortSignal.timeout(180000),
    })
    if (!r.ok) return null
    const [item] = await r.json()
    const link = item?.videoUrl ?? item?.video_url ?? item?.downloadUrl ?? item?.mediaUrl ?? item?.videoUrlNoWaterMark
    if (!link) return null
    const v = await fetch(link, { signal: AbortSignal.timeout(120000) })
    if (!v.ok) return null
    const arquivo = join(pasta, 'servico.mp4')
    await writeFile(arquivo, Buffer.from(await v.arrayBuffer()))
    return arquivo
  } catch {
    return null
  }
}

/** Legenda do post pelas tags de prévia (o Insta/TikTok só entregam pra robô de prévia de link). */
async function lerPagina(url) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA_ROBO }, redirect: 'follow', signal: AbortSignal.timeout(10000) })
    const html = (await r.text()).slice(0, 400000)
    const meta = (p) => html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']*)`, 'i'))?.[1]
    const texto = [meta('og:title'), meta('og:description'), meta('description')].filter(Boolean).map(decodificarHtml)
    return { texto: [...new Set(texto)].join('\n') }
  } catch {
    return { texto: '' }
  }
}

async function baixarCapa(url) {
  if (!url) return null
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!r.ok) return null
    const mime = r.headers.get('content-type')?.split(';')[0] || 'image/jpeg'
    if (!mime.startsWith('image/')) return null
    return { mime, base64: Buffer.from(await r.arrayBuffer()).toString('base64') }
  } catch {
    return null
  }
}

async function imagensDoMaterial(conteudoId) {
  const { data } = await db.from('anexos').select('arquivo_path').eq('conteudo_id', conteudoId).not('arquivo_path', 'is', null).limit(3)
  const imgs = []
  for (const { arquivo_path } of data ?? []) {
    const { data: blob } = await db.storage.from('anexos').download(arquivo_path)
    if (blob) imgs.push({ mime: blob.type || 'image/webp', base64: Buffer.from(await blob.arrayBuffer()).toString('base64') })
  }
  return imgs
}

const mimeDe = (f) => ({ mov: 'video/mov', webm: 'video/webm', m4v: 'video/x-m4v' })[f.split('.').pop().toLowerCase()] ?? 'video/mp4'
const decodificarHtml = (s) =>
  s.replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))

/* ============================== pedido ============================== */
/** O guia que a banda escreveu em Estratégia (tom de voz, objetivo de cada rede), resumido. */
async function guiaDaBanda() {
  const { data } = await db.from('estrategia_secoes').select('aba, titulo, campos').order('aba').order('ordem')
  let texto = ''
  for (const s of data ?? []) {
    const campos = (s.campos ?? []).filter((c) => c.texto?.trim()).map((c) => `- ${c.rotulo}: ${c.texto.trim().slice(0, 600)}`).join('\n')
    if (campos) texto += `\n### ${s.aba} · ${s.titulo}\n${campos}\n`
    if (texto.length > 12000) break
  }
  return texto.slice(0, 12000)
}

const SISTEMA = `Você é o assistente de conteúdo da banda Memórias Idôneas (três integrantes: Gabriel, Filipe e Marcus).
A banda junta referências (vídeos de outros artistas) pra fazer a própria versão nas redes.
Seu trabalho: entender a referência e devolver um plano pra BANDA gravar a versão dela.
- Escreva em português do Brasil, frases curtas, na voz da banda ("a gente", "pra"), sem jargão de marketing.
- O roteiro é pra banda gravar (planos, enquadramento, o que cada um faz), não a descrição do vídeo original.
- As sugestões de texto (copy na tela ou legenda) seguem o mesmo efeito da referência, mas com a cara da banda. Não copie o texto original.
- "precisa_apoio" = precisa de alguém de fora filmando (câmera se mexe, acompanha alguém, ou ninguém da banda fica livre). Plano fixo no tripé = false.
- Responda só o JSON pedido.`

function montarPedido(c, ref, material, guia) {
  const modos = {
    video: 'Você recebeu o vídeo de referência (imagem e som).',
    youtube: 'Você recebeu o vídeo de referência do YouTube (imagem e som).',
    legenda_capa: 'Não deu pra pegar o vídeo: você só tem a capa e a legenda do post. Deduza o que der e deixe "texto_na_tela" vazio se não der pra ler na capa.',
    texto: 'Não há vídeo de referência: a ideia foi escrita pela banda. Trabalhe a partir do título, do roteiro e das imagens (se houver). Deixe "texto_na_tela" e "audio" vazios.',
  }
  return `${modos[material.modo]}

## A ideia no app
- Título: ${c.titulo}
- Roteiro/descrição atual: ${c.descricao?.trim() || '(vazio)'}
- Formato marcado: ${c.formato} · Redes marcadas: ${c.redes.join(', ')}
${ref?.nota ? `- Nota da banda sobre a referência: ${ref.nota}` : ''}
${material.legenda ? `\n## Legenda do post de referência\n${material.legenda.slice(0, 3000)}` : ''}

## Opções válidas
- formato: ${FORMATOS.join(', ')} (o que a peça é; Reels e TikTok são redes, não formatos)
- situacoes (onde a banda grava; pode ser mais de uma, mas "sem_gravacao" vem sozinha): ${Object.entries(SITUACOES).map(([k, v]) => `${k} = ${v}`).join('; ')}
- redes: ${REDES.join(', ')}

## O que devolver
- resumo: o que acontece na referência, em 1–2 frases
- titulo: título curto pra ideia da banda (até 60 caracteres)
- tipo: o estilo do vídeo em poucas palavras ("dublagem com 3 cortes", "frame estático com texto", "plano-sequência")
- estatico: true se é imagem parada / um único quadro com texto
- formato, situacoes, precisa_apoio (+ motivo_apoio em uma frase), redes (as que mais combinam, pelo guia abaixo)
- texto_na_tela: os textos que aparecem na tela da referência, transcritos
- audio: o som usado (música, trend, fala, dublagem…)
- sugestoes_texto: 3 a 5 textos parecidos pra banda usar
- roteiro: os planos pra banda gravar, em ordem, com duração aproximada ("2s")
- precisa_ter: o que precisa ter na gravação (lente, figurino, local, instrumentos, quem aparece)

## Guia da banda (Estratégia)
${guia || '(ainda não preenchido)'}`
}

const ESQUEMA = {
  type: 'OBJECT',
  properties: {
    resumo: { type: 'STRING' },
    titulo: { type: 'STRING' },
    tipo: { type: 'STRING' },
    estatico: { type: 'BOOLEAN' },
    formato: { type: 'STRING', enum: FORMATOS },
    situacoes: { type: 'ARRAY', items: { type: 'STRING', enum: Object.keys(SITUACOES) } },
    precisa_apoio: { type: 'BOOLEAN' },
    motivo_apoio: { type: 'STRING' },
    redes: { type: 'ARRAY', items: { type: 'STRING', enum: REDES } },
    texto_na_tela: { type: 'ARRAY', items: { type: 'STRING' } },
    audio: { type: 'STRING' },
    sugestoes_texto: { type: 'ARRAY', items: { type: 'STRING' } },
    roteiro: { type: 'ARRAY', items: { type: 'OBJECT', properties: { plano: { type: 'STRING' }, duracao: { type: 'STRING' } }, required: ['plano', 'duracao'] } },
    precisa_ter: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['resumo', 'titulo', 'tipo', 'estatico', 'formato', 'situacoes', 'precisa_apoio', 'motivo_apoio', 'redes', 'texto_na_tela', 'audio', 'sugestoes_texto', 'roteiro', 'precisa_ter'],
}

/* ============================== Gemini ============================== */
async function gemini(caminho, init, tentativas = 4) {
  for (let i = 0; ; i++) {
    const r = await fetch(`${GEMINI}${caminho}`, { ...init, headers: { 'x-goog-api-key': CHAVE, ...init?.headers }, signal: AbortSignal.timeout(300000) })
    // limite de uso / instabilidade: espera e tenta de novo
    if ((r.status === 429 || r.status >= 500) && i < tentativas - 1) {
      await esperar(15000 * (i + 1))
      continue
    }
    return r
  }
}

/** Sobe o vídeo pela Files API (upload resumable) e espera ficar pronto. */
async function subirVideo(arquivo, mime) {
  const { size } = await stat(arquivo)
  const ini = await gemini('/upload/v1beta/files', {
    method: 'POST',
    headers: {
      'x-goog-upload-protocol': 'resumable',
      'x-goog-upload-command': 'start',
      'x-goog-upload-header-content-length': String(size),
      'x-goog-upload-header-content-type': mime,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: 'referencia' } }),
  })
  const destino = ini.headers.get('x-goog-upload-url')
  if (!destino) throw new Error(`Gemini não aceitou o envio do vídeo (${ini.status})`)
  const up = await fetch(destino, {
    method: 'POST',
    headers: { 'content-length': String(size), 'x-goog-upload-offset': '0', 'x-goog-upload-command': 'upload, finalize' },
    body: await readFile(arquivo),
  })
  if (!up.ok) throw new Error(`Gemini não recebeu o vídeo (${up.status})`)
  let { file } = await up.json()
  for (let i = 0; file.state === 'PROCESSING' && i < 90; i++) {
    await esperar(2000)
    file = await (await gemini(`/v1beta/${file.name}`, {})).json()
  }
  if (file.state !== 'ACTIVE') throw new Error(`Gemini não conseguiu processar o vídeo (${file.state})`)
  return file
}

async function perguntarAoGemini(material, pedido) {
  const partes = []
  let enviado = null
  if (material.arquivo) {
    enviado = await subirVideo(material.arquivo, material.mime)
    partes.push({ file_data: { mime_type: enviado.mimeType, file_uri: enviado.uri } })
  } else if (material.modo === 'youtube') {
    partes.push({ file_data: { file_uri: material.url } })
  }
  if (material.capa) partes.push({ inline_data: { mime_type: material.capa.mime, data: material.capa.base64 } })
  for (const img of material.imagens ?? []) partes.push({ inline_data: { mime_type: img.mime, data: img.base64 } })
  partes.push({ text: pedido })

  try {
    const r = await gemini(`/v1beta/models/${MODELO}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SISTEMA }] },
        contents: [{ role: 'user', parts: partes }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: ESQUEMA, temperature: 0.7 },
      }),
    })
    const j = await r.json()
    if (!r.ok) throw new Error(`Gemini respondeu ${r.status}: ${String(j?.error?.message ?? '').slice(0, 200)}`)
    const texto = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('')
    if (!texto) throw new Error(`Gemini não respondeu (${j.candidates?.[0]?.finishReason ?? j.promptFeedback?.blockReason ?? 'vazio'})`)
    return JSON.parse(texto)
  } finally {
    if (enviado) await gemini(`/v1beta/${enviado.name}`, { method: 'DELETE' }).catch(() => {})
  }
}

/* ============================== conferir e gravar ============================== */
const texto = (v, max = 500) => String(v ?? '').trim().slice(0, max)
const lista = (v, max = 10, tam = 300) => (Array.isArray(v) ? v : []).map((x) => texto(x, tam)).filter(Boolean).slice(0, max)

/** Só passa o que o app conhece (o Gemini às vezes inventa valores). */
function conferir(r) {
  let situacoes = [...new Set((r?.situacoes ?? []).filter((s) => s in SITUACOES))]
  let precisa_apoio = r?.precisa_apoio === true
  // "não precisa gravar" é exclusivo (o banco também exige)
  if (situacoes.includes('sem_gravacao')) {
    situacoes = ['sem_gravacao']
    precisa_apoio = false
  }
  const redes = [...new Set((r?.redes ?? []).filter((x) => REDES.includes(x)))]
  return {
    resumo: texto(r?.resumo, 600),
    titulo: texto(r?.titulo, 120),
    tipo: texto(r?.tipo, 120),
    estatico: r?.estatico === true,
    formato: FORMATOS.includes(r?.formato) ? r.formato : 'video_curto',
    situacoes,
    precisa_apoio,
    motivo_apoio: texto(r?.motivo_apoio, 300),
    redes: redes.length ? redes : ['instagram', 'tiktok'],
    texto_na_tela: lista(r?.texto_na_tela, 12),
    audio: texto(r?.audio, 300),
    sugestoes_texto: lista(r?.sugestoes_texto, 5),
    roteiro: (Array.isArray(r?.roteiro) ? r.roteiro : []).map((p) => ({ plano: texto(p?.plano, 400), duracao: texto(p?.duracao, 20) })).filter((p) => p.plano).slice(0, 15),
    precisa_ter: lista(r?.precisa_ter, 12, 120),
  }
}

/** O roteiro sugerido em markdown (vai pro campo "Roteiro / descrição"). */
function roteiroEmTexto(r) {
  const planos = r.roteiro.map((p, i) => `${i + 1}. ${p.plano}${p.duracao ? ` (${p.duracao})` : ''}`).join('\n')
  const ter = r.precisa_ter.length ? `\n\n**Precisa ter:** ${r.precisa_ter.join(', ')}` : ''
  return `${planos}${ter}`.trim()
}

/** Preenche só o que estava vazio. Devolve os campos preenchidos. */
async function preencherVazios(c, r) {
  const dados = {}
  if (c.titulo === 'Ideia sem título' && r.titulo) dados.titulo = r.titulo
  if (!c.descricao?.trim() && r.roteiro.length) dados.descricao = roteiroEmTexto(r)
  // "Como gravar" intocado (nenhuma situação marcada): onde grava e o apoio vêm juntos
  if (!c.situacoes?.length && r.situacoes.length) {
    dados.situacoes = r.situacoes
    if (r.precisa_apoio && !c.precisa_apoio) dados.precisa_apoio = true
  }
  if (!Object.keys(dados).length) return []
  const { error } = await db.from('conteudos').update(dados).eq('id', c.id)
  return error ? [] : Object.keys(dados)
}

function respostaFalsa(c) {
  return {
    resumo: `Exemplo de análise pra "${c.titulo}".`,
    titulo: 'Dublagem com fisheye no ensaio',
    tipo: 'dublagem com 3 cortes',
    estatico: false,
    formato: 'video_curto',
    situacoes: ['estudio'],
    precisa_apoio: true,
    motivo_apoio: 'A câmera acompanha o vocalista andando.',
    redes: ['instagram', 'tiktok', 'inventada'],
    texto_na_tela: ['quando o refrão chega'],
    audio: 'trecho de "Lutar ou Fugir"',
    sugestoes_texto: ['quando o ensaio vira show', 'a gente no volume máximo', 'pov: o refrão chegou'],
    roteiro: [
      { plano: 'Close na bateria, entrada do refrão', duracao: '2s' },
      { plano: 'Fisheye no vocal dublando, câmera andando junto', duracao: '4s' },
      { plano: 'Banda inteira, plano aberto', duracao: '3s' },
    ],
    precisa_ter: ['lente fisheye', 'os três de preto'],
  }
}

await principal()

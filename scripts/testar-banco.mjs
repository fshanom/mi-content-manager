// Teste de ponta a ponta das regras do banco (RLS, triggers, realtime-ready).
// Uso: node --env-file=.env.local scripts/testar-banco.mjs
import { createClient } from '@supabase/supabase-js'

const URL = process.env.SUPABASE_URL
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const anon = () => createClient(URL, process.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
let falhas = 0
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) falhas++ }

const SENHA = 'senha-teste-123'

/** Cadastro pelo app (signUp); se já existe, só entra. */
async function usuario(email) {
  const c = anon()
  const cad = await c.auth.signUp({ email, password: SENHA })
  if (cad.error && !/already registered/i.test(cad.error.message)) throw cad.error
  const { error } = await c.auth.signInWithPassword({ email, password: SENHA })
  if (error) throw error
  return c
}

const filipe = await usuario('filipe@exemplo.com')

// 0. Cadastro só para a banda
const { error: erroCadastro } = await anon().auth.signUp({ email: 'invasor@exemplo.com', password: SENHA })
ok(!!erroCadastro, `cadastro com e-mail de fora é recusado (${erroCadastro?.message})`)

// Login sem vínculo com a banda: cadastra como integrante temporário e depois remove da lista
await admin.from('membros').insert({ nome: 'Temporário', email: 'estranho@exemplo.com' })
const estranho = await usuario('estranho@exemplo.com')
await admin.from('membros').delete().eq('email', 'estranho@exemplo.com')

// 1. Membro lê; estranho não lê nada
const { data: m1 } = await filipe.from('membros').select('*')
ok(m1?.length === 3, `membro vê os 3 integrantes (${m1?.length})`)
ok(m1?.find((m) => m.email === 'filipe@exemplo.com')?.user_id, 'login foi ligado ao integrante pelo e-mail (trigger)')
const { data: e1 } = await estranho.from('encontros').select('*')
ok(e1?.length === 0, 'quem não é da banda não vê encontros')
const { error: insErr } = await estranho.from('demandas').insert({ titulo: 'invasão' })
ok(!!insErr, 'quem não é da banda não cria demanda')
const { data: tk } = await estranho.rpc('ics_token')
ok(!tk, 'quem não é da banda não pega o token do .ics')
const { data: tk2 } = await filipe.rpc('ics_token')
ok(typeof tk2 === 'string' && tk2.length > 20, 'membro pega o token do .ics')
const { data: cfg } = await filipe.from('config').select('*')
ok(!cfg?.length, 'tabela config fica fechada para o front')

// 2. Fluxo de conteúdo: ideia -> roteiro (agendada) -> gravada; sair do roteiro volta a aprovada
const { data: grav } = await filipe.from('encontros').insert({ titulo: 'Teste gravação', tipo: 'gravacao', inicio: new Date(Date.now() + 86400000).toISOString() }).select().single()
ok(grav?.criado_por, 'criado_por preenchido automaticamente')
const { data: ideia } = await filipe.from('conteudos').insert({ titulo: 'Teste ideia', formato: 'video_curto', redes: ['tiktok', 'instagram'] }).select().single()
ok(ideia?.status === 'ideia', 'ideia nasce como "ideia"')
const { data: ag } = await filipe.from('conteudos').update({ encontro_id: grav.id, ordem_gravacao: 1 }).eq('id', ideia.id).select().single()
ok(ag?.status === 'agendada', `ao entrar no roteiro vira "agendada" (${ag?.status})`)
const { data: gr } = await filipe.from('conteudos').update({ status: 'gravada' }).eq('id', ideia.id).select().single()
ok(gr?.status === 'gravada', 'marcar como gravada')
const { data: ideia2 } = await filipe.from('conteudos').insert({ titulo: 'Teste 2', encontro_id: grav.id }).select().single()
ok(ideia2?.status === 'agendada', 'criar já num dia de gravação nasce "agendada"')
const { data: volta } = await filipe.from('conteudos').update({ encontro_id: null }).eq('id', ideia2.id).select().single()
ok(volta?.status === 'aprovada' && volta.ordem_gravacao === null, 'sair do roteiro volta a "aprovada"')

// 3. Referência com cascade
await filipe.from('referencias').insert({ conteudo_id: ideia2.id, url: 'https://www.tiktok.com/@x/video/1', plataforma: 'tiktok' })
const { data: comRef } = await filipe.from('conteudos').select('*, referencias(*)').eq('id', ideia2.id).single()
ok(comRef?.referencias?.length === 1, 'referência aparece junto do conteúdo')
await filipe.from('conteudos').delete().eq('id', ideia2.id)
const { data: orf } = await admin.from('referencias').select('id').eq('conteudo_id', ideia2.id)
ok(orf?.length === 0, 'excluir conteúdo apaga as referências')

// 4. Excluir encontro solta o conteúdo
await filipe.from('encontros').delete().eq('id', grav.id)
const { data: solto } = await filipe.from('conteudos').select('*').eq('id', ideia.id).single()
ok(solto?.encontro_id === null, 'excluir encontro solta o conteúdo do roteiro')
await filipe.from('conteudos').delete().eq('id', ideia.id)

// 5. Perfil: só edita o próprio
const gabriel = m1.find((m) => m.apelido === 'Gabriel')
const { data: upd } = await filipe.from('membros').update({ apelido: 'hack' }).eq('id', gabriel.id).select()
ok(!upd?.length, 'não edita o perfil dos outros')

// 6. Token de captura (Atalho do iPhone)
const { data: tc1 } = await filipe.rpc('meu_token_captura')
const { data: tc2 } = await filipe.rpc('meu_token_captura')
ok(typeof tc1 === 'string' && tc1.length > 20 && tc1 === tc2, 'membro pega o token de captura (estável entre chamadas)')
const { data: tcEstranho } = await estranho.rpc('meu_token_captura')
ok(!tcEstranho, 'quem não é da banda não ganha token de captura')
const { data: tcLista } = await filipe.from('tokens_captura').select('*')
ok(!tcLista?.length, 'tabela tokens_captura fica fechada para o front')
const { data: tc3 } = await filipe.rpc('gerar_token_captura')
const { data: tc4 } = await filipe.rpc('meu_token_captura')
ok(tc3 && tc3 !== tc1 && tc3 === tc4, 'gerar token novo troca o antigo')
const { data: dono } = await admin.from('tokens_captura').select('membro_id').eq('token', tc3).single()
ok(dono?.membro_id === m1.find((m) => m.email === 'filipe@exemplo.com').id, 'o token pertence ao integrante certo')

// 7. Ata das demandas e conclusão
const gabrielCli = await usuario('gabriel@exemplo.com')
const { data: dem } = await filipe.from('demandas').insert({ titulo: 'Teste ata' }).select().single()
ok(dem?.concluida_em === null, 'demanda nova nasce sem data de conclusão')
const { data: nota, error: erroNota } = await filipe.from('demanda_notas').insert({ demanda_id: dem.id, texto: 'Combinado: Filipe liga amanhã.' }).select().single()
ok(!erroNota && nota?.criado_por === m1.find((m) => m.email === 'filipe@exemplo.com').id, `nota fica no nome de quem escreveu (${erroNota?.message ?? 'ok'})`)
const { data: notaGab } = await gabrielCli.from('demanda_notas').select('*').eq('demanda_id', dem.id)
ok(notaGab?.length === 1, 'outro integrante lê a ata')
const { data: editGab } = await gabrielCli.from('demanda_notas').update({ texto: 'editado por outro' }).eq('id', nota.id).select()
ok(!editGab?.length, 'ninguém edita a nota dos outros')
const { data: apagaGab } = await gabrielCli.from('demanda_notas').delete().eq('id', nota.id).select()
ok(!apagaGab?.length, 'ninguém apaga a nota dos outros')
const { error: erroFalso } = await gabrielCli.from('demanda_notas').insert({ demanda_id: dem.id, texto: 'em nome do Filipe', criado_por: nota.criado_por })
ok(!!erroFalso, 'não dá pra escrever no nome de outro')
const { data: notaEstranho } = await estranho.from('demanda_notas').select('*')
ok(!notaEstranho?.length, 'quem não é da banda não lê a ata')
const { data: editFilipe } = await filipe.from('demanda_notas').update({ texto: 'Combinado: Filipe liga hoje.' }).eq('id', nota.id).select().single()
ok(editFilipe?.texto === 'Combinado: Filipe liga hoje.', 'o autor edita a própria nota')

const { data: feitaKanban } = await filipe.from('demandas').update({ status: 'feita' }).eq('id', dem.id).select().single()
ok(!!feitaKanban?.concluida_em, `virar "feita" grava a data de conclusão (${feitaKanban?.concluida_em})`)
const { data: reaberta } = await filipe.from('demandas').update({ status: 'fazendo' }).eq('id', dem.id).select().single()
ok(reaberta?.concluida_em === null, 'sair de "feita" limpa a data')

const diaEnc = '2026-12-12'
const { data: ensaio } = await filipe.from('encontros').insert({ titulo: 'Ensaio teste', tipo: 'ensaio', inicio: `${diaEnc}T22:00:00Z` }).select().single()
const { data: marcada, error: erroMarcar } = await gabrielCli.rpc('marcar_demanda_no_encontro', { p_demanda: dem.id, p_encontro: ensaio.id, p_feita: true })
ok(!erroMarcar && marcada?.status === 'feita' && marcada?.concluida_em === diaEnc, `check no encontro: feita com a data do encontro (${erroMarcar?.message ?? marcada?.concluida_em})`)
const { data: autos } = await filipe.from('demanda_notas').select('*').eq('demanda_id', dem.id).eq('tipo', 'conclusao')
ok(autos?.length === 1 && autos[0].texto === 'Concluída no ensaio de 12/12' && autos[0].encontro_id === ensaio.id, `nota automática na ata (${autos?.[0]?.texto})`)
await gabrielCli.rpc('marcar_demanda_no_encontro', { p_demanda: dem.id, p_encontro: ensaio.id, p_feita: true })
const { data: autos2 } = await filipe.from('demanda_notas').select('id').eq('demanda_id', dem.id).eq('tipo', 'conclusao')
ok(autos2?.length === 1, 'marcar de novo não duplica a nota')
const { data: desmarcada } = await filipe.rpc('marcar_demanda_no_encontro', { p_demanda: dem.id, p_encontro: ensaio.id, p_feita: false })
const { data: autos3 } = await filipe.from('demanda_notas').select('id').eq('demanda_id', dem.id).eq('tipo', 'conclusao')
ok(desmarcada?.status === 'a_fazer' && desmarcada?.concluida_em === null && !autos3?.length, 'desmarcar volta pra "a fazer", limpa a data e tira a nota (mesmo sendo de outro)')
const { error: erroEstranhoRpc } = await estranho.rpc('marcar_demanda_no_encontro', { p_demanda: dem.id, p_encontro: ensaio.id, p_feita: true })
const { data: intacta } = await admin.from('demandas').select('status').eq('id', dem.id).single()
ok(!!erroEstranhoRpc && intacta?.status === 'a_fazer', 'quem não é da banda não marca demanda')

await filipe.from('demandas').delete().eq('id', dem.id)
const { data: orfas } = await admin.from('demanda_notas').select('id').eq('demanda_id', dem.id)
ok(!orfas?.length, 'excluir a demanda apaga a ata')
await filipe.from('encontros').delete().eq('id', ensaio.id)

// 8. Publicação por rede
const pubs = async (id) => (await filipe.from('publicacoes').select('*').eq('conteudo_id', id).order('rede')).data ?? []
const { data: peca } = await filipe.from('conteudos').insert({ titulo: 'Teste publicação', redes: ['instagram', 'tiktok'] }).select().single()
let ps = await pubs(peca.id)
ok(ps.length === 2 && ps.every((p) => p.status === 'planejada'), `conteúdo novo cria uma publicação por rede (${ps.map((p) => p.rede)})`)
await filipe.from('conteudos').update({ redes: ['instagram', 'tiktok', 'youtube'] }).eq('id', peca.id)
ps = await pubs(peca.id)
ok(ps.length === 3, 'marcar rede nova cria a publicação')
const ig = ps.find((p) => p.rede === 'instagram')
const { data: igPub } = await filipe.from('publicacoes').update({ status: 'publicada', link: 'https://www.instagram.com/reel/x/' }).eq('id', ig.id).select().single()
ok(!!igPub?.publicada_em, `publicar grava a data (${igPub?.publicada_em})`)
await filipe.from('conteudos').update({ redes: ['tiktok'] }).eq('id', peca.id)
ps = await pubs(peca.id)
ok(ps.length === 2 && ps.some((p) => p.rede === 'instagram' && p.status === 'publicada') && !ps.some((p) => p.rede === 'youtube'), 'desmarcar rede apaga a planejada, mas não a que já saiu')
await filipe.from('publicacoes').update({ status: 'publicada' }).eq('conteudo_id', peca.id).eq('rede', 'tiktok')
let { data: pc } = await filipe.from('conteudos').select('status').eq('id', peca.id).single()
ok(pc?.status === 'publicada', `todas as redes no ar = conteúdo "publicada" (${pc?.status})`)
await filipe.from('publicacoes').update({ status: 'planejada' }).eq('conteudo_id', peca.id).eq('rede', 'tiktok')
;({ data: pc } = await filipe.from('conteudos').select('status').eq('id', peca.id).single())
ok(pc?.status === 'gravada', `uma rede volta pra planejada = conteúdo volta pra "gravada" (${pc?.status})`)
const tkPub = (await pubs(peca.id)).find((p) => p.rede === 'tiktok')
ok(tkPub.publicada_em === null, 'voltar pra planejada limpa a data de publicação')

const { data: peca2 } = await filipe.from('conteudos').insert({ titulo: 'Teste pulada', redes: ['instagram', 'youtube'] }).select().single()
await filipe.from('publicacoes').update({ status: 'pulada' }).eq('conteudo_id', peca2.id).eq('rede', 'youtube')
await filipe.from('publicacoes').update({ status: 'publicada' }).eq('conteudo_id', peca2.id).eq('rede', 'instagram')
;({ data: pc } = await filipe.from('conteudos').select('status').eq('id', peca2.id).single())
ok(pc?.status === 'publicada', 'uma no ar + uma pulada = conteúdo "publicada"')

const { data: peca3 } = await filipe.from('conteudos').insert({ titulo: 'Teste pipeline', redes: ['instagram', 'tiktok'], status: 'em_edicao' }).select().single()
await filipe.from('conteudos').update({ status: 'publicada' }).eq('id', peca3.id)
ps = await pubs(peca3.id)
ok(ps.length === 2 && ps.every((p) => p.status === 'publicada' && p.publicada_em), 'arrastar pra "Publicada" no pipeline publica todas as redes')

// Duas redes mudando ao mesmo tempo (dois toques rápidos / dois integrantes): o conteúdo ainda tem que virar "publicada"
let corridasOk = 0
for (let i = 0; i < 8; i++) {
  const { data: pc4 } = await filipe.from('conteudos').insert({ titulo: `Teste corrida ${i}`, redes: ['instagram', 'tiktok'] }).select().single()
  await Promise.all([
    filipe.from('publicacoes').update({ status: 'publicada' }).eq('conteudo_id', pc4.id).eq('rede', 'instagram'),
    gabrielCli.from('publicacoes').update({ status: 'pulada' }).eq('conteudo_id', pc4.id).eq('rede', 'tiktok'),
  ])
  const { data: st } = await filipe.from('conteudos').select('status').eq('id', pc4.id).single()
  if (st?.status === 'publicada') corridasOk++
  await filipe.from('conteudos').delete().eq('id', pc4.id)
}
ok(corridasOk === 8, `mudanças simultâneas em redes diferentes ainda publicam o conteúdo (${corridasOk}/8)`)

const { data: pubEstranho } = await estranho.from('publicacoes').select('*')
ok(!pubEstranho?.length, 'quem não é da banda não vê publicações')
const { data: metas } = await filipe.from('metas_conteudo').select('*').order('rede')
ok(metas?.length === 3 && metas.every((m) => m.por_semana === 1), 'metas começam em 1 por semana em cada rede')
const { data: metaEstranho } = await estranho.from('metas_conteudo').update({ por_semana: 9 }).eq('rede', 'tiktok').select()
ok(!metaEstranho?.length, 'quem não é da banda não mexe nas metas')
const { data: metaNova } = await filipe.from('metas_conteudo').update({ por_semana: 2 }).eq('rede', 'tiktok').select().single()
ok(metaNova?.por_semana === 2, 'membro ajusta a meta')
await filipe.from('metas_conteudo').update({ por_semana: 1 }).eq('rede', 'tiktok')

await filipe.from('conteudos').delete().in('id', [peca.id, peca2.id, peca3.id])
const { data: pubsOrfas } = await admin.from('publicacoes').select('id').in('conteudo_id', [peca.id, peca2.id, peca3.id])
ok(!pubsOrfas?.length, 'excluir o conteúdo apaga as publicações')

// 9. Presença: stories e meta geral
const hojeBR = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
const { data: st1, error: erroSt } = await filipe.from('stories').insert({ rede: 'instagram' }).select().single()
ok(!erroSt && st1?.dia === hojeBR, `story registrado com o dia de hoje em Brasília (${erroSt?.message ?? st1?.dia})`)
ok(st1?.criado_por === m1.find((m) => m.email === 'filipe@exemplo.com').id, 'story fica no nome de quem registrou')
const { data: stGab } = await gabrielCli.from('stories').select('*').eq('id', st1.id)
ok(stGab?.length === 1, 'outro integrante vê o story')
const { data: apagaGabSt } = await gabrielCli.from('stories').delete().eq('id', st1.id).select()
ok(!apagaGabSt?.length, 'ninguém apaga o story dos outros')
const { error: erroYt } = await filipe.from('stories').insert({ rede: 'youtube' })
ok(!!erroYt, 'story só no Instagram ou TikTok')
const { data: stEstranho } = await estranho.from('stories').select('*')
ok(!stEstranho?.length, 'quem não é da banda não vê stories')
const { error: erroStEstranho } = await estranho.from('stories').insert({ rede: 'instagram' })
ok(!!erroStEstranho, 'quem não é da banda não registra story')
const { data: apagaSt } = await filipe.from('stories').delete().eq('id', st1.id).select()
ok(apagaSt?.length === 1, 'o autor desfaz o próprio story')
const { data: mg } = await filipe.from('metas_gerais').select('*').single()
ok(mg?.dias_com_post_por_semana === 7, 'meta de presença começa em 7 dias')
const { data: mg2 } = await filipe.from('metas_gerais').update({ dias_com_post_por_semana: 5 }).eq('id', true).select().single()
ok(mg2?.dias_com_post_por_semana === 5, 'membro ajusta a meta de presença')
const { error: erroMg } = await filipe.from('metas_gerais').update({ dias_com_post_por_semana: 8 }).eq('id', true)
ok(!!erroMg, 'meta de presença vai de 0 a 7')
await filipe.from('metas_gerais').update({ dias_com_post_por_semana: 7 }).eq('id', true)
const { data: mgEstranho } = await estranho.from('metas_gerais').update({ dias_com_post_por_semana: 1 }).eq('id', true).select()
ok(!mgEstranho?.length, 'quem não é da banda não mexe na meta de presença')

// 10. Material: anexos e Storage
const { data: cAnexo } = await filipe.from('conteudos').insert({ titulo: 'Teste material', redes: ['instagram'] }).select().single()
const { data: link, error: erroLink } = await filipe.from('anexos').insert({ conteudo_id: cAnexo.id, url: 'https://drive.google.com/file/d/abc123/view', tipo: 'bruto' }).select().single()
ok(!erroLink && link?.criado_por, `anexo de link no nome de quem anexou (${erroLink?.message ?? 'ok'})`)
const { error: erroAmbos } = await filipe.from('anexos').insert({ conteudo_id: cAnexo.id, url: 'https://x.com', arquivo_path: 'conteudos/x.webp' })
ok(!!erroAmbos, 'anexo não pode ter link e arquivo ao mesmo tempo')
const { error: erroNenhum } = await filipe.from('anexos').insert({ conteudo_id: cAnexo.id })
ok(!!erroNenhum, 'anexo precisa de link ou arquivo')
const { data: anexoGab } = await gabrielCli.from('anexos').select('*').eq('conteudo_id', cAnexo.id)
ok(anexoGab?.length === 1, 'outro integrante vê o material')
const { data: anexoEstranho } = await estranho.from('anexos').select('*')
ok(!anexoEstranho?.length, 'quem não é da banda não vê o material')

// Storage (bucket privado)
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64')
const caminho = `conteudos/${cAnexo.id}/teste.png`
const { error: erroUp } = await filipe.storage.from('anexos').upload(caminho, png, { contentType: 'image/png' })
ok(!erroUp, `membro envia imagem (${erroUp?.message ?? 'ok'})`)
const { error: erroForaPasta } = await filipe.storage.from('anexos').upload('solto.png', png, { contentType: 'image/png' })
ok(!!erroForaPasta, 'só dá pra enviar dentro de conteudos/')
const { error: erroTxt } = await filipe.storage.from('anexos').upload(`conteudos/${cAnexo.id}/x.txt`, Buffer.from('oi'), { contentType: 'text/plain' })
ok(!!erroTxt, 'bucket só aceita imagem')
const { error: erroUpEstranho } = await estranho.storage.from('anexos').upload(`conteudos/${cAnexo.id}/invasor.png`, png, { contentType: 'image/png' })
ok(!!erroUpEstranho, 'quem não é da banda não envia')
const { data: assinadaGab } = await gabrielCli.storage.from('anexos').createSignedUrl(caminho, 60)
ok(!!assinadaGab?.signedUrl, 'outro integrante abre a imagem (link temporário)')
const { data: assinadaEstranho } = await estranho.storage.from('anexos').createSignedUrl(caminho, 60)
ok(!assinadaEstranho?.signedUrl, 'quem não é da banda não abre a imagem')
const { data: publica } = filipe.storage.from('anexos').getPublicUrl(caminho)
const rPub = await fetch(publica.publicUrl)
ok(rPub.status >= 400, `bucket é privado: link público não abre (${rPub.status})`)
const { data: apagado } = await filipe.storage.from('anexos').remove([caminho])
ok(apagado?.length === 1, 'membro apaga a imagem do Storage')

await filipe.from('conteudos').delete().eq('id', cAnexo.id)
const { data: anexosOrfaos } = await admin.from('anexos').select('id').eq('conteudo_id', cAnexo.id)
ok(!anexosOrfaos?.length, 'excluir o conteúdo apaga os anexos')

// 11. Capas (bucket público "miniaturas")
const png2 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64')
const capa = `capas/teste/${Date.now()}.png`
const { error: erroCapa } = await filipe.storage.from('miniaturas').upload(capa, png2, { contentType: 'image/png' })
ok(!erroCapa, `membro sobe capa manual (${erroCapa?.message ?? 'ok'})`)
const { error: erroCapaFora } = await filipe.storage.from('miniaturas').upload(`ref/x/${Date.now()}.png`, png2, { contentType: 'image/png' })
ok(!!erroCapaFora, 'membro só sobe em capas/ (ref/ e pub/ são do servidor)')
const { error: erroCapaEstranho } = await estranho.storage.from('miniaturas').upload(`capas/x/${Date.now()}.png`, png2, { contentType: 'image/png' })
ok(!!erroCapaEstranho, 'quem não é da banda não sobe capa')
const rCapa = await fetch(filipe.storage.from('miniaturas').getPublicUrl(capa).data.publicUrl)
ok(rCapa.ok, `capa abre por link público (${rCapa.status})`)
await filipe.storage.from('miniaturas').remove([capa])

// 12. Roteiro pronto
const { data: rp } = await filipe.from('conteudos').insert({ titulo: 'Teste roteiro pronto', redes: ['instagram'] }).select().single()
ok(rp?.roteiro_pronto === false && rp.roteiro_pronto_em === null, 'conteúdo novo nasce com roteiro a fazer')
const { data: rp2 } = await gabrielCli.from('conteudos').update({ roteiro_pronto: true }).eq('id', rp.id).select().single()
ok(rp2?.roteiro_pronto && rp2.roteiro_pronto_em && rp2.roteiro_pronto_por === m1.find((m) => m.apelido === 'Gabriel').id, 'marcar pronto grava quando e quem (Gabriel)')
const { data: rp3 } = await filipe.from('conteudos').update({ descricao: 'mudou o texto' }).eq('id', rp.id).select().single()
ok(rp3?.roteiro_pronto && rp3.roteiro_pronto_por === rp2.roteiro_pronto_por, 'editar o texto não mexe no check')
const { data: rp4 } = await filipe.from('conteudos').update({ roteiro_pronto: false }).eq('id', rp.id).select().single()
ok(rp4?.roteiro_pronto === false && rp4.roteiro_pronto_em === null && rp4.roteiro_pronto_por === null, 'desmarcar limpa quando e quem')
const { data: rpEstranho } = await estranho.from('conteudos').update({ roteiro_pronto: true }).eq('id', rp.id).select()
ok(!rpEstranho?.length, 'quem não é da banda não marca roteiro pronto')
await filipe.from('conteudos').delete().eq('id', rp.id)

// 13. Como gravar: apoio e situações
const { data: cg } = await filipe.from('conteudos').insert({ titulo: 'Teste como gravar', redes: ['instagram'] }).select().single()
ok(cg?.precisa_apoio === false && Array.isArray(cg.situacoes) && cg.situacoes.length === 0, 'conteúdo novo: dá no tripé e sem situação')
const { data: cg2, error: erroCg } = await gabrielCli.from('conteudos').update({ precisa_apoio: true, situacoes: ['estudio', 'externo'] }).eq('id', cg.id).select().single()
ok(!erroCg && cg2?.precisa_apoio && cg2.situacoes.join() === 'estudio,externo', `membro marca apoio e situações (${erroCg?.message ?? cg2?.situacoes})`)
const { error: erroSit } = await filipe.from('conteudos').update({ situacoes: ['praia'] }).eq('id', cg.id)
ok(!!erroSit, 'situação fora da lista é recusada')
const { error: erroMistura } = await filipe.from('conteudos').update({ situacoes: ['sem_gravacao', 'estudio'], precisa_apoio: false }).eq('id', cg.id)
ok(!!erroMistura, '"não precisa gravar" não se mistura com outra situação')
const { error: erroComApoio } = await filipe.from('conteudos').update({ situacoes: ['sem_gravacao'], precisa_apoio: true }).eq('id', cg.id)
ok(!!erroComApoio, '"não precisa gravar" não combina com "precisa de apoio"')
const { data: soEdicao, error: erroSo } = await filipe.from('conteudos').update({ situacoes: ['sem_gravacao'], precisa_apoio: false }).eq('id', cg.id).select().single()
ok(!erroSo && soEdicao?.situacoes.join() === 'sem_gravacao', `"não precisa gravar" sozinho é aceito (${erroSo?.message ?? 'ok'})`)
const { data: cgEstranho } = await estranho.from('conteudos').update({ precisa_apoio: false }).eq('id', cg.id).select()
ok(!cgEstranho?.length, 'quem não é da banda não mexe')
await filipe.from('conteudos').delete().eq('id', cg.id)
const { data: encApoio } = await filipe.from('encontros').insert({ titulo: 'Ensaio com apoio', tipo: 'ensaio', inicio: new Date().toISOString(), tem_apoio: true }).select().single()
ok(encApoio?.tem_apoio === true, 'encontro marca que vai ter alguém filmando')
await filipe.from('encontros').delete().eq('id', encApoio.id)

// 14. Estratégia (guia de cada rede)
const { data: secoes } = await filipe.from('estrategia_secoes').select('*')
ok(secoes?.length === 9, `guia começa com 9 seções (${secoes?.length})`)
const { data: secoesEstranho } = await estranho.from('estrategia_secoes').select('*')
ok(!secoesEstranho?.length, 'quem não é da banda não lê o guia')
const secIg = secoes.find((s) => s.aba === 'instagram' && s.secao === 'estrategia')
ok(secIg?.sugestao === true, 'seção começa marcada como sugestão')
const novosCampos = secIg.campos.map((c) => (c.chave === 'objetivo' ? { ...c, texto: 'Ser a vitrine da banda (editado)' } : c))
const { data: ed1 } = await gabrielCli.from('estrategia_secoes').update({ campos: novosCampos }).eq('id', secIg.id).eq('updated_at', secIg.updated_at).select().single()
ok(ed1 && ed1.sugestao === false && ed1.editado_por === m1.find((m) => m.apelido === 'Gabriel').id, 'editar grava quem editou e tira o "sugestão"')
const { data: hist } = await filipe.from('estrategia_historico').select('*').eq('secao_id', secIg.id)
ok(hist?.length === 1 && hist[0].campos.find((c) => c.chave === 'objetivo').texto.startsWith('Ser a **vitrine**'), 'versão anterior guardada no histórico')
const { data: conflito } = await filipe.from('estrategia_secoes').update({ campos: secIg.campos }).eq('id', secIg.id).eq('updated_at', secIg.updated_at).select()
ok(!conflito?.length, 'salvar com base antiga não sobrescreve (conflito detectado)')
const { data: restaurado } = await filipe.from('estrategia_secoes').update({ campos: hist[0].campos }).eq('id', secIg.id).select().single()
ok(restaurado?.campos.find((c) => c.chave === 'objetivo').texto.startsWith('Ser a **vitrine**'), 'restaurar versão anterior')
const { data: hist2 } = await filipe.from('estrategia_historico').select('id').eq('secao_id', secIg.id)
ok(hist2?.length === 2, 'restaurar também guarda a versão que estava')
const { data: secEstranhoUpd } = await estranho.from('estrategia_secoes').update({ campos: [] }).eq('id', secIg.id).select()
ok(!secEstranhoUpd?.length, 'quem não é da banda não edita o guia')

const { data: fmts } = await filipe.from('formatos_tecnicos').select('*')
ok(fmts?.length === 12 && fmts.every((f) => f.conferido_em), `12 formatos técnicos conferidos (${fmts?.length})`)
const { data: fNovo, error: erroF } = await filipe.from('formatos_tecnicos').insert({ rede: 'tiktok', nome: 'Teste', ordem: 99 }).select().single()
ok(!erroF && fNovo?.editado_por, 'membro cria formato (com quem criou)')
await filipe.from('formatos_tecnicos').delete().eq('id', fNovo.id)
const { error: erroFEstranho } = await estranho.from('formatos_tecnicos').insert({ rede: 'tiktok', nome: 'Invasor' })
ok(!!erroFEstranho, 'quem não é da banda não cria formato')
const { data: presets } = await filipe.from('exportacao_presets').select('*')
ok(presets?.length === 6 && new Set(presets.map((p) => p.programa)).size === 3, 'exportação: 3 programas × 2 tipos')
const { data: pEd } = await filipe.from('exportacao_presets').update({ resumo: presets[0].resumo + ' (ok)' }).eq('id', presets[0].id).select().single()
ok(pEd?.editado_por, 'editar preset grava quem editou')

await admin.auth.admin.listUsers().then(({ data }) => Promise.all(data.users.filter((u) => u.email === 'estranho@exemplo.com').map((u) => admin.auth.admin.deleteUser(u.id))))
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.')
process.exit(falhas ? 1 : 0)

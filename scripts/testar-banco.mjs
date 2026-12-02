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

await admin.auth.admin.listUsers().then(({ data }) => Promise.all(data.users.filter((u) => u.email === 'estranho@exemplo.com').map((u) => admin.auth.admin.deleteUser(u.id))))
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.')
process.exit(falhas ? 1 : 0)

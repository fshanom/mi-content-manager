import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from './auth'
import { supabase } from './supabase'
import type { Analise, Anexo, CampoSecao, FormatoTecnico, PresetExportacao, SecaoEstrategia, VersaoSecao, Conteudo, Demanda, DemandaNota, Encontro, Galeria, Membro, MetaConteudo, Publicacao, Referencia, Story, TipoAnexo } from './tipos'
import { reduzirImagem } from './imagens'
import { format, subDays } from 'date-fns'

async function ok<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(error.message)
  return data as T
}

/* ---------------- Realtime: invalida o cache quando alguém da banda muda algo ---------------- */
/** Tabela → o que invalidar quando ela muda. Toda tabela aqui precisa estar na publicação supabase_realtime. */
const TABELAS_REALTIME: Record<string, string[][]> = {
  encontros: [['encontros']],
  demandas: [['demandas']],
  demanda_notas: [['notas']],
  conteudos: [['conteudos']],
  referencias: [['conteudos'], ['galerias']],
  publicacoes: [['conteudos']],
  metas_conteudo: [['metas']],
  metas_gerais: [['meta-presenca']],
  stories: [['stories']],
  anexos: [['anexos']],
  analises: [['analises']],
  estrategia_secoes: [['estrategia']],
  formatos_tecnicos: [['formatos']],
  exportacao_presets: [['presets']],
  galerias: [['galerias']],
}

export function useRealtime() {
  const qc = useQueryClient()
  useEffect(() => {
    // Um canal por tabela: se uma tabela não estiver na publicação, o Supabase recusa só aquele
    // canal (antes, um canal único caía inteiro e nenhuma atualização chegava).
    const canais = Object.entries(TABELAS_REALTIME).map(([tabela, chaves]) =>
      supabase
        .channel(`mudancas-${tabela}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: tabela }, () => chaves.forEach((chave) => qc.invalidateQueries({ queryKey: chave })))
        .subscribe((status, erro) => {
          if (status === 'CHANNEL_ERROR') console.warn(`realtime: ${tabela} não assinou`, erro?.message)
        }),
    )
    return () => {
      canais.forEach((c) => supabase.removeChannel(c))
    }
  }, [qc])
}

/* ---------------- Membros ---------------- */
export function useMembros() {
  return useQuery({
    queryKey: ['membros'],
    queryFn: () => ok<Membro[]>(supabase.from('membros').select('*').order('nome')),
    staleTime: 5 * 60_000,
  })
}

export function useEuMembro() {
  const { sessao } = useAuth()
  const { data: membros, isLoading } = useMembros()
  const eu = membros?.find((m) => m.user_id === sessao?.user.id) ?? null
  return { eu, carregando: isLoading, membros: membros ?? [] }
}

/* ---------------- Encontros ---------------- */
export function useEncontros() {
  return useQuery({
    queryKey: ['encontros'],
    queryFn: () => ok<Encontro[]>(supabase.from('encontros').select('*').order('inicio')),
  })
}

export function useSalvarEncontro() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (e: Partial<Encontro>) => {
      const { id, ...dados } = e
      const q = id
        ? supabase.from('encontros').update(dados).eq('id', id).select().single()
        : supabase.from('encontros').insert(dados).select().single()
      return ok<Encontro>(q)
    },
    // otimista: arrastar no calendário não volta pro lugar antigo enquanto o banco responde
    onMutate: async (e) => {
      if (!e.id) return
      await qc.cancelQueries({ queryKey: ['encontros'] })
      const antes = qc.getQueryData<Encontro[]>(['encontros'])
      qc.setQueryData<Encontro[]>(['encontros'], (lista) => lista?.map((x) => (x.id === e.id ? { ...x, ...e } : x)))
      return { antes }
    },
    onError: (_e, _v, ctx) => ctx?.antes && qc.setQueryData(['encontros'], ctx.antes),
    onSettled: () => qc.invalidateQueries({ queryKey: ['encontros'] }),
  })
}

export function useExcluirEncontro() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ok(supabase.from('encontros').delete().eq('id', id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['encontros'] })
      qc.invalidateQueries({ queryKey: ['conteudos'] })
      qc.invalidateQueries({ queryKey: ['demandas'] })
    },
  })
}

/* ---------------- Demandas ---------------- */
export function useDemandas() {
  return useQuery({
    queryKey: ['demandas'],
    queryFn: () => ok<Demanda[]>(supabase.from('demandas').select('*').order('ordem')),
  })
}

export function useSalvarDemanda() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (d: Partial<Demanda>) => {
      const { id, ...dados } = d
      const q = id
        ? supabase.from('demandas').update(dados).eq('id', id).select().single()
        : supabase.from('demandas').insert(dados).select().single()
      return ok<Demanda>(q)
    },
    // atualização otimista: o card muda de coluna na hora
    onMutate: async (d) => {
      if (!d.id) return
      await qc.cancelQueries({ queryKey: ['demandas'] })
      const antes = qc.getQueryData<Demanda[]>(['demandas'])
      qc.setQueryData<Demanda[]>(['demandas'], (lista) => lista?.map((x) => (x.id === d.id ? { ...x, ...d } : x)))
      return { antes }
    },
    onError: (_e, _d, ctx) => ctx?.antes && qc.setQueryData(['demandas'], ctx.antes),
    onSettled: () => qc.invalidateQueries({ queryKey: ['demandas'] }),
  })
}

export function useExcluirDemanda() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ok(supabase.from('demandas').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['demandas'] }),
  })
}

/** Check de concluída na tela do encontro: status, data do encontro e nota automática na ata, de uma vez. */
export function useMarcarDemandaNoEncontro() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ demandaId, encontroId, feita }: { demandaId: string; encontroId: string; feita: boolean; dia: string }) =>
      ok<Demanda>(supabase.rpc('marcar_demanda_no_encontro', { p_demanda: demandaId, p_encontro: encontroId, p_feita: feita })),
    // o check responde na hora; o banco confirma depois
    onMutate: async ({ demandaId, feita, dia }) => {
      await qc.cancelQueries({ queryKey: ['demandas'] })
      const antes = qc.getQueryData<Demanda[]>(['demandas'])
      qc.setQueryData<Demanda[]>(['demandas'], (lista) =>
        lista?.map((x) => (x.id === demandaId ? { ...x, status: feita ? 'feita' : 'a_fazer', concluida_em: feita ? dia : null } : x)),
      )
      return { antes }
    },
    onError: (_e, _v, ctx) => ctx?.antes && qc.setQueryData(['demandas'], ctx.antes),
    onSettled: (_d, _e, { demandaId }) => {
      qc.invalidateQueries({ queryKey: ['demandas'] })
      qc.invalidateQueries({ queryKey: ['notas', demandaId] })
    },
  })
}

/* ---------------- Ata das demandas ---------------- */
export function useNotas(demandaId: string | undefined) {
  return useQuery({
    queryKey: ['notas', demandaId],
    enabled: !!demandaId,
    queryFn: () => ok<DemandaNota[]>(supabase.from('demanda_notas').select('*').eq('demanda_id', demandaId!).order('created_at')),
  })
}

export function useSalvarNota() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (n: Partial<DemandaNota> & { demanda_id: string }) => {
      const { id, ...dados } = n
      const q = id
        ? supabase.from('demanda_notas').update({ texto: dados.texto }).eq('id', id).select().single()
        : supabase.from('demanda_notas').insert({ demanda_id: dados.demanda_id, texto: dados.texto, encontro_id: dados.encontro_id ?? null }).select().single()
      return ok<DemandaNota>(q)
    },
    onSuccess: (n) => qc.invalidateQueries({ queryKey: ['notas', n.demanda_id] }),
  })
}

export function useExcluirNota() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (n: DemandaNota) => {
      await ok(supabase.from('demanda_notas').delete().eq('id', n.id))
      return n
    },
    onSuccess: (n) => qc.invalidateQueries({ queryKey: ['notas', n.demanda_id] }),
  })
}

/* ---------------- Conteúdos ---------------- */
export function useConteudos() {
  return useQuery({
    queryKey: ['conteudos'],
    queryFn: () =>
      ok<Conteudo[]>(
        supabase.from('conteudos').select('*, referencias(*), publicacoes(*)').order('ordem').order('created_at', { referencedTable: 'referencias' }),
      ),
  })
}

export function useSalvarConteudo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: Partial<Conteudo>) => {
      const { id, referencias: _r, publicacoes: _p, ...dados } = c
      const q = id
        ? supabase.from('conteudos').update(dados).eq('id', id).select().single()
        : supabase.from('conteudos').insert(dados).select().single()
      return ok<Conteudo>(q)
    },
    onMutate: async (c) => {
      if (!c.id) return
      await qc.cancelQueries({ queryKey: ['conteudos'] })
      const antes = qc.getQueryData<Conteudo[]>(['conteudos'])
      qc.setQueryData<Conteudo[]>(['conteudos'], (lista) => lista?.map((x) => (x.id === c.id ? { ...x, ...c } : x)))
      return { antes }
    },
    onError: (_e, _c, ctx) => ctx?.antes && qc.setQueryData(['conteudos'], ctx.antes),
    onSettled: () => qc.invalidateQueries({ queryKey: ['conteudos'] }),
  })
}

export function useExcluirConteudo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      // as imagens enviadas ficam no Storage e não somem sozinhas com o conteúdo
      await apagarPastaDoConteudo(id)
      return ok(supabase.from('conteudos').delete().eq('id', id))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['conteudos'] }),
  })
}

/* ---------------- Referências ---------------- */
/**
 * Chama /api/previa com o login: busca capa (e guarda no app), título e player.
 * Corpo: { referencia_id } | { publicacao_id } | { lote: true } | { resetar_falhas: true }.
 */
export async function chamarPrevia<T = unknown>(corpo: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const r = await fetch('/api/previa', {
    method: 'POST',
    headers: { authorization: `Bearer ${data.session?.access_token ?? ''}`, 'content-type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.erro ?? `erro ${r.status}`)
  return (await r.json()) as T
}

/* ---------------- Agente de análise ---------------- */
/** A análise mais recente de cada conteúdo (as antigas ficam só no banco). */
export function useAnalises() {
  return useQuery({
    queryKey: ['analises'],
    queryFn: async () => {
      const lista = await ok<Analise[]>(supabase.from('analises').select('*').order('created_at', { ascending: false }))
      const porConteudo = new Map<string, Analise>()
      for (const a of lista) if (!porConteudo.has(a.conteudo_id)) porConteudo.set(a.conteudo_id, a)
      return porConteudo
    },
    // enquanto tiver análise pendente, confere a cada 15 s (não depende só do realtime)
    refetchInterval: (q) => ([...(q.state.data?.values() ?? [])].some((a) => a.status === 'na_fila' || a.status === 'analisando') ? 15000 : false),
  })
}

/**
 * Pede análise ao /api/analisar (que põe na fila e acorda a tarefa do GitHub).
 * { conteudo_id } só acorda se já tem fila (ideia nova); { conteudo_id, forcar: true } = "Analisar";
 * { conteudo_id, video_path } = analisar o vídeo enviado; { pendentes: true } = todas as sem análise.
 */
export async function chamarAnalise<T = { fila: number; despachado: boolean }>(corpo: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const r = await fetch('/api/analisar', {
    method: 'POST',
    headers: { authorization: `Bearer ${data.session?.access_token ?? ''}`, 'content-type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.erro ?? `erro ${r.status}`)
  return (await r.json()) as T
}

export function usePedirAnalise() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (corpo: Record<string, unknown>) => chamarAnalise(corpo),
    onSettled: () => qc.invalidateQueries({ queryKey: ['analises'] }),
  })
}

/** "Enviar vídeo": sobe no bucket privado "videos" e pede a análise com ele. */
export function useEnviarVideoAnalise() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ conteudoId, arquivo }: { conteudoId: string; arquivo: File }) => {
      if (arquivo.size > 50 * 1024 * 1024) throw new Error('Vídeo maior que 50 MB. Corta um trecho ou manda em qualidade menor.')
      const ext = (arquivo.name.split('.').pop() || 'mp4').toLowerCase()
      const caminho = `conteudos/${conteudoId}/${crypto.randomUUID()}.${ext}`
      const { error } = await supabase.storage.from('videos').upload(caminho, arquivo, { contentType: arquivo.type || 'video/mp4' })
      if (error) throw new Error(error.message)
      return chamarAnalise({ conteudo_id: conteudoId, video_path: caminho })
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['analises'] }),
  })
}

/** Capa manual ("Trocar capa"): reduz o print e guarda no bucket público "miniaturas". */
export function useTrocarCapa() {
  const qc = useQueryClient()
  return useMutation({
    // galeria mostra a imagem grande: pede mais resolução que a miniatura dos cards
    mutationFn: async ({ referenciaId, arquivo, largura = 480 }: { referenciaId: string; arquivo: File; largura?: number }) => {
      const { blob, extensao } = await reduzirImagem(arquivo, largura, 0.85)
      const caminho = `capas/${referenciaId}/${crypto.randomUUID()}.${extensao}`
      const { error } = await supabase.storage.from('miniaturas').upload(caminho, blob, { contentType: blob.type || 'image/jpeg' })
      if (error) throw new Error(error.message)
      const url = supabase.storage.from('miniaturas').getPublicUrl(caminho).data.publicUrl
      return ok(supabase.from('referencias').update({ thumbnail_url: url, miniatura_status: 'ok' }).eq('id', referenciaId).select().single())
    },
    onSuccess: () => invalidarReferencias(qc),
  })
}

/** Referência mudou: atualiza quem mostra referências (conteúdos e galerias). */
const invalidarReferencias = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: ['conteudos'] })
  qc.invalidateQueries({ queryKey: ['galerias'] })
}

export function useSalvarReferencia() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (r: Partial<Referencia>) => {
      const { id, ...dados } = r
      const q = id
        ? supabase.from('referencias').update(dados).eq('id', id).select().single()
        : supabase.from('referencias').insert(dados).select().single()
      return ok<Referencia>(q)
    },
    // otimista nas galerias: etiqueta e nota respondem na hora
    onMutate: async (r) => {
      if (!r.id) return
      await qc.cancelQueries({ queryKey: ['galerias'] })
      const antes = qc.getQueryData<Galeria[]>(['galerias'])
      qc.setQueryData<Galeria[]>(['galerias'], (lista) =>
        lista?.map((g) => (g.referencias.some((x) => x.id === r.id) ? { ...g, referencias: g.referencias.map((x) => (x.id === r.id ? { ...x, ...r } : x)) } : g)),
      )
      return { antes }
    },
    onError: (_e, _r, ctx) => ctx?.antes && qc.setQueryData(['galerias'], ctx.antes),
    onSettled: () => invalidarReferencias(qc),
  })
}

/** Exclui a referência (e a imagem enviada, se for uma: o Storage não apaga sozinho). */
export function useExcluirReferencia() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (r: string | Pick<Referencia, 'id' | 'arquivo_path'>) => {
      const ref = typeof r === 'string' ? { id: r, arquivo_path: null } : r
      if (ref.arquivo_path) {
        const { error } = await supabase.storage.from(BUCKET).remove([ref.arquivo_path])
        if (error) throw new Error(error.message)
      }
      return ok(supabase.from('referencias').delete().eq('id', ref.id))
    },
    onSuccess: () => invalidarReferencias(qc),
  })
}

/* ---------------- Galerias de referência ---------------- */
// duas ligações entre as tabelas (referencias.galeria_id e galerias.capa_ref_id): diz qual usar
const COM_REFERENCIAS = '*, referencias:referencias!referencias_galeria_id_fkey(*)'

export function useGalerias() {
  return useQuery({
    queryKey: ['galerias'],
    queryFn: () =>
      ok<Galeria[]>(
        supabase.from('galerias').select(COM_REFERENCIAS).order('created_at', { ascending: false }).order('created_at', { referencedTable: 'referencias', ascending: false }),
      ),
  })
}

export function useSalvarGaleria() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (g: Partial<Galeria>) => {
      const { id, referencias: _r, ...dados } = g
      const q = id
        ? supabase.from('galerias').update(dados).eq('id', id).select(COM_REFERENCIAS).single()
        : supabase.from('galerias').insert(dados).select(COM_REFERENCIAS).single()
      return ok<Galeria>(q)
    },
    onMutate: async (g) => {
      if (!g.id) return
      await qc.cancelQueries({ queryKey: ['galerias'] })
      const antes = qc.getQueryData<Galeria[]>(['galerias'])
      qc.setQueryData<Galeria[]>(['galerias'], (lista) => lista?.map((x) => (x.id === g.id ? { ...x, ...g } : x)))
      return { antes }
    },
    onError: (_e, _g, ctx) => ctx?.antes && qc.setQueryData(['galerias'], ctx.antes),
    onSettled: () => qc.invalidateQueries({ queryKey: ['galerias'] }),
  })
}

export function useExcluirGaleria() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      // as imagens enviadas ficam no Storage e não somem sozinhas com a galeria
      const pasta = `galerias/${id}`
      const { data } = await supabase.storage.from(BUCKET).list(pasta, { limit: 1000 })
      if (data?.length) await supabase.storage.from(BUCKET).remove(data.map((f) => `${pasta}/${f.name}`))
      return ok(supabase.from('galerias').delete().eq('id', id))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['galerias'] }),
  })
}

/** Reduz e envia imagens pra galeria (bucket privado) e cria uma referência pra cada. */
export function useEnviarImagensGaleria(galeriaId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ arquivos, etiquetas = [] }: { arquivos: File[]; etiquetas?: string[] }) => {
      const criadas: Referencia[] = []
      for (const arquivo of arquivos) {
        const { blob, extensao } = await reduzirImagem(arquivo)
        const caminho = `galerias/${galeriaId}/${crypto.randomUUID()}.${extensao}`
        const { error } = await supabase.storage.from(BUCKET).upload(caminho, blob, { contentType: blob.type || 'image/jpeg' })
        if (error) throw new Error(error.message)
        const titulo = arquivo.name && !/^image\.\w+$/.test(arquivo.name) ? arquivo.name.replace(/\.\w+$/, '') : null
        try {
          criadas.push(
            await ok<Referencia>(
              supabase
                .from('referencias')
                .insert({ galeria_id: galeriaId, arquivo_path: caminho, plataforma: 'outro', titulo, tamanho_bytes: blob.size, etiquetas })
                .select()
                .single(),
            ),
          )
        } catch (e) {
          await supabase.storage.from(BUCKET).remove([caminho]) // não deixa arquivo órfão
          throw e
        }
      }
      return criadas
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['galerias'] }),
  })
}

/* ---------------- Publicações (uma por rede) ---------------- */
export function useSalvarPublicacao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...dados }: Partial<Publicacao> & { id: string }) =>
      ok<Publicacao>(supabase.from('publicacoes').update(dados).eq('id', id).select().single()),
    // responde na hora (calendário e check)
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: ['conteudos'] })
      const antes = qc.getQueryData<Conteudo[]>(['conteudos'])
      qc.setQueryData<Conteudo[]>(['conteudos'], (lista) =>
        lista?.map((c) => (c.publicacoes?.some((x) => x.id === p.id) ? { ...c, publicacoes: c.publicacoes.map((x) => (x.id === p.id ? { ...x, ...p } : x)) } : c)),
      )
      return { antes }
    },
    onError: (_e, _p, ctx) => ctx?.antes && qc.setQueryData(['conteudos'], ctx.antes),
    // o status do conteúdo pode mudar por trigger
    onSettled: () => qc.invalidateQueries({ queryKey: ['conteudos'] }),
  })
}

export function useMetas() {
  return useQuery({
    queryKey: ['metas'],
    queryFn: () => ok<MetaConteudo[]>(supabase.from('metas_conteudo').select('rede, por_semana')),
    staleTime: 5 * 60_000,
  })
}

export function useSalvarMeta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ rede, por_semana }: MetaConteudo) => ok(supabase.from('metas_conteudo').update({ por_semana }).eq('rede', rede).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['metas'] }),
  })
}

/* ---------------- Presença: meta de dias e stories ---------------- */
export function useMetaPresenca() {
  return useQuery({
    queryKey: ['meta-presenca'],
    queryFn: async () => (await ok<{ dias_com_post_por_semana: number }>(supabase.from('metas_gerais').select('dias_com_post_por_semana').single())).dias_com_post_por_semana,
    staleTime: 5 * 60_000,
  })
}

export function useSalvarMetaPresenca() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (dias: number) => ok(supabase.from('metas_gerais').update({ dias_com_post_por_semana: dias }).eq('id', true).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meta-presenca'] }),
  })
}

/** Stories dos últimos 120 dias (dá pra calcular a sequência). */
export function useStories() {
  return useQuery({
    queryKey: ['stories'],
    queryFn: () => ok<Story[]>(supabase.from('stories').select('*').gte('dia', format(subDays(new Date(), 120), 'yyyy-MM-dd')).order('created_at')),
  })
}

export function useRegistrarStory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (rede: Story['rede']) => ok<Story>(supabase.from('stories').insert({ rede }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stories'] }),
  })
}

export function useDesfazerStory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ok(supabase.from('stories').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stories'] }),
  })
}

/* ---------------- Material (anexos) ---------------- */
const BUCKET = 'anexos'

async function apagarPastaDoConteudo(conteudoId: string) {
  const pasta = `conteudos/${conteudoId}`
  // imagens do material e vídeos enviados pra análise que ainda não foram apagados
  for (const bucket of [BUCKET, 'videos']) {
    const { data } = await supabase.storage.from(bucket).list(pasta, { limit: 1000 })
    if (data?.length) await supabase.storage.from(bucket).remove(data.map((f) => `${pasta}/${f.name}`))
  }
}

export function useAnexos(conteudoId: string | undefined) {
  return useQuery({
    queryKey: ['anexos', conteudoId],
    enabled: !!conteudoId,
    queryFn: () => ok<Anexo[]>(supabase.from('anexos').select('*').eq('conteudo_id', conteudoId!).order('created_at')),
  })
}

/** Resumo pros cards: quantos anexos cada conteúdo tem e se já tem o corte final. */
export function useResumoAnexos() {
  return useQuery({
    queryKey: ['anexos', 'resumo'],
    queryFn: async () => {
      const lista = await ok<Pick<Anexo, 'conteudo_id' | 'tipo'>[]>(supabase.from('anexos').select('conteudo_id, tipo'))
      const mapa = new Map<string, { total: number; final: boolean }>()
      for (const a of lista) {
        const x = mapa.get(a.conteudo_id) ?? { total: 0, final: false }
        x.total++
        if (a.tipo === 'final') x.final = true
        mapa.set(a.conteudo_id, x)
      }
      return mapa
    },
  })
}

/** Soma do que foi enviado pro Storage (o plano gratuito tem 1 GB). */
export function useEspacoUsado() {
  return useQuery({
    queryKey: ['anexos', 'espaco'],
    queryFn: async () => {
      // material dos conteúdos + imagens das galerias
      const [anexos, refs] = await Promise.all([
        ok<{ tamanho_bytes: number | null }[]>(supabase.from('anexos').select('tamanho_bytes').not('arquivo_path', 'is', null)),
        ok<{ tamanho_bytes: number | null }[]>(supabase.from('referencias').select('tamanho_bytes').not('arquivo_path', 'is', null)),
      ])
      return [...anexos, ...refs].reduce((t, a) => t + (a.tamanho_bytes ?? 0), 0)
    },
  })
}

export function useSalvarLinkAnexo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: { id?: string; conteudo_id: string; url?: string; nome?: string | null; tipo?: TipoAnexo }) => {
      const { id, ...dados } = a
      const q = id
        ? supabase.from('anexos').update({ nome: dados.nome, tipo: dados.tipo }).eq('id', id).select().single()
        : supabase.from('anexos').insert({ conteudo_id: dados.conteudo_id, url: dados.url, nome: dados.nome || null, tipo: dados.tipo ?? 'outro' }).select().single()
      return ok<Anexo>(q)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['anexos'] }),
  })
}

/** Reduz e envia imagens (coladas, arrastadas ou escolhidas) e cria um anexo "imagem" pra cada. */
export function useEnviarImagens(conteudoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (arquivos: File[]) => {
      const criados: Anexo[] = []
      for (const arquivo of arquivos) {
        const { blob, extensao } = await reduzirImagem(arquivo)
        const caminho = `conteudos/${conteudoId}/${crypto.randomUUID()}.${extensao}`
        const { error } = await supabase.storage.from(BUCKET).upload(caminho, blob, { contentType: blob.type || 'image/jpeg' })
        if (error) throw new Error(error.message)
        const nome = arquivo.name && !/^image\.\w+$/.test(arquivo.name) ? arquivo.name.replace(/\.\w+$/, '') : null
        try {
          criados.push(
            await ok<Anexo>(
              supabase.from('anexos').insert({ conteudo_id: conteudoId, arquivo_path: caminho, tipo: 'imagem', nome, tamanho_bytes: blob.size }).select().single(),
            ),
          )
        } catch (e) {
          await supabase.storage.from(BUCKET).remove([caminho]) // não deixa arquivo órfão
          throw e
        }
      }
      return criados
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['anexos'] }),
  })
}

export function useExcluirAnexo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: Anexo) => {
      if (a.arquivo_path) {
        const { error } = await supabase.storage.from(BUCKET).remove([a.arquivo_path])
        if (error) throw new Error(error.message)
      }
      return ok(supabase.from('anexos').delete().eq('id', a.id))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['anexos'] }),
  })
}

/** Links temporários (1 h) pras imagens do bucket privado. Renova antes de vencer. */
export function useLinksAssinados(caminhos: string[]) {
  return useQuery({
    queryKey: ['assinados', ...caminhos],
    enabled: caminhos.length > 0,
    staleTime: 45 * 60_000,
    refetchInterval: 45 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(caminhos, 3600)
      if (error) throw new Error(error.message)
      const links: Record<string, string> = {}
      for (const d of data ?? []) if (d.path && d.signedUrl) links[d.path] = d.signedUrl
      return links
    },
  })
}

/* ---------------- Estratégia (guia de cada rede) ---------------- */
export function useSecoesEstrategia() {
  return useQuery({
    queryKey: ['estrategia'],
    queryFn: () => ok<SecaoEstrategia[]>(supabase.from('estrategia_secoes').select('*').order('ordem')),
  })
}

/** Erro de quando alguém salvou a mesma seção enquanto você editava. */
export class ConflitoEdicao extends Error {
  constructor() {
    super('alguém salvou essa seção enquanto você editava')
  }
}

/**
 * Salva os campos da seção. Com `base` (o updated_at de quando a edição começou), só grava
 * se ninguém mudou a seção nesse meio-tempo; senão lança ConflitoEdicao.
 */
export function useSalvarSecao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, campos, base }: { id: string; campos: CampoSecao[]; base?: string }) => {
      let q = supabase.from('estrategia_secoes').update({ campos }).eq('id', id)
      if (base) q = q.eq('updated_at', base)
      const { data, error } = await q.select()
      if (error) throw new Error(error.message)
      if (!data?.length) throw new ConflitoEdicao()
      return data[0] as SecaoEstrategia
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['estrategia'] })
      qc.invalidateQueries({ queryKey: ['versoes'] })
    },
  })
}

export function useVersoesSecao(secaoId: string | undefined) {
  return useQuery({
    queryKey: ['versoes', secaoId],
    enabled: !!secaoId,
    queryFn: () => ok<VersaoSecao[]>(supabase.from('estrategia_historico').select('*').eq('secao_id', secaoId!).order('guardado_em', { ascending: false }).limit(30)),
  })
}

export function useFormatosTecnicos() {
  return useQuery({
    queryKey: ['formatos'],
    queryFn: () => ok<FormatoTecnico[]>(supabase.from('formatos_tecnicos').select('*').order('ordem')),
  })
}

export function useSalvarFormatoTecnico() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (f: Partial<FormatoTecnico> & { rede: FormatoTecnico['rede'] }) => {
      const { id, editado_por: _e, updated_at: _u, ...dados } = f
      const q = id ? supabase.from('formatos_tecnicos').update(dados).eq('id', id).select().single() : supabase.from('formatos_tecnicos').insert(dados).select().single()
      return ok<FormatoTecnico>(q)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['formatos'] }),
  })
}

export function useExcluirFormatoTecnico() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ok(supabase.from('formatos_tecnicos').delete().eq('id', id)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['formatos'] }),
  })
}

export function usePresetsExportacao() {
  return useQuery({
    queryKey: ['presets'],
    queryFn: () => ok<PresetExportacao[]>(supabase.from('exportacao_presets').select('*').order('ordem')),
  })
}

export function useSalvarPreset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, texto, resumo }: { id: string; texto: string; resumo: string }) =>
      ok<PresetExportacao>(supabase.from('exportacao_presets').update({ texto, resumo }).eq('id', id).select().single()),
    onSettled: () => qc.invalidateQueries({ queryKey: ['presets'] }),
  })
}

/* ---------------- Token de captura (Atalho do iPhone) ---------------- */
export function useTokenCaptura() {
  return useQuery({
    queryKey: ['token-captura'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('meu_token_captura')
      if (error) throw new Error(error.message)
      return data as string | null
    },
  })
}

/** Gera um token novo; o antigo para de funcionar. */
export function useGerarTokenCaptura() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('gerar_token_captura')
      if (error) throw new Error(error.message)
      return data as string
    },
    onSuccess: (token) => qc.setQueryData(['token-captura'], token),
  })
}

/* ---------------- Feed .ics ---------------- */
export function useIcsToken() {
  return useQuery({
    queryKey: ['ics-token'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ics_token')
      if (error) throw new Error(error.message)
      return data as string | null
    },
  })
}

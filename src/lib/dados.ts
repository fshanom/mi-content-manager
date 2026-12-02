import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from './auth'
import { supabase } from './supabase'
import type { Conteudo, Demanda, DemandaNota, Encontro, Membro, MetaConteudo, Publicacao, Referencia, Story } from './tipos'
import { format, subDays } from 'date-fns'

async function ok<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(error.message)
  return data as T
}

/* ---------------- Realtime: invalida o cache quando alguém da banda muda algo ---------------- */
export function useRealtime() {
  const qc = useQueryClient()
  useEffect(() => {
    const canal = supabase
      .channel('mudancas-banda')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'encontros' }, () => qc.invalidateQueries({ queryKey: ['encontros'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'demandas' }, () => qc.invalidateQueries({ queryKey: ['demandas'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'demanda_notas' }, () => qc.invalidateQueries({ queryKey: ['notas'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conteudos' }, () => qc.invalidateQueries({ queryKey: ['conteudos'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'referencias' }, () => qc.invalidateQueries({ queryKey: ['conteudos'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'publicacoes' }, () => qc.invalidateQueries({ queryKey: ['conteudos'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'metas_conteudo' }, () => qc.invalidateQueries({ queryKey: ['metas'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'metas_gerais' }, () => qc.invalidateQueries({ queryKey: ['meta-presenca'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, () => qc.invalidateQueries({ queryKey: ['stories'] }))
      .subscribe()
    return () => {
      supabase.removeChannel(canal)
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ['encontros'] }),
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
    mutationFn: (id: string) => ok(supabase.from('conteudos').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['conteudos'] }),
  })
}

/* ---------------- Referências ---------------- */
export interface Previa {
  titulo: string | null
  thumbnail_url: string | null
}

export async function buscarPrevia(url: string): Promise<Previa> {
  try {
    const r = await fetch(`/api/preview?url=${encodeURIComponent(url)}`)
    if (!r.ok) return { titulo: null, thumbnail_url: null }
    return (await r.json()) as Previa
  } catch {
    return { titulo: null, thumbnail_url: null }
  }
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ['conteudos'] }),
  })
}

export function useExcluirReferencia() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ok(supabase.from('referencias').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['conteudos'] }),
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

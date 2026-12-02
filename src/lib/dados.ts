import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from './auth'
import { supabase } from './supabase'
import type { Conteudo, Demanda, Encontro, Membro, Referencia } from './tipos'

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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conteudos' }, () => qc.invalidateQueries({ queryKey: ['conteudos'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'referencias' }, () => qc.invalidateQueries({ queryKey: ['conteudos'] }))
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

/* ---------------- Conteúdos ---------------- */
export function useConteudos() {
  return useQuery({
    queryKey: ['conteudos'],
    queryFn: () =>
      ok<Conteudo[]>(
        supabase.from('conteudos').select('*, referencias(*)').order('ordem').order('created_at', { referencedTable: 'referencias' }),
      ),
  })
}

export function useSalvarConteudo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: Partial<Conteudo>) => {
      const { id, referencias: _r, ...dados } = c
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

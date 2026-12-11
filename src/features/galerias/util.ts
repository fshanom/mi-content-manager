import { useMemo } from 'react'
import { TIPOS_GALERIA, rotuloDe } from '../../lib/constantes'
import { useLinksAssinados } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { Encontro, Referencia, TipoGaleria } from '../../lib/tipos'

export const rotuloTipoGaleria = (t: TipoGaleria) => rotuloDe(TIPOS_GALERIA, t)
export const etiquetasSugeridas = (t: TipoGaleria) => TIPOS_GALERIA.find((x) => x.id === t)?.etiquetas ?? []

/** Endereço da imagem de cada referência: a enviada (link temporário do bucket privado) ou a capa guardada. */
export function useImagensDasReferencias(refs: Referencia[]) {
  const caminhos = useMemo(() => [...new Set(refs.map((r) => r.arquivo_path).filter((x): x is string => !!x))].sort(), [refs])
  const { data: links } = useLinksAssinados(caminhos)
  return (r: Referencia) => (r.arquivo_path ? (links?.[r.arquivo_path] ?? null) : r.thumbnail_url)
}

/** Recém-criada: o servidor ainda está buscando a capa. */
export const buscandoCapa = (r: Referencia) => !!r.url && !r.thumbnail_url && !r.miniatura_status && Date.now() - new Date(r.created_at).getTime() < 60_000

/** Código aleatório do link público (24 caracteres, seguro pra URL). */
export function novoCodigoPublico() {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const enderecoPublico = (codigo: string) => `${window.location.origin}/g/${codigo}`

/** Opções de encontro pro select: os próximos primeiro, depois os que já passaram. */
export function opcoesDeEncontro(encontros: Encontro[]) {
  const agora = Date.now() - 86400000
  const futuros = encontros.filter((e) => new Date(e.inicio).getTime() >= agora).sort((a, b) => a.inicio.localeCompare(b.inicio))
  const passados = encontros.filter((e) => new Date(e.inicio).getTime() < agora).sort((a, b) => b.inicio.localeCompare(a.inicio))
  return [...futuros, ...passados].map((e) => ({ id: e.id, rotulo: `${fmt(e.inicio, 'dd/MM/yy')} · ${e.titulo}` }))
}

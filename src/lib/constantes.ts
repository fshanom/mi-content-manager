import type { FormatoConteudo, Plataforma, Prioridade, Rede, Situacao, StatusConteudo, StatusPublicacao, TipoAnexo, StatusDemanda, TipoEncontro, TipoGaleria } from './tipos'

/** Galerias de referência: tipo do projeto e etiquetas sugeridas (dá pra criar outras). */
export const TIPOS_GALERIA: { id: TipoGaleria; rotulo: string; etiquetas: string[] }[] = [
  { id: 'fotos', rotulo: 'Ensaio de fotos', etiquetas: ['luz', 'figurino', 'locação', 'pose', 'cor', 'enquadramento'] },
  { id: 'clipe', rotulo: 'Clipe', etiquetas: ['plano', 'movimento', 'luz', 'edição', 'figurino', 'locação'] },
  { id: 'gravacao', rotulo: 'Gravação', etiquetas: ['plano', 'luz', 'cenário', 'edição', 'som'] },
  { id: 'outro', rotulo: 'Outro', etiquetas: ['clima', 'cor', 'referência visual'] },
]

export const TIPOS_ENCONTRO: Record<TipoEncontro, { rotulo: string; cor: string; texto: string }> = {
  ensaio: { rotulo: 'Ensaio', cor: '#e8e3d1', texto: '#111314' },
  show: { rotulo: 'Show', cor: '#a9a69d', texto: '#111314' },
  reuniao: { rotulo: 'Reunião', cor: '#6f6c64', texto: '#e8e3d1' },
  gravacao: { rotulo: 'Gravação', cor: '#5d7093', texto: '#e8e3d1' },
  outro: { rotulo: 'Outro', cor: '#24282a', texto: '#e8e3d1' },
}

export const STATUS_DEMANDA: { id: StatusDemanda; rotulo: string }[] = [
  { id: 'a_fazer', rotulo: 'A fazer' },
  { id: 'fazendo', rotulo: 'Fazendo' },
  { id: 'bloqueada', rotulo: 'Travada' },
  { id: 'feita', rotulo: 'Feita' },
]

export const PRIORIDADES: { id: Prioridade; rotulo: string }[] = [
  { id: 'alta', rotulo: 'Alta' },
  { id: 'media', rotulo: 'Média' },
  { id: 'baixa', rotulo: 'Baixa' },
]

export const STATUS_CONTEUDO: { id: StatusConteudo; rotulo: string }[] = [
  { id: 'ideia', rotulo: 'Ideia' },
  { id: 'aprovada', rotulo: 'Aprovada' },
  { id: 'agendada', rotulo: 'No roteiro' },
  { id: 'gravada', rotulo: 'Gravada' },
  { id: 'em_edicao', rotulo: 'Em edição' },
  { id: 'publicada', rotulo: 'Publicada' },
  { id: 'descartada', rotulo: 'Descartada' },
]

export const FORMATOS: { id: FormatoConteudo; rotulo: string }[] = [
  { id: 'video_curto', rotulo: 'Vídeo curto' },
  { id: 'video_longo', rotulo: 'Vídeo longo' },
  { id: 'carrossel', rotulo: 'Carrossel' },
  { id: 'foto', rotulo: 'Foto' },
  { id: 'story', rotulo: 'Story' },
  { id: 'outro', rotulo: 'Outro' },
]

export const REDES: { id: Rede; rotulo: string }[] = [
  { id: 'instagram', rotulo: 'Instagram' },
  { id: 'tiktok', rotulo: 'TikTok' },
  { id: 'youtube', rotulo: 'YouTube' },
]

export const STATUS_PUBLICACAO: { id: StatusPublicacao; rotulo: string }[] = [
  { id: 'planejada', rotulo: 'Planejada' },
  { id: 'publicada', rotulo: 'Saiu' },
  { id: 'pulada', rotulo: 'Pulada' },
]

export const TIPOS_ANEXO: { id: TipoAnexo; rotulo: string }[] = [
  { id: 'bruto', rotulo: 'Bruto' },
  { id: 'corte', rotulo: 'Corte' },
  { id: 'final', rotulo: 'Final' },
  { id: 'capa', rotulo: 'Capa' },
  { id: 'legenda', rotulo: 'Legenda' },
  { id: 'imagem', rotulo: 'Imagem' },
  { id: 'outro', rotulo: 'Outro' },
]

export const SITUACOES: { id: Situacao; rotulo: string; dica: string }[] = [
  { id: 'show', rotulo: 'Show', dica: 'no palco, ao vivo' },
  { id: 'estudio', rotulo: 'Estúdio', dica: 'ensaio no estúdio, com os instrumentos' },
  { id: 'informal', rotulo: 'Informal', dica: 'encontro informal' },
  { id: 'individual', rotulo: 'Individual', dica: 'um integrante sozinho' },
  { id: 'externo', rotulo: 'Externo', dica: 'em algum lugar, sem os instrumentos' },
  { id: 'sem_gravacao', rotulo: 'Não precisa gravar', dica: 'clipes, material que já existe ou só edição' },
]

/** Situações em que dá pra gravar (sem o "não precisa gravar"): filtros do encontro. */
export const SITUACOES_DE_GRAVACAO = SITUACOES.filter((s) => s.id !== 'sem_gravacao')

/** No "Puxar ideia", o encontro já abre filtrado pelo que combina com ele (null = todas). */
export const SITUACAO_DO_TIPO: Record<TipoEncontro, Situacao | null> = {
  ensaio: 'estudio',
  show: 'show',
  reuniao: 'informal',
  outro: 'informal',
  gravacao: null,
}

/** Siglas curtas das redes (calendário e chips). */
export const SIGLA_REDE: Record<Rede, string> = { instagram: 'IG', tiktok: 'TT', youtube: 'YT' }

export const rotuloDe = <T extends string>(lista: { id: T; rotulo: string }[], id: T) =>
  lista.find((x) => x.id === id)?.rotulo ?? id

export function detectarPlataforma(url: string): Plataforma {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    if (host.endsWith('instagram.com')) return 'instagram'
    if (host.endsWith('tiktok.com')) return 'tiktok'
    if (host.endsWith('youtube.com') || host === 'youtu.be') return 'youtube'
    if (host === 'pin.it' || /(^|\.)pinterest\.[a-z.]+$/.test(host)) return 'pinterest'
    if (host.endsWith('vimeo.com')) return 'vimeo'
  } catch {
    /* url inválida */
  }
  return 'outro'
}

/** Procura a primeira URL dentro de um texto (útil no compartilhamento do Android). */
export function extrairUrl(texto: string | null | undefined): string | null {
  const m = texto?.match(/https?:\/\/[^\s]+/)
  return m ? m[0] : null
}

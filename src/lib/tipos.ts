export type TipoEncontro = 'ensaio' | 'show' | 'reuniao' | 'gravacao' | 'outro'
export type StatusDemanda = 'a_fazer' | 'fazendo' | 'bloqueada' | 'feita'
export type Prioridade = 'baixa' | 'media' | 'alta'
export type FormatoConteudo = 'reels' | 'tiktok' | 'carrossel' | 'story' | 'post' | 'youtube' | 'outro'
export type StatusConteudo = 'ideia' | 'aprovada' | 'agendada' | 'gravada' | 'em_edicao' | 'publicada' | 'descartada'
export type Plataforma = 'instagram' | 'tiktok' | 'youtube' | 'outro'
export type Rede = 'instagram' | 'tiktok' | 'youtube'

export interface Membro {
  id: string
  user_id: string | null
  nome: string
  apelido: string | null
  email: string
  cor: string
}

export interface Encontro {
  id: string
  titulo: string
  tipo: TipoEncontro
  inicio: string
  fim: string | null
  local: string | null
  notas: string | null
  criado_por: string | null
  created_at: string
}

export interface Demanda {
  id: string
  titulo: string
  descricao: string | null
  status: StatusDemanda
  prioridade: Prioridade
  responsavel_id: string | null
  prazo: string | null
  encontro_id: string | null
  ordem: number
  created_at: string
}

export interface Referencia {
  id: string
  conteudo_id: string
  url: string
  plataforma: Plataforma
  titulo: string | null
  thumbnail_url: string | null
  nota: string | null
  created_at: string
}

export interface Conteudo {
  id: string
  titulo: string
  descricao: string | null
  formato: FormatoConteudo
  redes: Rede[]
  status: StatusConteudo
  responsavel_id: string | null
  encontro_id: string | null
  ordem_gravacao: number | null
  ordem: number
  data_publicacao: string | null
  link_publicado: string | null
  created_at: string
  referencias?: Referencia[]
}

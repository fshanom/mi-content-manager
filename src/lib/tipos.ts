export type TipoEncontro = 'ensaio' | 'show' | 'reuniao' | 'gravacao' | 'outro'
export type StatusDemanda = 'a_fazer' | 'fazendo' | 'bloqueada' | 'feita'
export type Prioridade = 'baixa' | 'media' | 'alta'
export type FormatoConteudo = 'video_curto' | 'video_longo' | 'carrossel' | 'foto' | 'story' | 'outro'
export type StatusConteudo = 'ideia' | 'aprovada' | 'agendada' | 'gravada' | 'em_edicao' | 'publicada' | 'descartada'
export type Plataforma = 'instagram' | 'tiktok' | 'youtube' | 'pinterest' | 'vimeo' | 'outro'
export type Rede = 'instagram' | 'tiktok' | 'youtube'
/** Em que situação dá pra gravar o conteúdo. */
export type Situacao = 'show' | 'estudio' | 'informal' | 'individual' | 'externo' | 'sem_gravacao'
export type StatusPublicacao = 'planejada' | 'publicada' | 'pulada'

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
  /** vai ter alguém filmando junto */
  tem_apoio: boolean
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
  /** data (yyyy-MM-dd) em que virou "feita"; vazio se não está feita */
  concluida_em: string | null
  created_at: string
}

/** Uma entrada da ata da demanda. `conclusao` é a nota automática do check no encontro. */
export interface DemandaNota {
  id: string
  demanda_id: string
  texto: string
  tipo: 'texto' | 'conclusao'
  encontro_id: string | null
  criado_por: string | null
  created_at: string
  updated_at: string
}

export interface Referencia {
  id: string
  /** de um conteúdo OU de uma galeria (o banco confere) */
  conteudo_id: string | null
  galeria_id: string | null
  /** link OU imagem enviada (arquivo_path no bucket privado "anexos") */
  url: string | null
  arquivo_path: string | null
  tamanho_bytes: number | null
  etiquetas: string[]
  plataforma: Plataforma
  titulo: string | null
  /** capa guardada no app (bucket "miniaturas") ou, nas antigas, o link original */
  thumbnail_url: string | null
  /** player pro "Ver aqui" */
  embed_url: string | null
  miniatura_status: 'ok' | 'falhou' | null
  nota: string | null
  created_at: string
}

export type TipoGaleria = 'fotos' | 'clipe' | 'gravacao' | 'outro'

/** Painel de referências de um projeto (ensaio de fotos, clipe…). */
export interface Galeria {
  id: string
  titulo: string
  tipo: TipoGaleria
  briefing: string | null
  encontro_id: string | null
  conteudo_id: string | null
  capa_ref_id: string | null
  /** código do link público (/g/<código>); null = não compartilhada */
  link_publico: string | null
  compartilhada_em: string | null
  criado_por: string | null
  created_at: string
  updated_at: string
  referencias: Referencia[]
}

/** O que o link público entrega (api/galeria-publica.ts): só o necessário pra ver. */
export interface ReferenciaPublica {
  id: string
  url: string | null
  plataforma: Plataforma
  titulo: string | null
  nota: string | null
  etiquetas: string[]
  embed_url: string | null
  /** capa guardada ou link temporário da imagem enviada */
  imagem: string | null
}
export interface GaleriaPublica {
  titulo: string
  tipo: TipoGaleria
  briefing: string | null
  encontro: { titulo: string; inicio: string } | null
  capa_ref_id: string | null
  referencias: ReferenciaPublica[]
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
  /** roteiro refinado (check manual, independe da etapa do pipeline) */
  roteiro_pronto: boolean
  roteiro_pronto_em: string | null
  roteiro_pronto_por: string | null
  /** precisa de alguém filmando (não dá no tripé) */
  precisa_apoio: boolean
  situacoes: Situacao[]
  link_publicado: string | null
  created_at: string
  referencias?: Referencia[]
  publicacoes?: Publicacao[]
}

/* ---------- Agente de análise (Gemini) ---------- */
export type StatusAnalise = 'na_fila' | 'analisando' | 'pronta' | 'parcial' | 'falhou'
export type ModoAnalise = 'video' | 'youtube' | 'legenda_capa' | 'texto'

/** O que o agente devolve (formato fixo, conferido pela tarefa antes de gravar). */
export interface ResultadoAnalise {
  /** o que acontece no vídeo, em 1–2 frases */
  resumo: string
  titulo: string
  /** "dublagem com 3 cortes", "frame estático com texto"… */
  tipo: string
  estatico: boolean
  formato: FormatoConteudo
  situacoes: Situacao[]
  precisa_apoio: boolean
  motivo_apoio: string
  redes: Rede[]
  texto_na_tela: string[]
  audio: string
  sugestoes_texto: string[]
  roteiro: { plano: string; duracao: string }[]
  precisa_ter: string[]
}

export interface Analise {
  id: string
  conteudo_id: string
  referencia_id: string | null
  video_path: string | null
  status: StatusAnalise
  modo: ModoAnalise | null
  origem_video: 'arquivo' | 'yt_dlp' | 'servico_pago' | 'youtube' | null
  resultado: ResultadoAnalise | null
  aplicados: string[]
  erro: string | null
  tentativas: number
  modelo: string | null
  created_at: string
  updated_at: string
}

/** Uma rede de um conteúdo: quando sai, se saiu e o link. */
export interface Publicacao {
  id: string
  conteudo_id: string
  rede: Rede
  data_planejada: string | null
  publicada_em: string | null
  link: string | null
  status: StatusPublicacao
  miniatura_url: string | null
  miniatura_status: 'ok' | 'falhou' | null
}

/* ---------- Estratégia (guia de cada rede) ---------- */
export type AbaEstrategia = 'geral' | 'instagram' | 'tiktok' | 'youtube'

export interface CampoSecao {
  chave: string
  rotulo: string
  /** markdown */
  texto: string
}

export interface SecaoEstrategia {
  id: string
  aba: AbaEstrategia
  secao: string
  titulo: string
  campos: CampoSecao[]
  ordem: number
  sugestao: boolean
  editado_por: string | null
  updated_at: string
}

export interface VersaoSecao {
  id: string
  secao_id: string
  campos: CampoSecao[]
  editado_por: string | null
  editado_em: string
  guardado_em: string
}

export interface FormatoTecnico {
  id: string
  rede: Rede
  nome: string
  formato_app: FormatoConteudo | null
  proporcao: string | null
  resolucao: string | null
  duracao: string | null
  fps: string | null
  tamanho_max: string | null
  zona_segura: string | null
  observacoes: string | null
  conferido_em: string | null
  ordem: number
  editado_por: string | null
  updated_at: string
}

export interface PresetExportacao {
  id: string
  programa: string
  tipo: 'vertical_curto' | 'horizontal_longo'
  texto: string
  resumo: string
  ordem: number
  editado_por: string | null
  updated_at: string
}

export type TipoAnexo = 'bruto' | 'corte' | 'final' | 'capa' | 'legenda' | 'imagem' | 'outro'

/** Material do conteúdo: um link (Drive, Dropbox…) ou uma imagem enviada (bucket privado "anexos"). */
export interface Anexo {
  id: string
  conteudo_id: string
  url: string | null
  arquivo_path: string | null
  nome: string | null
  tipo: TipoAnexo
  tamanho_bytes: number | null
  criado_por: string | null
  created_at: string
}

/** Story registrado com um toque ("Postei story"): conta como presença do dia, fora do pipeline. */
export interface Story {
  id: string
  dia: string
  rede: 'instagram' | 'tiktok'
  criado_por: string | null
  created_at: string
}

export interface MetaConteudo {
  rede: Rede
  por_semana: number
}

import { addDays, format, startOfWeek } from 'date-fns'
import type { Conteudo, MetaConteudo, Publicacao, Rede, Story } from './tipos'

const REDES_ORDEM: Rede[] = ['instagram', 'tiktok', 'youtube']
const iso = (d: Date) => format(d, 'yyyy-MM-dd')

/** Segunda-feira da semana do dia (as semanas vão de segunda a domingo). */
export const inicioDaSemana = (d: Date) => startOfWeek(d, { weekStartsOn: 1 })

export type SituacaoSemana = 'ok' | 'planejado' | 'falta'

export interface CoberturaRede {
  rede: Rede
  meta: number
  publicadas: number
  planejadas: number
  situacao: SituacaoSemana
}

/**
 * Como cada rede está numa semana em relação à meta.
 * ok = já saiu o suficiente; planejado = só fecha se o planejado sair; falta = nem com o planejado.
 * Semana que já passou não conta o planejado (não saiu = falta).
 */
export function coberturaDaSemana(conteudos: Conteudo[], metas: MetaConteudo[], segunda: Date, hoje = new Date()): CoberturaRede[] {
  const ini = iso(segunda)
  const fim = iso(addDays(segunda, 6))
  const passou = fim < iso(hoje)
  const todas = conteudos.flatMap(publicacoesAtivas)
  return REDES_ORDEM.map((rede) => {
    const meta = metas.find((m) => m.rede === rede)?.por_semana ?? 1
    const daRede = todas.filter((p) => p.rede === rede)
    const publicadas = daRede.filter((p) => p.status === 'publicada' && p.publicada_em && p.publicada_em >= ini && p.publicada_em <= fim).length
    const planejadas = daRede.filter((p) => p.status === 'planejada' && p.data_planejada && p.data_planejada >= ini && p.data_planejada <= fim).length
    const situacao: SituacaoSemana =
      publicadas >= meta ? 'ok' : !passou && publicadas + planejadas >= meta ? 'planejado' : 'falta'
    return { rede, meta, publicadas, planejadas, situacao }
  })
}

/** Planejada pra um dia que já passou e não saiu. */
export const atrasada = (p: Publicacao, hoje = iso(new Date())) => p.status === 'planejada' && !!p.data_planejada && p.data_planejada < hoje

/** Segundas-feiras das semanas que tocam o intervalo [ini, fim). */
export function semanasEntre(ini: Date, fim: Date): Date[] {
  const semanas: Date[] = []
  for (let d = inicioDaSemana(ini); d < fim; d = addDays(d, 7)) semanas.push(d)
  return semanas
}

/** Publicações que contam: de conteúdos não descartados e que não foram puladas. */
export const publicacoesAtivas = (c: Conteudo): Publicacao[] =>
  c.status === 'descartada' ? [] : (c.publicacoes ?? []).filter((p) => p.status !== 'pulada')

/** Dia em que a publicação aparece no calendário: quando saiu, ou quando está planejada. */
export const diaDaPublicacao = (p: Publicacao) => (p.status === 'publicada' ? p.publicada_em : p.data_planejada)

/** Próxima data planejada (ainda não publicada) do conteúdo. */
export function proximaData(c: Conteudo): string | null {
  const datas = publicacoesAtivas(c)
    .filter((p) => p.status === 'planejada' && p.data_planejada)
    .map((p) => p.data_planejada!)
    .sort()
  return datas[0] ?? null
}

/* ---------------- Ritmo: métricas ---------------- */

/** Publicações planejadas de conteúdos já gravados/em edição: o que dá pra soltar sem gravar mais nada. */
export function estoque(conteudos: Conteudo[], metas: MetaConteudo[]) {
  const prontos = conteudos.filter((c) => c.status === 'gravada' || c.status === 'em_edicao')
  const porRede = REDES_ORDEM.map((rede) => {
    const pendentes = prontos.flatMap(publicacoesAtivas).filter((p) => p.rede === rede && p.status === 'planejada').length
    const meta = metas.find((m) => m.rede === rede)?.por_semana ?? 1
    return { rede, pendentes, semanas: meta > 0 ? Math.floor(pendentes / meta) : Infinity }
  })
  const comMeta = porRede.filter((r) => r.semanas !== Infinity)
  return { prontos: prontos.length, porRede, semanas: comMeta.length ? Math.min(...comMeta.map((r) => r.semanas)) : 0 }
}

/**
 * Pontualidade nas últimas `semanas` semanas: saiu no dia (ou antes), saiu atrasado,
 * ou passou do dia sem sair (ainda planejada).
 */
export function pontualidade(conteudos: Conteudo[], semanas = 8, hoje = new Date()) {
  const desde = iso(addDays(inicioDaSemana(hoje), -7 * (semanas - 1)))
  const h = iso(hoje)
  const pubs = conteudos.flatMap(publicacoesAtivas).filter((p) => p.data_planejada && p.data_planejada >= desde)
  const noDia = pubs.filter((p) => p.status === 'publicada' && p.publicada_em && p.publicada_em <= p.data_planejada!).length
  const atrasou = pubs.filter((p) => p.status === 'publicada' && p.publicada_em && p.publicada_em > p.data_planejada!).length
  const naoSaiu = pubs.filter((p) => p.status === 'planejada' && p.data_planejada! < h).length
  return { noDia, atrasou, naoSaiu, total: noDia + atrasou + naoSaiu }
}

/** Funil do mês. Sem histórico de status, as etapas são a foto de agora. */
export function funilDoMes(conteudos: Conteudo[], hoje = new Date()) {
  const mes = format(hoje, 'yyyy-MM')
  const entraram = conteudos.filter((c) => c.created_at.slice(0, 7) === mes).length
  const publicadasNoMes = conteudos.filter((c) => (c.publicacoes ?? []).some((p) => p.status === 'publicada' && p.publicada_em?.slice(0, 7) === mes)).length
  const agora = {
    ideia: conteudos.filter((c) => c.status === 'ideia').length,
    aprovada: conteudos.filter((c) => c.status === 'aprovada').length,
    roteiro: conteudos.filter((c) => c.status === 'agendada').length,
    gravada: conteudos.filter((c) => c.status === 'gravada' || c.status === 'em_edicao').length,
  }
  // dias da criação até a primeira publicação, nos conteúdos publicados nos últimos 90 dias
  const limite = iso(addDays(hoje, -90))
  const tempos = conteudos
    .map((c) => {
      const primeira = (c.publicacoes ?? []).filter((p) => p.status === 'publicada' && p.publicada_em).map((p) => p.publicada_em!).sort()[0]
      if (!primeira || primeira < limite) return null
      return Math.max(0, Math.round((new Date(`${primeira}T12:00:00`).getTime() - new Date(c.created_at).getTime()) / 86400000))
    })
    .filter((d): d is number => d !== null)
  const diasAtePost = tempos.length ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length) : null
  return { entraram, publicadasNoMes, agora, diasAtePost }
}

/* ---------------- Presença diária ---------------- */
// O dia conta se saiu pelo menos 1 publicação (qualquer rede, conteúdo não descartado) ou teve story.

export type EstadoDia = 'post' | 'story' | 'planejado' | 'vazio' | 'futuro'

export interface DiaPresenca {
  dia: string
  estado: EstadoDia
  publicadas: number
  stories: number
  planejadas: number
}

/** Resumo por dia: quantas publicações saíram, quantos stories e quantas estão planejadas. */
export function mapaDeDias(conteudos: Conteudo[], stories: Story[]) {
  const mapa = new Map<string, { publicadas: number; stories: number; planejadas: number }>()
  const pegar = (d: string) => {
    let x = mapa.get(d)
    if (!x) mapa.set(d, (x = { publicadas: 0, stories: 0, planejadas: 0 }))
    return x
  }
  for (const p of conteudos.flatMap(publicacoesAtivas)) {
    if (p.status === 'publicada' && p.publicada_em) pegar(p.publicada_em).publicadas++
    else if (p.status === 'planejada' && p.data_planejada) pegar(p.data_planejada).planejadas++
  }
  for (const st of stories) pegar(st.dia).stories++
  return mapa
}

export function estadoDoDia(mapa: ReturnType<typeof mapaDeDias>, dia: string, hoje: string): DiaPresenca {
  const x = mapa.get(dia) ?? { publicadas: 0, stories: 0, planejadas: 0 }
  const estado: EstadoDia = x.publicadas ? 'post' : x.stories ? 'story' : x.planejadas ? 'planejado' : dia < hoje ? 'vazio' : 'futuro'
  return { dia, estado, ...x }
}

export const presente = (d: DiaPresenca) => d.estado === 'post' || d.estado === 'story'

/** Os 7 dias da semana (segunda a domingo) e quantos tiveram presença. */
export function presencaDaSemana(conteudos: Conteudo[], stories: Story[], segunda: Date, hoje = new Date()) {
  const mapa = mapaDeDias(conteudos, stories)
  const h = iso(hoje)
  const dias = Array.from({ length: 7 }, (_, i) => estadoDoDia(mapa, iso(addDays(segunda, i)), h))
  return { dias, presentes: dias.filter(presente).length }
}

/**
 * Dias seguidos com presença até hoje. Hoje sem nada ainda não quebra a sequência
 * (o dia não acabou): conta a partir de ontem.
 */
export function sequencia(conteudos: Conteudo[], stories: Story[], hoje = new Date()) {
  const mapa = mapaDeDias(conteudos, stories)
  const h = iso(hoje)
  let d = presente(estadoDoDia(mapa, h, h)) ? hoje : addDays(hoje, -1)
  let n = 0
  while (n < 400 && presente(estadoDoDia(mapa, iso(d), h))) {
    n++
    d = addDays(d, -1)
  }
  return n
}

/** Dias a partir de hoje (inclusive) sem nada saído, planejado ou story. */
export function diasSemNada(conteudos: Conteudo[], stories: Story[], hoje = new Date(), quantos = 7) {
  const mapa = mapaDeDias(conteudos, stories)
  const h = iso(hoje)
  return Array.from({ length: quantos }, (_, i) => iso(addDays(hoje, i))).filter((d) => estadoDoDia(mapa, d, h).estado === 'futuro')
}

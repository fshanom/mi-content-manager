import { addDays, format, startOfWeek } from 'date-fns'
import type { Conteudo, MetaConteudo, Publicacao, Rede } from './tipos'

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

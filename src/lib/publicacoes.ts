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

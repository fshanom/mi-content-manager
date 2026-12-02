import type { Conteudo, Publicacao } from './tipos'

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

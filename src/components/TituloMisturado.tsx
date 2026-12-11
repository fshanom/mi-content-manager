import clsx from 'clsx'

export type FonteTroca = 'pixel' | 'gotica' | 'serifa-italica' | 'serifa' | 'germania'

const CLASSES: Record<FonteTroca, string> = {
  pixel: 'font-pixel font-normal',
  gotica: 'font-gotica font-extrabold',
  'serifa-italica': 'font-serifa-italica italic font-medium',
  serifa: 'font-serifa font-normal',
  germania: 'font-germania font-normal',
}

/**
 * Assinatura da marca (guia, seção 4): título em Overused Grotesk Black, caixa alta,
 * com algumas letras trocadas por pixel, gótica, serifa e itálico.
 * Regras: 3 a 6 trocas, nunca a mesma fonte em letras vizinhas, nunca trocar onde atrapalha a leitura.
 */
export function TituloMisturado({
  texto,
  trocas,
  className,
}: {
  texto: string
  trocas: Partial<Record<number, FonteTroca>>
  className?: string
}) {
  return (
    <h1 className={clsx('font-black font-[900] uppercase leading-[0.9] tracking-[-0.01em]', className)} aria-label={texto}>
      {[...texto].map((letra, i) => {
        const f = trocas[i]
        return (
          <span key={i} aria-hidden className={f ? CLASSES[f] : undefined}>
            {letra}
          </span>
        )
      })}
    </h1>
  )
}

/** Títulos das seções, com trocas escolhidas à mão para não prejudicar a leitura. */
export const TITULOS = {
  inicio: { texto: 'PRÓXIMOS DIAS', trocas: { 1: 'serifa-italica', 4: 'pixel', 7: 'gotica', 11: 'germania' } },
  agenda: { texto: 'AGENDA', trocas: { 1: 'gotica', 3: 'pixel', 5: 'serifa-italica' } },
  demandas: { texto: 'DEMANDAS', trocas: { 1: 'pixel', 3: 'serifa-italica', 5: 'gotica', 7: 'germania' } },
  conteudo: { texto: 'CONTEÚDO', trocas: { 1: 'gotica', 3: 'pixel', 5: 'serifa-italica', 7: 'serifa' } },
  config: { texto: 'AJUSTES', trocas: { 1: 'gotica', 3: 'pixel', 6: 'germania' } },
  estrategia: { texto: 'ESTRATÉGIA', trocas: { 1: 'serifa-italica', 3: 'pixel', 6: 'gotica', 8: 'germania' } },
  galerias: { texto: 'GALERIAS', trocas: { 1: 'gotica', 3: 'pixel', 5: 'germania', 7: 'serifa-italica' } },
} satisfies Record<string, { texto: string; trocas: Partial<Record<number, FonteTroca>> }>

import clsx from 'clsx'
import type { Conteudo } from '../../lib/tipos'

/** Etapas em que o roteiro já deveria estar pensado: lá, o "a fazer" aparece. */
const ETAPAS_QUE_PEDEM_ROTEIRO = new Set(['aprovada', 'agendada'])

/**
 * "Roteiro ✓" quando pronto; "roteiro a fazer" só onde importa (Aprovada e No roteiro).
 * `sempre` mostra o "a fazer" em qualquer etapa (ex.: no roteiro do encontro).
 */
export function TagRoteiro({ c, sempre = false, className }: { c: Pick<Conteudo, 'roteiro_pronto' | 'status'>; sempre?: boolean; className?: string }) {
  if (c.roteiro_pronto)
    return (
      <span className={clsx('inline-flex items-center rounded-full border border-diagnostico/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-diagnostico', className)}>
        Roteiro ✓
      </span>
    )
  if (!sempre && !ETAPAS_QUE_PEDEM_ROTEIRO.has(c.status)) return null
  return (
    <span className={clsx('inline-flex items-center rounded-full border border-dashed border-white/15 px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] text-cinza-escuro', className)}>
      roteiro a fazer
    </span>
  )
}

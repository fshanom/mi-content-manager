import clsx from 'clsx'
import type { CoberturaRede } from '../../lib/publicacoes'
import { IconePlataforma } from './Referencias'

/** IG ✓ · TT ⚠ · YT ↗ — como cada rede está na semana em relação à meta. */
export function ChipsCobertura({ cobertura }: { cobertura: CoberturaRede[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {cobertura.map((x) => (
        <span
          key={x.rede}
          title={`${x.publicadas} já saiu, ${x.planejadas} planejada(s), meta ${x.meta} por semana`}
          className={clsx(
            'flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]',
            x.situacao === 'ok' && 'border-diagnostico bg-diagnostico text-funeral',
            x.situacao === 'planejado' && 'border-white/20 text-diagnostico',
            x.situacao === 'falta' && 'border-[#d8a59a]/50 text-[#d8a59a]',
          )}
        >
          <IconePlataforma p={x.rede} size={11} />
          {x.situacao === 'ok' ? '✓' : x.situacao === 'planejado' ? '↗' : 'falta'}
          <span className="font-normal opacity-70">
            {x.publicadas}/{x.meta}
            {x.situacao !== 'ok' && x.planejadas > 0 && ` +${x.planejadas}`}
          </span>
        </span>
      ))}
    </div>
  )
}


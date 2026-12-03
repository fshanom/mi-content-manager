import clsx from 'clsx'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { useSalvarConteudo } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { Conteudo } from '../../lib/tipos'

/** Check "Roteiro pronto": salva na hora (não depende do botão Salvar). Só manual. */
export function CheckRoteiroPronto({ conteudo, quem }: { conteudo: Conteudo; quem?: string | null }) {
  const salvar = useSalvarConteudo()
  const [erro, setErro] = useState('')
  const pronto = conteudo.roteiro_pronto

  const alternar = async () => {
    setErro('')
    try {
      await salvar.mutateAsync({ id: conteudo.id, roteiro_pronto: !pronto })
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="flex items-center gap-2">
      {pronto && conteudo.roteiro_pronto_em && (
        <span className="text-[11px] text-cinza-claro">
          {quem ?? 'alguém'}, {fmt(conteudo.roteiro_pronto_em, 'dd/MM')}
        </span>
      )}
      <button
        type="button"
        role="checkbox"
        aria-checked={pronto}
        onClick={alternar}
        disabled={salvar.isPending}
        className={clsx(
          'flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] transition',
          pronto ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/15 text-cinza-claro hover:text-diagnostico',
        )}
      >
        <span className={clsx('flex h-3.5 w-3.5 items-center justify-center rounded-sm border', pronto ? 'border-funeral' : 'border-current')}>
          {pronto && <Check size={10} strokeWidth={3} />}
        </span>
        Roteiro pronto
      </button>
      {erro && <span className="text-[11px] text-[#d8a59a]">não salvou</span>}
    </div>
  )
}

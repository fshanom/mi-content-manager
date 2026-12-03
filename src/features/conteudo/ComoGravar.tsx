import clsx from 'clsx'
import { Video } from 'lucide-react'
import { useState } from 'react'
import { SITUACOES } from '../../lib/constantes'
import { useSalvarConteudo } from '../../lib/dados'
import type { Conteudo, Situacao } from '../../lib/tipos'

/** "Como gravar": precisa de alguém filmando? Em que situações dá pra gravar? Salva na hora. */
export function ComoGravar({ conteudo }: { conteudo: Conteudo }) {
  const salvar = useSalvarConteudo()
  const [erro, setErro] = useState('')

  const mudar = async (dados: Partial<Conteudo>) => {
    setErro('')
    try {
      await salvar.mutateAsync({ id: conteudo.id, ...dados })
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
  }
  const semGravacao = conteudo.situacoes.includes('sem_gravacao')
  // "não precisa gravar" é exclusivo: tira as outras situações e o "precisa de apoio" (o banco também exige)
  const alternar = (s: Situacao) => {
    if (s === 'sem_gravacao') return mudar(semGravacao ? { situacoes: [] } : { situacoes: ['sem_gravacao'], precisa_apoio: false })
    const sem = conteudo.situacoes.filter((x) => x !== 'sem_gravacao')
    return mudar({ situacoes: sem.includes(s) ? sem.filter((x) => x !== s) : [...sem, s] })
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={conteudo.precisa_apoio}
        disabled={semGravacao}
        onClick={() => mudar({ precisa_apoio: !conteudo.precisa_apoio })}
        className="flex items-center gap-3 text-left text-sm disabled:opacity-40"
      >
        <span className={clsx('relative h-5 w-9 shrink-0 rounded-full transition', conteudo.precisa_apoio ? 'bg-diagnostico' : 'bg-white/15')}>
          <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-funeral transition-all', conteudo.precisa_apoio ? 'left-[18px]' : 'left-0.5')} />
        </span>
        <span className="flex items-center gap-1.5">
          <Video size={14} /> Precisa de alguém filmando
        </span>
      </button>
      <p className="-mt-2 pl-12 text-[11px] text-cinza-escuro">{semGravacao ? 'Não vai ter gravação.' : conteudo.precisa_apoio ? 'Não dá no tripé.' : 'Dá no tripé.'}</p>

      <div className="flex flex-col gap-2">
        <span className="rotulo">Dá pra gravar em</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dá pra gravar em">
          {SITUACOES.map((s) => {
            const marcada = conteudo.situacoes.includes(s.id)
            return (
              <button
                key={s.id}
                type="button"
                title={s.dica}
                aria-pressed={marcada}
                onClick={() => alternar(s.id)}
                className={clsx(
                  'rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em]',
                  marcada ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro hover:text-diagnostico',
                )}
              >
                {s.rotulo}
              </button>
            )
          })}
        </div>
      </div>
      {erro && <p className="text-xs text-[#d8a59a]">Não deu pra salvar: {erro}</p>}
    </div>
  )
}

/** Tags curtas pro card: "🎥 apoio" e as situações ("estúdio · externo"). */
export function TagsGravacao({ c, className }: { c: Pick<Conteudo, 'precisa_apoio' | 'situacoes'>; className?: string }) {
  if (c.situacoes.includes('sem_gravacao'))
    return (
      <span className={clsx('inline-flex items-center rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-cinza-claro', className)} title="Não precisa gravar: clipes ou só edição">
        só edição
      </span>
    )
  if (!c.precisa_apoio && !c.situacoes.length) return null
  return (
    <span className={clsx('inline-flex flex-wrap items-center gap-1.5', className)}>
      {c.precisa_apoio && (
        <span className="inline-flex items-center gap-1 rounded-full border border-anedonia/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-diagnostico" title="Precisa de alguém filmando">
          <Video size={11} /> apoio
        </span>
      )}
      {c.situacoes.length > 0 && (
        <span className="text-[10px] lowercase text-cinza-claro">
          {SITUACOES.filter((s) => c.situacoes.includes(s.id))
            .map((s) => s.rotulo.toLowerCase())
            .join(' · ')}
        </span>
      )}
    </span>
  )
}

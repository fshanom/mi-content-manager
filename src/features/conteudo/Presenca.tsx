import clsx from 'clsx'
import { Check, Circle, Plus, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Botao } from '../../components/ui'
import { useDesfazerStory, useEuMembro, useRegistrarStory } from '../../lib/dados'
import { dataLocal, fmt, hojeISO } from '../../lib/datas'
import type { DiaPresenca } from '../../lib/publicacoes'
import type { Story } from '../../lib/tipos'
import { IconePlataforma } from './Referencias'

const LEGENDA: Record<DiaPresenca['estado'], string> = {
  post: 'saiu post',
  story: 'teve story',
  planejado: 'tem post planejado',
  vazio: 'ninguém apareceu',
  futuro: 'nada planejado ainda',
}

/** As 7 bolinhas da semana (seg a dom): ✓ post, ◎ story, ↗ planejado, ✕ vazio, · sem nada ainda. */
export function BolinhasSemana({ dias, compacto = false }: { dias: DiaPresenca[]; compacto?: boolean }) {
  const hoje = hojeISO()
  return (
    <ol className="flex gap-1.5" aria-label="Presença na semana">
      {dias.map((d) => (
        <li
          key={d.dia}
          title={`${fmt(dataLocal(d.dia), "EEEE, dd/MM")}: ${LEGENDA[d.estado]}`}
          aria-label={`${fmt(dataLocal(d.dia), 'EEEE')}: ${LEGENDA[d.estado]}`}
          className="flex flex-col items-center gap-1"
        >
          {!compacto && <span className={clsx('text-[10px] uppercase', d.dia === hoje ? 'font-semibold text-diagnostico' : 'text-cinza-escuro')}>{fmt(dataLocal(d.dia), 'EEEEE')}</span>}
          <span
            className={clsx(
              'flex items-center justify-center rounded-full border text-[11px] font-bold',
              compacto ? 'h-6 w-6' : 'h-8 w-8',
              d.estado === 'post' && 'border-diagnostico bg-diagnostico text-funeral',
              d.estado === 'story' && 'border-diagnostico text-diagnostico',
              d.estado === 'planejado' && 'border-white/20 text-cinza-claro',
              d.estado === 'vazio' && 'border-[#d8a59a]/50 text-[#d8a59a]',
              d.estado === 'futuro' && (d.dia === hoje ? 'border-dashed border-[#d8a59a]/60 text-cinza-escuro' : 'border-dashed border-white/10 text-cinza-escuro'),
            )}
          >
            {d.estado === 'post' ? <Check size={compacto ? 12 : 14} strokeWidth={3} /> : d.estado === 'story' ? <Circle size={compacto ? 10 : 12} strokeWidth={3} /> : d.estado === 'planejado' ? '↗' : d.estado === 'vazio' ? '✕' : '·'}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** "Postei story": um toque marca o dia como presente. Mostra os stories de hoje e deixa desfazer o seu. */
export function BotaoStory({ stories }: { stories: Story[] }) {
  const { eu, membros } = useEuMembro()
  const registrar = useRegistrarStory()
  const desfazer = useDesfazerStory()
  const [escolhendo, setEscolhendo] = useState(false)
  const [erro, setErro] = useState('')
  const hoje = hojeISO()
  const deHoje = stories.filter((s) => s.dia === hoje)

  const postar = async (rede: Story['rede']) => {
    setErro('')
    try {
      await registrar.mutateAsync(rede)
      setEscolhendo(false)
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {escolhendo ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-cinza-claro">Story em:</span>
          {(['instagram', 'tiktok'] as const).map((r) => (
            <Botao key={r} variante="secundario" disabled={registrar.isPending} onClick={() => postar(r)}>
              <IconePlataforma p={r} size={13} /> {r === 'instagram' ? 'Instagram' : 'TikTok'}
            </Botao>
          ))}
          <Botao variante="fantasma" onClick={() => setEscolhendo(false)}>
            Cancelar
          </Botao>
        </div>
      ) : (
        <Botao variante="secundario" className="self-start" onClick={() => setEscolhendo(true)}>
          <Plus size={14} /> Postei story
        </Botao>
      )}
      {deHoje.length > 0 && (
        <ul className="flex flex-col gap-1 text-xs text-cinza-claro">
          {deHoje.map((s) => {
            const quem = membros.find((m) => m.id === s.criado_por)
            return (
              <li key={s.id} className="flex items-center gap-2">
                <IconePlataforma p={s.rede} size={12} /> Story de {quem?.apelido || quem?.nome || 'alguém'} · {fmt(s.created_at, 'HH:mm')}
                {eu && s.criado_por === eu.id && (
                  <button onClick={() => desfazer.mutate(s.id)} className="flex items-center gap-1 text-cinza-escuro hover:text-diagnostico" aria-label="Desfazer story">
                    <Undo2 size={12} /> Desfazer
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {erro && <p className="text-xs text-[#d8a59a]">Não deu pra registrar: {erro}</p>}
    </div>
  )
}

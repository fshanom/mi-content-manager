import clsx from 'clsx'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SIGLA_REDE } from '../../lib/constantes'
import { useMetaPresenca, useStories } from '../../lib/dados'
import { hojeISO } from '../../lib/datas'
import { inicioDaSemana, presencaDaSemana, publicacoesAtivas } from '../../lib/publicacoes'
import type { Conteudo } from '../../lib/tipos'
import { BolinhasSemana, BotaoStory } from '../conteudo/Presenca'

/** "Hoje": a gente já apareceu? O que sai hoje? E o botão de "Postei story". */
export function CardHoje({ conteudos }: { conteudos: Conteudo[] }) {
  const { data: stories = [], isSuccess: storiesProntos } = useStories()
  const { data: metaDias = 7, isSuccess: metaPronta } = useMetaPresenca()
  // sem os dados, mostraria "nada planejado" à toa
  if (!storiesProntos || !metaPronta) return null

  const hoje = hojeISO()
  const agora = new Date()
  const itens = conteudos.flatMap((c) => publicacoesAtivas(c).map((p) => ({ p, c })))
  const sairam = itens.filter(({ p }) => p.status === 'publicada' && p.publicada_em === hoje)
  const planejados = itens.filter(({ p }) => p.status === 'planejada' && p.data_planejada === hoje)
  const storiesHoje = stories.filter((s) => s.dia === hoje)
  const apareceu = sairam.length > 0 || storiesHoje.length > 0
  const tarde = agora.getHours() >= 18
  const semana = presencaDaSemana(conteudos, stories, inicioDaSemana(agora), agora)

  const titulo = apareceu ? 'Hoje a gente apareceu' : planejados.length ? (tarde ? 'Hoje ainda ninguém postou' : 'Hoje sai') : tarde ? 'Hoje ainda ninguém postou' : 'Hoje nada planejado'
  const alerta = !apareceu && (tarde || !planejados.length)

  return (
    <section className={clsx('card mb-8 flex flex-col gap-4 p-4 sm:p-5', alerta && 'border-[#d8a59a]/40')}>
      <div className="flex flex-col gap-2">
        <h2 className={clsx('text-xl font-bold', alerta ? 'text-[#d8a59a]' : 'text-diagnostico')}>{titulo}</h2>
        {(apareceu ? sairam : planejados).length > 0 && (
          <ul className="flex flex-col gap-1 text-sm">
            {(apareceu ? sairam : planejados).map(({ p, c }) => (
              <li key={p.id}>
                <Link to={`/conteudo/${c.id}`} className="text-cinza-claro hover:text-diagnostico">
                  {apareceu ? '✓' : '↗'} {SIGLA_REDE[p.rede]} · {c.titulo}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {apareceu && planejados.length > 0 && <p className="text-xs text-cinza-claro">Ainda sai hoje: {planejados.map(({ p, c }) => `${SIGLA_REDE[p.rede]} · ${c.titulo}`).join(', ')}</p>}
        {!apareceu && !planejados.length && <p className="text-sm text-cinza-claro">Um story já conta. Ou puxa algo do estoque no Cronograma.</p>}
      </div>

      <BotaoStory stories={stories} />

      <Link
        to="/conteudo"
        onClick={() => localStorage.setItem('visao-conteudo', 'cronograma')}
        className="flex flex-wrap items-center gap-3 border-t border-white/5 pt-3 text-xs text-cinza-claro hover:text-diagnostico"
      >
        <BolinhasSemana dias={semana.dias} compacto />
        <span>
          <strong className="text-diagnostico">{semana.presentes}</strong>/{metaDias} dias essa semana
        </span>
        <ArrowRight size={14} className="ml-auto" />
      </Link>
    </section>
  )
}

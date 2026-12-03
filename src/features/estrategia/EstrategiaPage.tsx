import clsx from 'clsx'
import { Link, NavLink, useParams } from 'react-router-dom'
import { Cabecalho } from '../../components/Layout'
import { TITULOS, TituloMisturado } from '../../components/TituloMisturado'
import { Vazio } from '../../components/ui'
import { useMetaPresenca, useMetas, useSecoesEstrategia } from '../../lib/dados'
import type { AbaEstrategia, Rede } from '../../lib/tipos'
import { IconePlataforma } from '../conteudo/Referencias'
import { Exportacao } from './Exportacao'
import { FormatosTecnicos } from './FormatosTecnicos'
import { SecaoEditavel } from './SecaoEditavel'

const ABAS: { id: AbaEstrategia; rotulo: string }[] = [
  { id: 'geral', rotulo: 'Geral' },
  { id: 'instagram', rotulo: 'Instagram' },
  { id: 'tiktok', rotulo: 'TikTok' },
  { id: 'youtube', rotulo: 'YouTube' },
]

/** Menu Estratégia: o guia de cada rede (o que postar, como produzir, como interagir). */
export function EstrategiaPage() {
  const { aba: param } = useParams()
  const aba: AbaEstrategia = ABAS.some((a) => a.id === param) ? (param as AbaEstrategia) : 'geral'
  const { data: secoes = [], isLoading } = useSecoesEstrategia()
  const daAba = secoes.filter((s) => s.aba === aba).sort((a, b) => a.ordem - b.ordem)

  return (
    <>
      <Cabecalho subtitulo="O guia de cada rede" titulo={<TituloMisturado {...TITULOS.estrategia} className="text-5xl sm:text-6xl" />} />

      <nav aria-label="Abas da estratégia" className="-mx-4 mb-6 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {ABAS.map((a) => (
          <NavLink
            key={a.id}
            to={a.id === 'geral' ? '/estrategia' : `/estrategia/${a.id}`}
            end
            className={() =>
              clsx(
                'flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em]',
                aba === a.id ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro hover:text-diagnostico',
              )
            }
          >
            {a.id !== 'geral' && <IconePlataforma p={a.id} size={13} />}
            {a.rotulo}
          </NavLink>
        ))}
      </nav>

      {isLoading ? null : (
        <div className="flex max-w-5xl flex-col gap-6">
          {aba !== 'geral' && <Frequencia rede={aba} />}
          {daAba.length ? daAba.map((s) => <SecaoEditavel key={s.id} secao={s} />) : <Vazio>Nada escrito ainda.</Vazio>}
          {aba === 'geral' ? <Exportacao /> : <FormatosTecnicos rede={aba} />}
        </div>
      )}
    </>
  )
}

/** Frequência da rede vem das metas (Ajustes), pra não escrever em dois lugares. */
function Frequencia({ rede }: { rede: Rede }) {
  const { data: metas = [] } = useMetas()
  const { data: dias = 7 } = useMetaPresenca()
  const meta = metas.find((m) => m.rede === rede)?.por_semana ?? 1
  return (
    <section className="card flex flex-wrap items-center gap-x-6 gap-y-2 p-5" aria-label="Frequência">
      <span className="rotulo !text-diagnostico">Frequência</span>
      <p className="text-sm">
        <strong className="text-2xl">{meta}</strong> <span className="text-cinza-claro">post{meta === 1 ? '' : 's'} por semana nessa rede</span>
      </p>
      <p className="text-xs text-cinza-escuro">Presença geral: {dias === 7 ? 'todo dia' : `${dias} dias por semana`}.</p>
      <Link to="/ajustes" className="ml-auto text-xs text-cinza-claro underline-offset-2 hover:underline">
        Mudar metas →
      </Link>
    </section>
  )
}

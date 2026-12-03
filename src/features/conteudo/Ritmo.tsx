import clsx from 'clsx'
import { addDays } from 'date-fns'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { REDES, TIPOS_ENCONTRO } from '../../lib/constantes'
import { useEncontros, useMetaPresenca, useMetas, useStories } from '../../lib/dados'
import { dataLocal, fmt } from '../../lib/datas'
import { coberturaDaSemana, diasSemNada, estoque, funilDoMes, inicioDaSemana, pontualidade, presencaDaSemana, sequencia, type SituacaoSemana } from '../../lib/publicacoes'
import type { Conteudo } from '../../lib/tipos'
import { BolinhasSemana, BotaoStory } from './Presenca'
import { IconePlataforma } from './Referencias'

const SIMBOLO: Record<SituacaoSemana, string> = { ok: '✓', planejado: '↗', falta: '!' }
const COR: Record<SituacaoSemana, string> = { ok: 'text-diagnostico', planejado: 'text-cinza-claro', falta: 'text-[#d8a59a]' }

/** Painel de ritmo: a semana em relação à meta, as próximas semanas, estoque, pontualidade e funil. */
export function Ritmo({ conteudos }: { conteudos: Conteudo[] }) {
  const { data: metas = [], isSuccess: metasProntas } = useMetas()
  const { data: metaDias, isSuccess: metaDiasPronta } = useMetaPresenca()
  const { data: stories = [], isSuccess: storiesProntos } = useStories()
  const { data: encontros = [] } = useEncontros()
  // aberto por padrão só no desktop: no celular empurraria a agenda pra baixo
  const [aberto, setAberto] = useState(() => {
    const salvo = localStorage.getItem('ritmo-aberto')
    return salvo ? salvo === 'sim' : window.innerWidth >= 1024
  })
  const alternar = () => {
    setAberto(!aberto)
    localStorage.setItem('ritmo-aberto', aberto ? 'nao' : 'sim')
  }

  const hoje = new Date()
  const segunda = inicioDaSemana(hoje)
  const semana = coberturaDaSemana(conteudos, metas, segunda, hoje)
  const proximas = [0, 1, 2, 3].map((i) => addDays(segunda, 7 * i))
  const est = estoque(conteudos, metas)
  const pont = pontualidade(conteudos, 8, hoje)
  const funil = funilDoMes(conteudos, hoje)
  const nome = (r: string) => REDES.find((x) => x.id === r)?.rotulo ?? r
  const proximoEncontro = encontros.find((e) => new Date(e.fim ?? e.inicio) >= hoje)

  const presenca = presencaDaSemana(conteudos, stories, segunda, hoje)
  const seguidos = sequencia(conteudos, stories, hoje)
  const vazios = diasSemNada(conteudos, stories, hoje)

  if (!metasProntas || !metaDiasPronta || !storiesProntos) return null
  const metaPresenca = metaDias ?? 7

  return (
    <section className="mb-6 flex flex-col gap-4">
      {/* Presença: o que mais importa (todo dia alguém tem que ver a gente) */}
      <div className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3">
          <h2 className="rotulo">Presença essa semana</h2>
          <BolinhasSemana dias={presenca.dias} />
        </div>
        <div className="flex flex-wrap items-end gap-6">
          <p>
            <span className="text-3xl font-bold">{presenca.presentes}</span>
            <span className="text-sm text-cinza-escuro">/{metaPresenca} dias</span>
          </p>
          <p>
            <span className="text-3xl font-bold">{seguidos}</span>
            <span className="text-sm text-cinza-escuro"> dia{seguidos === 1 ? '' : 's'} seguido{seguidos === 1 ? '' : 's'}</span>
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          {vazios.length > 0 ? (
            <p className="text-xs text-[#d8a59a]">
              {vazios.length === 7
                ? 'Nada nos próximos 7 dias'
                : vazios.length > 3
                  ? `${vazios.length} dos próximos 7 dias sem nada`
                  : `Sem nada em: ${vazios.map((d) => fmt(dataLocal(d), 'EEE dd/MM')).join(', ')}`}
            </p>
          ) : (
            <p className="text-xs text-cinza-claro">Os próximos 7 dias têm post planejado.</p>
          )}
          <BotaoStory stories={stories} />
        </div>
      </div>

      {/* Esta semana: sempre à vista */}
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="rotulo">
            Essa semana · {fmt(segunda, 'dd/MM')}–{fmt(addDays(segunda, 6), 'dd/MM')}
          </h2>
          <button onClick={alternar} aria-expanded={aberto} className="rotulo flex items-center gap-1 hover:!text-diagnostico">
            Métricas <ChevronDown size={14} className={clsx('transition', !aberto && '-rotate-90')} />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {semana.map((x) => (
            <div key={x.rede} className={clsx('rounded-xl border p-3', x.situacao === 'ok' ? 'border-diagnostico/50' : x.situacao === 'falta' ? 'border-[#d8a59a]/40' : 'border-white/10')}>
              <p className="flex items-center gap-1.5 text-xs text-cinza-claro">
                <IconePlataforma p={x.rede} size={13} /> <span className="truncate">{nome(x.rede)}</span>
              </p>
              <p className={clsx('mt-1 text-2xl font-bold', COR[x.situacao])}>
                {x.publicadas}
                <span className="text-sm font-normal text-cinza-escuro">/{x.meta}</span>
              </p>
              <p className="text-[11px] text-cinza-escuro">
                {x.situacao === 'ok' ? 'meta batida' : x.planejadas ? `+${x.planejadas} planejada${x.planejadas > 1 ? 's' : ''}` : 'nada planejado'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {aberto && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-4">
          {/* Próximas semanas */}
          <div className="card p-4">
            <h3 className="rotulo mb-3">Próximas semanas</h3>
            <table className="w-full text-xs">
              <thead>
                <tr>
                  <th />
                  {proximas.map((s) => (
                    <th key={s.toISOString()} className="pb-2 text-center font-normal text-cinza-escuro">
                      {fmt(s, 'dd/MM')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {REDES.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1 text-cinza-claro">
                      <IconePlataforma p={r.id} size={13} />
                    </td>
                    {proximas.map((s) => {
                      const c = coberturaDaSemana(conteudos, metas, s, hoje).find((x) => x.rede === r.id)!
                      return (
                        <td key={s.toISOString()} className={clsx('py-1 text-center font-semibold', COR[c.situacao])} title={`${c.publicadas} saiu · ${c.planejadas} planejada(s) · meta ${c.meta}`}>
                          {SIMBOLO[c.situacao]}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-cinza-escuro">✓ meta batida · ↗ fecha se o planejado sair · ! buraco</p>
          </div>

          {/* Estoque */}
          <div className="card p-4">
            <h3 className="rotulo mb-3">Estoque</h3>
            <p className="text-2xl font-bold">
              ~{est.semanas} <span className="text-sm font-normal text-cinza-claro">semana{est.semanas === 1 ? '' : 's'}</span>
            </p>
            <p className="text-xs text-cinza-claro">
              {est.prontos} conteúdo{est.prontos === 1 ? '' : 's'} gravado{est.prontos === 1 ? '' : 's'} esperando sair
            </p>
            <div className="mt-3 flex gap-3 text-xs text-cinza-claro">
              {est.porRede.map((r) => (
                <span key={r.rede} className="flex items-center gap-1">
                  <IconePlataforma p={r.rede} size={12} /> {r.pendentes}
                </span>
              ))}
            </div>
            {est.semanas < 2 && (
              <Link to={proximoEncontro ? `/agenda/${proximoEncontro.id}` : '/agenda'} className="mt-3 block text-xs text-[#d8a59a] underline-offset-2 hover:underline">
                {proximoEncontro ? `Hora de gravar: puxa ideias pro ${TIPOS_ENCONTRO[proximoEncontro.tipo].rotulo.toLowerCase()} de ${fmt(proximoEncontro.inicio, 'dd/MM')} →` : 'Hora de gravar: marca um encontro →'}
              </Link>
            )}
          </div>

          {/* Pontualidade */}
          <div className="card p-4">
            <h3 className="rotulo mb-3">Pontualidade · 8 semanas</h3>
            {pont.total ? (
              <>
                <p className="text-2xl font-bold">
                  {Math.round((pont.noDia / pont.total) * 100)}% <span className="text-sm font-normal text-cinza-claro">no dia</span>
                </p>
                <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-white/5">
                  <span className="bg-diagnostico" style={{ width: `${(pont.noDia / pont.total) * 100}%` }} />
                  <span className="bg-cinza-claro/60" style={{ width: `${(pont.atrasou / pont.total) * 100}%` }} />
                  <span className="bg-[#d8a59a]/70" style={{ width: `${(pont.naoSaiu / pont.total) * 100}%` }} />
                </div>
                <p className="mt-2 text-xs text-cinza-claro">
                  {pont.noDia} no dia · {pont.atrasou} atrasou · <span className="text-[#d8a59a]">{pont.naoSaiu} não saiu</span>
                </p>
              </>
            ) : (
              <p className="text-xs text-cinza-escuro">Ainda sem posts com data planejada.</p>
            )}
          </div>

          {/* Funil */}
          <div className="card p-4">
            <h3 className="rotulo mb-3">{fmt(hoje, 'MMMM')}</h3>
            <p className="text-sm">
              <strong className="text-2xl">{funil.entraram}</strong> <span className="text-cinza-claro">ideias novas</span>
              <span className="mx-2 text-cinza-escuro">→</span>
              <strong className="text-2xl">{funil.publicadasNoMes}</strong> <span className="text-cinza-claro">no ar</span>
            </p>
            <p className="mt-2 text-xs text-cinza-claro">
              Agora: {funil.agora.ideia} ideias · {funil.agora.aprovada} aprovadas · {funil.agora.roteiro} no roteiro · {funil.agora.gravada} gravadas
            </p>
            <p className="mt-1 text-xs text-cinza-escuro">
              {funil.diasAtePost === null ? 'Tempo de ideia até post aparece quando algo for publicado.' : `Da ideia ao post: ~${funil.diasAtePost} dias (média)`}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}

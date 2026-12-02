import { addDays, isBefore, parseISO } from 'date-fns'
import { ArrowRight, Clapperboard, MapPin } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Cabecalho } from '../../components/Layout'
import { TITULOS, TituloMisturado } from '../../components/TituloMisturado'
import { Chip, Vazio } from '../../components/ui'
import { FORMATOS, TIPOS_ENCONTRO, rotuloDe } from '../../lib/constantes'
import { useConteudos, useDemandas, useEncontros, useEuMembro, useMetas } from '../../lib/dados'
import { coberturaDaSemana, inicioDaSemana } from '../../lib/publicacoes'
import { ChipsCobertura } from '../conteudo/Cobertura'
import { daqui, fmt, hojeISO, quando } from '../../lib/datas'
import { CardDemanda } from '../demandas/DemandasPage'

export function InicioPage() {
  const { eu, membros } = useEuMembro()
  const { data: encontros = [] } = useEncontros()
  const { data: demandas = [] } = useDemandas()
  const { data: conteudos = [], isSuccess: conteudosProntos } = useConteudos()
  const { data: metas = [], isSuccess: metasProntas } = useMetas()
  const navegar = useNavigate()

  const agora = new Date()
  const limite = addDays(agora, 14)
  const proximos = encontros.filter((e) => {
    const fim = parseISO(e.fim ?? e.inicio)
    return !isBefore(fim, agora) && isBefore(parseISO(e.inicio), limite)
  })
  const destaque = proximos[0]
  const roteiroDestaque = destaque ? conteudos.filter((c) => c.encontro_id === destaque.id).sort((a, b) => (a.ordem_gravacao ?? 0) - (b.ordem_gravacao ?? 0)) : []

  const hoje = hojeISO()
  const abertas = demandas.filter((d) => d.status !== 'feita')
  const atrasadas = abertas.filter((d) => d.prazo && d.prazo < hoje)
  const minhas = abertas.filter((d) => d.responsavel_id === eu?.id && !(d.prazo && d.prazo < hoje))
  const prontos = conteudos.filter((c) => c.status === 'gravada' || c.status === 'em_edicao')
  const ideiasNovas = conteudos.filter((c) => c.status === 'ideia').length
  const membro = (id: string | null) => membros.find((m) => m.id === id)

  return (
    <>
      <Cabecalho
        subtitulo={`Oi, ${eu?.apelido || eu?.nome || ''}`}
        titulo={<TituloMisturado {...TITULOS.inicio} className="text-[2.6rem] sm:text-6xl" />}
      />

      {/* Próximo encontro em destaque (card invertido, como o slide tipográfico do guia) */}
      {destaque ? (
        <Link to={`/agenda/${destaque.id}`} className="card-invertido mb-8 block p-5 transition hover:brightness-105 sm:p-7">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cinza-escuro">
              Próximo · {TIPOS_ENCONTRO[destaque.tipo].rotulo} · {daqui(destaque.inicio)}
            </span>
            <ArrowRight size={18} />
          </div>
          <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">{destaque.titulo}</h2>
          <p className="mt-2 text-cinza-escuro">
            {quando(destaque.inicio)}
            {destaque.local && (
              <>
                {' · '}
                <MapPin size={13} className="inline -translate-y-px" /> {destaque.local}
              </>
            )}
          </p>
          {destaque.tipo === 'gravacao' && (
            <div className="mt-5 border-t border-funeral/15 pt-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cinza-escuro">O que a gente grava</span>
              {roteiroDestaque.length ? (
                <ol className="mt-2 flex flex-col gap-1">
                  {roteiroDestaque.map((c, i) => (
                    <li key={c.id} className="flex items-baseline gap-3">
                      <span className="font-pixel text-cinza-escuro">{i + 1}</span>
                      <span className={c.status !== 'agendada' ? 'line-through opacity-50' : ''}>{c.titulo}</span>
                      <span className="text-xs text-cinza-escuro">{rotuloDe(FORMATOS, c.formato)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-sm text-cinza-escuro">Ainda sem roteiro. Toca aqui pra escolher as ideias.</p>
              )}
            </div>
          )}
        </Link>
      ) : (
        <div className="mb-8">
          <Vazio>Nada marcado nos próximos 14 dias.</Vazio>
        </div>
      )}

      {/* Contadores */}
      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Numero n={proximos.length} rotulo="Encontros em 14 dias" para="/agenda" />
        <Numero n={atrasadas.length} rotulo="Demandas atrasadas" para="/demandas" alerta={atrasadas.length > 0} />
        <Numero n={ideiasNovas} rotulo="Ideias no banco" para="/conteudo" />
        <Numero n={prontos.length} rotulo="Pra editar e postar" para="/conteudo" />
      </div>

      {/* Ritmo de posts da semana em relação à meta (só com os dados carregados: senão mostraria "falta" à toa) */}
      {conteudosProntos && metasProntas && (
        <Link
          to="/conteudo"
          onClick={() => localStorage.setItem('visao-conteudo', 'cronograma')}
          className="card mb-8 flex flex-wrap items-center gap-3 p-4 transition hover:border-white/15"
        >
          <span className="rotulo">Ritmo da semana</span>
          <ChipsCobertura cobertura={coberturaDaSemana(conteudos, metas, inicioDaSemana(agora), agora)} />
          <ArrowRight size={16} className="ml-auto text-cinza-claro" />
        </Link>
      )}

      <div className="grid gap-8 lg:grid-cols-3">
        <section>
          <h2 className="rotulo mb-3">Na agenda</h2>
          <div className="flex flex-col gap-2">
            {proximos.slice(1, 7).map((e) => (
              <Link key={e.id} to={`/agenda/${e.id}`} className="card flex items-center gap-3 p-3 transition hover:border-white/15">
                <span className="flex w-11 shrink-0 flex-col items-center leading-none">
                  <span className="font-pixel text-xl">{fmt(e.inicio, 'dd')}</span>
                  <span className="rotulo !text-[9px]">{fmt(e.inicio, 'MMM')}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{e.titulo}</span>
                  <span className="text-xs text-cinza-claro">{fmt(e.inicio, 'EEE · HH:mm')}</span>
                </span>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TIPOS_ENCONTRO[e.tipo].cor }} />
              </Link>
            ))}
            {proximos.length <= 1 && <Vazio>Só isso por enquanto.</Vazio>}
          </div>
        </section>

        <section>
          <h2 className="rotulo mb-3">{atrasadas.length ? 'Atrasadas' : 'Comigo'}</h2>
          <div className="flex flex-col gap-2">
            {[...atrasadas, ...minhas].slice(0, 8).map((d) => (
              <CardDemanda key={d.id} d={d} membro={membro(d.responsavel_id)} aoAbrir={() => navegar(`/demandas/${d.id}`)} />
            ))}
            {!atrasadas.length && !minhas.length && <Vazio>Nada contigo agora.</Vazio>}
          </div>
        </section>

        <section>
          <h2 className="rotulo mb-3">Gravado, falta postar</h2>
          <div className="flex flex-col gap-2">
            {prontos.slice(0, 8).map((c) => (
              <button key={c.id} onClick={() => navegar(`/conteudo/${c.id}`)} className="card flex items-center gap-3 p-3 text-left transition hover:border-white/15">
                <Clapperboard size={16} className="shrink-0 text-cinza-claro" />
                <span className="min-w-0 flex-1 truncate text-sm">{c.titulo}</span>
                <Chip>{c.status === 'gravada' ? 'Gravada' : 'Em edição'}</Chip>
              </button>
            ))}
            {!prontos.length && <Vazio>Nada esperando edição.</Vazio>}
          </div>
        </section>
      </div>

    </>
  )
}

function Numero({ n, rotulo, para, alerta }: { n: number; rotulo: string; para: string; alerta?: boolean }) {
  return (
    <Link to={para} className="card p-4 transition hover:border-white/15">
      <span className={`font-pixel text-4xl ${alerta ? 'text-[#d8a59a]' : ''}`}>{n}</span>
      <span className="rotulo mt-1 block">{rotulo}</span>
    </Link>
  )
}

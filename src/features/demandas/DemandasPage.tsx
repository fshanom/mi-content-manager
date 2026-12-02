import clsx from 'clsx'
import { CalendarClock, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cabecalho } from '../../components/Layout'
import { Kanban } from '../../components/kanban/Kanban'
import { TITULOS, TituloMisturado } from '../../components/TituloMisturado'
import { Alternador, Avatar, Botao, Chip, Selecao, Vazio } from '../../components/ui'
import { PRIORIDADES, STATUS_DEMANDA, rotuloDe } from '../../lib/constantes'
import { useDemandas, useMembros, useSalvarDemanda } from '../../lib/dados'
import { dataLocal, fmt, hojeISO } from '../../lib/datas'
import type { Demanda, Membro, Prioridade, StatusDemanda } from '../../lib/tipos'
import { DemandaForm } from './DemandaForm'

type Visao = 'kanban' | 'lista'

export function DemandasPage() {
  const { data: demandas = [], isLoading } = useDemandas()
  const { data: membros = [] } = useMembros()
  const salvar = useSalvarDemanda()
  const navegar = useNavigate()
  const abrir = (d: Demanda) => navegar(`/demandas/${d.id}`)
  const [visao, setVisao] = useState<Visao>(() => (localStorage.getItem('visao-demandas') as Visao) || 'kanban')
  const [editando, setEditando] = useState<Partial<Demanda> | null>(null)
  const [filtro, setFiltro] = useState<{ resp: string; prio: Prioridade | ''; status: StatusDemanda | ''; busca: string }>({ resp: '', prio: '', status: '', busca: '' })

  const mudarVisao = (v: Visao) => {
    setVisao(v)
    localStorage.setItem('visao-demandas', v)
  }

  const filtradas = useMemo(
    () =>
      demandas.filter(
        (d) =>
          (!filtro.resp || d.responsavel_id === filtro.resp) &&
          (!filtro.prio || d.prioridade === filtro.prio) &&
          (!filtro.status || d.status === filtro.status) &&
          (!filtro.busca || d.titulo.toLowerCase().includes(filtro.busca.toLowerCase())),
      ),
    [demandas, filtro],
  )

  const membro = (id: string | null) => membros.find((m) => m.id === id)

  return (
    <>
      <Cabecalho
        subtitulo="O que a banda precisa fazer"
        titulo={<TituloMisturado {...TITULOS.demandas} className="text-5xl sm:text-6xl" />}
        acoes={
          <>
            <Alternador opcoes={[{ id: 'kanban', rotulo: 'Kanban' }, { id: 'lista', rotulo: 'Lista' }]} valor={visao} aoMudar={mudarVisao} />
            <Botao onClick={() => setEditando({})}>
              <Plus size={14} /> Demanda
            </Botao>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        <input placeholder="Buscar…" value={filtro.busca} onChange={(e) => setFiltro({ ...filtro, busca: e.target.value })} className="campo !w-44" />
        <Selecao className="!w-auto" valor={filtro.resp} aoMudar={(v) => setFiltro({ ...filtro, resp: v })} opcoes={membros.map((m) => ({ id: m.id, rotulo: m.apelido || m.nome }))} vazio="Todo mundo" />
        <Selecao className="!w-auto" valor={filtro.prio} aoMudar={(v) => setFiltro({ ...filtro, prio: v })} opcoes={PRIORIDADES} vazio="Qualquer prioridade" />
        {visao === 'lista' && <Selecao className="!w-auto" valor={filtro.status} aoMudar={(v) => setFiltro({ ...filtro, status: v })} opcoes={STATUS_DEMANDA} vazio="Qualquer status" />}
      </div>

      {isLoading ? null : visao === 'kanban' ? (
        <Kanban
          colunas={STATUS_DEMANDA}
          itens={filtradas}
          colunaDe={(d) => d.status}
          aoMover={(id, status, ordem) => salvar.mutate({ id, status, ordem })}
          renderCard={(d) => <CardDemanda d={d} membro={membro(d.responsavel_id)} aoAbrir={() => abrir(d)} />}
          rodapeColuna={(status) => (
            <button onClick={() => setEditando({ status })} className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs text-cinza-escuro hover:text-diagnostico">
              <Plus size={14} /> Adicionar
            </button>
          )}
        />
      ) : (
        <ListaDemandas demandas={filtradas} membro={membro} aoAbrir={abrir} />
      )}

      <DemandaForm demanda={editando} aberto={editando !== null} aoFechar={() => setEditando(null)} />
    </>
  )
}

export function prazoInfo(prazo: string | null, status: StatusDemanda) {
  if (!prazo) return null
  const atrasada = status !== 'feita' && prazo < hojeISO()
  const hoje = prazo === hojeISO()
  return { texto: hoje ? 'Hoje' : fmt(dataLocal(prazo), 'dd MMM'), atrasada, hoje }
}

export function CardDemanda({ d, membro, aoAbrir }: { d: Demanda; membro?: Membro; aoAbrir: () => void }) {
  const p = prazoInfo(d.prazo, d.status)
  return (
    <article onClick={aoAbrir} className={clsx('card cursor-pointer p-3 transition hover:border-white/15', d.status === 'feita' && 'opacity-55')}>
      <p className={clsx('text-sm leading-snug', d.status === 'feita' && 'line-through decoration-cinza-escuro')}>{d.titulo}</p>
      <div className="mt-3 flex items-center gap-2">
        {d.prioridade === 'alta' && <Chip className="!border-diagnostico/40 !text-diagnostico">Alta</Chip>}
        {d.status === 'feita' && d.concluida_em ? (
          <Chip>Feita em {fmt(dataLocal(d.concluida_em), 'dd/MM')}</Chip>
        ) : (
          p && (
            <Chip className={clsx(p.atrasada && '!border-[#d8a59a]/50 !text-[#d8a59a]', p.hoje && '!text-diagnostico')}>
              <CalendarClock size={11} /> {p.texto}
            </Chip>
          )
        )}
        <span className="ml-auto">
          <Avatar membro={membro} />
        </span>
      </div>
    </article>
  )
}

function ListaDemandas({ demandas, membro, aoAbrir }: { demandas: Demanda[]; membro: (id: string | null) => Membro | undefined; aoAbrir: (d: Demanda) => void }) {
  const [ordem, setOrdem] = useState<OrdemLista>('prazo')
  const pesoPrio: Record<Prioridade, number> = { alta: 0, media: 1, baixa: 2 }
  const pesoStatus = Object.fromEntries(STATUS_DEMANDA.map((s, i) => [s.id, i]))
  const ordenadas = [...demandas].sort((a, b) =>
    ordem === 'prazo' ? (a.prazo ?? '9999').localeCompare(b.prazo ?? '9999')
    : ordem === 'prioridade' ? pesoPrio[a.prioridade] - pesoPrio[b.prioridade]
    : pesoStatus[a.status] - pesoStatus[b.status],
  )
  if (!demandas.length) return <Vazio>Nada por aqui. Que bom (ou que suspeito).</Vazio>

  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="border-b border-white/5">
          <tr>
            <Th>Demanda</Th>
            <Th id="status" ordem={ordem} setOrdem={setOrdem}>Status</Th>
            <Th id="prioridade" ordem={ordem} setOrdem={setOrdem}>Prioridade</Th>
            <Th>Quem</Th>
            <Th id="prazo" ordem={ordem} setOrdem={setOrdem}>Prazo</Th>
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((d) => {
            const p = prazoInfo(d.prazo, d.status)
            const m = membro(d.responsavel_id)
            return (
              <tr key={d.id} onClick={() => aoAbrir(d)} className="cursor-pointer border-b border-white/5 last:border-0 hover:bg-white/[0.03]">
                <td className={clsx('px-3 py-3', d.status === 'feita' && 'text-cinza-escuro line-through')}>{d.titulo}</td>
                <td className="px-3 py-3"><Chip>{rotuloDe(STATUS_DEMANDA, d.status)}</Chip></td>
                <td className="px-3 py-3 text-cinza-claro">{rotuloDe(PRIORIDADES, d.prioridade)}</td>
                <td className="px-3 py-3">
                  <span className="flex items-center gap-2 text-cinza-claro"><Avatar membro={m} /> {m?.apelido}</span>
                </td>
                <td className={clsx('px-3 py-3', p?.atrasada ? 'text-[#d8a59a]' : 'text-cinza-claro')}>{p?.texto ?? '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

type OrdemLista = 'prazo' | 'prioridade' | 'status'

function Th({ id, ordem, setOrdem, children }: { id?: OrdemLista; ordem?: OrdemLista; setOrdem?: (o: OrdemLista) => void; children: React.ReactNode }) {
  return (
    <th className="rotulo px-3 py-2 text-left">
      {id && setOrdem ? (
        <button onClick={() => setOrdem(id)} className={clsx(ordem === id && '!text-diagnostico')}>
          {children}
        </button>
      ) : (
        children
      )}
    </th>
  )
}

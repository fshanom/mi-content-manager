import FullCalendar, { type EventInput } from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import interactionPlugin from '@fullcalendar/react/interaction'
import listPlugin from '@fullcalendar/react/list'
import ptBr from '@fullcalendar/react/locales/pt-br'
import classicTheme from '@fullcalendar/react/themes/classic'
import timeGridPlugin from '@fullcalendar/react/timegrid'
import '@fullcalendar/react/skeleton.css'
import '@fullcalendar/react/themes/classic/theme.css'
import '@fullcalendar/react/themes/classic/palette.css'
import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cabecalho } from '../../components/Layout'
import { TITULOS, TituloMisturado } from '../../components/TituloMisturado'
import { Botao } from '../../components/ui'
import { TIPOS_ENCONTRO } from '../../lib/constantes'
import { useConteudos, useDemandas, useEncontros } from '../../lib/dados'
import type { Encontro, TipoEncontro } from '../../lib/tipos'
import { EncontroForm } from './EncontroForm'

export function AgendaPage() {
  const { data: encontros = [] } = useEncontros()
  const { data: demandas = [] } = useDemandas()
  const { data: conteudos = [] } = useConteudos()
  const [novo, setNovo] = useState<Partial<Encontro> | null>(null)
  const [mostrarExtras, setMostrarExtras] = useState(true)
  const navegar = useNavigate()
  const celular = typeof window !== 'undefined' && window.innerWidth < 640

  const eventos = useMemo<EventInput[]>(() => {
    const lista: EventInput[] = encontros.map((e) => ({
      id: e.id,
      title: e.titulo,
      start: e.inicio,
      end: e.fim ?? undefined,
      color: TIPOS_ENCONTRO[e.tipo].cor,
      contrastColor: TIPOS_ENCONTRO[e.tipo].texto,
      extendedProps: { tipo: 'encontro' },
    }))
    if (mostrarExtras) {
      for (const d of demandas)
        if (d.prazo && d.status !== 'feita')
          lista.push({ id: `d-${d.id}`, title: `◦ ${d.titulo}`, start: d.prazo, allDay: true, color: 'transparent', contrastColor: '#a9a69d', display: 'list-item', extendedProps: { tipo: 'demanda' } })
      for (const c of conteudos)
        if (c.data_publicacao && c.status !== 'descartada')
          lista.push({ id: `c-${c.id}`, title: `↗ ${c.titulo}`, start: c.data_publicacao, allDay: true, color: '#6f6c64', contrastColor: '#e8e3d1', extendedProps: { tipo: 'conteudo', conteudoId: c.id } })
    }
    return lista
  }, [encontros, demandas, conteudos, mostrarExtras])

  return (
    <>
      <Cabecalho
        subtitulo="Ensaios, shows, reuniões e gravações"
        titulo={<TituloMisturado {...TITULOS.agenda} className="text-5xl sm:text-6xl" />}
        acoes={
          <Botao onClick={() => setNovo({ inicio: proximaHoraCheia() })}>
            <Plus size={14} /> Encontro
          </Botao>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {(Object.keys(TIPOS_ENCONTRO) as TipoEncontro[]).map((t) => (
          <span key={t} className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-cinza-claro">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: TIPOS_ENCONTRO[t].cor }} />
            {TIPOS_ENCONTRO[t].rotulo}
          </span>
        ))}
        <label className="ml-auto flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-cinza-claro">
          <input type="checkbox" checked={mostrarExtras} onChange={(e) => setMostrarExtras(e.target.checked)} className="accent-[#e8e3d1]" />
          Prazos e publicações
        </label>
      </div>

      <div className="agenda-mi card p-2 sm:p-4">
        <FullCalendar
          plugins={[classicTheme, dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          locale={ptBr}
          initialView={celular ? 'listMonth' : 'dayGridMonth'}
          headerToolbar={{ start: 'prev,next today', center: 'title', end: celular ? 'listMonth,dayGridMonth' : 'dayGridMonth,timeGridWeek,listMonth' }}
          height="auto"
          firstDay={0}
          nowIndicator
          events={eventos}
          dateClick={(info) => {
            const d = new Date(info.date)
            if (info.allDay) d.setHours(19, 0, 0, 0)
            setNovo({ inicio: d.toISOString() })
          }}
          eventClick={(info) => {
            const tipo = info.event.extendedProps.tipo
            if (tipo === 'encontro') navegar(`/agenda/${info.event.id}`)
            else if (tipo === 'conteudo') navegar(`/conteudo/${info.event.extendedProps.conteudoId}`)
            else navegar('/demandas')
          }}
        />
      </div>

      <EncontroForm encontro={novo} aberto={novo !== null} aoFechar={() => setNovo(null)} />
    </>
  )
}

function proximaHoraCheia() {
  const d = new Date()
  d.setHours(d.getHours() + 1, 0, 0, 0)
  return d.toISOString()
}

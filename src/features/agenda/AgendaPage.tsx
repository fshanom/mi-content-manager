import FullCalendar, { type EventChangeInfo, type EventInput } from '@fullcalendar/react'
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
import { SIGLA_REDE, TIPOS_ENCONTRO } from '../../lib/constantes'
import { useConteudos, useDemandas, useEncontros, useSalvarDemanda, useSalvarEncontro, useSalvarPublicacao } from '../../lib/dados'
import { DURACAO_PADRAO_MS, somarMs } from '../../lib/datas'
import { diaDaPublicacao, publicacoesAtivas } from '../../lib/publicacoes'
import type { Encontro, TipoEncontro } from '../../lib/tipos'
import { EncontroForm } from './EncontroForm'

export function AgendaPage() {
  const { data: encontros = [] } = useEncontros()
  const { data: demandas = [] } = useDemandas()
  const { data: conteudos = [] } = useConteudos()
  const [novo, setNovo] = useState<Partial<Encontro> | null>(null)
  const [mostrarExtras, setMostrarExtras] = useState(true)
  const navegar = useNavigate()
  const salvarEncontro = useSalvarEncontro()
  const salvarDemanda = useSalvarDemanda()
  const salvarPublicacao = useSalvarPublicacao()
  const celular = typeof window !== 'undefined' && window.innerWidth < 640

  const eventos = useMemo<EventInput[]>(() => {
    // encontro com ideia no roteiro vira dia de gravação (qualquer tipo)
    const comRoteiro = new Set(conteudos.map((c) => c.encontro_id).filter(Boolean))
    const lista: EventInput[] = encontros.map((e) => ({
      id: e.id,
      title: `${e.tem_apoio ? '🎥 ' : ''}${comRoteiro.has(e.id) && e.tipo !== 'gravacao' ? '🎬 ' : ''}${e.titulo}`,
      start: e.inicio,
      end: e.fim ?? undefined,
      startEditable: true,
      durationEditable: true,
      color: TIPOS_ENCONTRO[e.tipo].cor,
      contrastColor: TIPOS_ENCONTRO[e.tipo].texto,
      extendedProps: { tipo: 'encontro' },
    }))
    if (mostrarExtras) {
      for (const d of demandas)
        if (d.prazo && d.status !== 'feita')
          lista.push({
            id: `d-${d.id}`,
            title: `◦ ${d.titulo}`,
            start: d.prazo,
            allDay: true,
            startEditable: true,
            color: 'transparent',
            contrastColor: '#a9a69d',
            display: 'list-item',
            extendedProps: { tipo: 'demanda', demandaId: d.id },
          })
      // uma entrada por rede: planejada (contorno) ou já no ar (cheia)
      for (const c of conteudos)
        for (const p of publicacoesAtivas(c)) {
          const dia = diaDaPublicacao(p)
          if (!dia) continue
          const noAr = p.status === 'publicada'
          lista.push({
            id: `p-${p.id}`,
            title: `${noAr ? '✓' : '↗'} ${SIGLA_REDE[p.rede]} · ${c.titulo}`,
            start: dia,
            allDay: true,
            // a que já saiu fica onde está
            startEditable: !noAr,
            color: noAr ? '#6f6c64' : 'transparent',
            contrastColor: noAr ? '#e8e3d1' : '#a9a69d',
            borderColor: '#6f6c64',
            extendedProps: { tipo: 'conteudo', conteudoId: c.id, publicacaoId: p.id },
          })
        }
    }
    return lista
  }, [encontros, demandas, conteudos, mostrarExtras])

  // arrastou (ou esticou) no calendário: grava a data nova; se der erro, volta pro lugar
  const mudouNoCalendario = ({ event, revert }: EventChangeInfo) => {
    const props = event.extendedProps
    const voltar = { onError: () => revert() }
    if (props.tipo === 'encontro') {
      if (!event.start) return revert()
      const inicio = event.start.toISOString()
      // encontro sem fim ganha 2h, igual ao formulário
      const fim = event.end ? event.end.toISOString() : somarMs(inicio, DURACAO_PADRAO_MS)
      salvarEncontro.mutate({ id: event.id, inicio, fim }, voltar)
    } else if (props.tipo === 'demanda') {
      // dia inteiro: a data vem do startStr, sem passar por fuso
      salvarDemanda.mutate({ id: props.demandaId, prazo: event.startStr.slice(0, 10) }, voltar)
    } else if (props.tipo === 'conteudo' && props.publicacaoId) {
      salvarPublicacao.mutate({ id: props.publicacaoId, data_planejada: event.startStr.slice(0, 10) }, voltar)
    } else revert()
  }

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
        <span className="w-full text-[10px] font-semibold uppercase tracking-[0.12em] text-cinza-escuro">
          {celular ? 'No mês, segura e arrasta pra mudar o dia' : 'Arrasta pra mudar o dia · na semana, puxa a borda pra mudar o fim'}
        </span>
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
          // encontro tem hora (não vira "dia inteiro"); prazo e publicação são só o dia
          eventAllow={(span, evento) => !evento || span.allDay === evento.allDay}
          eventDrop={mudouNoCalendario}
          eventResize={mudouNoCalendario}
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

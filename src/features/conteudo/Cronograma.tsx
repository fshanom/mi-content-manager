import FullCalendar, { type EventInput } from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import interactionPlugin, { Draggable } from '@fullcalendar/react/interaction'
import ptBr from '@fullcalendar/react/locales/pt-br'
import classicTheme from '@fullcalendar/react/themes/classic'
import '@fullcalendar/react/skeleton.css'
import '@fullcalendar/react/themes/classic/theme.css'
import '@fullcalendar/react/themes/classic/palette.css'
import clsx from 'clsx'
import { addDays, isSameDay } from 'date-fns'
import { ChevronLeft, ChevronRight, Clapperboard, GripVertical } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Botao, Vazio } from '../../components/ui'
import { SIGLA_REDE, STATUS_CONTEUDO, TIPOS_ENCONTRO, rotuloDe } from '../../lib/constantes'
import { useEuMembro, useMetas, useSalvarPublicacao, useStories } from '../../lib/dados'
import { fmt, hojeISO } from '../../lib/datas'
import {
  atrasada,
  coberturaDaSemana,
  diaDaPublicacao,
  estadoDoDia,
  inicioDaSemana,
  mapaDeDias,
  presencaDaSemana,
  publicacoesAtivas,
  semanasEntre,
  type CoberturaRede,
  type DiaPresenca,
} from '../../lib/publicacoes'
import type { Conteudo, Encontro, Publicacao, Rede, Story } from '../../lib/tipos'
import { ChipsCobertura } from './Cobertura'
import { BolinhasSemana } from './Presenca'
import { IconePlataforma } from './Referencias'

type Item = { p: Publicacao; c: Conteudo }
type Presenca = {
  stories: Story[]
  estado: (dia: string) => DiaPresenca
  nome: (membroId: string | null) => string
  semana: (segunda: Date) => { dias: DiaPresenca[]; presentes: number }
}

/** Status do conteúdo que já dá pra programar (ideia ainda não). */
const PROGRAMAVEIS = new Set(['aprovada', 'agendada', 'gravada', 'em_edicao'])

/** Cronograma: calendário só de conteúdo (desktop) ou lista por semana (celular), com a gaveta "Sem data". */
export default function Cronograma({ conteudos, todos, encontros, rede }: { conteudos: Conteudo[]; todos: Conteudo[]; encontros: Encontro[]; rede: Rede | '' }) {
  const { data: metas = [] } = useMetas()
  const { data: stories = [] } = useStories()
  const { membros } = useEuMembro()
  const celular = typeof window !== 'undefined' && window.innerWidth < 1024

  const itens = useMemo<Item[]>(
    () => conteudos.flatMap((c) => publicacoesAtivas(c).filter((p) => !rede || p.rede === rede).map((p) => ({ p, c }))),
    [conteudos, rede],
  )
  const semData = itens.filter(({ p, c }) => p.status === 'planejada' && !p.data_planejada && PROGRAMAVEIS.has(c.status))
  // dia de gravação = encontro do tipo Gravação ou qualquer encontro com ideia no roteiro
  const comRoteiro = new Set(todos.map((c) => c.encontro_id).filter(Boolean))
  const gravacoes = encontros.filter((e) => e.tipo === 'gravacao' || comRoteiro.has(e.id))
  // a cobertura usa todos os conteúdos: os filtros só escondem do calendário, não mudam a meta
  const cobertura = (segunda: Date) => coberturaDaSemana(todos, metas, segunda).filter((x) => !rede || x.rede === rede)
  // presença (todo dia alguém tem que ver a gente): também com todos os conteúdos, sem filtro
  const mapa = useMemo(() => mapaDeDias(todos, stories), [todos, stories])
  const hoje = hojeISO()
  const estado = (dia: string) => estadoDoDia(mapa, dia, hoje)
  const presenca: Presenca = { stories, estado, nome: (id) => membros.find((m) => m.id === id)?.apelido || 'alguém', semana: (seg) => presencaDaSemana(todos, stories, seg) }

  return celular ? (
    <ListaSemanal itens={itens} semData={semData} gravacoes={gravacoes} cobertura={cobertura} presenca={presenca} />
  ) : (
    <CalendarioConteudo itens={itens} semData={semData} gravacoes={gravacoes} cobertura={cobertura} presenca={presenca} />
  )
}

/* ---------------- Desktop: calendário com arrastar ---------------- */
function CalendarioConteudo({
  itens,
  semData,
  gravacoes,
  cobertura,
  presenca,
}: {
  itens: Item[]
  semData: Item[]
  gravacoes: Encontro[]
  cobertura: (segunda: Date) => CoberturaRede[]
  presenca: Presenca
}) {
  const navegar = useNavigate()
  const salvar = useSalvarPublicacao()
  const gaveta = useRef<HTMLDivElement>(null)
  const [visivel, setVisivel] = useState<{ ini: Date; fim: Date } | null>(null)

  // itens da gaveta "Sem data" podem ser arrastados pro calendário
  useEffect(() => {
    if (!gaveta.current) return
    const d = new Draggable(gaveta.current, { itemSelector: '[data-pub-id]' })
    return () => d.destroy()
  }, [])

  const hoje = hojeISO()
  const eventos = useMemo<EventInput[]>(() => {
    const lista: EventInput[] = []
    for (const { p, c } of itens) {
      const dia = diaDaPublicacao(p)
      if (!dia) continue
      const noAr = p.status === 'publicada'
      const late = atrasada(p, hoje)
      lista.push({
        id: p.id,
        title: `${noAr ? '✓' : late ? '!' : '↗'} ${SIGLA_REDE[p.rede]} · ${c.titulo}`,
        start: dia,
        allDay: true,
        startEditable: !noAr,
        color: noAr ? '#6f6c64' : 'transparent',
        borderColor: late ? '#d8a59a' : '#6f6c64',
        contrastColor: noAr ? '#e8e3d1' : late ? '#d8a59a' : '#e8e3d1',
        extendedProps: { conteudoId: c.id },
      })
    }
    for (const st of presenca.stories)
      lista.push({ id: `s-${st.id}`, title: `◎ story ${SIGLA_REDE[st.rede]}`, start: st.dia, allDay: true, startEditable: false, color: 'transparent', contrastColor: '#a9a69d', display: 'list-item' })
    // de hoje em diante, dia sem nada (nem planejado) fica em alerta: alguém tem que aparecer
    if (visivel)
      for (let d = visivel.ini; d < visivel.fim; d = addDays(d, 1)) {
        const dia = fmt(d, 'yyyy-MM-dd')
        if (dia >= hoje && presenca.estado(dia).estado === 'futuro')
          lista.push({ id: `v-${dia}`, start: dia, allDay: true, display: 'background', color: '#d8a59a33', className: 'dia-sem-nada' })
      }
    for (const g of gravacoes)
      lista.push({ id: `g-${g.id}`, title: 'Gravação', start: fmt(g.inicio, 'yyyy-MM-dd'), allDay: true, display: 'background', color: '#5d7093' })
    return lista
  }, [itens, gravacoes, hoje, presenca, visivel])

  const semanas = visivel ? semanasEntre(visivel.ini, visivel.fim) : []

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_280px] gap-6">
      <div className="agenda-mi card p-4">
        <FullCalendar
          plugins={[classicTheme, dayGridPlugin, interactionPlugin]}
          locale={ptBr}
          initialView="dayGridMonth"
          headerToolbar={{ start: 'prev,next today', center: 'title', end: 'dayGridMonth,dayGridWeek' }}
          height="auto"
          firstDay={1}
          events={eventos}
          droppable
          datesSet={(info) => setVisivel({ ini: info.start, fim: info.end })}
          eventDrop={(info) => {
            salvar.mutate({ id: info.event.id, data_planejada: info.event.startStr.slice(0, 10) }, { onError: () => info.revert() })
          }}
          drop={(info) => {
            const id = info.draggedEl.dataset.pubId
            if (id) salvar.mutate({ id, data_planejada: info.dateStr.slice(0, 10) })
          }}
          eventClick={(info) => info.event.extendedProps.conteudoId && navegar(`/conteudo/${info.event.extendedProps.conteudoId}`)}
        />
        <p className="mt-3 flex flex-wrap gap-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-cinza-claro">
          <span>↗ planejada (arrasta pra mudar o dia)</span>
          <span>✓ já saiu</span>
          <span className="text-[#d8a59a]">! passou do dia</span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm bg-[#5d7093]/60" /> gravação
          </span>
          <span>◎ story</span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm bg-[#d8a59a33]" /> dia sem nada
          </span>
        </p>
      </div>

      {/* fixa ao rolar: a gaveta precisa ficar à vista junto do calendário pra dar pra arrastar */}
      <aside className="sticky top-4 flex max-h-[calc(100dvh-2rem)] flex-col gap-6 self-start overflow-y-auto">
        <section>
          <h2 className="rotulo mb-1">Sem data ({semData.length})</h2>
          <p className="mb-3 text-xs text-cinza-escuro">Arrasta pro dia em que sai.</p>
          <div ref={gaveta} className="flex flex-col gap-2">
            {semData.length ? (
              semData.map(({ p, c }) => (
                <div key={p.id} data-pub-id={p.id} className="card flex cursor-grab items-center gap-2 p-2.5 text-sm active:cursor-grabbing">
                  <GripVertical size={14} className="shrink-0 text-cinza-escuro" />
                  <IconePlataforma p={p.rede} size={13} />
                  <span className="min-w-0 flex-1 truncate">{c.titulo}</span>
                  <span className="shrink-0 text-[10px] uppercase tracking-[0.08em] text-cinza-escuro">{rotuloDe(STATUS_CONTEUDO, c.status)}</span>
                </div>
              ))
            ) : (
              <Vazio>Tudo que está pronto já tem dia.</Vazio>
            )}
          </div>
        </section>
        <section>
          <h2 className="rotulo mb-3">Semanas na tela</h2>
          <div className="flex flex-col gap-2">
            {semanas.map((s) => (
              <div key={s.toISOString()} className="card flex items-center gap-3 px-3 py-2">
                <span className="w-20 shrink-0 text-xs text-cinza-claro">
                  {fmt(s, 'dd/MM')}–{fmt(addDays(s, 6), 'dd/MM')}
                </span>
                <ChipsCobertura cobertura={cobertura(s)} />
              </div>
            ))}
          </div>
        </section>

      </aside>
    </div>
  )
}

/* ---------------- Celular: lista por semana ---------------- */
function ListaSemanal({
  itens,
  semData,
  gravacoes,
  cobertura,
  presenca,
}: {
  itens: Item[]
  semData: Item[]
  gravacoes: Encontro[]
  cobertura: (segunda: Date) => CoberturaRede[]
  presenca: Presenca
}) {
  const navegar = useNavigate()
  const salvar = useSalvarPublicacao()
  const [segunda, setSegunda] = useState(() => inicioDaSemana(new Date()))
  const dias = Array.from({ length: 7 }, (_, i) => addDays(segunda, i))
  const hoje = hojeISO()
  const ehEssaSemana = isSameDay(segunda, inicioDaSemana(new Date()))

  return (
    <div className="flex flex-col gap-6">
      <section className="card flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          <button onClick={() => setSegunda(addDays(segunda, -7))} aria-label="Semana anterior" className="rounded-full p-1.5 text-cinza-claro hover:text-diagnostico">
            <ChevronLeft size={18} />
          </button>
          <h2 className="flex-1 text-center text-sm">
            {fmt(segunda, 'd MMM')} – {fmt(addDays(segunda, 6), 'd MMM')}
          </h2>
          <button onClick={() => setSegunda(addDays(segunda, 7))} aria-label="Próxima semana" className="rounded-full p-1.5 text-cinza-claro hover:text-diagnostico">
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BolinhasSemana dias={presenca.semana(segunda).dias} compacto />
          <span className="text-xs text-cinza-claro">{presenca.semana(segunda).presentes}/7 dias com presença</span>
        </div>
        <ChipsCobertura cobertura={cobertura(segunda)} />
        {!ehEssaSemana && (
          <Botao variante="fantasma" className="self-center" onClick={() => setSegunda(inicioDaSemana(new Date()))}>
            Voltar pra essa semana
          </Botao>
        )}
      </section>

      <div className="flex flex-col gap-4">
        {dias.map((d) => {
          const dia = fmt(d, 'yyyy-MM-dd')
          const doDia = itens.filter(({ p }) => diaDaPublicacao(p) === dia)
          const gravs = gravacoes.filter((g) => fmt(g.inicio, 'yyyy-MM-dd') === dia)
          const storiesDoDia = presenca.stories.filter((st) => st.dia === dia)
          // vazio de verdade (sem filtro): nenhum post saído/planejado em rede nenhuma, nem story
          const vazio = ['futuro', 'vazio'].includes(presenca.estado(dia).estado)
          return (
            <section key={dia}>
              <h3 className={clsx('rotulo mb-2', dia === hoje && '!text-diagnostico')}>{dia === hoje ? 'Hoje' : fmt(d, "EEEE, d 'de' MMM")}</h3>
              <div className="flex flex-col gap-2">
                {gravs.map((g) => (
                  <button key={g.id} onClick={() => navegar(`/agenda/${g.id}`)} className="card flex items-center gap-2 border-anedonia/40 p-3 text-left text-sm">
                    <Clapperboard size={14} className="text-cinza-claro" /> {g.tipo === 'gravacao' ? 'Gravação' : `${TIPOS_ENCONTRO[g.tipo].rotulo} · vai gravar`} · {g.titulo}
                  </button>
                ))}
                {doDia.map(({ p, c }) => (
                  <button key={p.id} onClick={() => navegar(`/conteudo/${c.id}`)} className="card flex items-center gap-2 p-3 text-left text-sm">
                    <IconePlataforma p={p.rede} size={14} />
                    <span className="min-w-0 flex-1 truncate">{c.titulo}</span>
                    <SituacaoPub p={p} hoje={hoje} />
                  </button>
                ))}
                {storiesDoDia.map((st) => (
                  <p key={st.id} className="flex items-center gap-2 px-3 text-xs text-cinza-claro">
                    <IconePlataforma p={st.rede} size={12} /> Story de {presenca.nome(st.criado_por)}
                  </p>
                ))}
                {vazio && (
                  <p
                    className={clsx(
                      'rounded-[var(--radius-card)] border border-dashed px-3 py-2.5 text-xs',
                      dia < hoje ? 'border-[#d8a59a]/30 text-[#d8a59a]/80' : 'border-[#d8a59a]/40 text-[#d8a59a]',
                    )}
                  >
                    {dia < hoje ? 'Ninguém apareceu' : 'Nada pra esse dia ainda'}
                  </p>
                )}
              </div>
            </section>
          )
        })}
      </div>

      <section>
        <h2 className="rotulo mb-3">Sem data ({semData.length})</h2>
        <div className="flex flex-col gap-2">
          {semData.length ? (
            semData.map(({ p, c }) => (
              <div key={p.id} className="card flex flex-col gap-2 p-3">
                <button onClick={() => navegar(`/conteudo/${c.id}`)} className="flex items-center gap-2 text-left text-sm">
                  <IconePlataforma p={p.rede} size={14} />
                  <span className="min-w-0 flex-1 truncate">{c.titulo}</span>
                  <span className="shrink-0 text-[10px] uppercase tracking-[0.08em] text-cinza-escuro">{rotuloDe(STATUS_CONTEUDO, c.status)}</span>
                </button>
                <label className="flex items-center gap-2 text-xs text-cinza-claro">
                  Definir data
                  <input type="date" aria-label={`Data de ${c.titulo} no ${p.rede}`} className="campo !w-auto flex-1" onChange={(e) => e.target.value && salvar.mutate({ id: p.id, data_planejada: e.target.value })} />
                </label>
              </div>
            ))
          ) : (
            <Vazio>Tudo que está pronto já tem dia.</Vazio>
          )}
        </div>
      </section>
    </div>
  )
}

function SituacaoPub({ p, hoje }: { p: Publicacao; hoje: string }) {
  if (p.status === 'publicada') return <span className="shrink-0 text-[10px] uppercase tracking-[0.08em] text-cinza-claro">✓ Saiu</span>
  if (atrasada(p, hoje)) return <span className="shrink-0 text-[10px] uppercase tracking-[0.08em] text-[#d8a59a]">Passou do dia</span>
  return <span className="shrink-0 text-[10px] uppercase tracking-[0.08em] text-cinza-escuro">Planejada</span>
}

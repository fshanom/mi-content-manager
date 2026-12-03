import { DndContext, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import clsx from 'clsx'
import { ArrowLeft, Check, ChevronDown, Clapperboard, GripVertical, MapPin, Pencil, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar, Botao, Chip, Modal, Vazio } from '../../components/ui'
import { FORMATOS, STATUS_CONTEUDO, TIPOS_ENCONTRO, rotuloDe } from '../../lib/constantes'
import { useConteudos, useDemandas, useEncontros, useMarcarDemandaNoEncontro, useMembros, useSalvarConteudo } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { Conteudo } from '../../lib/tipos'
import { CardDemanda } from '../demandas/DemandasPage'
import { DemandaForm } from '../demandas/DemandaForm'
import { EncontroForm } from './EncontroForm'
import type { Demanda } from '../../lib/tipos'
import { MiniaturasReferencias } from '../conteudo/Referencias'
import { TagRoteiro } from '../conteudo/TagRoteiro'

export function EncontroPage() {
  const { id } = useParams()
  const { data: encontros = [], isLoading } = useEncontros()
  const { data: demandas = [] } = useDemandas()
  const { data: conteudos = [] } = useConteudos()
  const { data: membros = [] } = useMembros()
  const [editando, setEditando] = useState(false)
  const [demandaAberta, setDemandaAberta] = useState<Partial<Demanda> | null>(null)
  const [verOutras, setVerOutras] = useState(false)
  const marcar = useMarcarDemandaNoEncontro()
  const navegar = useNavigate()
  const e = encontros.find((x) => x.id === id)

  if (isLoading) return null
  if (!e) return <Vazio>Esse encontro não existe mais.</Vazio>

  const tipo = TIPOS_ENCONTRO[e.tipo]
  // qualquer encontro pode virar dia de gravação: basta ter ideia no roteiro
  const noRoteiro = conteudos.filter((c) => c.encontro_id === e.id).length
  const roteiroCompleto = e.tipo === 'gravacao' || noRoteiro > 0
  const dia = fmt(e.inicio, 'yyyy-MM-dd')
  const ligadas = demandas.filter((d) => d.encontro_id === e.id)
  const concluidasNoDia = demandas.filter((d) => d.encontro_id !== e.id && d.status === 'feita' && d.concluida_em === dia)
  const outrasAbertas = demandas
    .filter((d) => d.encontro_id !== e.id && d.status !== 'feita')
    .sort((a, b) => (a.prazo ?? '9999').localeCompare(b.prazo ?? '9999'))

  /** Card da demanda com o check de "feita" na frente. Tocar no card abre a demanda (com a ata). */
  const linhaComCheck = (d: Demanda) => {
    const feita = d.status === 'feita'
    return (
      <div key={d.id} className="flex items-stretch gap-2">
        <button
          onClick={() => marcar.mutate({ demandaId: d.id, encontroId: e.id, feita: !feita, dia })}
          aria-pressed={feita}
          aria-label={feita ? `Desmarcar "${d.titulo}"` : `Marcar "${d.titulo}" como feita`}
          className={clsx(
            'flex w-11 shrink-0 items-center justify-center rounded-[var(--radius-card)] border transition',
            feita ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-transparent hover:border-white/30 hover:text-cinza-escuro',
          )}
        >
          <Check size={18} strokeWidth={2.5} />
        </button>
        <div className="min-w-0 flex-1">
          <CardDemanda d={d} membro={membros.find((m) => m.id === d.responsavel_id)} aoAbrir={() => navegar(`/demandas/${d.id}?encontro=${e.id}`)} />
        </div>
      </div>
    )
  }

  return (
    <>
      <Link to="/agenda" className="rotulo mb-6 inline-flex items-center gap-1 hover:!text-diagnostico">
        <ArrowLeft size={14} /> Agenda
      </Link>

      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Chip style={{ background: tipo.cor, color: tipo.texto, borderColor: tipo.cor }}>{tipo.rotulo}</Chip>
            {noRoteiro > 0 && e.tipo !== 'gravacao' && (
              <Chip className="!border-anedonia/60 !text-diagnostico">
                <Clapperboard size={11} /> vai gravar {noRoteiro}
              </Chip>
            )}
          </div>
          <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">{e.titulo}</h1>
          <p className="mt-2 text-cinza-claro">
            {fmt(e.inicio, "EEEE, d 'de' MMMM · HH:mm")}
            {e.fim && ` – ${fmt(e.fim, 'HH:mm')}`}
          </p>
          {e.local && (
            <p className="mt-1 flex items-center gap-1 text-sm text-cinza-claro">
              <MapPin size={14} /> {e.local}
            </p>
          )}
        </div>
        <Botao variante="secundario" onClick={() => setEditando(true)}>
          <Pencil size={13} /> Editar
        </Botao>
      </header>

      {e.notas && <p className="card mb-8 whitespace-pre-wrap p-4 text-sm text-cinza-claro">{e.notas}</p>}

      {/* encontro sem roteiro: convite discreto pra aproveitar e gravar */}
      {!roteiroCompleto && <RoteiroGravacao encontroId={e.id} compacto />}

      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        {roteiroCompleto ? <RoteiroGravacao encontroId={e.id} /> : <div className="hidden lg:block" />}

        <section className={clsx('flex flex-col gap-6', !roteiroCompleto && 'lg:col-start-1 lg:row-start-1')}>
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="rotulo">Demandas pra esse dia</h2>
              <Botao variante="fantasma" onClick={() => setDemandaAberta({ encontro_id: e.id, prazo: dia })}>
                <Plus size={14} /> Demanda
              </Botao>
            </div>
            <div className="flex flex-col gap-2">
              {ligadas.length ? ligadas.map(linhaComCheck) : <Vazio>Nada ligado a esse encontro.</Vazio>}
            </div>
          </div>

          {concluidasNoDia.length > 0 && (
            <div>
              <h2 className="rotulo mb-3">Concluídas nesse dia</h2>
              <div className="flex flex-col gap-2">
                {concluidasNoDia.map(linhaComCheck)}
              </div>
            </div>
          )}

          <div>
            <button
              onClick={() => setVerOutras((v) => !v)}
              aria-expanded={verOutras}
              className="rotulo mb-3 flex items-center gap-1.5 hover:!text-diagnostico"
            >
              <ChevronDown size={14} className={clsx('transition', !verOutras && '-rotate-90')} /> Outras em aberto ({outrasAbertas.length})
            </button>
            {verOutras && (
              <div className="flex flex-col gap-2">
                {outrasAbertas.length ? outrasAbertas.map(linhaComCheck) : <Vazio>Tudo em dia.</Vazio>}
              </div>
            )}
          </div>
        </section>
      </div>

      <EncontroForm encontro={e} aberto={editando} aoFechar={() => setEditando(false)} />
      <DemandaForm demanda={demandaAberta} aberto={demandaAberta !== null} aoFechar={() => setDemandaAberta(null)} />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Roteiro do dia de gravação: escolher ideias, ordenar, marcar gravado */
/* ------------------------------------------------------------------ */
function RoteiroGravacao({ encontroId, compacto = false }: { encontroId: string; compacto?: boolean }) {
  const { data: conteudos = [] } = useConteudos()
  const { data: membros = [] } = useMembros()
  const salvar = useSalvarConteudo()
  const [escolhendo, setEscolhendo] = useState(false)
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }))

  const roteiro = useMemo(
    () => conteudos.filter((c) => c.encontro_id === encontroId).sort((a, b) => (a.ordem_gravacao ?? 999) - (b.ordem_gravacao ?? 999)),
    [conteudos, encontroId],
  )
  const gravados = roteiro.filter((c) => c.status !== 'agendada').length
  const prontos = roteiro.filter((c) => c.roteiro_pronto).length

  const reordenar = (ev: DragEndEvent) => {
    if (!ev.over || ev.active.id === ev.over.id) return
    const de = roteiro.findIndex((c) => c.id === ev.active.id)
    const para = roteiro.findIndex((c) => c.id === ev.over!.id)
    arrayMove(roteiro, de, para).forEach((c, i) => {
      if (c.ordem_gravacao !== i + 1) salvar.mutate({ id: c.id, ordem_gravacao: i + 1 })
    })
  }

  const alternarGravado = (c: Conteudo) => salvar.mutate({ id: c.id, status: c.status === 'agendada' ? 'gravada' : 'agendada' })
  const tirar = (c: Conteudo) => salvar.mutate({ id: c.id, encontro_id: null, ordem_gravacao: null })

  const escolher = (
    <EscolherIdeias
      aberto={escolhendo}
      aoFechar={() => setEscolhendo(false)}
      disponiveis={conteudos.filter((c) => !c.encontro_id && (c.status === 'ideia' || c.status === 'aprovada'))}
      aoEscolher={(ids) => {
        ids.forEach((id, i) => salvar.mutate({ id, encontro_id: encontroId, ordem_gravacao: roteiro.length + i + 1 }))
        setEscolhendo(false)
      }}
    />
  )

  if (compacto)
    return (
      <section className="card mb-8 flex flex-wrap items-center gap-3 p-4">
        <Clapperboard size={16} className="text-cinza-claro" />
        <p className="flex-1 text-sm text-cinza-claro">Vai dar pra gravar algo? Puxa uma ideia pro roteiro.</p>
        <Botao variante="secundario" onClick={() => setEscolhendo(true)}>
          <Plus size={14} /> Puxar ideia
        </Botao>
        {escolher}
      </section>
    )

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="rotulo">
          Roteiro de gravação <span className="font-pixel text-diagnostico">{roteiro.length ? `${gravados}/${roteiro.length}` : ''}</span>
          {roteiro.length > 0 && (
            <span className="ml-2 normal-case tracking-normal text-cinza-escuro">
              · {prontos} roteiro{prontos === 1 ? '' : 's'} pronto{prontos === 1 ? '' : 's'}
            </span>
          )}
        </h2>
        <Botao variante="fantasma" onClick={() => setEscolhendo(true)}>
          <Plus size={14} /> Ideias
        </Botao>
      </div>

      {roteiro.length === 0 ? (
        <Vazio>Nenhuma ideia escolhida pra esse dia ainda.</Vazio>
      ) : (
        <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={reordenar}>
          <SortableContext items={roteiro.map((c) => c.id)} strategy={verticalListSortingStrategy}>
            <ol className="flex flex-col gap-2">
              {roteiro.map((c, i) => (
                <ItemRoteiro key={c.id} c={c} n={i + 1} membro={membros.find((m) => m.id === c.responsavel_id)} aoMarcar={() => alternarGravado(c)} aoTirar={() => tirar(c)} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      {escolher}
    </section>
  )
}

function ItemRoteiro({ c, n, membro, aoMarcar, aoTirar }: { c: Conteudo; n: number; membro?: import('../../lib/tipos').Membro; aoMarcar: () => void; aoTirar: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: c.id })
  const gravado = c.status !== 'agendada'
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={clsx('card flex items-center gap-3 p-3', isDragging && 'opacity-40')}>
      <button {...attributes} {...listeners} className="cursor-grab touch-none text-cinza-escuro" aria-label="Arrastar">
        <GripVertical size={16} />
      </button>
      <span className="w-5 font-pixel text-cinza-claro">{n}</span>
      <div className="min-w-0 flex-1">
        <Link to={`/conteudo/${c.id}`} className={clsx('block truncate text-sm hover:underline', gravado && 'text-cinza-escuro line-through')}>
          {c.titulo}
        </Link>
        <div className="mt-1 flex items-center gap-2">
          <Chip>{rotuloDe(FORMATOS, c.formato)}</Chip>
          {!gravado && <TagRoteiro c={c} sempre />}
          {gravado && c.status !== 'gravada' && <Chip>{rotuloDe(STATUS_CONTEUDO, c.status)}</Chip>}
          <Avatar membro={membro} tamanho={18} />
        </div>
      </div>
      <button
        onClick={aoMarcar}
        aria-label={gravado ? 'Desmarcar gravado' : 'Marcar como gravado'}
        title={gravado ? 'Desmarcar' : 'Marcar como gravado'}
        className={clsx('flex h-8 w-8 items-center justify-center rounded-full border transition', gravado ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/20 text-transparent hover:text-cinza-claro')}
      >
        <Check size={16} />
      </button>
      {!gravado && (
        <button onClick={aoTirar} aria-label="Tirar do roteiro" className="text-cinza-escuro hover:text-diagnostico">
          <X size={16} />
        </button>
      )}
    </li>
  )
}

function EscolherIdeias({ aberto, aoFechar, disponiveis, aoEscolher }: { aberto: boolean; aoFechar: () => void; disponiveis: Conteudo[]; aoEscolher: (ids: string[]) => void }) {
  const [marcados, setMarcados] = useState<string[]>([])
  const alternar = (id: string) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))
  // aprovadas primeiro
  // roteiro pronto primeiro (dá pra gravar sem improviso), depois aprovadas, depois ideias
  const peso = (c: Conteudo) => (c.roteiro_pronto ? 0 : 2) + (c.status === 'aprovada' ? 0 : 1)
  const lista = [...disponiveis].sort((a, b) => peso(a) - peso(b))

  return (
    <Modal
      aberto={aberto}
      aoFechar={() => {
        setMarcados([])
        aoFechar()
      }}
      titulo="O que a gente grava nesse dia?"
      rodape={
        <Botao
          disabled={!marcados.length}
          onClick={() => {
            aoEscolher(marcados)
            setMarcados([])
          }}
        >
          Adicionar {marcados.length || ''}
        </Botao>
      }
    >
      {lista.length === 0 ? (
        <Vazio>Nenhuma ideia livre no banco. Cadastra uma pelo “+”.</Vazio>
      ) : (
        <ul className="flex flex-col gap-2">
          {lista.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => alternar(c.id)}
                className={clsx('card flex w-full items-center gap-3 p-3 text-left transition', marcados.includes(c.id) && '!border-diagnostico/60 bg-white/[0.04]')}
              >
                <span className={clsx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', marcados.includes(c.id) ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/20')}>
                  {marcados.includes(c.id) && <Check size={12} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{c.titulo}</span>
                  <span className="mt-1 flex gap-2">
                    <Chip>{rotuloDe(STATUS_CONTEUDO, c.status)}</Chip>
                    <Chip>{rotuloDe(FORMATOS, c.formato)}</Chip>
                    <TagRoteiro c={c} />
                  </span>
                </span>
                <MiniaturasReferencias refs={c.referencias ?? []} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

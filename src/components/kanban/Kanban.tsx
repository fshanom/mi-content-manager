import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import clsx from 'clsx'
import { useMemo, useState, type ReactNode } from 'react'

export interface ItemKanban {
  id: string
  ordem: number
}

interface Props<T extends ItemKanban, C extends string> {
  colunas: { id: C; rotulo: string }[]
  itens: T[]
  colunaDe: (item: T) => C
  renderCard: (item: T) => ReactNode
  /** Chamado ao soltar: nova coluna e nova ordem (ponto médio entre os vizinhos). */
  aoMover: (id: string, coluna: C, ordem: number) => void
  rodapeColuna?: (coluna: C) => ReactNode
}

/** Board genérico usado em Demandas e Conteúdo. */
export function Kanban<T extends ItemKanban, C extends string>({ colunas, itens, colunaDe, renderCard, aoMover, rodapeColuna }: Props<T, C>) {
  const [arrastando, setArrastando] = useState<T | null>(null)
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const porColuna = useMemo(() => {
    const m = new Map<C, T[]>(colunas.map((c) => [c.id, []]))
    for (const it of itens) m.get(colunaDe(it))?.push(it)
    for (const lista of m.values()) lista.sort((a, b) => a.ordem - b.ordem)
    return m
  }, [itens, colunas, colunaDe])

  const aoComecar = (e: DragStartEvent) => setArrastando(itens.find((i) => i.id === e.active.id) ?? null)

  const aoSoltar = (e: DragEndEvent) => {
    setArrastando(null)
    const { active, over } = e
    if (!over) return
    const item = itens.find((i) => i.id === active.id)
    if (!item) return

    // "over" pode ser uma coluna ou outro card
    const overId = String(over.id)
    const colunaAlvo = (colunas.find((c) => c.id === overId)?.id ?? (() => {
      const alvo = itens.find((i) => i.id === overId)
      return alvo ? colunaDe(alvo) : null
    })()) as C | null
    if (!colunaAlvo) return

    const lista = (porColuna.get(colunaAlvo) ?? []).filter((i) => i.id !== item.id)
    let indice = lista.findIndex((i) => i.id === overId)
    if (indice === -1) indice = lista.length
    // Se arrastou para baixo dentro da mesma coluna, cai depois do card alvo
    const mesmaColuna = colunaDe(item) === colunaAlvo
    const original = (porColuna.get(colunaAlvo) ?? []).findIndex((i) => i.id === item.id)
    if (mesmaColuna && original !== -1 && original <= indice && overId !== colunaAlvo) indice += 1

    const antes = lista[indice - 1]?.ordem
    const depois = lista[indice]?.ordem
    const ordem =
      antes === undefined && depois === undefined ? Date.now() / 1000
      : antes === undefined ? depois! - 1
      : depois === undefined ? antes + 1
      : (antes + depois) / 2

    if (mesmaColuna && ordem === item.ordem) return
    aoMover(item.id, colunaAlvo, ordem)
  }

  return (
    <DndContext sensors={sensores} collisionDetection={closestCorners} onDragStart={aoComecar} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
        {colunas.map((c) => (
          <Coluna key={c.id} id={c.id} rotulo={c.rotulo} itens={porColuna.get(c.id) ?? []} renderCard={renderCard} rodape={rodapeColuna?.(c.id)} />
        ))}
      </div>
      <DragOverlay>{arrastando && <div className="rotate-1 opacity-95 shadow-2xl">{renderCard(arrastando)}</div>}</DragOverlay>
    </DndContext>
  )
}

function Coluna<T extends ItemKanban>({ id, rotulo, itens, renderCard, rodape }: { id: string; rotulo: string; itens: T[]; renderCard: (i: T) => ReactNode; rodape?: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <section
      ref={setNodeRef}
      className={clsx(
        'flex w-[82vw] shrink-0 snap-start flex-col gap-2 rounded-[var(--radius-card)] border p-2 sm:w-72',
        isOver ? 'border-diagnostico/40 bg-white/[0.04]' : 'border-white/5 bg-white/[0.02]',
      )}
    >
      <header className="flex items-center justify-between px-2 pt-1">
        <span className="rotulo">{rotulo}</span>
        <span className="font-pixel text-xs text-cinza-escuro">{itens.length}</span>
      </header>
      <SortableContext items={itens.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-16 flex-col gap-2">
          {itens.map((it) => (
            <CardArrastavel key={it.id} id={it.id}>
              {renderCard(it)}
            </CardArrastavel>
          ))}
        </div>
      </SortableContext>
      {rodape}
    </section>
  )
}

function CardArrastavel({ id, children }: { id: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={clsx('touch-manipulation', isDragging && 'opacity-30')}
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  )
}

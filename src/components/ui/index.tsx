import clsx from 'clsx'
import { X } from 'lucide-react'
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { Membro } from '../../lib/tipos'

/* ---------- Botão ---------- */
type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo'
export function Botao({
  variante = 'primario',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      {...props}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition disabled:opacity-40',
        variante === 'primario' && 'bg-diagnostico text-funeral hover:bg-white',
        variante === 'secundario' && 'border border-white/15 text-diagnostico hover:bg-white/5',
        variante === 'fantasma' && 'text-cinza-claro hover:text-diagnostico',
        variante === 'perigo' && 'text-[#d8a59a] hover:bg-[#d8a59a]/10',
        className,
      )}
    />
  )
}

/* ---------- Campo com rótulo ---------- */
export function Campo({ rotulo, children, className }: { rotulo: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx('flex flex-col gap-1.5', className)}>
      <span className="rotulo">{rotulo}</span>
      {children}
    </label>
  )
}

/** Como o Campo, mas para grupos de botões (um <label> com vários botões confunde clique e leitor de tela). */
export function GrupoCampo({ rotulo, children, className }: { rotulo: string; children: ReactNode; className?: string }) {
  return (
    <div role="group" aria-label={rotulo} className={clsx('flex flex-col gap-1.5', className)}>
      <span className="rotulo" aria-hidden>
        {rotulo}
      </span>
      {children}
    </div>
  )
}

/* ---------- Chip ---------- */
export function Chip({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <span
      style={style}
      className={clsx(
        'inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-cinza-claro',
        className,
      )}
    >
      {children}
    </span>
  )
}

/* ---------- Avatar do integrante ---------- */
export function Avatar({ membro, tamanho = 22 }: { membro?: Membro | null; tamanho?: number }) {
  if (!membro) return null
  const nome = membro.apelido || membro.nome
  return (
    <span
      title={nome}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-funeral"
      style={{ width: tamanho, height: tamanho, background: membro.cor, fontSize: tamanho * 0.45 }}
    >
      {nome[0]}
    </span>
  )
}

/* ---------- Modal (vira "sheet" no celular) ---------- */
export function Modal({
  aberto,
  aoFechar,
  titulo,
  children,
  rodape,
}: {
  aberto: boolean
  aoFechar: () => void
  titulo: string
  children: ReactNode
  rodape?: ReactNode
}) {
  useEffect(() => {
    if (!aberto) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aberto, aoFechar])

  if (!aberto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center" onClick={aoFechar}>
      <div
        role="dialog"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col rounded-t-[22px] border border-white/10 bg-funeral-2 sm:max-w-xl sm:rounded-[22px]"
      >
        <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
          <span className="rotulo !text-diagnostico">{titulo}</span>
          <button onClick={aoFechar} className="text-cinza-claro hover:text-diagnostico" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {rodape && <div className="flex items-center justify-end gap-2 border-t border-white/5 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{rodape}</div>}
      </div>
    </div>
  )
}

/* ---------- Estado vazio ---------- */
export function Vazio({ children }: { children: ReactNode }) {
  return <p className="rounded-[var(--radius-card)] border border-dashed border-white/10 px-4 py-6 text-center text-sm text-cinza-claro">{children}</p>
}

/* ---------- Alternador (Kanban / Lista etc.) ---------- */
export function Alternador<T extends string>({
  opcoes,
  valor,
  aoMudar,
}: {
  opcoes: { id: T; rotulo: string }[]
  valor: T
  aoMudar: (v: T) => void
}) {
  return (
    <div className="inline-flex rounded-full border border-white/10 p-0.5">
      {opcoes.map((o) => (
        <button
          key={o.id}
          onClick={() => aoMudar(o.id)}
          className={clsx(
            'rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] transition',
            valor === o.id ? 'bg-diagnostico text-funeral' : 'text-cinza-claro hover:text-diagnostico',
          )}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}

/* ---------- Select simples ---------- */
export function Selecao<T extends string>({
  valor,
  aoMudar,
  opcoes,
  vazio,
  className,
}: {
  valor: T | '' | null
  aoMudar: (v: T | '') => void
  opcoes: { id: T; rotulo: string }[]
  vazio?: string
  className?: string
}) {
  return (
    <select value={valor ?? ''} onChange={(e) => aoMudar(e.target.value as T | '')} className={clsx('campo', className)}>
      {vazio !== undefined && <option value="">{vazio}</option>}
      {opcoes.map((o) => (
        <option key={o.id} value={o.id}>
          {o.rotulo}
        </option>
      ))}
    </select>
  )
}

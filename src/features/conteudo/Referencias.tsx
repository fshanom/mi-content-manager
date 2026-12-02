import { ExternalLink, Link2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Botao } from '../../components/ui'
import { detectarPlataforma } from '../../lib/constantes'
import { buscarPrevia, useExcluirReferencia, useSalvarReferencia } from '../../lib/dados'
import type { Plataforma, Referencia } from '../../lib/tipos'

/** Ícones das redes, desenhados em traço simples para combinar com o resto. */
export function IconePlataforma({ p, size = 14 }: { p: Plataforma; size?: number }) {
  const comum = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  if (p === 'instagram')
    return (
      <svg {...comum} aria-label="Instagram">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
      </svg>
    )
  if (p === 'tiktok')
    return (
      <svg {...comum} aria-label="TikTok">
        <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" />
        <path d="M14 3c.5 2.6 2.4 4.4 5 4.6" />
      </svg>
    )
  if (p === 'youtube')
    return (
      <svg {...comum} aria-label="YouTube">
        <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
        <path d="M10 9.5v5l4.5-2.5z" fill="currentColor" />
      </svg>
    )
  return <Link2 size={size} aria-label="Link" />
}

/** Miniaturas compactas para cards. */
export function MiniaturasReferencias({ refs, max = 3 }: { refs: Referencia[]; max?: number }) {
  if (!refs.length) return null
  return (
    <span className="flex shrink-0 -space-x-2">
      {refs.slice(0, max).map((r) =>
        r.thumbnail_url ? (
          <img key={r.id} src={r.thumbnail_url} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded-lg border-2 border-funeral-2 object-cover" />
        ) : (
          <span key={r.id} className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-funeral-2 bg-funeral-3 text-cinza-claro">
            <IconePlataforma p={r.plataforma} />
          </span>
        ),
      )}
      {refs.length > max && <span className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-funeral-2 bg-funeral-3 font-pixel text-[10px] text-cinza-claro">+{refs.length - max}</span>}
    </span>
  )
}

/** Cria uma referência buscando a prévia (TikTok/YouTube) quando der. */
export async function criarReferencia(salvar: ReturnType<typeof useSalvarReferencia>['mutateAsync'], conteudoId: string, url: string, nota?: string) {
  const plataforma = detectarPlataforma(url)
  const previa = plataforma === 'tiktok' || plataforma === 'youtube' ? await buscarPrevia(url) : { titulo: null, thumbnail_url: null }
  return salvar({ conteudo_id: conteudoId, url, plataforma, nota: nota || null, ...previa })
}

/** Lista editável de referências no detalhe do conteúdo. */
export function EditorReferencias({ conteudoId, refs }: { conteudoId: string; refs: Referencia[] }) {
  const [url, setUrl] = useState('')
  const [nota, setNota] = useState('')
  const [salvando, setSalvando] = useState(false)
  const salvar = useSalvarReferencia()
  const excluir = useExcluirReferencia()

  const adicionar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!url.trim()) return
    setSalvando(true)
    try {
      await criarReferencia(salvar.mutateAsync, conteudoId, url.trim(), nota.trim())
      setUrl('')
      setNota('')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {refs.map((r) => (
        <div key={r.id} className="card flex gap-3 p-3">
          {r.thumbnail_url ? (
            <img src={r.thumbnail_url} alt="" referrerPolicy="no-referrer" className="h-20 w-14 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="flex h-20 w-14 shrink-0 items-center justify-center rounded-lg bg-funeral-3 text-cinza-claro">
              <IconePlataforma p={r.plataforma} size={20} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <a href={r.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm hover:underline">
              <IconePlataforma p={r.plataforma} />
              <span className="truncate">{r.titulo || r.url.replace(/^https?:\/\/(www\.)?/, '')}</span>
              <ExternalLink size={12} className="shrink-0 text-cinza-escuro" />
            </a>
            <input
              defaultValue={r.nota ?? ''}
              placeholder="O que chamou atenção nessa referência?"
              onBlur={(e) => e.target.value !== (r.nota ?? '') && salvar.mutate({ id: r.id, nota: e.target.value || null })}
              className="mt-2 w-full bg-transparent text-sm text-cinza-claro placeholder:text-cinza-escuro focus:outline-none"
            />
          </div>
          <button onClick={() => excluir.mutate(r.id)} aria-label="Remover referência" className="self-start text-cinza-escuro hover:text-[#d8a59a]">
            <Trash2 size={15} />
          </button>
        </div>
      ))}

      <form onSubmit={adicionar} className="flex flex-col gap-2 sm:flex-row">
        <input type="url" placeholder="Cola o link do Insta, TikTok, YouTube…" value={url} onChange={(e) => setUrl(e.target.value)} className="campo flex-1" />
        <input placeholder="Nota (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} className="campo sm:w-48" />
        <Botao type="submit" variante="secundario" disabled={salvando || !url}>
          {salvando ? '…' : 'Adicionar'}
        </Botao>
      </form>
    </div>
  )
}

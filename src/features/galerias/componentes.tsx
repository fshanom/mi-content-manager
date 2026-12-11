import clsx from 'clsx'
import { ChevronLeft, ChevronRight, ExternalLink, ImagePlus, Images, Play, Plus, Star, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useExcluirReferencia, useGalerias, useSalvarGaleria, useSalvarReferencia, useTrocarCapa } from '../../lib/dados'
import type { Galeria, Referencia } from '../../lib/tipos'
import { IconePlataforma, playerVertical } from '../conteudo/Referencias'
import { buscandoCapa, rotuloTipoGaleria, useImagensDasReferencias } from './util'

/** Capa da galeria: a escolhida ou um mosaico das primeiras imagens. */
export function MosaicoGaleria({ g, src, className }: { g: Galeria; src: (r: Referencia) => string | null; className?: string }) {
  const capa = g.referencias.find((r) => r.id === g.capa_ref_id)
  const imagens = capa && src(capa) ? [src(capa)!] : g.referencias.map(src).filter((x): x is string => !!x).slice(0, 4)
  return (
    <div className={clsx('overflow-hidden bg-funeral-3', className)}>
      {imagens.length === 0 ? (
        <div className="flex h-full w-full items-center justify-center text-cinza-escuro">
          <Images size={28} />
        </div>
      ) : (
        <div className={clsx('grid h-full w-full gap-0.5', imagens.length > 1 && 'grid-cols-2', imagens.length > 2 && 'grid-rows-2')}>
          {imagens.map((s, i) => (
            <img key={i} src={s} alt="" referrerPolicy="no-referrer" className={clsx('h-full w-full object-cover', imagens.length === 3 && i === 0 && 'row-span-2')} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Galerias ligadas a um encontro ou a um conteúdo (aparece na tela deles). */
export function GaleriasLigadas({
  encontroId,
  conteudoId,
  titulo = 'Referências',
  className,
}: {
  encontroId?: string
  conteudoId?: string
  titulo?: string
  className?: string
}) {
  const { data: galerias = [] } = useGalerias()
  const lista = galerias.filter((g) => (encontroId && g.encontro_id === encontroId) || (conteudoId && g.conteudo_id === conteudoId))
  const src = useImagensDasReferencias(lista.flatMap((g) => g.referencias))
  if (!lista.length) return null
  return (
    <section className={clsx('flex flex-col gap-2', className)}>
      <h2 className="rotulo">{titulo}</h2>
      {lista.map((g) => {
        const imagens = g.referencias.map(src).filter((x): x is string => !!x).slice(0, 5)
        return (
          <Link key={g.id} to={`/galerias/${g.id}`} className="card flex items-center gap-3 p-3 transition hover:bg-funeral-3">
            {imagens.length > 0 ? (
              <span className="flex shrink-0 -space-x-3">
                {imagens.map((s, i) => (
                  <img key={i} src={s} alt="" referrerPolicy="no-referrer" className="h-12 w-12 rounded-lg border-2 border-funeral-2 object-cover" />
                ))}
              </span>
            ) : (
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-funeral-3 text-cinza-escuro">
                <Images size={18} />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{g.titulo}</span>
              <span className="block text-xs text-cinza-claro">
                {rotuloTipoGaleria(g.tipo)} · {g.referencias.length} {g.referencias.length === 1 ? 'referência' : 'referências'}
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-cinza-escuro" />
          </Link>
        )
      })}
    </section>
  )
}

/** Um item da grade: a imagem na proporção dela, com rede, play, nota e etiquetas. */
export function ItemGrade({ r, src, capa, aoAbrir }: { r: Referencia; src: string | null; capa: boolean; aoAbrir: () => void }) {
  const [quebrou, setQuebrou] = useState(false)
  const imagem = src && !quebrou ? src : null
  const buscando = buscandoCapa(r)
  return (
    <button type="button" onClick={aoAbrir} className="card mb-3 block w-full break-inside-avoid overflow-hidden text-left transition hover:border-white/25">
      <span className="relative block">
        {imagem ? (
          <img src={imagem} alt={r.titulo ?? ''} referrerPolicy="no-referrer" loading="lazy" onError={() => setQuebrou(true)} className="block h-auto w-full" />
        ) : (
          <span className={clsx('flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 bg-funeral-3 p-4 text-center text-cinza-claro', buscando && 'animate-pulse')}>
            <IconePlataforma p={r.plataforma} size={22} />
            <span className="line-clamp-3 text-xs">{buscando ? 'Buscando capa…' : r.titulo || r.url?.replace(/^https?:\/\/(www\.)?/, '')}</span>
          </span>
        )}
        <span className="absolute left-2 top-2 flex gap-1">
          {r.url && (
            <span className="rounded-full bg-black/60 p-1.5 text-diagnostico">
              <IconePlataforma p={r.plataforma} size={12} />
            </span>
          )}
          {capa && (
            <span className="rounded-full bg-black/60 p-1.5 text-diagnostico" title="Capa da galeria">
              <Star size={12} fill="currentColor" />
            </span>
          )}
        </span>
        {r.embed_url && (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/60 p-1.5 text-diagnostico">
            <Play size={12} fill="currentColor" />
          </span>
        )}
      </span>
      {(r.nota || r.etiquetas.length > 0) && (
        <span className="flex flex-col gap-1.5 p-2.5">
          {r.nota && <span className="line-clamp-3 text-xs text-cinza-claro">{r.nota}</span>}
          {r.etiquetas.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {r.etiquetas.map((e) => (
                <span key={e} className="rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-cinza-claro">
                  {e}
                </span>
              ))}
            </span>
          )}
        </span>
      )}
    </button>
  )
}

/** Escolher etiquetas: as sugeridas pro tipo, as que a galeria já usa e novas. */
export function EditorEtiquetas({ valor, opcoes, aoMudar }: { valor: string[]; opcoes: string[]; aoMudar: (v: string[]) => void }) {
  const [nova, setNova] = useState('')
  const todas = [...new Set([...opcoes, ...valor])]
  const alternar = (e: string) => aoMudar(valor.includes(e) ? valor.filter((x) => x !== e) : [...valor, e])
  const criar = () => {
    const e = nova.trim().toLowerCase()
    if (e && !valor.includes(e)) aoMudar([...valor, e])
    setNova('')
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {todas.map((e) => (
        <button
          key={e}
          type="button"
          aria-pressed={valor.includes(e)}
          onClick={() => alternar(e)}
          className={clsx(
            'rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] transition',
            valor.includes(e) ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro hover:border-white/30',
          )}
        >
          {e}
        </button>
      ))}
      <span className="flex items-center gap-1 rounded-full border border-dashed border-white/15 pl-2.5">
        <input
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              criar()
            }
          }}
          placeholder="nova etiqueta"
          aria-label="Nova etiqueta"
          className="w-24 bg-transparent py-1 text-[11px] text-diagnostico placeholder:text-cinza-escuro focus:outline-none"
        />
        <button type="button" onClick={criar} aria-label="Criar etiqueta" className="pr-2 text-cinza-claro hover:text-diagnostico">
          <Plus size={12} />
        </button>
      </span>
    </div>
  )
}

/** Tela cheia: player ou imagem grande, com nota, etiquetas, capa e excluir. ← → passam. */
export function VerReferencia({
  g,
  refs,
  indice,
  src,
  opcoesEtiquetas,
  aoMudarIndice,
  aoFechar,
}: {
  g: Galeria
  refs: Referencia[]
  indice: number
  src: (r: Referencia) => string | null
  opcoesEtiquetas: string[]
  aoMudarIndice: (i: number) => void
  aoFechar: () => void
}) {
  const r = refs[indice]
  const salvarRef = useSalvarReferencia()
  const salvarG = useSalvarGaleria()
  const excluir = useExcluirReferencia()
  const trocar = useTrocarCapa()
  const seletor = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const digitando = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)
      if (e.key === 'Escape') aoFechar()
      else if (!digitando && e.key === 'ArrowLeft' && indice > 0) aoMudarIndice(indice - 1)
      else if (!digitando && e.key === 'ArrowRight' && indice < refs.length - 1) aoMudarIndice(indice + 1)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [indice, refs.length, aoFechar, aoMudarIndice])

  if (!r) return null
  const imagem = src(r)
  const ehCapa = g.capa_ref_id === r.id

  return (
    <div role="dialog" aria-label="Ver referência" className="fixed inset-0 z-50 flex flex-col bg-[#0b0c0d]">
      <div className="flex items-center gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-sm text-cinza-claro">
        <IconePlataforma p={r.plataforma} />
        <span className="min-w-0 flex-1 truncate">{r.titulo || r.url || 'Imagem'}</span>
        <span className="shrink-0 font-pixel text-xs">
          {indice + 1}/{refs.length}
        </span>
        {r.url && (
          <a href={r.url} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 hover:text-diagnostico">
            <ExternalLink size={14} /> <span className="hidden sm:inline">Abrir no app</span>
          </a>
        )}
        <button onClick={aoFechar} aria-label="Fechar" className="shrink-0 text-diagnostico">
          <X size={22} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div className="relative flex min-h-[45dvh] flex-1 items-center justify-center p-3 lg:min-h-0">
          {r.embed_url ? (
            <iframe
              key={r.id}
              src={r.embed_url}
              title="Player da referência"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
              allowFullScreen
              className={playerVertical(r) ? 'aspect-[9/16] h-[70dvh] max-w-full rounded-lg border-0 bg-funeral lg:h-full' : 'aspect-video w-full max-w-5xl rounded-lg border-0 bg-funeral'}
            />
          ) : imagem ? (
            <img src={imagem} alt={r.titulo ?? ''} referrerPolicy="no-referrer" className="max-h-[70dvh] max-w-full rounded-lg object-contain lg:max-h-full" />
          ) : (
            <a href={r.url ?? undefined} target="_blank" rel="noreferrer" className="card flex flex-col items-center gap-3 p-8 text-center text-cinza-claro hover:text-diagnostico">
              <IconePlataforma p={r.plataforma} size={28} />
              <span className="text-sm">Sem prévia. Toca pra abrir o link.</span>
            </a>
          )}
          {indice > 0 && (
            <button onClick={() => aoMudarIndice(indice - 1)} aria-label="Anterior" className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-diagnostico hover:bg-black/80">
              <ChevronLeft size={22} />
            </button>
          )}
          {indice < refs.length - 1 && (
            <button onClick={() => aoMudarIndice(indice + 1)} aria-label="Próxima" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-diagnostico hover:bg-black/80">
              <ChevronRight size={22} />
            </button>
          )}
        </div>

        <aside className="flex shrink-0 flex-col gap-5 border-t border-white/10 bg-funeral-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:w-80 lg:overflow-y-auto lg:border-l lg:border-t-0">
          <label className="flex flex-col gap-1.5">
            <span className="rotulo">Nota</span>
            <textarea
              key={r.id}
              rows={3}
              defaultValue={r.nota ?? ''}
              placeholder="O que chamou atenção aqui?"
              onBlur={(e) => e.target.value !== (r.nota ?? '') && salvarRef.mutate({ id: r.id, nota: e.target.value || null })}
              className="campo"
            />
          </label>
          <div role="group" aria-label="Etiquetas" className="flex flex-col gap-1.5">
            <span className="rotulo" aria-hidden>
              Etiquetas
            </span>
            <EditorEtiquetas valor={r.etiquetas} opcoes={opcoesEtiquetas} aoMudar={(etiquetas) => salvarRef.mutate({ id: r.id, etiquetas })} />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-cinza-claro">
            <button
              onClick={() => salvarG.mutate({ id: g.id, capa_ref_id: ehCapa ? null : r.id })}
              disabled={!imagem}
              className="flex items-center gap-1 hover:text-diagnostico disabled:opacity-40"
            >
              <Star size={13} fill={ehCapa ? 'currentColor' : 'none'} /> {ehCapa ? 'É a capa (tirar)' : 'Usar como capa'}
            </button>
            {r.url && (
              <button onClick={() => seletor.current?.click()} disabled={trocar.isPending} className="flex items-center gap-1 hover:text-diagnostico">
                <ImagePlus size={13} /> {trocar.isPending ? 'Enviando…' : imagem ? 'Trocar imagem' : 'Pôr imagem (print)'}
              </button>
            )}
            <button
              onClick={async () => {
                if (!confirm('Tirar essa referência da galeria?')) return
                await excluir.mutateAsync(r)
                if (refs.length <= 1) aoFechar()
                else if (indice >= refs.length - 1) aoMudarIndice(indice - 1)
              }}
              className="flex items-center gap-1 text-[#d8a59a] hover:opacity-80"
            >
              <Trash2 size={13} /> Excluir
            </button>
            <input
              ref={seletor}
              type="file"
              accept="image/*"
              hidden
              aria-label="Escolher imagem"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                setErro('')
                try {
                  await trocar.mutateAsync({ referenciaId: r.id, arquivo: f, largura: 1400 })
                } catch (err) {
                  setErro(err instanceof Error ? err.message : String(err))
                }
              }}
            />
          </div>
          {r.miniatura_status === 'falhou' && !imagem && <p className="text-xs text-cinza-escuro">Não deu pra pegar a imagem sozinho. Manda um print.</p>}
          {erro && <p className="text-xs text-[#d8a59a]">Não deu pra trocar a imagem: {erro}</p>}
        </aside>
      </div>
    </div>
  )
}

import { ExternalLink, ImagePlus, Link2, Play, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Botao } from '../../components/ui'
import { detectarPlataforma } from '../../lib/constantes'
import { chamarAnalise, chamarPrevia, useExcluirReferencia, useSalvarReferencia, useTrocarCapa } from '../../lib/dados'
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
  if (p === 'pinterest')
    return (
      <svg {...comum} aria-label="Pinterest">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M10.5 21l2-8.5" />
        <path d="M9.6 13.6a3.2 3.2 0 1 1 1.4 1.1c1.7.8 4.5-.4 4.5-3.6A3.5 3.5 0 0 0 12 7.5c-2.6 0-4 1.8-4 3.6" />
      </svg>
    )
  if (p === 'vimeo')
    return (
      <svg {...comum} aria-label="Vimeo">
        <path d="M3 8.5l1 1.2c1-.8 1.8-1.2 2.3-.6.6.7 1.6 6.3 2.6 8.2.8 1.5 2.3 1.8 3.8.4 2.3-2.2 5.8-6.8 6.3-9.8.4-2.4-1.3-3.4-3.3-2.6-1 .4-2 1.4-2.4 2.7 1.6-.9 2.6-.2 1.9 1.4-.6 1.3-1.6 2.8-2.2 2.8-.7 0-1.2-2.8-1.8-5.3-.5-2-1.6-2.6-3.3-1.4C6.8 6.3 4.9 7.8 3 8.5z" />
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

/**
 * Cria a referência e pede pro servidor buscar a capa (que fica guardada no app), o título e o player.
 * Não espera a capa: ela chega pelo realtime alguns segundos depois.
 */
export async function criarReferencia(salvar: ReturnType<typeof useSalvarReferencia>['mutateAsync'], conteudoId: string, url: string, nota?: string) {
  const plataforma = detectarPlataforma(url)
  const ref = await salvar({ conteudo_id: conteudoId, url, plataforma, nota: nota || null })
  if (plataforma !== 'outro') chamarPrevia({ referencia_id: ref.id }).catch(() => {})
  // ideia nova com link: o banco já pôs na fila; aqui só acorda o agente (conteúdo antigo: não faz nada)
  chamarAnalise({ conteudo_id: conteudoId }).catch(() => {})
  return ref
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
        <ItemReferencia key={r.id} r={r} aoExcluir={() => excluir.mutate(r.id)} aoSalvarNota={(nota) => salvar.mutate({ id: r.id, nota })} />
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

/** Uma referência: capa (guardada no app), título, nota, "Ver aqui" e "Trocar capa". */
function ItemReferencia({ r, aoExcluir, aoSalvarNota }: { r: Referencia; aoExcluir: () => void; aoSalvarNota: (nota: string | null) => void }) {
  const trocar = useTrocarCapa()
  const seletor = useRef<HTMLInputElement>(null)
  const [vendo, setVendo] = useState(false)
  const [erro, setErro] = useState('')
  const [quebrou, setQuebrou] = useState(false)
  // recém-criada: o servidor ainda está buscando a capa
  const buscando = !r.thumbnail_url && !r.miniatura_status && r.plataforma !== 'outro' && Date.now() - new Date(r.created_at).getTime() < 60_000
  const semCapa = !r.thumbnail_url || quebrou

  return (
    <div className="card flex gap-3 p-3">
      <button
        type="button"
        onClick={() => (r.embed_url ? setVendo(true) : r.url && window.open(r.url, '_blank'))}
        aria-label={r.embed_url ? 'Ver aqui' : 'Abrir'}
        className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-funeral-3 text-cinza-claro"
      >
        {!semCapa ? (
          <img src={r.thumbnail_url!} alt="" referrerPolicy="no-referrer" onError={() => setQuebrou(true)} className="h-full w-full object-cover" />
        ) : (
          <span className={buscando ? 'flex h-full w-full animate-pulse items-center justify-center' : 'flex h-full w-full items-center justify-center'}>
            <IconePlataforma p={r.plataforma} size={20} />
          </span>
        )}
        {r.embed_url && (
          <span className="absolute bottom-1 right-1 rounded-full bg-black/60 p-1 text-diagnostico">
            <Play size={10} fill="currentColor" />
          </span>
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <a href={r.url ?? undefined} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm hover:underline">
          <IconePlataforma p={r.plataforma} />
          <span className="truncate">{r.titulo || r.url?.replace(/^https?:\/\/(www\.)?/, '')}</span>
          <ExternalLink size={12} className="shrink-0 text-cinza-escuro" />
        </a>
        <input
          defaultValue={r.nota ?? ''}
          placeholder="O que chamou atenção nessa referência?"
          onBlur={(e) => e.target.value !== (r.nota ?? '') && aoSalvarNota(e.target.value || null)}
          className="w-full bg-transparent text-sm text-cinza-claro placeholder:text-cinza-escuro focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-3 text-xs text-cinza-claro">
          {r.embed_url && (
            <button onClick={() => setVendo(true)} className="flex items-center gap-1 hover:text-diagnostico">
              <Play size={12} /> Ver aqui
            </button>
          )}
          {buscando ? (
            <span className="text-cinza-escuro">Buscando capa…</span>
          ) : (
            <button onClick={() => seletor.current?.click()} disabled={trocar.isPending} className="flex items-center gap-1 hover:text-diagnostico">
              <ImagePlus size={12} /> {trocar.isPending ? 'Enviando…' : semCapa ? 'Pôr capa (print)' : 'Trocar capa'}
            </button>
          )}
          {r.miniatura_status === 'falhou' && semCapa && <span className="text-cinza-escuro">não deu pra pegar a capa sozinho</span>}
          <input
            ref={seletor}
            type="file"
            accept="image/*"
            hidden
            aria-label="Escolher capa"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              setErro('')
              try {
                await trocar.mutateAsync({ referenciaId: r.id, arquivo: f })
                setQuebrou(false)
              } catch (err) {
                setErro(err instanceof Error ? err.message : String(err))
              }
            }}
          />
        </div>
        {erro && <p className="text-xs text-[#d8a59a]">Não deu pra trocar a capa: {erro}</p>}
      </div>
      <button onClick={aoExcluir} aria-label="Remover referência" className="self-start text-cinza-escuro hover:text-[#d8a59a]">
        <Trash2 size={15} />
      </button>
      {vendo && r.embed_url && <JanelaPlayer r={r} aoFechar={() => setVendo(false)} />}
    </div>
  )
}

/** Vídeo deitado (YouTube que não é Shorts, Vimeo) ou em pé (Reels, TikTok). */
export const playerVertical = (r: Pick<Referencia, 'plataforma' | 'url'>) =>
  r.plataforma === 'vimeo' ? false : r.plataforma !== 'youtube' || /\/shorts\//.test(r.url ?? '')

/** Player oficial (YouTube sem cookies, TikTok, Instagram) numa janela dentro do app. */
function JanelaPlayer({ r, aoFechar }: { r: Referencia; aoFechar: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aoFechar])
  const vertical = playerVertical(r)
  return (
    <div role="dialog" aria-label="Ver referência" className="fixed inset-0 z-50 flex flex-col bg-black/90" onClick={aoFechar}>
      <div className="flex items-center gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-sm text-cinza-claro" onClick={(e) => e.stopPropagation()}>
        <IconePlataforma p={r.plataforma} />
        <span className="min-w-0 flex-1 truncate">{r.titulo || r.url}</span>
        <a href={r.url ?? undefined} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-diagnostico">
          <ExternalLink size={14} /> Abrir no app
        </a>
        <button onClick={aoFechar} aria-label="Fechar" className="text-diagnostico">
          <X size={22} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-3" onClick={(e) => e.stopPropagation()}>
        <iframe
          src={r.embed_url!}
          title="Player da referência"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
          allowFullScreen
          className={vertical ? 'aspect-[9/16] h-full max-h-[82dvh] max-w-full rounded-lg border-0 bg-funeral' : 'aspect-video w-full max-w-4xl rounded-lg border-0 bg-funeral'}
        />
      </div>
    </div>
  )
}

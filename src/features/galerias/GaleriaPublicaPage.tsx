import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { CalendarDays } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { fmt } from '../../lib/datas'
import type { GaleriaPublica } from '../../lib/tipos'
import { ItemGrade, Visor } from './componentes'
import { rotuloTipoGaleria } from './util'

/** Galeria aberta por link (/g/<código>): sem login, só pra ver. */
export default function GaleriaPublicaPage() {
  const { token = '' } = useParams()
  const { data: g, error, isLoading } = useQuery({
    queryKey: ['galeria-publica', token],
    queryFn: async () => {
      const r = await fetch(`/api/galeria-publica?token=${encodeURIComponent(token)}`)
      const corpo = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(corpo?.erro ?? 'Não deu pra abrir a galeria.')
      return corpo as GaleriaPublica
    },
    retry: false,
    // as imagens enviadas vêm com link de 2 h: renova antes de vencer
    staleTime: 60 * 60_000,
    refetchInterval: 90 * 60_000,
    refetchOnWindowFocus: false,
  })

  // fora do Google, e o nome da galeria na aba
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])
  useEffect(() => {
    if (g) document.title = `${g.titulo} · Memórias Idôneas`
  }, [g])

  return (
    <div className="mx-auto min-h-dvh w-full max-w-6xl px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-8 sm:pt-10">
      <div className="mb-8 flex items-center gap-2">
        <img src="/brand/logo-03.svg" alt="" className="-my-3 h-12 w-12" />
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">Memórias Idôneas</span>
      </div>
      {isLoading ? (
        <p className="text-sm text-cinza-claro">Abrindo a galeria…</p>
      ) : error || !g ? (
        <div className="card p-6">
          <p className="font-semibold">Esse link não vale mais.</p>
          <p className="mt-1 text-sm text-cinza-claro">Pede um novo pra banda.</p>
        </div>
      ) : (
        <Conteudo g={g} />
      )}
    </div>
  )
}

function Conteudo({ g }: { g: GaleriaPublica }) {
  const [filtro, setFiltro] = useState<string | null>(null)
  const [aberta, setAberta] = useState<number | null>(null)
  const usadas = useMemo(() => {
    const conta = new Map<string, number>()
    for (const r of g.referencias) for (const e of r.etiquetas) conta.set(e, (conta.get(e) ?? 0) + 1)
    return [...conta.entries()].sort((a, b) => b[1] - a[1])
  }, [g.referencias])
  const visiveis = filtro ? g.referencias.filter((r) => r.etiquetas.includes(filtro)) : g.referencias
  const r = aberta !== null ? visiveis[aberta] : undefined

  return (
    <>
      <header className="mb-8 flex flex-col gap-3">
        <span className="rotulo">Referências · {rotuloTipoGaleria(g.tipo)}</span>
        <h1 className="text-3xl font-bold leading-tight sm:text-5xl">{g.titulo}</h1>
        {g.encontro && (
          <p className="flex items-center gap-1.5 text-sm text-cinza-claro">
            <CalendarDays size={14} /> {g.encontro.titulo} · {fmt(g.encontro.inicio, "EEEE, d 'de' MMMM")}
          </p>
        )}
        {g.briefing && <p className="max-w-3xl whitespace-pre-wrap text-cinza-claro">{g.briefing}</p>}
      </header>

      {usadas.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por etiqueta">
          <Filtro ativo={!filtro} aoClicar={() => setFiltro(null)}>
            Todas · {g.referencias.length}
          </Filtro>
          {usadas.map(([e, n]) => (
            <Filtro key={e} ativo={filtro === e} aoClicar={() => setFiltro(filtro === e ? null : e)}>
              {e} · {n}
            </Filtro>
          ))}
        </div>
      )}

      {visiveis.length ? (
        <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
          {visiveis.map((x, i) => (
            <ItemGrade key={x.id} r={x} src={x.imagem} capa={false} aoAbrir={() => setAberta(i)} />
          ))}
        </div>
      ) : (
        <p className="rounded-[var(--radius-card)] border border-dashed border-white/10 px-4 py-6 text-center text-sm text-cinza-claro">Nada aqui ainda.</p>
      )}

      {r && aberta !== null && (
        <Visor item={r} imagem={r.imagem} indice={aberta} total={visiveis.length} rotuloAbrir="Abrir o original" aoMudarIndice={setAberta} aoFechar={() => setAberta(null)}>
          {r.nota ? (
            <div className="flex flex-col gap-1.5">
              <span className="rotulo">Nota da banda</span>
              <p className="whitespace-pre-wrap text-sm">{r.nota}</p>
            </div>
          ) : (
            <p className="text-sm text-cinza-escuro">Sem nota nessa.</p>
          )}
          {r.etiquetas.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {r.etiquetas.map((e) => (
                <span key={e} className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-cinza-claro">
                  {e}
                </span>
              ))}
            </div>
          )}
        </Visor>
      )}
    </>
  )
}

function Filtro({ ativo, aoClicar, children }: { ativo: boolean; aoClicar: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={aoClicar}
      className={clsx(
        'rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] transition',
        ativo ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro hover:border-white/30',
      )}
    >
      {children}
    </button>
  )
}

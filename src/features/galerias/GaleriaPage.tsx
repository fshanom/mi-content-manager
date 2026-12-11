import clsx from 'clsx'
import { ArrowLeft, Check, Copy, ExternalLink, ImagePlus, Link2, Share2, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Botao, Campo, GrupoCampo, Selecao, Vazio } from '../../components/ui'
import { TIPOS_GALERIA, detectarPlataforma, extrairUrl } from '../../lib/constantes'
import { chamarPrevia, useConteudos, useEncontros, useEnviarImagensGaleria, useExcluirGaleria, useGalerias, useSalvarGaleria, useSalvarReferencia } from '../../lib/dados'
import type { Galeria } from '../../lib/tipos'
import { useAlturaAutomatica } from '../../lib/useAlturaAutomatica'
import { ItemGrade, VerReferencia } from './componentes'
import { buscandoCapa, enderecoPublico, etiquetasSugeridas, novoCodigoPublico, opcoesDeEncontro, useImagensDasReferencias } from './util'

export function GaleriaPage() {
  const { id } = useParams()
  const { data: galerias = [], isLoading } = useGalerias()
  const g = galerias.find((x) => x.id === id)
  if (isLoading) return null
  if (!g) return <Vazio>Essa galeria não existe mais.</Vazio>
  return <PainelGaleria key={g.id} g={g} />
}

function PainelGaleria({ g }: { g: Galeria }) {
  const salvarG = useSalvarGaleria()
  const excluirG = useExcluirGaleria()
  const salvarRef = useSalvarReferencia()
  const enviar = useEnviarImagensGaleria(g.id)
  const { data: encontros = [] } = useEncontros()
  const { data: conteudos = [] } = useConteudos()
  const navegar = useNavigate()
  const src = useImagensDasReferencias(g.referencias)

  const [filtro, setFiltro] = useState<string | null>(null)
  const [aberta, setAberta] = useState<number | null>(null)
  const [url, setUrl] = useState('')
  const [adicionando, setAdicionando] = useState(false)
  const [erro, setErro] = useState('')
  const [arrastando, setArrastando] = useState(false)
  const seletor = useRef<HTMLInputElement>(null)

  // etiquetas em uso, das mais usadas pras menos
  const usadas = useMemo(() => {
    const conta = new Map<string, number>()
    for (const r of g.referencias) for (const e of r.etiquetas) conta.set(e, (conta.get(e) ?? 0) + 1)
    return [...conta.entries()].sort((a, b) => b[1] - a[1])
  }, [g.referencias])
  const filtroValido = filtro && usadas.some(([e]) => e === filtro) ? filtro : null
  const visiveis = filtroValido ? g.referencias.filter((r) => r.etiquetas.includes(filtroValido)) : g.referencias
  const opcoesEtiquetas = [...new Set([...etiquetasSugeridas(g.tipo), ...usadas.map(([e]) => e)])]

  /** Link novo: cria e pede a capa (chega pelo realtime). Com filtro ligado, já sai com a etiqueta. */
  const adicionarLink = useCallback(
    async (link: string) => {
      setErro('')
      setAdicionando(true)
      try {
        const ref = await salvarRef.mutateAsync({ galeria_id: g.id, url: link, plataforma: detectarPlataforma(link), etiquetas: filtroValido ? [filtroValido] : [] })
        chamarPrevia({ referencia_id: ref.id }).catch(() => {})
        setUrl('')
      } catch (e) {
        setErro(e instanceof Error ? e.message : String(e))
      } finally {
        setAdicionando(false)
      }
    },
    [g.id, filtroValido, salvarRef],
  )

  const enviarArquivos = useCallback(
    async (arquivos: File[]) => {
      const imagens = arquivos.filter((f) => f.type.startsWith('image/'))
      if (!imagens.length) return
      setErro('')
      try {
        await enviar.mutateAsync({ arquivos: imagens, etiquetas: filtroValido ? [filtroValido] : [] })
      } catch (e) {
        setErro(e instanceof Error ? e.message : String(e))
      }
    },
    [enviar, filtroValido],
  )

  // Ctrl+V em qualquer lugar da página: imagem vira referência; link também (fora de campo de texto)
  useEffect(() => {
    const colar = (e: ClipboardEvent) => {
      if (aberta !== null) return
      const arquivos = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'))
      if (arquivos.length) {
        e.preventDefault()
        enviarArquivos(arquivos)
        return
      }
      const emCampo = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
      const link = extrairUrl(e.clipboardData?.getData('text'))
      if (!emCampo && link) {
        e.preventDefault()
        adicionarLink(link)
      }
    }
    window.addEventListener('paste', colar)
    return () => window.removeEventListener('paste', colar)
  }, [aberta, enviarArquivos, adicionarLink])

  const fecharVisor = useCallback(() => setAberta(null), [])

  return (
    <>
      <Link to="/galerias" className="rotulo mb-6 inline-flex items-center gap-1 hover:!text-diagnostico">
        <ArrowLeft size={14} /> Galerias
      </Link>

      <header className="mb-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-3">
          <input
            key={g.titulo}
            defaultValue={g.titulo}
            aria-label="Nome da galeria"
            onBlur={(e) => {
              const t = e.target.value.trim()
              if (t && t !== g.titulo) salvarG.mutate({ id: g.id, titulo: t })
              else e.target.value = g.titulo
            }}
            className="w-full bg-transparent text-3xl font-bold leading-tight focus:outline-none sm:text-4xl"
          />
          <Briefing g={g} aoSalvar={(briefing) => salvarG.mutate({ id: g.id, briefing })} />
          <EstadoSalvar estado={salvarG.isPending ? 'salvando' : salvarG.isError ? 'erro' : salvarG.isSuccess ? 'ok' : null} erro={salvarG.error?.message} />
        </div>

        <div className="flex flex-col gap-4">
          <GrupoCampo rotulo="Pra quê">
            <div className="flex flex-wrap gap-1.5">
              {TIPOS_GALERIA.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={g.tipo === t.id}
                  onClick={() => salvarG.mutate({ id: g.id, tipo: t.id })}
                  className={clsx(
                    'rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] transition',
                    g.tipo === t.id ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro hover:border-white/30',
                  )}
                >
                  {t.rotulo}
                </button>
              ))}
            </div>
          </GrupoCampo>
          <Campo rotulo="Encontro">
            <Selecao valor={g.encontro_id ?? ''} aoMudar={(v) => salvarG.mutate({ id: g.id, encontro_id: v || null })} opcoes={opcoesDeEncontro(encontros)} vazio="Nenhum" />
          </Campo>
          {g.encontro_id && (
            <Link to={`/agenda/${g.encontro_id}`} className="-mt-2 text-xs text-cinza-claro underline-offset-2 hover:underline">
              Ver o encontro →
            </Link>
          )}
          <Campo rotulo="Conteúdo (ex.: o clipe)">
            <Selecao
              valor={g.conteudo_id ?? ''}
              aoMudar={(v) => salvarG.mutate({ id: g.id, conteudo_id: v || null })}
              opcoes={conteudos.filter((c) => c.status !== 'descartada' || c.id === g.conteudo_id).map((c) => ({ id: c.id, rotulo: c.titulo }))}
              vazio="Nenhum"
            />
          </Campo>
          {g.conteudo_id && (
            <Link to={`/conteudo/${g.conteudo_id}`} className="-mt-2 text-xs text-cinza-claro underline-offset-2 hover:underline">
              Ver o conteúdo →
            </Link>
          )}
          <CompartilharGaleria g={g} />
          <Botao
            variante="perigo"
            className="self-start !px-0"
            onClick={async () => {
              if (!confirm(`Excluir a galeria "${g.titulo}" com as ${g.referencias.length} referências?`)) return
              await excluirG.mutateAsync(g.id)
              navegar('/galerias')
            }}
          >
            <Trash2 size={13} /> Excluir galeria
          </Botao>
        </div>
      </header>

      {/* adicionar: link, imagem, Ctrl+V ou arrastar arquivo */}
      <section
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            setArrastando(true)
          }
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return
          e.preventDefault()
          setArrastando(false)
          enviarArquivos([...e.dataTransfer.files])
        }}
        className={clsx('rounded-[var(--radius-card)] transition', arrastando && 'outline-2 outline-dashed outline-offset-4 outline-diagnostico/60')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const link = extrairUrl(url)
            if (link) adicionarLink(link)
            else setErro('Isso não parece um link.')
          }}
          className="mb-2 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Link2 size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cinza-escuro" />
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Cola o link do Pinterest, Insta, YouTube…"
              aria-label="Link da referência"
              className="campo w-full !pl-9"
            />
          </div>
          <div className="flex gap-2">
            <Botao type="submit" variante="secundario" disabled={adicionando || !url.trim()} className="flex-1 sm:flex-none">
              {adicionando ? '…' : 'Adicionar'}
            </Botao>
            <Botao type="button" variante="secundario" onClick={() => seletor.current?.click()} disabled={enviar.isPending} className="flex-1 sm:flex-none">
              <ImagePlus size={14} /> {enviar.isPending ? 'Enviando…' : 'Imagem'}
            </Botao>
          </div>
          <input
            ref={seletor}
            type="file"
            accept="image/*"
            multiple
            hidden
            aria-label="Escolher imagens"
            onChange={(e) => {
              const arquivos = [...(e.target.files ?? [])]
              e.target.value = ''
              enviarArquivos(arquivos)
            }}
          />
        </form>
        <p className="mb-5 text-xs text-cinza-escuro">
          Dá pra colar (Ctrl+V) um print ou um link em qualquer lugar da página, ou arrastar imagens pra cá.
          {filtroValido && ` O que entrar agora já sai com a etiqueta “${filtroValido}”.`}
        </p>
        {erro && <p className="-mt-3 mb-5 text-xs text-[#d8a59a]">Não deu: {erro}</p>}

        {usadas.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por etiqueta">
            <FiltroChip ativo={!filtroValido} aoClicar={() => setFiltro(null)}>
              Todas · {g.referencias.length}
            </FiltroChip>
            {usadas.map(([e, n]) => (
              <FiltroChip key={e} ativo={filtroValido === e} aoClicar={() => setFiltro(filtroValido === e ? null : e)}>
                {e} · {n}
              </FiltroChip>
            ))}
          </div>
        )}

        {visiveis.length ? (
          <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
            {visiveis.map((r, i) => (
              <ItemGrade key={r.id} r={r} src={src(r)} capa={g.capa_ref_id === r.id} buscando={buscandoCapa(r)} aoAbrir={() => setAberta(i)} />
            ))}
          </div>
        ) : (
          <Vazio>{g.referencias.length ? 'Nada com essa etiqueta.' : 'Nenhuma referência ainda. Cola um link aí.'}</Vazio>
        )}
      </section>

      {aberta !== null && visiveis[aberta] && (
        <VerReferencia g={g} refs={visiveis} indice={aberta} src={src} opcoesEtiquetas={opcoesEtiquetas} aoMudarIndice={setAberta} aoFechar={fecharVisor} />
      )}
    </>
  )
}

/** Link público pra ver (fotógrafo, diretor do clipe…): criar, copiar, gerar outro, parar. */
function CompartilharGaleria({ g }: { g: Galeria }) {
  const salvar = useSalvarGaleria()
  const [copiado, setCopiado] = useState(false)
  const endereco = g.link_publico ? enderecoPublico(g.link_publico) : null
  const podeCompartilhar = typeof navigator !== 'undefined' && 'share' in navigator

  const criar = () => salvar.mutate({ id: g.id, link_publico: novoCodigoPublico(), compartilhada_em: new Date().toISOString() })
  const copiar = async () => {
    if (!endereco) return
    await navigator.clipboard.writeText(endereco)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  return (
    <div className="card flex flex-col gap-3 p-4">
      <span className="rotulo flex items-center gap-1.5">
        <Share2 size={12} /> Link pra ver
      </span>
      {!endereco ? (
        <>
          <p className="text-xs text-cinza-claro">Manda pro fotógrafo ou pra quem vai filmar. Abre sem login e não dá pra editar.</p>
          <Botao variante="secundario" className="self-start" onClick={criar} disabled={salvar.isPending}>
            <Link2 size={13} /> Criar link de visualização
          </Botao>
        </>
      ) : (
        <>
          <input readOnly value={endereco} aria-label="Link público da galeria" onFocus={(e) => e.target.select()} className="campo !py-1.5 text-xs" />
          <div className="flex flex-wrap gap-2">
            <Botao variante="secundario" onClick={copiar}>
              {copiado ? <Check size={13} /> : <Copy size={13} />} {copiado ? 'Copiado' : 'Copiar'}
            </Botao>
            {podeCompartilhar && (
              <Botao variante="secundario" onClick={() => navigator.share({ title: g.titulo, url: endereco }).catch(() => {})}>
                <Share2 size={13} /> Mandar
              </Botao>
            )}
            <a href={endereco} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-cinza-claro hover:text-diagnostico">
              <ExternalLink size={13} /> Abrir
            </a>
          </div>
          <p className="text-xs text-cinza-escuro">Quem tiver o link vê as imagens, as notas e as etiquetas. Não precisa de login.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <button
              type="button"
              onClick={() => confirm('O link de agora para de funcionar. Gerar um novo?') && criar()}
              className="text-cinza-claro hover:text-diagnostico"
            >
              Gerar link novo
            </button>
            <button
              type="button"
              onClick={() => confirm('Parar de compartilhar? O link para de funcionar na hora.') && salvar.mutate({ id: g.id, link_publico: null, compartilhada_em: null })}
              className="text-[#d8a59a] hover:opacity-80"
            >
              Parar de compartilhar
            </button>
          </div>
        </>
      )}
      {salvar.isError && <p className="text-xs text-[#d8a59a]">Não deu: {salvar.error.message}</p>}
    </div>
  )
}

function FiltroChip({ ativo, aoClicar, children }: { ativo: boolean; aoClicar: () => void; children: React.ReactNode }) {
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

/** O conceito da galeria: cresce com o texto e salva ao sair do campo. */
function Briefing({ g, aoSalvar }: { g: Galeria; aoSalvar: (v: string | null) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [texto, setTexto] = useState(g.briefing ?? '')
  useAlturaAutomatica(ref, texto)
  // mudança vinda de outra pessoa: adota se não estiver editando
  useEffect(() => {
    if (document.activeElement !== ref.current) setTexto(g.briefing ?? '')
  }, [g.briefing])
  return (
    <textarea
      ref={ref}
      rows={2}
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => texto.trim() !== (g.briefing ?? '') && aoSalvar(texto.trim() || null)}
      placeholder="Qual é a ideia? Clima, paleta, o que a gente quer passar…"
      aria-label="Conceito da galeria"
      className="w-full resize-none bg-transparent text-cinza-claro placeholder:text-cinza-escuro focus:outline-none"
    />
  )
}

function EstadoSalvar({ estado, erro }: { estado: 'salvando' | 'ok' | 'erro' | null; erro?: string }) {
  if (!estado) return null
  if (estado === 'erro') return <p className="text-xs text-[#d8a59a]">Não deu pra salvar: {erro}</p>
  return <p className="text-xs text-cinza-escuro">{estado === 'salvando' ? 'Salvando…' : '✓ Salvo'}</p>
}

import clsx from 'clsx'
import { ChevronLeft, ChevronRight, Cloud, ExternalLink, FileText, Folder, HardDrive, ImagePlus, Link2, Play, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Avatar, Botao, Selecao, Vazio } from '../../components/ui'
import { TIPOS_ANEXO, rotuloDe } from '../../lib/constantes'
import { useAnexos, useEnviarImagens, useEuMembro, useExcluirAnexo, useLinksAssinados, useSalvarLinkAnexo } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import { imagensDe } from '../../lib/imagens'
import { ROTULO_SERVICO, analisarLink, miniaturaDrive, previaDrive, type Servico } from '../../lib/links'
import type { Anexo, TipoAnexo } from '../../lib/tipos'

const TIPOS_LINK = TIPOS_ANEXO.filter((t) => t.id !== 'imagem')
const imagemOuImagens = (n: number) => (n === 1 ? 'imagem' : 'imagens')

function IconeServico({ servico, pasta, size = 16 }: { servico: Servico; pasta?: boolean; size?: number }) {
  if (pasta) return <Folder size={size} />
  if (servico === 'drive') return <HardDrive size={size} />
  if (servico === 'docs') return <FileText size={size} />
  if (servico === 'dropbox' || servico === 'icloud') return <Cloud size={size} />
  if (servico === 'frameio' || servico === 'wetransfer') return <Play size={size} />
  return <Link2 size={size} />
}

/* ---------------- Campo do roteiro: colar (Ctrl+V) ou arrastar imagem ---------------- */
export function CampoRoteiro({ conteudoId, valor, aoMudar }: { conteudoId: string; valor: string; aoMudar: (v: string) => void }) {
  const enviar = useEnviarImagens(conteudoId)
  const { data: anexos = [] } = useAnexos(conteudoId)
  const [arrastando, setArrastando] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(0)
  const seletor = useRef<HTMLInputElement>(null)
  const imagens = anexos.filter((a) => a.arquivo_path)

  const subir = async (arquivos: File[]) => {
    if (!arquivos.length) return
    setErro('')
    setEnviando(arquivos.length)
    try {
      await enviar.mutateAsync(arquivos)
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    } finally {
      setEnviando(0)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <textarea
          rows={8}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          onPaste={(e) => {
            const imgs = imagensDe(e.clipboardData?.files)
            if (imgs.length) {
              e.preventDefault() // texto colado continua normal; só imagem vira anexo
              subir(imgs)
            }
          }}
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.items).some((i) => i.kind === 'file')) {
              e.preventDefault()
              setArrastando(true)
            }
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            const imgs = imagensDe(e.dataTransfer.files)
            setArrastando(false)
            if (imgs.length) {
              e.preventDefault()
              subir(imgs)
            }
          }}
          placeholder="Como vai ser? Falas, takes, trilha, legenda… (dá pra colar ou arrastar imagem aqui)"
          aria-label="Roteiro / descrição"
          className={clsx('campo leading-relaxed', arrastando && '!border-diagnostico')}
        />
        {arrastando && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-funeral/80 text-sm text-diagnostico">Solta a imagem aqui</div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Botao variante="secundario" onClick={() => seletor.current?.click()} disabled={enviando > 0}>
          <ImagePlus size={14} /> Imagem
        </Botao>
        <input
          ref={seletor}
          type="file"
          accept="image/*"
          multiple
          hidden
          aria-label="Escolher imagens"
          onChange={(e) => {
            subir(imagensDe(e.target.files))
            e.target.value = ''
          }}
        />
        <span role="status" aria-live="polite" className="text-xs text-cinza-claro">
          {enviando > 0 ? `Enviando ${enviando} ${imagemOuImagens(enviando)}…` : imagens.length ? `${imagens.length} ${imagemOuImagens(imagens.length)} no roteiro` : 'Ctrl+V ou arrasta uma imagem pro texto'}
        </span>
      </div>
      {erro && <p className="text-xs text-[#d8a59a]">Não deu pra enviar: {erro}</p>}

      <GaleriaImagens imagens={imagens} />
    </div>
  )
}

/* ---------------- Galeria (miniaturas + tela cheia) ---------------- */
export function GaleriaImagens({ imagens, compacta = false }: { imagens: Anexo[]; compacta?: boolean }) {
  const { data: links = {} } = useLinksAssinados(imagens.map((a) => a.arquivo_path!))
  const [aberta, setAberta] = useState<number | null>(null)
  if (!imagens.length) return null
  return (
    <>
      <ul className={clsx('grid gap-2', compacta ? 'grid-cols-6' : 'grid-cols-3 sm:grid-cols-4')}>
        {imagens.map((a, i) => (
          <li key={a.id}>
            <button onClick={() => setAberta(i)} className="block aspect-square w-full overflow-hidden rounded-xl border border-white/10 bg-funeral-3" aria-label={`Abrir ${a.nome ?? 'imagem'}`}>
              {links[a.arquivo_path!] ? <img src={links[a.arquivo_path!]} alt={a.nome ?? ''} className="h-full w-full object-cover" loading="lazy" /> : null}
            </button>
          </li>
        ))}
      </ul>
      {aberta !== null && imagens[aberta] && (
        <TelaCheia imagens={imagens} links={links} indice={aberta} aoMudar={setAberta} aoFechar={() => setAberta(null)} />
      )}
    </>
  )
}

function TelaCheia({
  imagens,
  links,
  indice,
  aoMudar,
  aoFechar,
}: {
  imagens: Anexo[]
  links: Record<string, string>
  indice: number
  aoMudar: (i: number) => void
  aoFechar: () => void
}) {
  const excluir = useExcluirAnexo()
  const a = imagens[indice]
  const anterior = () => aoMudar((indice - 1 + imagens.length) % imagens.length)
  const proxima = () => aoMudar((indice + 1) % imagens.length)

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar()
      if (e.key === 'ArrowLeft') anterior()
      if (e.key === 'ArrowRight') proxima()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  return (
    <div role="dialog" aria-label="Imagem" className="fixed inset-0 z-50 flex flex-col bg-black/90" onClick={aoFechar}>
      <div className="flex items-center gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-sm text-cinza-claro" onClick={(e) => e.stopPropagation()}>
        <span className="min-w-0 flex-1 truncate">
          {indice + 1}/{imagens.length} {a.nome && `· ${a.nome}`}
        </span>
        <button
          onClick={async () => {
            if (!confirm('Apagar essa imagem?')) return
            await excluir.mutateAsync(a)
            if (imagens.length <= 1) aoFechar()
            else aoMudar(Math.min(indice, imagens.length - 2))
          }}
          className="flex items-center gap-1 text-[#d8a59a]"
        >
          <Trash2 size={16} /> Apagar
        </button>
        <button onClick={aoFechar} aria-label="Fechar" className="text-diagnostico">
          <X size={22} />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-3" onClick={(e) => e.stopPropagation()}>
        {links[a.arquivo_path!] && <img src={links[a.arquivo_path!]} alt={a.nome ?? ''} className="max-h-full max-w-full rounded-lg object-contain" />}
        {imagens.length > 1 && (
          <>
            <button onClick={anterior} aria-label="Anterior" className="absolute left-2 rounded-full bg-black/50 p-2 text-diagnostico">
              <ChevronLeft size={22} />
            </button>
            <button onClick={proxima} aria-label="Próxima" className="absolute right-2 rounded-full bg-black/50 p-2 text-diagnostico">
              <ChevronRight size={22} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/* ---------------- Material: links + imagens ---------------- */
export function Material({ conteudoId }: { conteudoId: string }) {
  const { data: anexos = [], isLoading } = useAnexos(conteudoId)
  const { membros } = useEuMembro()
  const salvar = useSalvarLinkAnexo()
  const excluir = useExcluirAnexo()
  const [url, setUrl] = useState('')
  const [tipo, setTipo] = useState<TipoAnexo>('bruto')
  const [nome, setNome] = useState('')
  const [filtro, setFiltro] = useState<TipoAnexo | ''>('')
  const [erro, setErro] = useState('')
  const [vendo, setVendo] = useState<Anexo | null>(null)

  const presentes = TIPOS_ANEXO.filter((t) => anexos.some((a) => a.tipo === t.id))
  const visiveis = anexos.filter((a) => !filtro || a.tipo === filtro)
  const links = visiveis.filter((a) => a.url)
  const imagens = visiveis.filter((a) => a.arquivo_path)

  const anexar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!url.trim()) return
    setErro('')
    try {
      new URL(url.trim())
    } catch {
      setErro('Isso não parece um link.')
      return
    }
    try {
      await salvar.mutateAsync({ conteudo_id: conteudoId, url: url.trim(), tipo, nome: nome.trim() || null })
      setUrl('')
      setNome('')
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="rotulo">Material</h2>
        {presentes.length > 1 && (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar material">
            {[{ id: '' as const, rotulo: 'Tudo' }, ...presentes].map((t) => (
              <button
                key={t.id || 'tudo'}
                onClick={() => setFiltro(t.id)}
                aria-pressed={filtro === t.id}
                className={clsx('rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]', filtro === t.id ? 'bg-diagnostico text-funeral' : 'text-cinza-escuro hover:text-diagnostico')}
              >
                {t.rotulo}
              </button>
            ))}
          </div>
        )}
      </div>

      {!isLoading && !anexos.length && <Vazio>Nada anexado ainda. Cola o link do Drive com o bruto ou o corte.</Vazio>}

      {links.map((a) => {
        const info = analisarLink(a.url!)
        const quem = membros.find((m) => m.id === a.criado_por)
        return (
          <div key={a.id} className="card flex gap-3 p-3">
            <MiniaturaLink driveId={info.driveId} servico={info.servico} pasta={info.pasta} />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <a href={a.url!} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm hover:underline">
                  {a.nome || `${ROTULO_SERVICO[info.servico]}${info.pasta ? ' (pasta)' : ''}`}
                </a>
                <button onClick={() => confirm('Tirar esse anexo?') && excluir.mutate(a)} aria-label="Remover anexo" className="text-cinza-escuro hover:text-[#d8a59a]">
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-cinza-claro">
                <select
                  value={a.tipo}
                  onChange={(e) => salvar.mutate({ id: a.id, conteudo_id: conteudoId, tipo: e.target.value as TipoAnexo, nome: a.nome })}
                  aria-label="Tipo do anexo"
                  className="rounded-full border border-white/10 bg-transparent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-diagnostico"
                >
                  {TIPOS_LINK.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.rotulo}
                    </option>
                  ))}
                </select>
                <span className="flex items-center gap-1">
                  <Avatar membro={quem} tamanho={16} /> {fmt(a.created_at, 'dd/MM')}
                </span>
                {info.driveId && (
                  <button onClick={() => setVendo(a)} className="flex items-center gap-1 hover:text-diagnostico">
                    <Play size={12} /> Ver aqui
                  </button>
                )}
                <a href={a.url!} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-diagnostico">
                  <ExternalLink size={12} /> Abrir
                </a>
              </div>
            </div>
          </div>
        )
      })}

      {imagens.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-cinza-claro">Imagens do roteiro ({imagens.length})</p>
          <GaleriaImagens imagens={imagens} compacta />
        </div>
      )}

      <form onSubmit={anexar} className="card flex flex-col gap-2 p-3">
        <input type="url" inputMode="url" placeholder="Cola o link (Drive, Dropbox, WeTransfer…)" value={url} onChange={(e) => setUrl(e.target.value)} className="campo" aria-label="Link do material" />
        <div className="flex flex-wrap gap-2">
          <Selecao className="!w-auto" valor={tipo} aoMudar={(v) => v && setTipo(v)} opcoes={TIPOS_LINK} />
          <input placeholder="Nome (opcional)" value={nome} onChange={(e) => setNome(e.target.value)} className="campo min-w-0 flex-1" aria-label="Nome do anexo" />
          <Botao type="submit" variante="secundario" disabled={!url.trim() || salvar.isPending}>
            Anexar
          </Botao>
        </div>
        {url && analisarLink(url).servico === 'drive' && (
          <p className="text-[11px] text-cinza-escuro">Pra prévia funcionar no celular, deixa o arquivo como "Qualquer pessoa com o link" no Drive.</p>
        )}
        {erro && <p className="text-xs text-[#d8a59a]">{erro}</p>}
      </form>

      {vendo && <PreviaDrive anexo={vendo} aoFechar={() => setVendo(null)} />}
    </section>
  )
}

function MiniaturaLink({ driveId, servico, pasta }: { driveId: string | null; servico: Servico; pasta: boolean }) {
  const [falhou, setFalhou] = useState(false)
  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-funeral-3 text-cinza-claro">
      {driveId && !falhou ? (
        <img src={miniaturaDrive(driveId)} alt="" referrerPolicy="no-referrer" onError={() => setFalhou(true)} className="h-full w-full object-cover" />
      ) : (
        <IconeServico servico={servico} pasta={pasta} size={20} />
      )}
    </span>
  )
}

/** Player do Drive numa janela dentro do app. */
function PreviaDrive({ anexo, aoFechar }: { anexo: Anexo; aoFechar: () => void }) {
  const id = analisarLink(anexo.url!).driveId!
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aoFechar])
  return (
    <div role="dialog" aria-label="Prévia do arquivo" className="fixed inset-0 z-50 flex flex-col bg-black/90" onClick={aoFechar}>
      <div className="flex items-center gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-sm text-cinza-claro" onClick={(e) => e.stopPropagation()}>
        <span className="min-w-0 flex-1 truncate">
          {anexo.nome || 'Google Drive'} · {rotuloDe(TIPOS_ANEXO, anexo.tipo)}
        </span>
        <a href={anexo.url!} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-diagnostico">
          <ExternalLink size={14} /> Abrir no Drive
        </a>
        <button onClick={aoFechar} aria-label="Fechar" className="text-diagnostico">
          <X size={22} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-3" onClick={(e) => e.stopPropagation()}>
        <iframe src={previaDrive(id)} title="Prévia do Drive" allow="autoplay; fullscreen" className="h-full max-h-[80dvh] w-full max-w-4xl rounded-lg border-0 bg-funeral" />
      </div>
      <p className="px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-[11px] text-cinza-escuro" onClick={(e) => e.stopPropagation()}>
        Não abriu? O arquivo precisa estar como "Qualquer pessoa com o link" — ou usa "Abrir no Drive".
      </p>
    </div>
  )
}

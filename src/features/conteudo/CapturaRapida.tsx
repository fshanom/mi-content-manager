import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Botao, Campo, GrupoCampo, Modal } from '../../components/ui'
import { FORMATOS, REDES, detectarPlataforma, extrairUrl } from '../../lib/constantes'
import { useSalvarConteudo, useSalvarReferencia } from '../../lib/dados'
import type { FormatoConteudo, Rede } from '../../lib/tipos'
import { IconePlataforma, criarReferencia } from './Referencias'

/** "+": registrar uma ideia em segundos, colando um link. */
export function CapturaRapida({ aberto, aoFechar, inicial }: { aberto: boolean; aoFechar: () => void; inicial?: { url?: string; titulo?: string } }) {
  const [titulo, setTitulo] = useState('')
  const [url, setUrl] = useState('')
  const [formato, setFormato] = useState<FormatoConteudo>('video_curto')
  const [redes, setRedes] = useState<Rede[]>(['instagram', 'tiktok'])
  const [salvando, setSalvando] = useState(false)
  const salvarConteudo = useSalvarConteudo()
  const salvarRef = useSalvarReferencia()
  const navegar = useNavigate()

  useEffect(() => {
    if (aberto) {
      setUrl(inicial?.url ?? '')
      setTitulo(inicial?.titulo ?? '')
      setFormato('video_curto')
      setRedes(['instagram', 'tiktok'])
    }
  }, [aberto, inicial?.url, inicial?.titulo])

  const plataforma = url ? detectarPlataforma(url) : null

  const salvar = async (abrirDepois: boolean) => {
    if (!titulo.trim() && !url.trim()) return
    setSalvando(true)
    try {
      const c = await salvarConteudo.mutateAsync({ titulo: titulo.trim() || 'Ideia sem título', formato, redes, status: 'ideia' })
      if (url.trim()) await criarReferencia(salvarRef.mutateAsync, c.id, url.trim())
      aoFechar()
      if (abrirDepois) navegar(`/conteudo/${c.id}`)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Nova ideia"
      rodape={
        <>
          <Botao variante="fantasma" disabled={salvando} onClick={() => salvar(true)}>
            Salvar e detalhar
          </Botao>
          <Botao disabled={salvando || (!titulo.trim() && !url.trim())} onClick={() => salvar(false)}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </Botao>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          salvar(false)
        }}
        className="flex flex-col gap-4"
      >
        <Campo rotulo="A ideia, em uma linha">
          <input autoFocus placeholder="Ex.: bastidor do ensaio em 15s" value={titulo} onChange={(e) => setTitulo(e.target.value)} className="campo" />
        </Campo>
        <Campo rotulo="Referência">
          <div className="relative">
            <input type="url" inputMode="url" placeholder="Cola o link aqui" value={url} onChange={(e) => setUrl(e.target.value)} className="campo pr-9" />
            {plataforma && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-cinza-claro">
                <IconePlataforma p={plataforma} />
              </span>
            )}
          </div>
        </Campo>
        <GrupoCampo rotulo="Formato (o que é)">
          <div className="flex flex-wrap gap-2">
            {FORMATOS.map((f) => (
              <button
                type="button"
                key={f.id}
                aria-pressed={formato === f.id}
                onClick={() => setFormato(f.id)}
                className={
                  'rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ' +
                  (formato === f.id ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro')
                }
              >
                {f.rotulo}
              </button>
            ))}
          </div>
        </GrupoCampo>
        <GrupoCampo rotulo="Onde vai sair">
          <div className="flex flex-wrap gap-2">
            {REDES.map((r) => {
              const marcada = redes.includes(r.id)
              return (
                <button
                  type="button"
                  key={r.id}
                  aria-pressed={marcada}
                  // pelo menos uma rede fica marcada
                  onClick={() => setRedes((x) => (marcada ? (x.length > 1 ? x.filter((y) => y !== r.id) : x) : [...x, r.id]))}
                  className={
                    'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ' +
                    (marcada ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro')
                  }
                >
                  <IconePlataforma p={r.id} size={12} /> {r.rotulo}
                </button>
              )
            })}
          </div>
        </GrupoCampo>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}

/** Rota /captura: destino do "compartilhar" do Android (share target do PWA). */
export function CapturaPage() {
  const [params] = useSearchParams()
  const navegar = useNavigate()
  const url = params.get('url') || extrairUrl(params.get('text')) || ''
  const titulo = params.get('title') || ''
  return <CapturaRapida aberto aoFechar={() => navegar('/conteudo', { replace: true })} inicial={{ url, titulo }} />
}

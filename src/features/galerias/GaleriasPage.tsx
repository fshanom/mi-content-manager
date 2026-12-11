import { CalendarDays, Plus, Share2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Cabecalho } from '../../components/Layout'
import { TITULOS, TituloMisturado } from '../../components/TituloMisturado'
import { Botao, Campo, Chip, GrupoCampo, Modal, Selecao, Vazio } from '../../components/ui'
import { TIPOS_GALERIA } from '../../lib/constantes'
import { useEncontros, useGalerias, useSalvarGaleria } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { Encontro, Galeria, TipoGaleria } from '../../lib/tipos'
import { MosaicoGaleria } from './componentes'
import { opcoesDeEncontro, rotuloTipoGaleria, useImagensDasReferencias } from './util'

export function GaleriasPage() {
  const { data: galerias = [], isLoading } = useGalerias()
  const { data: encontros = [] } = useEncontros()
  const [criando, setCriando] = useState(false)
  const src = useImagensDasReferencias(galerias.flatMap((g) => g.referencias))

  return (
    <>
      <Cabecalho
        subtitulo="Referências pra ensaio, clipe e gravação"
        titulo={<TituloMisturado {...TITULOS.galerias} className="text-5xl sm:text-6xl" />}
        acoes={
          <Botao onClick={() => setCriando(true)}>
            <Plus size={14} /> Galeria
          </Botao>
        }
      />

      {!isLoading && !galerias.length ? (
        <Vazio>Nenhuma galeria ainda. Cria uma pro próximo ensaio e vai jogando as referências lá.</Vazio>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {galerias.map((g) => (
            <CartaoGaleria key={g.id} g={g} encontro={encontros.find((e) => e.id === g.encontro_id)} src={src} />
          ))}
        </div>
      )}

      <NovaGaleria aberto={criando} aoFechar={() => setCriando(false)} encontros={encontros} />
    </>
  )
}

function CartaoGaleria({ g, encontro, src }: { g: Galeria; encontro?: Encontro; src: ReturnType<typeof useImagensDasReferencias> }) {
  const n = g.referencias.length
  return (
    <Link to={`/galerias/${g.id}`} className="card overflow-hidden transition hover:border-white/25">
      <MosaicoGaleria g={g} src={src} className="aspect-[4/3] w-full" />
      <div className="flex flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Chip>{rotuloTipoGaleria(g.tipo)}</Chip>
          {encontro && (
            <Chip>
              <CalendarDays size={10} /> {fmt(encontro.inicio, 'dd/MM')}
            </Chip>
          )}
          {g.link_publico && (
            <Chip>
              <Share2 size={10} /> compartilhada
            </Chip>
          )}
        </div>
        <h2 className="text-lg font-semibold leading-tight">{g.titulo}</h2>
        <p className="text-xs text-cinza-claro">{n ? `${n} ${n === 1 ? 'referência' : 'referências'}` : 'Vazia ainda'}</p>
      </div>
    </Link>
  )
}

function NovaGaleria({ aberto, aoFechar, encontros }: { aberto: boolean; aoFechar: () => void; encontros: Encontro[] }) {
  const [titulo, setTitulo] = useState('')
  const [tipo, setTipo] = useState<TipoGaleria>('fotos')
  const [encontroId, setEncontroId] = useState('')
  const salvar = useSalvarGaleria()
  const navegar = useNavigate()

  const fechar = () => {
    setTitulo('')
    setTipo('fotos')
    setEncontroId('')
    aoFechar()
  }

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return
    const g = await salvar.mutateAsync({ titulo: titulo.trim(), tipo, encontro_id: encontroId || null })
    fechar()
    navegar(`/galerias/${g.id}`)
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={fechar}
      titulo="Nova galeria"
      rodape={
        <>
          <Botao variante="fantasma" onClick={fechar}>
            Cancelar
          </Botao>
          <Botao form="form-galeria" type="submit" disabled={salvar.isPending || !titulo.trim()}>
            Criar
          </Botao>
        </>
      }
    >
      <form id="form-galeria" onSubmit={enviar} className="flex flex-col gap-4">
        <Campo rotulo="Nome">
          <input autoFocus required className="campo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ensaio de fotos, clipe de “O Que Posso Fazer?”…" />
        </Campo>
        <GrupoCampo rotulo="Pra quê">
          <div className="flex flex-wrap gap-2">
            {TIPOS_GALERIA.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => setTipo(t.id)}
                aria-pressed={tipo === t.id}
                className={
                  tipo === t.id
                    ? 'rounded-full border border-diagnostico bg-diagnostico px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-funeral'
                    : 'rounded-full border border-white/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-cinza-claro'
                }
              >
                {t.rotulo}
              </button>
            ))}
          </div>
        </GrupoCampo>
        <Campo rotulo="Ligada a um encontro (opcional)">
          <Selecao valor={encontroId} aoMudar={setEncontroId} opcoes={opcoesDeEncontro(encontros)} vazio="Nenhum por enquanto" />
        </Campo>
        {salvar.isError && <p className="text-xs text-[#d8a59a]">Não deu pra criar: {salvar.error.message}</p>}
      </form>
    </Modal>
  )
}

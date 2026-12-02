import clsx from 'clsx'
import { ArrowLeft, Check } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Botao, Campo, Selecao, Vazio } from '../../components/ui'
import { PRIORIDADES, STATUS_DEMANDA } from '../../lib/constantes'
import { useDemandas, useEncontros, useExcluirDemanda, useMembros, useSalvarDemanda } from '../../lib/dados'
import { dataLocal, fmt } from '../../lib/datas'
import type { Demanda } from '../../lib/tipos'
import { Ata } from './Ata'

/** Página da demanda: dados editáveis em cima, ata embaixo. `?encontro=<id>` = veio da tela do encontro. */
export function DemandaDetalhePage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const deEncontro = params.get('encontro')
  const navegar = useNavigate()
  const { data: demandas = [], isLoading } = useDemandas()
  const { data: membros = [] } = useMembros()
  const { data: encontros = [] } = useEncontros()
  const salvar = useSalvarDemanda()
  const excluir = useExcluirDemanda()
  const original = demandas.find((d) => d.id === id)
  const [d, setD] = useState<Demanda | null>(null)
  const [salvo, setSalvo] = useState(false)
  const [erroSalvar, setErroSalvar] = useState('')
  const tituloRef = useRef<HTMLTextAreaElement>(null)

  // ajusta a altura do título ao texto (e quando a largura muda)
  useLayoutEffect(() => {
    const el = tituloRef.current
    if (!el) return
    const ajustar = () => {
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`
    }
    ajustar()
    window.addEventListener('resize', ajustar)
    return () => window.removeEventListener('resize', ajustar)
  }, [d?.titulo])

  // Sincroniza o rascunho quando troca de demanda ou quando ela chega do servidor
  useEffect(() => {
    if (original && (!d || d.id !== original.id)) setD(original)
  }, [original, d])

  // Status pode mudar por fora (check no encontro, kanban de outro integrante)
  useEffect(() => {
    if (original && d && d.id === original.id && (original.status !== d.status || original.concluida_em !== d.concluida_em))
      setD((x) => (x ? { ...x, status: original.status, concluida_em: original.concluida_em } : x))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original?.status, original?.concluida_em])

  if (isLoading) return null
  if (!original || !d) return <Vazio>Essa demanda não existe mais.</Vazio>

  const set = <K extends keyof Demanda>(k: K, v: Demanda[K]) => {
    setD({ ...d, [k]: v })
    setSalvo(false)
    setErroSalvar('')
  }

  const guardar = async () => {
    setErroSalvar('')
    try {
      const salvoNoBanco = await salvar.mutateAsync({ id: d.id, ...editaveis(d) })
      setD(salvoNoBanco)
      setSalvo(true)
    } catch (e) {
      setErroSalvar(e instanceof Error ? e.message : String(e))
    }
  }

  const mudou = JSON.stringify(editaveis(d)) !== JSON.stringify(editaveis(original))
  const proximos = encontros.filter((x) => new Date(x.inicio) >= new Date(Date.now() - 86400000) || x.id === d.encontro_id)
  const voltar = deEncontro ? { para: `/agenda/${deEncontro}`, rotulo: 'Encontro' } : { para: '/demandas', rotulo: 'Demandas' }

  return (
    <>
      <Link to={voltar.para} className="rotulo mb-6 inline-flex items-center gap-1 hover:!text-diagnostico">
        <ArrowLeft size={14} /> {voltar.rotulo}
      </Link>

      {/* textarea que cresce com o texto: título de demanda costuma ser longo */}
      <textarea
        ref={tituloRef}
        rows={1}
        value={d.titulo}
        onChange={(e) => set('titulo', e.target.value.replace(/\n/g, ' '))}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        className="mb-6 w-full resize-none overflow-hidden bg-transparent text-3xl font-bold leading-tight focus:outline-none sm:text-4xl"
        aria-label="Título"
      />

      <div className="-mx-4 mb-2 flex items-center gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {STATUS_DEMANDA.map((s) => (
          <button
            key={s.id}
            onClick={() => set('status', s.id)}
            className={clsx(
              'shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition',
              d.status === s.id ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro hover:text-diagnostico',
            )}
          >
            {s.rotulo}
          </button>
        ))}
      </div>
      <p className="mb-8 min-h-4 text-xs text-cinza-claro">
        {original.status === 'feita' && original.concluida_em && `Feita em ${fmt(dataLocal(original.concluida_em), 'dd/MM')}`}
      </p>

      {/* Celular: descrição → campos/salvar → ata. Desktop: descrição e ata à esquerda, campos à direita. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="lg:col-start-1 lg:row-start-1">
          <Campo rotulo="O que é">
            <textarea
              rows={4}
              value={d.descricao ?? ''}
              onChange={(e) => set('descricao', e.target.value)}
              placeholder="Explica a demanda em poucas linhas."
              className="campo leading-relaxed"
            />
          </Campo>
        </div>

        <aside className="flex flex-col gap-4 self-start lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="card flex flex-col gap-4 p-4">
            <Campo rotulo="Prioridade">
              <Selecao valor={d.prioridade} aoMudar={(v) => v && set('prioridade', v)} opcoes={PRIORIDADES} />
            </Campo>
            <Campo rotulo="Quem faz">
              <Selecao valor={d.responsavel_id ?? ''} aoMudar={(v) => set('responsavel_id', v || null)} opcoes={membros.map((m) => ({ id: m.id, rotulo: m.apelido || m.nome }))} vazio="Ninguém ainda" />
            </Campo>
            <Campo rotulo="Prazo">
              <input type="date" value={d.prazo ?? ''} onChange={(e) => set('prazo', e.target.value || null)} className="campo" />
            </Campo>
            <Campo rotulo="Ligada a um encontro">
              <Selecao
                valor={d.encontro_id ?? ''}
                aoMudar={(v) => set('encontro_id', v || null)}
                opcoes={proximos.map((x) => ({ id: x.id, rotulo: `${fmt(x.inicio, 'dd/MM')} · ${x.titulo}` }))}
                vazio="Nenhum"
              />
            </Campo>
            {d.encontro_id && (
              <Link to={`/agenda/${d.encontro_id}`} className="-mt-2 text-xs text-cinza-claro underline-offset-2 hover:underline">
                Ver o encontro →
              </Link>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Botao
              variante="perigo"
              onClick={async () => {
                if (confirm('Excluir essa demanda e a ata dela?')) {
                  await excluir.mutateAsync(d.id)
                  navegar(voltar.para)
                }
              }}
            >
              Excluir
            </Botao>
            <span role="status" aria-live="polite" className="ml-auto flex items-center gap-1.5 text-xs">
              {erroSalvar ? (
                <span className="text-[#d8a59a]">Não deu pra salvar: {erroSalvar}</span>
              ) : salvar.isPending ? (
                <span className="text-cinza-claro">Salvando…</span>
              ) : mudou ? (
                <span className="text-cinza-claro">Alterações não salvas</span>
              ) : salvo ? (
                <span className="flex items-center gap-1 text-diagnostico">
                  <Check size={14} /> Salvo
                </span>
              ) : null}
            </span>
            <Botao onClick={guardar} disabled={!mudou || salvar.isPending}>
              {salvar.isPending ? 'Salvando…' : 'Salvar'}
            </Botao>
          </div>
        </aside>

        <div className="lg:col-start-1 lg:row-start-2">
          <Ata demandaId={d.id} encontroInicial={deEncontro} />
        </div>
      </div>
    </>
  )
}

/** Campos editáveis nesta tela, normalizados como vão para o banco. */
function editaveis(d: Demanda) {
  return {
    titulo: d.titulo.trim() || 'Demanda sem título',
    descricao: d.descricao || null,
    status: d.status,
    prioridade: d.prioridade,
    responsavel_id: d.responsavel_id || null,
    prazo: d.prazo || null,
    encontro_id: d.encontro_id || null,
  }
}

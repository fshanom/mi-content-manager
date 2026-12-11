import clsx from 'clsx'
import { ArrowLeft, Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Botao, Campo, Selecao, Vazio } from '../../components/ui'
import { FORMATOS, STATUS_CONTEUDO, TIPOS_ENCONTRO } from '../../lib/constantes'
import { useAnalises, useConteudos, useEncontros, useExcluirConteudo, useMembros, useSalvarConteudo } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { Conteudo } from '../../lib/tipos'
import { useAlturaAutomatica } from '../../lib/useAlturaAutomatica'
import { CampoRoteiro, Material } from './Material'
import { SugestoesAgente } from './Analise'
import { CheckRoteiroPronto } from './CheckRoteiroPronto'
import { ComoGravar } from './ComoGravar'
import { ComoExportar } from './ComoExportar'
import { PublicacoesConteudo } from './Publicacoes'
import { EditorReferencias } from './Referencias'
import { GaleriasLigadas } from '../galerias/componentes'

export function ConteudoDetalhePage() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { data: conteudos = [], isLoading } = useConteudos()
  const { data: membros = [] } = useMembros()
  const { data: encontros = [] } = useEncontros()
  const { data: analises } = useAnalises()
  const salvar = useSalvarConteudo()
  const excluir = useExcluirConteudo()
  const original = conteudos.find((c) => c.id === id)
  const [c, setC] = useState<Conteudo | null>(null)
  const [salvo, setSalvo] = useState(false)
  const [erroSalvar, setErroSalvar] = useState('')
  const tituloRef = useRef<HTMLTextAreaElement>(null)

  useAlturaAutomatica(tituloRef, c?.titulo)

  // Sincroniza o rascunho quando troca de conteúdo ou quando ele chega do servidor
  useEffect(() => {
    if (original && (!c || c.id !== original.id)) setC(original)
  }, [original, c])

  // Mudanças por fora (o agente preencheu o roteiro, alguém marcou como gravado no encontro, outro
  // integrante editou): o rascunho adota os campos que a pessoa não mexeu aqui. Sem isso, o próximo
  // "Salvar" gravava o rascunho antigo por cima.
  const anterior = useRef(original)
  useEffect(() => {
    const antes = anterior.current
    anterior.current = original
    if (!original || !antes || antes.id !== original.id) return
    setC((x) => {
      if (!x || x.id !== original.id) return x
      let novo = x
      for (const k of CAMPOS_DO_RASCUNHO) {
        const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
        if (!igual(original[k], antes[k]) && igual(x[k], antes[k])) novo = { ...novo, [k]: original[k] }
      }
      return novo
    })
  }, [original])

  if (isLoading) return null
  if (!original || !c) return <Vazio>Esse conteúdo não existe mais.</Vazio>

  const set = <K extends keyof Conteudo>(k: K, v: Conteudo[K]) => {
    setC({ ...c, [k]: v })
    setSalvo(false)
    setErroSalvar('')
  }

  // qualquer encontro da banda pode ser usado pra gravar
  const gravacoes = encontros.filter((e) => new Date(e.inicio) >= new Date(Date.now() - 86400000) || e.id === c.encontro_id)

  const guardar = async () => {
    setErroSalvar('')
    try {
      const salvoNoBanco = await salvar.mutateAsync({ id: c.id, ...editaveis(c) })
      // O banco pode ajustar campos (título aparado, status via trigger): o rascunho passa a ser o que foi salvo.
      setC({ ...salvoNoBanco, referencias: original.referencias, publicacoes: original.publicacoes })
      setSalvo(true)
    } catch (e) {
      setErroSalvar(e instanceof Error ? e.message : String(e))
    }
  }

  // "Aplicar" do agente: entra no rascunho e já salva (junto com o que estiver por salvar)
  const aplicarSugestao = async (campos: Partial<Conteudo>) => {
    const novo = { ...c, ...campos }
    setC(novo)
    const salvoNoBanco = await salvar.mutateAsync({ id: c.id, ...editaveis(novo), ...campos })
    setC({ ...salvoNoBanco, referencias: original.referencias, publicacoes: original.publicacoes })
    setSalvo(true)
  }

  // Compara só o que dá pra editar nesta tela (updated_at e afins mudam a cada salvamento).
  const mudou = JSON.stringify(editaveis(c)) !== JSON.stringify(editaveis(original))

  return (
    <>
      <Link to="/conteudo" className="rotulo mb-6 inline-flex items-center gap-1 hover:!text-diagnostico">
        <ArrowLeft size={14} /> Conteúdo
      </Link>

      {/* textarea que cresce com o texto: título longo não fica cortado no celular */}
      <textarea
        ref={tituloRef}
        rows={1}
        value={c.titulo}
        onChange={(e) => set('titulo', e.target.value.replace(/\n/g, ' '))}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        className="mb-6 w-full resize-none overflow-hidden bg-transparent text-3xl font-bold leading-tight focus:outline-none sm:text-4xl"
        aria-label="Título"
      />

      {/* Pipeline de status */}
      <div className="-mx-4 mb-8 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {STATUS_CONTEUDO.map((s) => (
          <button
            key={s.id}
            onClick={() => set('status', s.id)}
            className={clsx(
              'shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition',
              c.status === s.id ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro hover:text-diagnostico',
            )}
          >
            {s.rotulo}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-8">
          {analises && <SugestoesAgente conteudo={original} analise={analises.get(original.id) ?? null} aoAplicar={aplicarSugestao} />}
          {/* fora de <label>: tem botão (Imagem) dentro */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rotulo">Roteiro / descrição</span>
              <CheckRoteiroPronto conteudo={original} quem={membros.find((m) => m.id === original.roteiro_pronto_por)?.apelido} />
            </div>
            <CampoRoteiro conteudoId={c.id} valor={c.descricao ?? ''} aoMudar={(v) => set('descricao', v)} />
          </div>
          <Material conteudoId={c.id} />
          <section>
            <h2 className="rotulo mb-3">Referências</h2>
            <EditorReferencias conteudoId={c.id} refs={original.referencias ?? []} />
          </section>
          <GaleriasLigadas conteudoId={c.id} titulo="Galeria de referências" />
        </div>

        <aside className="flex flex-col gap-4">
          <div className="card flex flex-col gap-4 p-4">
            <Campo rotulo="Formato (o que é)">
              <Selecao valor={c.formato} aoMudar={(v) => v && set('formato', v)} opcoes={FORMATOS} />
            </Campo>
            <Campo rotulo="Quem puxa">
              <Selecao valor={c.responsavel_id ?? ''} aoMudar={(v) => set('responsavel_id', v || null)} opcoes={membros.map((m) => ({ id: m.id, rotulo: m.apelido || m.nome }))} vazio="Ninguém ainda" />
            </Campo>
            <Campo rotulo="Gravar em">
              <Selecao
                valor={c.encontro_id ?? ''}
                aoMudar={(v) => set('encontro_id', v || null)}
                opcoes={gravacoes.map((e) => ({ id: e.id, rotulo: `${fmt(e.inicio, 'dd/MM · EEE')} · ${TIPOS_ENCONTRO[e.tipo].rotulo} · ${e.titulo}` }))}
                vazio={gravacoes.length ? 'Sem data ainda' : 'Nenhum encontro marcado'}
              />
            </Campo>
            {c.encontro_id && (
              <Link to={`/agenda/${c.encontro_id}`} className="-mt-2 text-xs text-cinza-claro underline-offset-2 hover:underline">
                Ver roteiro do dia →
              </Link>
            )}
          </div>

          <div className="card flex flex-col gap-3 p-4">
            <h2 className="rotulo">Como gravar</h2>
            <ComoGravar conteudo={original} />
          </div>

          <section className="card flex flex-col gap-3 p-4">
            <h2 className="rotulo">Onde e quando sai</h2>
            <PublicacoesConteudo conteudo={original} />
          </section>

          <ComoExportar conteudo={original} />

          <div className="flex items-center gap-2">
            <Botao
              variante="perigo"
              onClick={async () => {
                if (confirm('Excluir esse conteúdo e as referências?')) {
                  await excluir.mutateAsync(c.id)
                  navegar('/conteudo')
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
      </div>
    </>
  )
}

/** Campos que esta tela segura num rascunho até o "Salvar" (os outros salvam na hora). */
const CAMPOS_DO_RASCUNHO = ['titulo', 'descricao', 'formato', 'status', 'responsavel_id', 'encontro_id'] as const

/** Campos editáveis nesta tela, normalizados como vão para o banco. */
function editaveis(c: Conteudo) {
  return {
    titulo: c.titulo.trim() || 'Ideia sem título',
    descricao: c.descricao || null,
    formato: c.formato,
    status: c.status,
    responsavel_id: c.responsavel_id || null,
    encontro_id: c.encontro_id || null,
  }
}

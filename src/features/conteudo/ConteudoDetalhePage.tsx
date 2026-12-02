import clsx from 'clsx'
import { ArrowLeft, Check, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Botao, Campo, GrupoCampo, Selecao, Vazio } from '../../components/ui'
import { FORMATOS, REDES, STATUS_CONTEUDO } from '../../lib/constantes'
import { useConteudos, useEncontros, useExcluirConteudo, useMembros, useSalvarConteudo } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { Conteudo, Rede } from '../../lib/tipos'
import { EditorReferencias, IconePlataforma } from './Referencias'

export function ConteudoDetalhePage() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { data: conteudos = [], isLoading } = useConteudos()
  const { data: membros = [] } = useMembros()
  const { data: encontros = [] } = useEncontros()
  const salvar = useSalvarConteudo()
  const excluir = useExcluirConteudo()
  const original = conteudos.find((c) => c.id === id)
  const [c, setC] = useState<Conteudo | null>(null)
  const [salvo, setSalvo] = useState(false)
  const [erroSalvar, setErroSalvar] = useState('')

  // Sincroniza o rascunho quando troca de conteúdo ou quando ele chega do servidor
  useEffect(() => {
    if (original && (!c || c.id !== original.id)) setC(original)
  }, [original, c])

  // Status pode mudar por fora (ex.: marcado como gravado no roteiro)
  useEffect(() => {
    if (original && c && c.id === original.id && original.status !== c.status) setC((x) => (x ? { ...x, status: original.status, encontro_id: original.encontro_id } : x))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original?.status, original?.encontro_id])

  if (isLoading) return null
  if (!original || !c) return <Vazio>Esse conteúdo não existe mais.</Vazio>

  const set = <K extends keyof Conteudo>(k: K, v: Conteudo[K]) => {
    setC({ ...c, [k]: v })
    setSalvo(false)
    setErroSalvar('')
  }
  // pelo menos uma rede fica marcada
  const alternarRede = (r: Rede) => set('redes', c.redes.includes(r) ? (c.redes.length > 1 ? c.redes.filter((x) => x !== r) : c.redes) : [...c.redes, r])

  const gravacoes = encontros.filter((e) => e.tipo === 'gravacao' && (new Date(e.inicio) >= new Date(Date.now() - 86400000) || e.id === c.encontro_id))

  const guardar = async () => {
    setErroSalvar('')
    try {
      const salvoNoBanco = await salvar.mutateAsync({ id: c.id, ...editaveis(c) })
      // O banco pode ajustar campos (título aparado, status via trigger): o rascunho passa a ser o que foi salvo.
      setC({ ...salvoNoBanco, referencias: original.referencias })
      setSalvo(true)
    } catch (e) {
      setErroSalvar(e instanceof Error ? e.message : String(e))
    }
  }

  // Compara só o que dá pra editar nesta tela (updated_at e afins mudam a cada salvamento).
  const mudou = JSON.stringify(editaveis(c)) !== JSON.stringify(editaveis(original))

  return (
    <>
      <Link to="/conteudo" className="rotulo mb-6 inline-flex items-center gap-1 hover:!text-diagnostico">
        <ArrowLeft size={14} /> Conteúdo
      </Link>

      <input
        value={c.titulo}
        onChange={(e) => set('titulo', e.target.value)}
        className="mb-6 w-full bg-transparent text-3xl font-bold leading-tight focus:outline-none sm:text-4xl"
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

      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-8">
          <Campo rotulo="Roteiro / descrição">
            <textarea
              rows={8}
              value={c.descricao ?? ''}
              onChange={(e) => set('descricao', e.target.value)}
              placeholder="Como vai ser? Falas, takes, trilha, legenda…"
              className="campo leading-relaxed"
            />
          </Campo>
          <section>
            <h2 className="rotulo mb-3">Referências</h2>
            <EditorReferencias conteudoId={c.id} refs={original.referencias ?? []} />
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          <div className="card flex flex-col gap-4 p-4">
            <Campo rotulo="Formato (o que é)">
              <Selecao valor={c.formato} aoMudar={(v) => v && set('formato', v)} opcoes={FORMATOS} />
            </Campo>
            <GrupoCampo rotulo="Onde vai sair">
              <div className="flex gap-2">
                {REDES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => alternarRede(r.id)}
                    className={clsx(
                      'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em]',
                      c.redes.includes(r.id) ? 'border-diagnostico text-diagnostico' : 'border-white/10 text-cinza-escuro',
                    )}
                  >
                    <IconePlataforma p={r.id} size={12} /> {r.rotulo}
                  </button>
                ))}
              </div>
            </GrupoCampo>
            <Campo rotulo="Quem puxa">
              <Selecao valor={c.responsavel_id ?? ''} aoMudar={(v) => set('responsavel_id', v || null)} opcoes={membros.map((m) => ({ id: m.id, rotulo: m.apelido || m.nome }))} vazio="Ninguém ainda" />
            </Campo>
            <Campo rotulo="Dia de gravação">
              <Selecao
                valor={c.encontro_id ?? ''}
                aoMudar={(v) => set('encontro_id', v || null)}
                opcoes={gravacoes.map((e) => ({ id: e.id, rotulo: `${fmt(e.inicio, "dd/MM · EEE")} · ${e.titulo}` }))}
                vazio={gravacoes.length ? 'Sem data ainda' : 'Nenhuma gravação marcada'}
              />
            </Campo>
            {c.encontro_id && (
              <Link to={`/agenda/${c.encontro_id}`} className="-mt-2 text-xs text-cinza-claro underline-offset-2 hover:underline">
                Ver roteiro do dia →
              </Link>
            )}
            <Campo rotulo="Publicar em">
              <input type="date" value={c.data_publicacao ?? ''} onChange={(e) => set('data_publicacao', e.target.value || null)} className="campo" />
            </Campo>
            <Campo rotulo="Link publicado">
              <div className="flex gap-2">
                <input type="url" value={c.link_publicado ?? ''} onChange={(e) => set('link_publicado', e.target.value || null)} className="campo" placeholder="https://" />
                {c.link_publicado && (
                  <a href={c.link_publicado} target="_blank" rel="noreferrer" className="flex items-center text-cinza-claro hover:text-diagnostico" aria-label="Abrir">
                    <ExternalLink size={16} />
                  </a>
                )}
              </div>
            </Campo>
          </div>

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

/** Campos editáveis nesta tela, normalizados como vão para o banco. */
function editaveis(c: Conteudo) {
  return {
    titulo: c.titulo.trim() || 'Ideia sem título',
    descricao: c.descricao || null,
    formato: c.formato,
    redes: [...c.redes].sort(),
    status: c.status,
    responsavel_id: c.responsavel_id || null,
    encontro_id: c.encontro_id || null,
    data_publicacao: c.data_publicacao || null,
    link_publicado: c.link_publicado || null,
  }
}

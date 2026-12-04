import clsx from 'clsx'
import { Clapperboard, Paperclip, Plus, SlidersHorizontal, Sparkles } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cabecalho } from '../../components/Layout'
import { Kanban } from '../../components/kanban/Kanban'
import { TITULOS, TituloMisturado } from '../../components/TituloMisturado'
import { Alternador, Avatar, Botao, Chip, Selecao, Vazio } from '../../components/ui'
import { FORMATOS, REDES, SITUACOES, STATUS_CONTEUDO, rotuloDe } from '../../lib/constantes'
import { useAnalises, useConteudos, useEncontros, useMembros, usePedirAnalise, useResumoAnexos, useSalvarConteudo } from '../../lib/dados'
import { dataLocal, fmt } from '../../lib/datas'
import { proximaData } from '../../lib/publicacoes'
import type { Analise, Conteudo, Encontro, FormatoConteudo, Membro, Rede, Situacao, StatusConteudo } from '../../lib/tipos'
import { CapturaRapida } from './CapturaRapida'
import { Ritmo } from './Ritmo'
import { IconePlataforma, MiniaturasReferencias } from './Referencias'
import { TagRoteiro } from './TagRoteiro'
import { TagsGravacao } from './ComoGravar'
import { TagAnalise } from './Analise'

type Visao = 'kanban' | 'lista' | 'cronograma'
const COLUNAS = STATUS_CONTEUDO.filter((s) => s.id !== 'descartada')
// o calendário é pesado: só carrega quando abre o Cronograma
const Cronograma = lazy(() => import('./Cronograma'))

export function ConteudoPage() {
  const { data: conteudos = [], isLoading } = useConteudos()
  const { data: membros = [] } = useMembros()
  const { data: encontros = [] } = useEncontros()
  const salvar = useSalvarConteudo()
  const { data: resumoAnexos } = useResumoAnexos()
  const { data: analises } = useAnalises()
  const pedirAnalise = usePedirAnalise()
  // em andamento e nunca analisadas (as antigas, de antes do agente, ou as escritas à mão)
  const semAnalise = analises ? conteudos.filter((c) => c.status !== 'publicada' && c.status !== 'descartada' && !analises.has(c.id)).length : 0
  const analisarPendentes = async () => {
    if (!confirm(`Pedir pro agente analisar ${semAnalise} ideia(s) que ele ainda não viu? Vão entrando aos poucos.`)) return
    try {
      await pedirAnalise.mutateAsync({ pendentes: true })
    } catch (e) {
      alert(`Não deu pra pedir a análise: ${e instanceof Error ? e.message : e}`)
    }
  }
  const navegar = useNavigate()
  const [capturando, setCapturando] = useState(false)
  const [visao, setVisao] = useState<Visao>(() => (localStorage.getItem('visao-conteudo') as Visao) || 'kanban')
  const [filtro, setFiltro] = useState<{ formato: FormatoConteudo | ''; rede: Rede | ''; status: StatusConteudo | ''; resp: string; busca: string; roteiro: 'pronto' | 'a_fazer' | ''; filmagem: 'apoio' | 'tripe' | ''; onde: Situacao | '' }>({
    roteiro: '',
    filmagem: '',
    onde: '',
    formato: '',
    rede: '',
    status: '',
    resp: '',
    busca: '',
  })

  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const filtrosAtivos = [filtro.formato, filtro.rede, filtro.resp, filtro.roteiro, filtro.filmagem, filtro.onde, visao === 'lista' ? filtro.status : ''].filter(Boolean).length

  const mudarVisao = (v: Visao) => {
    setVisao(v)
    localStorage.setItem('visao-conteudo', v)
  }

  const filtrados = useMemo(
    () =>
      conteudos.filter(
        (c) =>
          (!filtro.formato || c.formato === filtro.formato) &&
          (!filtro.rede || c.redes.includes(filtro.rede)) &&
          (!filtro.status || c.status === filtro.status) &&
          (!filtro.resp || c.responsavel_id === filtro.resp) &&
          (!filtro.roteiro || (filtro.roteiro === 'pronto') === c.roteiro_pronto) &&
          (!filtro.filmagem || (filtro.filmagem === 'apoio') === c.precisa_apoio) &&
          (!filtro.onde || c.situacoes.includes(filtro.onde)) &&
          (!filtro.busca || `${c.titulo} ${c.descricao ?? ''}`.toLowerCase().includes(filtro.busca.toLowerCase())),
      ),
    [conteudos, filtro],
  )

  const membro = (id: string | null) => membros.find((m) => m.id === id)
  const encontro = (id: string | null) => encontros.find((e) => e.id === id)

  return (
    <>
      <Cabecalho
        subtitulo="Ideias, gravações e publicações"
        titulo={<TituloMisturado {...TITULOS.conteudo} className="text-5xl sm:text-6xl" />}
        acoes={
          <>
            <Alternador opcoes={[{ id: 'kanban', rotulo: 'Pipeline' }, { id: 'lista', rotulo: 'Lista' }, { id: 'cronograma', rotulo: 'Cronograma' }]} valor={visao} aoMudar={mudarVisao} />
            <Botao onClick={() => setCapturando(true)}>
              <Plus size={14} /> Ideia
            </Botao>
          </>
        }
      />

      {visao === 'cronograma' && <Ritmo conteudos={conteudos} />}

      <div className="mb-5 flex flex-wrap gap-2">
        <input placeholder="Buscar…" value={filtro.busca} onChange={(e) => setFiltro({ ...filtro, busca: e.target.value })} className="campo min-w-0 flex-1 sm:!w-44 sm:flex-none" />
        {/* celular: os seletores ficam atrás de "Filtros" (eram 6–7 caixas empilhadas antes do board) */}
        <Botao variante="secundario" className="sm:hidden" aria-expanded={filtrosAbertos} onClick={() => setFiltrosAbertos(!filtrosAbertos)}>
          <SlidersHorizontal size={14} /> Filtros{filtrosAtivos ? ` · ${filtrosAtivos}` : ''}
        </Botao>
        <div className={clsx('flex-wrap gap-2 sm:flex', filtrosAbertos ? 'flex w-full' : 'hidden')}>
          <Selecao className="!w-auto" valor={filtro.formato} aoMudar={(v) => setFiltro({ ...filtro, formato: v })} opcoes={FORMATOS} vazio="Todo formato" />
          <Selecao className="!w-auto" valor={filtro.rede} aoMudar={(v) => setFiltro({ ...filtro, rede: v })} opcoes={REDES} vazio="Toda rede" />
          <Selecao className="!w-auto" valor={filtro.resp} aoMudar={(v) => setFiltro({ ...filtro, resp: v })} opcoes={membros.map((m) => ({ id: m.id, rotulo: m.apelido || m.nome }))} vazio="Todo mundo" />
          <Selecao
            className="!w-auto"
            valor={filtro.roteiro}
            aoMudar={(v) => setFiltro({ ...filtro, roteiro: v })}
            opcoes={[
              { id: 'pronto', rotulo: 'Roteiro pronto' },
              { id: 'a_fazer', rotulo: 'Roteiro a fazer' },
            ]}
            vazio="Todo roteiro"
          />
          <Selecao
            className="!w-auto"
            valor={filtro.filmagem}
            aoMudar={(v) => setFiltro({ ...filtro, filmagem: v })}
            opcoes={[
              { id: 'apoio', rotulo: '🎥 Precisa de apoio' },
              { id: 'tripe', rotulo: 'Dá no tripé' },
            ]}
            vazio="Toda filmagem"
          />
          <Selecao className="!w-auto" valor={filtro.onde} aoMudar={(v) => setFiltro({ ...filtro, onde: v })} opcoes={SITUACOES} vazio="Grava em qualquer lugar" />
          {visao === 'lista' && <Selecao className="!w-auto" valor={filtro.status} aoMudar={(v) => setFiltro({ ...filtro, status: v })} opcoes={STATUS_CONTEUDO} vazio="Qualquer status" />}
          {filtrosAtivos > 0 && (
            <Botao variante="fantasma" onClick={() => setFiltro({ ...filtro, formato: '', rede: '', resp: '', roteiro: '', filmagem: '', onde: '', status: '' })}>
              Limpar
            </Botao>
          )}
          {semAnalise > 0 && (
            <Botao variante="fantasma" className="sm:ml-auto" disabled={pedirAnalise.isPending} onClick={analisarPendentes}>
              <Sparkles size={13} /> Analisar pendentes ({semAnalise})
            </Botao>
          )}
        </div>
      </div>

      {isLoading ? null : visao === 'cronograma' ? (
        <Suspense fallback={null}>
          <Cronograma conteudos={filtrados} todos={conteudos} encontros={encontros} rede={filtro.rede} />
        </Suspense>
      ) : visao === 'kanban' ? (
        <Kanban
          colunas={COLUNAS}
          itens={filtrados}
          colunaDe={(c) => c.status}
          aoMover={(id, status, ordem) => salvar.mutate({ id, status, ordem })}
          renderCard={(c) => <CardConteudo c={c} membro={membro(c.responsavel_id)} encontro={encontro(c.encontro_id)} anexos={resumoAnexos?.get(c.id)} analise={analises ? (analises.get(c.id) ?? null) : undefined} aoAbrir={() => navegar(`/conteudo/${c.id}`)} />}
        />
      ) : (
        <ListaConteudos conteudos={filtrados} membro={membro} encontro={encontro} aoAbrir={(c) => navegar(`/conteudo/${c.id}`)} />
      )}

      <CapturaRapida aberto={capturando} aoFechar={() => setCapturando(false)} />
    </>
  )
}

export function CardConteudo({
  c,
  membro,
  encontro,
  anexos,
  analise,
  aoAbrir,
}: {
  c: Conteudo
  membro?: Membro
  encontro?: Encontro
  anexos?: { total: number; final: boolean }
  /** undefined = não mostrar nada sobre o agente (ainda carregando ou fora do board) */
  analise?: Analise | null
  aoAbrir: () => void
}) {
  return (
    <article onClick={aoAbrir} className="card cursor-pointer p-3 transition hover:border-white/15">
      <div className="flex gap-3">
        <p className="min-w-0 flex-1 text-sm leading-snug">{c.titulo}</p>
        <MiniaturasReferencias refs={c.referencias ?? []} max={2} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Chip>{rotuloDe(FORMATOS, c.formato)}</Chip>
        {c.redes.map((r) => (
          <span key={r} className="text-cinza-escuro">
            <IconePlataforma p={r} size={12} />
          </span>
        ))}
        {encontro && (
          <Chip className="!border-anedonia/60 !text-diagnostico">
            <Clapperboard size={10} /> {fmt(encontro.inicio, 'dd/MM')}
          </Chip>
        )}
        {proximaData(c) && <Chip>↗ {fmt(dataLocal(proximaData(c)!), 'dd/MM')}</Chip>}
        <TagRoteiro c={c} />
        <TagsGravacao c={c} />
        {analise !== undefined && <TagAnalise c={c} analise={analise} />}
        {anexos?.final && <Chip className="!border-diagnostico/50 !text-diagnostico">Final</Chip>}
        {anexos && anexos.total > 0 && (
          <span className="flex items-center gap-0.5 text-[11px] text-cinza-escuro" title={`${anexos.total} anexo(s)`}>
            <Paperclip size={11} /> {anexos.total}
          </span>
        )}
        <span className="ml-auto">
          <Avatar membro={membro} />
        </span>
      </div>
    </article>
  )
}

function ListaConteudos({
  conteudos,
  membro,
  encontro,
  aoAbrir,
}: {
  conteudos: Conteudo[]
  membro: (id: string | null) => Membro | undefined
  encontro: (id: string | null) => Encontro | undefined
  aoAbrir: (c: Conteudo) => void
}) {
  if (!conteudos.length) return <Vazio>Nenhuma ideia ainda. Cola um link aí.</Vazio>
  const peso = Object.fromEntries(STATUS_CONTEUDO.map((s, i) => [s.id, i]))
  const ordenados = [...conteudos].sort((a, b) => peso[a.status] - peso[b.status] || b.created_at.localeCompare(a.created_at))
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[900px] text-sm">
        <thead className="border-b border-white/5">
          <tr>
            {['Conteúdo', 'Status', 'Roteiro', '🎥', 'Onde', 'Formato', 'Redes', 'Gravação', 'Publicação', 'Quem'].map((h) => (
              <th key={h} className="rotulo px-3 py-2 text-left">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ordenados.map((c) => {
            const e = encontro(c.encontro_id)
            const m = membro(c.responsavel_id)
            return (
              <tr key={c.id} onClick={() => aoAbrir(c)} className={clsx('cursor-pointer border-b border-white/5 last:border-0 hover:bg-white/[0.03]', c.status === 'descartada' && 'opacity-50')}>
                <td className="px-3 py-3">
                  <span className="flex items-center gap-3">
                    <MiniaturasReferencias refs={c.referencias ?? []} max={1} />
                    {c.titulo}
                  </span>
                </td>
                <td className="px-3 py-3"><Chip>{rotuloDe(STATUS_CONTEUDO, c.status)}</Chip></td>
                <td className={clsx('px-3 py-3', c.roteiro_pronto ? 'text-diagnostico' : 'text-cinza-escuro')} aria-label={c.roteiro_pronto ? 'roteiro pronto' : 'roteiro a fazer'}>
                  {c.roteiro_pronto ? '✓' : '—'}
                </td>
                <td className="px-3 py-3" aria-label={c.precisa_apoio ? 'precisa de apoio' : 'dá no tripé'}>
                  {c.precisa_apoio ? '🎥' : <span className="text-cinza-escuro">—</span>}
                </td>
                <td className="px-3 py-3 text-xs text-cinza-claro">{SITUACOES.filter((s) => c.situacoes.includes(s.id)).map((s) => s.rotulo).join(', ') || '—'}</td>
                <td className="px-3 py-3 text-cinza-claro">{rotuloDe(FORMATOS, c.formato)}</td>
                <td className="px-3 py-3">
                  <span className="flex gap-1.5 text-cinza-claro">{c.redes.map((r) => <IconePlataforma key={r} p={r} />)}</span>
                </td>
                <td className="px-3 py-3 text-cinza-claro">{e ? fmt(e.inicio, 'dd/MM') : '—'}</td>
                <td className="px-3 py-3 text-cinza-claro">{proximaData(c) ? fmt(dataLocal(proximaData(c)!), 'dd/MM') : '—'}</td>
                <td className="px-3 py-3"><Avatar membro={m} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar, Botao, Selecao, Vazio } from '../../components/ui'
import { TIPOS_ENCONTRO } from '../../lib/constantes'
import { useEncontros, useEuMembro, useExcluirNota, useNotas, useSalvarNota } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { DemandaNota, Encontro, Membro } from '../../lib/tipos'

const rotuloEncontro = (e: Encontro) => `${TIPOS_ENCONTRO[e.tipo].rotulo} ${fmt(e.inicio, 'dd/MM')}`

/** Ata da demanda: o que a gente foi falando, em ordem, com quem escreveu e em qual encontro. */
export function Ata({ demandaId, encontroInicial }: { demandaId: string; encontroInicial?: string | null }) {
  const { data: notas = [], isLoading } = useNotas(demandaId)
  const { data: encontros = [] } = useEncontros()
  const { eu, membros } = useEuMembro()
  const salvar = useSalvarNota()
  const excluir = useExcluirNota()

  // Encontros que fazem sentido citar: dos últimos 30 dias até a próxima semana (e o que veio da tela do encontro).
  const agora = Date.now()
  const citaveis = encontros
    .filter((e) => {
      const t = new Date(e.inicio).getTime()
      return (t > agora - 30 * 86400000 && t < agora + 7 * 86400000) || e.id === encontroInicial
    })
    .reverse()
  const deHoje = encontros.find((e) => fmt(e.inicio, 'yyyy-MM-dd') === fmt(new Date(), 'yyyy-MM-dd'))

  const [texto, setTexto] = useState('')
  const [encontroId, setEncontroId] = useState<string>(encontroInicial ?? deHoje?.id ?? '')
  const [erro, setErro] = useState('')

  const enviar = async () => {
    if (!texto.trim()) return
    setErro('')
    try {
      await salvar.mutateAsync({ demanda_id: demandaId, texto: texto.trim(), encontro_id: encontroId || null })
      setTexto('')
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="rotulo">Ata</h2>

      {isLoading ? null : notas.length ? (
        <ol className="flex flex-col gap-2">
          {notas.map((n) => (
            <ItemAta
              key={n.id}
              nota={n}
              autor={membros.find((m) => m.id === n.criado_por)}
              encontro={encontros.find((e) => e.id === n.encontro_id)}
              minha={!!eu && n.criado_por === eu.id}
              aoSalvar={(t) => salvar.mutateAsync({ id: n.id, demanda_id: demandaId, texto: t })}
              aoExcluir={() => confirm('Apagar essa anotação?') && excluir.mutate(n)}
            />
          ))}
        </ol>
      ) : (
        <Vazio>Nada anotado ainda. O que ficou combinado?</Vazio>
      )}

      <div className="card flex flex-col gap-3 p-3">
        <textarea
          rows={3}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && enviar()}
          placeholder="Escreve o que ficou combinado…"
          aria-label="Nova anotação"
          className="campo leading-relaxed"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Selecao
            className="!w-auto min-w-0 flex-1"
            valor={encontroId}
            aoMudar={setEncontroId}
            opcoes={citaveis.map((e) => ({ id: e.id, rotulo: `Falado em: ${rotuloEncontro(e)} · ${e.titulo}` }))}
            vazio="Não foi num encontro"
          />
          <Botao onClick={enviar} disabled={!texto.trim() || salvar.isPending}>
            {salvar.isPending ? 'Salvando…' : 'Anotar'}
          </Botao>
        </div>
        {erro && <p className="text-xs text-[#d8a59a]">Não deu pra salvar: {erro}</p>}
      </div>
    </section>
  )
}

function ItemAta({
  nota,
  autor,
  encontro,
  minha,
  aoSalvar,
  aoExcluir,
}: {
  nota: DemandaNota
  autor?: Membro
  encontro?: Encontro
  minha: boolean
  aoSalvar: (texto: string) => Promise<unknown>
  aoExcluir: () => void
}) {
  const [editando, setEditando] = useState(false)
  const [rascunho, setRascunho] = useState(nota.texto)
  const nome = autor?.apelido || autor?.nome || 'Alguém'
  const quando = fmt(nota.created_at, "dd/MM 'às' HH:mm")
  const editada = new Date(nota.updated_at).getTime() - new Date(nota.created_at).getTime() > 60_000

  const chipEncontro = encontro && (
    <Link to={`/agenda/${encontro.id}`} className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-cinza-claro hover:text-diagnostico">
      {rotuloEncontro(encontro)}
    </Link>
  )

  if (nota.tipo === 'conclusao') {
    return (
      <li className="flex flex-wrap items-center gap-2 px-1 py-1 text-xs text-cinza-claro">
        <CheckCircle2 size={14} className="text-diagnostico" />
        <span className="text-diagnostico">{nota.texto}</span>
        <span>· marcado por {nome}</span>
        {chipEncontro}
      </li>
    )
  }

  return (
    <li className="card flex flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-cinza-claro">
        <Avatar membro={autor} tamanho={20} />
        <span className="text-diagnostico">{nome}</span>
        <span>
          · {quando}
          {editada && ' · editado'}
        </span>
        {chipEncontro}
        {minha && !editando && (
          <span className="ml-auto flex gap-3">
            <button onClick={() => { setRascunho(nota.texto); setEditando(true) }} className="hover:text-diagnostico">Editar</button>
            <button onClick={aoExcluir} className="hover:text-[#d8a59a]">Apagar</button>
          </span>
        )}
      </div>
      {editando ? (
        <div className="flex flex-col gap-2">
          <textarea rows={3} value={rascunho} onChange={(e) => setRascunho(e.target.value)} className="campo leading-relaxed" aria-label="Editar anotação" />
          <div className="flex justify-end gap-2">
            <Botao variante="fantasma" onClick={() => setEditando(false)}>Cancelar</Botao>
            <Botao
              disabled={!rascunho.trim()}
              onClick={async () => {
                await aoSalvar(rascunho.trim())
                setEditando(false)
              }}
            >
              Salvar
            </Botao>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{nota.texto}</p>
      )}
    </li>
  )
}

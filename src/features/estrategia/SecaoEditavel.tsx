import { History, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Markdown } from '../../components/Markdown'
import { Botao, Modal, Vazio } from '../../components/ui'
import { ConflitoEdicao, useEuMembro, useSalvarSecao, useVersoesSecao } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { CampoSecao, SecaoEstrategia } from '../../lib/tipos'

/** Uma seção do guia: leitura formatada; "Editar" abre os campos; "Versões" mostra o histórico. */
export function SecaoEditavel({ secao }: { secao: SecaoEstrategia }) {
  const { membros } = useEuMembro()
  const salvar = useSalvarSecao()
  const [rascunho, setRascunho] = useState<CampoSecao[] | null>(null)
  const [base, setBase] = useState<string | undefined>()
  const [conflito, setConflito] = useState(false)
  const [erro, setErro] = useState('')
  const [vendoVersoes, setVendoVersoes] = useState(false)
  const nome = (id: string | null) => membros.find((m) => m.id === id)?.apelido ?? 'alguém'

  const editar = () => {
    setRascunho(secao.campos.map((c) => ({ ...c })))
    setBase(secao.updated_at)
    setConflito(false)
    setErro('')
  }
  const guardar = async (forcar = false) => {
    if (!rascunho) return
    setErro('')
    try {
      await salvar.mutateAsync({ id: secao.id, campos: rascunho, base: forcar ? undefined : base })
      setRascunho(null)
      setConflito(false)
    } catch (e) {
      if (e instanceof ConflitoEdicao) setConflito(true)
      else setErro(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <section className="card flex flex-col gap-4 p-5" aria-labelledby={`secao-${secao.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`secao-${secao.id}`} className="rotulo !text-diagnostico">
          {secao.titulo}
        </h2>
        {!rascunho && (
          <div className="flex items-center gap-1">
            <Botao variante="fantasma" onClick={() => setVendoVersoes(true)} aria-label={`Versões de ${secao.titulo}`}>
              <History size={13} /> Versões
            </Botao>
            <Botao variante="secundario" onClick={editar} aria-label={`Editar ${secao.titulo}`}>
              <Pencil size={13} /> Editar
            </Botao>
          </div>
        )}
      </div>

      {secao.sugestao && !rascunho && (
        <p className="rounded-xl border border-dashed border-white/15 px-3 py-2 text-xs text-cinza-claro">Sugestão inicial: ajustem pro jeito da banda.</p>
      )}

      {rascunho ? (
        <div className="flex flex-col gap-4">
          {rascunho.map((c, i) => (
            <label key={c.chave} className="flex flex-col gap-1.5">
              <span className="rotulo">{c.rotulo}</span>
              <textarea
                rows={Math.min(14, Math.max(3, c.texto.split('\n').length + 1))}
                value={c.texto}
                onChange={(e) => setRascunho(rascunho.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))}
                className="campo font-mono text-[13px] leading-relaxed"
                aria-label={c.rotulo}
              />
            </label>
          ))}
          <p className="text-[11px] text-cinza-escuro">Dá pra usar **negrito**, listas com "- " e links [texto](https://…).</p>
          {conflito && (
            <div role="alert" className="flex flex-col gap-2 rounded-xl border border-[#d8a59a]/40 p-3 text-sm text-[#d8a59a]">
              Alguém salvou essa seção enquanto você editava.
              <div className="flex flex-wrap gap-2">
                <Botao variante="secundario" onClick={() => setRascunho(null)}>
                  Descartar o meu e ver o dele
                </Botao>
                <Botao variante="perigo" onClick={() => guardar(true)}>
                  Salvar o meu por cima
                </Botao>
              </div>
            </div>
          )}
          {erro && <p className="text-xs text-[#d8a59a]">Não deu pra salvar: {erro}</p>}
          {!conflito && (
            <div className="flex justify-end gap-2">
              <Botao variante="fantasma" onClick={() => setRascunho(null)}>
                Cancelar
              </Botao>
              <Botao onClick={() => guardar()} disabled={salvar.isPending}>
                {salvar.isPending ? 'Salvando…' : 'Salvar'}
              </Botao>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {secao.campos.map((c) => (
            <div key={c.chave} className="flex flex-col gap-1.5">
              {secao.campos.length > 1 && <span className="rotulo">{c.rotulo}</span>}
              <Markdown texto={c.texto} />
            </div>
          ))}
          {secao.editado_por && <p className="text-[11px] text-cinza-escuro">Editado por {nome(secao.editado_por)}, {fmt(secao.updated_at, "dd/MM 'às' HH:mm")}</p>}
        </div>
      )}

      {vendoVersoes && <Versoes secao={secao} nome={nome} aoFechar={() => setVendoVersoes(false)} />}
    </section>
  )
}

function Versoes({ secao, nome, aoFechar }: { secao: SecaoEstrategia; nome: (id: string | null) => string; aoFechar: () => void }) {
  const { data: versoes = [], isLoading } = useVersoesSecao(secao.id)
  const salvar = useSalvarSecao()
  const [aberta, setAberta] = useState<string | null>(null)
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Versões · ${secao.titulo}`}>
      {isLoading ? null : !versoes.length ? (
        <Vazio>Ainda não tem versões anteriores.</Vazio>
      ) : (
        <ol className="flex flex-col gap-2">
          {versoes.map((v) => (
            <li key={v.id} className="card flex flex-col gap-2 p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-cinza-claro">
                <span className="flex-1">
                  {v.editado_por ? nome(v.editado_por) : 'Texto inicial'} · {fmt(v.editado_em, "dd/MM 'às' HH:mm")}
                </span>
                <button onClick={() => setAberta(aberta === v.id ? null : v.id)} className="hover:text-diagnostico">
                  {aberta === v.id ? 'Esconder' : 'Ver'}
                </button>
                <Botao
                  variante="secundario"
                  disabled={salvar.isPending}
                  onClick={async () => {
                    if (!confirm('Voltar a seção pra essa versão? (a atual fica guardada nas versões)')) return
                    await salvar.mutateAsync({ id: secao.id, campos: v.campos })
                    aoFechar()
                  }}
                >
                  Restaurar
                </Botao>
              </div>
              {aberta === v.id && (
                <div className="flex flex-col gap-3 border-t border-white/5 pt-2">
                  {v.campos.map((c) => (
                    <div key={c.chave}>
                      <span className="rotulo">{c.rotulo}</span>
                      <Markdown texto={c.texto} />
                    </div>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </Modal>
  )
}

import { Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Botao, Campo, Modal, Selecao, Vazio } from '../../components/ui'
import { FORMATOS } from '../../lib/constantes'
import { useExcluirFormatoTecnico, useFormatosTecnicos, useSalvarFormatoTecnico } from '../../lib/dados'
import { dataLocal, fmt, hojeISO } from '../../lib/datas'
import type { FormatoTecnico, Rede } from '../../lib/tipos'

const COLUNAS: { chave: keyof FormatoTecnico; rotulo: string }[] = [
  { chave: 'proporcao', rotulo: 'Proporção' },
  { chave: 'resolucao', rotulo: 'Resolução' },
  { chave: 'duracao', rotulo: 'Duração' },
  { chave: 'fps', rotulo: 'FPS' },
  { chave: 'tamanho_max', rotulo: 'Tamanho máx.' },
  { chave: 'zona_segura', rotulo: 'Zona segura' },
  { chave: 'observacoes', rotulo: 'Observações' },
]

/** Resumo de uma linha (vai pro "Copiar" e pro "Como exportar" do conteúdo). */
export const resumoFormato = (f: FormatoTecnico) =>
  [f.nome, f.resolucao, f.proporcao, f.fps && `${f.fps} fps`, f.duracao, f.zona_segura && `zona segura: ${f.zona_segura}`].filter(Boolean).join(' · ')

export function BotaoCopiar({ texto, rotulo = 'Copiar' }: { texto: string; rotulo?: string }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <Botao
      variante="fantasma"
      onClick={async () => {
        await navigator.clipboard.writeText(texto)
        setCopiado(true)
        setTimeout(() => setCopiado(false), 1800)
      }}
    >
      {copiado ? <Check size={13} /> : <Copy size={13} />} {copiado ? 'Copiado' : rotulo}
    </Botao>
  )
}

/** Tabela de formatos técnicos de uma rede (no celular vira cartões). */
export function FormatosTecnicos({ rede }: { rede: Rede }) {
  const { data: todos = [], isLoading } = useFormatosTecnicos()
  const [editando, setEditando] = useState<Partial<FormatoTecnico> | null>(null)
  const excluir = useExcluirFormatoTecnico()
  const formatos = todos.filter((f) => f.rede === rede)

  return (
    <section className="card flex flex-col gap-4 p-5" aria-labelledby={`formatos-${rede}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`formatos-${rede}`} className="rotulo !text-diagnostico">
          Formatos técnicos
        </h2>
        <Botao variante="secundario" onClick={() => setEditando({ rede, ordem: (formatos.at(-1)?.ordem ?? 0) + 1 })}>
          <Plus size={13} /> Formato
        </Botao>
      </div>

      {isLoading ? null : !formatos.length ? (
        <Vazio>Nenhum formato cadastrado.</Vazio>
      ) : (
        <>
          {/* desktop: tabela */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-white/5">
                <tr>
                  <th className="rotulo px-2 py-2">Formato</th>
                  {COLUNAS.map((c) => (
                    <th key={c.chave} className="rotulo px-2 py-2">
                      {c.rotulo}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {formatos.map((f) => (
                  <tr key={f.id} className="border-b border-white/5 align-top last:border-0">
                    <td className="px-2 py-3 font-semibold">
                      {f.nome}
                      {f.conferido_em && <span className="block text-[10px] font-normal text-cinza-escuro">conferido em {fmt(dataLocal(f.conferido_em), 'dd/MM/yyyy')}</span>}
                    </td>
                    {COLUNAS.map((c) => (
                      <td key={c.chave} className="px-2 py-3 text-cinza-claro">
                        {(f[c.chave] as string | null) || '—'}
                      </td>
                    ))}
                    <td className="px-2 py-3">
                      <AcoesLinha f={f} aoEditar={() => setEditando(f)} aoExcluir={() => confirm(`Tirar "${f.nome}"?`) && excluir.mutate(f.id)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* celular: cartões */}
          <div className="flex flex-col gap-3 lg:hidden">
            {formatos.map((f) => (
              <article key={f.id} className="rounded-xl border border-white/10 p-3">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{f.nome}</p>
                    {f.conferido_em && <p className="text-[10px] text-cinza-escuro">conferido em {fmt(dataLocal(f.conferido_em), 'dd/MM/yyyy')}</p>}
                  </div>
                  <AcoesLinha f={f} aoEditar={() => setEditando(f)} aoExcluir={() => confirm(`Tirar "${f.nome}"?`) && excluir.mutate(f.id)} />
                </div>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                  {COLUNAS.filter((c) => f[c.chave]).map((c) => (
                    <div key={c.chave} className="contents">
                      <dt className="text-cinza-escuro">{c.rotulo}</dt>
                      <dd className="text-cinza-claro">{f[c.chave] as string}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </>
      )}

      {editando && <EditarFormato inicial={editando} aoFechar={() => setEditando(null)} />}
    </section>
  )
}

function AcoesLinha({ f, aoEditar, aoExcluir }: { f: FormatoTecnico; aoEditar: () => void; aoExcluir: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <BotaoCopiar texto={resumoFormato(f)} rotulo="" />
      <button onClick={aoEditar} aria-label={`Editar ${f.nome}`} className="p-1.5 text-cinza-claro hover:text-diagnostico">
        <Pencil size={14} />
      </button>
      <button onClick={aoExcluir} aria-label={`Tirar ${f.nome}`} className="p-1.5 text-cinza-escuro hover:text-[#d8a59a]">
        <Trash2 size={14} />
      </button>
    </div>
  )
}

function EditarFormato({ inicial, aoFechar }: { inicial: Partial<FormatoTecnico>; aoFechar: () => void }) {
  const salvar = useSalvarFormatoTecnico()
  const [f, setF] = useState<Partial<FormatoTecnico>>(inicial)
  const [erro, setErro] = useState('')
  const set = (k: keyof FormatoTecnico, v: string | null) => setF((x) => ({ ...x, [k]: v || null }))
  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo={f.id ? `Editar ${f.nome}` : 'Novo formato'}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao
            disabled={!f.nome?.trim() || salvar.isPending}
            onClick={async () => {
              try {
                await salvar.mutateAsync({ ...(f as FormatoTecnico), nome: f.nome!.trim(), conferido_em: f.conferido_em ?? hojeISO() })
                aoFechar()
              } catch (e) {
                setErro(e instanceof Error ? e.message : String(e))
              }
            }}
          >
            Salvar
          </Botao>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Nome" className="col-span-2">
          <input className="campo" value={f.nome ?? ''} onChange={(e) => set('nome', e.target.value)} placeholder="Ex.: Reels" />
        </Campo>
        <Campo rotulo="Vale pro formato do app" className="col-span-2">
          <Selecao valor={f.formato_app ?? ''} aoMudar={(v) => setF((x) => ({ ...x, formato_app: v || null }))} opcoes={FORMATOS} vazio="Nenhum (ex.: capa, thumbnail)" />
        </Campo>
        {COLUNAS.map((c) => (
          <Campo key={c.chave} rotulo={c.rotulo} className={c.chave === 'observacoes' || c.chave === 'zona_segura' ? 'col-span-2' : ''}>
            {c.chave === 'observacoes' ? (
              <textarea rows={3} className="campo" value={(f[c.chave] as string) ?? ''} onChange={(e) => set(c.chave, e.target.value)} />
            ) : (
              <input className="campo" value={(f[c.chave] as string) ?? ''} onChange={(e) => set(c.chave, e.target.value)} />
            )}
          </Campo>
        ))}
        <Campo rotulo="Conferido em">
          <input type="date" className="campo" value={f.conferido_em ?? ''} onChange={(e) => set('conferido_em', e.target.value)} />
        </Campo>
      </div>
      {erro && <p className="mt-3 text-xs text-[#d8a59a]">Não deu pra salvar: {erro}</p>}
    </Modal>
  )
}

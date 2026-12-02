import { useEffect, useState } from 'react'
import { Botao, Campo, Modal, Selecao } from '../../components/ui'
import { PRIORIDADES, STATUS_DEMANDA } from '../../lib/constantes'
import { useEncontros, useExcluirDemanda, useMembros, useSalvarDemanda } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { Demanda } from '../../lib/tipos'

const NOVA: Partial<Demanda> = { titulo: '', descricao: '', status: 'a_fazer', prioridade: 'media', responsavel_id: null, prazo: null, encontro_id: null }

export function DemandaForm({ demanda, aberto, aoFechar }: { demanda: Partial<Demanda> | null; aberto: boolean; aoFechar: () => void }) {
  const [d, setD] = useState<Partial<Demanda>>(NOVA)
  const { data: membros = [] } = useMembros()
  const { data: encontros = [] } = useEncontros()
  const salvar = useSalvarDemanda()
  const excluir = useExcluirDemanda()

  useEffect(() => {
    if (aberto) setD({ ...NOVA, ...demanda })
  }, [aberto, demanda])

  const set = <K extends keyof Demanda>(k: K, v: Demanda[K] | null) => setD((x) => ({ ...x, [k]: v }))

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!d.titulo?.trim()) return
    await salvar.mutateAsync({
      id: d.id,
      titulo: d.titulo.trim(),
      descricao: d.descricao || null,
      status: d.status,
      prioridade: d.prioridade,
      responsavel_id: d.responsavel_id || null,
      prazo: d.prazo || null,
      encontro_id: d.encontro_id || null,
    })
    aoFechar()
  }

  const proximos = encontros.filter((x) => new Date(x.inicio) >= new Date(Date.now() - 86400000) || x.id === d.encontro_id)

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={d.id ? 'Editar demanda' : 'Nova demanda'}
      rodape={
        <>
          {d.id && (
            <Botao
              variante="perigo"
              className="mr-auto"
              onClick={async () => {
                if (confirm('Excluir essa demanda?')) {
                  await excluir.mutateAsync(d.id!)
                  aoFechar()
                }
              }}
            >
              Excluir
            </Botao>
          )}
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao form="form-demanda" type="submit" disabled={salvar.isPending}>
            Salvar
          </Botao>
        </>
      }
    >
      <form id="form-demanda" onSubmit={enviar} className="grid grid-cols-2 gap-4">
        <Campo rotulo="O que precisa ser feito" className="col-span-2">
          <input autoFocus required className="campo" value={d.titulo ?? ''} onChange={(e) => set('titulo', e.target.value)} />
        </Campo>
        <Campo rotulo="Status">
          <Selecao valor={d.status ?? 'a_fazer'} aoMudar={(v) => set('status', v || 'a_fazer')} opcoes={STATUS_DEMANDA} />
        </Campo>
        <Campo rotulo="Prioridade">
          <Selecao valor={d.prioridade ?? 'media'} aoMudar={(v) => set('prioridade', v || 'media')} opcoes={PRIORIDADES} />
        </Campo>
        <Campo rotulo="Quem faz">
          <Selecao
            valor={d.responsavel_id ?? ''}
            aoMudar={(v) => set('responsavel_id', v || null)}
            opcoes={membros.map((m) => ({ id: m.id, rotulo: m.apelido || m.nome }))}
            vazio="Ninguém ainda"
          />
        </Campo>
        <Campo rotulo="Prazo">
          <input type="date" className="campo" value={d.prazo ?? ''} onChange={(e) => set('prazo', e.target.value || null)} />
        </Campo>
        <Campo rotulo="Ligada a um encontro" className="col-span-2">
          <Selecao
            valor={d.encontro_id ?? ''}
            aoMudar={(v) => set('encontro_id', v || null)}
            opcoes={proximos.map((x) => ({ id: x.id, rotulo: `${fmt(x.inicio, 'dd/MM')} · ${x.titulo}` }))}
            vazio="Nenhum"
          />
        </Campo>
        <Campo rotulo="Detalhes" className="col-span-2">
          <textarea rows={4} className="campo" value={d.descricao ?? ''} onChange={(e) => set('descricao', e.target.value)} />
        </Campo>
      </form>
    </Modal>
  )
}

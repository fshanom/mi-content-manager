import clsx from 'clsx'
import { Video } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Botao, Campo, GrupoCampo, Modal } from '../../components/ui'
import { TIPOS_ENCONTRO } from '../../lib/constantes'
import { useExcluirEncontro, useSalvarEncontro } from '../../lib/dados'
import { ajustarFim, deInputDataHora, fimValido, paraInputDataHora } from '../../lib/datas'
import type { Encontro, TipoEncontro } from '../../lib/tipos'

const TIPOS = (Object.keys(TIPOS_ENCONTRO) as TipoEncontro[]).map((id) => ({ id, rotulo: TIPOS_ENCONTRO[id].rotulo }))

export function EncontroForm({ encontro, aberto, aoFechar }: { encontro: Partial<Encontro> | null; aberto: boolean; aoFechar: () => void }) {
  const [e, setE] = useState<Partial<Encontro>>({})
  const salvar = useSalvarEncontro()
  const excluir = useExcluirEncontro()
  const navegar = useNavigate()

  useEffect(() => {
    if (!aberto) return
    const base: Partial<Encontro> = { tipo: 'ensaio', titulo: '', ...encontro }
    // encontro novo já abre com o fim preenchido (início + 2h)
    if (!base.id && base.inicio && !base.fim) base.fim = ajustarFim(null, base.inicio, null)
    setE(base)
  }, [aberto, encontro])

  const set = <K extends keyof Encontro>(k: K, v: Encontro[K] | null) => setE((x) => ({ ...x, [k]: v }))

  // mudou o início: o fim vai junto, mantendo a duração (ou 2h se não tinha fim)
  const mudarInicio = (v: string) => {
    const inicio = deInputDataHora(v)
    setE((x) => (inicio ? { ...x, inicio, fim: ajustarFim(x.inicio, inicio, x.fim) } : { ...x, inicio: undefined }))
  }

  const fimOk = fimValido(e.inicio, e.fim)

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!e.titulo?.trim() || !e.inicio || !fimOk) return
    const salvo = await salvar.mutateAsync({
      id: e.id,
      titulo: e.titulo.trim(),
      tipo: e.tipo,
      inicio: e.inicio,
      fim: e.fim || null,
      local: e.local || null,
      notas: e.notas || null,
      tem_apoio: !!e.tem_apoio,
    })
    aoFechar()
    if (!e.id) navegar(`/agenda/${salvo.id}`)
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={e.id ? 'Editar encontro' : 'Novo encontro'}
      rodape={
        <>
          {e.id && (
            <Botao
              variante="perigo"
              className="mr-auto"
              onClick={async () => {
                if (confirm('Excluir esse encontro? As ideias do roteiro voltam para o banco.')) {
                  await excluir.mutateAsync(e.id!)
                  aoFechar()
                  navegar('/agenda')
                }
              }}
            >
              Excluir
            </Botao>
          )}
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao form="form-encontro" type="submit" disabled={salvar.isPending || !fimOk}>
            Salvar
          </Botao>
        </>
      }
    >
      <form id="form-encontro" onSubmit={enviar} className="grid grid-cols-2 gap-4">
        <Campo rotulo="Título" className="col-span-2">
          <input autoFocus required className="campo" value={e.titulo ?? ''} onChange={(x) => set('titulo', x.target.value)} placeholder="Ensaio, gravação de bastidores…" />
        </Campo>
        <GrupoCampo rotulo="Tipo" className="col-span-2">
          <div className="flex flex-wrap gap-2">
            {TIPOS.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => set('tipo', t.id)}
                className="rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition"
                style={
                  e.tipo === t.id
                    ? { background: TIPOS_ENCONTRO[t.id].cor, color: TIPOS_ENCONTRO[t.id].texto, borderColor: TIPOS_ENCONTRO[t.id].cor }
                    : { borderColor: '#ffffff1a', color: '#a9a69d' }
                }
              >
                {t.rotulo}
              </button>
            ))}
          </div>
        </GrupoCampo>
        <Campo rotulo="Começa">
          <input type="datetime-local" required className="campo" value={paraInputDataHora(e.inicio)} onChange={(x) => mudarInicio(x.target.value)} />
        </Campo>
        <Campo rotulo="Termina">
          <input
            type="datetime-local"
            className={clsx('campo', !fimOk && 'border-[#d8a59a]')}
            min={paraInputDataHora(e.inicio) || undefined}
            aria-invalid={!fimOk}
            value={paraInputDataHora(e.fim)}
            onChange={(x) => set('fim', deInputDataHora(x.target.value))}
          />
        </Campo>
        {!fimOk && <p className="col-span-2 -mt-2 text-xs text-[#d8a59a]">Termina depois de começar. Ajusta o horário aí.</p>}
        <Campo rotulo="Onde" className="col-span-2">
          <input className="campo" value={e.local ?? ''} onChange={(x) => set('local', x.target.value)} />
        </Campo>
        <GrupoCampo rotulo="Filmagem" className="col-span-2">
          <button
            type="button"
            role="switch"
            aria-checked={!!e.tem_apoio}
            onClick={() => set('tem_apoio', !e.tem_apoio)}
            className="flex items-center gap-3 text-left text-sm"
          >
            <span className={clsx('relative h-5 w-9 shrink-0 rounded-full transition', e.tem_apoio ? 'bg-diagnostico' : 'bg-white/15')}>
              <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-funeral transition-all', e.tem_apoio ? 'left-[18px]' : 'left-0.5')} />
            </span>
            <Video size={14} /> Vai ter alguém filmando
          </button>
        </GrupoCampo>
        <Campo rotulo="Notas" className="col-span-2">
          <textarea rows={3} className="campo" value={e.notas ?? ''} onChange={(x) => set('notas', x.target.value)} />
        </Campo>
      </form>
    </Modal>
  )
}


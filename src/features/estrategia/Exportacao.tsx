import clsx from 'clsx'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { Markdown } from '../../components/Markdown'
import { Botao, Campo, Modal, Vazio } from '../../components/ui'
import { useEuMembro, usePresetsExportacao, useSalvarPreset } from '../../lib/dados'
import { fmt } from '../../lib/datas'
import type { PresetExportacao } from '../../lib/tipos'
import { BotaoCopiar } from './FormatosTecnicos'

const TIPOS: { id: PresetExportacao['tipo']; rotulo: string; dica: string }[] = [
  { id: 'vertical_curto', rotulo: 'Vertical curto', dica: 'Reels, TikTok e Shorts' },
  { id: 'horizontal_longo', rotulo: 'Horizontal longo', dica: 'YouTube' },
]

/** Configurações de exportação por programa (CapCut, DaVinci, Filmcraft…), com "Copiar". */
export function Exportacao() {
  const { data: presets = [], isLoading } = usePresetsExportacao()
  const { membros } = useEuMembro()
  const [tipo, setTipo] = useState<PresetExportacao['tipo']>('vertical_curto')
  const [editando, setEditando] = useState<PresetExportacao | null>(null)
  const programas = [...new Set(presets.map((p) => p.programa))]

  return (
    <section className="card flex flex-col gap-4 p-5" aria-labelledby="exportacao">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="exportacao" className="rotulo !text-diagnostico">
          Exportação por programa
        </h2>
        <div className="flex gap-1" role="group" aria-label="Tipo de vídeo">
          {TIPOS.map((t) => (
            <button
              key={t.id}
              aria-pressed={tipo === t.id}
              title={t.dica}
              onClick={() => setTipo(t.id)}
              className={clsx('rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.08em]', tipo === t.id ? 'border-diagnostico bg-diagnostico text-funeral' : 'border-white/10 text-cinza-claro')}
            >
              {t.rotulo}
            </button>
          ))}
        </div>
      </div>
      <p className="-mt-2 text-xs text-cinza-escuro">{TIPOS.find((t) => t.id === tipo)!.dica}</p>

      {isLoading ? null : !programas.length ? (
        <Vazio>Nenhum programa cadastrado.</Vazio>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-3">
          {programas.map((prog) => {
            const p = presets.find((x) => x.programa === prog && x.tipo === tipo)
            if (!p) return null
            return (
              <article key={p.id} className="flex flex-col gap-3 rounded-xl border border-white/10 p-4" aria-label={`${prog}: ${tipo === 'vertical_curto' ? 'vertical curto' : 'horizontal longo'}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">{prog}</h3>
                  <button onClick={() => setEditando(p)} aria-label={`Editar ${prog}`} className="p-1 text-cinza-claro hover:text-diagnostico">
                    <Pencil size={14} />
                  </button>
                </div>
                {p.resumo && <p className="rounded-lg bg-white/5 px-2 py-1.5 font-mono text-[11px] leading-relaxed text-cinza-claro">{p.resumo}</p>}
                <Markdown texto={p.texto} />
                <div className="mt-auto flex items-center justify-between gap-2">
                  {p.editado_por ? <span className="text-[10px] text-cinza-escuro">Editado por {membros.find((m) => m.id === p.editado_por)?.apelido ?? 'alguém'}, {fmt(p.updated_at, 'dd/MM')}</span> : <span />}
                  {p.resumo && <BotaoCopiar texto={`${prog} · ${p.resumo}`} />}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {editando && <EditarPreset p={editando} aoFechar={() => setEditando(null)} />}
    </section>
  )
}

function EditarPreset({ p, aoFechar }: { p: PresetExportacao; aoFechar: () => void }) {
  const salvar = useSalvarPreset()
  const [texto, setTexto] = useState(p.texto)
  const [resumo, setResumo] = useState(p.resumo)
  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo={`${p.programa} · ${p.tipo === 'vertical_curto' ? 'vertical curto' : 'horizontal longo'}`}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao
            disabled={salvar.isPending}
            onClick={async () => {
              await salvar.mutateAsync({ id: p.id, texto, resumo })
              aoFechar()
            }}
          >
            Salvar
          </Botao>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Campo rotulo="Resumo (vai pro Copiar)">
          <input className="campo font-mono text-xs" value={resumo} onChange={(e) => setResumo(e.target.value)} />
        </Campo>
        <Campo rotulo="Onde fica e o que escolher">
          <textarea rows={12} className="campo font-mono text-[13px]" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </Campo>
      </div>
    </Modal>
  )
}

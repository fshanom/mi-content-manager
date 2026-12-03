import clsx from 'clsx'
import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { REDES, STATUS_PUBLICACAO } from '../../lib/constantes'
import { chamarPrevia, useSalvarConteudo, useSalvarPublicacao } from '../../lib/dados'
import { dataLocal, fmt } from '../../lib/datas'
import type { Conteudo, Publicacao, Rede, StatusPublicacao } from '../../lib/tipos'
import { IconePlataforma } from './Referencias'

/**
 * "Onde e quando sai": uma linha por rede, com data planejada, situação e link.
 * Salva sozinho a cada mudança (não depende do botão Salvar do conteúdo).
 */
export function PublicacoesConteudo({ conteudo }: { conteudo: Conteudo }) {
  const salvarConteudo = useSalvarConteudo()
  const salvarPub = useSalvarPublicacao()
  const [erro, setErro] = useState('')
  const pubs = conteudo.publicacoes ?? []

  const tentar = async (p: Promise<unknown>) => {
    setErro('')
    try {
      await p
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
  }

  // pelo menos uma rede fica marcada; a publicação é criada/removida pelo banco
  const alternarRede = (r: Rede) => {
    const tem = conteudo.redes.includes(r)
    if (tem && conteudo.redes.length === 1) return
    const redes = tem ? conteudo.redes.filter((x) => x !== r) : [...conteudo.redes, r]
    tentar(salvarConteudo.mutateAsync({ id: conteudo.id, redes }))
  }

  const mudar = (p: Publicacao, dados: Partial<Publicacao>) => tentar(salvarPub.mutateAsync({ id: p.id, ...dados }))

  return (
    <div className="flex flex-col gap-3">
      {REDES.map((r) => {
        const ligada = conteudo.redes.includes(r.id)
        const p = pubs.find((x) => x.rede === r.id)
        return (
          <div key={r.id} className={clsx('rounded-xl border p-3', ligada ? 'border-white/10' : 'border-white/5')}>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => alternarRede(r.id)}
                aria-pressed={ligada}
                className={clsx(
                  'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em]',
                  ligada ? 'border-diagnostico text-diagnostico' : 'border-white/10 text-cinza-escuro',
                )}
              >
                <IconePlataforma p={r.id} size={12} /> {r.rotulo}
              </button>
              {ligada && p && (
                <div className="ml-auto flex gap-1" role="group" aria-label={`Situação no ${r.rotulo}`}>
                  {STATUS_PUBLICACAO.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => p.status !== s.id && mudar(p, { status: s.id as StatusPublicacao, publicada_em: null })}
                      aria-pressed={p.status === s.id}
                      className={clsx(
                        'rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em]',
                        p.status === s.id ? 'bg-diagnostico text-funeral' : 'text-cinza-escuro hover:text-diagnostico',
                      )}
                    >
                      {s.rotulo}
                    </button>
                  ))}
                </div>
              )}
              {!ligada && <span className="ml-auto text-xs text-cinza-escuro">Não sai aqui</span>}
            </div>

            {ligada && p && p.status !== 'pulada' && (
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
                {p.status === 'publicada' ? (
                  <label className="flex flex-col gap-1">
                    <span className="rotulo !text-[10px]">Saiu em</span>
                    <input
                      type="date"
                      value={p.publicada_em ?? ''}
                      onChange={(e) => e.target.value && mudar(p, { publicada_em: e.target.value })}
                      className="campo"
                    />
                  </label>
                ) : (
                  <label className="flex flex-col gap-1">
                    <span className="rotulo !text-[10px]">Sai em</span>
                    <input type="date" value={p.data_planejada ?? ''} onChange={(e) => mudar(p, { data_planejada: e.target.value || null })} className="campo" />
                  </label>
                )}
                <label className="flex flex-col gap-1">
                  <span className="rotulo !text-[10px]">Link</span>
                  <span className="flex gap-2">
                    {p.miniatura_url && <img src={p.miniatura_url} alt="" className="h-10 w-8 shrink-0 rounded object-cover" />}
                    <LinkPublicacao
                      valor={p.link}
                      aoSalvar={async (link) => {
                        await mudar(p, { link, miniatura_url: null, miniatura_status: null })
                        // capa do post (guardada no app); chega pelo realtime
                        if (link) chamarPrevia({ publicacao_id: p.id }).catch(() => {})
                      }}
                    />
                    {p.link && (
                      <a href={p.link} target="_blank" rel="noreferrer" className="flex items-center text-cinza-claro hover:text-diagnostico" aria-label="Abrir post">
                        <ExternalLink size={16} />
                      </a>
                    )}
                  </span>
                </label>
                {p.status === 'publicada' && p.data_planejada && p.publicada_em && p.publicada_em > p.data_planejada && (
                  <p className="text-xs text-cinza-escuro sm:col-span-2">Planejado pra {fmt(dataLocal(p.data_planejada), 'dd/MM')}.</p>
                )}
              </div>
            )}
          </div>
        )
      })}
      {erro && <p className="text-xs text-[#d8a59a]">Não deu pra salvar: {erro}</p>}
    </div>
  )
}

/** Link salvo ao sair do campo (não a cada letra). */
function LinkPublicacao({ valor, aoSalvar }: { valor: string | null; aoSalvar: (v: string | null) => void }) {
  const [texto, setTexto] = useState(valor ?? '')
  const [base, setBase] = useState(valor)
  // se mudar por fora (outro integrante), adota o novo valor
  if (valor !== base) {
    setBase(valor)
    setTexto(valor ?? '')
  }
  return (
    <input
      type="url"
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => (texto.trim() || null) !== valor && aoSalvar(texto.trim() || null)}
      placeholder="https://"
      className="campo"
    />
  )
}

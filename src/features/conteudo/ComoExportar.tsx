import { Ruler } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Botao, Modal } from '../../components/ui'
import { REDES } from '../../lib/constantes'
import { useFormatosTecnicos, usePresetsExportacao } from '../../lib/dados'
import type { Conteudo, FormatoTecnico, Rede } from '../../lib/tipos'
import { BotaoCopiar, resumoFormato } from '../estrategia/FormatosTecnicos'
import { IconePlataforma } from './Referencias'

/** Capa/thumbnail que acompanha o formato em cada rede (pelo nome cadastrado no guia). */
const EXTRAS: Partial<Record<Rede, Partial<Record<Conteudo['formato'], RegExp>>>> = {
  instagram: { video_curto: /capa do reels/i },
  tiktok: { video_curto: /^capa$/i },
  youtube: { video_curto: /capa do shorts/i, video_longo: /thumbnail/i },
}

/** "Como exportar": uma linha com o resumo técnico; o detalhe de cada rede e os presets abrem num popup. */
export function ComoExportar({ conteudo }: { conteudo: Conteudo }) {
  const [aberto, setAberto] = useState(false)
  const { data: formatos = [] } = useFormatosTecnicos()
  const { data: presets = [] } = usePresetsExportacao()
  const tipoVideo = conteudo.formato === 'video_longo' ? 'horizontal_longo' : conteudo.formato === 'video_curto' || conteudo.formato === 'story' ? 'vertical_curto' : null
  const linhas = conteudo.redes
    .map((rede) => {
      const daRede = formatos.filter((f) => f.rede === rede)
      const principal = daRede.find((f) => f.formato_app === conteudo.formato)
      const extra = EXTRAS[rede]?.[conteudo.formato]
      const capa = extra ? daRede.find((f) => !f.formato_app && extra.test(f.nome)) : undefined
      return { rede, itens: [principal, capa].filter(Boolean) as FormatoTecnico[] }
    })
    .filter((l) => l.itens.length)
  const presetsDoTipo = tipoVideo ? presets.filter((p) => p.tipo === tipoVideo && p.resumo) : []

  if (!linhas.length && !presetsDoTipo.length) return null
  const tudo = linhas.flatMap((l) => l.itens.map((f) => `${REDES.find((r) => r.id === l.rede)?.rotulo}: ${resumoFormato(f)}`)).join('\n')

  // resumo de uma linha: a especificação do formato principal, se for a mesma em todas as redes
  // (só o essencial: "1080×1920 ou maior (mín. 720×1280)" vira "1080×1920")
  const essencial = (f: FormatoTecnico) => [f.resolucao?.match(/\d+\s*[×x]\s*\d+/)?.[0], f.proporcao?.match(/\d+(,\d+)?:\d+/)?.[0]].filter(Boolean).join(' · ')
  const specs = [...new Set(linhas.map((l) => l.itens.find((f) => f.formato_app === conteudo.formato)).filter((f): f is FormatoTecnico => !!f).map(essencial).filter(Boolean))]
  const resumo = specs.length === 1 ? specs[0] : specs.length > 1 ? 'varia por rede' : 'presets de exportação'

  return (
    <>
      {/* na página: só uma linha; o detalhe fica no popup (era um card longo no celular) */}
      <div className="flex items-center gap-2 px-1 text-xs">
        <Ruler size={14} className="shrink-0 text-cinza-claro" />
        <span className="min-w-0 flex-1 truncate">
          <span className="text-cinza-claro">Exportar:</span> {resumo}
        </span>
        {tudo && <BotaoCopiar texto={tudo} rotulo="" />}
        <Botao variante="fantasma" onClick={() => setAberto(true)}>
          Ver detalhes
        </Botao>
      </div>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Como exportar" rodape={tudo ? <BotaoCopiar texto={tudo} rotulo="Copiar tudo" /> : undefined}>
        <div className="flex flex-col gap-4">
          {linhas.map((l) => (
            <div key={l.rede} className="flex flex-col gap-1.5">
              <Link to={`/estrategia/${l.rede}`} className="flex items-center gap-1.5 text-xs text-cinza-claro hover:text-diagnostico">
                <IconePlataforma p={l.rede} size={12} /> {REDES.find((r) => r.id === l.rede)?.rotulo} · ver o guia →
              </Link>
              {l.itens.map((f) => (
                <p key={f.id} className="text-sm leading-relaxed text-diagnostico">
                  <strong>{f.nome}:</strong> {[f.resolucao, f.proporcao, f.fps && `${f.fps} fps`, f.duracao].filter(Boolean).join(' · ')}
                  {f.zona_segura && <span className="block text-xs text-cinza-claro">Zona segura: {f.zona_segura}</span>}
                </p>
              ))}
            </div>
          ))}
          {presetsDoTipo.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-white/5 pt-3">
              <span className="text-xs text-cinza-claro">Exportar ({tipoVideo === 'vertical_curto' ? 'vertical curto' : 'horizontal longo'}):</span>
              {presetsDoTipo.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    <strong>{p.programa}</strong> <span className="text-cinza-claro">· {p.resumo}</span>
                  </span>
                  <BotaoCopiar texto={`${p.programa} · ${p.resumo}`} rotulo="" />
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </>
  )
}
